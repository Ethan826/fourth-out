import { expect, it } from "@effect/vitest"
import { Arbitrary, Option, Result, Schema } from "effect"
import { DesignatedHitterStatus } from "../../src/domain/designated-hitter.ts"
import type { EncodedGameEvent } from "../../src/domain/events.ts"
import { Team } from "../../src/domain/game.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import {
  FieldingPosition, SubstitutionRoleTag,
} from "../../src/domain/positions.ts"
import type { GameState } from "../../src/domain/state.ts"
import type { LineupKind } from "../support/cards.ts"
import { chooser, shuffled } from "../support/choices.ts"
import { batting, checkBattingOrder } from "../support/game-checks.ts"
import { playScript, type Stepped } from "../support/games.ts"
import { ball, observed, play } from "../support/plays.ts"
import { codesOf, thirdOutView } from "../support/resolved.ts"
import { fielder, lineupSetup, substitute } from "../support/substitutions.ts"
import { isAction } from "./step-oracle-records.ts"
import { actualState, expectedState } from "./step-oracle-snapshot.ts"

const V = Team.enums.VisitingTeam
const H = Team.enums.HomeTeam
const P = FieldingPosition.enums.Pitcher
const LF = FieldingPosition.enums.LeftField
const FirstBase = FieldingPosition.enums.FirstBase
const R = SubstitutionRoleTag.enums
const D = DesignatedHitterStatus.enums

const seeds = Arbitrary.schema(
  Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 1_000_000 })),
)
const numbers = Arbitrary.array(seeds, { minLength: 16, maxLength: 28 })
const runs = { arbitrary: { runs: 16 } }

/** The full state and resolution agree, including runner references (8.1). */
const checkScoring = (rows: ReadonlyArray<Stepped>) => {
  for (const { event, result, scoredAfter, givenAfter, givenBefore } of rows) {
    expect(givenAfter).toBe(givenBefore)
    if (Result.isFailure(result)) {
      expect(result.failure.event).toEqual(event.ref)
      expect(scoredAfter).toBeUndefined()
      continue
    }
    if (scoredAfter === undefined) expect.unreachable("oracle refused")
    const { after, resolution } = result.success
    expect(actualState(after)).toEqual(expectedState(scoredAfter))
    const resolved = Option.isSome(resolution)
      ? {
          codes: codesOf(result.success),
          thirdOut: thirdOutView(result.success),
        }
      : undefined
    expect(resolved).toEqual(scoredAfter.plain.play)
  }
}

/** All accepted actions preserve the lineup invariants of section 7.8. */
const checkLineups = (rows: ReadonlyArray<Stepped>) => {
  for (const { before, event, result } of rows) {
    if (!isAction(event.event) || Result.isFailure(result)) continue
    for (const team of [V, H]) {
      const lineup = result.success.after.lineups[team]
      const fielders = Object.values(lineup.fielders).flatMap(Option.toArray)
      expect(new Set(lineup.slots).size).toBe(9)
      if (batting(before) !== team) expect(new Set(fielders).size).toBe(9)
      const returns = [...lineup.slots, ...fielders].some((id) =>
        lineup.left.includes(id),
      )
      expect(returns).toBe(false)
    }
  }
}

interface RunCase {
  readonly home: LineupKind
  readonly fieldingRun: ReadonlyArray<EncodedGameEvent>
}

interface Scenario extends RunCase {
  readonly status: DesignatedHitterStatus
  readonly departed: ReadonlyArray<string>
  readonly bannedStarter?: boolean
}

const relief = substitute(H, "R1", fielder(P))
const inSlot = substitute(H, "R1", fielder(P), 6)
const newDh = substitute(H, "DH2", { _tag: R.DesignatedHitter }, 9)
const dhFields = substitute(H, "h9", fielder(LF), 9)

/** Coverage prefixes for the DH triggers and dual-role changes (7.8). */
const scenarios: ReadonlyArray<Scenario> = [
  { home: "none", fieldingRun: [
    inSlot, substitute(H, "L2", fielder(LF), 9),
  ], status: D.NotUsed, departed: ["h6", "h9"] },
  { home: "separate", fieldingRun: [inSlot, dhFields],
    status: D.Ended, departed: ["h6", "h10"] },
  { home: "separate", fieldingRun: [dhFields, inSlot],
    status: D.Ended, departed: ["h6", "h10"] },
  { home: "separate", fieldingRun: [
    substitute(H, "h10", fielder(LF), 6), substitute(H, "h9", fielder(P), 9),
  ], status: D.Ended, departed: ["h6"] },
  { home: "pitcherAsHitter", fieldingRun: [relief],
    status: D.Active, departed: [], bannedStarter: true },
  { home: "pitcherAsHitter", fieldingRun: [newDh],
    status: D.Active, departed: [] },
  { home: "pitcherAsHitter", fieldingRun: [relief, newDh],
    status: D.Active, departed: ["h9"], bannedStarter: true },
]

/** Check the accepted coverage prefix and continue with generated events. */
const checkScenario = (
  script: ReadonlyArray<number>, scenario: Scenario, visitor: LineupKind,
) => {
  const prefix = [
    substitute(V, "wrongfielder", fielder(P), 1),
    substitute(H, "wrongph", { _tag: R.PinchHitter }, 1),
    ...scenario.fieldingRun,
    play(BatterResult.enums.Double, "v1"),
    substitute(V, "PR", { _tag: R.PinchRunner }, 1),
    observed(1, 2),
    substitute(V, "PH", { _tag: R.PinchHitter }, 2),
    ball,
  ]
  const rows = playScript(script, {
    setup: lineupSetup(scenario.home, visitor), prefix,
  })
  checkScoring(rows)
  checkBattingOrder(rows)
  checkLineups(rows)
  for (const index of [0, 1]) {
    const attempt = rows[index]?.result
    expect(attempt !== undefined && Result.isFailure(attempt)).toBe(true)
  }
  const boundary = rows[scenario.fieldingRun.length + 2]?.result
  if (boundary === undefined || Result.isFailure(boundary)) {
    return expect.unreachable("generated fielding run refused")
  }
  const defense = boundary.success.after.lineups[H]
  expect(defense).toMatchObject({
    designatedHitterStatus: scenario.status,
    pitcherMayNotReturn: scenario.bannedStarter ?? false,
  })
  expect(new Set(defense.left)).toEqual(new Set(scenario.departed))
  const battingChange = rows[prefix.length - 1]?.result
  if (battingChange === undefined || Result.isFailure(battingChange)) {
    return expect.unreachable("generated batting run refused")
  }
  expect(battingChange.success.after.plateAppearance.batters)
    .toEqual([{ player: "PH", count: Option.some({ balls: 1, strikes: 2 }) }])
  const runner = Option.getOrUndefined(battingChange.success.after.bases.second)
  expect(runner?.player).toBe("PR")
}

it.prop("the independent scorer agrees through generated lineup changes",
  [numbers, seeds],
  ([script, seed]) => {
    const scenario = scenarios[seed % scenarios.length] ?? scenarios[0]
    const visitors: ReadonlyArray<LineupKind> =
      ["none", "separate", "pitcherAsHitter"]
    if (scenario === undefined) return expect.unreachable("missing scenario")
    checkScenario(script, scenario, visitors[seed % 3] ?? "none")
  }, runs)

it.prop("generated DH assignments agree during an open pitching change",
  [seeds], ([seed]) => {
    const setup = lineupSetup("separate")
    const prefix = [relief, substitute(H, "R2", fielder(P))]
    const script = [0, 1, 2, 3].map((offset) => (seed + offset) * 5)
    checkScoring(playScript(script, { setup, prefix }))
  }, runs)

it("the generated coverage prefixes all apply", () => {
  for (const scenario of scenarios) checkScenario([], scenario, scenario.home)
})

/** Ignore the first substitution's reference when comparing two orders. */
const withoutFirstEvent = (state: GameState) => ({
  ...state,
  plateAppearance: { ...state.plateAppearance, firstEvent: Option.none() },
})

/** Distinct assignments in each lineup kind (property 4). */
const commutativeCases = (
  seed: number, offset: number, position: FieldingPosition,
): ReadonlyArray<RunCase> => [
  { home: "none", fieldingRun: [
    substitute(H, `R${String(seed)}`, fielder(P), offset),
    substitute(H, `F${String(seed)}`, fielder(position), 9),
  ] },
  { home: "separate", fieldingRun: [
    substitute(H, "h2", fielder(P), 2),
    substitute(H, "h9", fielder(FirstBase), 9),
  ] },
  { home: "separate", fieldingRun: [
    substitute(H, "h10", fielder(LF), 6),
    substitute(H, "h9", fielder(P), 9),
  ] },
  { home: "pitcherAsHitter", fieldingRun: [dhFields, inSlot] },
]

it.prop("distinct assignments commute through the next pitch (property 4)",
  [seeds], ([seed]) => {
    const choose = chooser(seed)
    const offset = choose(7) + 1
    const order = Object.values(FieldingPosition.enums).slice(1)
    const position = order[offset - 1] ?? LF
    const cases = commutativeCases(seed, offset, position)
    const example = cases[seed % cases.length]
    if (example === undefined) return expect.unreachable("missing run")
    const setup = lineupSetup(example.home)
    const evaluate = (events: ReadonlyArray<EncodedGameEvent>) => {
      const rows = playScript([], { setup, prefix: [...events, ball] })
      checkScoring(rows)
      const final = rows[2]?.result
      if (final === undefined || Result.isFailure(final)) {
        return expect.unreachable("generated double switch refused")
      }
      return actualState(final.success.after)
    }
    const first = shuffled(choose, example.fieldingRun)
    const lhs = evaluate(first)
    const rhs = evaluate([...first].reverse())
    expect(withoutFirstEvent(lhs)).toEqual(withoutFirstEvent(rhs))
  }, runs)
