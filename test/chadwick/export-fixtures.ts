import { assert } from "@effect/vitest"
import { Option, Result } from "effect"
import { type EncodedGameEntry } from "../../src/domain/game-ledger.ts"
import { prepareGame, prepareOriginal } from "../../tools/chadwick/export-check.ts"
import { pairPlays } from "../../tools/chadwick/export-pair.ts"
import { sourceKey, type PreparedGame } from "../../tools/chadwick/export-types.ts"
import { checkGame } from "../../tools/chadwick/game.ts"
import { readGames, matchedPlay, type Row } from "../../tools/chadwick/input.ts"
import type { Replay } from "../../tools/chadwick/replay.ts"
import { header } from "../support/export.ts"
import { gameOf } from "../support/step-rows.ts"
import { fixture } from "./game-fixture.ts"
import { emptyCreditColumns, row } from "./fixtures.ts"

/** The decoded first game of a fixture. */
export const recordsOf = (text: string) => {
  const records = readGames(text)[0]
  assert(records !== undefined)
  return records
}

/** Prepare a worked ledger through the production projection and writer. */
export const preparedOf = (ledger: ReadonlyArray<EncodedGameEntry>) => {
  const prepared = prepareGame(gameOf(ledger), header)
  assert(Result.isSuccess(prepared))
  return prepared.success
}

/** Attach an independently specified original row to each play source. */
export const withOriginals = (
  prepared: PreparedGame, rows: ReadonlyArray<Row>,
): PreparedGame => {
  const paired = pairPlays(prepared, rows)
  assert(Result.isSuccess(paired))
  return { ...prepared, originals: new Map(paired.success.plays.map((play, index) => {
    const source = play.record.sources.at(-1)
    assert(source !== undefined)
    return [sourceKey(source), {
      row: play.row, record: {
        lineNumber: index + 1, fields: ["play", "original " + String(index)],
      },
    }]
  })), originalLines: rows.map((_, index) => "original " + String(index)) }
}

/** Minimal paired rows for testing count checkpoints and provenance. */
export const stubRows = (prepared: PreparedGame): Array<Row> =>
  recordsOf(prepared.text).records.filter(matchedPlay).map((record, index) =>
    row({ GAME_ID: prepared.id, EVENT_ID: String(index + 1),
      COUNT_TX: record.fields[4] ?? "??", EVENT_OUTS_CT: "0" }))

/** Select a play from a real pairing. */
export const pairedAt = (prepared: PreparedGame, rows: ReadonlyArray<Row>, index: number) => {
  const paired = pairPlays(prepared, rows)
  assert(Result.isSuccess(paired))
  const play = paired.success.plays[index]
  assert(play !== undefined)
  return play
}

/** Handwritten original game with the required header and outs column. */
export const originalFixture = () => {
  const original = fixture()
  const events = original.events.replace("info,usedh,false",
    "info,usedh,false\ninfo,date,2023/06/27\ninfo,number,0")
  const rows = original.rows.map((each) => ({ ...emptyCreditColumns(), ...each,
    EVENT_OUTS_CT: each.EVENT_CD === "2" ? "1" : "0",
    FLD_CD: each.EVENT_CD === "2" ? "8" : "0",
    PO1_FLD_CD: each.EVENT_CD === "2" ? "8" : "0",
  }))
  return { events, rows }
}

/** Prepare the handwritten original after running the real checker. */
export const originalPrepared = () => {
  const { events, rows } = originalFixture()
  const game = recordsOf(events)
  let played: Option.Option<Replay> = Option.none()
  const checked = checkGame(game, rows, 2023, (replay) => {
    played = Option.some(replay)
  })
  const prepared = prepareOriginal(game, checked, Option.getOrUndefined(played),
    events.split("\n"))
  assert(Result.isSuccess(prepared))
  return prepared.success
}
