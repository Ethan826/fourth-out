import {
  Array as Arr, Match, Option, Predicate, Result, String as Str,
} from "effect"
import { Team } from "../../domain/game.ts"
import type { Game } from "../../domain/game-ledger.ts"
import {
  RetrosheetStatus, type ExportStop, type RetrosheetFile,
} from "../../domain/retrosheet-file.ts"
import type { ListedGameFile } from "../../domain/saved-game.ts"
import { gameFileStanding } from "../../features/game-file-view.ts"

/** The two ordered streams of lines produced by a command. */
export interface GamesLines {
  /** Result lines, empty on refusal or when nothing is reported. */
  readonly stdout: ReadonlyArray<string>
  /** Warning or refusal lines, empty when there is nothing to report. */
  readonly stderr: ReadonlyArray<string>
}

/** Escape each control character so caller-supplied text stays on one line. */
export const escapeLine = (text: string): string =>
  text.replace(/\p{Cc}|[\u2028\u2029\uD800-\uDFFF]/gu, escapeCharacter)

/** Render each listed row in store order, including unreadable rows. */
export const listLines = <Refusal extends { readonly _tag: string }>(
  rows: ReadonlyArray<ListedGameFile<Refusal>>,
): GamesLines => resultLines(
  Arr.isReadonlyArrayEmpty(rows) ? ["No games."] : Arr.map(rows, listLine),
)

/** Report the exact received name and count of added entries. */
export const receiptLines = (name: string, added: number): GamesLines =>
  resultLines([`${escapeLine(name)}: ${String(added)} new ${entryWord(added)}`])

/** Report where the handoff file was written. */
export const handoffLines = (path: string): GamesLines =>
  resultLines([escapeLine(path)])

/** Report the written path, each omission, and any partial warning. */
export const retrosheetLines = (
  path: string, { status, leftOut }: RetrosheetFile,
): GamesLines => ({
  stdout: Arr.prepend(Arr.map(leftOut, ({ input, reason }) =>
    omittedLine(input, reason)), escapeLine(path)),
  stderr: Match.valueTags(status, {
    [RetrosheetStatus.enums.Whole]: () => Arr.empty<string>(),
    [RetrosheetStatus.enums.Partial]: ({ over, missing, stop }) => [
      "Partial Retrosheet file.",
      `Game over: ${over ? "yes" : "no"}`,
      `Events left out: ${String(missing)}`,
      `Stops at ${positionText(stop)}`,
    ],
  }),
})

const omittedLine = ({ _tag }: { readonly _tag: string }, reason: string) =>
  `Omitted ${_tag}: ${reason}`

/** Render each field of a typed failure, with nested fields indented. */
export const refusalLines = (failure: unknown): ReadonlyArray<string> =>
  Arr.unfold<ReadonlyArray<Node>, string>(
    [node(Str.empty, Str.empty, failure)], renderNext,
  )

const entryWord = (added: number) => added === 1 ? "entry" : "entries"

const resultLines = (stdout: ReadonlyArray<string>): GamesLines =>
  ({ stdout, stderr: Arr.empty() })

const listLine = <Refusal extends { readonly _tag: string }>(
  { name, result }: ListedGameFile<Refusal>,
) => Result.match(result, {
  onFailure: ({ _tag }) => `${escapeLine(name)} ${_tag}`,
  onSuccess: (game) => `${escapeLine(name)} ${teams(game)} ${stateOf(game)}`,
})

const teams = ({ setup: { setup: { teams } } }: Game) =>
  `${escapeLine(teams[Team.enums.VisitingTeam].id)} at ${escapeLine(
    teams[Team.enums.HomeTeam].id,
  )}`

const stateOf = (game: Game) => Option.match(gameFileStanding(game), {
  onNone: () => "cannot be replayed",
  onSome: ({ over, position }) => over ? "over" : positionText(position),
})

const positionText = ({ inning, half, outs }: ExportStop) => {
  const outsText = outs === 1 ? "1 out" : `${String(outs)} outs`
  return `inning ${String(inning)}, ${half}, ${outsText}`
}

const hexadecimal = 16
const escapeWidth = 4
const escapeCharacter = (character: string) => {
  const hex = character.charCodeAt(0).toString(hexadecimal)
  return `\\u${hex.padStart(escapeWidth, "0")}`
}

const node = (indent: string, key: string, value: unknown) =>
  ({ indent, key, value })

type Node = ReturnType<typeof node>
type Render = readonly [string, ReadonlyArray<Node>]

const renderNext = (pending: ReadonlyArray<Node>): Option.Option<Render> =>
  Option.map(Arr.head(pending),
    (current) => render(current, Arr.drop(pending, 1)),
  )

const render = ({ indent, key, value }: Node, pending: ReadonlyArray<Node>):
  Render => {
  if (!Predicate.isObjectOrArray(value)) {
    return [`${indent}${key}${escapeLine(String(value))}`, pending]
  }
  const heading = headingFor(value)
  const children = Arr.filter(Object.keys(value), visibleField)
  return [
    Str.isEmpty(heading)
      ? `${indent}${key.trimEnd()}` : `${indent}${key}${heading}`,
    Arr.appendAll(Arr.map(children, (field) => child(value, indent, field)),
      pending),
  ]
}

const headingFor = (value: object) => {
  if (!Predicate.hasProperty(value, "_tag")) return objectHeading(value)
  const { _tag } = value
  return Predicate.isString(_tag) ? escapeLine(_tag) : objectHeading(value)
}

const visibleField = (field: string) => field !== "_tag" && field !== "stack"

const child = (value: object, indent: string, field: string) => node(
  `${indent}  `, `${escapeLine(field)}: `,
  Predicate.hasProperty(value, field) ? value[field] : undefined,
)

const objectHeading = (value: object) =>
  Arr.isArray(value) && Arr.isReadonlyArrayEmpty(value) ? "[]" : Str.empty
