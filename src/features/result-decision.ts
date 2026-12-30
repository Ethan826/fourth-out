import { Array as Arr, Option, Result } from "effect"
import { CounterExhausted } from "../domain/decisions.ts"
import type { GameEvent } from "../domain/events.ts"
import type { GameEntry } from "../domain/game-ledger.ts"
import { EntryKind, type DeviceId, type EntryId } from "../domain/ledger.ts"
import {
  ChoiceNotOffered, ResultChoice, ResultNotLatest, type RecordedResult,
} from "../domain/result-menu.ts"
import {
  decideCorrect, decideRetract, LedgerDoesNotFold,
  type ActRefusal, type Decided,
} from "./decide.ts"
import { foldLedger } from "./fold.ts"
import { latestResult } from "./recorded-result.ts"
import { replay } from "./replay.ts"
import { asksOnPitch, choicesOn } from "./result-menu.ts"

/** A write refused by the ledger, the menu or the proposed act's step. */
export type ResultMenuRefusal = ActRefusal | ResultNotLatest | ChoiceNotOffered

type Write = (events: ReadonlyArray<GameEvent>) =>
  Result.Result<Decided, ActRefusal>

/**
 * Check menu eligibility after the fold and counter checks. Read the
 * original iterator once. The writer corrects the effective version or
 * retracts the record, always preserving the result's trailing comments.
 */
export const decideResult = <Answer, Refusal>(
  entries: Iterable<GameEntry>, device: DeviceId, named: EntryId,
  choice: ResultChoice,
  prepare: (result: RecordedResult, write: Write) =>
    Result.Result<Answer, Refusal>,
): Result.Result<Answer, ResultMenuRefusal | Refusal> =>
  Result.gen(function* () {
    const game = yield* Result.mapError(foldLedger(entries),
      (refusals) => new LedgerDoesNotFold({ refusals }))
    const highest = game.head.counter
    if (highest === Number.MAX_SAFE_INTEGER) {
      return yield* Result.fail(new CounterExhausted({ highest }))
    }
    const latest = Option.filter(latestResult(game, replay(game)),
      ({ play }) => Arr.contains(play.versions, named))
    const result = yield* Result.fromOption(latest,
      () => new ResultNotLatest({ named }))
    if (!offers(result, choice)) {
      return yield* Result.fail(new ChoiceNotOffered({ named, choice }))
    }
    return yield* prepare(result, writeResult(game.entries, device, result))
  })

const offers = (result: RecordedResult, choice: ResultChoice): boolean =>
  choice === ResultChoice.enums.JoinOnPitch ? asksOnPitch(result)
    : Arr.contains(choicesOn(result), choice)

const writeResult = (
  entries: ReadonlyArray<GameEntry>, device: DeviceId, result: RecordedResult,
): Write => (events) => {
  const replacement = Arr.appendAll(events, result.comments)
  return Arr.isReadonlyArrayNonEmpty(replacement)
    ? decideCorrect(entries, device, result.record, {
      _tag: EntryKind.enums.Record, events: replacement,
    })
    : decideRetract(entries, device, result.record)
}
