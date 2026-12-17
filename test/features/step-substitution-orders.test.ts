import { expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import type { EncodedGameEvent } from "../../src/domain/events.ts"
import { Team } from "../../src/domain/game.ts"
import { FieldingPosition, SubstitutionRoleTag }
  from "../../src/domain/positions.ts"
import type { GameState } from "../../src/domain/state.ts"
import { positions, type Card, type LineupKind } from "../support/cards.ts"
import { chooser, oneOf, shuffled, type Choose } from "../support/choices.ts"
import { playScript } from "../support/games.ts"
import { ball, strikeout, walk } from "../support/plays.ts"
import { fielder, lineupSetup, substitute } from "../support/substitutions.ts"
import { actualState, expectedState } from "./step-oracle-snapshot.ts"

const H = Team.enums.HomeTeam
const V = Team.enums.VisitingTeam
const P = FieldingPosition.enums.Pitcher
const { DesignatedHitter, PinchHitter, PinchRunner } = SubstitutionRoleTag.enums
const kinds: ReadonlyArray<LineupKind> = ["none", "separate", "pitcherAsHitter"]
const sizes = [2, 3, 4]
const cases = [false, true].flatMap((batting) => sizes.map((size) => ({
  batting, size, side: batting ? "batting" : "fielding",
})))

/** Load three runners, with slot four due (design sections 7.7 and 8.4). */
const battingPrefix = (card: Card) =>
  card.slots.slice(0, 3).map(({ id }) => walk(id))

/** Give unique replacements to the due batter and sampled runners (7.8). */
const battingRun = (team: Team, size: number, choose: Choose) => [
  substitute(team, "newph", { _tag: PinchHitter }, 4),
  ...shuffled(choose, [1, 2, 3]).slice(0, size - 1).map((slot) =>
    substitute(team, `newpr${String(slot)}`, { _tag: PinchRunner }, slot)),
]

/** Sample positions and the DH role, giving each a distinct slot (7.8). */
const fieldingRun = (team: Team, card: Card, size: number, choose: Choose) => {
  const dhSlot = card.designatedHitterSlot
  const includeDh = dhSlot !== undefined && choose(2) === 0
  const available = dhSlot === undefined
    ? positions : positions.filter((position) => position !== P)
  const chosen = shuffled(choose, available).slice(0, size - Number(includeDh))
  const slots = chosen.map((position) =>
    card.slots.findIndex((slot) => slot.id === card.fielders[position].id) + 1)
  const assigned = card.designatedHitterSlot === undefined
    ? shuffled(choose, slots) : slots
  const fielders = chosen.map((position, index) =>
    substitute(team, `new${position}`, fielder(position), assigned[index]))
  return includeDh
    ? [
        ...fielders,
        substitute(team, "newdh", { _tag: DesignatedHitter }, dhSlot),
      ]
    : fielders
}

/** The substitution that opened the appearance can have a different ref. */
const comparable = (state: GameState) => ({
  ...actualState(state),
  plateAppearance: { ...state.plateAppearance, firstEvent: Option.none() },
})

/** Draw two orders, ensuring a different second order on a duplicate draw. */
const twoOrders = (choose: Choose, run: ReadonlyArray<EncodedGameEvent>) => {
  const first = shuffled(choose, run)
  const second = shuffled(choose, run)
  return [
    first,
    first.every((event, index) => event === second[index])
      ? [...second.slice(1), ...second.slice(0, 1)] : second,
  ]
}

/** Compare accepted orders after the same pitch (design section 7.8). */
const agrees = (choose: Choose, team: Team, batting: boolean, size: number) => {
  const setup = lineupSetup(oneOf(choose, kinds, "none"),
    oneOf(choose, kinds, "none"))
  const bottom = batting === (team === H)
  const leadIn = bottom
    ? setup.lineups[V].slots.slice(0, 3).map(({ id }) => strikeout(id)) : []
  const card = setup.lineups[team]
  const prefix = batting ? [...leadIn, ...battingPrefix(card)] : leadIn
  const run = batting ? battingRun(team, size, choose)
    : fieldingRun(team, card, size, choose)
  const evaluate = (order: ReadonlyArray<EncodedGameEvent>) => {
    const rows = playScript([], { setup, prefix: [...prefix, ...order, ball] })
    const final = rows.at(-1)
    const refused = rows.some(({ result }) => Result.isFailure(result))
    if (refused || final === undefined || Result.isFailure(final.result)) {
      return undefined
    }
    const state = final.result.success.after
    if (final.scoredAfter === undefined) {
      return expect.unreachable("oracle refused")
    }
    expect(actualState(state)).toEqual(expectedState(final.scoredAfter))
    return comparable(state)
  }
  const [first, second] = twoOrders(choose, run).map(evaluate)
  if (first === undefined || second === undefined) return false
  expect(first).toEqual(second)
  return true
}

it.each(cases)("property 4: $size distinct $side substitutions commute",
  ({ batting, size }) => {
    const choose = chooser(7193 + size)
    const accepted = (team: Team) => Array.from({ length: 20 }, () =>
      agrees(choose, team, batting, size)).filter(Boolean).length
    expect(accepted(V)).toBeGreaterThanOrEqual(16)
    expect(accepted(H)).toBeGreaterThanOrEqual(16)
  },
)
