import { Base, PlateBase, RunnerOrigin } from "../../src/domain/bases.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"

/** Indexed runner columns, in order from first through third. */
export const runnerColumns = [
  { origin: Base.enums.First, player: "BASE1_RUN_ID",
    destination: "RUN1_DEST_ID", next: PlateBase.enums.Second,
    force: "BASE2_FORCE_FL", steal: "RUN1_SB_FL", caught: "RUN1_CS_FL",
    pickoff: "RUN1_PK_FL" },
  { origin: Base.enums.Second, player: "BASE2_RUN_ID",
    destination: "RUN2_DEST_ID", next: PlateBase.enums.Third,
    force: "BASE3_FORCE_FL", steal: "RUN2_SB_FL", caught: "RUN2_CS_FL",
    pickoff: "RUN2_PK_FL" },
  { origin: Base.enums.Third, player: "BASE3_RUN_ID",
    destination: "RUN3_DEST_ID", next: PlateBase.enums.HomePlate,
    force: "BASE4_FORCE_FL", steal: "RUN3_SB_FL", caught: "RUN3_CS_FL",
    pickoff: "RUN3_PK_FL" },
]

/** Batter destination columns, following the runners for out ordering. */
export const batterColumn = {
  origin: RunnerOrigin.enums.Batter, player: "BAT_ID",
  destination: "BAT_DEST_ID", next: PlateBase.enums.First,
  force: "", steal: "", caught: "", pickoff: "",
}

/** Numeric base codes used in the CSV and event records. */
export const baseCodes: Readonly<Record<string, Base>> = {
  "1": Base.enums.First, "2": Base.enums.Second, "3": Base.enums.Third,
}

/** Numeric fielding positions used in both input formats. */
export const positionCodes: Readonly<Record<string, FieldingPosition>> = {
  "1": FieldingPosition.enums.Pitcher,
  "2": FieldingPosition.enums.Catcher,
  "3": FieldingPosition.enums.FirstBase,
  "4": FieldingPosition.enums.SecondBase,
  "5": FieldingPosition.enums.ThirdBase,
  "6": FieldingPosition.enums.Shortstop,
  "7": FieldingPosition.enums.LeftField,
  "8": FieldingPosition.enums.CenterField,
  "9": FieldingPosition.enums.RightField,
}
