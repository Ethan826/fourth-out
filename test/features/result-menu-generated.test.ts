import { expect, it } from "@effect/vitest"
import { Array as Arr, Option, Predicate, Result } from "effect"
import { EntryKind, RetractionCause, type DeviceId } from "../../src/domain/ledger.ts"
import { PendingResult } from "../../src/domain/pitch.ts"
import { ResultChoice } from "../../src/domain/result-menu.ts"
import { NothingToUndo, decideRecord, decideRetract, decideUndo, type Decided } from "../../src/features/decide.ts"
import { movedBy } from "../../src/features/moved-by.ts"
import { latestResult } from "../../src/features/recorded-result.ts"
import { AtBatLeftUnfinished, replaceAtBatEnd } from "../../src/features/replace-at-bat-end.ts"
import { historyOf, raw, root } from "../support/batter-moves.ts"
import { chooser } from "../support/choices.ts"
import { sameId, modelGame, type GameModel } from "../support/decision-model.ts"
import { A, B, end, replacement, success } from "../support/decisions.ts"
import { recordEntry, retractEntry } from "../support/encoded.ts"
import { ref } from "../support/ledger.ts"
import { ball, between, comment, observed, play, strike, wildPitch } from "../support/plays.ts"
import { typed } from "../support/step.ts"
import { drawnChoice } from "./generated-menu-actions.ts"
import {
  applied, correct, expectEvents, kind, matchesLatest, proposal, record, rememberedMoves, remove,
  resultKind, type Ledger, type Trial,
} from "./generated-result-model.ts"
import { hit, inspected, intentionalBall, unknown } from "./result-menu-fixtures.ts"

const choices = ResultChoice.enums
const actions = [
  choices.MistypedLastPitch, choices.AtBatWentOn, choices.KeptAtPlate,
  choices.ChangeResult, choices.JoinOnPitch,
] as const
const menuResults = [resultKind.Strikeout, resultKind.Walk, resultKind.IntentionalWalk, resultKind.HitByPitch] as const
const pick = <A>(draw: number, choices: readonly [A, ...ReadonlyArray<A>]): A =>
  choices[draw % choices.length] ?? choices[0]
const counts = PendingResult.enums

const actToRecord = (model: GameModel, category: number, draw: number) => {
  const { batter, pending } = model.state.plateAppearance
  const result = pick(draw, menuResults)
  if (category === 0) return replacement(pick(draw, [ball, strike, unknown, hit]))
  if (category === 1) return replacement(comment(`draw ${String(draw)}`))
  if (category === 2) return replacement(between([wildPitch]))
  if (category === 3) {
    if (pending === counts.PitchHitBatter) return replacement(play(resultKind.HitByPitch, batter))
    if (pending === counts.FourthBall) return replacement(play(resultKind.Walk, batter))
    if (pending === counts.ThirdStrike) return replacement(play(resultKind.Strikeout, batter))
    if (draw % 3 === 0) return replacement(play(result, batter))
    return replacement(unknown, play(result, batter), comment("multi-event click"))
  }
  return automatic(batter, result)
}

const automatic = (batter: string, result: typeof menuResults[number]) => {
  const ending = play(result, batter)
  const note = comment("typed with its result")
  if (result === resultKind.HitByPitch) return replacement(hit, ending, note)
  if (result === resultKind.Strikeout) return replacement(observed(1, 2), strike, ending, note)
  return replacement(observed(3, 1), result === resultKind.Walk ? ball : intentionalBall, ending, note)
}

const editOlder = (model: GameModel, device: DeviceId, draw: number) => {
  const { game, played } = model
  const firstOfRecord = played.rows.filter((row) =>
    row.event.item === 0 && applied(row))
  const found = firstOfRecord[draw % firstOfRecord.length]
  if (!applied(found)) return undefined
  const due = found.before.plateAppearance.batter
  const event = draw % 3 === 0 ? between([wildPitch]) : play(pick(draw, menuResults), due)
  const content = replacement(event)
  const named = found.event.entry
  const entry = correct(model, device, found.event.version, typed(event))
  const expected = proposal(game.entries, entry)
  return {
    attempt: replaceAtBatEnd(game.entries, device, named, content.events),
    expected: Result.isSuccess(expected) && draw % 3 === 0
      ? Result.fail(new AtBatLeftUnfinished({ named })) : expected,
    covered: "older replacement",
  }
}

const removeEntry = (model: GameModel, device: DeviceId, draw: number, undo: boolean) => {
  const entries = model.game.entries
  const candidates = entries.slice(1).filter(({ id, act }) =>
    model.active(id) && (!undo ||
      !Predicate.isTagged(act, kind.Retract) || act.cause === RetractionCause.enums.Scorer))
  const target = undo ? candidates.at(-1) : candidates[draw % candidates.length]
  if (!target) return undo ? {
    attempt: decideUndo(entries, device),
    expected: Result.fail(new NothingToUndo()), covered: "undo act",
  } : undefined
  const cause = undo ? RetractionCause.enums.Undo : RetractionCause.enums.Scorer
  return {
    attempt: undo ? decideUndo(entries, device) : decideRetract(entries, device, target.id),
    expected: proposal(entries, remove(model, device, target.id, cause)),
    covered: undo ? "undo act" : "retraction",
  }
}

const command = (model: GameModel, draw: number, device: DeviceId): Trial | undefined => {
  const category = draw & 15
  const content = draw >>> 5
  if (model.state.plateAppearance.pending === counts.PitchHitBatter && category >= 8) {
    return drawRecord(model, device, actToRecord(model, 3, content))
  }
  if (category === 5) return editOlder(model, device, content)
  if (category === 6 || category === 7) return removeEntry(model, device, content, category === 7)
  if (category >= 8) {
    const effective = matchesLatest(model)
    const other = model.game.entries[content % model.game.entries.length]?.id ?? ref("90@A")
    const named = content % 4 === 0 ? other : effective?.play.ref.entry ?? other
    return drawnChoice(model, device, named, pick(content >>> 2, actions))
  }
  return drawRecord(model, device, actToRecord(model, category, content))
}

const drawRecord = (model: GameModel, device: DeviceId, planned: ReturnType<typeof replacement>): Trial => {
  const [first, ...rest] = planned.events
  return {
    attempt: decideRecord(model.game.entries, device, { ...planned, place: end }),
    expected: proposal(model.game.entries, record(model, device, first, ...rest)),
    covered: planned.events.length > 1 ? "multi-event record" : "single-event record",
  }
}

const checkLatest = (entries: Ledger, model: GameModel) => {
  const { game, played } = inspected(entries)
  const latest = matchesLatest(model)
  expect(latestResult(game, played)).toEqual(latest ? Option.some({
    record: latest.play.ref.entry, play: latest.play, before: latest.before, after: latest.after,
    prefix: latest.preceding.map((event) => {
      const row = model.played.rows.find((each) => sameId(each.event.entry, event.ref.entry) &&
        each.event.item === event.ref.item)
      if (!applied(row)) return expect.unreachable("missing applied prefix")
      return { event, before: row.before }
    }),
    comments: latest.following.map(({ event }) => event),
  }) : Option.none())
  return game
}

const drawsPerGroup = 3
const commandsPerDraw = 32
const coverageCategories = [
  "multi-event record/A", "multi-event record/B", "older or missing",
  "choice unavailable", "pitch refused", "older move/undo act",
  "older move/retraction", "older move/older replacement",
] as const

// Each tuple covers three consecutive draws, in coverageCategories order.
// Each line preserves the combined minimums from one former six-draw group.
const groupMinimums = [
  [1, 2, 34, 4, 0, 0, 0, 0], [3, 4, 29, 0, 0, 0, 0, 0],
  [3, 1, 32, 0, 0, 0, 0, 0], [5, 4, 27, 5, 1, 1, 0, 0],
  [2, 2, 32, 4, 0, 0, 0, 0], [2, 6, 29, 1, 0, 1, 0, 0],
  [4, 2, 29, 5, 0, 0, 0, 2], [4, 4, 33, 3, 0, 0, 0, 0],
  [5, 5, 26, 5, 0, 0, 0, 0], [3, 2, 31, 2, 0, 0, 0, 0],
  [2, 2, 34, 1, 0, 0, 0, 0], [6, 5, 26, 1, 0, 0, 0, 0],
  [4, 3, 31, 4, 2, 0, 1, 0], [4, 3, 25, 4, 0, 0, 0, 0],
  [2, 2, 33, 3, 0, 0, 0, 0], [4, 1, 31, 3, 0, 0, 0, 0],
  [3, 3, 20, 5, 0, 0, 0, 0], [2, 1, 37, 5, 0, 0, 0, 0],
  [3, 2, 29, 1, 0, 0, 0, 0], [6, 6, 29, 4, 0, 0, 0, 0],
  [4, 3, 25, 11, 0, 0, 0, 0], [3, 4, 34, 1, 0, 0, 1, 0],
  [2, 4, 38, 3, 0, 0, 0, 0], [2, 3, 32, 8, 0, 0, 0, 0],
  [1, 3, 38, 1, 0, 0, 0, 0], [0, 4, 45, 0, 0, 0, 0, 0],
  [3, 3, 30, 2, 0, 0, 0, 0], [3, 3, 28, 6, 1, 0, 0, 0],
  [2, 3, 32, 1, 0, 0, 0, 0], [4, 2, 36, 1, 0, 0, 0, 0],
  [4, 5, 32, 3, 0, 0, 0, 0], [4, 3, 33, 3, 0, 0, 0, 0],
] as const

// For each action, the last two columns name the groups that require one
// success on device A and device B, respectively.
const actionGroups = [
  [resultKind.Strikeout, choices.MistypedLastPitch, [6, 9], [3, 9]],
  [resultKind.Strikeout, choices.AtBatWentOn, [8, 29], [12, 17]],
  [resultKind.Strikeout, choices.ChangeResult, [9, 14], [16, 21]],
  [resultKind.Strikeout, choices.JoinOnPitch, [5, 25], [5, 19]],
  [resultKind.Walk, choices.MistypedLastPitch, [1, 21], [8, 9]],
  [resultKind.Walk, choices.AtBatWentOn, [1, 3], [1, 9]],
  [resultKind.Walk, choices.ChangeResult, [1, 3], [1, 19]],
  [resultKind.Walk, choices.JoinOnPitch, [4, 15], [2, 21]],
  [resultKind.IntentionalWalk, choices.MistypedLastPitch, [9, 22], [12, 15]],
  [resultKind.IntentionalWalk, choices.AtBatWentOn, [2, 11], [3, 19]],
  [resultKind.IntentionalWalk, choices.ChangeResult, [17, 28], [4, 15]],
  [resultKind.IntentionalWalk, choices.JoinOnPitch, [4, 9], [11, 28]],
  [resultKind.HitByPitch, choices.MistypedLastPitch, [20, 30], [1, 13]],
  [resultKind.HitByPitch, choices.KeptAtPlate, [24, 29], [9, 21]],
] as const

const menuDraws = (seed: number) => {
  const draw = chooser(seed)
  return Array.from({ length: commandsPerDraw }, () => {
    const number = draw(0xffffff)
    return { number, writer: (number & 16) === 0 ? A : B }
  })
}

// Extra histories for the groups whose own draws miss a required case. Each
// is a seed and how many of its commands to run. Two commands reach an
// intentional walk with a runner play joined on A (seed 8), or a strikeout
// whose last pitch is taken back on B (seed 409). Full histories put group 9
// over GitHub's time limit.
const supplementalDraws = new Map<number, ReadonlyArray<readonly [seed: number, commands: number]>>([
  [1, [[212, commandsPerDraw]]], [4, [[8, 2]]], [8, [[575, commandsPerDraw]]],
  [9, [[409, 2], [8, 2]]], [15, [[3, commandsPerDraw]]],
  [27, [[3, commandsPerDraw]]], [29, [[25, commandsPerDraw]]],
  [31, [[3, commandsPerDraw]]], [32, [[3, commandsPerDraw]]],
])

// Record a strikeout and a pitch, hide the pitch, then remove the strikeout
// and restore the pitch by name. Three undos hide the pitch again, restore
// the strikeout, and finally restore the pitch to its earlier batter.
const undoHiddenPitchDraw = [4, 16, 38, 6, 6, 7, 7, 7].map((number) => ({
  number, writer: (number & 16) === 0 ? A : B,
}))

const crossDeviceUndo = "undo of another device's act"
const isRetraction = Predicate.isTagged(EntryKind.enums.Retract)

const compare = (
  draws: ReadonlyArray<{ readonly number: number; readonly writer: DeviceId }>,
  count: (key: string, amount?: number) => void,
) => {
  let entries: Ledger = [root]
  let model = success(modelGame(entries))
  const remember = rememberedMoves()
  checkLatest(entries, model)
  for (const { number, writer } of draws) {
    const trial = command(model, number, writer)
    if (!trial) continue
    const { attempt, expected } = trial
    expect(attempt).toEqual(expected)
    if (Result.isFailure(expected)) {
      count(trial.covered)
      continue
    }
    const decided: Decided = success(attempt)
    const next: Ledger = [...entries, decided.entry]
    const proposed = success(modelGame(next))
    expectEvents(checkLatest(next, proposed), decided)
    const { moves, older } = remember(model, proposed)
    expect(movedBy(entries, decided)).toEqual(Result.succeed(moves))
    const { id, act } = expected.success.entry
    count(`${trial.covered}/${id.device}`)
    if (isRetraction(act) && act.cause === RetractionCause.enums.Undo &&
        act.target.device !== id.device) count(crossDeviceUndo)
    if (older > 0) count(`older move/${trial.covered}`, older)
    entries = next
    model = proposed
  }
}

const checkActionCoverage = (group: number, counted: ReadonlyMap<string, number>) => {
  for (const [result, choice, groupsOnA, groupsOnB] of actionGroups) {
    const groupsByDevice: ReadonlyArray<readonly [DeviceId, ReadonlyArray<number>]> =
      [[A, groupsOnA], [B, groupsOnB]]
    for (const [device, groups] of groupsByDevice) {
      if (!groups.includes(group)) continue
      const key = `${result}/${choice}/${device}`
      expect(counted.get(key) ?? 0, key).toBeGreaterThanOrEqual(1)
    }
  }
}

it.each(groupMinimums.map((minimums, index) => ({ minimums, group: index + 1 })))(
  "models generated menu group $group", ({ group, minimums }) => {
    const counted = new Map<string, number>()
    const count = (key: string, amount = 1) => counted.set(key, (counted.get(key) ?? 0) + amount)
    for (let draw = 0; draw < drawsPerGroup; draw += 1) {
      compare(menuDraws(3 + ((group - 1) * drawsPerGroup + draw) * 11), count)
    }
    for (const [seed, commands] of supplementalDraws.get(group) ?? Arr.empty()) {
      compare(menuDraws(seed).slice(0, commands), count)
    }
    if (group === 4 || group === 6) compare(undoHiddenPitchDraw, count)
    checkActionCoverage(group, counted)
    coverageCategories.forEach((key, index) => {
      const minimum = minimums[index] ?? expect.unreachable(`Missing minimum for ${key}`)
      expect(counted.get(key) ?? 0, key).toBeGreaterThanOrEqual(minimum)
    })
  },
)

it("models a fixed menu group with undo across devices", () => {
  const first = ref("1@mac/1").device
  const second = ref("1@mac/2").device
  const phone = ref("1@phone/1").device
  const counted = new Map<string, number>()
  compare([
    { number: 4, writer: first },
    { number: 1, writer: phone },
    { number: 7, writer: second },
    { number: 36, writer: second },
    { number: 7, writer: first },
    { number: 68, writer: first },
    { number: 40, writer: first },
    { number: 7, writer: second },
  ], (key, amount = 1) => counted.set(key, (counted.get(key) ?? 0) + amount))
  expect(counted.get(crossDeviceUndo)).toBeGreaterThanOrEqual(3)
})

it("the menu model picks another device's newer act over its writer's own", () => {
  const entries: Ledger = [...historyOf(ball),
    raw(recordEntry("3@B", "2@A", "2@A", strike))]
  const trial = removeEntry(success(modelGame(entries)), A, 0, true)
  const planned = proposal(entries, raw(retractEntry("4@A", "3@B", "3@B", true)))
  expect(trial?.expected).toEqual(planned)
  expect(trial?.attempt).toEqual(planned)
})
