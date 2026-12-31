import { expect, it } from "@effect/vitest"
import { Arbitrary, Effect, Option, Predicate, Result, Schema } from "effect"
import { GameEventKind } from "../../src/domain/events.ts"
import type { Game } from "../../src/domain/game-ledger.ts"
import { ReplayOutcome } from "../../src/domain/replay.ts"
import type { ScorerIntent } from "../../src/domain/scorer-intent.ts"
import { proposeAct } from "../../src/features/propose-act.ts"
import { historyOf, root } from "../support/batter-moves.ts"
import { modelGame, sameId } from "../support/decision-model.ts"
import { B, replayOf, success } from "../support/decisions.ts"
import { drawnMoveCommand } from "../support/generated-batter-moves.ts"
import {
  commandFrom, type Command, type CommandModel,
} from "../support/generated-decisions.ts"
import { comment, strike, strikeout } from "../support/plays.ts"
import { p } from "./click-act-fixtures.ts"
import { Second, batting, buttons, safe } from "./click-fixtures.ts"
import {
  answers, clicked, intents, singleClick, thrown,
} from "./propose-fixtures.ts"

const draw = Schema.Int.check(Schema.isBetween({
  minimum: 0, maximum: 0xffffff,
}))
const cases = Arbitrary.schema(Schema.Tuple([draw, draw, draw, draw]))
const sampleSize = 48
const seed = 615
const histories = { pending: 0, broken: 1, variety: 8 }
const directIntents = { pitch: 0, click: 1, variety: 4, commandBits: 2 }

const hasPitch = Predicate.isTagged(GameEventKind.enums.Pitch)
const isApplied = Predicate.isTagged(ReplayOutcome.enums.Applied)
const isProposal = Predicate.isTagged(answers.Proposal)
const isQuestion = Predicate.isTagged(answers.Question)
const isRefusal = Predicate.isTagged(answers.Refusal)
const doubleClick = clicked(buttons.Double, batting(safe(Second)))

const applyDraw = (entries: Game["entries"], draw: number): Game["entries"] =>
  Result.match(drawnMoveCommand(draw, entries).run(entries), {
    onSuccess: ({ entry }) => [...entries, entry],
    onFailure: () => entries,
  })

const historyFrom = (scenario: number, first: number, second: number) => {
  const note = comment(String(first))
  switch (scenario % histories.variety) {
    case histories.pending: return historyOf(note, strike, strike, strike)
    case histories.broken: return historyOf(note, strikeout("d9"))
    default: return [first, second].reduce<Game["entries"]>(applyDraw, [root])
  }
}

const scorerIntent = (command: Command): ScorerIntent => {
  switch (command.kind) {
    case "write": return { _tag: intents.Record, record: command.intent }
    case "replace": return {
      _tag: intents.Correct, named: command.named, replacement: command.content,
    }
    case "remove": return { _tag: intents.Retract, named: command.named }
    case "takeBack": return { _tag: intents.Undo }
  }
}

const intentFrom = (draw: number, model: CommandModel): ScorerIntent => {
  const choice = draw >>> directIntents.commandBits
  switch (draw % directIntents.variety) {
    case directIntents.pitch: return thrown(choice % 2 === 0
      ? p.Ball : p.CalledStrike)
    case directIntents.click:
      return choice % 2 === 0 ? singleClick : doubleClick
    default: return scorerIntent(commandFrom(choice, model, B))
  }
}

const tryCase = ([scenario, first, second, intentDraw]:
  readonly [number, number, number, number]) => {
  const entries = historyFrom(scenario, first, second)
  const model = success(modelGame(entries))
  const intent = intentFrom(intentDraw, model)
  const answer = proposeAct(entries, B, intent)
  expect(answer).toEqual(proposeAct(entries, B, intent))
  if (isProposal(answer)) {
    expect(answer.replay).toEqual(replayOf([...entries, answer.entry]))
  }
  return {
    answer,
    intent,
    hasPitch: model.game.events.some(({ event }) => hasPitch(event)),
    hasPlay: model.played.rows.some((row) =>
      isApplied(row) && Option.isSome(row.resolution)),
    hasRefusedEvent: model.firstError !== undefined,
    missingTarget: "named" in intent &&
      !entries.some(({ id }) => sameId(intent.named, id)),
  }
}

it.effect("repeats generated answers and refolds proposals across histories",
  () => Effect.gen(function* () {
    const draws = yield* Arbitrary.sampleEffect(cases, {
      seed, count: sampleSize,
    })
    const runs = draws.map(tryCase)
    expect(runs.filter(({ hasPitch }) => hasPitch).length).toBeGreaterThan(0)
    expect(runs.filter(({ hasPlay }) => hasPlay).length).toBeGreaterThan(0)
    expect(runs.filter(({ hasRefusedEvent }) => hasRefusedEvent).length)
      .toBeGreaterThan(0)
    expect(runs.filter(({ answer }) => isQuestion(answer)).length)
      .toBeGreaterThan(0)
    expect(runs.filter(({ answer }) => isRefusal(answer)).length)
      .toBeGreaterThan(0)
    expect(runs.filter(({ answer }) => isProposal(answer)).length * 2)
      .toBeGreaterThanOrEqual(runs.length)
    for (const tag of [
      intents.Pitch, intents.Click, intents.Record, intents.Correct,
      intents.Retract, intents.Undo,
    ]) {
      expect(runs.some(({ intent }) => Predicate.isTagged(intent, tag)), tag)
        .toBe(true)
    }
    const targeted = runs.filter(({ intent }) => "named" in intent)
    expect(targeted.filter(({ missingTarget }) => !missingTarget).length * 2)
      .toBeGreaterThan(targeted.length)
  }))
