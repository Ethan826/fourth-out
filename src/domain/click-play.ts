import { Schema } from "effect"
import type { HashMap, Option } from "effect"
import type { RunnerOrigin } from "./bases.ts"
import type { ClickButton } from "./click-button.ts"
import type { UmpireCount } from "./divergence.ts"
import type { EffectiveEvent } from "./effective.ts"
import type { BatterPlay, Pitch, RunnerPlay } from "./events.ts"
import type { LikelyEntry } from "./likely-results.ts"
import type { FieldingPosition } from "./positions.ts"

/** A play button and the fielders clicked in handling order. */
export interface PlayClick {
  /** The button selected by the scorer. */
  readonly button: ClickButton
  /** Positions in click order, possibly empty or repeated. */
  readonly fielders: ReadonlyArray<FieldingPosition>
}

/** Where the destinations and the order of outs came from. */
export const ClickEntryKind = Schema.Enum({
  Table: "clickTableEntry",
  HandSet: "clickHandSetEntry",
})

/** Table destinations or scorer-set destinations, with their out order. */
export type ClickEntry = LikelyEntry & (
  | { readonly _tag: typeof ClickEntryKind.enums.Table }
  | { readonly _tag: typeof ClickEntryKind.enums.HandSet }
)

/** Answers for one participant, read only when the play asks for them. */
export interface ParticipantAnswers {
  /** Fielders who made the out, in handling order. Empty is unanswered. */
  readonly outFielders: Option.Option<ReadonlyArray<FieldingPosition>>
  /** Fielders on the error in handling order, the last charged with it. */
  readonly errorFielders: Option.Option<ReadonlyArray<FieldingPosition>>
  /** Whether the force still held or the batter was out before first. */
  readonly forceHeld: Option.Option<boolean>
}

/** The scorer's optional answers to questions about a click. */
export interface ClickAnswers {
  /** The umpire's count, read only if an added pitch needs it. */
  readonly umpireCount: Option.Option<UmpireCount>
  /** The selected short-count fix, read only when the step offers it. */
  readonly shortCount: Option.Option<ShortCountFix>
  /** Fielders on the main error, the last charged with it. */
  readonly mainError: Option.Option<ReadonlyArray<FieldingPosition>>
  /** Supplied answers keyed by each participant's starting origin. */
  readonly byOrigin: Option.Option<
    HashMap.HashMap<RunnerOrigin, ParticipantAnswers>
  >
}

/** Reasons an entry does not fit the button or the current participants. */
export const ClickMisfit = Schema.Enum({
  BatterPlace: "clickBatterPlace",
  RunnerPlaces: "clickRunnerPlaces",
  PartBases: "clickPartBases",
  MainError: "clickDuplicateMainError",
  RepeatedOut: "clickRepeatedOut",
  UnknownOut: "clickUnknownOut",
  MissingOut: "clickMissingOut",
})

/** The possible results of interpreting a click, in priority order. */
export const ClickResultKind = Schema.Enum({
  Misfit: "clickMisfit",
  Refused: "clickRefused",
  ShortCount: "clickShortCount",
  Missing: "clickMissingFacts",
  Force: "clickForceQuestion",
  UmpireCount: "clickUmpireCountQuestion",
  Ready: "clickReady",
})

/** The fixes when a recorded count falls short of a walk or strikeout. */
export const ShortCountFix = Schema.Enum({
  MissedPitch: "clickMissedPitch",
  UmpireLostCount: "clickUmpireLostCount",
})

/** The scorer's choice of how to record the short count. */
export type ShortCountFix = typeof ShortCountFix.Type

/** The fielding facts a scorer can supply after selecting destinations. */
export const ClickFactKind = Schema.Enum({
  MainError: "clickMainError",
  Error: "clickRunnerError",
  Out: "clickRunnerOut",
})

/** A missing fielding fact, keyed by participant for an out or advance. */
export type ClickFact =
  | { readonly _tag: typeof ClickFactKind.enums.MainError }
  | {
    readonly _tag:
      | typeof ClickFactKind.enums.Error
      | typeof ClickFactKind.enums.Out
    /** The participant whose out or error needs fielders. */
    readonly origin: RunnerOrigin
  }

/** An effective batter or runner play ready for the history. */
export type ClickEvent = EffectiveEvent<
  typeof BatterPlay.Type | typeof RunnerPlay.Type
>

/** The decision for an act, with the pitch first when the act adds one. */
export type ClickActResult<Refusal> =
  | Exclude<ClickResult<Refusal>, {
    readonly _tag: typeof ClickResultKind.enums.Ready
  }>
  | {
    readonly _tag: typeof ClickResultKind.enums.UmpireCount
    /** The count to offer before the added pitch. */
    readonly offered: UmpireCount
    /** The participants whose crossings do not count as runs. */
    readonly uncounted: ReadonlyArray<RunnerOrigin>
  }
  | {
    readonly _tag: typeof ClickResultKind.enums.ShortCount
    /** The step's original short-count refusal. */
    readonly refusal: Refusal
    /** Missed pitch first, then the umpire's miscount. */
    readonly fixes: readonly [
      typeof ShortCountFix.enums.MissedPitch,
      typeof ShortCountFix.enums.UmpireLostCount,
    ]
  }
  | {
    readonly _tag: typeof ClickResultKind.enums.Ready
    /** The play alone or a pitch then the play, with consecutive refs. */
    readonly events:
      | readonly [ClickEvent]
      | readonly [EffectiveEvent<typeof Pitch.Type>, ClickEvent]
    /** The participants whose crossings do not count as runs. */
    readonly uncounted: ReadonlyArray<RunnerOrigin>
  }

/** The decision for one entry, parameterized by the step's refusal type. */
export type ClickResult<Refusal> =
  | {
    readonly _tag: typeof ClickResultKind.enums.Misfit
    /** The first way the entry fails to fit the state or button. */
    readonly reason: typeof ClickMisfit.Type
  }
  | {
    readonly _tag: typeof ClickResultKind.enums.Refused
    /** The step's original refusal of the play. */
    readonly refusal: Refusal
  }
  | {
    readonly _tag: typeof ClickResultKind.enums.Missing
    /** All unanswered fielding questions in scoring order. */
    readonly facts: ReadonlyArray<ClickFact>
    /** The participants whose crossings do not count as runs. */
    readonly uncounted: ReadonlyArray<RunnerOrigin>
  }
  | {
    readonly _tag: typeof ClickResultKind.enums.Force
    /** The third out's origin, to ask whether the force still held. */
    readonly origin: RunnerOrigin
  }
  | {
    readonly _tag: typeof ClickResultKind.enums.Ready
    /** The checked effective event with the caller's identifiers. */
    readonly play: ClickEvent
    /** The participants whose crossings do not count as runs. */
    readonly uncounted: ReadonlyArray<RunnerOrigin>
  }
