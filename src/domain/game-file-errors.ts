import { Data, Schema } from "effect"
import type { GameFileName } from "./game-files.ts"

/** The failed operation, before any game file was published by the call. */
export const GameFileOperation = Schema.Enum({
  List: "listGameFiles",
  Read: "readGameFile",
  Prepare: "prepareGameFile",
})

/** A list, read or preparation failure, with no game file published by it. */
export class GameFileFailed extends Data.TaggedError("GameFileFailed")<{
  /** The operation that could not finish. */
  readonly operation: typeof GameFileOperation.Type
  /** The underlying failure as reported by the platform. */
  readonly detail: string
}> {}

interface NamedFile<Name extends string = GameFileName> {
  /** The single path component requested by the caller. */
  readonly name: Name
}

/** The requested file was absent when read. */
export class GameFileMissing extends Data.TaggedError(
  "GameFileMissing",
)<NamedFile> {}

/** The requested name was a link, folder or another kind of nonregular file. */
export class GameFileNotPlain extends Data.TaggedError(
  "GameFileNotPlain",
)<NamedFile> {}

/** The file's bytes did not encode strict UTF-8. */
export class GameFileNotText extends Data.TaggedError(
  "GameFileNotText",
)<NamedFile> {}

/** Creation found an occupied name and left its entry intact. */
export class GameFileExists<Name extends string = GameFileName>
  extends Data.TaggedError(
  "GameFileExists",
)<NamedFile<Name>> {}

/** Replacement found missing or different bytes and left the name intact. */
export class GameFileChanged extends Data.TaggedError(
  "GameFileChanged",
)<NamedFile> {}

/** Publication may have happened. Read the name before reporting a save. */
export class GameFileUncertain<Name extends string = GameFileName>
  extends Data.TaggedError(
  "GameFileUncertain",
)<NamedFile<Name> & {
  /** The underlying failure as reported by the platform. */
  readonly detail: string
}> {}

/** Save input contained a lone UTF-16 surrogate, so no file call was made. */
export class GameTextNotUnicode extends Data.TaggedError(
  "GameTextNotUnicode",
)<NamedFile> {}

/** All read refusals, including invalid UTF-8 and inaccessible files. */
export type GameFileReadError =
  GameFileMissing | GameFileNotPlain | GameFileNotText | GameFileFailed

/** All create refusals, including uncertain publication. */
export type GameFileCreateError =
  GameFileExists | GameFileFailed | GameFileUncertain | GameTextNotUnicode

/** All replacement refusals, including uncertain publication. */
export type GameFileReplaceError =
  | GameFileChanged
  | GameFileNotPlain
  | GameFileFailed
  | GameFileUncertain
  | GameTextNotUnicode
