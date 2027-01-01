import { expect, it } from "@effect/vitest"
import { Cause, Effect, Exit } from "effect"
import {
  programSearch, searchPath, type Move, type SearchFaults,
} from "./save-search.ts"
import { writeStale } from "./save-oracle.ts"

const bounds = { depth: 6, taps: 2, proposalsPerTap: 3, troubles: 2 }

// Six moves, two taps, three proposals per tap and two troubles visited
// 3,157 states and 20,992 transitions in 3.2 s alone on the shared Mac.
// Smaller bounds also allow two troubles. These are wider on purpose, so that
// more moves come before, between and after them. The timeout gives the full
// search and recovery from every state room under local load.
it.effect("explores the save protocol and settles waiting taps from every state", () =>
  Effect.gen(function* () {
    const explored = yield* programSearch(bounds)
    expect(explored).toEqual({ states: 3_157, edges: 20_992 })
  }), 30_000,
)

const propose = (tap: number): Move => ({ kind: "propose", tap })
const commit = (proposal: number): Move => ({ kind: "commit", proposal })
const restoreSetup: Move = { kind: "restore", copy: 0 }
const missing = "an act called saved is not in the file"
const twice = "a tap twice in a text"

interface Counterexample {
  readonly name: string
  readonly moves: ReadonlyArray<Move>
  readonly faults: SearchFaults
  readonly message: string
}

const counterexamples: ReadonlyArray<Counterexample> = [
  {
    name: "one identifier for every proposal",
    moves: [propose(0), propose(1), commit(0), commit(1)],
    faults: { repeatIdentifier: true },
    message: missing,
  },
  {
    name: "ignoring earlier identifiers",
    moves: [propose(0), commit(0), propose(0), commit(1)],
    faults: { earlier: () => [] },
    message: twice,
  },
  {
    name: "keeping only the latest earlier identifier",
    moves: [propose(0), propose(0), commit(0), propose(0), commit(2)],
    faults: { earlier: (identifiers) => identifiers.slice(-1) },
    message: twice,
  },
  {
    name: "publishing a stale proposal without checking its parent",
    moves: [propose(0), propose(1), commit(0), commit(1)],
    faults: { commit: writeStale },
    message: "a text that does not fold",
  },
  {
    name: "publishing over a different file image",
    moves: [propose(0), commit(0), propose(1), restoreSetup, commit(1)],
    faults: { skipComparison: true },
    message: "a write over another program's change",
  },
  {
    name: "reporting an unclear save as saved",
    moves: [propose(0), { kind: "commit", proposal: 0, trouble: "unclear before" }],
    faults: { unclearIsSaved: true },
    message: missing,
  },
  {
    name: "confirming a save from the held text alone",
    moves: [propose(0), commit(0), restoreSetup, commit(0)],
    faults: { useHeldText: true },
    message: missing,
  },
  {
    name: "forgetting earlier proposals after an unclear save",
    moves: [
      propose(0), { kind: "commit", proposal: 0, trouble: "unclear after" },
      propose(0), commit(1),
    ],
    faults: { forgetAfterUnclear: true },
    message: twice,
  },
]

it.effect.each(counterexamples)("searches out $name", ({ faults, message }) =>
  Effect.gen(function* () {
    const exit = yield* Effect.exit(programSearch(bounds, faults))
    expect(Exit.isFailure(exit) ? String(Cause.squash(exit.cause)) : exit).toContain(message)
  }),
)

it.effect.each(counterexamples)("fails on a short path with $name", ({ moves, faults, message }) =>
  Effect.gen(function* () {
    const exit = yield* Effect.exit(searchPath(moves, faults))
    expect(Exit.isFailure(exit) ? String(Cause.squash(exit.cause)) : exit).toContain(message)
  }),
)
