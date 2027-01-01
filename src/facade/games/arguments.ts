import {
  Array as Arr, HashSet, Match, Option, Result, Schema, String,
} from "effect"
import { parseArgs } from "node:util"
import { GamesCommandKind } from "../../domain/games-command.ts"
import { RetrosheetHeader } from "../../domain/retrosheet-file.ts"

const kinds = GamesCommandKind.enums

/** The four forms printed when command arguments are refused. */
export const gamesUsage: ReadonlyArray<string> = [
  "bun run games list [--folder <path>]",
  "bun run games receive <path> [--folder <path>]",
  "bun run games handoff <file> [--folder <path>] [--to <path>]",
  String.ReducerConcat.combineAll([
    "bun run games retrosheet <file> --date YYYY-MM-DD [--number 0|1|2]",
    " [--folder <path>] [--to <path>]",
  ]),
]

/** Exact command arguments after validating the selected form. */
export interface GamesRequest {
  /** The path supplied with --folder, absent for the home default. */
  readonly folder: string | undefined
  /** The operation and its arguments. */
  readonly command:
    | { readonly _tag: typeof kinds.List }
    | {
      readonly _tag: typeof kinds.Receive
      /** The path to a handoff file. */
      readonly path: string
    }
    | {
      readonly _tag: typeof kinds.Handoff
      /** The exact name of a file in the store. */
      readonly file: string
      /** The output path, absent for the default name in this directory. */
      readonly to: string | undefined
    }
    | {
      readonly _tag: typeof kinds.Retrosheet
      /** The exact name of a file in the store. */
      readonly file: string
      /** The output path, absent for the default name in this directory. */
      readonly to: string | undefined
      /** The validated date and game number. */
      readonly header: RetrosheetHeader
    }
}

type Parsed = ReturnType<typeof parseArgs>
type Command = GamesRequest["command"]
const wrong = Result.failVoid

/** Parse a single form without opening any folder or file. */
export const parseGamesArguments = (
  arguments_: ReadonlyArray<string>,
): Result.Result<GamesRequest, void> =>
  Result.flatMap(Result.try({
    try: () => parseArgs({
      args: arguments_, strict: true, allowPositionals: true, tokens: true,
      options: {
        folder: { type: "string" }, to: { type: "string" },
        date: { type: "string" }, number: { type: "string" },
      },
    }),
    catch: () => undefined,
  }), checkedArguments)

const checkedArguments = (parsed: Parsed) => {
  const names = Arr.getSomes(Arr.map(parsed.tokens, optionName))
  if (HashSet.size(HashSet.fromIterable(names)) !== Arr.length(names) ||
    dashBeforeTerminator(parsed.tokens)) return wrong
  const [form, word, ...extra] = parsed.positionals
  if (Arr.isReadonlyArrayNonEmpty(extra)) return wrong
  return Result.map(parseCommand(form, word, parsed.values), (command) => ({
    command, folder: parsed.values.folder,
  }))
}

const optionName = (token: Parsed["tokens"][number]) =>
  token.kind === "option" ? Option.fromUndefinedOr(token.name) : Option.none()

const dashBeforeTerminator = (tokens: Parsed["tokens"]) =>
  Arr.some(Arr.takeWhile(tokens, ({ kind }) => kind !== "option-terminator"),
    ({ kind, value }) =>
      kind === "positional" && value?.startsWith("-") === true,
  )

const parseCommand = (
  form: string | undefined, word: string | undefined, values: Parsed["values"],
): Result.Result<Command, void> => Match.value(form).pipe(
  Match.when("list", () => listCommand(word, values)),
  Match.when("receive", () => receiveCommand(word, values)),
  Match.when("handoff", () => handoffCommand(word, values)),
  Match.when("retrosheet", () => retrosheetCommand(word, values)),
  Match.orElse(() => wrong),
)

const listCommand = (
  word: string | undefined, values: Parsed["values"],
): Result.Result<Command, void> =>
  word === undefined && values.to === undefined && noHeader(values)
    ? Result.succeed({ _tag: kinds.List }) : wrong

const receiveCommand = (
  word: string | undefined, values: Parsed["values"],
): Result.Result<Command, void> =>
  word !== undefined && values.to === undefined && noHeader(values)
    ? Result.succeed({ _tag: kinds.Receive, path: word }) : wrong

const handoffCommand = (
  word: string | undefined, values: Parsed["values"],
): Result.Result<Command, void> =>
  word !== undefined && noHeader(values)
    ? Result.succeed({ _tag: kinds.Handoff, file: word, to: values.to }) : wrong

const retrosheetCommand = (
  word: string | undefined, values: Parsed["values"],
): Result.Result<Command, void> =>
  word === undefined ? wrong : Result.map(readHeader(values), (header) => ({
    _tag: kinds.Retrosheet, file: word, to: values.to, header,
  }))

const noHeader = (values: Parsed["values"]) =>
  values.date === undefined && values.number === undefined

const readHeader = (
  { date, number = "0" }: Parsed["values"],
): Result.Result<RetrosheetHeader, void> => {
  if (date === undefined || !datePattern.test(date) ||
    !numberPattern.test(number)) return wrong
  const [year, month, day] = date.split("-")
  return Result.mapError(decodeHeader({
    date: { year: Number(year), month: Number(month), day: Number(day) },
    number: Number(number),
  }), () => undefined)
}

const datePattern = /^[0-9]{4}-[0-9]{2}-[0-9]{2}(?![\s\S])/
const numberPattern = /^[012](?![\s\S])/
const decodeHeader = Schema.decodeUnknownResult(RetrosheetHeader)
