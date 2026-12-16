/**
 * Game order (design section 6.7): the tree of `record` entries under
 * their anchors, walked depth first, and the entry an insert before X is
 * anchored on.
 */
import { Array as Arr, Equal, Option, pipe } from "effect"
import type { EntryId } from "../domain/ledger.ts"
import {
  childrenOf as childrenOfKey,
  keyOf,
  setupIn,
} from "./ledger-index.ts"
import { indexOf, type StructuredLedger } from "./sealed.ts"
import {
  pushAll,
  stackOf,
  type Stack,
  type StackCell,
} from "./stack.ts"

/**
 * The walk of the game-order tree, the setup first: a node, then each
 * child's subtree, children by identifier, highest first. This is the
 * sibling order of ruling R20 and of RGA (Roh et al. 2011; Attiya et al.
 * 2016). Retracted entries keep their places in the walk, as RGA keeps
 * tombstones, so their children keep theirs too. Each identifier is a
 * fresh copy (review finding mxpj4fk4-mj5dpp:F2).
 */
export const gameOrder = <S, E>(
  ledger: StructuredLedger<S, E>,
): ReadonlyArray<EntryId> =>
  Arr.unfold(stackOf([setupIn(indexOf(ledger)).id]), walkFrom(ledger))

/**
 * W of design section 6.7: the entry immediately before `id` in the walk,
 * retracted entries included. An insert before `id` is stored as a
 * `record` anchored on W, and so lands immediately before `id`. W is the
 * setup when `id` is the first entry after it. None when `id` is the
 * setup or is not in the walk.
 */
export const entryBefore = <S, E>(
  ledger: StructuredLedger<S, E>,
  id: EntryId,
): Option.Option<EntryId> => {
  const walk = gameOrder(ledger)
  return pipe(
    Arr.findFirstIndex(walk, Equal.equals(id)),
    Option.flatMap(placeBefore(walk)),
  )
}

/** The entry at the place before `place` in `walk`, if there is one. */
const placeBefore =
  (walk: ReadonlyArray<EntryId>) =>
  (place: number): Option.Option<EntryId> =>
    Arr.get(walk, place - 1)

/** One step of the walk: none once the stack is empty. */
const walkFrom =
  <S, E>(ledger: StructuredLedger<S, E>) =>
  (
    stack: Stack<EntryId>,
  ): Option.Option<readonly [EntryId, Stack<EntryId>]> =>
    Option.map(stack, walkCell(ledger))

/** {@link walkStep} on one cell of the stack. */
const walkCell =
  <S, E>(ledger: StructuredLedger<S, E>) =>
  (cell: StackCell<EntryId>): readonly [EntryId, Stack<EntryId>] =>
    walkStep(ledger, cell.top, cell.rest)

/**
 * Emits `top` and puts its children on the stack, the oldest lowest, so
 * that the newest child's subtree is walked first.
 */
const walkStep = <S, E>(
  ledger: StructuredLedger<S, E>,
  top: EntryId,
  rest: Stack<EntryId>,
): readonly [EntryId, Stack<EntryId>] => [
  top,
  pushAll(rest, Arr.reverse(childrenOf(ledger, top))),
]

/** The children of `id`, newest first. */
const childrenOf = <S, E>(
  ledger: StructuredLedger<S, E>,
  id: EntryId,
): ReadonlyArray<EntryId> => childrenOfKey(indexOf(ledger), keyOf(id))
