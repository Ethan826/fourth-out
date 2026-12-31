import { expect, it } from "@effect/vitest"
import { Arbitrary, Effect, Predicate, Result } from "effect"
import type { BatterMove } from "../../src/domain/batter-move.ts"
import { RecordPlace } from "../../src/domain/decisions.ts"
import type { EventRef } from "../../src/domain/effective.ts"
import type { Game } from "../../src/domain/game-ledger.ts"
import { EntryKind } from "../../src/domain/ledger.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { ReplayOutcome } from "../../src/domain/replay.ts"
import { movedBy } from "../../src/features/moved-by.ts"
import { kinds, root } from "../support/batter-moves.ts"
import { modelGame } from "../support/decision-model.ts"
import { A, B } from "../support/decisions.ts"
import {
  drawnMoveCommand, moveDraws, moveScripts, officialMoveStart, type MoveCommand,
} from "../support/generated-batter-moves.ts"

const tracked = [kinds.Pitch, kinds.PickoffThrow, kinds.RunnerPlay, kinds.ObservedCount] as const

const key = ({ entry, version, item }: EventRef) =>
  JSON.stringify([entry.counter, entry.device, version.counter, version.device, item])

const assignments = (entries: Game["entries"]) => {
  const model = modelGame(entries)
  if (Result.isFailure(model)) return []
  const { game, played } = model.success
  return game.events.flatMap(({ event, ref }, index) => {
    const row = played.rows[index]
    const kind = tracked.find((tag) => Predicate.isTagged(event, tag))
    return Predicate.isTagged(row, ReplayOutcome.enums.Applied) && kind !== undefined
      ? [{ event: ref, kind, to: row.before.plateAppearance.batter }] : []
  })
}

const compare = <Command>(
  initial: Game["entries"], commands: ReadonlyArray<Command>, seen: Set<string>,
  resolve: (command: Command, current: Game["entries"]) => MoveCommand,
) => {
  let current = initial
  let accepted = 0
  const last = new Map(assignments([initial[0]]).map((row) => [key(row.event), row.to]))
  for (let length = 2; length <= initial.length; length += 1) {
    for (const row of assignments([initial[0], ...initial.slice(1, length)])) last.set(key(row.event), row.to)
  }
  for (const input of commands) {
    const command = resolve(input, current)
    const decision = command.run(current)
    if (Result.isFailure(decision)) continue
    const { entry } = decision.success
    const next: Game["entries"] = [...current, entry]
    const immediate = new Set(assignments(current).map(({ event }) => key(event)))
    const after = assignments(next)
    const expected: Array<BatterMove> = []
    for (const row of after) {
      const id = key(row.event)
      const from = last.get(id)
      if (from !== undefined && from !== row.to) {
        expected.push({ ...row, from })
        seen.add(`moves by ${command.label}`)
        if (!immediate.has(id)) {
          seen.add("older prefix")
          seen.add(`older prefix by ${command.label}`)
        }
        if (row.event.version.device !== entry.id.device) seen.add("other device")
      }
      last.set(id, row.to)
    }
    expect(movedBy(current, decision.success)).toEqual(Result.succeed(expected))
    accepted += 1
    if (expected.length === 0) seen.add("no moves")
    seen.add(entry.id.device)
    seen.add(command.label)
    observeEvents(entry.act, seen)
    current = next
  }
  return accepted
}

const observeEvents = (act: Game["entries"][number]["act"], seen: Set<string>) => {
  const content = Predicate.isTagged(act, EntryKind.enums.Correct) ? act.replacement : act
  if (!Predicate.isTagged(content, EntryKind.enums.Record)) return
  for (const event of content.events) {
    for (const tag of [...tracked, kinds.GameCalled]) {
      if (Predicate.isTagged(event, tag)) seen.add(tag)
    }
    if (Predicate.isTagged(event, kinds.BatterPlay)) seen.add(event.result)
  }
}

const places = RecordPlace.enums
const required = [
  ...tracked, places.End, places.Before, places.After, "correction", "retraction", "undo act",
  `moves by ${places.Before}`, "moves by correction", "moves by retraction", "moves by undo act",
  "older prefix", "other device", "no moves", A, B,
]

it.each([false, true])("generated scripts cover accepted moves with swapped devices %s", (swap) => {
  const seen = new Set<string>()
  for (const { initial, commands } of moveScripts(swap)) compare(initial, commands, seen, (command) => command)
  expect([...seen]).toEqual(expect.arrayContaining([
    ...required, "older prefix by undo act", ...Object.values(BatterResult.enums), kinds.GameCalled,
  ]))
})

it.prop("mixed generated acts agree with the forward model", [moveDraws], ([sample]) => {
  compare([root], sample, new Set(), drawnMoveCommand)
}, { arbitrary: { runs: 4 } })

const coverageDraws = [0, 1, 2, 4, 5, 6, 7, 11, 14, 18]

it.effect("fixed draws exercise accepted mixed acts and historical moves", () =>
  Effect.gen(function* () {
    const samples = yield* Arbitrary.sampleEffect(moveDraws, { seed: 615, count: 19 })
    const seen = new Set<string>()
    let accepted = 0
    let attempted = 0
    for (const index of coverageDraws) {
      const sample = samples[index]
      if (!sample) return expect.unreachable("missing generated history")
      accepted += compare([root], sample, seen, drawnMoveCommand)
      attempted += sample.length
    }
    expect(accepted).toBeGreaterThan(attempted / 2)
    for (const name of [...required, `moves by ${places.After}`, ...Object.values(BatterResult.enums)]) {
      expect(seen.has(name), name).toBe(true)
    }
  }))

it.effect("fixed late-game draws exercise an accepted official call", () =>
  Effect.gen(function* () {
    const samples = yield* Arbitrary.sampleEffect(moveDraws, { seed: 615, count: 18 })
    const sample = samples[17]
    if (!sample) return expect.unreachable("missing generated late game")
    const seen = new Set<string>()
    compare(officialMoveStart, sample, seen, drawnMoveCommand)
    expect(seen.has(kinds.GameCalled)).toBe(true)
  }))
