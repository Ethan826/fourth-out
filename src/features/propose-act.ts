import { Match, Predicate, Result } from "effect"
import { ClickResultKind, type ClickActResult } from "../domain/click-play.ts"
import type { BatterMove } from "../domain/batter-move.ts"
import type { AtBatLeftUnfinished } from "../domain/decisions.ts"
import type { GameEntry } from "../domain/game-ledger.ts"
import type { DeviceId } from "../domain/ledger.ts"
import { PitchActKind, type PitchActResult } from "../domain/pitch-act.ts"
import {
  ScorerAnswerKind, ScorerIntentKind, type ScorerIntent,
} from "../domain/scorer-intent.ts"
import { changeResult, joinOnPitch } from "./change-result.ts"
import {
  decideCorrect, decideRecord, decideRetract, decideUndo, type Decided,
} from "./decide.ts"
import { movedBy } from "./moved-by.ts"
import { replaceAtBatEnd } from "./replace-at-bat-end.ts"
import type { ResultMenuRefusal } from "./result-decision.ts"
import {
  atBatWentOn, keptAtPlate, mistypedLastPitch,
} from "./result-pitches.ts"
import { recordClick, recordPitch } from "./scorer-record.ts"
import type { Inconsistency } from "./step.ts"

const answer = ScorerAnswerKind.enums
const intent = ScorerIntentKind.enums
const click = ClickResultKind.enums
const pitch = PitchActKind.enums

type TrialAnswer = ClickActResult<Inconsistency> |
  PitchActResult<Inconsistency>
type ActQuestion = Extract<TrialAnswer, { readonly _tag:
  | typeof pitch.UmpireCount | typeof click.UmpireCount
  | typeof click.ShortCount
  | typeof click.Missing | typeof click.Force
}>
type ActFailure = ResultMenuRefusal | AtBatLeftUnfinished |
  Exclude<TrialAnswer, { readonly _tag:
    typeof click.Ready | typeof pitch.Ready
  }>

/** A scorer's question, refusal or proposal to write one ledger entry. */
export type ScorerAnswer =
  | {
    readonly _tag: typeof answer.Question
    /** The complete question, including any crossing list it carries. */
    readonly question: ActQuestion
  }
  | {
    readonly _tag: typeof answer.Refusal
    /** The original refusal or misfit returned by the deciding function. */
    readonly refusal: Exclude<ActFailure, ActQuestion>
  }
  | ({
    readonly _tag: typeof answer.Proposal
    /**
     * Batter changes for existing events, in proposed game order. Empty when
     * the act moves no existing event to another batter.
     */
    readonly moves: ReadonlyArray<BatterMove>
  } & Decided)

/**
 * Decide one scorer action with its fresh act identifier, as described in
 * “The parts” of the keeping-games design. Read the entries once without
 * changing them. Pitch and click alone check whether the game can accept an
 * append before asking for facts. Other intents use their own decision,
 * including edits that can repair a refused event (event model §8.10).
 * Return questions unchanged, including questions returned as menu failures
 * (§8.19). A proposal carries the entry, its replay and batter moves (§8.18).
 */
export const proposeAct = (
  entries: Iterable<GameEntry>, identifier: DeviceId, action: ScorerIntent,
): ScorerAnswer => {
  const snapshot = [...entries]
  return Result.match(decide(snapshot, identifier, action), {
    onFailure: answerFailure,
    onSuccess: answerProposal(snapshot),
  })
}

const decide = (
  entries: ReadonlyArray<GameEntry>, identifier: DeviceId, action: ScorerIntent,
): Result.Result<Decided, ActFailure> =>
  Match.value(action).pipe(
    Match.tags({
      [intent.MistypedLastPitch]: ({ named }) =>
        mistypedLastPitch(entries, identifier, named),
      [intent.AtBatWentOn]: ({ named }) =>
        atBatWentOn(entries, identifier, named),
      [intent.KeptAtPlate]: ({ named, outcome, umpireCount }) =>
        keptAtPlate(entries, identifier, named, outcome, umpireCount),
      [intent.ChangeResult]: ({ named, button, entry, answers }) => Result.map(
        changeResult(entries, identifier, named, button, entry, answers),
        decisionOf,
      ),
      [intent.JoinOnPitch]: ({ named, button, entry, answers }) => Result.map(
        joinOnPitch(entries, identifier, named, button, entry, answers),
        decisionOf,
      ),
    }),
    Match.tags({
      [intent.Pitch]: (typed) => recordPitch(entries, identifier, typed),
      [intent.Click]: (clicked) => recordClick(entries, identifier, clicked),
      [intent.Record]: ({ record }) =>
        decideRecord(entries, identifier, record),
      [intent.Correct]: ({ named, replacement }) =>
        decideCorrect(entries, identifier, named, replacement),
      [intent.ReplaceAtBatEnd]: ({ named, events }) =>
        replaceAtBatEnd(entries, identifier, named, events),
      [intent.Retract]: ({ named }) =>
        decideRetract(entries, identifier, named),
      [intent.Undo]: () => decideUndo(entries, identifier),
    }),
    Match.exhaustive,
  )

const decisionOf = ({ decided }: { readonly decided: Decided }) => decided

const answerProposal = (entries: ReadonlyArray<GameEntry>) =>
  (decided: Decided): ScorerAnswer => Result.match(movedBy(entries, decided), {
    onFailure: answerFailure,
    onSuccess: (moves) => ({ _tag: answer.Proposal, ...decided, moves }),
  })

const answerFailure = (failure: ActFailure): ScorerAnswer =>
  isQuestion(failure) ? { _tag: answer.Question, question: failure }
    : { _tag: answer.Refusal, refusal: failure }

const isQuestion = (failure: ActFailure): failure is ActQuestion =>
  Predicate.isTagged(failure, pitch.UmpireCount) ||
  Predicate.isTagged(failure, click.UmpireCount) ||
  Predicate.isTagged(failure, click.ShortCount) ||
  Predicate.isTagged(failure, click.Missing) ||
  Predicate.isTagged(failure, click.Force)
