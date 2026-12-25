import { Array as Arr, Option, Predicate, String as Str } from "effect"
import { GameEventKind } from "../../src/domain/events.ts"
import { GameStatusTag } from "../../src/domain/game-status.ts"
import type { Count } from "../../src/domain/pitch.ts"
import type { GameState } from "../../src/domain/state.ts"
import { outsAfter } from "../../src/features/resolve.ts"
import { battingTeam } from "../../src/features/sides.ts"
import { beforeFields, finalFields, type Comparison } from "./compare.ts"
import { baseCodes, batterColumn, runnerColumns } from "./columns.ts"
import { originalColumns } from "./export-input.ts"
import type { Occurrence, PairedPlay } from "./export-types.ts"

const pair = (field: string, derived: unknown, stated: unknown): Comparison =>
  ({ field, derived: String(derived), stated: String(stated) })

const countText = (count: Count): string => Option.match(count, {
  onNone: () => "??",
  onSome: ({ balls, strikes }) =>
    Str.ReducerConcat.combineAll([String(balls), String(strikes)]),
})

/** Compare outs and score even when the play ends a half or game. */
export const afterFields = ({ applied: { row: replay }, row }: PairedPlay) => {
  const { before, after, resolution } = replay
  const outs = Option.match(resolution, {
    onNone: () => after.outs,
    onSome: ({ play }) => outsAfter(before, play.outcomes),
  })
  const team = battingTeam(before.half)
  const score = row.BAT_HOME_ID === "0" ? row.AWAY_SCORE_CT : row.HOME_SCORE_CT
  const fields = [
    pair("after:outs", outs, Number(row.OUTS_CT) + Number(row.EVENT_OUTS_CT)),
    pair("after:battingScore",
      after.score[team], Number(score) + Number(row.EVENT_RUNS_CT)),
  ]
  const ended = before.half !== after.half || before.inning !== after.inning ||
    Predicate.isTagged(after.status, GameStatusTag.enums.GameEnded)
  return ended ? fields : [...fields, ...Object.entries(baseCodes).map(
    ([digit, base]) => pair(`after:${base}`,
      Option.match(after.bases[base], {
        onNone: () => Str.empty, onSome: ({ player }) => player,
      }),
      [batterColumn, ...runnerColumns].filter((column) =>
        row[column.destination] === digit).map((column) =>
        row[column.player] ?? Str.empty).join(",")),
  )]
}

/** Rule 8 allows only a known after-pitch count in the original runner row. */
export const allowedRunnerCount = (play: PairedPlay): boolean => {
  const pitch = play.heldPitch
  if (pitch === undefined || play.original === undefined ||
    !Predicate.isTagged(play.applied.input, GameEventKind.enums.RunnerPlay)) {
    return false
  }
  const before = pitch.row.before.plateAppearance.count
  const after = pitch.row.after.plateAppearance.count
  return Option.isSome(before) && Option.isSome(after) &&
    play.row.COUNT_TX === countText(before) &&
    play.original.COUNT_TX === countText(after) &&
    countText(before) !== countText(after)
}

const exportFinalFields = (state: GameState, row: PairedPlay["row"]) => {
  const scores = finalFields(state, row).filter(({ field }) => field !== "gameFinished")
  return Predicate.isTagged(state.status, GameStatusTag.enums.GameEnded)
    ? [...scores, pair("gameFinished", true, row.GAME_END_FL === "T")]
    : scores
}

/** Every differing field for a paired play, replay before original. */
export const occurrencesAt = (
  play: PairedPlay, final: GameState | undefined, truncated: boolean,
): Array<Occurrence> => {
  const replayFields = [
    ...beforeFields(play.applied.row.before, play.row),
    ...(play.row.COUNT_TX === "??" ? Arr.empty() :
      [pair("count", countText(play.count), play.row.COUNT_TX)]),
    ...afterFields(play),
    ...(final === undefined ? Arr.empty() : exportFinalFields(final, play.row)),
  ]
  const originalFields = play.original === undefined ? Arr.empty() :
    originalColumns.map((column) => pair(column, play.original?.[column],
      play.row[column]))
  return [
    ...differences(play, "replay", replayFields, false),
    ...differences(play, "original", originalFields, truncated),
  ]
}

const differences = (
  play: PairedPlay, side: string, fields: ReadonlyArray<Comparison>,
  truncated: boolean,
): Array<Occurrence> => fields.filter(({ derived, stated }) =>
  derived !== stated).map((comparison) => ({
  kind: `${side}:${comparison.field}`, comparison, evidence: play.evidence,
  allowed: side === "original" ? allowance(play, comparison, truncated) :
    undefined,
}))

const allowance = (
  play: PairedPlay, comparison: Comparison, truncated: boolean,
) => {
  if (comparison.field === "COUNT_TX" && allowedRunnerCount(play)) {
    return "runnerPlayCountAfterPitch"
  }
  return truncated && comparison.field === "GAME_END_FL" &&
    comparison.stated === "T" && comparison.derived === "F"
    ? "truncatedEnd" : undefined
}
