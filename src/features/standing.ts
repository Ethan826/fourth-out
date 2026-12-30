/**
 * Which entries are in force as of a prefix of write order (design
 * section 6.5), worked out on demand. Each answer carries what was learned
 * while working it out, so that the checks of one prefix share it: an
 * entry's status is settled at most once per prefix.
 */
import { Array as Arr, HashMap, Option } from "effect"
import type { DeviceId, EntryId } from "../domain/ledger.ts"
import {
  isWrittenBefore,
  keyOf,
  keysIn,
  retractorKeysOf,
  sizeOf,
  undoableOf,
  type LedgerIndex,
} from "./ledger-index.ts"
import {
  iterate,
  push,
  pushAll,
  stackOf,
  type Stack,
  type StackCell,
} from "./stack.ts"

/** The keys of the `retract` entries that target the entry under a key. */
export type RetractorLookup = (key: string) => ReadonlyArray<string>

/** The portion of a ledger visible to one writer. */
export interface Prefix<S, E> {
  /** The index of the full ledger from which this prefix is taken. */
  readonly index: LedgerIndex<S, E>
  /**
   * The number of entries visible from the start of write order (design
   * section 6.4).
   */
  readonly visible: number
  /** The ledger's lookup of retractors by the key of their target. */
  readonly retractorsOf: RetractorLookup
}

/**
 * The statuses settled so far in one prefix, by key: true when in force.
 * They hold for that prefix only, since a later entry can change them.
 */
export type Known = HashMap.HashMap<string, boolean>

/** The result of a query over a ledger prefix. */
export interface Answer<A> {
  /** The result of the query against this prefix. */
  readonly answer: A
  /**
   * Entry statuses settled by this and earlier queries against this prefix.
   */
  readonly known: Known
}

/** The scan for an undo candidate: the one found, if any, and statuses. */
interface Scan {
  readonly found: Option.Option<EntryId>
  readonly known: Known
}

/** A walk up the retractions above one entry, with its own stack. */
interface Settling {
  readonly pending: Stack<string>
  readonly known: Known
}

/** Nothing settled yet. */
export const nothingKnown: Known = HashMap.empty()

/** The retractor lookup of an index. */
export const retractorsIn =
  <S, E>(index: LedgerIndex<S, E>): RetractorLookup =>
  (key) =>
    retractorKeysOf(index, key)

/** The whole ledger of `index` as a prefix: every entry visible. */
export const wholePrefix = <S, E>(index: LedgerIndex<S, E>): Prefix<S, E> => ({
  index,
  visible: sizeOf(index),
  retractorsOf: retractorsIn(index),
})

/**
 * Whether `id` is in force in the prefix: visible, and no in-force
 * `retract` entry of the prefix targets it (design section 6.5). The walk
 * ends because a retraction's target has a smaller counter. An identifier
 * the prefix does not hold is not in force.
 */
export const inForceAt = <S, E>(
  prefix: Prefix<S, E>,
  known: Known,
  id: EntryId,
): Answer<boolean> =>
  isVisible(prefix, keyOf(id))
    ? statusAnswer(settle(prefix, known, keyOf(id)), keyOf(id))
    : { answer: false, known }

/**
 * The act undo on `device` would retract in the prefix: the newest undoable
 * act still in force across that computer's openings, or none (section 6.5).
 * Acts of another computer are never candidates (section 13.7).
 */
export const candidateAt = <S, E>(
  prefix: Prefix<S, E>,
  known: Known,
  device: DeviceId,
): Answer<Option.Option<EntryId>> => {
  const scan = Arr.reduce(
    undoableOf(prefix.index, device),
    { found: Option.none(), known },
    scanStep(prefix),
  )
  return { answer: scan.found, known: scan.known }
}

/**
 * Every entry of the prefix settled, from the newest down, so that each
 * retraction is settled before its target.
 */
export const settleAll = <S, E>(prefix: Prefix<S, E>): Known =>
  Arr.reduce(
    Arr.reverse(keysIn(prefix.index)),
    nothingKnown,
    settleKeyIn(prefix),
  )

/** The status of `key` in `known`; false when it is not settled. */
export const statusIn = (known: Known, key: string): boolean =>
  Option.getOrElse(HashMap.get(known, key), () => false)

/** `known`, with the entry under `key` and every retraction above it settled. */
const settleKeyIn =
  <S, E>(prefix: Prefix<S, E>) =>
  (known: Known, key: string): Known =>
    settle(prefix, known, key)

/**
 * One step of the scan for an undo candidate, newest act first: once a
 * candidate is found the rest are passed over, and each act asked about
 * reuses the statuses the newer ones settled.
 */
const scanStep =
  <S, E>(prefix: Prefix<S, E>) =>
  (scan: Scan, id: EntryId): Scan =>
    Option.isSome(scan.found)
      ? scan
      : scanned(inForceAt(prefix, scan.known, id), id)

/** The scan after asking whether `id` is in force. */
const scanned = (status: Answer<boolean>, id: EntryId): Scan => ({
  found: status.answer ? Option.some(id) : Option.none(),
  known: status.known,
})

/** Whether the prefix holds the entry under `key`. */
const isVisible = <S, E>(prefix: Prefix<S, E>, key: string): boolean =>
  isWrittenBefore(prefix.index, key, prefix.visible)

/** The status of `key`, settled in `known`, as an answer. */
const statusAnswer = (known: Known, key: string): Answer<boolean> => ({
  answer: statusIn(known, key),
  known,
})

/** `known`, with `key` and every retraction above it settled. */
const settle = <S, E>(
  prefix: Prefix<S, E>,
  known: Known,
  key: string,
): Known =>
  iterate<Settling>({ pending: stackOf([key]), known }, settleStep(prefix))
    .known

/** One step of {@link settle}: the top of the stack settled or opened. */
const settleStep =
  <S, E>(prefix: Prefix<S, E>) =>
  (state: Settling): Option.Option<Settling> =>
    Option.map(state.pending, settleCell(prefix, state.known))

/** {@link settleTop} on one cell of the stack. */
const settleCell =
  <S, E>(prefix: Prefix<S, E>, known: Known) =>
  (cell: StackCell<string>): Settling =>
    settleTop(prefix, known, cell.top, cell.rest)

/**
 * One step of {@link settle}. A key already settled is dropped. A key
 * whose visible retractors are all settled is settled: in force when none
 * of them is. Otherwise its unsettled retractors go on the stack above it.
 */
const settleTop = <S, E>(
  prefix: Prefix<S, E>,
  known: Known,
  top: string,
  rest: Stack<string>,
): Settling =>
  HashMap.has(known, top)
    ? { pending: rest, known }
    : settleUnknown(prefix, known, top, rest)

/** {@link settleTop} for a key not yet settled. */
const settleUnknown = <S, E>(
  prefix: Prefix<S, E>,
  known: Known,
  top: string,
  rest: Stack<string>,
): Settling => {
  const retractors = visibleRetractors(prefix, top)
  const unsettled = Arr.filter(retractors, isUnsettledIn(known))
  return Arr.isReadonlyArrayNonEmpty(unsettled)
    ? { pending: pushAll(push(rest, top), unsettled), known }
    : { pending: rest, known: settled(known, top, retractors) }
}

/** Whether `key` is not yet settled in `known`. */
const isUnsettledIn =
  (known: Known) =>
  (key: string): boolean =>
    !HashMap.has(known, key)

/** `known` with `top` settled, given its settled retractors. */
const settled = (
  known: Known,
  top: string,
  retractors: ReadonlyArray<string>,
): Known =>
  HashMap.set(known, top, !Arr.some(retractors, isInForceIn(known)))

/** Whether the entry under `key` is settled in force in `known`. */
const isInForceIn =
  (known: Known) =>
  (key: string): boolean =>
    statusIn(known, key)

/** The keys of the retractions of `key` the prefix holds. */
const visibleRetractors = <S, E>(
  prefix: Prefix<S, E>,
  key: string,
): ReadonlyArray<string> =>
  Arr.filter(prefix.retractorsOf(key), isVisibleIn(prefix))

/** Whether the prefix holds the entry under `key`. */
const isVisibleIn =
  <S, E>(prefix: Prefix<S, E>) =>
  (key: string): boolean =>
    isVisible(prefix, key)
