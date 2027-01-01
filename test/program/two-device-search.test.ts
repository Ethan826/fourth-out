import { expect, it } from "@effect/vitest"
import { Array as Arr, Cause, Effect, Exit, HashMap, Predicate, Result } from "effect"
import { GameNameTaken, GameNotFound, NotSaved, SaveUnclear } from "../../src/domain/game-store-refusals.ts"
import { SavedKind } from "../../src/domain/saved-game.ts"
import { folded, initialText, root, textOf } from "./fixtures.ts"
import { heldImage, receipt } from "./receive-fixtures.ts"
import { writeTroubles } from "./save-search.ts"
import { failed, gameName, unicode, type Fault, type Trouble } from "./two-device-files.ts"
import {
  commit, firstPitch, last, propose, receive, remove, resolve, restoreA, runPath, save, send, type PathMove,
} from "./two-device-path.ts"
import { recoverDevices, searchDevices } from "./two-device-search.ts"
import { devices, twoDeviceStep } from "./two-device-step.ts"

const bounds = { depth: 8, taps: 2, proposalsPerTap: 2, troubles: 1 }
const createTroubles: ReadonlyArray<Trouble> = [
  "name taken", "failed", "not unicode", "unclear before", "unclear after",
  "kill before", "kill after", "lost answer",
]
const bothFiles = {
  states: 30_261, transitions: 142_150, creates: 1_350, replaces: 6_956,
  noWrite: 22_232, forks: 824, retryZero: 2_078, retryMore: 5_218, commitsOnB: 5_408,
  settledTaps: 25_452,
}
const emptyB = {
  states: 11_783, transitions: 49_634, creates: 3_744, replaces: 635,
  noWrite: 7_026, forks: 26, retryZero: 1_039, retryMore: 1_658, commitsOnB: 1_060,
  settledTaps: 10_590,
}

// Eight moves, two taps, two proposals per tap and one trouble visited
// 30,261 states and 142,150 transitions in 4.5 to 15.72 s with both files, and
// 11,783 states and 49,634 transitions in 1.8 to 4.69 s with B initially empty.
// The shorter times are from a quieter Mac. The 65 s limit for both files
// is about four times that search's slowest measured run.
// Eight moves reach forks even when B starts empty. Both tests also recover
// waiting taps from every state.
it.effect("searches both devices starting with a file", () =>
  Effect.gen(function* () {
    expect(yield* searchDevices(bounds, true)).toEqual(bothFiles)
  }), 65_000,
)

it.effect("searches with B starting without a file", () =>
  Effect.gen(function* () {
    expect(yield* searchDevices(bounds, false)).toEqual(emptyB)
  }), 30_000,
)

interface Counterexample {
  readonly title: string
  readonly fault: Fault
  readonly prefix: ReadonlyArray<PathMove>
  readonly final: PathMove
  readonly message: string
  readonly answer: string
}
const lostAct = "an act lost by receiving"
const counterexamples: ReadonlyArray<Counterexample> = [
  {
    title: "replacing a fork", fault: "fork", prefix: [...save("A", 0), ...save("B", 1), send("A")],
    final: receive("B"), message: lostAct, answer: "LedgersDoNotJoin",
  },
  {
    title: "replacing with an older copy", fault: "older", prefix: [send("B"), ...save("A", 0)],
    final: receive("A"), message: lostAct, answer: SavedKind.enums.GameReceived,
  },
  {
    title: "replacing without comparing", fault: "unchecked replace",
    prefix: [propose("A", 0), remove("A"), ...save("B", 1), send("B")],
    final: receive("A"), message: "a write over another program's change", answer: "SaveUnclear",
  },
  {
    title: "confirming over restored text", fault: "unchecked repeat",
    prefix: [...save("A", 0), send("A"), restoreA],
    final: receive("A"), message: lostAct, answer: "SaveUnclear",
  },
  {
    title: "confirming over a missing file", fault: "unchecked repeat",
    prefix: [...save("A", 0), send("A"), remove("A")],
    final: receive("A"), message: lostAct, answer: "SaveUnclear",
  },
  {
    title: "reusing an identifier on B", fault: "shared identifiers", prefix: [...save("A", 0), propose("B", 1)],
    final: commit("B"), message: "one identifier names two acts", answer: SavedKind.enums.ActSaved,
  },
]

const faultSearches = new Map(counterexamples.map(({ fault, message }) => [fault, message]))
const faultSearch = (fault: Fault, message: string) =>
  Effect.gen(function* () {
    expect(failureMessage(yield* Effect.exit(searchDevices(bounds, true, fault)))).toBe(message)
  })

// The full search took 1.35 s to reach the fork. Both devices have to record
// independently before the faulty receipt can discard either act.
it.effect("finds replacing a fork in the full search", () => faultSearch("fork", lostAct), 10_000)
const defaultTimeoutFaults = Array.from(faultSearches, ([fault, message]) => ({ fault, message }))
  .filter(({ fault }) => fault !== "fork")
it.effect.each(defaultTimeoutFaults)("finds $fault in the full search", ({ fault, message }) =>
  faultSearch(fault, message))

it.effect.each(counterexamples)("checks the first failing move for $title", ({ prefix, final, fault, message, answer }) =>
  Effect.gen(function* () {
    const faulty = yield* runPath(prefix, true, fault)
    const failingMove = resolve(faulty.world, final)
    expect(failureMessage(yield* Effect.exit(twoDeviceStep(fault)(faulty.world, failingMove)))).toBe(message)
    const real = yield* runPath([...prefix, final])
    const outcome = last(real.outcomes)
    expect(outcome?.answer).toMatchObject(answer === SavedKind.enums.GameReceived
      ? { success: { _tag: answer, added: 0 } }
      : answer === SavedKind.enums.ActSaved ? { success: { _tag: answer } } : { failure: { _tag: answer } })
    if (fault === "unchecked replace") {
      expect(outcome?.attempts).toEqual(["replace"])
      expect(outcome?.writes).toEqual([])
      expect(real.world.A.file).toBeUndefined()
      expect(real.world.A.held).toEqual(HashMap.empty())
    }
  }),
)

const failureMessage = (exit: Exit.Exit<unknown, unknown>) => {
  if (Exit.isSuccess(exit)) return exit
  const error = Cause.squash(exit.cause)
  return Predicate.hasProperty(error, "message") ? error.message : error
}

const troubledReceipts = [
  ...createTroubles.map((trouble) => ({ operation: "create", trouble })),
  ...writeTroubles.map((trouble) => ({ operation: "replace", trouble })),
]

it.effect.each(troubledReceipts)("checks the receipt $operation with $trouble", ({ operation, trouble }) =>
  Effect.gen(function* () {
    const create = operation === "create"
    const prefix = create ? save("A", 0) : [send("B"), ...save("A", 0)]
    const path = yield* runPath([...prefix, send("A"), receive("B", trouble)], !create)
    const result = last(path.outcomes)
    const entry = firstPitch("A")
    const file = textOf(root, entry)
    const written = trouble === "unclear after" || trouble === "kill after" || trouble === "lost answer"
    expect(result?.answer).toEqual(troubledAnswer(trouble, create ? 2 : 1, entry))
    expect(result?.attempts).toEqual([operation])
    expect(result?.writes?.length).toBe(Number(written))
    expect(path.world.B.file).toBe(written ? file : create ? undefined : initialText)
    const kept = !create && (trouble === "failed" || trouble === "not unicode")
    const held = trouble === "lost answer" ? heldImage(gameName, file, root, entry)
      : kept ? heldImage(gameName, initialText, root) : HashMap.empty()
    expect(path.world.B.held).toEqual(held)
  }),
)

const troubledAnswer = (trouble: Trouble, added: number, entry: ReturnType<typeof firstPitch>) => {
  switch (trouble) {
    case "lost answer": return Result.succeed(receipt(added, root, entry))
    case "kill before":
    case "kill after": return { interrupted: true }
    case "failed": return Result.fail(new NotSaved({ refusal: failed }))
    case "not unicode": return Result.fail(new NotSaved({ refusal: unicode }))
    case "name taken": return Result.fail(new GameNameTaken({ name: gameName }))
    default: return Result.fail(new SaveUnclear())
  }
}

it.effect("refuses a fork against the held game after restoring an older file", () =>
  Effect.gen(function* () {
    const path = yield* runPath([...save("A", 0), restoreA, ...save("B", 1), send("B"), receive("A")])
    expect(last(path.outcomes)?.answer).toMatchObject({ failure: { _tag: "LedgersDoNotJoin" } })
    expect(last(path.outcomes)?.writes).toEqual([])
    expect(path.world.A.file).toBe(initialText)
    const entry = firstPitch("A")
    expect(path.world.A.held).toEqual(heldImage(gameName, textOf(root, entry), root, entry))
  }),
)

it.effect("checks the exact sent text and closes on restored or missing text", () =>
  Effect.gen(function* () {
    const old = yield* runPath([...save("A", 0), send("A"), restoreA, send("A")])
    const missing = yield* runPath([...save("A", 0), remove("A"), send("A"), send("A")])
    const unchangedSend = old.outcomes[2]
    const text = textOf(root, firstPitch("A"))
    expect(unchangedSend?.answer).toEqual(Result.succeed(text))
    expect(unchangedSend?.world.A.held).toEqual(heldImage(gameName, text, root, firstPitch("A")))
    expect(last(old.outcomes)?.answer).toEqual(Result.fail(new SaveUnclear()))
    expect(missing.outcomes[3]?.answer).toEqual(Result.fail(new SaveUnclear()))
    expect(last(missing.outcomes)?.answer).toEqual(Result.fail(new GameNotFound({ files: Arr.empty() })))
    for (const outcome of [unchangedSend, last(old.outcomes), missing.outcomes[3], last(missing.outcomes)]) {
      expect(outcome?.writes).toEqual([])
    }
    expect(old.world.A.held).toEqual(HashMap.empty())
    expect(missing.outcomes[3]?.world.A.held).toEqual(HashMap.empty())
    expect(missing.world.A.held).toEqual(HashMap.empty())
  }),
)

it.effect.each(devices)("checks saved, already saved and lost answers on %s", (device) =>
  Effect.gen(function* () {
    const saved = yield* runPath([...save(device, 0), propose(device, 0)])
    const entry = firstPitch(device)
    const text = textOf(root, entry)
    const game = folded(root, entry)
    expect(saved.outcomes[1]?.answer).toEqual(Result.succeed({ _tag: SavedKind.enums.ActSaved, game }))
    expect(last(saved.outcomes)?.answer).toEqual(Result.succeed({ _tag: SavedKind.enums.AlreadySaved, entry }))
    const lost = yield* runPath([propose(device, 0), { device, kind: "commit", proposal: 0, trouble: "lost answer" }])
    expect(last(lost.outcomes)?.answer).toEqual(Result.succeed({ _tag: SavedKind.enums.ActSaved, game }))
    expect(lost.world.taps[0]?.done).toBe(false)
    expect(saved.outcomes[1]?.world[device].file).toBe(text)
    expect(lost.world[device].file).toBe(text)
    expect(saved.outcomes[1]?.world[device].copies.get(text)?.map(({ tap }) => tap)).toEqual([0])
    expect(saved.world[device].copies.get(text)?.map(({ tap }) => tap)).toEqual([0])
    expect(lost.world[device].copies.get(text)?.map(({ tap }) => tap)).toEqual([0])
  }),
)

it.effect("retries a published creation on B and sends B’s first act back to A", () =>
  Effect.gen(function* () {
    const path = yield* runPath([
      send("A"), receive("B", "unclear after"), receive("B"),
      ...save("B", 0), send("B"), receive("A"),
    ], false)
    expect(path.outcomes[1]?.answer).toEqual(Result.fail(new SaveUnclear()))
    expect(path.outcomes[2]?.answer).toEqual(Result.succeed(receipt(0, root)))
    expect(path.outcomes[2]?.writes).toEqual([])
    expect(last(path.outcomes)?.answer).toEqual(Result.succeed(receipt(1, root, firstPitch("B"))))
    expect(path.world.A.file).toBe(path.world.B.file)
  }),
)

it.effect("retries a creation on B that put no file in place", () =>
  Effect.gen(function* () {
    const path = yield* runPath([send("A"), receive("B", "unclear before"), receive("B")], false)
    expect(path.outcomes[1]?.answer).toEqual(Result.fail(new SaveUnclear()))
    expect(path.outcomes[1]?.world.B.file).toBeUndefined()
    expect(last(path.outcomes)?.answer).toEqual(Result.succeed(receipt(1, root)))
    expect(last(path.outcomes)?.writes).toEqual([
      { operation: "create", before: undefined, observed: undefined, after: initialText },
    ])
  }),
)

it.effect("restores A’s removed file and records its waiting tap once", () =>
  Effect.gen(function* () {
    const path = yield* runPath([propose("A", 0), remove("A")])
    expect(path.world.A.file).toBeUndefined()
    const { world: restored } = yield* recoverDevices(path.world, twoDeviceStep())
    expect(restored.taps[0]?.done).toBe(true)
    const entry = firstPitch("A")
    const recorded = textOf(root, entry)
    expect(restored.A.file).toBe(recorded)
    expect(restored.A.copies.get(recorded)?.map(({ tap }) => tap)).toEqual([0])
    expect(restored.A.held).toEqual(heldImage(gameName, recorded, root, entry))
  }),
)
