/**
 * Everything a scorer can record: the game's events (design sections 7.1
 * to 7.5, 7.8 and 7.9), as one union tagged by `GameEventKind`, with its
 * strict decoder and encoder (coordinator ruling F5).
 */
import { Option, Result, Schema } from "effect"
import { Base } from "./bases.ts"
import { PitchDivergence, SubstitutionDivergence } from "./divergence.ts"
import { BattingSlot, CallReason, Team } from "./game.ts"
import {
  observedCountFields,
  pickoffThrowFields,
  pitchFields,
} from "./pitch.ts"
import { batterPlayFields, runnerPlayFields } from "./play-records.ts"
import { Player, PlayerId } from "./players.ts"
import { PitcherRole, SubstitutionRole } from "./positions.ts"
import { strictParsing } from "./strict.ts"

/** The kinds of game event, design sections 7.1 and 9. */
export const GameEventKind = Schema.Enum({
  Pitch: "pitch",
  PickoffThrow: "pickoffThrow",
  RunnerPlay: "runnerPlay",
  BatterPlay: "batterPlay",
  Substitution: "substitution",
  ObservedCount: "observedCount",
  ResponsibilityOverride: "responsibilityOverride",
  GameCalled: "gameCalled",
  PlacedRunner: "placedRunner",
  Comment: "comment",
  BattingOrderAdjustment: "battingOrderAdjustment",
})

/** The tag of a recorded game event. */
export type GameEventKind = typeof GameEventKind.Type

/** One pitch (design section 7.2). */
export const Pitch = Schema.TaggedStruct(GameEventKind.enums.Pitch, {
  ...pitchFields,
  /**
   * The mark of a pitch thrown after ball four or strike three, with the
   * count the umpire held, or none for a pitch the rules expect (T06g
   * ruling 2). The key is left out when there is none.
   */
  divergence: Schema.OptionFromOptionalKey(PitchDivergence),
})

/** A throw to a base with no play recorded on it (design section 7.3). */
export const PickoffThrow = Schema.TaggedStruct(
  GameEventKind.enums.PickoffThrow,
  pickoffThrowFields,
)

/** A play that does not involve the batter (design section 7.4). */
export const RunnerPlay = Schema.TaggedStruct(
  GameEventKind.enums.RunnerPlay,
  runnerPlayFields,
)

/** The batter's result, the normalized play record (section 7.5). */
export const BatterPlay = Schema.TaggedStruct(
  GameEventKind.enums.BatterPlay,
  batterPlayFields,
)

/** Whether a substitution's role lets it state no batting slot. */
const mayOmitSlot = Schema.is(PitcherRole)

/**
 * Whether a substitution states a slot, or needs none: only a fielder at
 * pitcher may leave the slot out (coordinator ruling F3).
 */
const slotStatedOrNotNeeded = (substitution: {
  readonly slot: Option.Option<number>
  readonly role: SubstitutionRole
}) => Option.isSome(substitution.slot) || mayOmitSlot(substitution.role)

/** The path and message of a substitution that leaves its slot out. */
const missingSlot = { path: ["slot"], issue: "a batting slot is required" }

/**
 * A player entering the game or moving within a lineup (design section 7.8).
 * The brand holds the slot rule in the type (review mxq72spc-54wzcz, F2). A
 * decoder or the checked constructor `Substitution.makeOption` enforces it.
 * The constructor returns none if a required slot is missing. Values from
 * either encode. A spread copy can keep the brand and drop a required slot,
 * which the encoder refuses.
 */
export const Substitution = Schema.TaggedStruct(
  GameEventKind.enums.Substitution,
  {
    /** The team whose lineup changes. */
    team: Team,
    /** The player entering the game or changing assignments. */
    player: Player,
    /**
     * The new batting slot from 1 to 9, absent only for a fielder assigned to
     * pitch (coordinator ruling F3).
     */
    slot: Schema.OptionFromOptionalKey(BattingSlot),
    /** The fielding, designated hitter or pinch role given to the player. */
    role: SubstitutionRole,
    /**
     * The mark of a player who had left the game and came back in, or none
     * for a substitution the rules allow (T06g ruling 2). The key is left
     * out when there is none.
     */
    divergence: Schema.OptionFromOptionalKey(SubstitutionDivergence),
  },
)
  .check(
    Schema.makeFilter((substitution) =>
      slotStatedOrNotNeeded(substitution) ? undefined : missingSlot,
    ),
  )
  .pipe(Schema.brand("Substitution"))

/** A count the scorer saw without its pitches (design section 7.9). */
export const ObservedCount = Schema.TaggedStruct(
  GameEventKind.enums.ObservedCount,
  observedCountFields,
)

/**
 * Changes the pitching charge for a runner, Retrosheet `presadj` (design
 * section 7.9).
 */
export const ResponsibilityOverride = Schema.TaggedStruct(
  GameEventKind.enums.ResponsibilityOverride,
  {
    /**
     * The base currently occupied by the runner whose pitching charge changes.
     */
    base: Base,
    /**
     * The pitcher now charged with the runner. The design's pitcher field is
     * named `responsiblePitcher` because `pitcher` already names a fielding
     * position (design section 9).
     */
    responsiblePitcher: PlayerId
  },
)

/** A call to end the game early (design section 7.9). */
export const GameCalled = Schema.TaggedStruct(GameEventKind.enums.GameCalled, {
  /** The scorer's reason for calling the game early. */
  reason: CallReason,
})

/** A free-text note at a place in the game. */
export const Comment = Schema.TaggedStruct(GameEventKind.enums.Comment, {
  /**
   * The scorer's free text, which may be empty or span multiple lines (design
   * section 7.9).
   */
  text: Schema.String,
})

/**
 * Reserved: batting out of turn. It has its tag and nothing else
 * (design section 7.1; coordinator ruling F3).
 */
export const BattingOrderAdjustment = Schema.TaggedStruct(
  GameEventKind.enums.BattingOrderAdjustment,
  {},
)

/**
 * The scorer's choice of a replacement for the default extra-inning runner.
 */
export const PlacedRunner = Schema.TaggedStruct(
  GameEventKind.enums.PlacedRunner,
  {
    /**
     * The chosen replacement runner, from the slot before the pitcher (OBR
     * rule 7.01(b)(2)(B)).
     */
    player: PlayerId
  },
)

/** A game event (design section 7.1 and OBR rule 7.01(b)(2)(B)). */
export const GameEvent = Schema.Union([
  Pitch,
  PickoffThrow,
  RunnerPlay,
  BatterPlay,
  Substitution,
  ObservedCount,
  ResponsibilityOverride,
  GameCalled,
  PlacedRunner,
  Comment,
  BattingOrderAdjustment,
])

/** A game event. */
export type GameEvent = typeof GameEvent.Type

/** The encoded form of a game event. */
export type EncodedGameEvent = typeof GameEvent.Encoded

/** The strict decoder of {@link GameEvent}. */
const decodeEvent = Schema.decodeUnknownResult(GameEvent, strictParsing)

/** The strict encoder of {@link GameEvent}. */
const encodeEvent = Schema.encodeResult(GameEvent, strictParsing)

/**
 * Decodes an event strictly (coordinator ruling F5): an unknown key at any
 * depth is an error, and nothing is filled in, trimmed or dropped. The
 * promise covers plain data as JSON can express it, as `strictParsing`
 * states (coordinator ruling R3); an array's extra property, a
 * nonenumerable or symbol key, a getter and a class instance are outside
 * it.
 */
export const decodeGameEvent = (
  input: unknown,
): Result.Result<GameEvent, Schema.SchemaError> => decodeEvent(input)

/** Encodes an event strictly; the inverse of {@link decodeGameEvent}. */
export const encodeGameEvent = (
  event: GameEvent,
): Result.Result<EncodedGameEvent, Schema.SchemaError> => encodeEvent(event)
