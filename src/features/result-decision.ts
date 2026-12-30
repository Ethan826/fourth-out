import { Array as Arr, Option, Result } from "effect"
import type { GameEvent } from "../domain/events.ts"
import type { GameEntry } from "../domain/game-ledger.ts"
import { EntryKind, type DeviceId, type EntryId } from "../domain/ledger.ts"
import {
  ChoiceNotOffered, ResultChoice, ResultNotLatest, type RecordedResult,
} from "../domain/result-menu.ts"
import {
  decideCorrect, decideRetract, LedgerDoesNotFold, nextId,
  type ActRefusal, type Decided,
} from "./decide.ts"
import { foldLedger } from "./fold.ts"
import { latestResult } from "./recorded-result.ts"
import { replay } from "./replay.ts"
import { asksOnPitch, choicesOn } from "./result-menu.ts"

/** Refusals of the “Backing out” menu or its write (event model §8.10). */
export type ResultMenuRefusal = ActRefusal | ResultNotLatest | ChoiceNotOffered

type Write = (events: ReadonlyArray<GameEvent>) =>
  Result.Result<Decided, ActRefusal>

/**
 * “Backing out” and event model §8.10. Read the iterator once. Check the
 * fold, counter, latest result and choice in that order before preparing
 * the act. Any version ID names the record, including a withdrawn one.
 * Correct the version in force, preserving trailing comments, or retract
 * the record if no events remain. The proposal is ready for C11's warning.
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
    yield* nextId(game.head, device)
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
