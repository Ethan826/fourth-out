import { Option } from "effect"
import { RuleDivergence, type UmpireCount } from "../domain/divergence.ts"
import type { EffectiveEvent } from "../domain/effective.ts"
import type { Pitch } from "../domain/events.ts"
import { Balls, PendingResult, Strikes } from "../domain/pitch.ts"
import type { GameState } from "../domain/state.ts"
import { continuedAfterEnd } from "./divergence.ts"
import type { Inconsistency } from "./step.ts"

/**
 * Offer one fewer ball after ball four or one fewer strike after strike
 * three, keeping the other number. Return none unless the pitch was
 * refused for following one of those results and the count is known.
 */
export const offeredCount = (state: GameState, refusal: Inconsistency) => {
  if (!continuedAfterEnd(refusal)) return Option.none()
  const { count, pending } = state.plateAppearance
  return Option.flatMap(count, ({ balls, strikes }) =>
    Option.all({
      balls: Balls.makeOption(
        pending === PendingResult.enums.FourthBall ? balls - 1 : balls),
      strikes: Strikes.makeOption(
        pending === PendingResult.enums.ThirdStrike ? strikes - 1 : strikes),
    }))
}

/** Preserve the pitch and mark that it went on from the umpire's count. */
export const continuedPitch = (
  pitch: EffectiveEvent<typeof Pitch.Type>, umpireCount: UmpireCount,
): EffectiveEvent<typeof Pitch.Type> => ({
  ...pitch,
  event: {
    ...pitch.event,
    divergence: Option.some({
      kind: RuleDivergence.enums.MissedCountContinued, umpireCount,
    }),
  },
})
