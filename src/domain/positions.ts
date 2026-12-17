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

/** The substitution role for a fielder assigned to pitch. */
export const PitcherRole = Schema.TaggedStruct(
  SubstitutionRoleTag.enums.Fielder,
  {
    /**
     * The pitcher position, the only one whose substitution can decode
     * without a batting slot. The omission is for a pitcher under an active
     * DH (design section 7.8 and coordinator ruling F3).
     */
    position: Schema.Literal(FieldingPosition.enums.Pitcher),
  },
)

/**
 * The role a substitution gives its player, a tagged union (coordinator
 * ruling F3): a fielder at a position, the designated hitter, a pinch
 * hitter or a pinch runner.
 */
export const SubstitutionRole = Schema.Union([
  Schema.TaggedStruct(SubstitutionRoleTag.enums.Fielder, {
    /**
     * The position assigned to the incoming or moving fielder. Only a fielding
     * assignment carries a position.
     */
    position: FieldingPosition,
  }),
  Schema.TaggedStruct(SubstitutionRoleTag.enums.DesignatedHitter, {}),
  Schema.TaggedStruct(SubstitutionRoleTag.enums.PinchHitter, {}),
  Schema.TaggedStruct(SubstitutionRoleTag.enums.PinchRunner, {}),
])

/** A substitution's role. */
export type SubstitutionRole = typeof SubstitutionRole.Type
