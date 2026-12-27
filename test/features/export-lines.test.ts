import { expect, it } from "@effect/vitest"
import { Option } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { LeftOutReason } from "../../src/domain/export.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { Team } from "../../src/domain/game.ts"
import { FieldingPosition, SubstitutionRoleTag } from
  "../../src/domain/positions.ts"
import { complete, extend, incomplete, ledgerOf, playRecords, projected } from
  "../support/export.ts"
import { ball, between, comment, observed, onPitch, override, play, reached, strike,
  strikeout, thrown, walk, wildPitch } from "../support/plays.ts"
import { fielder, substitute } from "../support/substitutions.ts"
import { eventRef } from "../support/step.ts"
import { boxFour, signaledWalk } from "../support/worked/section-13-1.ts"
import { pitchingChange } from "../support/worked/section-13-5.ts"

const R = BatterResult.enums
const reasons = LeftOutReason.enums
const signal = play(R.IntentionalWalkSignaled, "d1")
const pitcher = substitute(Team.enums.VisitingTeam, "r1",
  fielder(FieldingPosition.enums.Pitcher))
const ripkenWalk = [ball, ball, ball, ball, walk("ripkc001")]
const first = Base.enums.First
const second = Base.enums.Second
const opening = 'id,BAL198206270\nversion,2\ninfo,visteam,DET\n' +
  'info,hometeam,BAL\ninfo,date,1982/06/27\ninfo,number,0\ninfo,usedh,true\n' +
  'start,d1,"D1",0,1,8\nstart,d2,"D2",0,2,4\nstart,d3,"D3",0,3,6\n' +
  'start,d4,"D4",0,4,3\nstart,d5,"D5",0,5,7\nstart,d6,"D6",0,6,5\n' +
  'start,d7,"D7",0,7,10\nstart,d8,"D8",0,8,9\nstart,d9,"Bill Fahey",0,9,2\n' +
  'start,morrj001,"Jack Morris",0,0,1\n' +
  'start,bumba001,"Al Bumbry",1,1,8\nstart,b2,"Jim Dwyer",1,2,9\n' +
  'start,b3,"John Lowenstein",1,3,7\nstart,murre001,"Eddie Murray",1,4,3\n' +
  'start,ripkc001,"Cal Ripken",1,5,6\nstart,b6,"Terry Crowley",1,6,5\n' +
  'start,b7,"Joe Nolan",1,7,2\nstart,b8,"Lenn Sakata",1,8,4\n' +
  'start,b9,"B9",1,9,10\nstart,bp,"BP",1,0,1\n'
const boxFourText = "play,1,0,d1,00,,K\nplay,1,0,d2,00,,63\n" +
  "play,1,0,d3,00,,8\nplay,1,1,bumba001,00,,K\n" +
  "play,1,1,b2,00,,S4\nplay,1,1,b3,00,,S7.1-2\n" +
  "play,1,1,murre001,00,I,PB.2-3;1-2\n" +
  "play,1,1,murre001,30,I.III,IW\n"

it("case 1 writes the empty NP, substitution and Ripken's whole pitch field",
  () => {
    const result = projected(extend(boxFour, pitcher, ...ripkenWalk))
    complete(result)
    expect(result.text).toEqual(opening + boxFourText +
      'play,1,1,ripkc001,00,,NP\nsub,r1,"r1",0,0,1\n' +
      "play,1,1,ripkc001,30,.BBBB,W.3-H;2-3;1-2\n")
    expect(playRecords(result).at(-2)?.sources).toEqual([])
    expect(result.projection.records.at(-2)?.sources)
      .toEqual([eventRef("10@A#0")])
  })

it("case 2 writes the ball before a comment and repeats it on the walk", () => {
  const result = projected(ledgerOf(ball, comment("note"), ball, ball, ball,
    walk("d1")))
  complete(result)
  expect(result.text).toEqual(opening +
    'play,1,0,d1,10,B,NP\ncom,"note"\nplay,1,0,d1,30,B.BBB,W\n')
  expect(playRecords(result)[0]?.sources).toEqual([eventRef("2@A#0")])
})

it("case 3 writes both NP lines before the signaled walk", () => {
  const result = projected(ledgerOf(ball, observed(2, 1), signal))
  complete(result)
  expect(result.text).toEqual(opening + "play,1,0,d1,10,B,NP\n" +
    "play,1,0,d1,21,,NP\nplay,1,0,d1,31,B..VV,IW\n")
  expect(playRecords(result).at(-1)?.awards).toEqual(Option.some(2))
})

it("writes trailing awards separately from thrown automatic balls", () => {
  const result = projected(signaledWalk)
  complete(result)
  expect(result.text).toContain("play,1,1,murre001,31,BCVVV,IW.2-3;1-2\n")
  const automatic = projected(ledgerOf(
    thrown(PitchOutcome.enums.AutomaticBall), signal))
  complete(automatic)
  expect(automatic.text).toContain("play,1,0,d1,10,V,NP\n" +
    "play,1,0,d1,30,V.VVV,IW\n")
})

it("refuses the held pitches and signaled walk at an unknown count", () => {
  const result = projected(ledgerOf(thrown(PitchOutcome.enums.Unknown), signal,
    comment("after"), strikeout("d2")))
  incomplete(result)
  expect(playRecords(result)).toEqual([])
  expect(result.projection.leftOut).toEqual([
    { event: eventRef("2@A#0"), reason: reasons.ReimportRefused },
    { event: eventRef("3@A#0"), reason: reasons.ReimportRefused },
    { event: eventRef("4@A#0"), reason: reasons.ReimportStateDiffers },
    { event: eventRef("5@A#0"), reason: reasons.ReimportStateDiffers },
  ])
})

it("preserves the flushed pitch and comment when a later play fails", () => {
  const result = projected(ledgerOf(ball, comment("note"),
    thrown(PitchOutcome.enums.Unknown), signal, strikeout("d2")))
  incomplete(result)
  expect(result.text.endsWith('play,1,0,d1,10,B,NP\ncom,"note"\n')).toBe(true)
  expect(result.projection.leftOut).toEqual([
    { event: eventRef("4@A#0"), reason: reasons.ReimportRefused },
    { event: eventRef("5@A#0"), reason: reasons.ReimportRefused },
    { event: eventRef("6@A#0"), reason: reasons.ReimportStateDiffers },
  ])
})

it("writes the unknown checkpoint of an ordinary batter play", () => {
  const result = projected(ledgerOf(thrown(PitchOutcome.enums.Unknown), strike,
    strikeout("d1")))
  complete(result)
  expect(result.text.endsWith("play,1,0,d1,??,UC,K\n")).toBe(true)
})

it.each([
  [ [ball, ball, ball, ball], walk("d1"), "30,BBBB,W" ],
  [ [strike, strike, strike], strikeout("d1"), "02,CCC,K" ],
])("keeps terminal pitches together across a comment", (pitches, play, field) => {
  const result = projected(ledgerOf(...pitches, comment("note"), play))
  complete(result)
  expect(result.text).toContain(`play,1,0,d1,${field}\n`)
  expect(result.projection.leftOut).toEqual([
    { event: eventRef(`${String(pitches.length + 2)}@A#0`),
      reason: reasons.NotInSubset },
  ])
})

it("refuses a decreasing observed count, after flushing its held pitch", () => {
  const result = projected(ledgerOf(ball, observed(0, 0), signal))
  incomplete(result)
  expect(result.text).toContain("play,1,0,d1,10,B,NP\n")
  expect(result.projection.leftOut).toEqual([
    { event: eventRef("3@A#0"), reason: reasons.ReimportRefused },
    { event: eventRef("4@A#0"), reason: reasons.ReimportStateDiffers },
  ])
})

it("writes equal observed counts, ignoring the first event reference", () => {
  const empty = projected(ledgerOf(observed(0, 0)))
  complete(empty)
  expect(empty.text).toContain("play,1,0,d1,00,,NP\n")
  const equal = projected(ledgerOf(ball, observed(1, 0)))
  complete(equal)
  expect(equal.text).toContain("play,1,0,d1,10,B,NP\nplay,1,0,d1,10,,NP\n")
})

it("lists trailing pitches and writes comments without an extra NP", () => {
  const held = projected(ledgerOf(ball))
  incomplete(held)
  expect(held.projection.leftOut).toEqual([
    { event: eventRef("2@A#0"), reason: reasons.NotInSubset },
  ])
  const note = projected(ledgerOf(comment("note")))
  complete(note)
  expect(playRecords(note)).toEqual([])
  expect(note.text.endsWith('com,"note"\n')).toBe(true)
})

it("repeats the pitch field after a mid-count pitching change", () => {
  const result = projected(pitchingChange)
  complete(result)
  expect(result.text).toContain(
    'play,1,1,ripkc001,20,BB,NP\nsub,r1,"R1",0,0,1\n' +
    "play,1,1,ripkc001,30,BB.BB,W.3-H;2-3;1-2\n")
})

it("marks a continuing foul-fly error in the next line", () => {
  const result = projected(ledgerOf(strike, thrown(PitchOutcome.enums.Foul),
    play(R.FoulFlyError, "d1", { fielders: [FieldingPosition.enums.FirstBase] }),
    ball, ball, ball, ball, walk("d1")))
  complete(result)
  expect(result.text).toContain("play,1,0,d1,01,CF,FLE3\n" +
    "play,1,0,d1,32,CF.BBBB,W\n")
})

it("repeats the appearance pitches under the pinch hitter's identifier", () => {
  const change = substitute(Team.enums.VisitingTeam, "ph",
    { _tag: SubstitutionRoleTag.enums.PinchHitter }, 2)
  const result = projected(ledgerOf(strikeout("d1"), ball, change,
    ball, ball, ball, walk("ph")))
  complete(result)
  expect(result.text).toContain('play,1,0,d2,10,B,NP\nsub,ph,"ph",0,2,11\n' +
    "play,1,0,ph,30,B.BBB,W\n")
})

it("uses pre-pitch checkpoints on both runner and batter lines", () => {
  const foul = thrown(PitchOutcome.enums.Foul)
  const result = projected(ledgerOf(walk("d1"), foul, ball, ball, foul, foul,
    ball, onPitch([wildPitch], { [first]: reached(second) }),
    ball, walk("d2")))
  complete(result)
  expect(result.text).toContain("play,1,0,d2,22,FBBFFB,WP.1-2\n" +
    "play,1,0,d2,32,FBBFFB.B,W\n")
})

it("writes the responsibility override after its runner reaches base", () => {
  const result = projected(ledgerOf(walk("d1"), override(first, "bp")))
  complete(result)
  expect(result.text.endsWith("presadj,bp,1\n")).toBe(true)
})

it("refuses a runner line with a known terminal count and no new pitch", () => {
  const result = projected(ledgerOf(walk("d1"), ball, ball, ball, ball,
    onPitch([wildPitch], { [first]: reached(second) }),
    between([wildPitch], { [second]: reached(Base.enums.Third) }), walk("d2")))
  incomplete(result)
  expect(result.text.endsWith("play,1,0,d2,30,BBBB,WP.1-2\n")).toBe(true)
  expect(result.projection.leftOut).toEqual([
    { event: eventRef("8@A#0"), reason: reasons.ReimportRefused },
    { event: eventRef("9@A#0"), reason: reasons.ReimportStateDiffers },
  ])
})
