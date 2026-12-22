/**
 * A mark for a play the rules let stand once the game moves on (design
 * change of 2026-12-18, items 1 to 4): its closed vocabulary, the rule
 * each kind names, the mark each event kind may carry, and the entry the
 * replay lists for each applied mark.
 */
import { Schema } from "effect"
import type { EventRef } from "./effective.ts"
import { Balls, Strikes } from "./pitch.ts"

/**
 * The kinds of departure from the rules that a mark records (design change
 * of 2026-12-18, item 1). A walk short of four balls, a strikeout short of
 * three strikes, and a plate appearance that went on after ball four or
 * strike three stand under OBR rule 8.02(c); a player who came back in
 * after leaving stands under OBR rule 5.10(d), read with rule 4.03(c).
 */
export const RuleDivergence = Schema.Enum({
  MissedCountWalk: "missedCountWalk",
  MissedCountStrikeout: "missedCountStrikeout",
  MissedCountContinued: "missedCountContinued",
  ImproperReentry: "improperReentry",
})

/** One kind of rule divergence. */
export type RuleDivergence = typeof RuleDivergence.Type

/** OBR rule 8.02(c): a missed count stands after the next pitch. */
const missedCountRule = "8.02(c)"

/** OBR rule 5.10(d): an improper re-entry, removed once noticed. */
const reentryRule = "5.10(d)"

/**
 * The rule of the Official Baseball Rules that lets each kind of play
 * stand, as its section number (design change of 2026-12-18, item 1).
 */
export const ruleOf: Readonly<Record<RuleDivergence, string>> = {
  [RuleDivergence.enums.MissedCountWalk]: missedCountRule,
  [RuleDivergence.enums.MissedCountStrikeout]: missedCountRule,
  [RuleDivergence.enums.MissedCountContinued]: missedCountRule,
  [RuleDivergence.enums.ImproperReentry]: reentryRule,
}

/**
 * The marks a batter play may carry: a walk or a strikeout on a count
 * that falls short of it (T06g ruling 2).
 */
export const BatterPlayDivergence = Schema.Literals([
  RuleDivergence.enums.MissedCountWalk,
  RuleDivergence.enums.MissedCountStrikeout,
])

/**
 * The count the umpire held when a plate appearance went on: 0 to 3
 * balls and 0 to 2 strikes, never a terminal count (T06g ruling 2).
 */
export const UmpireCount = Schema.Struct({
  /** The balls the umpire held, a whole number from 0 to 3. */
  balls: Balls,
  /** The strikes the umpire held, a whole number from 0 to 2. */
  strikes: Strikes,
})

/** The umpire's count: 0 to 3 balls and 0 to 2 strikes. */
export type UmpireCount = typeof UmpireCount.Type

/**
 * The mark a pitch may carry: the plate appearance went on after ball
 * four or strike three, from the count the umpire held (T06g ruling 2).
 */
export const PitchDivergence = Schema.Struct({
  /** The kind of the mark: always `missedCountContinued`. */
  kind: Schema.Literal(RuleDivergence.enums.MissedCountContinued),
  /** The count the umpire held, from which the plate appearance goes on. */
  umpireCount: UmpireCount,
})

/** A pitch's mark: the kind and the umpire's count. */
export type PitchDivergence = typeof PitchDivergence.Type

/**
 * The mark a substitution may carry: a player who had left the game came
 * back in (T06g ruling 2).
 */
export const SubstitutionDivergence = Schema.Literals([
  RuleDivergence.enums.ImproperReentry,
])

/**
 * One applied marked event of a replayed game (design change of
 * 2026-12-18, item 4; T06g ruling 5).
 */
export interface DivergenceEntry {
  /** The effective reference of the applied marked event. */
  readonly event: EventRef
  /** The kind of divergence the event's mark records. */
  readonly kind: RuleDivergence
  /** The rule that lets the play stand, as its section number. */
  readonly rule: string
}
