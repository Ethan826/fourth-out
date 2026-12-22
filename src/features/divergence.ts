/**
 * The step's reading of a mark for a play the rules let stand (design
 * change of 2026-12-18, items 3 and 4; T06g rulings 3 and 5): which
 * refusal each kind answers, when a marked event is applied, and the
 * game-level list of applied marks.
 */
import { Array as Arr, Data, Match, Option, Predicate, Result } from "effect"
import {
  RuleDivergence,
  ruleOf,
  type DivergenceEntry,
} from "../domain/divergence.ts"
import type { EffectiveEvent, EventRef } from "../domain/effective.ts"
import { GameEventKind, type GameEvent } from "../domain/events.ts"
import { PendingResult } from "../domain/pitch.ts"
import { ReplayOutcome, type ReplayRow } from "../domain/replay.ts"
import type { Inconsistency } from "./inconsistencies.ts"
import type { Stepped } from "./step-result.ts"

/**
 * A mark on an event the step would have applied without it, or a count
 * mark while the count is not checked (T06g ruling 3): a mark always
 * records a real departure (design change of 2026-12-18, item 3).
 */
export class DivergenceNotNeeded extends Data.TaggedError(
  "DivergenceNotNeeded",
)<{
  /** The marked event, which the rules allow without its mark. */
  readonly event: EventRef
  /** The kind of divergence the event's mark states. */
  readonly kind: RuleDivergence
}> {}

/** The pending results after which a count can have been missed. */
const missedCountPending: ReadonlyArray<PendingResult> = [
  PendingResult.enums.FourthBall,
  PendingResult.enums.ThirdStrike,
]

/** Whether a refusal is a pitch after ball four or strike three. */
const continuedAfterEnd = (refusal: Inconsistency): boolean =>
  Match.value(refusal).pipe(
    Match.tag("PitchAfterPlateAppearanceEnded", ({ pending }) =>
      Arr.contains(missedCountPending, pending)),
    Match.orElse(() => false),
  )

/**
 * The refusal each kind of mark answers (T06g ruling 3). A pitch with a
 * ball in play or a hit batter pending answers none: no count was missed.
 */
const answers: Readonly<
  Record<RuleDivergence, (refusal: Inconsistency) => boolean>
> = {
  [RuleDivergence.enums.MissedCountWalk]: (refusal) =>
    Predicate.isTagged(refusal, "WalkWithoutFourBalls"),
  [RuleDivergence.enums.MissedCountStrikeout]: (refusal) =>
    Predicate.isTagged(refusal, "StrikeoutWithoutThreeStrikes"),
  [RuleDivergence.enums.MissedCountContinued]: continuedAfterEnd,
  [RuleDivergence.enums.ImproperReentry]: (refusal) =>
    Predicate.isTagged(refusal, "ReentryNotAllowed"),
}

/**
 * The step of a marked event (T06g ruling 3), given the step of the same
 * event read without its mark and the step that applies the mark. The
 * unmarked step applied is `DivergenceNotNeeded`; refused with the
 * refusal the mark answers, the marked step runs, with every later check
 * as before; refused with any other refusal, that refusal stands, so a
 * mark never hides another problem.
 */
export const stepWithMark = (
  ref: EventRef,
  kind: RuleDivergence,
  unmarked: Stepped,
  marked: () => Stepped,
): Stepped =>
  Result.match(unmarked, {
    onSuccess: () =>
      Result.fail(new DivergenceNotNeeded({ event: ref, kind })),
    onFailure: (refusal) =>
      answers[kind](refusal) ? marked() : Result.fail(refusal),
  })

/** The kind of an event's mark, or none for an unmarked event. */
export const markOf = (event: GameEvent): Option.Option<RuleDivergence> =>
  Match.value(event).pipe(
    Match.tag(GameEventKind.enums.Pitch, ({ divergence }) =>
      Option.map(divergence, kindOfPitchMark)),
    Match.tag(GameEventKind.enums.BatterPlay, ({ divergence }) => divergence),
    Match.tag(GameEventKind.enums.Substitution, ({ divergence }) =>
      divergence),
    Match.orElse(() => Option.none()),
  )

/**
 * The game-level list of divergences (T06g ruling 5): for each applied
 * marked event, in replay order, its reference, kind and rule. A refused
 * event and the events after it add nothing.
 */
export const divergencesOf = <Refusal>(
  events: ReadonlyArray<EffectiveEvent<GameEvent>>,
  rows: ReadonlyArray<ReplayRow<Refusal>>,
): ReadonlyArray<DivergenceEntry> =>
  Arr.getSomes(Arr.zipWith(events, rows, entryOf))

/** The kind of a pitch's mark. */
const kindOfPitchMark = ({ kind }: { readonly kind: RuleDivergence }) => kind

/** The list entry of one event and its row: applied and marked, or none. */
const entryOf = <Refusal>(
  { ref, event }: EffectiveEvent<GameEvent>,
  row: ReplayRow<Refusal>,
): Option.Option<DivergenceEntry> =>
  Predicate.isTagged(row, ReplayOutcome.enums.Applied)
    ? Option.map(markOf(event), (kind) => entryAt(ref, kind))
    : Option.none()

/** The entry of a mark at a reference, with its rule. */
const entryAt = (event: EventRef, kind: RuleDivergence): DivergenceEntry =>
  ({ event, kind, rule: ruleOf[kind] })
