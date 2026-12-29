import { expect, it } from "@effect/vitest"
import { Arbitrary, Predicate, Result, Schema } from "effect"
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
import { drawnMoveCommands, moveScripts, type MoveCommand } from "../support/generated-batter-moves.ts"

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

const compare = (initial: Game["entries"], commands: ReadonlyArray<MoveCommand>, seen: Set<string>) => {
  let current = initial
  const last = new Map(assignments([initial[0]]).map((row) => [key(row.event), row.to]))
  for (let length = 2; length <= initial.length; length += 1) {
    for (const row of assignments([initial[0], ...initial.slice(1, length)])) last.set(key(row.event), row.to)
  }
  for (const command of commands) {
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
        if (!immediate.has(id)) seen.add("older prefix")
        if (row.event.version.device !== entry.id.device) seen.add("other device")
      }
      last.set(id, row.to)
    }
    expect(movedBy(current, decision.success)).toEqual(Result.succeed(expected))
    if (expected.length === 0) seen.add("no moves")
    seen.add(command.label)
    if (Predicate.isTagged(entry.act, EntryKind.enums.Record)) {
      for (const event of entry.act.events) {
        for (const tag of [...tracked, kinds.GameCalled]) {
          if (Predicate.isTagged(event, tag)) seen.add(tag)
        }
        if (Predicate.isTagged(event, kinds.BatterPlay)) seen.add(event.result)
      }
    }
    current = next
  }
}

it.each([false, true])("generated scripts cover accepted moves with swapped devices %s", (swap) => {
  const seen = new Set<string>()
  for (const { initial, commands } of moveScripts(swap)) compare(initial, commands, seen)
  const places = RecordPlace.enums
  expect([...seen]).toEqual(expect.arrayContaining([
    ...tracked, ...Object.values(BatterResult.enums), kinds.GameCalled,
    places.End, places.Before, places.After, "correction", "retraction", "undo act",
    `moves by ${places.Before}`, "moves by correction", "moves by retraction", "moves by undo act",
    "older prefix", "other device", "no moves",
  ]))
})

const draws = Arbitrary.array(Arbitrary.schema(Schema.Int.check(Schema.isBetween({
  minimum: 0, maximum: 99,
}))), { minLength: 12, maxLength: 12 })

it.prop("generated two-device suffixes agree with the forward model", [draws], ([sample]) => {
  compare([root], drawnMoveCommands(sample), new Set())
}, { arbitrary: { runs: 4 } })
