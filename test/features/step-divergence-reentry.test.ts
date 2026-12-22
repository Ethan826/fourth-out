// A substitution marked as an improper re-entry (T06g rulings 3 to 5; OBR
// rule 5.10(d) read with rule 4.03(c)): applied where the step would
// refuse `ReentryNotAllowed`, with every other check, the slot named the
// one the player held though another bats in it (rule 5.10(a); Chris
// Young, BOS201708250, slot 7). The player leaves the departed, and joins
// them again when a later substitution removes him.
import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { DesignatedHitterStatus } from "../../src/domain/designated-hitter.ts"
import { Team } from "../../src/domain/game.ts"
import {
  FieldingPosition, SubstitutionRoleTag,
} from "../../src/domain/positions.ts"
import {
  BattingSlotChanged,
  DivergenceNotNeeded,
  PitcherMayNotReturn,
  ReentryNotAllowed,
} from "../../src/features/step.ts"
import {
  boxFourLedger, entry, kinds, listed, reentry,
} from "../support/divergence.ts"
import { ball } from "../support/plays.ts"
import { refuses } from "../support/refusals.ts"
import { after, at, playerId } from "../support/step.ts"
import {
  battingSlot, fielder, lineupGame, substitute,
} from "../support/substitutions.ts"

const H = Team.enums.HomeTeam
const { Catcher, CenterField, LeftField, Pitcher } = FieldingPosition.enums

/** h7, the center fielder batting seventh, replaced by x7, then a pitch. */
const departed = () => after(
  lineupGame("none"),
  at("2@A#0", substitute(H, "x7", fielder(CenterField), 7)),
  at("3@A#0", ball),
)

/** h7 back in center field, batting seventh. */
const comesBack = at("4@A#0", reentry(H, "h7", fielder(CenterField), 7))

describe("a marked re-entry", () => {
  it("into the slot he held: applied, the player in the lineup", () => {
    const state = departed()
    expect(state.lineups[H].left).toEqual([playerId("h7")])
    const back = after(state, comesBack)
    expect(back.lineups[H].slots[6]).toBe("h7")
    expect(back.lineups[H].fielders.centerField)
      .toEqual(Option.some(playerId("h7")))
    expect(back.lineups[H].left).toEqual([])
    expect(after(back, at("5@A#0", ball)).lineups[H].left)
      .toEqual([playerId("x7")])
  })

  it("into the slot he held: listed with its reference and 5.10(d)", () => {
    const ledger = boxFourLedger(
      substitute(H, "x7", fielder(Catcher), 7),
      ball,
      reentry(H, "b7", fielder(Catcher), 7),
    )
    expect(listed(ledger)).toEqual([
      entry("4@A#0", kinds.ImproperReentry, "5.10(d)"),
    ])
  })

  it("unmarked: ReentryNotAllowed", () => {
    const unmarked = at("4@A#0", substitute(H, "h7", fielder(CenterField), 7))
    refuses(departed(), unmarked, new ReentryNotAllowed({
      event: unmarked.ref, team: H, player: playerId("h7"),
    }))
  })

  it("into another slot: BattingSlotChanged", () => {
    const elsewhere = at("4@A#0", reentry(H, "h7", fielder(CenterField), 6))
    refuses(departed(), elsewhere, new BattingSlotChanged({
      event: elsewhere.ref, team: H, player: playerId("h7"),
      held: battingSlot(7), named: Option.some(battingSlot(6)),
    }))
  })

  it("of a player who never left: DivergenceNotNeeded", () => {
    const moved = at("2@A#0", reentry(H, "h7", fielder(LeftField), 7))
    refuses(lineupGame("none"), moved, new DivergenceNotNeeded({
      event: moved.ref, kind: kinds.ImproperReentry,
    }))
  })

  it("of a pitcher who may not return: PitcherMayNotReturn", () => {
    const replaced = after(
      lineupGame("pitcherAsHitter"),
      at("2@A#0", substitute(H, "newp", fielder(Pitcher))),
      at("3@A#0", substitute(H, "x9", {
        _tag: SubstitutionRoleTag.enums.DesignatedHitter,
      }, 9)),
      at("4@A#0", ball),
    )
    expect(replaced.lineups[H].left).toContain(playerId("h9"))
    const returns = at("5@A#0", reentry(H, "h9", fielder(Pitcher), 9))
    refuses(replaced, returns, new PitcherMayNotReturn({
      event: returns.ref, team: H, player: playerId("h9"),
    }))
  })
})

describe("after a marked re-entry", () => {
  const back = () => after(departed(), comesBack, at("5@A#0", ball))

  it("a later substitution removes him, and he is departed again", () => {
    const removed = after(
      back(),
      at("6@A#0", substitute(H, "y7", fielder(CenterField), 7)),
      at("7@A#0", ball),
    )
    expect(removed.lineups[H].left).toContain(playerId("h7"))
    const again = at("8@A#0", substitute(H, "h7", fielder(CenterField), 7))
    refuses(removed, again, new ReentryNotAllowed({
      event: again.ref, team: H, player: playerId("h7"),
    }))
  })

  it("a position change for him is applied", () => {
    const swapped = after(
      back(),
      at("6@A#0", substitute(H, "h7", fielder(LeftField), 7)),
      at("7@A#0", substitute(H, "h6", fielder(CenterField), 6)),
      at("8@A#0", ball),
    )
    expect(swapped.lineups[H].fielders.leftField)
      .toEqual(Option.some(playerId("h7")))
    expect(swapped.lineups[H].left).toEqual([playerId("x7")])
    expect(swapped.lineups[H].designatedHitterStatus)
      .toBe(DesignatedHitterStatus.enums.NotUsed)
  })
})
