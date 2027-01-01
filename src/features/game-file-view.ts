import { Array as Arr, Option, Predicate, Result } from "effect"
import { NoSuchGameFile } from "../domain/game-store-refusals.ts"
import { GameStatusTag } from "../domain/game-status.ts"
import type { Game } from "../domain/game-ledger.ts"
import { ReplayOutcome, ReplayResult } from "../domain/replay.ts"
import type { ExportStop } from "../domain/retrosheet-file.ts"
import type { ListedGameFile } from "../domain/saved-game.ts"
import { currentState, replay } from "./replay.ts"

/** Find the exact listed file, propagating a refusal attached to its row. */
export const selectGameFile = <Refusal>(
  rows: ReadonlyArray<ListedGameFile<Refusal>>, name: string,
) => Result.flatMap(
  Result.fromOption(Arr.findFirst(rows, (row) => row.name === name),
    () => new NoSuchGameFile({ name })),
  (row) => Result.map(row.result, (game) => ({ game, name: row.name })),
)

/** The state of a saved game that replay accepts. */
export interface GameFileStanding {
  /** Whether the game ended, including by an accepted call. */
  readonly over: boolean
  /** The latest inning, half and outs, or the opening position. */
  readonly position: ExportStop
}

/** Replay a listed game, giving none if the setup or any event is refused. */
export const gameFileStanding = (
  game: Game,
): Option.Option<GameFileStanding> => {
  const played = replay(game)
  if (Predicate.isTagged(played, ReplayResult.enums.SetupRefused) ||
    Arr.some(played.rows,
      (row) => Predicate.isTagged(row, ReplayOutcome.enums.Refused))) {
    return Option.none()
  }
  return Option.map(Result.getSuccess(currentState(played)), (state) => ({
    over: Predicate.isTagged(state.status, GameStatusTag.enums.GameEnded),
    position: { inning: state.inning, half: state.half, outs: state.outs },
  }))
}
