import { Array as Arr, Match, Option, Result, String as Str } from "effect"
import { GameEventKind } from "../../domain/events.ts"
import {
  ExportRecordKind, type ExportRecord, type PlayRecord, type StartRecord,
} from "../../domain/export.ts"
import { BatterResult } from "../../domain/plays.ts"
import { baseDigits, teamDigits } from "./digits.ts"
import { writeDivergence } from "./divergence.ts"
import {
  InvalidWalkAwards, MissingWalkAwards, UnexpectedWalkAwards,
  refuse, writeText, type Written,
} from "./errors.ts"
import { encodeEventField } from "./event.ts"
import { encodePitches } from "./pitches.ts"

export { encodeEventField } from "./event.ts"
export { encodePitches } from "./pitches.ts"

const kinds = ExportRecordKind.enums
const supportedVersion = "version,2"
const unknownCount = "??"
const noPlay = "NP"
/** Maximum number of balls awarded by a signaled walk (T09a ruling 3). */
const maximumAwards = 4

/** Write records in supplied order, each followed by a newline. */
export const encodeEventFile = (
  records: ReadonlyArray<ExportRecord>,
): Written => Result.map(Result.all(Arr.map(records, writeRecord)), fileText)

const fileText = (records: ReadonlyArray<string>) => {
  const endLine = (record: string) => `${record}\n`
  return Str.ReducerConcat.combineAll(Arr.map(records, endLine))
}

const writeRecord = (record: ExportRecord, recordIndex: number): Written =>
  Match.valueTags(record, {
    [kinds.GameId]: (record) => Result.map(
      writeText(recordIndex, "id", record.id), (id) => `id,${id}`,
    ),
    [kinds.Version]: () => Result.succeed(supportedVersion),
    [kinds.Info]: (record) => writeInfo(record, recordIndex),
    [kinds.Start]: (record) => writeLineup("start", record, recordIndex),
    [kinds.Sub]: (record) => writeLineup("sub", record, recordIndex),
    [kinds.Play]: (record) => writePlay(record, recordIndex),
    [kinds.Comment]: (record) => Result.map(
      writeText(recordIndex, "text", record.text, true),
      (comment) => `com,${comment}`,
    ),
    [kinds.Divergence]: (record) => writeDivergence(record, recordIndex),
    [kinds.RunnerPlaced]: (record) => Result.map(
      writeText(recordIndex, "playerId", record.playerId),
      (id) => `radj,${id},${baseDigits[record.base]}`,
    ),
    [kinds.ResponsibilityOverride]: (record) => Result.map(
      writeText(recordIndex, "pitcherId", record.pitcherId),
      (id) => `presadj,${id},${baseDigits[record.base]}`,
    ),
  })

const writeInfo = (
  record: Extract<ExportRecord, { readonly _tag: typeof kinds.Info }>,
  recordIndex: number,
): Written => Result.gen(function* () {
  const key = yield* writeText(recordIndex, "key", record.key)
  const value = yield* writeText(recordIndex, "value", record.value)
  return `info,${key},${value}`
})

const writeLineup = (
  token: string,
  record: Omit<typeof StartRecord.Type, "_tag">,
  recordIndex: number,
): Written => Result.gen(function* () {
  const id = yield* writeText(recordIndex, "playerId", record.playerId)
  const name = yield* writeText(recordIndex, "name", record.name, true)
  return Arr.join([
    token, id, name, teamDigits[record.team], String(record.slot),
    String(record.position),
  ], ",")
})

const writePlay = (
  record: typeof PlayRecord.Type, recordIndex: number,
): Written => Result.gen(function* () {
  const id = yield* writeText(recordIndex, "batterId", record.batterId)
  const count = Option.match(record.count, {
    onNone: () => unknownCount,
    onSome: (count) => Str.ReducerConcat.combineAll([
      String(count.balls), String(count.strikes),
    ]),
  })
  const pitches = yield* encodePitches(record.pitches)
  const awards = yield* writeAwards(record, recordIndex)
  const event = yield* Option.match(record.play, {
    onNone: () => Result.succeed(noPlay),
    onSome: (play) => encodeEventField(play, recordIndex),
  })
  return Arr.join([
    "play", String(record.inning), teamDigits[record.team], id, count,
    Str.ReducerConcat.combineAll([pitches, awards]), event,
  ], ",")
})

/** The record specifies awards independently of actual pitch items. */
const writeAwards = (
  record: typeof PlayRecord.Type, recordIndex: number,
): Written => {
  const signaled = Option.exists(record.play, (play) =>
    Match.valueTags(play, {
      [GameEventKind.enums.BatterPlay]: (play) =>
        play.result === BatterResult.enums.IntentionalWalkSignaled,
      [GameEventKind.enums.RunnerPlay]: () => false,
    }),
  )
  return Option.match(record.awards, {
    onNone: () => signaled
      ? refuse(MissingWalkAwards, recordIndex, "awards",
        "A signaled walk needs an award count")
      : Result.succeed(Str.empty),
    onSome: (count) => writeAwardCount(count, signaled, recordIndex),
  })
}

const writeAwardCount = (
  count: number, signaled: boolean, recordIndex: number,
): Written => {
  if (count < 1 || count > maximumAwards) {
    return refuse(InvalidWalkAwards, recordIndex, "awards",
      "The award count must be from one through four")
  }
  if (!signaled) {
    return refuse(UnexpectedWalkAwards, recordIndex, "awards",
      "Only a signaled walk has an award count")
  }
  return Result.succeed(Str.ReducerConcat.combineAll(Arr.replicate("V", count)))
}
