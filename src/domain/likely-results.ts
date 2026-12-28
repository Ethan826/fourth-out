import { Array as Arr, Equivalence, Option, Schema } from "effect"
import type { Base, PlateBase, RunnerOrigin } from "./bases.ts"
import type { FieldingPosition } from "./positions.ts"

/** Play buttons with empirical rows (click-entry design, The table). */
export const PlayButton = Schema.Enum({
  Single: "singleButton",
  Double: "doubleButton",
  Triple: "tripleButton",
  Ground: "groundButton",
  Fly: "flyButton",
  Line: "lineButton",
  Pop: "popButton",
  Bunt: "buntButton",
  Error: "errorButton",
  FieldersChoice: "fieldersChoiceButton",
  Steal: "stealButton",
  CaughtStealing: "caughtStealingButton",
  WildPitch: "wildPitchButton",
  PassedBall: "passedBallButton",
  Balk: "balkButton",
  Pickoff: "pickoffButton",
  PickoffCaughtStealing: "pickoffCaughtStealingButton",
  DefensiveIndifference: "defensiveIndifferenceButton",
  OtherAdvance: "otherAdvanceButton",
})

/** A play button with empirical rows. */
export type PlayButton = typeof PlayButton.Type

const maximumOuts = 2
const outCounts: readonly [0, 1, typeof maximumOuts] = [0, 1, maximumOuts]

/** The possible out counts before a play in a live half-inning. */
export const LikelyOutCount = Schema.Literals(outCounts)

/** The state before a play and any fielders selected for it (S02 ruling 3). */
export interface LikelySituation {
  /** The button that describes the play. */
  readonly button: PlayButton
  /** Occupied bases, sorted from first to third. Empty for nobody on. */
  readonly bases: ReadonlyArray<Base>
  /** Outs before the play, from zero through two. */
  readonly outs: typeof LikelyOutCount.Type
  /** Fielders in play order. Empty for broad rows and runner plays. */
  readonly fielders: ReadonlyArray<FieldingPosition>
}

/** Where one participant finished a play (S02 ruling 4). */
export interface LikelyPlace {
  /** The base or plate where the participant finished safe or was put out. */
  readonly base: PlateBase
  /** Whether the participant was put out at that base. */
  readonly retired: boolean
  /** Whether the play credits an error for this participant. */
  readonly onError: boolean
}

/** One empirical outcome for a situation (S02 ruling 4). */
export interface LikelyEntry {
  /** The batter's place, absent on a runner play. */
  readonly batter: Option.Option<LikelyPlace>
  /** Places of runners on base before the play, in starting-base order. */
  readonly runners: ReadonlyArray<LikelyPlace>
  /** Outs from clicked fielders in play order. Empty without a runner out. */
  readonly outOrder: ReadonlyArray<RunnerOrigin>
  /** Target bases in runner-part order. None on a batter play. */
  readonly partBases: Option.Option<ReadonlyArray<PlateBase>>
}

/** One broad or fielder-specific situation and its ranked outcomes. */
export interface LikelyRow {
  /** The exact situation this row describes. */
  readonly situation: LikelySituation
  /** Most frequent entries first, with ties in code-unit text order. */
  readonly entries: Arr.NonEmptyReadonlyArray<LikelyEntry>
}

/** The fixed set of broad and fielder-specific rows in the likelihood table. */
export type LikelyResults = ReadonlyArray<LikelyRow>

const sameBases = Arr.makeEquivalence<Base>(Equivalence.strictEqual())
const sameFielders = Arr.makeEquivalence<FieldingPosition>(
  Equivalence.strictEqual(),
)

/** Find the exact row, with none for a missing situation (S02 ruling 14). */
export const likelyRowAt = (
  table: LikelyResults, situation: LikelySituation,
): Option.Option<LikelyRow> => Arr.findFirst(table, ({ situation: stored }) =>
  stored.button === situation.button && stored.outs === situation.outs &&
  sameBases(stored.bases, situation.bases) &&
  sameFielders(stored.fielders, situation.fielders))
