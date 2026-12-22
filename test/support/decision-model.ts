import { expect } from "@effect/vitest"
import { Array as Arr, Option, Predicate, Result } from "effect"
import type { EffectiveEvent, EventRef } from "../../src/domain/effective.ts"
import type { GameEvent } from "../../src/domain/events.ts"
import type { GameSetup } from "../../src/domain/game.ts"
import type { Game, GameEntry } from "../../src/domain/game-ledger.ts"
import {
  EntryKind, type Content, type EntryId,
} from "../../src/domain/ledger.ts"
import {
  ReplayOutcome, ReplayResult, type ReplayRow,
} from "../../src/domain/replay.ts"
import type { GameState } from "../../src/domain/state.ts"
import { start, step, type Inconsistency } from "../../src/features/step.ts"

/** The model's replay, state queries and unfiltered walk (sections 6, 8). */
export interface GameModel {
  readonly game: Game
  readonly walk: ReadonlyArray<EntryId>
  readonly active: (id: EntryId) => boolean
  readonly played: {
    readonly _tag: typeof ReplayResult.enums.Replayed
    readonly initial: GameState
    readonly rows: ReadonlyArray<ReplayRow<Inconsistency>>
  }
  readonly state: GameState
  readonly firstError: EventRef | undefined
  readonly canSkipError: boolean
}

/** Compare both parts of a written identifier (design section 5.1). */
export const sameId = (left: EntryId, right: EntryId): boolean =>
  left.counter === right.counter && left.device === right.device

/** Find the original entry by following correction targets (section 6.6). */
export const original = (entries: Game["entries"], entry: GameEntry) => {
  let subject = entry
  while (isCorrection(subject.act)) {
    const target = subject.act.target
    subject = entries.find(({ id }) => sameId(id, target)) ??
      expect.unreachable("correction target is absent")
  }
  return subject
}

/** Find the latest active correction of a subject (design section 6.6). */
export const currentVersionOf = (
  { game, active }: GameModel, subject: GameEntry,
): EntryId => versionOf(game.entries, active, subject).id

/** Model the active versions, walk and rows of a generated game (6.5–8.7). */
export const modelGame = (entries: Game["entries"]) => {
  const active = activeEntries(entries)
  const ordered = entryWalk(entries)
  const setup = modelSetup(entries, active)
  const events = ordered.flatMap((entry) =>
    active(entry.id) ? modelEvents(entries, active, entry) : [])
  const head = entries.at(-1)?.id ?? entries[0].id
  const game = { entries, head, setup, events }
  return Result.map(start(setup), (state): GameModel => ({
    game, active, walk: ordered.map(({ id }) => id),
    ...modelRows(state, events),
  }))
}

const isRetraction = Predicate.isTagged(EntryKind.enums.Retract)
const isCorrection = Predicate.isTagged(EntryKind.enums.Correct)
const isRecord = Predicate.isTagged(EntryKind.enums.Record)
const isSetup = Predicate.isTagged(EntryKind.enums.Setup)
type Active = (id: EntryId) => boolean

/** Read newest first so a retraction's status is known before its target. */
const activeEntries = (entries: Game["entries"]): Active => {
  const disabled = new Set<number>()
  for (const { id, act } of [...entries].reverse()) {
    if (!disabled.has(id.counter) && isRetraction(act)) {
      disabled.add(act.target.counter)
    }
  }
  return ({ counter }) => !disabled.has(counter)
}

/** Each newly written record takes the slot immediately after its anchor. */
const entryWalk = (entries: Game["entries"]): ReadonlyArray<GameEntry> => {
  const walk = [entries[0]]
  for (const entry of entries) {
    if (!isRecord(entry.act)) continue
    const anchor = entry.act.anchor
    const after = walk.findIndex(({ id }) => sameId(id, anchor))
    expect(after).toBeGreaterThanOrEqual(0)
    walk.splice(after + 1, 0, entry)
  }
  return walk
}

const correctionsOf = (entries: Game["entries"], subject: GameEntry) =>
  entries.filter((entry) => isCorrection(entry.act) &&
    sameId(original(entries, entry).id, subject.id))

const versionOf = (
  entries: Game["entries"], active: Active, subject: GameEntry,
) => Option.getOrElse(
  Arr.findLast(correctionsOf(entries, subject), ({ id }) => active(id)),
  () => subject,
)

const contentOf = (entry: GameEntry): Content<GameSetup, GameEvent> => {
  const { act } = entry
  if (isCorrection(act)) return act.replacement
  if (isSetup(act) || isRecord(act)) return act
  return expect.unreachable("a retraction has no content")
}

const versionIds = (
  entries: Game["entries"], subject: GameEntry,
): Arr.NonEmptyReadonlyArray<EntryId> =>
  [subject.id, ...correctionsOf(entries, subject).map(({ id }) => id)]

const modelSetup = (entries: Game["entries"], active: Active) => {
  const root = entries[0]
  if (!isSetup(root.act)) return expect.unreachable("root is not a setup")
  const version = versionOf(entries, active, root)
  const content = contentOf(version)
  if (!isSetup(content)) return expect.unreachable("setup content changed kind")
  return {
    game: root.act.game,
    entry: root.id, version: version.id, setup: content.setup,
    versions: versionIds(entries, root),
  }
}

const modelEvents = (
  entries: Game["entries"], active: Active, subject: GameEntry,
): ReadonlyArray<EffectiveEvent<GameEvent>> => {
  const version = versionOf(entries, active, subject)
  const content = contentOf(version)
  if (!isRecord(content)) return []
  const versions = versionIds(entries, subject)
  return content.events.map((event, item) => ({
    event, versions, ref: { entry: subject.id, version: version.id, item },
  }))
}

/** Step the prefix and keep an exact reference on every later row (8.7). */
const modelRows = (initial: GameState, events: Game["events"]) => {
  const rows: Array<ReplayRow<Inconsistency>> = []
  let state = initial
  let firstError: EventRef | undefined
  let canSkipError = false
  for (const event of events) {
    if (firstError) {
      if (rows.at(-1)?.event === firstError) {
        canSkipError = Result.isSuccess(step(state, event))
      }
      rows.push({ _tag: ReplayOutcome.enums.AfterError, event: event.ref,
        refused: firstError })
      continue
    }
    const played = step(state, event)
    if (Result.isFailure(played)) {
      firstError = event.ref
      rows.push({ _tag: ReplayOutcome.enums.Refused, event: event.ref,
        inconsistency: played.failure })
      continue
    }
    rows.push({ _tag: ReplayOutcome.enums.Applied, event: event.ref,
      before: state, ...played.success })
    state = played.success.after
  }
  return {
    played: {
      _tag: ReplayResult.enums.Replayed, initial, rows, divergences: [],
    },
    state, firstError, canSkipError,
  }
}
