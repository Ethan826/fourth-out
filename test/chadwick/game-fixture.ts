import { readRows } from "../../tools/chadwick/input.ts"
import { csv } from "./fixtures.ts"
import { csvFile, eventFile } from "./hand-game.ts"

/** A handwritten game, optionally with a crossing on its first third out. */
export const fixture = (inferred = false) => {
  const original = readRows(csvFile)
  if (!inferred) return { events: eventFile, rows: original, csv: csvFile }
  const rows = original.map((each, index) => {
    if (index === 0) return { ...each, EVENT_CD: "22", BAT_DEST_ID: "3" }
    if (index < 4) return { ...each, BASE1_RUN_ID: "", RUN1_DEST_ID: "0",
      BASE3_RUN_ID: "v1", RUN3_DEST_ID: index === 3 ? "4" : "3" }
    return each
  })
  return { events: eventFile.replace("BX,S", "BX,T"), rows, csv: csv(rows) }
}
