import { describe, expect, it } from "@effect/vitest"
import { Result } from "effect"
import type { EncodedGameEvent } from "../../src/domain/events.ts"
import { Team } from "../../src/domain/game.ts"
import type { EncodedGameEntry } from "../../src/domain/game-ledger.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import {
  ExportOfInconsistentGame, projectForExport,
} from "../../src/features/export.ts"
import {
  boxFourLedger, continued, kinds, markedStrikeout, markedWalk, pitches, reentry,
} from "../support/divergence.ts"
import { appended, setupEntry } from "../support/encoded.ts"
import { complete, header } from "../support/export.ts"
import {
  boxFourOpening, expectDivergenceFile, lineupOpening,
} from "../support/export-divergence.ts"
import { ball, play, walk } from "../support/plays.ts"
import { eventRef } from "../support/step.ts"
import { gameOf } from "../support/step-rows.ts"
import {
  fielder, lineupSetup, substitute,
} from "../support/substitutions.ts"

const H = Team.enums.HomeTeam
const { CenterField } = FieldingPosition.enums

/** A game on the section 7.8 cards: h7 replaced, then back in slot 7. */
const lineupLedger = (
  back: EncodedGameEvent,
): ReadonlyArray<EncodedGameEntry> => [
  setupEntry("1@A", lineupSetup("none")),
  ...appended("1@A", 2, [
    substitute(H, "x7", fielder(CenterField), 7), ball, back,
    ball, play(BatterResult.enums.Single, "v1"),
  ]),
]

/** The export's refusal of a ledger whose replay refuses at a reference. */
const refusedAt = (
  ledger: ReadonlyArray<EncodedGameEntry>, text: string,
) => {
  expect(projectForExport(gameOf(ledger), header)).toEqual(Result.fail(
    new ExportOfInconsistentGame({ refused: eventRef(text) }),
  ))
}

describe("a marked event is written with its explanation", () => {
  it("a marked batter play", () => {
    const result = expectDivergenceFile(
      boxFourLedger(...pitches("BCBBC"), markedWalk("d1")), boxFourOpening +
      `play,1,0,d1,31,BCBBC,W
com,"$walk awarded with the count 3-2 (OBR rule 8.02(c))"
`)
    expect(result.projection.leftOut).toEqual([])
    complete(result)
    refusedAt(boxFourLedger(...pitches("BCBBC"), walk("d1")), "7@A#0")
  })

  it("a marked pitch", () => {
    const result = expectDivergenceFile(boxFourLedger(
      ...pitches("BSBBCFB"), continued("B", 3, 2), walk("d1")), boxFourOpening +
      `play,1,0,d1,32,BSBBCFBB,W
com,"$plate appearance went on after ball four, umpire's count 3-2 (OBR rule 8.02(c))"
`)
    expect(result.projection.leftOut).toEqual([])
    complete(result)
    refusedAt(boxFourLedger(...pitches("BSBBCFBB"), walk("d1")), "9@A#0")
  })

  it("a marked substitution", () => {
    const back = reentry(H, "h7", fielder(CenterField), 7)
    const result = expectDivergenceFile(lineupLedger(back), lineupOpening +
      `play,1,0,v1,00,,NP
sub,x7,"x7",1,7,8
play,1,0,v1,10,.B,NP
sub,h7,"h7",1,7,8
com,"$player came back in after leaving the game (OBR rule 5.10(d))"
play,1,0,v1,10,.B.B,S
`)
    expect(result.projection.leftOut).toEqual([])
    complete(result)
    refusedAt(
      lineupLedger(substitute(H, "h7", fielder(CenterField), 7)), "4@A#0")
  })
})

it("writes an intentional walk awarded on three balls", () => {
  const result = expectDivergenceFile(boxFourLedger(...pitches("BBB"),
    play(BatterResult.enums.IntentionalWalk, "d1",
      { divergence: kinds.MissedCountWalk })), boxFourOpening +
    `play,1,0,d1,20,BBB,IW
com,"$walk awarded with the count 3-0 (OBR rule 8.02(c))"
`)
  complete(result)
})

it("writes strikeouts awarded on two strikes and one strike", () => {
  const result = expectDivergenceFile(boxFourLedger(
    ...pitches("BFS"), markedStrikeout("d1"),
    ...pitches("S"), markedStrikeout("d2")), boxFourOpening +
    `play,1,0,d1,11,BFS,K
com,"$strikeout recorded with the count 1-2 (OBR rule 8.02(c))"
play,1,0,d2,00,S,K
com,"$strikeout recorded with the count 0-1 (OBR rule 8.02(c))"
`)
  complete(result)
})

it("accounts for every event of a game with all four divergence kinds", () => {
  const ledger = [
    setupEntry("1@A", lineupSetup("none")),
    ...appended("1@A", 2, [
      substitute(H, "x7", fielder(CenterField), 7),
      ball,
      reentry(H, "h7", fielder(CenterField), 7),
      ...pitches("CBBC"), markedWalk("v1"),
      ...pitches("S"), markedStrikeout("v2"),
      ...pitches("BBBB"), continued("B", 3, 0), walk("v3"),
    ]),
  ]
  const result = expectDivergenceFile(ledger, `id,BAL198206270
version,2
info,visteam,V
info,hometeam,H
info,date,1982/06/27
info,number,0
info,usedh,false
start,v1,"v1",0,1,2
start,v2,"v2",0,2,3
start,v3,"v3",0,3,4
start,v4,"v4",0,4,5
start,v5,"v5",0,5,6
start,v6,"v6",0,6,7
start,v7,"v7",0,7,8
start,v8,"v8",0,8,9
start,v9,"v9",0,9,1
start,h1,"h1",1,1,2
start,h2,"h2",1,2,3
start,h3,"h3",1,3,4
start,h4,"h4",1,4,5
start,h5,"h5",1,5,6
start,h6,"h6",1,6,7
start,h7,"h7",1,7,8
start,h8,"h8",1,8,9
start,h9,"h9",1,9,1
play,1,0,v1,00,,NP
sub,x7,"x7",1,7,8
play,1,0,v1,10,.B,NP
sub,h7,"h7",1,7,8
com,"$player came back in after leaving the game (OBR rule 5.10(d))"
play,1,0,v1,31,.B.CBBC,W
com,"$walk awarded with the count 3-2 (OBR rule 8.02(c))"
play,1,0,v2,00,S,K
com,"$strikeout recorded with the count 0-1 (OBR rule 8.02(c))"
play,1,0,v3,30,BBBBB,W.1-2
com,"$plate appearance went on after ball four, umpire's count 3-0 (OBR rule 8.02(c))"
`)
  expect(result.projection.leftOut).toEqual([])
  complete(result)
})
