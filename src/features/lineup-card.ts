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
import type { Player, PlayerId } from "../domain/players.ts"
import {
  FieldingPosition,
} from "../domain/positions.ts"

/**
 * A lineup card that breaks a relation of design section 7.8: the team
 * and the first broken relation in the order of `IllegalLineupReason`.
 * T06 adds the entry identifiers of `IllegalLineup` (coordinator ruling 5).
 */
export class IllegalLineupCard extends Data.TaggedError("IllegalLineupCard")<{
  readonly team: Team
  readonly reason: IllegalLineupReason
}> {}

/** A relation of the card, and whether it is broken. */
type Relation = readonly [IllegalLineupReason, boolean]

/** The teams in the order their cards are checked: visitors first (ruling 5). */
const teamOrder: ReadonlyArray<Team> = [
  Team.enums.VisitingTeam,
  Team.enums.HomeTeam,
]

/** A player's identifier; players are compared by it alone (claim V2). */
const idOf = (player: Player): PlayerId => player.id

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

/** The nine positions, read from the vocabulary rather than a card. */
const positions: ReadonlyArray<FieldingPosition> = Rec.values(
  FieldingPosition.enums,
)

/** Whether a position is other than pitcher. */
const isNotPitcherPosition = (position: FieldingPosition): boolean =>
  position !== FieldingPosition.enums.Pitcher

/**
 * The players at some positions of a card, read by those keys alone, so
 * an undeclared key on the card is ignored (coordinator ruling R6).
 */
const playersAt = (
  lineup: Lineup,
  at: ReadonlyArray<FieldingPosition>,
): ReadonlyArray<PlayerId> =>
  Arr.map(at, (position) => lineup.fielders[position].id)

/** The players at the nine positions. */
const fielderIds = (lineup: Lineup): ReadonlyArray<PlayerId> =>
  playersAt(lineup, positions)

/** The players at every position but pitcher. */
const nonPitcherIds = (lineup: Lineup): ReadonlyArray<PlayerId> =>
  playersAt(lineup, Arr.filter(positions, isNotPitcherPosition))

/** The relations of a card with no designated hitter: B = F. */
const withoutDesignatedHitter = (lineup: Lineup): ReadonlyArray<Relation> => [
  [
    IllegalLineupReason.enums.BattersAreNotFielders,
    !sameSet(Arr.map(lineup.slots, idOf), fielderIds(lineup)),
  ],
]

/**
 * The relations of a card whose designated hitter D bats in `slot`, with
 * P the pitcher: D fields at no position but pitcher; P bats in no slot
 * but D's; B minus D equals F minus P (OBR rule 5.11(a) and (b)).
 */
const withDesignatedHitter =
  (lineup: Lineup) =>
  (slot: number): ReadonlyArray<Relation> => {
    const pitcher = lineup.fielders[FieldingPosition.enums.Pitcher].id
    const isOtherSlot = (_: Player, index: number) => index !== slot - 1
    const otherBatters = Arr.map(Arr.filter(lineup.slots, isOtherSlot), idOf)
    const designated = Option.map(Arr.get(lineup.slots, slot - 1), idOf)
    const fieldsElsewhere = (id: PlayerId) =>
      Arr.contains(nonPitcherIds(lineup), id)
    const isNotPitcher = (id: PlayerId) => id !== pitcher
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
        !sameSet(otherBatters, Arr.filter(fielderIds(lineup), isNotPitcher)),
      ],
    ]
  }

/**
 * Every relation of a card in the order of `IllegalLineupReason`: nine
 * different batters, then the relations of its kind of lineup.
 */
const relationsOf = (lineup: Lineup): ReadonlyArray<Relation> => [
  [
    IllegalLineupReason.enums.DuplicateBatter,
    repeats(Arr.map(lineup.slots, idOf)),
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

/** The first relation a card breaks, if any (design section 7.8). */
export const lineupFault = (
  lineup: Lineup,
): Option.Option<IllegalLineupReason> =>
  pipe(relationsOf(lineup), Arr.findFirst(isBroken), Option.map(reasonOf))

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
