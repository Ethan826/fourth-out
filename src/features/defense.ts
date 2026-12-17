import { Array as Arr, Option, Result } from "effect"
import { DesignatedHitterStatus } from "../domain/designated-hitter.ts"
import type { EventRef } from "../domain/effective.ts"
import type { Team } from "../domain/game.ts"
import { DefenseIncomplete, LineupInconsistent } from
  "../domain/lineup-refusals.ts"
import type { PlayerId } from "../domain/players.ts"
import { FieldingPosition } from "../domain/positions.ts"
import type { TeamLineup } from "../domain/state.ts"
import {
  fieldingPositions, lineupRelationFault, nonPitcherPositions,
} from "./lineup-card.ts"
import { fielderAt, pitcherOf } from "./sides.ts"

/** The checked players who are with a runner when he reaches (8.1). */
export interface Battery {
  /** The defending pitcher at the field action, used for runner records. */
  readonly pitcher: PlayerId
  /** The defending catcher at the field action, used for runner records. */
  readonly catcher: PlayerId
}

/** Report the vacant positions in scorekeeping order (section 7.8). */
const vacancies = (lineup: TeamLineup) =>
  Arr.filter(fieldingPositions, (pos) => Option.isNone(fielderAt(lineup, pos)))

/**
 * Check the fielding lineup (section 7.8) and return the checked battery
 * for runner records (section 8.1). See step.ts for check order.
 */
export const checkDefense = (
  lineup: TeamLineup,
  team: Team,
  event: EventRef,
): Result.Result<Battery, DefenseIncomplete | LineupInconsistent> => {
  const complete = Option.all({
    pitcher: pitcherOf(lineup),
    catcher: fielderAt(lineup, FieldingPosition.enums.Catcher),
    otherFielders: Option.all(
      Arr.map(nonPitcherPositions, (position) => fielderAt(lineup, position)),
    ),
  })
  return Option.match(complete, {
    onNone: () => Result.fail(new DefenseIncomplete({
      event, team, positions: vacancies(lineup),
    })),
    onSome: (fielders) => checkedRelations(lineup, team, event, fielders),
  })
}

/** Check the lineup relation for the current DH status (section 7.8). */
const checkedRelations = (
  lineup: TeamLineup,
  team: Team,
  event: EventRef,
  { pitcher, catcher, otherFielders }: Battery & {
    readonly otherFielders: ReadonlyArray<PlayerId>
  },
): Result.Result<Battery, LineupInconsistent> => {
  const designatedHitterSlot = Option.filter(
    lineup.designatedHitterSlot,
    () => lineup.designatedHitterStatus === DesignatedHitterStatus.enums.Active,
  )
  const broken = lineupRelationFault({
    slots: lineup.slots, pitcher, otherFielders, designatedHitterSlot,
  })
  return Option.match(broken, {
    onNone: () => Result.succeed({ pitcher, catcher }),
    onSome: (reason) =>
      Result.fail(new LineupInconsistent({ event, team, reason })),
  })
}
