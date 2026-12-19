import { Record as Rec, Result, String as Str } from "effect"
import { expect } from "@effect/vitest"
import { encodeGameEvent } from "../../src/domain/events.ts"
import type { Row } from "../../tools/chadwick/input.ts"
import { translate } from "../../tools/chadwick/translate.ts"
import { addCounts, type Counts } from "../../tools/chadwick/problem.ts"
import { isCreditCount } from "../../tools/chadwick/credit-check.ts"

/** Empty Chadwick fielding-credit columns for synthetic rows. */
export const emptyCreditColumns = (): Row => Object.fromEntries(
  Object.entries({ PO: 3, ASS: 10, ERR: 3 }).flatMap(([prefix, size]) =>
    Array.from({ length: size }, (_, index) =>
      [Str.ReducerConcat.combineAll([prefix, String(index + 1), "_FLD_CD"]),
        "0"])))

/** A row at the start of the first inning with optional overrides. */
export const row = (changes: Row = {}): Row => ({
  GAME_ID: "TEST2023001", EVENT_ID: "1", EVENT_CD: "2",
  INN_CT: "1", BAT_HOME_ID: "0", OUTS_CT: "0",
  AWAY_SCORE_CT: "0", HOME_SCORE_CT: "0",
  BASE1_RUN_ID: "", BASE2_RUN_ID: "", BASE3_RUN_ID: "",
  BAT_ID: "v1", PIT_ID: "h1", POS2_FLD_ID: "h2",
  BAT_DEST_ID: "0", RUN1_DEST_ID: "0", RUN2_DEST_ID: "0",
  RUN3_DEST_ID: "0", FLD_CD: "0", BATTEDBALL_CD: "",
  COUNT_TX: "??", PITCH_SEQ_TX: "", EVENT_RUNS_CT: "0",
  GAME_END_FL: "F", ...emptyCreditColumns(), ...changes,
})

/** Asserts every encoded field of the full translation and retains readings. */
export const expectEvent = (
  input: Row, text: string, expected: object, counts: Counts = {},
  onPitch = false,
) => {
  const readings: Counts = Rec.empty()
  const translated = translate(input, text, onPitch, readings)
  addCounts(counts, Object.fromEntries(Object.entries(readings)
    .filter(([name]) => !isCreditCount(name))))
  expect(Result.flatMap(translated, encodeGameEvent))
    .toEqual(Result.succeed(expected))
}

/** A non-DH starting lineup on each side, with quoted names. */
export const setupText = (id = "TEST2023001") => [
  "id," + id, "info,visteam,VIS", "info,hometeam,HOM", "info,usedh,false",
  ...["v", "h"].flatMap((prefix, side) => Array.from({ length: 9 },
    (_, index) => {
      const slot = String(index + 1)
      return ["start", prefix + slot, '"Name, ' + slot + '"',
        String(side), slot, slot].join(",")
    })),
].join("\n")

/** Encodes synthetic rows with all their keys in the header. */
export const csv = (rows: ReadonlyArray<Row>) => {
  const keys = Array.from(new Set(rows.flatMap(Object.keys)))
  return [keys.join(","), ...rows.map((each) =>
    keys.map((key) => '"' + (each[key] ?? "").replaceAll('"', '""') + '"')
      .join(","))].join("\n")
}
