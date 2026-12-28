import { Schema } from "effect"
import { PlayButton } from "./likely-results.ts"

/** Every scoring button, including the nine with no table rows (S03b). */
export const ClickButton = Schema.Enum({
  ...PlayButton.enums,
  Walk: "walkButton",
  Strikeout: "strikeoutButton",
  HitByPitch: "hitByPitchButton",
  IntentionalWalkSignaled: "intentionalWalkSignaledButton",
  HomeRun: "homeRunButton",
  InsideTheParkHomeRun: "insideTheParkHomeRunButton",
  GroundRuleDouble: "groundRuleDoubleButton",
  CatchersInterference: "catchersInterferenceButton",
  DroppedFoulFly: "droppedFoulFlyButton",
})

/** A button with a table entry or a usual batter result. */
export type ClickButton = typeof ClickButton.Type
