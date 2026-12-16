/**
 * Fielding positions and the roles a substitution gives a player (design
 * sections 7.8 and 9).
 */
import { Record as Rec, Schema } from "effect"

/** The nine fielding positions, pitcher to right field (section 9). */
export const FieldingPositions = {
  Pitcher: "pitcher",
  Catcher: "catcher",
  FirstBase: "firstBase",
  SecondBase: "secondBase",
  ThirdBase: "thirdBase",
  Shortstop: "shortstop",
  LeftField: "leftField",
  CenterField: "centerField",
  RightField: "rightField",
} as const

/**
 * The roles of a substitution (design section 7.8): a fielding position,
 * the designated hitter, pinch hitter, or pinch runner.
 */
export const SubstitutionRoles = {
  Fielder: "fielder",
  DesignatedHitter: "designatedHitter",
  PinchHitter: "pinchHitter",
  PinchRunner: "pinchRunner",
} as const

/** The schema of a fielding position, from {@link FieldingPositions}. */
export const FieldingPosition = Schema.Literals(Rec.values(FieldingPositions))

/** One of the nine fielding positions. */
export type FieldingPosition = typeof FieldingPosition.Type

/**
 * The role of a fielder at pitcher: the one role a substitution may give
 * with no batting slot, for a pitcher under an active designated hitter
 * (design section 7.8; coordinator ruling F3).
 */
export const PitcherRole = Schema.TaggedStruct(SubstitutionRoles.Fielder, {
  position: Schema.Literal(FieldingPositions.Pitcher),
})

/**
 * The role a substitution gives its player, a tagged union (coordinator
 * ruling F3): a fielder at a position, the designated hitter, a pinch
 * hitter or a pinch runner. Only a fielder has a position.
 */
export const SubstitutionRole = Schema.Union([
  Schema.TaggedStruct(SubstitutionRoles.Fielder, {
    position: FieldingPosition,
  }),
  Schema.TaggedStruct(SubstitutionRoles.DesignatedHitter, {}),
  Schema.TaggedStruct(SubstitutionRoles.PinchHitter, {}),
  Schema.TaggedStruct(SubstitutionRoles.PinchRunner, {}),
])

/** A substitution's role. */
export type SubstitutionRole = typeof SubstitutionRole.Type
