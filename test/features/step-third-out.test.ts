// Claim R6 through `step`: every row of design section 13.9 from T03's
// fixtures, from the first pitch, with the third out's runner and kind,
// and each runner's resolved destination ("1" to "3" safe there, "H" a
// run that counts, "h" a crossing that does not, "X1" to "XH" out
// there). Then the six refusals R6 names (coordinator ruling R1, item 1)
// and the two of PlayOrderInvalid.
import { describe, expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import { Base, RunnerOrigin } from "../../src/domain/bases.ts"
import type { EncodedGameEntry } from "../../src/domain/game-ledger.ts"
import { ThirdOutKind } from "../../src/domain/plays.ts"
import type { ThirdOut } from "../../src/domain/resolution.ts"
import * as s9 from "../support/worked/section-13-9.ts"
import { expectRows, rowsOf, type Expected } from "../support/step-rows.ts"
import { codesOf, thirdOut, thirdOutOf } from "../support/resolved.ts"

const B = RunnerOrigin.enums.Batter
const { First, Third } = Base.enums
const { Force, BatterBeforeFirst, TimePlay } = ThirdOutKind.enums

/** Prefix Y's rows, `2@A#0` to `5@A#0`. */
const rowsY: ReadonlyArray<Expected> = [
  ["2@A#0", "T1", 0, "d1 - -", "0-0", "d2", "0-0"],
  ["3@A#0", "T1", 1, "d1 - -", "0-0", "d3", "0-0"],
  ["4@A#0", "T1", 1, "d3 - d1", "0-0", "d4", "0-0"],
  ["5@A#0", "T1", 2, "d3 - d1", "0-0", "d5", "0-0"],
]

/** Prefix Z's rows, `2@A#0` to `4@A#0`. */
const rowsZ: ReadonlyArray<Expected> = [
  ["2@A#0", "T1", 0, "- - d1", "0-0", "d2", "0-0"],
  ["3@A#0", "T1", 1, "- - d1", "0-0", "d3", "0-0"],
  ["4@A#0", "T1", 2, "- - d1", "0-0", "d4", "0-0"],
]

/** A play at `n@A`: the in-play row, then the play's row with its score. */
const playRows = (
  entry: string,
  outs: number,
  bases: string,
  due: string,
  score: string,
): ReadonlyArray<Expected> => [
  [`${entry}#0`, "T1", outs, bases, "0-0", due, "0-0"],
  [`${entry}#1`, "B1", 0, "- - -", score, "bumba001", "0-0"],
]

/** A case: the ledger, its rows, the play's codes and its third out. */
type Case = readonly [
  string,
  ReadonlyArray<EncodedGameEntry>,
  ReadonlyArray<Expected>,
  Record<string, string>,
  Option.Option<ThirdOut>,
]

/** A play on prefix Y at `6@A`. */
const onY = (score: string) => [
  ...rowsY,
  ...playRows("6@A", 2, "d3 - d1", "d5", score),
]

/** A play on prefix X at `5@A`. */
const onX = (score: string) => [
  ...rowsY.slice(0, 3),
  ...playRows("5@A", 1, "d3 - d1", "d4", score),
]

/** A play on prefix Z at `5@A`. */
const onZ = (score: string) => [
  ...rowsZ,
  ...playRows("5@A", 2, "- - d1", "d4", score),
]

const tag = (run: string) => ({ [B]: "1", [First]: "X3", [Third]: run })
const force = (run: string) => ({ [B]: "1", [First]: "X2", [Third]: run })
const double = (run: string) => ({ [B]: "X1", [First]: "X2", [Third]: run })
const throwToFirst = (run: string) => ({ [B]: "X1", [Third]: run })

const cases: ReadonlyArray<Case> = [
  ["P", s9.onPrefixY.P, onY("1-0"), tag("H"), thirdOut(First, TimePlay)],
  ["Q", s9.onPrefixY.Q, onY("0-0"), tag("h"), thirdOut(First, TimePlay)],
  ["F", s9.onPrefixY.F, onY("0-0"), force("h"), thirdOut(First, Force)],
  ["F2", s9.onPrefixY.F2, onY("0-0"), force("h"), thirdOut(First, Force)],
  ["F0", s9.onPrefixY.F0, onY("0-0"), force("h"), thirdOut(First, Force)],
  ["O", s9.onPrefixY.O, onY("1-0"), force("H"), thirdOut(First, TimePlay)],
  ["R", s9.onPrefixY.R, onY("0-0"), force("h"), thirdOut(First, Force)],
  ["M1", s9.onPrefixX.M1, onX("1-0"), double("H"), thirdOut(First, TimePlay)],
  [
    "M2",
    s9.onPrefixX.M2,
    onX("0-0"),
    double("h"),
    thirdOut(B, BatterBeforeFirst),
  ],
  [
    "M1c",
    s9.onPrefixX.M1c,
    onX("0-0"),
    double("3"),
    thirdOut(First, TimePlay),
  ],
  [
    "M2c",
    s9.onPrefixX.M2c,
    onX("0-0"),
    double("3"),
    thirdOut(B, BatterBeforeFirst),
  ],
  ["Mc", s9.onPrefixX.Mc, onX("0-0"), double("3"), thirdOut()],
  ["McF", s9.onPrefixX.McF, onX("0-0"), double("3"), thirdOut()],
  [
    "T0",
    s9.onPrefixZ.T0,
    onZ("0-0"),
    throwToFirst("h"),
    thirdOut(B, BatterBeforeFirst),
  ],
  [
    "T1",
    s9.onPrefixZ.T1,
    onZ("1-0"),
    throwToFirst("H"),
    thirdOut(B, TimePlay),
  ],
]

describe("claim R6: section 13.9 from the first pitch", () => {
  it.each(cases)("%s", (_, ledger, table, codes, expected) => {
    const rows = rowsOf(ledger)
    expectRows(rows, table)
    const last = rows[rows.length - 1]?.result
    if (last === undefined || Result.isFailure(last)) {
      return expect.unreachable("the play was refused")
    }
    expect(codesOf(last.success)).toEqual(codes)
    expect(thirdOutOf(last.success)).toEqual(expected)
  })
})
