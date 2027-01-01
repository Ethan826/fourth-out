import { Array as Arr, HashMap, Option, Predicate, Result, String } from
  "effect"
import type { EventRef } from "../domain/effective.ts"
import { GameEventKind, type GameEvent } from "../domain/events.ts"
import {
  ExportRecordKind, type ExportProjection, type LeftOut,
} from "../domain/export.ts"
import type { Game } from "../domain/game-ledger.ts"
import { GameStatusTag } from "../domain/game-status.ts"
import { Team } from "../domain/game.ts"
import { ReplayOutcome, ReplayResult } from "../domain/replay.ts"
import {
  RetrosheetStatus, type ExportStop, type RetrosheetFilePlan,
  type RetrosheetFileStatus, type RetrosheetHeader,
} from "../domain/retrosheet-file.ts"
import type { GameState } from "../domain/state.ts"
import {
  ExportOfRefusedSetup, projectForExport, type ExportRefusal,
} from "./export.ts"
import { exportDateText } from "./export-opening.ts"
import { currentState, replay } from "./replay.ts"

/** Plan the export, retaining original events and marking a partial file. */
export const planRetrosheetFile = (
  game: Game, header: RetrosheetHeader,
): Result.Result<RetrosheetFilePlan, ExportRefusal> => {
  const home = game.setup.setup.teams[Team.enums.HomeTeam].id
  const date = String.replaceAll(exportDateText(header.date), "/", String.empty)
  const number = header.number.toString()
  const id = `${home}${date}${number}`
  return Result.flatMap(projectForExport(game, { ...header, id }),
    ({ projection }) => filePlan(game, id, projection))
}

const filePlan = (
  game: Game, id: string, projection: ExportProjection,
): Result.Result<RetrosheetFilePlan, ExportRefusal> => {
  const played = replay(game)
  const current = Result.mapError(currentState(played),
    ({ setup, version }) => new ExportOfRefusedSetup({ setup, version }))
  return Result.map(current, (last) =>
    assembleFile(game, id, projection, played, last),
  )
}

const assembleFile = (
  game: Game, id: string, projection: ExportProjection,
  played: ReturnType<typeof replay>, last: GameState,
): RetrosheetFilePlan => {
  const byRef = HashMap.fromIterable(
    Arr.map(projection.leftOut, omissionEntry),
  )
  const leftOut = Arr.filterMap(game.events, ({ ref, event }) =>
    Result.map(Result.fromOption(HashMap.get(byRef, ref), () => undefined),
      (omission) => ({ ...omission, input: event })),
  )
  const status = fileStatus(game, played, byRef, last)
  const partial = Predicate.isTagged(status, RetrosheetStatus.enums.Partial)
  const suffix = partial ? "-partial.txt" : ".txt"
  const name = `${String.replace(id, /[^A-Za-z0-9]/g, String.empty)}${suffix}`
  const records = partial
    ? Arr.append(projection.records, {
      _tag: ExportRecordKind.enums.Comment, sources: Arr.empty(),
      text: partialComment(status),
    })
    : projection.records
  return { name, status, leftOut, records }
}

const omissionEntry = (omission: LeftOut): readonly [EventRef, LeftOut] =>
  [omission.event, omission]

const fileStatus = (
  game: Game, played: ReturnType<typeof replay>,
  leftOut: HashMap.HashMap<EventRef, LeftOut>,
  last: GameState,
): RetrosheetFileStatus => {
  const over = Predicate.isTagged(last.status, GameStatusTag.enums.GameEnded)
  const rows = Predicate.isTagged(played, ReplayResult.enums.Replayed)
    ? played.rows : Arr.empty()
  const statesBeforeMissingEvents = Arr.filterMap(Arr.zip(game.events, rows),
    ([{ ref, event }, row]) =>
      Predicate.isTagged(row, ReplayOutcome.enums.Applied) &&
      HashMap.has(leftOut, ref) &&
      countsAsMissing(event)
        ? Result.succeed(row.before) : Result.fail(undefined),
  )
  const missing = Arr.length(statesBeforeMissingEvents)
  const stop = Option.getOrElse(
    Arr.head(statesBeforeMissingEvents), () => last)
  return over && missing === 0 ? whole : partialStatus(over, missing, stop)
}

const countsAsMissing = (event: GameEvent): boolean =>
  !Predicate.isTagged(event, GameEventKind.enums.Comment) &&
  !Predicate.isTagged(event, GameEventKind.enums.GameCalled)

const whole: RetrosheetFileStatus = { _tag: RetrosheetStatus.enums.Whole }

const partialStatus = (
  over: boolean, missing: number, { inning, half, outs }: GameState,
): RetrosheetFileStatus => ({
  _tag: RetrosheetStatus.enums.Partial, over, missing,
  stop: { inning, half, outs },
})

const partialComment = (
  { over, missing, stop }: Extract<RetrosheetFileStatus, {
    readonly _tag: typeof RetrosheetStatus.enums.Partial
  }>,
): string => Arr.join(Arr.getSomes([
  Option.some("fourth-out: partial game."),
  over ? Option.none() : Option.some("The game is not over."),
  missing === 0 ? Option.none() : Option.some(missingSentence(missing)),
  Option.some(stopSentence(stop)),
]), " ")

const stopSentence = ({ half, inning, outs }: ExportStop) => {
  const inningText = inning.toString()
  return String.ReducerConcat.combineAll([
    `The file stops in the ${half} of inning ${inningText} `,
    `with ${outCount(outs)}.`,
  ])
}

const missingSentence = (count: number) => {
  const countText = count.toString()
  return count === 1
    ? "1 event is left out." : `${countText} events are left out.`
}

const outCount = (outs: number) => {
  const outsText = outs.toString()
  return outs === 1 ? "1 out" : `${outsText} outs`
}
