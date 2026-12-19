import { row } from "./fixtures.ts"
import type { Row } from "../../tools/chadwick/input.ts"

const visiting = { GAME_ID: "BAL198206270", PIT_ID: "bp", POS2_FLD_ID: "b7",
  COUNT_TX: "00", EVENT_OUTS_CT: "1" }
const home = { ...visiting, BAT_HOME_ID: "1",
  PIT_ID: "morrj001", POS2_FLD_ID: "d9" }

/** Independently stated rows from section 13.1's eight plays. */
export const boxRows: ReadonlyArray<Row> = [
  row({ ...visiting, BAT_ID: "d1", EVENT_CD: "3" }),
  row({ ...visiting, BAT_ID: "d2", EVENT_ID: "2", OUTS_CT: "1" }),
  row({ ...visiting, BAT_ID: "d3", EVENT_ID: "3", OUTS_CT: "2" }),
  row({ ...home, BAT_ID: "bumba001", EVENT_ID: "4", EVENT_CD: "3" }),
  row({ ...home, BAT_ID: "b2", EVENT_ID: "5", OUTS_CT: "1", EVENT_CD: "20",
    EVENT_OUTS_CT: "0", BAT_DEST_ID: "1" }),
  row({ ...home, BAT_ID: "b3", EVENT_ID: "6", OUTS_CT: "1", EVENT_CD: "20",
    EVENT_OUTS_CT: "0", BAT_DEST_ID: "1", BASE1_RUN_ID: "b2", RUN1_DEST_ID: "2" }),
  row({ ...home, BAT_ID: "murre001", EVENT_ID: "7", OUTS_CT: "1", EVENT_CD: "10",
    EVENT_OUTS_CT: "0", BASE1_RUN_ID: "b3", BASE2_RUN_ID: "b2",
    RUN1_DEST_ID: "2", RUN2_DEST_ID: "3" }),
  row({ ...home, BAT_ID: "murre001", EVENT_ID: "8", OUTS_CT: "1", EVENT_CD: "15",
    EVENT_OUTS_CT: "0", COUNT_TX: "30", BAT_DEST_ID: "1",
    BASE2_RUN_ID: "b3", BASE3_RUN_ID: "b2", RUN2_DEST_ID: "2", RUN3_DEST_ID: "3" }),
]

/** The four written rows of section 13.9 O's incomplete export. */
export const prefixRows: ReadonlyArray<Row> = [
  row({ ...visiting, BAT_ID: "d1", EVENT_CD: "20", EVENT_OUTS_CT: "0",
    BAT_DEST_ID: "1" }),
  row({ ...visiting, BAT_ID: "d2", EVENT_ID: "2", EVENT_CD: "3",
    BASE1_RUN_ID: "d1", RUN1_DEST_ID: "1" }),
  row({ ...visiting, BAT_ID: "d3", EVENT_ID: "3", OUTS_CT: "1", EVENT_CD: "20",
    EVENT_OUTS_CT: "0", BAT_DEST_ID: "1", BASE1_RUN_ID: "d1", RUN1_DEST_ID: "3" }),
  row({ ...visiting, BAT_ID: "d4", EVENT_ID: "4", OUTS_CT: "1", EVENT_CD: "3",
    BASE1_RUN_ID: "d3", BASE3_RUN_ID: "d1", RUN1_DEST_ID: "1", RUN3_DEST_ID: "3" }),
]
