import { Array as Arr, Match, Result, String } from "effect"
import type {
  GameFileCreateError, GameFileReadError, GameFileReplaceError,
} from "../domain/game-file-errors.ts"
import { GameFileName } from "../domain/game-files.ts"
import {
  GameDoesNotFold, GameNameTaken, NotSaved, SaveUnclear,
} from "../domain/game-store-refusals.ts"
import { Team, type GameId, type GameSetup } from "../domain/game.ts"
import type { Game } from "../domain/game-ledger.ts"
import type { DeviceId } from "../domain/ledger.ts"
import { SavedKind, type GameStarted, type OpenGame } from
  "../domain/saved-game.ts"
import { decideStart } from "./decide.ts"
import { foldLedger } from "./fold.ts"

const gamePrefixLength = 8

/** Decide a new game's setup and its filename before attempting creation. */
export const decideNewGame = (
  game: GameId, setup: GameSetup, identifier: DeviceId,
) => Result.gen(function* () {
  const { entry } = yield* decideStart(identifier, game, setup)
  const folded = yield* Result.mapError(foldLedger([entry]),
    (refusals) => new GameDoesNotFold({ refusals }))
  return { name: gameFileName(game, setup), game: folded }
})

/** Name a game from ASCII team IDs and up to eight ASCII game ID characters. */
export const gameFileName = (
  game: GameId, { teams }: GameSetup,
): GameFileName =>
  GameFileName.make(`${stemFor(game, teams)}.jsonl`)

/** Check the exact file text before reporting an already published result. */
export const confirmSaved = <Answer>(
  { text }: OpenGame, read: Result.Result<string, GameFileReadError>,
  answer: Answer,
): Result.Result<Answer, SaveUnclear> =>
  Result.isSuccess(read) && read.success === text
    ? Result.succeed(answer) : Result.fail(new SaveUnclear())

/** Confirm the current game after publication or matching its file. */
export const gameStarted = (game: Game): GameStarted =>
  ({ _tag: SavedKind.enums.GameStarted, game })

/**
 * Classify a refused creation or replacement. A failure asks the shell to
 * close the game before answering. A success gives the refusal to report
 * while retaining the held image.
 */
export const saveRefusal = (
  refusal: GameFileCreateError | GameFileReplaceError,
) => Match.valueTags(refusal, {
  GameFileExists: ({ name }) => Result.succeed(new GameNameTaken({ name })),
  GameFileChanged: unclear,
  GameFileNotPlain: unclear,
  GameFileUncertain: unclear,
  GameFileFailed: retain,
  GameTextNotUnicode: retain,
})

/** Report an encoding or preparation error that made no file changes. */
export const notSaved = <Refusal>(refusal: Refusal): NotSaved<Refusal> =>
  new NotSaved({ refusal })

const unclear = () => Result.fail(new SaveUnclear())

const retain = <Refusal>(refusal: Refusal) => Result.succeed(notSaved(refusal))

const stemFor = (game: GameId, teams: GameSetup["teams"]): string => {
  const parts = [
    asciiPart(teams[Team.enums.VisitingTeam].id),
    asciiPart(teams[Team.enums.HomeTeam].id),
    String.slice(asciiPart(game), 0, gamePrefixLength),
  ]
  const stem = Arr.join(Arr.filter(parts, String.isNonEmpty), "-")
  return String.isEmpty(stem) ? "game" : stem
}

const asciiPart = (part: string): string =>
  String.toLowerCase(String.replace(part, /[^A-Za-z0-9]/gu, String.empty))
