/**
 * The step of an event with its mark applied (T06g ruling 3): a pitch
 * from the umpire's count, a batter play whose mark answers the count
 * check, or a re-entry. `stepWithMark` in `./divergence.ts` decides when
 * it runs. See step.ts for check order.
 */
import { Match, Option } from "effect"
import type { RuleDivergence, UmpireCount } from "../domain/divergence.ts"
import type { EventRef } from "../domain/effective.ts"
import { GameEventKind, type GameEvent } from "../domain/events.ts"
import type { GameState } from "../domain/state.ts"
import { continuedFrom } from "./count.ts"
import { onField, stepPitch, withPlate } from "./step-field.ts"
import { countAnswered, stepBatterPlay } from "./step-play.ts"
import type { Stepped } from "./step-result.ts"
import { stepReentry } from "./substitution.ts"

/** A mark's kind and the step that applies the event with it. */
export interface MarkedStep {
  /** The kind of divergence the event's mark states. */
  readonly kind: RuleDivergence
  /** Steps the event with its mark applied, once the mark answers. */
  readonly apply: () => Stepped
}

/**
 * The step of a marked event with its mark (T06g ruling 3), or none for
 * an unmarked event. A pitch goes on from the umpire's count, its
 * third-strike eligibility read from that count; a batter play's count
 * check is answered; a substitution is a re-entry.
 */
export const markedStep = (
  state: GameState,
  ref: EventRef,
  event: GameEvent,
): Option.Option<MarkedStep> =>
  Match.value(event).pipe(
    Match.tag(GameEventKind.enums.Pitch, ({ outcome, divergence }) =>
      Option.map(divergence, ({ kind, umpireCount }) => ({
        kind,
        apply: () => onField(state, ref, (ready) =>
          stepPitch(continued(ready, umpireCount), ref, outcome)),
      }))),
    Match.tag(GameEventKind.enums.BatterPlay, (play) =>
      Option.map(play.divergence, (kind) => ({
        kind,
        apply: () => onField(state, ref, (ready, battery) =>
          stepBatterPlay(ready, ref, play, battery, countAnswered)),
      }))),
    Match.tag(GameEventKind.enums.Substitution, (change) =>
      Option.map(change.divergence, (kind) => ({
        kind, apply: () => stepReentry(state, ref, change),
      }))),
    Match.orElse(() => Option.none()),
  )

/**
 * The state with the plate appearance going on from the umpire's count.
 * The superseded terminal pitch's third-strike eligibility is cleared, so
 * a continuing no-pitch keeps none rather than the stale value (T06g
 * correction F2).
 */
const continued = (state: GameState, umpireCount: UmpireCount): GameState =>
  withPlate(state, {
    ...state.plateAppearance,
    ...continuedFrom(umpireCount),
    mayRunOnThirdStrike: Option.none(),
  })
