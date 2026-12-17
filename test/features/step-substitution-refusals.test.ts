import { expect, it } from "@effect/vitest"
import { Option } from "effect"
import { BattingSlot, Half, Team } from "../../src/domain/game.ts"
import { PendingResult, PitchOutcome } from "../../src/domain/pitch.ts"
import {
  FieldingPosition, SubstitutionRoleTag,
} from "../../src/domain/positions.ts"
import {
  BattingSlotChanged,
  NobodyToPinchFor,
  PitcherMayNotReturn,
  PitcherMayPinchOnlyForDesignatedHitter,
  RoleNotForSide,
  SubstitutionBeforePlay,
} from "../../src/features/step.ts"
import { ball, thrown } from "../support/plays.ts"
import { refuses } from "../support/refusals.ts"
import { after, at, playerId } from "../support/step.ts"
import {
  battingSlot, fielder, lineupGame, substitute,
} from "../support/substitutions.ts"

const H = Team.enums.HomeTeam
const V = Team.enums.VisitingTeam
const R = SubstitutionRoleTag.enums
const P = FieldingPosition.enums.Pitcher

it("SubstitutionBeforePlay precedes RoleNotForSide", () => {
  const start = lineupGame("none")
  const contact = at("2@A#0", thrown(PitchOutcome.enums.InPlay))
  const wrong = at("3@A#0", substitute(H, "ph", { _tag: R.PinchHitter }, 1))
  refuses(after(start, contact), wrong, new SubstitutionBeforePlay({
    event: wrong.ref, pending: PendingResult.enums.BallInPlay,
  }))
})

it("RoleNotForSide precedes a departed player's reentry refusal", () => {
  const start = lineupGame("none")
  const pinch = at("2@A#0", substitute(V, "ph", { _tag: R.PinchHitter }, 1))
  const retired = after(start, pinch, at("3@A#0", ball))
  expect(retired.lineups[V].left).toEqual(["v1"])
  const wrong = at("4@A#0", substitute(V, "v1", fielder(P), 1))
  refuses(retired, wrong, new RoleNotForSide({
    event: wrong.ref, team: V, role: R.Fielder,
  }))
})

it("a pitcher displaced from his slot cannot reclaim it inside the same run",
  () => {
    const start = lineupGame("pitcherAsHitter")
    const dh = at("2@A#0", substitute(H, "dh", { _tag: R.DesignatedHitter }, 9))
    const before = after(start, dh)
    const old = at("3@A#0", substitute(H, "h9", fielder(P), 9))
    refuses(before, old, new BattingSlotChanged({
      event: old.ref, team: H, player: playerId("h9"),
      held: 9, named: BattingSlot.makeOption(9),
    }))
    const omitted = at("4@A#0", substitute(H, "h9", fielder(P)))
    refuses(before, omitted, new BattingSlotChanged({
      event: omitted.ref, team: H, player: playerId("h9"),
      held: 9, named: Option.none(),
    }))
  },
)

it("PitcherMayNotReturn precedes BattingSlotChanged", () => {
  const start = lineupGame("pitcherAsHitter")
  const relief = at("2@A#0", substitute(H, "r1", fielder(P)))
  const before = after(start, relief, at("3@A#0", ball))
  const wrong = at("4@A#0", substitute(H, "h9", fielder(P)))
  refuses(before, wrong, new PitcherMayNotReturn({
    event: wrong.ref, team: H, player: playerId("h9"),
  }))
})

it("BattingSlotChanged precedes the pitcher's pinch restriction", () => {
  const before = lineupGame("pitcherAsHitter", "none", {
    half: Half.enums.Bottom, due: { [H]: 5 },
  })
  const wrong = at("4@A#0", substitute(H, "h9", { _tag: R.PinchHitter }, 5))
  refuses(before, wrong, new BattingSlotChanged({
    event: wrong.ref, team: H, player: playerId("h9"),
    held: 9, named: BattingSlot.makeOption(5),
  }))
})

it("the pitcher's pinch restriction precedes NobodyToPinchFor", () => {
  const before = lineupGame("separate", "none", { half: Half.enums.Bottom })
  const wrong = at("2@A#0", substitute(H, "h10", { _tag: R.PinchHitter }, 5))
  refuses(before, wrong, new PitcherMayPinchOnlyForDesignatedHitter({
    event: wrong.ref, team: H, player: playerId("h10"), slot: battingSlot(5),
  }))
})

it("a batter cannot pinch-hit for himself or a batter in another slot", () => {
  const before = lineupGame("none")
  const names: ReadonlyArray<readonly [string, number]> = [["v1", 1], ["ph", 2]]
  for (const [id, slot] of names) {
    const change = at("2@A#0", substitute(V, id, { _tag: R.PinchHitter }, slot))
    refuses(before, change, new NobodyToPinchFor({
      event: change.ref, team: V, player: playerId(id), slot: battingSlot(slot),
    }))
  }
})
