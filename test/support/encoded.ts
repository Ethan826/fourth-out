// Builders of encoded game content: events, outcomes and ledger entries,
// written in the form a decoder receives, with every vocabulary value
// taken from its constant. Fixtures decode what these build.
import {
  Base,
  DestinationKind,
  type PlateBase,
} from "../../src/domain/bases.ts"
import {
  GameEventKind,
  type EncodedGameEvent,
} from "../../src/domain/events.ts"
import type { EncodedGameSetup } from "../../src/domain/game.ts"
import type { EncodedGameEntry } from "../../src/domain/game-ledger.ts"
import { EntryKind, RetractionCause } from "../../src/domain/ledger.ts"
import type { PitchOutcome } from "../../src/domain/pitch.ts"
import type { BatterResult } from "../../src/domain/plays.ts"
import type { FieldingPosition } from "../../src/domain/positions.ts"
import { fixtureGame } from "./ledger.ts"

/** The encoded event of one kind. */
export type EncodedOf<K extends EncodedGameEvent["_tag"]> = Extract<
  EncodedGameEvent,
  { readonly _tag: K }
>

/** An encoded batter play. */
export type EncodedBatterPlay = EncodedOf<typeof GameEventKind.enums.BatterPlay>

/** An encoded runner play. */
export type EncodedRunnerPlay = EncodedOf<typeof GameEventKind.enums.RunnerPlay>

/** An encoded runner outcome. */
export type EncodedOutcome = NonNullable<
  EncodedBatterPlay["runners"][typeof Base.enums.First]
>

/** An encoded runner-play part. */
export type EncodedPart = EncodedRunnerPlay["parts"][number]

/** A copy of an encoded value with the named keys left out. */
export const without = (
  value: object,
  ...keys: ReadonlyArray<string>
): Record<string, unknown> =>
  Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)))

/** An encoded identifier, from text such as "7@A". */
export const id = (text: string) => {
  const [counter, device] = text.split("@")
  return { device: device ?? "", counter: Number(counter) }
}

/** A pitch with no marker, or with the markers given. */
export const pitch = (
  outcome: PitchOutcome,
  markers: { catcherBlocked?: boolean; runnerGoing?: boolean } = {},
): EncodedOf<typeof GameEventKind.enums.Pitch> => ({
  _tag: GameEventKind.enums.Pitch,
  outcome,
  catcherBlocked: markers.catcherBlocked ?? false,
  runnerGoing: markers.runnerGoing ?? false,
})

/** A batter play stating only what `more` adds to its result and batter. */
export const batterPlay = (
  result: BatterResult,
  batter: string,
  more: Partial<EncodedBatterPlay> = {},
): EncodedBatterPlay => ({
  fielders: [],
  alongside: [],
  marks: [],
  runners: {},
  ...more,
  _tag: GameEventKind.enums.BatterPlay,
  result,
  assertedBatter: batter,
})

/** A runner play. */
export const runnerPlay = (
  parts: readonly [EncodedPart, ...Array<EncodedPart>],
  timing: EncodedRunnerPlay["timing"],
  runners: EncodedRunnerPlay["runners"] = {},
): EncodedRunnerPlay => ({
  _tag: GameEventKind.enums.RunnerPlay,
  parts,
  timing,
  runners,
})

/** A handler who made no error. */
const cleanly = (position: FieldingPosition) => ({ position, madeError: false })

/** A group of credits with no error: each handler in order. */
export const credit = (
  first: FieldingPosition,
  ...rest: ReadonlyArray<FieldingPosition>
) => ({
  handlers: [cleanly(first), ...rest.map(cleanly)] as const,
  throwingError: false,
})

/** An outcome: safe at a base. */
export const reached = (base: Base): EncodedOutcome => ({
  _tag: DestinationKind.enums.Reached,
  base,
  credits: [],
})

/** An outcome: across the plate, with an order if given. */
export const home = (order?: number): EncodedOutcome =>
  order === undefined
    ? { _tag: DestinationKind.enums.Home, credits: [] }
    : { _tag: DestinationKind.enums.Home, credits: [], order }

/** An outcome: out at a place, with its credits, an order and the force flag. */
export const out = (
  at: PlateBase,
  more: {
    credits?: ReadonlyArray<ReturnType<typeof credit>>
    order?: number
    forceRemovedAtOut?: true
  } = {},
): EncodedOutcome => ({
  _tag: DestinationKind.enums.Out,
  at,
  credits: more.credits ?? [],
  ...(more.order === undefined ? {} : { order: more.order }),
  ...(more.forceRemovedAtOut === undefined ? {} : { forceRemovedAtOut: true }),
})

/** A setup entry with no parent. */
export const setupEntry = (
  at: string,
  setup: EncodedGameSetup,
  game: string = fixtureGame,
): EncodedGameEntry => ({
  id: id(at),
  parents: [],
  act: { _tag: EntryKind.enums.Setup, game, setup },
})

/** A record entry. */
export const recordEntry = (
  at: string,
  parent: string,
  anchor: string,
  ...events: readonly [EncodedGameEvent, ...Array<EncodedGameEvent>]
): EncodedGameEntry => ({
  id: id(at),
  parents: [id(parent)],
  act: { _tag: EntryKind.enums.Record, anchor: id(anchor), events },
})

/** A correction of a record, with its full new event list. */
export const correctEntry = (
  at: string,
  parent: string,
  target: string,
  ...events: readonly [EncodedGameEvent, ...Array<EncodedGameEvent>]
): EncodedGameEntry => ({
  id: id(at),
  parents: [id(parent)],
  act: {
    _tag: EntryKind.enums.Correct,
    target: id(target),
    replacement: { _tag: EntryKind.enums.Record, events },
  },
})

/** A retraction, cause scorer unless `undo` is set. */
export const retractEntry = (
  at: string,
  parent: string,
  target: string,
  undo = false,
): EncodedGameEntry => ({
  id: id(at),
  parents: [id(parent)],
  act: {
    _tag: EntryKind.enums.Retract,
    target: id(target),
    cause: undo ? RetractionCause.enums.Undo : RetractionCause.enums.Scorer,
  },
})

/**
 * Records appended one after another, each anchored on and the child of
 * the entry before it, from counter `first` on device A.
 */
export const appended = (
  after: string,
  first: number,
  events: ReadonlyArray<EncodedGameEvent>,
): ReadonlyArray<EncodedGameEntry> =>
  events.map((event, index) => {
    const previous = index === 0 ? after : `${String(first + index - 1)}@A`
    return recordEntry(`${String(first + index)}@A`, previous, previous, event)
  })
