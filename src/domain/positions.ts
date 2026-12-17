/**
 * Fielding positions and the roles a substitution gives a player (design
 * sections 7.8 and 9).
 */
import { Schema } from "effect"

/** The nine fielding positions, pitcher to right field (section 9). */
export const FieldingPosition = Schema.Enum({
  Pitcher: "pitcher",
  Catcher: "catcher",
  FirstBase: "firstBase",
  SecondBase: "secondBase",
  ThirdBase: "thirdBase",
  Shortstop: "shortstop",
  LeftField: "leftField",
  CenterField: "centerField",
  RightField: "rightField",
})

/**
 * The roles of a substitution (design section 7.8): a fielding position,
 * the designated hitter, pinch hitter, or pinch runner.
 */
export const SubstitutionRoleTag = Schema.Enum({
  Fielder: "fielder",
  DesignatedHitter: "designatedHitter",
  PinchHitter: "pinchHitter",
  PinchRunner: "pinchRunner",
})

/** The role tag of a substitution. */
export type SubstitutionRoleTag = typeof SubstitutionRoleTag.Type

/** One of the nine fielding positions. */
export type FieldingPosition = typeof FieldingPosition.Type

/**
 * The role of a fielder at pitcher: the one role a substitution may give
 * with no batting slot, for a pitcher under an active designated hitter
 * (design section 7.8; coordinator ruling F3).
 */
export const PitcherRole = Schema.TaggedStruct(
  SubstitutionRoleTag.enums.Fielder,
  {
    position: Schema.Literal(FieldingPosition.enums.Pitcher),
  },
)

/**
 * The role a substitution gives its player, a tagged union (coordinator
 * ruling F3): a fielder at a position, the designated hitter, a pinch
 * hitter or a pinch runner. Only a fielder has a position.
 */
export const SubstitutionRole = Schema.Union([
  Schema.TaggedStruct(SubstitutionRoleTag.enums.Fielder, {
    position: FieldingPosition,
  }),
  Schema.TaggedStruct(SubstitutionRoleTag.enums.DesignatedHitter, {}),
  Schema.TaggedStruct(SubstitutionRoleTag.enums.PinchHitter, {}),
  Schema.TaggedStruct(SubstitutionRoleTag.enums.PinchRunner, {}),
])

/** A substitution's role. */
export type SubstitutionRole = typeof SubstitutionRole.Type
