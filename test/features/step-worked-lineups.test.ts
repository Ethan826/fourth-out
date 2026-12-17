import { expect, it } from "@effect/vitest"
import { Option } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { DesignatedHitterStatus } from "../../src/domain/designated-hitter.ts"
import { Half, Team } from "../../src/domain/game.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import {
  FieldingPosition, SubstitutionRoleTag,
} from "../../src/domain/positions.ts"
import {
  BattingSlotChanged, PitcherAsDesignatedHitterAfterStart, ReentryNotAllowed,
} from "../../src/features/step.ts"
import { fieldersOf, legalCard, player, slotsOf } from "../support/cards.ts"
import { ball, play } from "../support/plays.ts"
import { refuses } from "../support/refusals.ts"
import { workedLineup } from "../support/worked-lineup.ts"
import { after, at, playerId, seeded } from "../support/step.ts"
import {
  battingSlot, fielder, lineupSetup, substitute,
} from "../support/substitutions.ts"

const H = Team.enums.HomeTeam
const V = Team.enums.VisitingTeam
const D = DesignatedHitterStatus.enums
const R = SubstitutionRoleTag.enums
const P = FieldingPosition.enums

it("section 7.8: BP stays Baltimore's DH after R2 enters, then PH takes over",
  () => {
    const base = lineupSetup("pitcherAsHitter")
    const card = legalCard("pitcherAsHitter", "b")
    const bp = player("bp", "BP")
    const setup = { ...base, lineups: { ...base.lineups, [H]: {
      ...card,
      slots: slotsOf([...card.slots.slice(0, 8), bp]),
      fielders: { ...card.fielders, [P.Pitcher]: bp },
    } } }
    const game = workedLineup(setup, { outs: 2, due: { [H]: 9 } })
    const sub = at("2@A#0", substitute(H, "r2", fielder(P.Pitcher)))
    const changed = game.apply(sub)
    expect(changed.lineups[H].fielders.pitcher)
      .toEqual(Option.some(playerId("r2")))
    expect(changed.lineups[H].slots[8]).toBe("bp")
    expect(changed.lineups[H].left).toEqual([])
    const third = at("3@A#0", play(BatterResult.enums.FieldedOut, "v1"))
    const batting = game.apply(third)
    expect(batting.plateAppearance.batter).toBe("bp")
    const pinch = at("4@A#0", substitute(H, "ph", { _tag: R.PinchHitter }, 9))
    const entered = game.apply(pinch)
    expect(entered.lineups[H].slots[8]).toBe("ph")
    expect(entered.lineups[H].left).toEqual([])
    const closed = game.apply(at("5@A#0", ball))
    expect(closed.lineups[H].left).toEqual(["bp"])
    expect(closed.lineups[H].designatedHitterStatus).toBe(D.Active)

    const inSlot = workedLineup(setup, { outs: 2, due: { [H]: 9 } })
    const r2Bats = at("2@A#0", substitute(H, "r2", fielder(P.Pitcher), 4))
    const ended = inSlot.apply(r2Bats)
    expect(ended.lineups[H].designatedHitterStatus).toBe(D.Ended)
    expect(ended.lineups[H].slots[3]).toBe("r2")
  },
)

/** Detroit's illustrative separate-DH card (section 7.8). */
const detroit = () => {
  const base = lineupSetup("none")
  const card = legalCard("separate", "d")
  const morris = player("morrj001", "Morris")
  return { ...base, lineups: { ...base.lineups, [V]: {
    ...card,
    designatedHitterSlot: 7,
    fielders: fieldersOf([
      morris, player("d1"), player("d3"), player("d2"), player("d4"),
      player("d5"), player("d6"), player("d9"), player("d8"),
    ]),
  } } }
}

it.each([false, true])(
  "section 7.8: D7 takes the mound and Morris moves to first base (%s)",
  (moves) => {
    const game = workedLineup(detroit(), { half: Half.enums.Bottom })
    const d7 = at("2@A#0", substitute(V, "d7", fielder(P.Pitcher), 7))
    const changed = game.apply(d7)
    expect(changed.lineups[V].designatedHitterStatus).toBe(D.Ended)
    expect(changed.lineups[V].slots[6]).toBe("d7")
    expect(changed.lineups[V].fielders.pitcher)
      .toEqual(Option.some(playerId("d7")))
    expect(changed.lineups[V].left).toEqual([])
    const dh = at("3@A#0", substitute(V, "d7", { _tag: R.DesignatedHitter }, 7))
    game.refuse(dh, new PitcherAsDesignatedHitterAfterStart({
      event: dh.ref, team: V, player: playerId("d7"),
    }))
    const morris = at("4@A#0",
      substitute(V, "morrj001", fielder(P.FirstBase), 3))
    const maybeMoved = moves ? game.apply(morris) : changed
    const first = moves ? "morrj001" : "d3"
    expect(maybeMoved.lineups[V].fielders.firstBase)
      .toEqual(Option.some(playerId(first)))
    expect(maybeMoved.lineups[V].slots[2]).toBe(first)
    const done = game.apply(at("5@A#0", ball))
    expect(done.lineups[V].left).toEqual([moves ? "d3" : "morrj001"])
    if (!moves) {
      const reentry = at("6@A#0", substitute(V, "morrj001", fielder(P.Pitcher)))
      game.refuse(reentry, new ReentryNotAllowed({
        event: reentry.ref, team: V, player: playerId("morrj001"),
      }))
    }
  },
)

it.each([R.PinchHitter, R.PinchRunner])(
  "5.11(a)(4): a substitute for the separate DH inherits the role (%s)",
  (role) => {
    const setup = lineupSetup("separate")
    const hitter = role === R.PinchHitter
    const start = seeded({
      half: Half.enums.Bottom, outs: 2, due: { [H]: hitter ? 9 : 1 },
      bases: hitter ? {} : { [Base.enums.Second]: "h9" },
    }, setup)
    const pinch = at("2@A#0", substitute(H, "ph", { _tag: role }, 9))
    const entered = after(start, pinch)
    expect(entered.lineups[H].slots[8]).toBe("ph")
    expect(entered.lineups[H].fielders).toEqual(start.lineups[H].fielders)
    const third = at("3@A#0", play(BatterResult.enums.FieldedOut,
      hitter ? "ph" : "h1"))
    const done = after(entered, third, at("4@A#0", ball))
    expect(done.lineups[H].designatedHitterStatus).toBe(D.Active)
    expect(done.lineups[H].left).toEqual(["h9"])
  },
)

it.each([
  { rule: "5.10(e)", kind: "none", id: "h2", held: 2 },
  { rule: "5.11(a)(6)", kind: "separate", id: "h9", held: 9 },
] satisfies ReadonlyArray<{
  rule: string
  kind: "none" | "separate"
  id: string
  held: number
}>)("$rule: a lineup player cannot pinch-run for a teammate",
  ({ kind, id, held }) => {
    const start = seeded({
      half: Half.enums.Bottom, outs: 2, due: { [H]: 3 },
      bases: { [Base.enums.Second]: "h1" },
    }, lineupSetup(kind))
    const pinch = at("2@A#0", substitute(H, id, { _tag: R.PinchRunner }, 1))
    refuses(start, pinch, new BattingSlotChanged({
      event: pinch.ref, team: H, player: playerId(id), held,
      named: Option.some(battingSlot(1)),
    }))
    const third = at("3@A#0", play(BatterResult.enums.FieldedOut, "h3"))
    const nextPitch = after(start, third, at("4@A#0", ball))
    expect(nextPitch.half).toBe(Half.enums.Top)
    expect(nextPitch.lineups[H]).toEqual(start.lineups[H])
  },
)

it("5.11(a)(9): a pinch hitter who later pitches ends the DH role", () => {
  const start = seeded({
    half: Half.enums.Bottom, outs: 2, due: { [H]: 6 },
  }, lineupSetup("separate"))
  const ph = at("2@A#0", substitute(H, "ph", { _tag: R.PinchHitter }, 6))
  const third = at("3@A#0", play(BatterResult.enums.FieldedOut, "ph"))
  const change = at("4@A#0", substitute(H, "ph", fielder(P.Pitcher), 6))
  const fill = at("5@A#0", substitute(H, "h9", fielder(P.LeftField), 9))
  const fielding = after(start, ph, third, change)
  expect(fielding.lineups[H].designatedHitterStatus).toBe(D.Ended)
  const done = after(fielding, fill, at("6@A#0", ball))
  expect(done.lineups[H].fielders.pitcher).toEqual(Option.some(playerId("ph")))
})
