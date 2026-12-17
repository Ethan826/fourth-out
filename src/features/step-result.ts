import { Option, Result } from "effect"
import type { Applied, GameState } from "../domain/state.ts"
import type { Inconsistency } from "./inconsistencies.ts"

/** What the step gives: the next state, or one refusal (section 8.2). */
export type Stepped = Result.Result<Applied, Inconsistency>

/** A check as a result: success when it passes (section 8.2). */
export const passing = (
  check: Option.Option<Inconsistency>,
): Result.Result<void, Inconsistency> =>
  Option.match(check, { onNone: () => Result.void, onSome: Result.fail })

/** An applied event with no play resolution (section 8.2). */
export const applied = (after: GameState): Stepped =>
  Result.succeed({ after, resolution: Option.none() })
