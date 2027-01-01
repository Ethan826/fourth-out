import { assert } from "@effect/vitest"
import { Array as Arr, Effect, Predicate } from "effect"
import { SavedKind } from "../../src/domain/saved-game.ts"
import { nextRequest, recoveryAttempts } from "./save-recovery.ts"
import { writeTroubles, type Issued, type SearchBounds } from "./save-search.ts"
import type { Device, Fault, Trouble } from "./two-device-files.ts"
import { actsOn } from "./two-device-receipt.ts"
import { devices, start, twoDeviceStep, view, type DeviceMove, type Outcome, type World } from "./two-device-step.ts"

const createTroubles: ReadonlyArray<Trouble> = [
  "name taken", "failed", "not unicode", "unclear before", "unclear after",
  "kill before", "kill after", "lost answer",
]
type Advance = ReturnType<typeof twoDeviceStep>

export const searchDevices = Effect.fnUntraced(function* (
  bounds: SearchBounds, bothHaveFile: boolean, fault?: Fault,
) {
  const advance = twoDeviceStep(fault)
  const key = worldKey()
  let frontier: ReadonlyArray<World> = [start(bothHaveFile)]
  const seen = new Set(frontier.map(key))
  const counts: Counts = {
    transitions: 0, creates: 0, replaces: 0, noWrite: 0, forks: 0,
    retryZero: 0, retryMore: 0, commitsOnB: 0, settledTaps: 0,
  }
  for (let depth = 0; depth <= bounds.depth; depth += 1) {
    const next: Array<World> = Arr.empty()
    for (const world of frontier) {
      const recovery = yield* recoverDevices(world, advance)
      counts.settledTaps += recovery.settledTaps
      if (depth < bounds.depth) yield* expand(world, bounds, advance, counts, (result) => {
        const identity = key(result)
        if (seen.has(identity)) return
        seen.add(identity)
        next.push(result)
      })
    }
    frontier = next
  }
  return { states: seen.size, ...counts }
})

interface Counts {
  transitions: number
  creates: number
  replaces: number
  noWrite: number
  forks: number
  retryZero: number
  retryMore: number
  commitsOnB: number
  settledTaps: number
}

const expand = Effect.fnUntraced(function* (
  world: World, bounds: SearchBounds, advance: Advance, counts: Counts, visit: (world: World) => void,
): Effect.fn.Return<void> {
  for (const move of moves(world, bounds)) {
    const outcome = yield* advance(world, move)
    yield* record(outcome, move, advance, counts, visit)
    const write = outcome.writes?.[0]
    if (write === undefined || world.troubles >= bounds.troubles) continue
    const troubles = write.operation === "create" ? createTroubles : writeTroubles
    for (const trouble of troubles) {
      const troubled = withTrouble(move, trouble)
      yield* record(yield* advance(world, troubled), troubled, advance, counts, visit)
    }
  }
})

const withTrouble = (move: DeviceMove, trouble: Trouble): DeviceMove => {
  if (move.kind === "receive") return { ...move, trouble }
  assert(move.kind === "commit" && trouble !== "name taken", "only a receipt or commit can publish")
  return { ...move, trouble }
}

const record = Effect.fnUntraced(function* (
  outcome: Outcome, move: DeviceMove, advance: Advance, counts: Counts, visit: (world: World) => void,
) {
  counts.transitions += 1
  if (move.kind === "commit" && move.device === "B" && outcome.writes?.length === 1) counts.commitsOnB += 1
  if (move.kind === "receive") {
    const written = outcome.writes?.[0]?.operation
    if (written === "create") counts.creates += 1
    if (written === "replace") counts.replaces += 1
    const added = additions(outcome.answer)
    if (added !== undefined && outcome.writes?.length === 0) counts.noWrite += 1
    if (failedWith(outcome.answer, "LedgersDoNotJoin")) counts.forks += 1
    if (failedWith(outcome.answer, "SaveUnclear") || Predicate.hasProperty(outcome.answer, "interrupted")) {
      const retried = yield* advance(outcome.world, { kind: "receive", device: move.device, text: move.text })
      const retryAdded = additions(retried.answer)
      if (retryAdded === 0) counts.retryZero += 1
      if (retryAdded !== undefined && retryAdded > 0) counts.retryMore += 1
    }
  }
  visit(outcome.world)
})

const additions = (answer: unknown) => {
  if (!Predicate.hasProperty(answer, "success")) return undefined
  const value = answer.success
  if (Predicate.isTagged(value, SavedKind.enums.GameReceived) &&
    Predicate.hasProperty(value, "added") && Predicate.isNumber(value.added)) return value.added
  return undefined
}

const failedWith = (answer: unknown, tag: string) =>
  Predicate.hasProperty(answer, "failure") && Predicate.isTagged(answer.failure, tag)

const moves = (world: World, bounds: SearchBounds): ReadonlyArray<DeviceMove> => {
  const possible: Array<DeviceMove> = Arr.empty()
  for (const device of devices) {
    const state = world[device]
    for (const text of world.sent.keys()) possible.push({ device, kind: "receive", text })
    if (state.copies.size === 0) continue
    possible.push({ device, kind: "send" })
    if (world.taps.length < bounds.taps) possible.push({ device, kind: "propose", tap: world.taps.length })
    for (const [tap, request] of world.taps.entries()) {
      if (request.device === device && !request.done &&
        state.issued.filter((issue) => issue.tap === tap).length < bounds.proposalsPerTap) {
        possible.push({ device, kind: "propose", tap })
      }
    }
    state.issued.forEach((_, proposal) => possible.push({ device, kind: "commit", proposal }))
    if (world.troubles >= bounds.troubles) continue
    possible.push({ device, kind: "restart" })
    if (state.file !== undefined) possible.push({ device, kind: "remove" })
    Array.from(state.copies.keys()).forEach((text, copy) => {
      if (text !== state.file) possible.push({ device, kind: "restore", copy })
    })
  }
  return possible
}

export const recoverDevices = Effect.fnUntraced(function* (world: World, advance: Advance) {
  let current = world
  let settledTaps = 0
  for (const device of devices) {
    const state = current[device]
    if (state.removed !== undefined) {
      const copy = Array.from(state.copies.keys()).indexOf(state.removed)
      const restored = yield* advance(current, { device, kind: "restore", copy })
      assert(restored.world[device].file === state.removed, "recovery must put back the removed text")
      current = restored.world
    }
  }
  for (const [tap, request] of world.taps.entries()) {
    if (request.done) continue
    const device = request.device
    for (let attempt = 0; attempt < recoveryAttempts && !current.taps[tap]?.done; attempt += 1) {
      const settled = yield* advance(current, { ...nextRequest(view(current, device), tap), device })
      current = settled.world
    }
    const state = view(current, device)
    assert(current.taps[tap]?.done, "a waiting tap did not settle")
    assert(actsOn(state, state.file).filter((act) => act.tap === tap).length === 1,
      "a waiting tap did not end in its own file exactly once")
    settledTaps += 1
  }
  return { world: current, settledTaps }
})

// The full held object is checked against its text after each call. The key
// retains that text and interns exact bytes and entries to keep it small.
const worldKey = () => {
  const texts = new Map<string, number>()
  const entries = new Map<string, number>()
  const entryReferences = new WeakMap<Issued["entry"], number>()
  const textKey = (text: string | undefined) => text === undefined ? undefined : indexFor(texts, text)
  const entryKey = (entry: Issued["entry"]) => {
    const known = entryReferences.get(entry)
    if (known !== undefined) return known
    const key = indexFor(entries, JSON.stringify(entry))
    entryReferences.set(entry, key)
    return key
  }
  const issueKey = ({ tap, entry, on }: Issued) => [tap, entryKey(entry), textKey(on)]
  const deviceKey = ({ file, removed, modelHeld, copies, issued, nextIdentifier }: World[Device]) => [
    textKey(file), textKey(removed), textKey(modelHeld),
    Array.from(copies, ([text, acts]) => [textKey(text), acts.map(issueKey)]),
    issued.map(issueKey), nextIdentifier,
  ]
  return (world: World) => JSON.stringify([
    deviceKey(world.A), deviceKey(world.B),
    world.taps.map(({ device, done, retry }) => [device, done, retry === undefined ? undefined : issueKey(retry)]),
    Array.from(world.sent, ([text, { acts }]) => [textKey(text), acts.map(issueKey)]), world.troubles,
  ])
}

const indexFor = (keys: Map<string, number>, value: string) => {
  const found = keys.get(value)
  if (found !== undefined) return found
  const index = keys.size
  keys.set(value, index)
  return index
}
