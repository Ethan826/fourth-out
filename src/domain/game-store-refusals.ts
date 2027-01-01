import { Data, type Array as Arr } from "effect"
import type { GameFileName } from "./game-files.ts"
import type { Game, GameEntry } from "./game-ledger.ts"
import type { UnreadableGameFile } from "./saved-game.ts"

/** The store did not list a file with this exact spelling and case. */
export class NoSuchGameFile extends Data.TaggedError("NoSuchGameFile")<{
  /** The file name exactly as supplied by the caller. */
  readonly name: string
}> {}

/** Two or more listed files claim the same game, even if one cannot fold. */
export class GameInSeveralFiles extends Data.TaggedError(
  "GameInSeveralFiles",
)<{
  /**
   * In store order, other files for a list row or all matching files for an
   * open or start. There is at least one other file.
   */
  readonly names: Arr.NonEmptyReadonlyArray<GameFileName>
}> {}

/** The decoded ledger failed its fold. */
export class GameDoesNotFold<Refusal> extends Data.TaggedError(
  "GameDoesNotFold",
)<{
  /** The nonempty diagnostic from the fold, in its reported order. */
  readonly refusals: Arr.NonEmptyReadonlyArray<Refusal>
}> {}

/** No decoded setup in the store names the requested game. */
export class GameNotFound<Refusal> extends Data.TaggedError(
  "GameNotFound",
)<{
  /** Files unreadable or undecodable in store order, empty if all decoded. */
  readonly files: ReadonlyArray<UnreadableGameFile<Refusal>>
}> {}

/** Creation found the chosen name occupied. */
export class GameNameTaken extends Data.TaggedError("GameNameTaken")<{
  /** The exact filename that prevented creation. */
  readonly name: GameFileName
}> {}

/** The store could not confirm the save, so the next request must reopen. */
export class SaveUnclear extends Data.TaggedError("SaveUnclear") {}

/** The save failed before publication and the held game can still be used. */
export class NotSaved<Refusal> extends Data.TaggedError(
  "NotSaved",
)<SaveFailure<Refusal>> {}

interface SaveFailure<Refusal> {
  /** The original error from encoding or preparing the file. */
  readonly refusal: Refusal
}

/** The requested whole entry identifier is already attached to another act. */
export class IdentifierTaken extends Data.TaggedError("IdentifierTaken")<{
  /** The entry already using the identifier in this game. */
  readonly entry: GameEntry
}> {}

/** The proposal names an older parent, so the caller must propose again. */
export class ViewOutOfDate extends Data.TaggedError("ViewOutOfDate")<{
  /** The current folded game against which the tap can be proposed again. */
  readonly game: Game
}> {}

/** Reconsidering the intent did not produce the supplied entry. */
export class ProposalDiffers<Answer> extends Data.TaggedError(
  "ProposalDiffers",
)<NewAnswer<Answer>> {}

interface NewAnswer<Answer> {
  /** The complete new question, refusal or proposal. */
  readonly answer: Answer
}
