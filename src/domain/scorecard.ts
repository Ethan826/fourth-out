import { Schema, type HashMap, type Option } from "effect"
import type { EventRef } from "./effective.ts"
import type { GameEvent } from "./events.ts"
import type { Half, Team } from "./game.ts"
import type { PlayerId, PlayerName } from "./players.ts"
import type { FieldingPosition } from "./positions.ts"
import type { ReplayOutcome, ReplayResult } from "./replay.ts"
import type { Resolution } from "./resolution.ts"

/** The elements of the linear scorecard in game order (rules 1 to 9). */
export const CardElementKind = Schema.Enum({
  Half: "cardHalf",
  Row: "cardRow",
  Note: "cardNote",
})

/** How a linear scorecard row ended (rules 4, 6 and 9). */
export const RowEnding = Schema.Enum({
  Completed: "rowCompleted",
  CutShort: "rowCutShort",
  Open: "rowOpen",
  Unknown: "rowUnknown",
})

/** Whether replay could apply the event (rules 7 to 9). */
export const CardStanding = Schema.Enum({
  Applied: "cardApplied",
  Refused: "cardRefused",
  Unchecked: "cardUnchecked",
})

/** Whether a substitution replaced a player or moved the same player. */
export const CardChangeKind = Schema.Enum({
  Entered: "cardEntered",
  Moved: "cardMoved",
})

/** One half-inning, as known from replay. */
export interface CardHalf {
  /** Inning number, starting at 1. */
  readonly inning: number
  /** Which side bats in this half. */
  readonly half: Half
}

/** The prior assignment affected by an applied substitution. */
export type CardChange =
  | {
      readonly _tag: typeof CardChangeKind.enums.Entered
      /** The replaced player, or none when the mound was vacant. */
      readonly outgoing: Option.Option<PlayerId>
    }
  | {
      readonly _tag: typeof CardChangeKind.enums.Moved
      /** The player's former position, or none when he did not field. */
      readonly from: Option.Option<FieldingPosition>
    }

/** The failure that prevented replay from reaching an event. */
export type CardStop<SetupRefusal> =
  | {
      readonly _tag: typeof ReplayResult.enums.SetupRefused
      /** The refusal of the effective setup. */
      readonly refusal: SetupRefusal
    }
  | {
      readonly _tag: typeof ReplayOutcome.enums.Refused
      /** The exact reference of the first event replay refused. */
      readonly ref: EventRef
    }

/** An effective event and the facts replay can supply about it. */
export interface CardEvent<SetupRefusal, Refusal> {
  /** The original record, version in force, and item within that version. */
  readonly ref: EventRef
  /** The event as recorded, including any divergence mark. */
  readonly event: GameEvent
  /** The result of replay at this event. */
  readonly standing:
    | {
        readonly _tag: typeof CardStanding.enums.Applied
        /** Out numbers within the half, empty when no out was made. */
        readonly outs: ReadonlyArray<number>
        /** The score in runs after the event, if it changed. */
        readonly score: Option.Option<Readonly<Record<Team, number>>>
        /** Replay's resolution, present only for a play. */
        readonly resolution: Option.Option<Resolution>
        /** Who was replaced or moved, present only for a substitution. */
        readonly change: Option.Option<CardChange>
      }
    | {
        readonly _tag: typeof CardStanding.enums.Refused
        /** The step's reason for refusing this event. */
        readonly refusal: Refusal
      }
    | {
        readonly _tag: typeof CardStanding.enums.Unchecked
        /** The earlier failure that stopped replay. */
        readonly stoppedBy: CardStop<SetupRefusal>
      }
}

/** Pitches and throws up to the next event in the same row. */
export interface CardLine<SetupRefusal, Refusal> {
  /** The pitches and pickoff throws in order, empty if none preceded it. */
  readonly pitches: ReadonlyArray<CardEvent<SetupRefusal, Refusal>>
  /** The event after the pitches, or none on the last line of held pitches. */
  readonly event: Option.Option<CardEvent<SetupRefusal, Refusal>>
}

/** A trip to the plate, grouped by rules 1, 2, 4, 6 and 9. */
export interface CardRow<SetupRefusal, Refusal> {
  readonly _tag: typeof CardElementKind.enums.Row
  /** The batter when the row opened, or none when no batter was known. */
  readonly batter: Option.Option<PlayerId>
  /** The half in which the row opened, or none when no half was known. */
  readonly half: Option.Option<CardHalf>
  /** The row's lines in order, empty for an at-bat awaiting its first event. */
  readonly lines: ReadonlyArray<CardLine<SetupRefusal, Refusal>>
  /** How the row ended, including open when the game awaits the next event. */
  readonly ending: typeof RowEnding.Type
}

/** A half heading, a trip to the plate or a note outside an at-bat. */
export type CardElement<SetupRefusal, Refusal> =
  | (CardHalf & { readonly _tag: typeof CardElementKind.enums.Half })
  | CardRow<SetupRefusal, Refusal>
  | {
      readonly _tag: typeof CardElementKind.enums.Note
      /** The one event outside an at-bat. */
      readonly event: CardEvent<SetupRefusal, Refusal>
    }

/** The linear scorecard of an effective game, including refused games. */
export interface ScorecardOf<SetupRefusal, Refusal> {
  /** Half headings, rows and notes in the order they belong on the card. */
  readonly elements: ReadonlyArray<CardElement<SetupRefusal, Refusal>>
  /** The latest effective name of each player named by a lineup or change. */
  readonly names: HashMap.HashMap<PlayerId, typeof PlayerName.Type>
  /** The setup refusal, or none when replay could start. */
  readonly setupRefusal: Option.Option<SetupRefusal>
}
