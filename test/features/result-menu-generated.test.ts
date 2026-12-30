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
const walkOrStrikeoutActions = [
  choices.MistypedLastPitch, choices.AtBatWentOn, choices.ChangeResult, choices.JoinOnPitch,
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

const counted = new Map<string, number>()
const count = (key: string, amount = 1) => counted.set(key, (counted.get(key) ?? 0) + amount)
const drawCount = 96
const commandsPerDraw = 32

const compare = (seed: number) => {
  const draw = chooser(seed)
  let entries: Ledger = [root]
  const remember = rememberedMoves()
  for (let turn = 0; turn < commandsPerDraw; turn += 1) {
    const model = success(modelGame(entries))
    checkLatest(entries, model)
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
  }
}

it.each(Array.from({ length: drawCount }, (_, index) => 3 + index * 11))(
  "models decisions, states, and historical batter moves on fixed random draw %i", (seed) => {
    compare(seed)
  },
)

it("reaches every eligible menu action on each device and covers refusals and older moves", () => {
  const choiceMinimum = 2
  for (const result of menuResults) {
    const offered = result === resultKind.HitByPitch
      ? [choices.MistypedLastPitch, choices.KeptAtPlate] : walkOrStrikeoutActions
    for (const choice of offered) {
      for (const device of [A, B]) {
        const key = `${result}/${choice}/${device}`
        expect(counted.get(key) ?? 0, key).toBeGreaterThanOrEqual(choiceMinimum)
      }
    }
  }
  const minimums = {
    "multi-event record/A": 100,
    "multi-event record/B": 100,
    "older or missing": 1000,
    "choice unavailable": 100,
    "pitch refused": 4,
    "older move/undo act": 2,
    "older move/retraction": 2,
    "older move/older replacement": 2,
  }
  for (const [key, minimum] of Object.entries(minimums)) {
    expect(counted.get(key) ?? 0, key).toBeGreaterThanOrEqual(minimum)
  }
})
