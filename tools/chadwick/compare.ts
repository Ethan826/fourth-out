import { Array as Arr, Option, Predicate, String as Str } from "effect"
import { Half, Team } from "../../src/domain/game.ts"
import { GameStatusTag } from "../../src/domain/game-status.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import type { GameState } from "../../src/domain/state.ts"
import { fieldingTeam } from "../../src/features/sides.ts"
import { runnerColumns } from "./columns.ts"
import type { Row } from "./input.ts"

/** One scalar comparison with the name used in the report. */
export interface Comparison {
  /** Name of the compared field. */
  readonly field: string
  /** The replay's value, as text. */
  readonly derived: string
  /** Chadwick's value, as text. */
  readonly stated: string
}

const pair = (field: string, derived: unknown, stated: unknown): Comparison =>
  ({ field, derived: String(derived), stated: String(stated) })

const score = (state: GameState, row: Row, final: boolean) => {
  const runs = final ? Number(row.EVENT_RUNS_CT) : 0
  const away = Number(row.AWAY_SCORE_CT) + (row.BAT_HOME_ID === "0" ? runs : 0)
  const home = Number(row.HOME_SCORE_CT) + (row.BAT_HOME_ID === "1" ? runs : 0)
  return [
    pair("awayScore", state.score[Team.enums.VisitingTeam], away),
    pair("homeScore", state.score[Team.enums.HomeTeam], home),
  ]
}

/** Projects the pre-play fields in the order of ruling 10. */
export const beforeFields = (state: GameState, row: Row): Array<Comparison> => {
  const defense = state.lineups[fieldingTeam(state.half)]
  const positions = FieldingPosition.enums
  const occupant = (position: FieldingPosition) =>
    Option.getOrElse(defense.fielders[position], () => Str.empty)
  return [
    pair("inning", state.inning, row.INN_CT),
    pair("half", state.half === Half.enums.Top ? "0" : "1", row.BAT_HOME_ID),
    pair("outs", state.outs, row.OUTS_CT),
    ...score(state, row, false),
    ...runnerColumns.map((columns) => pair(columns.player,
      Option.getOrElse(Option.map(state.bases[columns.origin],
        (occupied) => occupied.player), () => Str.empty),
      row[columns.player])),
    pair("dueBatter", state.plateAppearance.batter, row.BAT_ID),
    pair("currentPitcher", occupant(positions.Pitcher), row.PIT_ID),
    pair("currentCatcher", occupant(positions.Catcher), row.POS2_FLD_ID),
  ]
}

/** Compares only known counts at the chosen checkpoint of ruling 10. */
export const countFields = (state: GameState, row: Row): Array<Comparison> => {
  const count = state.plateAppearance.count
  if (row.COUNT_TX === "??" || Option.isNone(count)) return Arr.empty()
  const { balls, strikes } = count.value
  return [pair("count", Str.ReducerConcat.combineAll([
    String(balls), String(strikes),
  ]), row.COUNT_TX)]
}

/** Final score including the last row's runs, and game ending (ruling 10). */
export const finalFields = (state: GameState, row: Row): Array<Comparison> => [
  ...score(state, row, true),
  pair("gameFinished", Predicate.isTagged(state.status,
    GameStatusTag.enums.GameEnded), true),
]

/** The first differing field, if any, in comparison order. */
export const firstDifference = (fields: ReadonlyArray<Comparison>) =>
  fields.find(({ derived, stated }) => derived !== stated)
