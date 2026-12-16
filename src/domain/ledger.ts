/**
 * The ledger: entry identifiers, the four kinds of entry and the schemas
 * that decode them (design section 5). The setup and the event are type
 * parameters here; T03 supplies `GameSetup` and `GameEvent`.
 */
import { Order, Record as Rec, Schema } from "effect"
import type { Array as Arr } from "effect"

/** The four kinds of entry, design section 5.3. */
export const EntryKinds = {
  Setup: "setup",
  Record: "record",
  Correct: "correct",
  Retract: "retract",
} as const

/** Why a `retract` entry was written: by the scorer, or by undo (5.3). */
export const RetractionCauses = { Scorer: "scorer", Undo: "undo" } as const

/**
 * The three fields through which an entry names another entry: a member
 * of `parents`, an `anchor` or a `target` (design section 6.3, check 1).
 * Refusals that report a reference name its role with these values.
 */
export const ReferenceRoles = {
  Parent: "parent",
  Anchor: "anchor",
  Target: "target",
} as const

/** The schema of an entry kind, derived from {@link EntryKinds}. */
export const EntryKind = Schema.Literals(Rec.values(EntryKinds))

/** One of the four entry kinds. */
export type EntryKind = typeof EntryKind.Type

/** The schema of a retraction cause, from {@link RetractionCauses}. */
export const RetractionCause = Schema.Literals(Rec.values(RetractionCauses))

/** `scorer` or `undo`. */
export type RetractionCause = typeof RetractionCause.Type

/** The schema of a reference role, from {@link ReferenceRoles}. */
export const ReferenceRole = Schema.Literals(Rec.values(ReferenceRoles))

/** `parent`, `anchor` or `target`. */
export type ReferenceRole = typeof ReferenceRole.Type

/**
 * A device's identifier: a string the device makes once and keeps, never
 * shared with another device (design section 5.1).
 */
export const DeviceId = Schema.String.pipe(Schema.brand("DeviceId"))

/** A device's identifier. */
export type DeviceId = typeof DeviceId.Type

/**
 * A Lamport counter, a whole number from 1 (design section 5.1; Lamport
 * 1978, "Logical Clocks"). A writer gives its entry one more than the
 * highest counter it holds. Gaps are allowed (coordinator ruling F11).
 */
export const Counter = Schema.Int.check(Schema.isGreaterThan(0)).pipe(
  Schema.brand("Counter"),
)

/** A Lamport counter. */
export type Counter = typeof Counter.Type

/** An entry's identifier, `(device, counter)` (design section 5.1). */
export const EntryId = Schema.Struct({ device: DeviceId, counter: Counter })

/** An entry's identifier. Every reference between entries is one. */
export type EntryId = typeof EntryId.Type

/** The content of a `setup` entry, and a setup offered as a replacement. */
export interface SetupContent<S> {
  readonly _tag: typeof EntryKinds.Setup
  readonly setup: S
}

/** The events of a `record` entry, and events offered as a replacement. */
export interface EventsContent<E> {
  readonly _tag: typeof EntryKinds.Record
  readonly events: Arr.NonEmptyReadonlyArray<E>
}

/**
 * What a correction replaces its subject's content with: a setup, or a
 * nonempty list of events. A tagged union, so the two never mix whatever
 * the type arguments are (coordinator ruling F2).
 */
export type Content<S, E> = SetupContent<S> | EventsContent<E>

/** A `record` entry's act: events placed after `anchor` in game order. */
export interface RecordAct<E> extends EventsContent<E> {
  readonly anchor: EntryId
}

/** A `correct` entry's act: a new version of `target`'s subject (5.3). */
export interface CorrectAct<S, E> {
  readonly _tag: typeof EntryKinds.Correct
  readonly target: EntryId
  readonly replacement: Content<S, E>
}

/** A `retract` entry's act: takes `target` out of force (5.3, 6.5). */
export interface RetractAct {
  readonly _tag: typeof EntryKinds.Retract
  readonly target: EntryId
  readonly cause: RetractionCause
}

/** One of the four acts of design section 5.3, tagged by entry kind. */
export type Act<S, E> =
  | SetupContent<S>
  | RecordAct<E>
  | CorrectAct<S, E>
  | RetractAct

/**
 * One ledger entry: the envelope of design section 5.2. `parents` is a
 * set, empty only for the setup; the fold lists it in the order
 * {@link EntryIdOrder}.
 */
export interface Entry<S, E> {
  readonly id: EntryId
  readonly parents: ReadonlyArray<EntryId>
  readonly act: Act<S, E>
}

/** The counter of an identifier. */
const counterOf = (id: EntryId): number => id.counter

/** The device of an identifier. */
const deviceOf = (id: EntryId): string => id.device

/**
 * The total order on identifiers: by counter, then by device for equal
 * counters. Lamport's total order with the device as the order on
 * processes (design section 5.1).
 */
export const EntryIdOrder: Order.Order<EntryId> = Order.combine(
  Order.mapInput(Order.Number, counterOf),
  Order.mapInput(Order.String, deviceOf),
)

/** The schema of a replacement, {@link Content}, given its two parts. */
export const Content = <S extends Schema.Top, E extends Schema.Top>(
  setup: S,
  event: E,
) =>
  Schema.Union([
    Schema.TaggedStruct(EntryKinds.Setup, { setup }),
    Schema.TaggedStruct(EntryKinds.Record, {
      events: Schema.NonEmptyArray(event),
    }),
  ])

/** The schema of an {@link Act}, given the setup and event schemas. */
export const Act = <S extends Schema.Top, E extends Schema.Top>(
  setup: S,
  event: E,
) =>
  Schema.Union([
    Schema.TaggedStruct(EntryKinds.Setup, { setup }),
    Schema.TaggedStruct(EntryKinds.Record, {
      anchor: EntryId,
      events: Schema.NonEmptyArray(event),
    }),
    Schema.TaggedStruct(EntryKinds.Correct, {
      target: EntryId,
      replacement: Content(setup, event),
    }),
    Schema.TaggedStruct(EntryKinds.Retract, {
      target: EntryId,
      cause: RetractionCause,
    }),
  ])

/**
 * The schema of an {@link Entry}. It refuses a repeated member of
 * `parents` and accepts the members in any order, since `parents` is a
 * set (coordinator ruling F3). A second parent decodes, so a merge needs
 * no new format (claim L11); the fold refuses it.
 */
export const Entry = <S extends Schema.Top, E extends Schema.Top>(
  setup: S,
  event: E,
) =>
  Schema.Struct({
    id: EntryId,
    parents: Schema.Array(EntryId).check(Schema.isUnique()),
    act: Act(setup, event),
  })
