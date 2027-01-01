import { Context, Data, type Effect } from "effect"

interface RequestedPath {
  /** The path exactly as supplied by the caller. */
  readonly path: string
}

/** The destination has an entry, which was left in place. */
export class TextFileExists extends Data.TaggedError(
  "TextFileExists",
)<RequestedPath> {}

/** The requested file or its parent is missing. */
export class TextFileMissing extends Data.TaggedError(
  "TextFileMissing",
)<RequestedPath> {}

/** The path does not name a plain file or its parent is not a folder. */
export class TextFileNotPlain extends Data.TaggedError(
  "TextFileNotPlain",
)<RequestedPath> {}

/** The bytes, text, or path cannot be represented as exact UTF-8. */
export class TextFileNotUnicode extends Data.TaggedError(
  "TextFileNotUnicode",
)<RequestedPath> {}

/** A file call failed before any publication was attempted. */
export class TextFileFailed extends Data.TaggedError(
  "TextFileFailed",
)<RequestedPath & {
  /** The underlying platform diagnostic. */
  readonly detail: string
}> {}

/** Publication or its durability is uncertain. */
export class TextFileUncertain extends Data.TaggedError(
  "TextFileUncertain",
)<RequestedPath & {
  /** The underlying platform diagnostic. */
  readonly detail: string
}> {}

/** The destination's resolved parent is the reserved game folder. */
export class DestinationInGameFolder extends Data.TaggedError(
  "DestinationInGameFolder",
)<RequestedPath> {}

/** Read refusals for text outside the game store. */
export type TextReadError =
  TextFileMissing | TextFileNotPlain | TextFileNotUnicode | TextFileFailed

/** Creation refusals, including uncertain publication. */
export type TextCreateError =
  TextReadError | TextFileExists | TextFileUncertain | DestinationInGameFolder

/** Whole files outside the game's private store. */
export interface TextFileStore {
  /** Follow links to a plain file and read its strict UTF-8 text. */
  readonly read: (path: string) => Effect.Effect<string, TextReadError>
  /** Publish exact UTF-8 at an unused name, without creating parents. */
  readonly create: (path: string, text: string) =>
    Effect.Effect<void, TextCreateError>
}

/** Paths for reading inputs and exclusively creating outputs. */
export class TextFiles extends Context.Service<TextFiles, TextFileStore>()(
  "fourth-out/domain/TextFiles",
) {}
