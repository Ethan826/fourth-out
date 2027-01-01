import { Array as Arr, HashSet, Option, Predicate, Result } from "effect"
import type { GameFileReadError } from "../domain/game-file-errors.ts"
import {
  GameDoesNotFold, GameInSeveralFiles, GameNotFound,
} from "../domain/game-store-refusals.ts"
import type { GameId } from "../domain/game.ts"
import { EntryKind } from "../domain/ledger.ts"
import type {
  DecodedGameFile, ListedGameFile, ObservedGameFile, OpenGame,
  UnreadableGameFile,
} from "../domain/saved-game.ts"
import { foldLedger } from "./fold.ts"
import type { LedgerRefusal } from "./refusals.ts"

/** A decoded game's structural fold refusal with its whole diagnostic. */
export type GameFoldRefusal = GameDoesNotFold<LedgerRefusal>

/** Why a named game cannot be opened from the observed files. */
export type GameOpenRefusal<DecodeRefusal> =
  | GameInSeveralFiles
  | GameFoldRefusal
  | GameNotFound<GameFileReadError | DecodeRefusal>

type CatalogFile<DecodeRefusal> = ReturnType<typeof inspect<DecodeRefusal>>

/** List every file in store order, empty when the store lists no files. */
export const listSavedGames = <DecodeRefusal>(
  files: ReadonlyArray<ObservedGameFile<DecodeRefusal>>,
): ReadonlyArray<ListedGameFile<
  GameFileReadError | DecodeRefusal | GameInSeveralFiles | GameFoldRefusal
>> => {
  const catalog = Arr.map(files, inspect<DecodeRefusal>)
  return Arr.map(catalog, (file) => listFile(file, catalog))
}

/**
 * Check for a unique foldable game. A start uses the held image if present,
 * so it can check that exact text before confirming. None means there is
 * no held image and no decoded setup names the game.
 */
export const findSavedGame = <DecodeRefusal>(
  files: ReadonlyArray<ObservedGameFile<DecodeRefusal>>, game: GameId,
  held: Option.Option<OpenGame> = Option.none(),
): Result.Result<Option.Option<OpenGame>,
  GameInSeveralFiles | GameFoldRefusal> => {
  const matches = Arr.filterMap(files, matchingFile<DecodeRefusal>(game))
  if (severalFiles(matches)) {
    return Result.fail(several(matches))
  }
  const found = Option.match(Arr.head(matches), {
    onNone: () => Result.succeed(Option.none()),
    onSome: ({ name, contents }) =>
      Result.map(openFile(name, contents), Option.some),
  })
  return Result.map(found, (opened) => Option.orElse(held, () => opened))
}

/** Open a named ledger, retaining failed observations when it is missing. */
export const openSavedGame = <DecodeRefusal>(
  files: ReadonlyArray<ObservedGameFile<DecodeRefusal>>, game: GameId,
): Result.Result<OpenGame, GameOpenRefusal<DecodeRefusal>> =>
  Result.flatMap(findSavedGame(files, game), (found) =>
    Result.fromOption(found, () => new GameNotFound({
      files: Arr.getSomes(Arr.map(files, unreadable<DecodeRefusal>)),
    })))

const matchingFile = <DecodeRefusal>(game: GameId) =>
  ({ contents, name }: ObservedGameFile<DecodeRefusal>) =>
    Result.map(
      Result.filterOrFail(contents,
        (decoded) => HashSet.has(claims(decoded), game), () => undefined),
      (decoded) => ({ name, contents: decoded }),
    )

const unreadable = <DecodeRefusal>(
  { name, contents }: ObservedGameFile<DecodeRefusal>,
): Option.Option<UnreadableGameFile<GameFileReadError | DecodeRefusal>> =>
  Option.map(Result.getFailure(contents), (refusal) => ({ name, refusal }))

const listFile = <DecodeRefusal>(
  file: CatalogFile<DecodeRefusal>,
  catalog: ReadonlyArray<CatalogFile<DecodeRefusal>>,
): ListedGameFile<
  GameFileReadError | DecodeRefusal | GameInSeveralFiles | GameFoldRefusal
> => {
  const matches = Arr.filter(catalog, sharesGameWith(file))
  const result = Arr.isArrayNonEmpty(matches)
    ? Result.fail(several(matches)) : file.game
  return { name: file.name, result }
}

const inspect = <DecodeRefusal>(
  { name, contents }: ObservedGameFile<DecodeRefusal>,
) => ({
  name,
  claims: Result.match(contents, {
    onFailure: HashSet.empty<GameId>, onSuccess: claims,
  }),
  game: Result.flatMap(contents, foldFile),
})

const claims = ({ entries }: DecodedGameFile): HashSet.HashSet<GameId> =>
  HashSet.fromIterable(Arr.map(setupsIn(entries), ({ game }) => game))

const setupsIn = (entries: DecodedGameFile["entries"]) =>
  Arr.filter(Arr.map(entries, ({ act }) => act),
    (act) => Predicate.isTagged(act, EntryKind.enums.Setup))

const sharesGameWith = <DecodeRefusal>(file: CatalogFile<DecodeRefusal>) =>
  (other: CatalogFile<DecodeRefusal>) => other.name !== file.name &&
    HashSet.some(file.claims, (game) => HashSet.has(other.claims, game))

const severalFiles = <File>(files: Array<File>):
  files is Arr.NonEmptyArray<File> =>
  Arr.isArrayNonEmpty(files) && Arr.length(files) > 1

const byName = ({ name }: { readonly name: OpenGame["name"] }) => name

const several = (
  files: Arr.NonEmptyReadonlyArray<{ readonly name: OpenGame["name"] }>,
) => new GameInSeveralFiles({ names: Arr.map(files, byName) })

const openFile = (name: OpenGame["name"], contents: DecodedGameFile) =>
  Result.map(foldFile(contents),
    (game) => ({ name, text: contents.text, game }))

const foldFile = ({ entries }: DecodedGameFile) =>
  Result.mapError(foldLedger(entries),
    (refusals) => new GameDoesNotFold({ refusals }))
