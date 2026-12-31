import { assert, expect } from "@effect/vitest"
import { Array as Arr, Option, Predicate } from "effect"
import type { BatterMove } from "../../src/domain/batter-move.ts"
import type { ClickEntry } from "../../src/domain/click-play.ts"
import type { ClickButton } from "../../src/domain/click-button.ts"
import type { RecordPlace } from "../../src/domain/decisions.ts"
import type { EncodedGameEvent } from "../../src/domain/events.ts"
import type { GameEntry } from "../../src/domain/game-ledger.ts"
import type { PitchOutcome } from "../../src/domain/pitch.ts"
import {
  ScorerAnswerKind, ScorerIntentKind, type ScorerIntent,
} from "../../src/domain/scorer-intent.ts"
import { proposeAct, type ScorerAnswer } from "../../src/features/propose-act.ts"
import { raw } from "../support/batter-moves.ts"
import { B, replayOf } from "../support/decisions.ts"
import { pitch, recordEntry } from "../support/encoded.ts"
import { typed } from "../support/step.ts"
import { answersFor, batting, buttons, First, safe } from "./click-fixtures.ts"

export const intents = ScorerIntentKind.enums
export const answers = ScorerAnswerKind.enums
export const noAnswers = answersFor({})

export const thrown = (outcome: PitchOutcome): ScorerIntent =>
  ({ _tag: intents.Pitch, pitch: pitch(outcome), umpireCount: Option.none() })

export const clicked = (
  button: ClickButton, entry: ClickEntry, answers = noAnswers,
): Extract<ScorerIntent, { readonly _tag: typeof intents.Click }> =>
  ({ _tag: intents.Click, click: { button, fielders: Arr.empty() }, entry, answers })

export const singleClick = clicked(buttons.Single, batting(safe(First)))

export const recorded = (place: RecordPlace, event: EncodedGameEvent): ScorerIntent =>
  ({ _tag: intents.Record, record: { events: [typed(event)], place } })

export const written = (
  next: string, parent: string, anchor: string,
  event: EncodedGameEvent, ...rest: ReadonlyArray<EncodedGameEvent>
) => raw(recordEntry(next, parent, anchor, event, ...rest))

export const proposed = (answer: ScorerAnswer) => {
  assert(Predicate.isTagged(answer, answers.Proposal))
  return answer
}

export const expectProposal = (
  ledger: ReadonlyArray<GameEntry>, intent: ScorerIntent, entry: GameEntry,
  moves: ReadonlyArray<BatterMove> = Arr.empty(),
) => {
  const response = proposeAct(ledger, B, intent)
  expect(response).toEqual({
    _tag: answers.Proposal, entry, moves, replay: replayOf([...ledger, entry]),
  })
  return proposed(response)
}
