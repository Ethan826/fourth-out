/**
 * Everything a scorer can record: the game's events (design sections 7.1
 * to 7.5, 7.8 and 7.9), as one union tagged by `GameEventKind`, with its
 * strict decoder and encoder (coordinator ruling F5).
 */
import { Option, Result, Schema } from "effect"
import { Base } from "./bases.ts"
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
export const Pitch = Schema.TaggedStruct(GameEventKind.enums.Pitch, pitchFields)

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
 * A player enters the game, or moves (design section 7.8): the team, the
 * player, the batting slot, absent only for a fielder at pitcher, and
 * the role (coordinator ruling F3). The brand holds the slot rule in the
 * type (review mxq72spc-54wzcz, F2): a value comes from a decoder or
 * from the checked constructor `Substitution.makeOption`, which gives none
 * for a substitution that leaves out a slot it needs, so its
 * results always encode. A spread copy of a substitution keeps the brand, so
 * the type cannot refuse a copy that drops its slot; the encoder does.
 */
export const Substitution = Schema.TaggedStruct(
  GameEventKind.enums.Substitution,
  {
    team: Team,
    player: Player,
    slot: Schema.OptionFromOptionalKey(BattingSlot),
    role: SubstitutionRole,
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
 * The pitcher charged with the runner on `base`, Retrosheet `presadj`
 * (design section 7.9). The design's `pitcher` is named
 * `responsiblePitcher`, since `pitcher` is a value of `FieldingPosition`
 * (one string, one meaning, design section 9).
 */
export const ResponsibilityOverride = Schema.TaggedStruct(
  GameEventKind.enums.ResponsibilityOverride,
  { base: Base, responsiblePitcher: PlayerId },
)

/** The game ends early, with its reason (design section 7.9). */
export const GameCalled = Schema.TaggedStruct(GameEventKind.enums.GameCalled, {
  reason: CallReason,
})

/** Free text at a place in the game, any text, empty or many lines (7.9). */
export const Comment = Schema.TaggedStruct(GameEventKind.enums.Comment, {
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

/** Choose the runner in the slot before the pitcher (OBR 7.01(b)(2)(B)). */
export const PlacedRunner = Schema.TaggedStruct(
  GameEventKind.enums.PlacedRunner,
  { player: PlayerId },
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
