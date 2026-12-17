import { Option, Predicate } from "effect"
import type { EventRef } from "../../src/domain/effective.ts"
import { GameEventKind, type GameEvent } from "../../src/domain/events.ts"
import { Team, type GameSetup } from "../../src/domain/game.ts"
import { GameStatusTag } from "../../src/domain/game-status.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import {
  FieldingPosition, SubstitutionRoleTag,
} from "../../src/domain/positions.ts"
import {
  cardFor, closeLineup, defenseReady, lineupChanged, type ScorerLineup,
} from "./step-oracle-lineups.ts"
import {
  batterRecord, batteryRecords, changeStint, countOf, isAction, movedRecords,
  openingStints, overrideRecords, placedRecord, replacedRunner,
  type OnBases, type Stints,
} from "./step-oracle-records.ts"
import { opening, oracleStep, type Orders, type Plain } from "./step-oracle.ts"
import { side } from "./step-oracle-state.ts"

const P = FieldingPosition.enums.Pitcher
const C = FieldingPosition.enums.Catcher
const K = GameEventKind.enums
const teams = [Team.enums.VisitingTeam, Team.enums.HomeTeam]

/** The full independent scorer state for sections 7.8 and 8.1–8.4. */
export interface Scorer {
  readonly plain: Plain
  readonly lineups: readonly [ScorerLineup, ScorerLineup]
  readonly bases: OnBases
  readonly first: EventRef | undefined
  readonly pitching: Stints
  readonly batting: Stints
}

/** The batting orders used by the plain scorer and generator (section 8.4). */
export const scorerOrders = (lineups: Scorer["lineups"]): Orders =>
  [lineups[0].batters, lineups[1].batters]

/** The index of the team in the field (section 8.1). */
const defenseIndex = (plain: Plain): 0 | 1 => plain.top ? 1 : 0

/** The expected batter in the plain scorer (section 8.4). */
const dueBatter = ({ plain, lineups }: Scorer) =>
  lineups[side(plain)].batters[plain.due[side(plain)]]

/** Reset appearance records at a newly due batter (section 8.4). */
const opened = (scorer: Scorer): Scorer => ({
  ...scorer,
  first: undefined,
  pitching: openingStints(scorer.lineups[defenseIndex(scorer.plain)]
    .defense.get(P)),
  batting: openingStints(dueBatter(scorer)),
})

/** Initialize the plain scorer from the same card as the step (section 8.2). */
export const scoreFrom = (setup: GameSetup, plain = opening): Scorer => opened({
  plain,
  lineups: [
    cardFor(setup.lineups[Team.enums.VisitingTeam]),
    cardFor(setup.lineups[Team.enums.HomeTeam]),
  ],
  bases: [],
  first: undefined,
  pitching: openingStints(undefined),
  batting: openingStints(undefined),
})

/** Assign a substitution by the plain scorer's own rules (section 7.8). */
const substituteFor = (
  scorer: Scorer, event: Extract<GameEvent, { _tag: typeof K.Substitution }>,
  ref: EventRef,
): Scorer | undefined => {
  const { plain } = scorer
  if (plain.ended !== "") return undefined
  const batting = event.team === teams[side(plain)]
  const index = event.team === Team.enums.VisitingTeam ? 0 : 1
  const change = lineupChanged(scorer.lineups[index], event, {
    batting, nextSlot: plain.due[index] + 1, runners: plain.bases,
  })
  if (change === undefined) return undefined
  const lineups: Scorer["lineups"] = [...scorer.lineups]
  const assigned: Scorer["lineups"] = index === 0
    ? [change, lineups[1]] : [lineups[0], change]
  const runner = Predicate.isTagged(
    event.role, SubstitutionRoleTag.enums.PinchRunner,
  )
  const slot = Option.getOrUndefined(event.slot)
  const replaced = slot === undefined ? undefined
    : lineups[index].batters[slot - 1]
  const bases = runner ? replacedRunner(scorer.bases, replaced, event.player.id)
    : scorer.bases
  const after: Scorer = {
    ...scorer, lineups: assigned, bases, first: scorer.first ?? ref,
    plain: { ...plain, play: undefined, pitchLast: false,
      bases: [bases[0]?.player, bases[1]?.player, bases[2]?.player] },
  }
  const defense = defenseIndex(plain)
  const count = countOf(plain)
  return {
    ...after,
    pitching: changeStint(scorer.pitching,
      lineups[defense].defense.get(P), assigned[defense].defense.get(P), count),
    batting: changeStint(
      scorer.batting, dueBatter(scorer), dueBatter(after), count,
    ),
  }
}

/** The independent runner records at an accepted event (sections 7.7, 7.9). */
const recordsAfter = (
  scorer: Scorer, plain: Plain, event: GameEvent, ref: EventRef,
): OnBases => {
  const chose = Predicate.isTagged(event, K.PlacedRunner)
  if (plain.top !== scorer.plain.top || chose) {
    return placedRecord(scorer.lineups[side(plain)].batters.find(
      (player) => player === plain.bases[1],
    ))
  }
  const defense = scorer.lineups[defenseIndex(scorer.plain)].defense
  const bases = !scorer.plain.actionTaken && isAction(event)
    ? batteryRecords(scorer.bases, defense.get(P), defense.get(C))
    : scorer.bases
  if (plain.play === undefined) return overrideRecords(bases, event)
  const batter = batterRecord(dueBatter(scorer), defense.get(P),
    defense.get(C), ref)
  return movedRecords(bases, plain.play.codes, batter)
}

/** Whether the current appearance ended at the accepted event (section 8.4). */
const appearanceEnded = (before: Plain, after: Plain, event: GameEvent) =>
  before.top !== after.top ||
  (Predicate.isTagged(event, K.BatterPlay) &&
    event.result !== BatterResult.enums.FoulFlyError)

/** Independently score an event with its reference (sections 7.8 and 8.2). */
export const scoreEvent = (
  scorer: Scorer, event: GameEvent, ref: EventRef,
): Scorer | undefined => {
  const { plain, lineups } = scorer
  if (Predicate.isTagged(plain.status, GameStatusTag.enums.GameEnded)) {
    return Predicate.isTagged(event, K.Comment)
      ? { ...scorer, plain: { ...plain, play: undefined } } : undefined
  }
  if (Predicate.isTagged(event, K.Substitution)) {
    return substituteFor(scorer, event, ref)
  }
  const action = isAction(event)
  if (action && !defenseReady(lineups[defenseIndex(plain)])) return undefined
  const next = oracleStep(plain, scorerOrders(lineups), event,
    lineups[side(plain)].defense.get(P))
  if (next === undefined) return undefined
  if (Predicate.isTagged(event, K.GameCalled)) return { ...scorer, plain: next }
  const after: Scorer = {
    plain: next,
    lineups: action
      ? [closeLineup(lineups[0]), closeLineup(lineups[1])] : lineups,
    bases: recordsAfter(scorer, next, event, ref),
    first: scorer.first ?? ref,
    pitching: { ...scorer.pitching, used: scorer.pitching.used || action },
    batting: { ...scorer.batting, used: scorer.batting.used || action },
  }
  return appearanceEnded(plain, next, event) ? opened(after) : after
}
