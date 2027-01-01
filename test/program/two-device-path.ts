import { assert } from "@effect/vitest"
import { Array as Arr, Effect } from "effect"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { written } from "../features/propose-fixtures.ts"
import { pitch } from "../support/encoded.ts"
import type { Device, Fault, Trouble } from "./two-device-files.ts"
import { start, twoDeviceStep, type DeviceMove, type Outcome, type World } from "./two-device-step.ts"

export type PathMove = DeviceMove |
  { readonly device: Device; readonly kind: "receive sent"; readonly trouble?: Trouble }

export const propose = (device: Device, tap: number): DeviceMove => ({ device, kind: "propose", tap })
export const commit = (device: Device, proposal = 0): DeviceMove => ({ device, kind: "commit", proposal })
export const save = (device: Device, tap: number): ReadonlyArray<DeviceMove> => [propose(device, tap), commit(device)]
export const send = (device: Device): DeviceMove => ({ device, kind: "send" })
export const remove = (device: Device): DeviceMove => ({ device, kind: "remove" })
export const restoreA: DeviceMove = { device: "A", kind: "restore", copy: 0 }
export const receive = (device: Device, trouble?: Trouble): PathMove =>
  trouble === undefined ? { device, kind: "receive sent" } : { device, kind: "receive sent", trouble }

export const runPath = Effect.fnUntraced(function* (
  moves: ReadonlyArray<PathMove>, bothHaveFile?: boolean, fault?: Fault,
) {
  const advance = twoDeviceStep(fault)
  const outcomes: Array<Outcome> = Arr.empty()
  let world = start(bothHaveFile ?? true)
  for (const move of moves) {
    const outcome = yield* advance(world, resolve(world, move))
    outcomes.push(outcome)
    world = outcome.world
  }
  return { world, outcomes }
})

export const resolve = (world: World, move: PathMove): DeviceMove => {
  if (move.kind !== "receive sent") return move
  const text = Array.from(world.sent.keys()).at(-1)
  assert(text !== undefined, "the path must send a text before receiving")
  const { device, trouble } = move
  return trouble === undefined ? { device, kind: "receive", text } : { device, kind: "receive", text, trouble }
}

export const last = (outcomes: ReadonlyArray<Outcome>) => outcomes.at(-1)

export const firstPitch = (device: Device) =>
  written(`2@proposal-${device}-0`, "1@A", "1@A", pitch(PitchOutcome.enums.NoPitch))
