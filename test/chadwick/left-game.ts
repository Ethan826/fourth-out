// A synthetic nine-inning game whose top of the first ends on
// `5(2)/FO/G56` with two out and runners on first and second, the advance
// of the runner from first left unwritten and Chadwick keeping him on
// first (T08a5). The home side scores in the bottom of the first and
// leads when the top of the ninth ends the game. Every other play is an
// out to center field.
import { Array as Arr, Record as Rec, String as Str } from "effect"
import { row, setupText } from "./fixtures.ts"
import type { Row } from "../../tools/chadwick/input.ts"

/** One play: its event text and the row Chadwick would give for it. */
interface Play {
  readonly text: string
  readonly row: Row
}

/** The plays of the top of the first, after `v1` and `v2` single. */
const topOfFirst = (forced: Row): ReadonlyArray<Play> => {
  const onTwo = { BASE1_RUN_ID: "v2", BASE2_RUN_ID: "v1",
    RUN1_DEST_ID: "1", RUN2_DEST_ID: "2" }
  return [
    { text: "S", row: { BAT_ID: "v1", EVENT_CD: "20", BAT_DEST_ID: "1" } },
    { text: "S.1-2", row: { BAT_ID: "v2", EVENT_CD: "20", BAT_DEST_ID: "1",
      BASE1_RUN_ID: "v1", RUN1_DEST_ID: "2" } },
    { text: "8", row: { ...onTwo, BAT_ID: "v3", EVENT_CD: "2" } },
    { text: "8", row: { ...onTwo, BAT_ID: "v4", EVENT_CD: "2",
      OUTS_CT: "1" } },
    { text: "5(2)/FO/G56", row: { ...onTwo, BAT_ID: "v5", EVENT_CD: "19",
      OUTS_CT: "2", BAT_DEST_ID: "1", RUN2_DEST_ID: "0",
      BATTEDBALL_CD: "G", ...forced } },
  ]
}

/** Three outs to center field from the slot after `after`. */
const threeOuts = (prefix: string, after: number): ReadonlyArray<Play> =>
  [0, 1, 2].map((outs) => ({ text: "8", row: {
    BAT_ID: prefix + String((after + outs) % 9 + 1), EVENT_CD: "2",
    OUTS_CT: String(outs) } }))

/** The bottom of the first: `h1` homers, then three outs. */
const bottomOfFirst: ReadonlyArray<Play> = [
  { text: "HR", row: { BAT_ID: "h1", EVENT_CD: "23", BAT_DEST_ID: "4",
    EVENT_RUNS_CT: "1" } },
  ...threeOuts("h", 1),
]

/** Each half's plays with its inning, side and battery filled in. */
const halves = (forced: Row) => {
  const later = [2, 3, 4, 5, 6, 7, 8, 9].flatMap((inning) => {
    const top = { inning, side: "0",
      plays: threeOuts("v", 5 + (inning - 2) * 3) }
    const bottom = { inning, side: "1",
      plays: threeOuts("h", 4 + (inning - 2) * 3) }
    return inning === 9 ? [top] : [top, bottom]
  })
  return [{ inning: 1, side: "0", plays: topOfFirst(forced) },
    { inning: 1, side: "1", plays: bottomOfFirst }, ...later]
}

/**
 * The game's event file and Chadwick rows; `forced` changes the forcing
 * play's row, and `advance` is appended to its text.
 */
export const leftGame = (
  forced: Row = Rec.empty(), advance: string = Str.empty,
) => {
  const lines = [setupText(), "info,date,2023/06/27", "info,number,0"]
  const rows: Array<Row> = Arr.empty()
  for (const { inning, side, plays } of halves(forced)) {
    const defense = side === "0" ? "h" : "v"
    for (const play of plays) {
      const text = play.text === "5(2)/FO/G56" ? play.text + advance : play.text
      const batter = play.row.BAT_ID ?? Str.empty
      lines.push(["play", String(inning), side, batter, "??", Str.empty, text]
        .join(","))
      rows.push(row({ EVENT_ID: String(rows.length + 1),
        INN_CT: String(inning), BAT_HOME_ID: side,
        HOME_SCORE_CT: inning === 1 && side === "0" ? "0" :
          inning === 1 && play.text === "HR" ? "0" : "1",
        PIT_ID: defense + "1", POS2_FLD_ID: defense + "2", ...play.row }))
    }
  }
  const last = rows.at(-1)
  if (last !== undefined) rows[rows.length - 1] = { ...last, GAME_END_FL: "T" }
  return { events: lines.join("\n"), rows }
}
