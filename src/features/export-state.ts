import { Equal, Match, Option, Record as Rec, Struct } from "effect"
import { type GameState, ReachedOnTag, type RunnerOnBase } from
  "../domain/state.ts"

const withoutReachRef = (runner: RunnerOnBase) => ({
  ...runner,
  reachedOn: Match.valueTags(runner.reachedOn, {
    [ReachedOnTag.enums.ReachedOnPlay]: ({ _tag }) => ({ _tag }),
    [ReachedOnTag.enums.PlacedOnBase]: (placed) => placed,
  }),
})

const withoutRefs = (state: GameState) => ({
  ...state,
  bases: Rec.map(state.bases, Option.map(withoutReachRef)),
  plateAppearance: Struct.omit(state.plateAppearance, ["firstEvent"]),
})

/** Compare every state field except event references (rulings 6, 10, 12). */
export const sameExportState = (before: GameState, after: GameState): boolean =>
  Equal.equals(withoutRefs(before), withoutRefs(after))
