import { assert } from "@effect/vitest"
import { Array as Arr, Effect, Equal, HashMap, Option, Result } from "effect"
import { GameNotFound, SaveUnclear } from "../../src/domain/game-store-refusals.ts"
import { gameId, initialText } from "./fixtures.ts"
import { memoizedFold, memoizedProposer } from "./save-oracle.ts"
import { commitMove, proposeMove, type Issued, type Move, type State } from "./save-search.ts"
import { memoizedProgram } from "./two-device-calls.ts"
import { gameName, twoDeviceFiles, type Device, type Fault, type Trouble } from "./two-device-files.ts"
import { actsOn, checkReceipt, observeReceipt, type Sent } from "./two-device-receipt.ts"

type DeviceState = Omit<State, "taps" | "troubles"> & {
  readonly removed: string | undefined
}
type Tap = State["taps"][number] & { readonly device: Device }

export interface World {
  readonly A: DeviceState
  readonly B: DeviceState
  readonly taps: ReadonlyArray<Tap>
  readonly sent: ReadonlyMap<string, Sent>
  readonly troubles: number
}

export type DeviceMove = { readonly device: Device } & (Move |
  { readonly kind: "send" } |
  { readonly kind: "receive"; readonly text: string; readonly trouble?: Trouble })
type FileMove = Extract<DeviceMove, { readonly kind: "restart" | "remove" | "restore" }>
export const devices = ["A", "B"] as const
const isFileMove = (move: DeviceMove): move is FileMove =>
  move.kind === "restart" || move.kind === "remove" || move.kind === "restore"

export const start = (bothHaveFile: boolean): World => ({
  A: closed(initialText), B: closed(bothHaveFile ? initialText : undefined),
  taps: Arr.empty(), sent: new Map(), troubles: 0,
})

const closed = (file: string | undefined): DeviceState => ({
  file, removed: undefined, held: HashMap.empty(), modelHeld: undefined,
  copies: new Map(file === undefined ? Arr.empty() : [[file, Arr.empty<Issued>()]]),
  issued: Arr.empty(), nextIdentifier: 0,
})

export const view = (world: World, device: Device): State => ({
  ...world[device], taps: world.taps, troubles: world.troubles,
})

export const twoDeviceStep = (fault?: Fault) => {
  const propose = memoizedProposer()
  const fold = memoizedFold()
  const simulate = memoizedProgram()
  return Effect.fnUntraced(function* (world: World, move: DeviceMove) {
    const state = view(world, move.device)
    if (isFileMove(move)) {
      return { world: editFile(world, state, move) }
    }
    const trouble = "trouble" in move ? move.trouble : undefined
    const build = twoDeviceFiles(state, {
      device: move.device, receipt: move.kind === "receive", trouble, fault,
    }, propose, fold)
    const outcome = yield* call(world, state, move, simulate(state, move.device, trouble, build), fold)
    const next = outcome.world[move.device]
    assertHeld(next, fold)
    assertAcrossDevices(world, move.device, next)
    return outcome
  })
}

type Simulation = ReturnType<ReturnType<typeof memoizedProgram>>
type Fold = ReturnType<typeof memoizedFold>

export interface Outcome {
  readonly world: World
  readonly answer?: unknown
  readonly writes?: Simulation["writes"]
  readonly attempts?: Simulation["attempts"]
}

const call = Effect.fnUntraced(function* (
  world: World, state: State, move: Exclude<DeviceMove, FileMove>, simulation: Simulation, fold: Fold,
): Effect.fn.Return<Outcome> {
  switch (move.kind) {
    case "send": return yield* send(world, state, move.device, simulation)
    case "receive": return yield* receive(world, state, move, simulation, fold)
    case "propose":
    case "commit": return yield* callAct(world, state, move, simulation, fold)
  }
})

const receive = Effect.fnUntraced(function* (
  world: World, state: State, move: DeviceMove & { readonly kind: "receive" },
  simulation: Simulation, fold: Fold,
) {
  const sent = world.sent.get(move.text)
  assert(sent !== undefined, "a receipt needs a previously sent text")
  const observation = yield* observeReceipt(move.text, move.trouble, simulation)
  const result = checkReceipt(state, sent, move.trouble, observation, fold)
  return {
    answer: result.answer, writes: result.writes, attempts: result.attempts,
    world: update(world, move.device, result.state, move.trouble !== undefined),
  }
})

const callAct = Effect.fnUntraced(function* (
  world: World, state: State, move: DeviceMove & { readonly kind: "propose" | "commit" },
  simulation: Simulation, fold: Fold,
) {
  let answer: unknown
  const program: Simulation["program"] = {
    ...simulation.program,
    proposeAct: (...args) => Effect.tap(simulation.program.proposeAct(...args),
      (value) => Effect.sync(() => { answer = Result.succeed(value) })),
    commitAct: (...args) => Effect.tap(simulation.program.commitAct(...args),
      (value) => Effect.sync(() => { answer = Result.succeed(value) })),
  }
  // Create cannot be called by either act entry point. Forward the live log
  // rather than taking a snapshot before Program attempts the replacement.
  const fromProgram = {
    stateAfter: simulation.stateAfter,
    program,
    get publications() {
      return simulation.writes.map(({ before, observed, after }) => {
        assert(before !== undefined, "an act cannot create a file")
        return { before, observed, after }
      })
    },
  }
  const next = move.kind === "propose"
    ? yield* proposeMove(state, move.tap, fromProgram, {})
    : yield* commitMove(state, move, fromProgram, fold)
  return {
    world: update(world, move.device, next, next.troubles !== state.troubles),
    answer, writes: simulation.writes,
  }
})

const send = Effect.fnUntraced(function* (world: World, state: State, device: Device, simulation: Simulation) {
  const local = state.modelHeld ?? state.file
  const wanted: Result.Result<string, SaveUnclear | GameNotFound<unknown>> =
    local === undefined ? Result.fail(new GameNotFound({ files: Arr.empty() }))
    : local !== state.file ? Result.fail(new SaveUnclear()) : Result.succeed(local)
  const answer = yield* Effect.result(simulation.program.handoffFile(gameId))
  const actual = yield* simulation.stateAfter
  assert(Equal.equals(answer, wanted), "a different handoff answer from the model")
  assert(actual.file === state.file && simulation.writes.length === 0, "sending changed the file")
  const sent = new Map(world.sent)
  if (Result.isSuccess(answer)) sent.set(answer.success, { text: answer.success, acts: actsOn(state, answer.success) })
  const next = { ...state, ...actual, modelHeld: Result.getOrUndefined(wanted) }
  return { world: { ...update(world, device, next, false), sent }, answer, writes: simulation.writes }
})

const update = (
  world: World, device: Device, state: State, troubled: boolean, removed = world[device].removed,
): World => ({
  ...world, [device]: deviceState(state, removed), troubles: world.troubles + Number(troubled),
  taps: state.taps === world.taps ? world.taps
    : state.taps.map((tap, index) => ({ ...tap, device: world.taps[index]?.device ?? device })),
})

const deviceState = (
  { file, held, modelHeld, copies, issued, nextIdentifier }: State, removed: string | undefined,
): DeviceState => ({
  file, held, modelHeld, copies, issued, nextIdentifier, removed: file === undefined ? removed : undefined,
})

const editFile = (world: World, state: State, move: FileMove): World => {
  switch (move.kind) {
    case "restart":
      return update(world, move.device, { ...state, held: HashMap.empty(), modelHeld: undefined }, true)
    case "remove":
      assert(state.file !== undefined, "removal needs a file")
      return update(world, move.device, { ...state, file: undefined }, true, state.file)
    case "restore": {
      const file = Array.from(state.copies.keys())[move.copy]
      assert(file !== undefined && file !== state.file, "restoring needs a different historical text")
      return update(world, move.device, { ...state, file }, true)
    }
  }
}

const assertHeld = (state: DeviceState, fold: Fold) => {
  const expected = state.modelHeld
  const held = Option.getOrUndefined(HashMap.get(state.held, gameId))
  assert(held?.text === expected && HashMap.size(state.held) === Number(expected !== undefined),
    "Program holds a different text from the model")
  if (held !== undefined && expected !== undefined) {
    assert(held.name === gameName && Equal.equals(held.game, fold(expected)),
      "Program holds a different game from the model")
  }
}

const assertAcrossDevices = (world: World, device: Device, state: DeviceState) => {
  if (state.copies === world[device].copies) return
  const other = world[device === "A" ? "B" : "A"]
  for (const [text, written] of state.copies) {
    if (written === world[device].copies.get(text)) continue
    assert(new Set(written.map(({ tap }) => tap)).size === written.length, "a tap twice in a text")
    for (const prior of [...world[device].copies.values(), ...other.copies.values()]) {
      for (const act of written) {
        const same = prior.find(({ entry }) => Equal.equals(entry.id, act.entry.id))
        assert(same === undefined || (same.tap === act.tap && Equal.equals(same.entry, act.entry)),
          "one identifier names two acts")
      }
    }
  }
}
