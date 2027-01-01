import { expect, it } from "@effect/vitest"
import { Predicate, Result } from "effect"
import { Base, RunnerOrigin } from "../../src/domain/bases.ts"
import { ExportRecordKind, ExportResultKind, LeftOutReason } from "../../src/domain/export.ts"
import { Half, Team } from "../../src/domain/game.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { projectForExport } from "../../src/features/export.ts"
import { currentState, replay } from "../../src/features/replay.ts"
import { planRetrosheetFile } from "../../src/features/retrosheet-file.ts"
import { success } from "../support/decisions.ts"
import { credit, recordEntry } from "../support/encoded.ts"
import { extend, ledgerOf } from "../support/export.ts"
import { ball, comment, home, out, play, strike, strikeout, thrown } from "../support/plays.ts"
import {
  calledPlays, emptyPartialLine, fileHeader, homeGame, omitted, openingText,
  partial, whole, writtenFile,
} from "../support/retrosheet-file.ts"
import { eventRef } from "../support/step.ts"
import { gameOf } from "../support/step-rows.ts"
import { fielder, substitute } from "../support/substitutions.ts"
import { calledForWeather, prefixA } from "../support/worked/section-13-8.ts"
import { dueForStrikeouts } from "../support/worked/setup.ts"

const beforeCall = prefixA.slice(0, -1)
const partialName = "BAL201404010-partial.txt"
const wholeName = "BAL201404010.txt"
const { Top, Bottom } = Half.enums
const reasons = LeftOutReason.enums

it("marks an empty game at the opening position", () => {
  expect(writtenFile(gameOf(ledgerOf()))).toEqual(Result.succeed({
    name: partialName, status: partial(false, 0, { inning: 1, half: Top, outs: 0 }),
    leftOut: [], text: openingText() + emptyPartialLine,
  }))
})

it("marks a complete projection between at-bats as partial", () => {
  const game = gameOf(ledgerOf(strikeout("d1")))
  expect(Predicate.isTagged(success(projectForExport(game, {
    ...fileHeader, id: "BAL201404010",
  })), ExportResultKind.enums.Complete)).toBe(true)
  expect(writtenFile(game)).toEqual(Result.succeed({
    name: partialName, status: partial(false, 0, { inning: 1, half: Top, outs: 1 }),
    leftOut: [],
    text: openingText() + 'play,1,0,d1,00,,K\n' +
      'com,"fourth-out: partial game. The game is not over. The file stops in the top of inning 1 with 1 out."\n',
  }))
})

it("excludes the omitted comment and call from the count in an over game", () => {
  const unknown = thrown(PitchOutcome.enums.Unknown)
  const signal = play(BatterResult.enums.IntentionalWalkSignaled, "d7")
  const note = comment("rain")
  const game = gameOf(extend(beforeCall, unknown, signal, note, calledForWeather))
  expect(writtenFile(game)).toEqual(Result.succeed({
    name: partialName, status: partial(true, 2, { inning: 6, half: Top, outs: 0 }),
    leftOut: [
      omitted("33@A#0", unknown, reasons.ReimportRefused),
      omitted("34@A#0", signal, reasons.ReimportRefused),
      omitted("35@A#0", note, reasons.ReimportStateDiffers),
      omitted("36@A#0", calledForWeather, reasons.ReimportStateDiffers),
    ],
    text: openingText() + calledPlays +
      'com,"fourth-out: partial game. 2 events are left out. The file stops in the top of inning 6 with 0 outs."\n',
  }))
})

it("reports the next half after a written third out and a single omitted pitch", () => {
  const half = ledgerOf(strikeout("d1"), strikeout("d2"), strikeout("d3"))
  const plays = 'play,1,0,d1,00,,K\nplay,1,0,d2,00,,K\nplay,1,0,d3,00,,K\n'
  expect(writtenFile(gameOf(half))).toEqual(Result.succeed({
    name: partialName, status: partial(false, 0, { inning: 1, half: Bottom, outs: 0 }),
    leftOut: [],
    text: openingText() + plays +
      'com,"fourth-out: partial game. The game is not over. The file stops in the bottom of inning 1 with 0 outs."\n',
  }))
  const game = gameOf(extend(half, ball))
  expect(writtenFile(game)).toEqual(Result.succeed({
    name: partialName, status: partial(false, 1, { inning: 1, half: Bottom, outs: 0 }),
    leftOut: [omitted("5@A#0", ball)],
    text: openingText() + plays +
      'com,"fourth-out: partial game. The game is not over. 1 event is left out. The file stops in the bottom of inning 1 with 0 outs."\n',
  }))
})

it("marks one omitted pitch in an over game without saying play continues", () => {
  const game = gameOf(extend(beforeCall, ball, calledForWeather))
  expect(writtenFile(game)).toEqual(Result.succeed({
    name: partialName, status: partial(true, 1, { inning: 6, half: Top, outs: 0 }),
    leftOut: [omitted("33@A#0", ball), omitted("34@A#0", calledForWeather)],
    text: openingText() + calledPlays +
      'com,"fourth-out: partial game. 1 event is left out. The file stops in the top of inning 6 with 0 outs."\n',
  }))
})

const positions = FieldingPosition.enums
const thirdOut = play(BatterResult.enums.FieldedOut, "murre001", {
  fielders: [positions.RightField, positions.FirstBase],
  runners: {
    [Base.enums.Third]: home(1),
    [RunnerOrigin.enums.Batter]: out(Base.enums.First, {
      credits: [credit(positions.RightField, positions.FirstBase)],
      order: 2, forceRemovedAtOut: true,
    }),
  },
})
const beforeThirdOut = ledgerOf(
  strikeout("d1"), strikeout("d2"), strikeout("d3"),
  play(BatterResult.enums.Triple, "bumba001", { fielders: [positions.CenterField] }),
  strikeout("b2"), strikeout("b3"),
)
const writtenBeforeThirdOut = `play,1,0,d1,00,,K
play,1,0,d2,00,,K
play,1,0,d3,00,,K
play,1,1,bumba001,00,,T8
play,1,1,b2,00,,K
play,1,1,b3,00,,K
`

it("stops before an omitted in-play pitch and its third-out play", () => {
  const inPlay = thrown(PitchOutcome.enums.InPlay)
  const game = gameOf(extend(beforeThirdOut, inPlay, thirdOut))
  expect(writtenFile(game)).toEqual(Result.succeed({
    name: partialName, status: partial(false, 2, { inning: 1, half: Bottom, outs: 2 }),
    leftOut: [
      omitted("8@A#0", inPlay, reasons.ReimportRefused),
      omitted("9@A#0", thirdOut, reasons.ReimportRefused),
    ],
    text: openingText() + writtenBeforeThirdOut +
      'com,"fourth-out: partial game. The game is not over. 2 events are left out. The file stops in the bottom of inning 1 with 2 outs."\n',
  }))
})

it("stops before the omitted play that advances to the next inning", () => {
  const game = gameOf(extend(beforeThirdOut, thirdOut))
  const { inning, half, outs } = success(currentState(replay(game)))
  expect({ inning, half, outs }).toEqual({ inning: 2, half: Top, outs: 0 })
  expect(writtenFile(game)).toEqual(Result.succeed({
    name: partialName, status: partial(false, 1, { inning: 1, half: Bottom, outs: 2 }),
    leftOut: [omitted("8@A#0", thirdOut, reasons.ReimportRefused)],
    text: openingText() + writtenBeforeThirdOut +
      'com,"fourth-out: partial game. The game is not over. 1 event is left out. The file stops in the bottom of inning 1 with 2 outs."\n',
  }))
})

it("leaves the pitches already on a substitution NP line in the file", () => {
  const pitcher = substitute(Team.enums.HomeTeam, "rp", fielder(FieldingPosition.enums.Pitcher))
  const game = gameOf(ledgerOf(ball, pitcher, strike))
  expect(writtenFile(game)).toEqual(Result.succeed({
    name: partialName, status: partial(false, 1, { inning: 1, half: Top, outs: 0 }),
    leftOut: [omitted("4@A#0", strike)],
    text: openingText() + 'play,1,0,d1,10,B,NP\nsub,rp,"rp",1,0,1\n' +
      'com,"fourth-out: partial game. The game is not over. 1 event is left out. The file stops in the top of inning 1 with 0 outs."\n',
  }))
})

it("preserves a matching scorer comment and appends an unsourced mark", () => {
  const text = "fourth-out: partial game. The game is not over. The file stops in the top of inning 1 with 1 out."
  const game = gameOf(ledgerOf(comment(text), strikeout("d1")))
  const plan = success(planRetrosheetFile(game, fileHeader))
  const line = `com,"${text}"\n`
  expect(writtenFile(game)).toEqual(Result.succeed({
    name: partialName, status: partial(false, 0, { inning: 1, half: Top, outs: 1 }),
    leftOut: [], text: openingText() + line + 'play,1,0,d1,00,,K\n' + line,
  }))
  const tag = ExportRecordKind.enums.Comment
  expect(plan.records.filter((record) => Predicate.isTagged(record, tag))).toEqual([
    { _tag: tag, sources: [eventRef("2@A#0")], text },
    { _tag: tag, sources: [], text },
  ])
  expect(plan.records.at(-1)).toEqual({ _tag: tag, sources: [], text })
})

it("leaves only the call out of a whole called game", () => {
  expect(writtenFile(gameOf(prefixA))).toEqual(Result.succeed({
    name: wholeName, status: whole, leftOut: [omitted("33@A#0", calledForWeather)],
    text: openingText() + calledPlays,
  }))
})

it("writes a regulation ending at the close of the top half as whole", () => {
  const batters = [
    "d7", "d8", "d9", "b8", "b9", "bumba001",
    "d1", "d2", "d3", "b2", "b3", "murre001",
    "d4", "d5", "d6", "ripkc001", "b6", "b7", "d7", "d8", "d9",
  ]
  const game = gameOf(extend(beforeCall, ...batters.map((batter) => strikeout(batter))))
  expect(writtenFile(game)).toEqual(Result.succeed({
    name: wholeName, status: whole, leftOut: [],
    text: openingText() + calledPlays + `play,6,0,d7,00,,K
play,6,0,d8,00,,K
play,6,0,d9,00,,K
play,6,1,b8,00,,K
play,6,1,b9,00,,K
play,6,1,bumba001,00,,K
play,7,0,d1,00,,K
play,7,0,d2,00,,K
play,7,0,d3,00,,K
play,7,1,b2,00,,K
play,7,1,b3,00,,K
play,7,1,murre001,00,,K
play,8,0,d4,00,,K
play,8,0,d5,00,,K
play,8,0,d6,00,,K
play,8,1,ripkc001,00,,K
play,8,1,b6,00,,K
play,8,1,b7,00,,K
play,9,0,d7,00,,K
play,9,0,d8,00,,K
play,9,0,d9,00,,K
`,
  }))
})

it("writes a walk-off as whole", () => {
  const outs = dueForStrikeouts(51).map((batter) => strikeout(batter))
  const game = gameOf(ledgerOf(...outs, play(BatterResult.enums.HomeRun, "b7")))
  expect(writtenFile(game)).toEqual(Result.succeed({
    name: wholeName, status: whole, leftOut: [],
    text: openingText() + `play,1,0,d1,00,,K
play,1,0,d2,00,,K
play,1,0,d3,00,,K
play,1,1,bumba001,00,,K
play,1,1,b2,00,,K
play,1,1,b3,00,,K
play,2,0,d4,00,,K
play,2,0,d5,00,,K
play,2,0,d6,00,,K
play,2,1,murre001,00,,K
play,2,1,ripkc001,00,,K
play,2,1,b6,00,,K
play,3,0,d7,00,,K
play,3,0,d8,00,,K
play,3,0,d9,00,,K
play,3,1,b7,00,,K
play,3,1,b8,00,,K
play,3,1,b9,00,,K
play,4,0,d1,00,,K
play,4,0,d2,00,,K
play,4,0,d3,00,,K
play,4,1,bumba001,00,,K
play,4,1,b2,00,,K
play,4,1,b3,00,,K
play,5,0,d4,00,,K
play,5,0,d5,00,,K
play,5,0,d6,00,,K
play,5,1,murre001,00,,K
play,5,1,ripkc001,00,,K
play,5,1,b6,00,,K
play,6,0,d7,00,,K
play,6,0,d8,00,,K
play,6,0,d9,00,,K
play,6,1,b7,00,,K
play,6,1,b8,00,,K
play,6,1,b9,00,,K
play,7,0,d1,00,,K
play,7,0,d2,00,,K
play,7,0,d3,00,,K
play,7,1,bumba001,00,,K
play,7,1,b2,00,,K
play,7,1,b3,00,,K
play,8,0,d4,00,,K
play,8,0,d5,00,,K
play,8,0,d6,00,,K
play,8,1,murre001,00,,K
play,8,1,ripkc001,00,,K
play,8,1,b6,00,,K
play,9,0,d7,00,,K
play,9,0,d8,00,,K
play,9,0,d9,00,,K
play,9,1,b7,00,,HR
`,
  }))
})

it("omits a comment across a terminal pitch without marking a whole file", () => {
  const note = comment("omitted\nby projection")
  const changed = recordEntry("2@A", "1@A", "1@A",
    strike, strike, strike, note, strikeout("d1"))
  const game = gameOf([...prefixA.slice(0, 1), changed, ...prefixA.slice(2)])
  expect(writtenFile(game)).toEqual(Result.succeed({
    name: wholeName, status: whole,
    leftOut: [omitted("2@A#3", note), omitted("33@A#0", calledForWeather)],
    text: openingText() + "play,1,0,d1,02,CCC,K\n" +
      calledPlays.slice("play,1,0,d1,00,,K\n".length),
  }))
})

it.each([
  ["b/.. a-lÉ", "bal201404010-partial.txt"],
  ["É/.. -", "201404010-partial.txt"],
])("only uses ASCII letters and digits from %s in the filename", (homeId, name) => {
  expect(writtenFile(homeGame(homeId))).toEqual(Result.succeed({
    name, status: partial(false, 0, { inning: 1, half: Top, outs: 0 }),
    leftOut: [], text: openingText(`${homeId}201404010`, homeId) + emptyPartialLine,
  }))
})
