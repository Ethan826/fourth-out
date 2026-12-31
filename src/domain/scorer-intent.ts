import { Schema, type Array as Arr, type Option } from "effect"
import type { ClickAnswers, ClickEntry, PlayClick } from "./click-play.ts"
import type { RecordIntent } from "./decisions.ts"
import type { UmpireCount } from "./divergence.ts"
import type { GameEvent } from "./events.ts"
import type { GameSetup } from "./game.ts"
import type { Content, EntryId } from "./ledger.ts"
import type { RunnerButton } from "./on-pitch.ts"
import type { TypedPitch } from "./pitch-act.ts"
import type { KeptPitchOutcome } from "./result-menu.ts"

/**
 * Actions that can propose one ledger entry under event model sections 8.10
 * and 8.14 to 8.19. An intent can name an entry absent from the ledger.
 */
export const ScorerIntentKind = Schema.Enum({
  Pitch: "intentPitch",
  Click: "intentClick",
  MistypedLastPitch: "intentMistypedLastPitch",
  AtBatWentOn: "intentAtBatWentOn",
  KeptAtPlate: "intentKeptAtPlate",
  ChangeResult: "intentChangeResult",
  JoinOnPitch: "intentJoinOnPitch",
  Record: "intentRecord",
  Correct: "intentCorrect",
  ReplaceAtBatEnd: "intentReplaceAtBatEnd",
  Retract: "intentRetract",
  Undo: "intentUndo",
})

type IntentKinds = typeof ScorerIntentKind.enums

/** The scorer's action before a decision assigns its ledger identity. */
export type ScorerIntent =
  | {
    readonly _tag: IntentKinds["Pitch"]
    /** The typed pitch, before any continuation mark or automatic result. */
    readonly pitch: TypedPitch
    /** The umpire's count, if supplied for a continued at-bat. */
    readonly umpireCount: Option.Option<UmpireCount>
  }
  | {
    readonly _tag: IntentKinds["Click"]
    /** The selected play button and its clicked fielders, if any. */
    readonly click: PlayClick
    /** The selected destinations of the batter and runners. */
    readonly entry: ClickEntry
    /** Facts supplied so far, with unanswered facts absent. */
    readonly answers: ClickAnswers
  }
  | {
    readonly _tag: IntentKinds["MistypedLastPitch"]
    /** The result act whose final pitch and automatic result are removed. */
    readonly named: EntryId
  }
  | {
    readonly _tag: IntentKinds["AtBatWentOn"]
    /** The result act whose at-bat continued after the recorded pitch. */
    readonly named: EntryId
  }
  | {
    readonly _tag: IntentKinds["KeptAtPlate"]
    /** The hit-batter act to revise when the batter stayed at the plate. */
    readonly named: EntryId
    /** The ball or called strike to use if a replacement pitch is needed. */
    readonly outcome: KeptPitchOutcome
    /** The umpire's count if supplied for the replacement pitch. */
    readonly umpireCount: Option.Option<UmpireCount>
  }
  | {
    readonly _tag: IntentKinds["ChangeResult"]
    /** The result act to rebuild from its plain batter result. */
    readonly named: EntryId
    /** The runner button, or none to change only the batter result. */
    readonly button: Option.Option<RunnerButton>
    /** The desired destinations on the revised play. */
    readonly entry: ClickEntry
    /** Facts supplied so far for the revised play. */
    readonly answers: ClickAnswers
  }
  | {
    readonly _tag: IntentKinds["JoinOnPitch"]
    /** The result act to join with a runner play on the same pitch. */
    readonly named: EntryId
    /** The runner button for the play being joined. */
    readonly button: RunnerButton
    /** The desired destinations on the combined play. */
    readonly entry: ClickEntry
    /** Facts supplied so far for the combined play. */
    readonly answers: ClickAnswers
  }
  | {
    readonly _tag: IntentKinds["Record"]
    /** The typed events and their placement at an entry boundary. */
    readonly record: RecordIntent
  }
  | {
    readonly _tag: IntentKinds["Correct"]
    /** The original act or version identifying the subject to correct. */
    readonly named: EntryId
    /** The complete replacement setup or nonempty record content. */
    readonly replacement: Content<GameSetup, GameEvent>
  }
  | {
    readonly _tag: IntentKinds["ReplaceAtBatEnd"]
    /** The act that ended the older at-bat. */
    readonly named: EntryId
    /** The nonempty replacement events, which must end that at-bat. */
    readonly events: Arr.NonEmptyReadonlyArray<GameEvent>
  }
  | {
    readonly _tag: IntentKinds["Retract"]
    /** The specific ledger act to take out of force. */
    readonly named: EntryId
  }
  | { readonly _tag: IntentKinds["Undo"] }

/** The three possible answers before an act is saved. */
export const ScorerAnswerKind = Schema.Enum({
  Question: "scorerQuestion",
  Refusal: "scorerRefusal",
  Proposal: "scorerProposal",
})
