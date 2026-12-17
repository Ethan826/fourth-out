/**
 * The setup of a game: the two teams, the rules profile and each team's
 * starting lineup card (design section 7.8), with the vocabularies of
 * the game this tranche needs (design section 9).
 */
import { Result, Schema } from "effect"
import { Player } from "./players.ts"
import { FieldingPosition } from "./positions.ts"
import { strictParsing } from "./strict.ts"

/** A game's randomly assigned, nonempty identifier (design section 5.2). */
export const GameId = Schema.NonEmptyString.pipe(Schema.brand("GameId"))

/** The persistent identity of a game across devices (design section 11.3). */
export type GameId = typeof GameId.Type

/** The two teams, named so that neither is the plate (section 9). */
export const Team = Schema.Enum({
  VisitingTeam: "visitingTeam",
  HomeTeam: "homeTeam",
})

/**
 * The halves of an inning (design section 9): the visitors bat in the
 * top half and the home team in the bottom (design section 8.1).
 */
export const Half = Schema.Enum({ Top: "top", Bottom: "bottom" })

/** The rules a game is played under; one profile now (ruling 12). */
export const RulesProfile = Schema.Enum({
  MlbRegularSeason: "mlbRegularSeason",
})

/** The rules profile a setup names. */
export type RulesProfile = typeof RulesProfile.Type

/** The scorer's stated reason for calling a game (design section 9). */
export const CallReason = Schema.Enum({
  Weather: "weather",
  Darkness: "darkness",
  Curfew: "curfew",
  Other: "other",
})

/** The stated reason a game was called. */
export type CallReason = typeof CallReason.Type

/**
 * Why a lineup card is illegal, in the order the check reports them
 * (design sections 7.8 and 9). `positionUnfilled` is gone: a card has a
 * player at every position by its type (coordinator ruling 3).
 */
export const IllegalLineupReason = Schema.Enum({
  DuplicateBatter: "duplicateBatter",
  BattersAreNotFielders: "battersAreNotFielders",
  DesignatedHitterFields: "designatedHitterFields",
  PitcherBats: "pitcherBats",
  BattingAndFieldingDiffer: "battingAndFieldingDiffer",
})

/** The last batting slot (design section 7.8). */
const lastSlot = 9

/** `visitingTeam` or `homeTeam`. */
export type Team = typeof Team.Type

/** `top` or `bottom`. */
export type Half = typeof Half.Type

/** One reason a lineup card is illegal. */
export type IllegalLineupReason = typeof IllegalLineupReason.Type

/**
 * A batting slot: a whole number from 1 to 9 (coordinator ruling 3). The
 * brand holds the bound in the type: a value comes only from a decoder or
 * from the checked constructor `BattingSlot.makeOption`, which gives none
 * outside 1 to 9 (review mxq6fkan-how1ag, F2).
 */
export const BattingSlot = Schema.Int.check(
  Schema.isBetween({ minimum: 1, maximum: lastSlot }),
).pipe(Schema.brand("BattingSlot"))

/** A batting slot, 1 to 9. */
export type BattingSlot = typeof BattingSlot.Type

/**
 * The batting order: exactly nine players, slot 1 first (design section
 * 7.8; coordinator ruling 3).
 */
export const BattingOrder = Schema.Tuple([
  Player, Player, Player, Player, Player, Player, Player, Player, Player,
])

/** A starting lineup card (design section 7.8). */
export const Lineup = Schema.Struct({
  /** The nine starting batters, in batting order from slot 1. */
  slots: BattingOrder,
  /**
   * The starting player at each of the nine fielding positions. A player may
   * also appear in the batting order.
   */
  fielders: Schema.Record(FieldingPosition, Player),
  /**
   * The starting DH's batting slot, or none if the team does not use a DH. The
   * design's designated hitter field is named `designatedHitterSlot` because
   * `designatedHitter` already names a substitution role (design section 9).
   */
  designatedHitterSlot: Schema.OptionFromOptionalKey(BattingSlot),
})

/** A starting lineup card. */
export type Lineup = typeof Lineup.Type

/**
 * A team's identifier, a nonempty string (design section 7.8), branded so
 * that only a decoder or `TeamId.makeOption` makes one (review
 * mxq6fkan-how1ag, F2).
 */
export const TeamId = Schema.NonEmptyString.pipe(Schema.brand("TeamId"))

/**
 * A team's name as written, nonempty (design section 7.8), branded as
 * {@link TeamId} is.
 */
export const TeamName = Schema.NonEmptyString.pipe(Schema.brand("TeamName"))

/** The information that names a team (design section 7.8). */
export const TeamInfo = Schema.Struct({
  /** The team's nonempty identifier. */
  id: TeamId,
  /** The team's nonempty name as written. */
  name: TeamName,
})

/** The setup of a game (design section 7.8). */
export const GameSetup = Schema.Struct({
  /** The rules profile selected for the game. */
  rulesProfile: RulesProfile,
  /** The visiting and home team information, keyed by side. */
  teams: Schema.Record(Team, TeamInfo),
  /** The starting lineup card for each side, keyed by team. */
  lineups: Schema.Record(Team, Lineup),
})

/** The setup of a game. */
export type GameSetup = typeof GameSetup.Type

/** The encoded form of a game's setup. */
export type EncodedGameSetup = typeof GameSetup.Encoded

/** The strict decoder of {@link GameSetup}. */
const decodeSetup = Schema.decodeUnknownResult(GameSetup, strictParsing)

/** The strict encoder of {@link GameSetup}. */
const encodeSetup = Schema.encodeResult(GameSetup, strictParsing)

/**
 * Decodes a setup strictly (coordinator ruling F5): an unknown key at any
 * depth is an error, and nothing is filled in, trimmed or dropped. The
 * promise covers plain data as JSON can express it, as `strictParsing`
 * states (coordinator ruling R3); an array's extra property, a
 * nonenumerable or symbol key, a getter and a class instance are outside
 * it.
 */
export const decodeGameSetup = (
  input: unknown,
): Result.Result<GameSetup, Schema.SchemaError> => decodeSetup(input)

/** Encodes a setup strictly; the inverse of {@link decodeGameSetup}. */
export const encodeGameSetup = (
  setup: GameSetup,
): Result.Result<EncodedGameSetup, Schema.SchemaError> => encodeSetup(setup)
