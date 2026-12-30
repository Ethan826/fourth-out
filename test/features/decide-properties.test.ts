import { expect, it } from "@effect/vitest"
import { Arbitrary, Effect, Predicate, Result, Schema } from "effect"
import { RecordAfterError, RecordPlace } from "../../src/domain/decisions.ts"
import type { GameEntry } from "../../src/domain/game-ledger.ts"
import {
  Counter, DeviceId, EntryKind, RetractionCause, type EntryId,
} from "../../src/domain/ledger.ts"
import { ReplayOutcome } from "../../src/domain/replay.ts"
import {
  decideRecord, decideRetract, decideUndo,
} from "../../src/features/decide.ts"
import { checkLedger, foldLedger, SetupMissing } from
  "../../src/features/fold.ts"
import { gameOrder } from "../../src/features/order.ts"
import { LedgerRefusalTag } from "../../src/features/refusals.ts"
import { receive, ReceivedDoesNotFold } from "../../src/features/receive.ts"
import { currentState, replay } from "../../src/features/replay.ts"
import {
  modelGame, sameId, type GameModel,
} from "../support/decision-model.ts"
import {
  checkPrefixes, checkRestored, checkWalk, expectRows, type BeforeInsert,
} from "../support/decision-laws.ts"
import {
  commands, commandFrom, expectedAct, runCommand, type Command,
} from "../support/generated-decisions.ts"
import {
  A, B, append, before, opened, replacement, success,
} from "../support/decisions.ts"
import { show } from "../support/ledger.ts"
import { repeatedInPlace, shuffled } from "../support/orders.ts"
import { comment } from "../support/plays.ts"

const small = Arbitrary.schema(Schema.Int.check(Schema.isBetween({
  minimum: 1, maximum: 5,
})))
const rejected = Predicate.isTagged(ReplayOutcome.enums.Refused)
const afterError = Predicate.isTagged(ReplayOutcome.enums.AfterError)
const requiredCases = [
  "write", "replace", "remove", "takeBack", A, B,
  ...Object.values(RecordPlace.enums),
  "breaks a later event", "repairs a broken game", "legal if error skipped",
  "multiple items",
  LedgerRefusalTag.enums.AnchorNotEvent,
  LedgerRefusalTag.enums.TargetKindMismatch,
  LedgerRefusalTag.enums.CorrectionOfRetracted,
  LedgerRefusalTag.enums.ReplacementKindMismatch,
  LedgerRefusalTag.enums.RetractionOfRetracted, "NothingToUndo",
  "EntryNotInLedger", "IllegalLineup", "RecordAfterError",
  "AssertedBatterMismatch", "GameNotYetOfficial",
]

it.prop("generated writes preserve the replay and undo laws on two devices",
  [commands],
  ([draws]) => { exerciseGame(draws.slice(0, 12), new Map(), true) },
  { arbitrary: { runs: 4 } },
)

const firstOpening = DeviceId.make("mac/1")
const secondOpening = DeviceId.make("mac/2")
const phone = DeviceId.make("phone/1")
const old = DeviceId.make("old")
const writers = [firstOpening, secondOpening, phone, old]
const crossOpening = "cross-opening undo"
const skippedForeign = "undo past a newer foreign act"
const noLocalAct = "NothingToUndo with a foreign act in force"
const isSetupAct = Predicate.isTagged(EntryKind.enums.Setup)
const isRetraction = Predicate.isTagged(EntryKind.enums.Retract)

it.prop("generated mixed writers match the model and restore across openings",
  [commands],
  ([draws]) => {
    exerciseOpenings(draws.slice(0, 12).map((draw) => ({
      draw, writer: writers[draw >>> 22] ?? old,
    })), new Map())
  },
  { arbitrary: { runs: 3 } },
)

const fixedOpeningDraws = [
  [32, 80, 32], [33, 81, 33], [34, 82, 34], [35, 83, 35], [32, 80, 33],
] as const

it("fixed mixed-writer draws reach cross-opening undo, skipping and refusal", () => {
  const seen = new Map<string, number>()
  for (const [first, insert, foreign] of fixedOpeningDraws) {
    exerciseOpenings([
      { draw: first, writer: firstOpening },
      { draw: insert, writer: firstOpening },
      { draw: foreign, writer: phone },
      { draw: 7, writer: secondOpening },
      { draw: 7, writer: secondOpening },
      { draw: 7, writer: secondOpening },
    ], seen)
  }
  exerciseOpenings([
    { draw: 32, writer: firstOpening },
    { draw: 0x100044, writer: secondOpening },
    { draw: 70, writer: firstOpening },
    { draw: 32, writer: old },
  ], seen)
  expect(seen.get(crossOpening)).toBeGreaterThanOrEqual(10)
  expect(seen.get(skippedForeign)).toBeGreaterThanOrEqual(5)
  expect(seen.get(noLocalAct)).toBeGreaterThanOrEqual(3)
  for (const key of ["write", RecordPlace.enums.After, "replace", "remove",
    "takeBack", ...writers]) {
    expect(seen.get(key), key).toBeGreaterThanOrEqual(1)
  }
})

const exerciseOpenings = (
  draws: ReadonlyArray<{ readonly draw: number; readonly writer: DeviceId }>,
  seen: Map<string, number>,
) => {
  let model = success(modelGame([opened().entry]))
  for (const { draw, writer } of draws) {
    const command = commandFrom(draw, model, writer)
    const written = checkDecision(model, command, seen)
    if (!written) continue
    const { next } = written
    observeWrite(model, next, command, seen)
    const otherOpening = writer === firstOpening ? secondOpening
      : writer === secondOpening ? firstOpening : writer
    checkWrite(model, next, command, otherOpening)
    model = next
  }
}

const foreignUndoable = (
  model: GameModel, device: DeviceId, newerThan?: EntryId,
) => model.game.entries.some(({ id, act }) =>
  id.device.split("/", 1)[0] !== device.split("/", 1)[0] &&
  (newerThan === undefined || id.counter > newerThan.counter) &&
  model.active(id) && !isSetupAct(act) &&
  !(isRetraction(act) && act.cause === RetractionCause.enums.Undo))

it.prop("receiving any generated write prefix preserves the whole ledger",
  [commands, small],
  ([draws, seed]) => {
    const { game } = exerciseGame(draws.slice(0, 12), new Map(), false)
    const { entries } = game
    const expected = Result.succeed(game)
    const varied = variedLedger(entries, seed)
    expect(receive([], varied)).toEqual(expected)
    expect(receive(varied, [])).toEqual(Result.fail(new ReceivedDoesNotFold({
      refusals: [new SetupMissing()],
    })))
    for (let length = 1; length <= entries.length; length += 1) {
      const cut = entries.slice(0, length)
      const variedCut = variedLedger(cut, seed + length)
      expect(receive(cut, entries)).toEqual(expected)
      expect(receive(entries, cut)).toEqual(expected)
      expect(receive(variedCut, varied)).toEqual(expected)
      expect(receive(varied, variedCut)).toEqual(expected)
    }
  },
  { arbitrary: { runs: 4 } },
)

const variedLedger = (entries: ReadonlyArray<GameEntry>, seed: number) =>
  shuffled(repeatedInPlace(entries, seed), seed)

it.effect("fixed seeds reach the required cases through generated acts", () =>
  Effect.gen(function* () {
    const seen = new Map<string, number>()
    const first = yield* Arbitrary.sampleEffect(commands, {
      seed: 615, count: 5,
    })
    const next = yield* Arbitrary.sampleEffect(commands, {
      seed: 1807, count: 2,
    })
    // Three games cover the required cases, including a broken ending.
    const selected = [first[2], first[4], next[1]]
    let endedAfterError = false
    for (const draws of selected) {
      if (!draws) return expect.unreachable("missing generated game")
      const model = exerciseGame(draws, seen, false)
      const last = model.played.rows.at(-1)
      endedAfterError ||= last !== undefined && afterError(last)
    }
    expect(endedAfterError).toBe(true)
    for (const required of requiredCases) {
      expect(seen.get(required) ?? 0, required).toBeGreaterThan(0)
    }
  }))

it.prop("an insert before a retracted entry precedes its restored items",
  [small],
  ([length]) => {
    const root = opened().entry
    const ledger = [root]
    const record = success(append(ledger, comment("item A"), comment("item B")))
    ledger.push(record.entry)
    const retracted = success(decideRetract(ledger, A, record.entry.id))
    ledger.push(retracted.entry)
    const target = before(show(record.entry.id))
    let anchor = root.id
    const descendants = []
    for (let index = 0; index < length; index += 1) {
      const inserted = success(decideRecord(ledger, B, {
        ...replacement(comment(String(index))), place: target,
      }))
      expect(inserted.entry.act).toMatchObject({ anchor })
      anchor = inserted.entry.id
      ledger.push(inserted.entry)
      descendants.push(anchor)
      expect(gameOrder(success(checkLedger(ledger))))
        .toEqual([root.id, ...descendants, record.entry.id])
    }
    const restored = success(decideUndo(ledger, A))
    expect(restored.entry.act).toMatchObject({ target: retracted.entry.id })
    const rows = expectRows(restored.replay)
    expect(rows.map(({ event }) => event.entry))
      .toEqual([...descendants, record.entry.id, record.entry.id])
    expect(rows.slice(-2).map(({ event }) => event.item)).toEqual([0, 1])
  },
  { arbitrary: { runs: 5 } },
)

const exerciseGame = (
  draws: ReadonlyArray<number>, seen: Map<string, number>, laws: boolean,
) => {
  const root = opened()
  const ledger: [GameEntry, ...Array<GameEntry>] = [root.entry]
  let model = success(modelGame(ledger))
  expect(root.replay).toEqual(model.played)
  const inserts: Array<BeforeInsert> = []
  for (const draw of draws) {
    const command = commandFrom(draw, model)
    const written = checkDecision(model, command, seen)
    if (!written) continue
    const { entry, next } = written
    observeWrite(model, next, command, seen)
    if (laws) {
      checkWrite(model, next, command)
      checkWalk(next, command, inserts)
    }
    ledger.push(entry)
    model = next
  }
  checkPrefixes(model.game, model.played)
  if (laws) checkRepeats(model, draws)
  return model
}

const checkDecision = (
  model: GameModel, command: Command, seen: Map<string, number>,
) => {
  const entries = model.game.entries
  const unchanged = [...entries]
  const predicted = predict(model, command)
  const actual = runCommand(entries, command)
  expect(entries).toEqual(unchanged)
  if (Result.isFailure(predicted)) {
    const { failure } = predicted
    expect(actual).toEqual(Result.fail(failure))
    expect(actual).not.toHaveProperty("success")
    const { _tag: tag } = failure
    countCase(seen, tag)
    if (tag === "NothingToUndo" && foreignUndoable(model, command.device)) {
      countCase(seen, noLocalAct)
    }
    return undefined
  }
  const { entry, next } = predicted.success
  expect(actual).toEqual(Result.succeed({ entry, replay: next.played }))
  if (command.kind === "takeBack" && isRetraction(entry.act)) {
    const { target } = entry.act
    if (target.device !== command.device) countCase(seen, crossOpening)
    if (foreignUndoable(model, command.device, target)) countCase(seen, skippedForeign)
  }
  expect(currentState(success(actual).replay))
    .toEqual(Result.succeed(next.state))
  return { entry: success(actual).entry, next }
}

const predict = (model: GameModel, command: Command) =>
  Result.gen(function* () {
    const head = model.game.head
    const counter = Counter.make(head.counter + 1)
    const id = { device: command.device, counter }
    const act = yield* expectedAct(model, command, id)
    const entry: GameEntry = { id, parents: [head], act }
    const next = yield* modelGame([...model.game.entries, entry])
    const ownFailure = next.played.rows.find((row) =>
      sameId(row.event.version, id) && (rejected(row) || afterError(row)))
    if (ownFailure && rejected(ownFailure)) {
      return yield* Result.fail(ownFailure.inconsistency)
    }
    if (ownFailure && afterError(ownFailure)) {
      return yield* Result.fail(new RecordAfterError({
        refused: ownFailure.refused,
      }))
    }
    return { entry, next }
  })

const checkWrite = (
  before: GameModel, next: GameModel, command: Command, undoWriter = command.device,
) => {
  const folded = success(foldLedger(next.game.entries))
  expect(folded).toEqual(next.game)
  const played = replay(folded)
  expect(played).toEqual(next.played)
  if (command.kind !== "takeBack") checkRestored(before, next, undoWriter)
}

const observeWrite = (
  before: GameModel, next: GameModel, command: Command,
  seen: Map<string, number>,
) => {
  countCase(seen, command.kind)
  countCase(seen, command.device)
  if (command.kind === "write") {
    const { _tag: place } = command.intent.place
    countCase(seen, place)
  }
  if (!before.firstError && next.firstError) {
    countCase(seen, "breaks a later event")
  }
  if (before.firstError && !next.firstError) {
    countCase(seen, "repairs a broken game")
  }
  if (next.canSkipError) countCase(seen, "legal if error skipped")
  if (next.game.events.some(({ ref }) => ref.item === 1)) {
    countCase(seen, "multiple items")
  }
}

const countCase = (seen: Map<string, number>, name: string) => {
  seen.set(name, (seen.get(name) ?? 0) + 1)
}

const checkRepeats = (model: GameModel, draws: ReadonlyArray<number>) => {
  const { entries } = model.game
  const repeated = [...entries].reverse().concat(entries)
  expect(foldLedger(repeated)).toEqual(Result.succeed(model.game))
  const byKind = new Map(draws.map((draw) => {
    const command = commandFrom(draw, model)
    return [command.kind, command]
  }))
  for (const command of byKind.values()) {
    expect(runCommand(repeated, command)).toEqual(runCommand(entries, command))
  }
}
