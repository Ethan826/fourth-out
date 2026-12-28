import { String as Str } from "effect"
import type { BattedBallType } from "../../src/domain/plays.ts"
import { battedBallCodes, buntBallCodes } from "./columns.ts"
import type { Row } from "./input.ts"

/** Read the ordinary ball code, refining it when Chadwick marks a bunt. */
export const battedBallType = (row: Row): BattedBallType | undefined => {
  const code = row.BATTEDBALL_CD ?? Str.empty
  const ordinary = battedBallCodes[code]
  return row.BUNT_FL === "T" ? buntBallCodes[code] ?? ordinary : ordinary
}
