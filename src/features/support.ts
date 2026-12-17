import { Predicate } from "effect"
import { RunnerPlayKind } from "../domain/plays.ts"
import type { RunnerPlayPart } from "../domain/runner-parts.ts"

/** Whether a runner-play part is a balk (design section 7.4). */
export const isBalk = (part: RunnerPlayPart): boolean =>
  Predicate.isTagged(part, RunnerPlayKind.enums.Balk)
