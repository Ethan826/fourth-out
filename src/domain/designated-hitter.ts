import { Schema } from "effect"

/** The lifetime of a team's DH role (section 7.8, OBR rule 5.11). */
export const DesignatedHitterStatus = Schema.Enum({
  NotUsed: "notUsed",
  Active: "active",
  Ended: "ended",
})

/** The DH role's derived status (section 8.1). */
export type DesignatedHitterStatus = typeof DesignatedHitterStatus.Type
