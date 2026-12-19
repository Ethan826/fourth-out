import { assert, expect, it } from "@effect/vitest"
import { Array as Arr, Record as Rec, Result } from "effect"
import { Base, DestinationKind, RunnerOrigin } from "../../src/domain/bases.ts"
import { encodeGameEvent } from "../../src/domain/events.ts"
import { BatterResult, BattedBallType, PlayMark, RbiMark, RunMark,
  RunnerPlayKind } from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { encodeEventField } from "../../src/format/retrosheet/index.ts"
import { creditDifferences } from "../../tools/chadwick/credit-oracle.ts"
import { translate } from "../../tools/chadwick/translate.ts"
import type { Row } from "../../tools/chadwick/input.ts"
import { row } from "../chadwick/fixtures.ts"
import { batterPlay, credit, out, reached, type EncodedBatterPlay,
  type EncodedOutcome } from "../support/encoded.ts"
import { readPlay } from "./retrosheet-fixtures.ts"

const { First, Second, Third } = Base.enums
const B = RunnerOrigin.enums.Batter
const { Pitcher, FirstBase, SecondBase, Shortstop } = FieldingPosition.enums
type Group = EncodedOutcome["credits"][number]
const error = (position: FieldingPosition) => ({ position, madeError: true })
const clean = (position: FieldingPosition) => ({ position, madeError: false })
const group = (handlers: Group["handlers"], throwingError = false): Group =>
  ({ handlers, throwingError })
const main = group([clean(FirstBase), error(Pitcher)])
const late = group([error(Pitcher)], true)
const safe = (base: Base, ...credits: ReadonlyArray<Group>): EncodedOutcome =>
  ({ ...reached(base), credits })
const fielded = (batter: EncodedOutcome,
  more: Partial<EncodedBatterPlay> = Rec.empty()) =>
  batterPlay(BatterResult.enums.FieldedOut, "v1", {
    battedBall: { type: BattedBallType.enums.Ground },
    runners: { [B]: batter }, ...more,
  })
const chained = (batter: EncodedOutcome) =>
  batterPlay(BatterResult.enums.FieldedOut, "v1", {
  marks: [PlayMark.enums.ForceOut],
  runners: { [B]: batter, [First]: out(Second, {
    credits: [credit(FirstBase, Shortstop)],
  }) },
})

const mainRow = (changes: Row) => row({ EVENT_CD: "2", BAT_DEST_ID: "1",
  EVENT_OUTS_CT: "0", FLD_CD: "3", BATTEDBALL_CD: "G", ERR_CT: "1",
  ASS1_FLD_CD: "3", ERR1_FLD_CD: "1", ...changes })
const chainRow = (changes: Row) => row({ EVENT_CD: "2", BAT_DEST_ID: "2",
  BASE1_RUN_ID: "v9", EVENT_OUTS_CT: "1", BASE2_FORCE_FL: "T",
  FLD_CD: "3", PO1_FLD_CD: "6", ASS1_FLD_CD: "3", ERR_CT: "1",
  ...changes })

const cases = [
  { play: fielded(safe(First, main)), expected: "3E1/G",
    input: mainRow(Rec.empty()) },
  { play: fielded(safe(First, group([
    clean(FirstBase), clean(SecondBase), error(Pitcher),
  ]))), expected: "34E1/G", input: mainRow({ ASS2_FLD_CD: "4" }) },
  { play: fielded(safe(Second, group([clean(Pitcher), error(FirstBase)]))),
    expected: "1E3/G.B-2", input: mainRow({ BAT_DEST_ID: "2", FLD_CD: "1",
      ASS1_FLD_CD: "1", ERR1_FLD_CD: "3" }) },
  { play: fielded(safe(Third, main, late)), expected: "3E1/G.B-3(E1/TH)",
    input: mainRow({ BAT_DEST_ID: "3", ERR_CT: "2", ERR2_FLD_CD: "1" }) },
  { play: fielded({ _tag: DestinationKind.enums.Home, credits: [main],
    runMark: RunMark.enums.Unearned, rbi: RbiMark.enums.Denied }),
    expected: "3E1/G.B-H(UR)(NR)", input: mainRow({ BAT_DEST_ID: "5",
      EVENT_RUNS_CT: "1" }) },
  { play: fielded({ ...safe(First, main), cause: {
    _tag: RunnerPlayKind.enums.WildPitch, fielders: Arr.empty(),
  } }), expected: "3E1/G.B-1(WP)", input: mainRow(Rec.empty()) },
  { play: fielded(safe(Third, main, late, group([
    clean(Shortstop), error(FirstBase),
  ]))), expected: "3E1/G.B-3(E1/TH)(6E3)", input: mainRow({
    BAT_DEST_ID: "3", ERR_CT: "3", ERR2_FLD_CD: "1", ERR3_FLD_CD: "3",
    ASS2_FLD_CD: "6",
  }) },
  { play: chained(safe(Second, group([error(Shortstop)], true))),
    expected: "36(1)/FO.B-2(E6/TH)", input: chainRow({ ERR1_FLD_CD: "6" }) },
  { play: chained(safe(Second, group([clean(Shortstop), error(Pitcher)]))),
    expected: "36(1)/FO.B-2(6E1)", input: chainRow({ ERR1_FLD_CD: "1",
      ASS2_FLD_CD: "6" }) },
]

const roundTrip = (item: (typeof cases)[number]) => {
  const written = encodeEventField(readPlay(item.play))
  expect(written).toEqual(Result.succeed(item.expected))
  assert(Result.isSuccess(written))
  const counts = Rec.empty<string, number>()
  const event = translate(item.input, written.success, false, counts)
  assert(Result.isSuccess(event))
  expect(counts).toMatchObject({ creditsAgree: 1 })
  expect(creditDifferences(event.success, item.input)).toEqual(Arr.empty())
  const encoded = encodeGameEvent(event.success)
  expect(encoded).toMatchObject({ success: { fielders: Arr.empty(), runners:
    Object.fromEntries(Object.entries(item.play.runners)
      .map(([origin, outcome]) => [origin, { credits: outcome.credits }])),
  } })
}

it.each(cases)("writes and reads every credit group of $expected", roundTrip)

it("writes a chain's two groups on the batter in stored order", () => {
  roundTrip({ play: chained(safe(Second, group([error(Shortstop)], true),
    group([clean(Shortstop), error(Pitcher)]))),
  expected: "36(1)/FO.B-2(E6/TH)(6E1)", input: chainRow({ ERR_CT: "2",
    ERR1_FLD_CD: "6", ERR2_FLD_CD: "1", ASS2_FLD_CD: "6" }) })
})

const refused = [
  { name: "error only", groups: [group([error(Pitcher)])] },
  { name: "clean only", groups: [credit(FirstBase)] },
  { name: "two errors", groups: [group([
    clean(FirstBase), error(Pitcher), error(Shortstop),
  ])] },
  { name: "error before clean",
    groups: [group([error(Pitcher), clean(FirstBase)])] },
  { name: "throwing main error", groups: [group(main.handlers, true)] },
  { name: "clean later group", groups: [main, credit(Shortstop)] },
  { name: "clean first group before mixed group",
    groups: [credit(Shortstop), main] },
  { name: "error-only first group before mixed group", groups: [late, main] },
]

it.each(refused)("refuses $name in stored order", ({ groups }) => {
  expect(encodeEventField(readPlay(fielded(safe(First, ...groups)))))
    .toMatchObject({ failure: { _tag: "MissingBatterFielder",
      field: "play.fielders" } })
})

it("refuses a Throw mark on the main error", () => {
  const play = fielded(safe(First, main), { marks: [PlayMark.enums.Throw] })
  expect(encodeEventField(readPlay(play)))
    .toMatchObject({ failure: { _tag: "MissingBatterFielder" } })
})
