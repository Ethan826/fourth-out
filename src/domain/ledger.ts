/**
 * The ledger: entry identifiers, the four kinds of entry and the schemas
 * that decode them (design section 5). The setup and the event are type
 * parameters here; T03 supplies `GameSetup` and `GameEvent`.
 */
import { Option, Order, Schema, String } from "effect"
import type { Array as Arr } from "effect"
import { GameId } from "./game.ts"

/** The four kinds of entry, design section 5.3. */
export const EntryKind = Schema.Enum({
  Setup: "setup",
  Record: "record",
  Correct: "correct",
  Retract: "retract",
})

/** Why a `retract` entry was written: by the scorer, or by undo (5.3). */
export const RetractionCause = Schema.Enum({ Scorer: "scorer", Undo: "undo" })

/**
 * The three fields through which an entry names another entry: a member
 * of `parents`, an `anchor` or a `target` (design section 6.3, check 1).
 * Refusals that report a reference name its role with these values.
 */
export const ReferenceRole = Schema.Enum({
  Parent: "parent",
  Anchor: "anchor",
  Target: "target",
})

/** One of the four entry kinds. */
export type EntryKind = typeof EntryKind.Type

/** `scorer` or `undo`. */
export type RetractionCause = typeof RetractionCause.Type

/** `parent`, `anchor` or `target`. */
export type ReferenceRole = typeof ReferenceRole.Type

/**
 * The full identifier of a writer, any text including empty text. A writer
 * can use a new identifier on each opening. Two writers never share one,
 * and an opening's identifier is never used again, so that no two acts get
 * the same entry identifier (design section 5.1).
 */
export const DeviceId = Schema.String.pipe(Schema.brand("DeviceId"))

/** The full identifier of a writer, including its opening when present. */
export type DeviceId = typeof DeviceId.Type

const openingSeparator = "/"

/**
 * The computer that owns this writer's undo history (section 5.1): the text
 * before the first slash, or the whole identifier when there is no slash.
 * The computer's part may be empty.
 */
export const computerOf = (device: DeviceId): string =>
  Option.match(String.indexOf(device, openingSeparator), {
    onNone: () => device,
    onSome: (separator) => String.slice(device, 0, separator),
  })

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

/** An entry's combined identifier (design section 5.1). */
export const EntryId = Schema.Struct({
  /** The writer's full identifier, including its opening when present. */
  device: DeviceId,
  /**
   * The writer's positive Lamport counter, one more than the highest it holds
   * (design section 5.1).
   */
  counter: Counter
})

/** An entry's identifier. Every reference between entries is one. */
export type EntryId = typeof EntryId.Type

/** The setup data of an original or replacement (design section 5.3). */
export interface SetupContent<S> {
  readonly _tag: typeof EntryKind.enums.Setup
  /**
   * The setup data established by the original or supplied as a replacement.
   */
  readonly setup: S
}

/** The events of a `record` entry, and events offered as a replacement. */
export interface EventsContent<E> {
  readonly _tag: typeof EntryKind.enums.Record
  /**
   * The nonempty sequence of original or replacement events, in game order.
   */
  readonly events: Arr.NonEmptyReadonlyArray<E>
}

/**
 * What a correction replaces its subject's content with: a setup, or a
 * nonempty list of events. A tagged union, so the two never mix whatever
 * the type arguments are (coordinator ruling F2).
 */
export type Content<S, E> = SetupContent<S> | EventsContent<E>

/** The act that establishes a game's identity and setup (section 5.2). */
export interface SetupAct<S> extends SetupContent<S> {
  /** The game's nonempty identifier, fixed at creation (section 5.2). */
  readonly game: GameId
}

/** The act of recording events. */
export interface RecordAct<E> extends EventsContent<E> {
  /** The setup or record after which these events are placed in game order. */
  readonly anchor: EntryId
}

/** The act of correcting a subject (design section 5.3). */
export interface CorrectAct<S, E> {
  readonly _tag: typeof EntryKind.enums.Correct
  /** The setup, record or correction whose subject receives a new version. */
  readonly target: EntryId
  /** The new setup or event list that replaces the subject's content. */
  readonly replacement: Content<S, E>
}

/** The act of retracting an entry. */
export interface RetractAct {
  readonly _tag: typeof EntryKind.enums.Retract
  /**
   * The entry the retraction takes out of force (design sections 5.3 and 6.5).
   */
  readonly target: EntryId
  /** Whether the scorer requested the retraction directly or used undo. */
  readonly cause: RetractionCause
}

/** One of the four acts of design section 5.3, tagged by entry kind. */
export type Act<S, E> =
  | SetupAct<S>
  | RecordAct<E>
  | CorrectAct<S, E>
  | RetractAct

/** One ledger entry, the envelope of design section 5.2. */
export interface Entry<S, E> {
  /** The writing device and Lamport counter that identify this entry. */
  readonly id: EntryId
  /**
   * The set of parent identifiers, empty only for the setup in a valid ledger.
   * The fold lists them in {@link EntryIdOrder}.
   */
  readonly parents: ReadonlyArray<EntryId>
  /** The setup, record, correction or retraction carried by this envelope. */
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
    Schema.TaggedStruct(EntryKind.enums.Setup, {
      /** The setup offered as replacement content. */
      setup
    }),
    Schema.TaggedStruct(EntryKind.enums.Record, {
      /** The nonempty event sequence offered to replace a record. */
      events: Schema.NonEmptyArray(event),
    }),
  ])

/** The schema of an {@link Act}, given the setup and event schemas. */
export const Act = <S extends Schema.Top, E extends Schema.Top>(
  setup: S,
  event: E,
) =>
  Schema.Union([
    Schema.TaggedStruct(EntryKind.enums.Setup, {
      /** The game's nonempty identifier, fixed at creation (section 5.2). */
      game: GameId,
      /** The initial setup data for the game. */
      setup
    }),
    Schema.TaggedStruct(EntryKind.enums.Record, {
      /**
       * The setup or record after which these events are placed in game order.
       */
      anchor: EntryId,
      /** The nonempty sequence of newly recorded events, in game order. */
      events: Schema.NonEmptyArray(event),
    }),
    Schema.TaggedStruct(EntryKind.enums.Correct, {
      /** The entry whose subject this correction revises. */
      target: EntryId,
      /** The new setup or event list offered for that subject. */
      replacement: Content(setup, event),
    }),
    Schema.TaggedStruct(EntryKind.enums.Retract, {
      /** The entry the retraction takes out of force. */
      target: EntryId,
      /** Whether the scorer retracted the entry directly or through undo. */
      cause: RetractionCause,
    }),
  ])

/** The schema of a ledger {@link Entry}. */
export const Entry = <S extends Schema.Top, E extends Schema.Top>(
  setup: S,
  event: E,
) =>
  Schema.Struct({
    /** The writing device and Lamport counter that identify this entry. */
    id: EntryId,
    /**
     * Parent identifiers in any order without duplicates (coordinator ruling
     * F3). The schema accepts a second parent to allow the same format for a
     * merge (claim L11). The fold refuses it.
     */
    parents: Schema.Array(EntryId).check(Schema.isUnique()),
    /**
     * The setup, record, correction or retraction carried by this envelope.
     */
    act: Act(setup, event),
  })
