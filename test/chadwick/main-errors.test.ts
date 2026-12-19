import { assert, expect, it } from "@effect/vitest"
import { Array as Arr, Record as Rec, Result } from "effect"
import { Base, DestinationKind, PlateBase, RunnerOrigin } from
  "../../src/domain/bases.ts"
import { encodeGameEvent } from "../../src/domain/events.ts"
import { BatterResult, BattedBallType, RunMark } from
  "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { creditDifferences } from "../../tools/chadwick/credit-oracle.ts"
import { isCreditCount } from "../../tools/chadwick/credit-check.ts"
import type { Row } from "../../tools/chadwick/input.ts"
import { translate, translateLegacy } from "../../tools/chadwick/translate.ts"
import { batterPlay, credit, out, reached, type EncodedOutcome }
  from "../support/encoded.ts"
import { row } from "./fixtures.ts"

const { First, Second, Third } = Base.enums
const B = RunnerOrigin.enums.Batter
const { Pitcher, Catcher, FirstBase, SecondBase, ThirdBase } =
  FieldingPosition.enums
const group = (error: FieldingPosition, clean: ReadonlyArray<FieldingPosition>,
  throwingError = false): EncodedOutcome["credits"][number] => ({
  handlers: Arr.append(
    clean.map((position) => ({ position, madeError: false })),
    { position: error, madeError: true }), throwingError,
})
const main = group(Pitcher, [FirstBase])
const safe = (base: Base, ...credits: EncodedOutcome["credits"]) =>
  ({ ...reached(base), credits })
const input = (changes: Row) => row({ EVENT_CD: "2", BAT_DEST_ID: "1",
  EVENT_OUTS_CT: "0", FLD_CD: "3", BATTEDBALL_CD: "G", ERR_CT: "1",
  ASS1_FLD_CD: "3", ERR1_FLD_CD: "1", ...changes })
const expected = (runners: Parameters<typeof batterPlay>[2]) =>
  batterPlay(BatterResult.enums.FieldedOut, "v1", {
    battedBall: { type: BattedBallType.enums.Ground }, ...runners,
  })

const cases = [
  { text: "3E1/G34", changes: input(Rec.empty()),
    play: expected({ runners: { [B]: safe(First, main) } }) },
  { text: "34E1/G34.2-3", changes: input({ BASE2_RUN_ID: "v9",
    RUN2_DEST_ID: "3", ASS2_FLD_CD: "4" }), play: expected({ runners: {
    [B]: safe(First, group(Pitcher, [FirstBase, SecondBase])),
    [Second]: reached(Third),
  } }) },
  { text: "5E3/G56-", changes: input({ FLD_CD: "5", ASS1_FLD_CD: "5",
    ERR1_FLD_CD: "3" }), play: expected({ runners: {
    [B]: safe(First, group(FirstBase, [ThirdBase])),
  } }) },
  { text: "3E1/G34.B-1", changes: input(Rec.empty()),
    play: expected({ runners: { [B]: safe(First, main) } }) },
  { text: "1E3/G13.B-2", changes: input({ BAT_DEST_ID: "2", FLD_CD: "1",
    ASS1_FLD_CD: "1", ERR1_FLD_CD: "3" }), play: expected({ runners: {
    [B]: safe(Second, group(FirstBase, [Pitcher])),
  } }) },
  { text: "3E1/G3+.2-H(UR)(NR);B-3(E1/TH)", changes: input({
    BASE2_RUN_ID: "v9", RUN2_DEST_ID: "5", BAT_DEST_ID: "3",
    EVENT_RUNS_CT: "1", ERR_CT: "2", ERR2_FLD_CD: "1",
  }), play: expected({ runners: {
    [B]: safe(Third, main, group(Pitcher, Arr.empty(), true)),
    [Second]: { _tag: DestinationKind.enums.Home, credits: Arr.empty(),
      runMark: RunMark.enums.Unearned },
  } }) },
  { text: "3E1/G34S.2XH(152);1-2", changes: input({ BASE1_RUN_ID: "v8",
    BASE2_RUN_ID: "v9", RUN1_DEST_ID: "2", EVENT_OUTS_CT: "1",
    PO1_FLD_CD: "2", ASS2_FLD_CD: "1", ASS3_FLD_CD: "5",
  }), play: expected({ runners: {
    [B]: safe(First, main), [First]: reached(Second),
    [Second]: out(PlateBase.enums.HomePlate, {
      credits: [credit(Pitcher, ThirdBase, Catcher)],
    }),
  } }) },
]

it.each(cases)("places every credit and destination for $text", (item) => {
  const counts = Rec.empty<string, number>()
  const translated = translate(item.changes, item.text, false, counts)
  assert(Result.isSuccess(translated))
  expect(Result.flatMap(translated, encodeGameEvent))
    .toEqual(Result.succeed(item.play))
  expect(creditDifferences(translated.success, item.changes))
    .toEqual(Arr.empty())
  expect(Object.fromEntries(Object.entries(counts).filter(([name]) =>
    isCreditCount(name)))).toEqual({ creditsAgree: 1 })
})

const unread = [
  { text: "3E4/TH/G34S.1-3", reason: "main:$E$/TH", changes: input({
    BASE1_RUN_ID: "v9", RUN1_DEST_ID: "3", ERR1_FLD_CD: "4",
  }) },
  { text: "1E6/TH1/G15.3-H(NR)(UR)", reason: "main:$E$/TH", changes: input({
    BASE3_RUN_ID: "v9", RUN3_DEST_ID: "5", EVENT_RUNS_CT: "1", FLD_CD: "1",
    ASS1_FLD_CD: "1", ERR1_FLD_CD: "6",
  }) },
  { text: "3E1/G34.B-1(63)", reason: "outcomePlacement",
    changes: input(Rec.empty()) },
  { text: "3E1/G34.B-1(E1/THX)", reason: "throwTargetForm",
    changes: input(Rec.empty()) },
  { text: "3E1/G34/E6", reason: "modifierError", changes: input(Rec.empty()) },
  { text: "3E1/G34.B-1(OBS)", reason: "groupForm:OBS",
    changes: input(Rec.empty()) },
  { text: "CSH(2E4)(UR).1-2", reason: "main:CSH($E$)(UR)", changes: row({
    EVENT_CD: "6", BASE3_RUN_ID: "v8", RUN3_DEST_ID: "5", RUN3_CS_FL: "T",
    BASE1_RUN_ID: "v9", RUN1_DEST_ID: "2", ERR1_FLD_CD: "4",
    ASS1_FLD_CD: "2", EVENT_RUNS_CT: "1",
  }) },
  { text: "POCSH(13E6)(UR).1-3", reason: "main:POCSH($E$)(UR)", changes: row({
    EVENT_CD: "8", BASE3_RUN_ID: "v8", RUN3_DEST_ID: "5", RUN3_PK_FL: "T",
    BASE1_RUN_ID: "v9", RUN1_DEST_ID: "3", ERR1_FLD_CD: "6",
    ASS1_FLD_CD: "1", ASS2_FLD_CD: "3", EVENT_RUNS_CT: "1",
  }) },
]

it.each(unread)("keeps the entire legacy play for $text", (item) => {
  const counts = Rec.empty<string, number>()
  const legacyCounts = Rec.empty<string, number>()
  const legacy = translateLegacy(item.changes, item.text, false, legacyCounts)
  assert(Result.isSuccess(legacy))
  expect(translate(item.changes, item.text, false, counts)).toEqual(legacy)
  expect(counts).toEqual({ ...legacyCounts, creditsNotRead: 1,
    [`creditsNotRead:${item.reason}`]: 1 })
})

it("keeps the legacy play when a main-part error is not a fielded out", () => {
  const changes = input({ EVENT_CD: "18" })
  const counts = Rec.empty<string, number>()
  const legacyCounts = Rec.empty<string, number>()
  const translated = translate(changes, "3E1/G34", false, counts)
  expect(Result.flatMap(translated, encodeGameEvent)).toEqual(Result.succeed(
    batterPlay(BatterResult.enums.ReachedOnError, "v1", {
      battedBall: { type: BattedBallType.enums.Ground },
      fielders: [FirstBase], runners: { [B]: reached(First) },
    })))
  expect(translated)
    .toEqual(translateLegacy(changes, "3E1/G34", false, legacyCounts))
  expect(counts).toEqual({ ...legacyCounts, creditsNotRead: 1,
    "creditsNotRead:outcomePlacement": 1 })
})
