import { assert } from "@effect/vitest"
import { Effect } from "effect"
import type { Move, State } from "./save-search.ts"

type Advance = (state: State, move: Move) => Effect.Effect<State>
export const recoveryAttempts = 6

export const recover = Effect.fnUntraced(function* (state: State, advance: Advance) {
  let current = state.file === undefined
    ? yield* advance(state, { kind: "restore", copy: state.copies.size - 1 }) : state
  for (const [index, tap] of state.taps.entries()) {
    if (!tap.done) current = yield* settle(current, index, advance)
  }
  assert(current.file !== undefined, "recovery must keep a file in place")
  const recorded = current.copies.get(current.file)
  for (const [index, tap] of state.taps.entries()) {
    if (!tap.done) {
      assert(recorded?.filter((issue) => issue.tap === index).length === 1,
        "a waiting tap did not end in the file exactly once")
    }
  }
})

const settle = Effect.fnUntraced(function* (state: State, tap: number, advance: Advance) {
  let current = state
  for (let step = 0; step < recoveryAttempts && !current.taps[tap]?.done; step += 1) {
    current = yield* advance(current, nextRequest(current, tap))
  }
  assert(current.taps[tap]?.done, "a waiting tap did not settle")
  return current
})

export const nextRequest = (state: State, tap: number): Move => {
  const retry = state.taps[tap]?.retry
  const proposal = retry === undefined ? -1 : state.issued.indexOf(retry)
  return proposal === -1 ? { kind: "propose", tap } : { kind: "commit", proposal }
}
