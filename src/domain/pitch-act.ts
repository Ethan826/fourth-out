import { Schema } from "effect"
import type { UmpireCount } from "./divergence.ts"
import type { EffectiveEvent } from "./effective.ts"
import type { BatterPlay, Pitch } from "./events.ts"

/** The outcomes of checking a typed pitch and any automatic result. */
export const PitchActKind = Schema.Enum({
  Refused: "pitchActRefused",
  UmpireCount: "pitchActUmpireCountQuestion",
  Ready: "pitchActReady",
})

/** A typed pitch before any continuation mark has been added. */
export type TypedPitch = Omit<typeof Pitch.Type, "divergence">

/** The checked decision for a typed pitch, in scoring order. */
export type PitchActResult<Refusal> =
  | {
    readonly _tag: typeof PitchActKind.enums.Refused
    /** The step's first refusal, with its original event reference. */
    readonly refusal: Refusal
  }
  | {
    readonly _tag: typeof PitchActKind.enums.UmpireCount
    /** The count to offer before the pitch that went on. */
    readonly offered: UmpireCount
  }
  | {
    readonly _tag: typeof PitchActKind.enums.Ready
    /** The checked pitch, followed by its result at the next item if any. */
    readonly events:
      | readonly [EffectiveEvent<typeof Pitch.Type>]
      | readonly [
        EffectiveEvent<typeof Pitch.Type>,
        EffectiveEvent<typeof BatterPlay.Type>,
      ]
  }
