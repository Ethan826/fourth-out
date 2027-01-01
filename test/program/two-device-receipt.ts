import { assert } from "@effect/vitest"
import { Array as Arr, Cause, Effect, Equal, Exit, Fiber, Result } from "effect"
import { GameNameTaken, NotSaved, SaveUnclear } from "../../src/domain/game-store-refusals.ts"
import { EntryIdOrder } from "../../src/domain/ledger.ts"
import { SavedKind } from "../../src/domain/saved-game.ts"
import { Fork } from "../../src/features/fold.ts"
import { LedgersDoNotJoin } from "../../src/features/receive.ts"
import { root } from "./fixtures.ts"
import type { memoizedFold } from "./save-oracle.ts"
import type { Issued, State } from "./save-search.ts"
import type { memoizedProgram } from "./two-device-calls.ts"
import { failed, gameName, unicode, type Trouble } from "./two-device-files.ts"

export interface Sent {
  readonly text: string
  readonly acts: ReadonlyArray<Issued>
}

type Simulation = ReturnType<ReturnType<typeof memoizedProgram>>
type Fold = ReturnType<typeof memoizedFold>
const interrupted = { interrupted: true }
const lost = "an act lost by receiving"

export const observeReceipt = Effect.fnUntraced(function* (
  text: string, trouble: Trouble | undefined, simulation: Simulation,
) {
  const request = Effect.result(simulation.program.receiveGame(text))
  const answer = yield* killed(trouble)
    ? Effect.flatMap(Effect.forkChild(request, { startImmediately: true }), Fiber.await)
    : Effect.exit(request)
  const actual = yield* simulation.stateAfter
  return { actual, answer: inspectExit(answer), writes: simulation.writes, attempts: simulation.attempts }
})

type Observation = Effect.Success<ReturnType<typeof observeReceipt>>

export const checkReceipt = (
  state: State, sent: Sent, trouble: Trouble | undefined, observation: Observation, fold: Fold,
) => {
  const { actual, answer, writes, attempts } = observation
  const copies = receiptWrites(state, sent, writes, fold)
  if ("success" in answer) {
    assertRetainsActs(state, sent, actual.file, fold)
  }
  const expected = expectedReceipt(state, sent, trouble, fold)
  assert(Equal.equals(answer, expected.answer), "a different receipt answer from the model")
  assert(actual.file === expected.file, "a different file after receipt")
  assert(writes.length === expected.writes, "a different number of receipt writes")
  assert(actual.nextIdentifier === state.nextIdentifier, "receiving allocated an identifier")
  return {
    state: { ...state, ...actual, modelHeld: expected.held, copies },
    answer, writes, attempts,
  }
}

const killed = (trouble: Trouble | undefined) => trouble === "kill before" || trouble === "kill after"

const inspectExit = <Success, Error>(exit: Exit.Exit<Result.Result<Success, Error>>) => {
  if (Exit.isSuccess(exit)) return exit.value
  assert(Cause.hasInterruptsOnly(exit.cause), "a receipt failed outside its answer channel")
  return interrupted
}

const receiptWrites = (state: State, sent: Sent, writes: Simulation["writes"], fold: Fold) => {
  if (writes.length === 0) return state.copies
  const copies = new Map(state.copies)
  for (const { operation, before, observed, after } of writes) {
    assert(observed === state.file && before === observed, "a write over another program's change")
    if (operation === "replace") {
      assert(before !== undefined && before === (state.modelHeld ?? state.file),
        "a receipt replaced a text other than the one it opened")
      const existing = actsOn(state, before)
      assert(prefix(existing, sent.acts), lost)
      assert(existing.length < sent.acts.length, "replacement added no entries")
    }
    assert(after === sent.text && Equal.equals(fold(after).entries, [root, ...sent.acts.map(({ entry }) => entry)]),
      "a receipt wrote different entries from the copy sent")
    copies.set(after, sent.acts)
  }
  return copies
}

const assertRetainsActs = (state: State, sent: Sent, file: string | undefined, fold: Fold) => {
  assert(file !== undefined, lost)
  const required = [root, ...sent.acts.map(entryOf), ...actsOn(state, state.file).map(entryOf)]
  const recorded = fold(file).entries
  assert(required.every((entry) => recorded.some((actual) => Equal.equals(actual, entry))), lost)
}

const entryOf = ({ entry }: Issued) => entry

export const actsOn = (state: State, text: string | undefined) => {
  if (text === undefined) return Arr.empty<Issued>()
  const acts = state.copies.get(text)
  assert(acts !== undefined, "the model has no acts for the text")
  return acts
}

const prefix = (shorter: ReadonlyArray<Issued>, longer: ReadonlyArray<Issued>) =>
  shorter.length <= longer.length && shorter.every((act, index) => Equal.equals(act, longer[index]))

const expectedReceipt = (state: State, sent: Sent, trouble: Trouble | undefined, fold: Fold) => {
  const local = state.modelHeld ?? state.file
  const existing = actsOn(state, local)
  if (local !== undefined && !prefix(existing, sent.acts) && !prefix(sent.acts, existing)) {
    return unchanged(state, Result.fail(fork(existing, sent.acts)))
  }
  if (local !== state.file) return { ...unchanged(state, Result.fail(new SaveUnclear())), held: undefined }
  const added = local === undefined ? 1 + sent.acts.length : Math.max(sent.acts.length - existing.length, 0)
  if (added === 0 && local !== undefined) {
    return { ...unchanged(state, received(fold, local, added)), held: local }
  }
  return expectedPublication(state, sent.text, added, trouble, fold)
}

const fork = (existing: ReadonlyArray<Issued>, incoming: ReadonlyArray<Issued>) => {
  const index = existing.findIndex((act, position) => !Equal.equals(act, incoming[position]))
  const left = existing[index]?.entry
  const right = incoming[index]?.entry
  const parent = left?.parents[0]
  assert(left !== undefined && right !== undefined && parent !== undefined, "a fork needs two children")
  return new LedgersDoNotJoin({
    refusals: [new Fork({ parent, children: Arr.sort([left.id, right.id], EntryIdOrder) })],
  })
}

const unchanged = <Answer>(state: State, answer: Answer) =>
  ({ answer, file: state.file, held: state.modelHeld, writes: 0 })

const received = (fold: Fold, text: string, added: number) =>
  Result.succeed({ _tag: SavedKind.enums.GameReceived, game: fold(text), added })

const expectedPublication = (
  state: State, text: string, added: number, trouble: Trouble | undefined, fold: Fold,
) => {
  switch (trouble) {
    case "name taken": return unchanged(state, Result.fail(new GameNameTaken({ name: gameName })))
    case "failed": return unchanged(state, Result.fail(new NotSaved({ refusal: failed })))
    case "not unicode": return unchanged(state, Result.fail(new NotSaved({ refusal: unicode })))
    case "kill before": return { ...unchanged(state, interrupted), held: undefined }
    case "kill after": return { answer: interrupted, file: text, held: undefined, writes: 1 }
    case "unclear after": return { answer: Result.fail(new SaveUnclear()), file: text, held: undefined, writes: 1 }
    case "unclear before":
    case "changed":
    case "not plain": return { ...unchanged(state, Result.fail(new SaveUnclear())), held: undefined }
    case "lost answer":
    case undefined: return { answer: received(fold, text, added), file: text, held: text, writes: 1 }
  }
}
