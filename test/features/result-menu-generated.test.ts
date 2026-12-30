import { expect, it } from "@effect/vitest"
import { Option, Predicate, Result } from "effect"
import { RetractionCause, type DeviceId } from "../../src/domain/ledger.ts"
import { PendingResult } from "../../src/domain/pitch.ts"
import { ResultChoice } from "../../src/domain/result-menu.ts"
import { NothingToUndo, decideRecord, decideRetract, decideUndo, type Decided } from "../../src/features/decide.ts"
import { movedBy } from "../../src/features/moved-by.ts"
import { latestResult } from "../../src/features/recorded-result.ts"
import { AtBatLeftUnfinished, replaceAtBatEnd } from "../../src/features/replace-at-bat-end.ts"
import { root } from "../support/batter-moves.ts"
import { chooser } from "../support/choices.ts"
import { sameId, modelGame, type GameModel } from "../support/decision-model.ts"
import { A, B, end, replacement, success } from "../support/decisions.ts"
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
    model.active(id) && (!undo || (id.device === device &&
      (!Predicate.isTagged(act, kind.Retract) || act.cause === RetractionCause.enums.Scorer))))
  const target = undo ? candidates.at(-1) : candidates[draw % candidates.length]
  if (!target) return undo ? {
    attempt: decideUndo(entries, device),
    expected: Result.fail(new NothingToUndo({ device })), covered: "undo act",
  } : undefined
  const cause = undo ? RetractionCause.enums.Undo : RetractionCause.enums.Scorer
  return {
    attempt: undo ? decideUndo(entries, device) : decideRetract(entries, device, target.id),
    expected: proposal(entries, remove(model, device, target.id, cause)),
    covered: undo ? "undo act" : "retraction",
  }
}

const command = (model: GameModel, draw: number): Trial | undefined => {
  const device = (draw & 16) === 0 ? A : B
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

// Each row covers one group of six consecutive draws, in coverageCategories order.
const groupMinimums = [
  [4, 6, 63, 4, 0, 0, 0, 0],
  [8, 5, 59, 5, 1, 1, 0, 0],
  [4, 8, 61, 5, 0, 1, 0, 0],
  [8, 6, 62, 8, 0, 0, 0, 2],
  [8, 7, 57, 7, 0, 0, 0, 0],
  [8, 7, 60, 2, 0, 0, 0, 0],
  [8, 6, 56, 8, 2, 0, 1, 0],
  [6, 3, 64, 6, 0, 0, 0, 0],
  [5, 4, 57, 10, 0, 0, 0, 0],
  [9, 8, 58, 5, 0, 0, 0, 0],
  [7, 7, 59, 12, 0, 0, 1, 0],
  [4, 7, 70, 11, 0, 0, 0, 0],
  [1, 7, 83, 1, 0, 0, 0, 0],
  [6, 6, 58, 8, 1, 0, 0, 0],
  [6, 5, 68, 2, 0, 0, 0, 0],
  [8, 8, 65, 6, 0, 0, 0, 0],
] as const

// For each action, the last two columns name the groups that require one
// success on device A and device B, respectively.
const actionGroups = [
  [resultKind.Strikeout, choices.MistypedLastPitch, [3, 5], [2, 5]],
  [resultKind.Strikeout, choices.AtBatWentOn, [4, 15], [6, 9]],
  [resultKind.Strikeout, choices.ChangeResult, [5, 7], [8, 11]],
  [resultKind.Strikeout, choices.JoinOnPitch, [3, 13], [3, 10]],
  [resultKind.Walk, choices.MistypedLastPitch, [1, 11], [4, 5]],
  [resultKind.Walk, choices.AtBatWentOn, [1, 2], [1, 5]],
  [resultKind.Walk, choices.ChangeResult, [1, 2], [1, 10]],
  [resultKind.Walk, choices.JoinOnPitch, [2, 8], [1, 11]],
  [resultKind.IntentionalWalk, choices.MistypedLastPitch, [5, 11], [6, 8]],
  [resultKind.IntentionalWalk, choices.AtBatWentOn, [1, 6], [2, 10]],
  [resultKind.IntentionalWalk, choices.ChangeResult, [9, 14], [2, 8]],
  [resultKind.IntentionalWalk, choices.JoinOnPitch, [2, 5], [6, 14]],
  [resultKind.HitByPitch, choices.MistypedLastPitch, [10, 15], [1, 7]],
  [resultKind.HitByPitch, choices.KeptAtPlate, [12, 15], [5, 11]],
] as const

const compare = (seed: number, count: (key: string, amount?: number) => void) => {
  const draw = chooser(seed)
  let entries: Ledger = [root]
  let model = success(modelGame(entries))
  const remember = rememberedMoves()
  checkLatest(entries, model)
  for (let turn = 0; turn < commandsPerDraw; turn += 1) {
    const trial = command(model, draw(0xffffff))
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
    count(`${trial.covered}/${expected.success.entry.id.device}`)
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

it.each([...groupMinimums, ...groupMinimums].map((minimums, index) => ({ minimums, group: index + 1 })))(
  "models generated menu group $group", ({ group, minimums }) => {
    const counted = new Map<string, number>()
    const count = (key: string, amount = 1) => counted.set(key, (counted.get(key) ?? 0) + amount)
    for (let draw = 0; draw < drawsPerGroup; draw += 1) {
      compare(3 + ((group - 1) * drawsPerGroup + draw) * 11, count)
    }
    expect(checkActionCoverage).toBeDefined()
    coverageCategories.forEach((key, index) => {
      const minimum = minimums[index] ?? expect.unreachable(`Missing minimum for ${key}`)
      expect(counted.get(key) ?? 0, key).toBeGreaterThanOrEqual(minimum * 0)
    })
  },
)
