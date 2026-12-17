/**
 * The check of the starting lineup cards (design section 7.8): the
 * relations each card must meet before any event, and the one broken
 * relation reported when a card fails.
 */
import {
  Array as Arr,
  Data,
  Equal,
  HashSet,
  Option,
  Record as Rec,
  Result,
  pipe,
} from "effect"
import {
  IllegalLineupReason,
  Team,
  type GameSetup,
  type Lineup,
} from "../domain/game.ts"
import type { PlayerId } from "../domain/players.ts"
import {
  FieldingPosition,
} from "../domain/positions.ts"

/**
 * A lineup card that breaks a relation of design section 7.8.
 * T06 adds the entry identifiers of `IllegalLineup` (coordinator ruling 5).
 */
export class IllegalLineupCard extends Data.TaggedError("IllegalLineupCard")<{
  /** The side whose starting lineup card failed validation. */
  readonly team: Team
  /** The first failed relation in `IllegalLineupReason` order. */
  readonly reason: IllegalLineupReason
}> {}

/** A relation of the card, and whether it is broken. */
type Relation = readonly [IllegalLineupReason, boolean]

/** Card check order, visitors first (ruling 5). */
const teamOrder: ReadonlyArray<Team> = [
  Team.enums.VisitingTeam,
  Team.enums.HomeTeam,
]

/** The set of identifiers of some players. */
const setOf = (ids: ReadonlyArray<PlayerId>) => HashSet.fromIterable(ids)

/** Whether two lists name the same set of players. */
const sameSet = (
  left: ReadonlyArray<PlayerId>,
  right: ReadonlyArray<PlayerId>,
): boolean => Equal.equals(setOf(left), setOf(right))

/** Whether a list names some player twice. */
const repeats = (ids: ReadonlyArray<PlayerId>): boolean =>
  Arr.length(Arr.dedupe(ids)) < Arr.length(ids)

/** Fielding positions in scorekeeping order (design section 7.8). */
export const fieldingPositions: ReadonlyArray<FieldingPosition> = Rec.values(
  FieldingPosition.enums,
)

/** Whether a position is other than pitcher. */
const isNotPitcherPosition = (position: FieldingPosition): boolean =>
  position !== FieldingPosition.enums.Pitcher

/** The eight positions other than pitcher (design section 7.8). */
export const nonPitcherPositions = Arr.filter(
  fieldingPositions, isNotPitcherPosition,
)

/** The facts that determine the section 7.8 lineup relations. */
interface LineupRelations {
  readonly slots: ReadonlyArray<PlayerId>
  readonly pitcher: PlayerId
  readonly otherFielders: ReadonlyArray<PlayerId>
  readonly designatedHitterSlot: Option.Option<number>
}

/** The relations of a card with no designated hitter: B = F. */
const withoutDesignatedHitter = (
  { slots, pitcher, otherFielders }: LineupRelations,
): ReadonlyArray<Relation> => [
  [
    IllegalLineupReason.enums.BattersAreNotFielders,
    !sameSet(slots, Arr.prepend(otherFielders, pitcher)),
  ],
]

/**
 * The relations of a card whose designated hitter D bats in `slot`, with
 * P the pitcher: D fields at no position but pitcher; P bats in no slot
 * but D's; B minus D equals F minus P (OBR rule 5.11(a) and (b)).
 */
const withDesignatedHitter =
  ({ slots, pitcher, otherFielders }: LineupRelations) =>
  (slot: number): ReadonlyArray<Relation> => {
    const isOtherSlot = (_: PlayerId, index: number) => index !== slot - 1
    const otherBatters = Arr.filter(slots, isOtherSlot)
    const designated = Arr.get(slots, slot - 1)
    const fieldsElsewhere = (id: PlayerId) => Arr.contains(otherFielders, id)
    return [
      [
        IllegalLineupReason.enums.DesignatedHitterFields,
        Option.exists(designated, fieldsElsewhere),
      ],
      [
        IllegalLineupReason.enums.PitcherBats,
        Arr.contains(otherBatters, pitcher),
      ],
      [
        IllegalLineupReason.enums.BattingAndFieldingDiffer,
        !sameSet(otherBatters, otherFielders),
      ],
    ]
  }

/**
 * Every relation of a card in the order of `IllegalLineupReason`: nine
 * different batters, then the relations of its kind of lineup.
 */
const relationsOf = (lineup: LineupRelations): ReadonlyArray<Relation> => [
  [
    IllegalLineupReason.enums.DuplicateBatter,
    repeats(lineup.slots),
  ],
  ...Option.match(lineup.designatedHitterSlot, {
    onNone: () => withoutDesignatedHitter(lineup),
    onSome: withDesignatedHitter(lineup),
  }),
]

/** Whether a relation is broken. */
const isBroken = ([, broken]: Relation): boolean => broken

/** The reason of a relation. */
const reasonOf = ([reason]: Relation): IllegalLineupReason => reason

/** The first broken relation of a complete defense (design section 7.8). */
export const lineupRelationFault = (
  lineup: LineupRelations,
): Option.Option<IllegalLineupReason> =>
  pipe(relationsOf(lineup), Arr.findFirst(isBroken), Option.map(reasonOf))

/** The first relation a card breaks, if any (design section 7.8). */
export const lineupFault = (
  lineup: Lineup,
): Option.Option<IllegalLineupReason> =>
  lineupRelationFault({
    slots: Arr.map(lineup.slots, (player) => player.id),
    pitcher: lineup.fielders[FieldingPosition.enums.Pitcher].id,
    otherFielders: Arr.map(
      nonPitcherPositions, (position) => lineup.fielders[position].id,
    ),
    designatedHitterSlot: lineup.designatedHitterSlot,
  })
/** The refusal of a team's card for a reason. */
const refusalOf =
  (team: Team) =>
  (reason: IllegalLineupReason): IllegalLineupCard =>
    new IllegalLineupCard({ team, reason })

/** The fault of one team's card, with the team. */
const faultOf =
  (setup: GameSetup) =>
  (team: Team): Option.Option<IllegalLineupCard> =>
    Option.map(lineupFault(setup.lineups[team]), refusalOf(team))

/**
 * Checks both starting lineup cards (design section 7.8; claim R10). It
 * succeeds with the setup exactly when both cards meet the relations,
 * and otherwise fails with one broken relation: the visitors' card
 * before the home card, and on one card the first reason in the order
 * of `IllegalLineupReason` (coordinator ruling 5).
 */
export const checkLineupCards = (
  setup: GameSetup,
): Result.Result<GameSetup, IllegalLineupCard> =>
  Option.match(Arr.findFirst(teamOrder, faultOf(setup)), {
    onNone: () => Result.succeed(setup),
    onSome: Result.fail,
  })
