import {
  Array as Arr, HashMap, Iterable, Number as Num, Option, Order,
  Predicate, Result,
} from "effect"
import { constant } from "effect/Function"
import type {
  LikelyEntry, LikelyResults, LikelyRow, LikelySituation,
} from "../../src/domain/likely-results.ts"
import { ReplayOutcome, ReplayResult } from "../../src/domain/replay.ts"
import { entryText } from "../../src/format/likely-results/entry.ts"
import { situationText } from "../../src/format/likely-results/situation.ts"
import { replay } from "../../src/features/replay.ts"
import { observeLikelyPlay, type LikelyObservation } from "./likely-play.ts"
import type { CheckedFile } from "./report.ts"
import type { OriginalPlay } from "./replay.ts"
import { emptyTally, increment, type Tally } from "./tally.ts"

interface EntryCount {
  readonly text: string
  readonly entry: LikelyEntry
  readonly count: number
}

interface RowCount {
  readonly situation: LikelySituation
  readonly entries: HashMap.HashMap<string, EntryCount>
  readonly count: number
}

/** Accumulated observations, before the fielder-row cutoff is applied. */
export interface LikelyBuild {
  /** Counts per situation and entry. */
  readonly rows: HashMap.HashMap<string, RowCount>
  /** Games whose result starts with agrees. */
  readonly gamesUsed: number
  /** Games whose result was anything else. */
  readonly gamesSkipped: number
  /** Observations counted once under each button. */
  readonly plays: Tally
  /** Plays omitted, by reason. */
  readonly omitted: Tally
}

const minimumFielderPlays = 30
const originalTextIndex = 6
const zero = Num.ReducerSum.initialValue
const byCount = Order.mapInput(Order.Number, (item: EntryCount) => -item.count)
const byText = Order.mapInput(Order.String, (item: EntryCount) => item.text)
const entryOrder = Order.combine(byCount, byText)
const rowOrder = Order.mapInput(Order.String,
  (row: RowCount) => situationText(row.situation))

/** Empty counts for a fresh table build. */
export const emptyLikelyBuild: LikelyBuild = {
  rows: HashMap.empty(), gamesUsed: zero, gamesSkipped: zero,
  plays: emptyTally, omitted: emptyTally,
}

/** Add every agreeing game in a checked file, using the replay of its fold. */
export const addLikelyFile = (
  build: LikelyBuild, file: CheckedFile,
): Result.Result<LikelyBuild, string> =>
  Arr.reduce(file.results, success(build), (running, game) =>
    Result.flatMap(running, (counts) => addGame(counts, file.replays, game)))

/** Add one observation to its broad key and, when present, its fielder key. */
export const addLikelyObservation = (
  build: LikelyBuild, { situation, entry }: LikelyObservation,
): LikelyBuild => {
  const text = entryText(entry)
  const broad = { ...situation, fielders: Arr.empty() }
  const rows = addOccurrence(build.rows, broad, text, entry)
  return {
    ...build,
    rows: Arr.isReadonlyArrayEmpty(situation.fielders) ? rows :
      addOccurrence(rows, situation, text, entry),
    plays: increment(build.plays, situation.button),
  }
}

/** Rank each row and keep specialized rows backed by at least 30 plays. */
export const likelyTable = ({ rows }: LikelyBuild): LikelyResults => {
  const kept = Iterable.filter(HashMap.values(rows), keepRow)
  return Arr.getSomes(Arr.map(Arr.sort(kept, rowOrder), toRow))
}

const addGame = (
  build: LikelyBuild, replays: CheckedFile["replays"],
  game: CheckedFile["results"][number],
): Result.Result<LikelyBuild, string> =>
  Result.gen(function* () {
    if (!game.kind.startsWith("agrees")) {
      return { ...build, gamesSkipped: build.gamesSkipped + 1 }
    }
    const missing = () => `Missing folded replay for ${game.game}`
    const saved = HashMap.get(replays, game.game)
    const checked = yield* Result.fromOption(saved, missing)
    if (checked.folded === undefined) return yield* Result.fail(missing())
    const played = replay(checked.folded)
    if (!Predicate.isTagged(played, ReplayResult.enums.Replayed)) {
      return yield* Result.fail(`Folded replay refused setup for ${game.game}`)
    }
    const used = { ...build, gamesUsed: build.gamesUsed + 1 }
    return yield* Arr.reduce(played.rows, success(used), (running, row) =>
      Result.flatMap(running, addReplayRow(checked.originals, game.game, row)))
  })

type Played = Extract<ReturnType<typeof replay>, {
  _tag: typeof ReplayResult.enums.Replayed
}>

const success = (build: LikelyBuild): Result.Result<LikelyBuild, string> =>
  Result.succeed(build)

const addReplayRow = (
  originals: HashMap.HashMap<number, OriginalPlay>, game: string,
  row: Played["rows"][number],
) => (build: LikelyBuild): Result.Result<LikelyBuild, string> => {
  if (!Predicate.isTagged(row, ReplayOutcome.enums.Applied)) {
    return Result.fail(`Folded replay refused an event for ${game}`)
  }
  if (Option.isNone(row.resolution)) return Result.succeed(build)
  const original = HashMap.get(originals, row.event.item)
  const text = Option.flatMap(original, originalText)
  if (Option.isNone(text)) {
    return Result.fail(`Missing original play text for ${game}`)
  }
  const { play } = row.resolution.value
  const observed = observeLikelyPlay(row.before, play, text.value)
  const omit = (reason: string) =>
    ({ ...build, omitted: increment(build.omitted, reason) })
  return Result.succeed(Result.match(observed, {
    onSuccess: (each) => addLikelyObservation(build, each),
    onFailure: omit,
  }))
}

const originalText = ({ record }: OriginalPlay) =>
  Arr.get(record.fields, originalTextIndex)

const addOccurrence = (
  rows: LikelyBuild["rows"], situation: LikelySituation, text: string,
  entry: LikelyEntry,
) => {
  const key = situationText(situation)
  const previous = Option.getOrElse(HashMap.get(rows, key),
    () => ({
      situation, count: zero, entries: HashMap.empty<string, EntryCount>(),
    }))
  const item = HashMap.get(previous.entries, text)
  const count = Option.map(item, (item) => item.count)
  const next = Option.getOrElse(count, constant(zero)) + 1
  return HashMap.set(rows, key, {
    situation, count: previous.count + 1,
    entries: HashMap.set(previous.entries, text, { text, entry, count: next }),
  })
}

const keepRow = ({ situation, count }: RowCount) =>
  Arr.isReadonlyArrayEmpty(situation.fielders) || count >= minimumFielderPlays

const toRow = ({ situation, entries }: RowCount): Option.Option<LikelyRow> => {
  const sorted = Arr.sort(HashMap.values(entries), entryOrder)
  const ranked = Arr.map(sorted, ({ entry }) => entry)
  return Arr.isReadonlyArrayNonEmpty(ranked) ?
    Option.some({ situation, entries: ranked }) : Option.none()
}
