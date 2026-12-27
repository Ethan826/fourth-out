import { expect, it } from "@effect/vitest"
import { Base } from "../../src/domain/bases.ts"
import { LeftOutReason } from "../../src/domain/export.ts"
import { Team } from "../../src/domain/game.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { boxFourLedger, continued, markedWalk, pitches } from
  "../support/divergence.ts"
import { complete, header, incomplete, playRecords } from "../support/export.ts"
import { boxFourOpening, expectDivergenceFile } from
  "../support/export-divergence.ts"
import { comment, onPitch, play, stolenBase, walk } from "../support/plays.ts"
import { eventRef } from "../support/step.ts"
import { fielder, substitute } from "../support/substitutions.ts"
import { Result } from "effect"
import { ExportOfInconsistentGame, projectForExport } from
  "../../src/features/export.ts"
import { gameOf } from "../support/step-rows.ts"

const fieldedOut = play(BatterResult.enums.FieldedOut, "d1", {
  fielders: [FieldingPosition.enums.LeftField],
})

it("writes the marked foul with the resulting play", () => {
  const result = expectDivergenceFile(boxFourLedger(...pitches("BSBBCFB"),
    continued("F", 3, 2), ...pitches("X"), fieldedOut), boxFourOpening +
    `play,1,0,d1,32,BSBBCFBFX,7
com,"$plate appearance went on after ball four, umpire's count 3-2 (OBR rule 8.02(c))"
`)
  complete(result)
})

it("uses the count before a later in-play pitch", () => {
  const result = expectDivergenceFile(boxFourLedger(...pitches("BSBBCFB"),
    continued("B", 2, 1), ...pitches("X"), fieldedOut), boxFourOpening +
    `play,1,0,d1,31,BSBBCFBBX,7
com,"$plate appearance went on after ball four, umpire's count 2-1 (OBR rule 8.02(c))"
`)
  complete(result)
})

it("names the third strike the umpire passed over", () => {
  const result = expectDivergenceFile(boxFourLedger(...pitches("BBCSS"),
    continued("X", 2, 2), fieldedOut), boxFourOpening +
    `play,1,0,d1,22,BBCSSX,7
com,"$plate appearance went on after strike three, umpire's count 2-2 (OBR rule 8.02(c))"
`)
  complete(result)
})

it("writes both notes in game order when two marked pitches share a line", () => {
  const result = expectDivergenceFile(boxFourLedger(...pitches("BSBBCFB"),
    continued("B", 3, 2), continued("X", 2, 1), fieldedOut), boxFourOpening +
    `play,1,0,d1,21,BSBBCFBBX,7
com,"$plate appearance went on after ball four, umpire's count 3-2 (OBR rule 8.02(c))"
com,"$plate appearance went on after ball four, umpire's count 2-1 (OBR rule 8.02(c))"
`)
  complete(result)
})

it("writes the pitch note before the walk note on the same line", () => {
  const result = expectDivergenceFile(boxFourLedger(...pitches("BBBB"),
    continued("B", 2, 2), markedWalk("d1")), boxFourOpening +
    `play,1,0,d1,22,BBBBB,W
com,"$plate appearance went on after ball four, umpire's count 2-2 (OBR rule 8.02(c))"
com,"$walk awarded with the count 3-2 (OBR rule 8.02(c))"
`)
  complete(result)
})

it("gives a marked pitch to the NP before a comment and writes its note once", () => {
  const result = expectDivergenceFile(boxFourLedger(...pitches("BSBBCFB"),
    continued("B", 2, 1), comment("scorer note"), markedWalk("d1")),
  boxFourOpening +
    `play,1,0,d1,31,BSBBCFBB,NP
com,"$plate appearance went on after ball four, umpire's count 2-1 (OBR rule 8.02(c))"
com,"scorer note"
play,1,0,d1,21,BSBBCFBB.,W
com,"$walk awarded with the count 3-1 (OBR rule 8.02(c))"
`)
  complete(result)
})

it("gives the marked pitch to the steal and retains its count for the walk", () => {
  const ledger = boxFourLedger(walk("d1"), ...pitches("BSBBCFB"),
    continued("B", 2, 1), onPitch([stolenBase(Base.enums.Second)]),
    markedWalk("d2"))
  const result = expectDivergenceFile(ledger, boxFourOpening +
    `play,1,0,d1,00,,W
play,1,0,d2,21,BSBBCFBB,SB2
com,"$plate appearance went on after ball four, umpire's count 2-1 (OBR rule 8.02(c))"
play,1,0,d2,21,BSBBCFBB.,W
com,"$walk awarded with the count 3-1 (OBR rule 8.02(c))"
`)
  expect(playRecords(result).at(1)?.sources).toContainEqual(eventRef("10@A#0"))
  complete(result)
})

it("omits a comment during a pending result and writes the next pitch's note", () => {
  const result = expectDivergenceFile(boxFourLedger(...pitches("BBBB"),
    comment("pending"), continued("B", 3, 0), walk("d1")), boxFourOpening +
    `play,1,0,d1,30,BBBBB,W
com,"$plate appearance went on after ball four, umpire's count 3-0 (OBR rule 8.02(c))"
`)
  expect(result.projection.leftOut).toEqual([
    { event: eventRef("6@A#0"), reason: LeftOutReason.enums.NotInSubset },
  ])
  complete(result)
})

it("omits a marked pitch still held at the end, along with its note", () => {
  const result = expectDivergenceFile(boxFourLedger(...pitches("BBBB"),
    continued("B", 2, 1)), boxFourOpening)
  expect(result.projection.leftOut).toEqual(
    ["2@A#0", "3@A#0", "4@A#0", "5@A#0", "6@A#0"].map((ref) => ({
      event: eventRef(ref), reason: LeftOutReason.enums.NotInSubset,
    })))
  incomplete(result)
})

it("refuses a substitution during the terminal pitch's pending result", () => {
  const ledger = boxFourLedger(...pitches("BBBB"),
    substitute(Team.enums.HomeTeam, "replacement",
      fielder(FieldingPosition.enums.CenterField), 1),
    continued("B", 3, 0), walk("d1"))
  expect(projectForExport(gameOf(ledger), header)).toEqual(Result.fail(
    new ExportOfInconsistentGame({ refused: eventRef("6@A#0") }),
  ))
})
