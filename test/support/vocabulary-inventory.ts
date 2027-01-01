// The inventory of closed vocabularies that claim V1 checks
// (test/domain/vocabularies.test.ts; design section 14; coordinator
// ruling F1): each vocabulary schema, the module that defines it, and
// the schemas supplying any shared members.
import { Record as Rec, type Schema } from "effect"
import {
  Base,
  DestinationKind,
  PlateBase,
  RunnerOrigin,
} from "../../src/domain/bases.ts"
import { RuleDivergence } from "../../src/domain/divergence.ts"
import { ClickButton } from "../../src/domain/click-button.ts"
import { ClickButtonGroup, ClickButtonRefusalKind } from "../../src/domain/click-menu.ts"
import { ClickEntryKind, ClickFactKind, ClickMisfit, ClickResultKind, ShortCountFix } from "../../src/domain/click-play.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { PitchActKind } from "../../src/domain/pitch-act.ts"
import { ResultChoice } from "../../src/domain/result-menu.ts"
import { ExportRecordKind, PitchMarker } from "../../src/domain/export-records.ts"
import { ExportResultKind, LeftOutReason } from "../../src/domain/export.ts"
import { RetrosheetStatus } from "../../src/domain/retrosheet-file.ts"
import { GameFileOperation } from "../../src/domain/game-file-errors.ts"
import { GamesCommandKind } from "../../src/domain/games-command.ts"
import { ReceiveAction, SavedKind } from "../../src/domain/saved-game.ts"
import { HandoffProblem } from "../../src/domain/handoff-problem.ts"
import { PlayButton } from "../../src/domain/likely-results.ts"
import { GameEndReason, GameStatusTag } from "../../src/domain/game-status.ts"
import { ReachedOnTag } from "../../src/domain/state.ts"
import {
  CardChangeKind, CardElementKind, CardStanding, RowEnding,
} from "../../src/domain/scorecard.ts"
import { ReplayOutcome, ReplayResult } from "../../src/domain/replay.ts"
import { RecordPlace } from "../../src/domain/decisions.ts"
import { ScorerAnswerKind, ScorerIntentKind } from "../../src/domain/scorer-intent.ts"
import { DesignatedHitterStatus } from "../../src/domain/designated-hitter.ts"
import {
  CallReason,
  Half,
  IllegalLineupReason,
  RulesProfile,
  Team,
} from "../../src/domain/game.ts"
import {
  EntryKind,
  ReferenceRole,
  RetractionCause,
} from "../../src/domain/ledger.ts"
import {
  CountEffect,
  PendingResult,
  PitchOutcome,
} from "../../src/domain/pitch.ts"
import {
  BattedBallType,
  BatterResult,
  PlayMark,
  RbiMark,
  RunMark,
  RunnerPlayKind,
  RunnerPlayTiming,
  ThirdOutKind,
} from "../../src/domain/plays.ts"
import {
  FieldingPosition,
  SubstitutionRoleTag,
} from "../../src/domain/positions.ts"

type EnumSchema = Schema.Top & {
  readonly enums: Readonly<Record<string, string>>
}

/** A vocabulary schema, its module, and the schemas it spreads. */
export interface Vocabulary {
  readonly schema: EnumSchema
  readonly module: string
  readonly spread: ReadonlyArray<EnumSchema>
}

const ledger = "src/domain/ledger.ts"
const events = "src/domain/events.ts"
const game = "src/domain/game.ts"
const bases = "src/domain/bases.ts"
const positions = "src/domain/positions.ts"
const pitch = "src/domain/pitch.ts"
const plays = "src/domain/plays.ts"
const scorecard = "src/domain/scorecard.ts"

/** A vocabulary that owns all its values. */
const own = (
  schema: EnumSchema,
  module: string,
): Vocabulary => ({ schema, module, spread: [] })

/** A vocabulary that includes members from registered sources. */
const spreading = (
  schema: EnumSchema,
  module: string,
  ...spread: ReadonlyArray<EnumSchema>
): Vocabulary => ({ schema, module, spread })

/** Each vocabulary, from the module the test imported it from. */
export const vocabularies: Readonly<Record<string, Vocabulary>> = {
  GamesCommandKind: own(GamesCommandKind, "src/domain/games-command.ts"),
  RetrosheetStatus: own(RetrosheetStatus, "src/domain/retrosheet-file.ts"),
  ScorerAnswerKind: own(ScorerAnswerKind, "src/domain/scorer-intent.ts"),
  ScorerIntentKind: own(ScorerIntentKind, "src/domain/scorer-intent.ts"),
  GameFileOperation: own(GameFileOperation, "src/domain/game-file-errors.ts"),
  SavedKind: own(SavedKind, "src/domain/saved-game.ts"),
  ReceiveAction: own(ReceiveAction, "src/domain/saved-game.ts"),
  ClickButtonGroup: own(ClickButtonGroup, "src/domain/click-menu.ts"),
  ClickButtonRefusalKind: own(ClickButtonRefusalKind, "src/domain/click-menu.ts"),
  ClickEntryKind: own(ClickEntryKind, "src/domain/click-play.ts"),
  ClickFactKind: own(ClickFactKind, "src/domain/click-play.ts"),
  ClickMisfit: own(ClickMisfit, "src/domain/click-play.ts"),
  ClickResultKind: own(ClickResultKind, "src/domain/click-play.ts"),
  PitchActKind: own(PitchActKind, "src/domain/pitch-act.ts"),
  ResultChoice: own(ResultChoice, "src/domain/result-menu.ts"),
  ShortCountFix: own(ShortCountFix, "src/domain/click-play.ts"),
  ClickButton: spreading(ClickButton, "src/domain/click-button.ts", PlayButton),
  PlayButton: own(PlayButton, "src/domain/likely-results.ts"),
  CardChangeKind: own(CardChangeKind, scorecard),
  CardElementKind: own(CardElementKind, scorecard),
  CardStanding: own(CardStanding, scorecard),
  RowEnding: own(RowEnding, scorecard),
  PitchMarker: own(PitchMarker, "src/domain/export-records.ts"),
  LeftOutReason: own(LeftOutReason, "src/domain/export.ts"),
  ExportResultKind: own(ExportResultKind, "src/domain/export.ts"),
  ExportRecordKind: own(ExportRecordKind, "src/domain/export-records.ts"),
  HandoffProblem: own(HandoffProblem, "src/domain/handoff-problem.ts"),
  EntryKind: own(EntryKind, ledger),
  RetractionCause: own(RetractionCause, ledger),
  ReferenceRole: own(ReferenceRole, ledger),
  GameEventKind: own(GameEventKind, events),
  GameEndReason: own(GameEndReason, "src/domain/game-status.ts"),
  GameStatusTag: own(GameStatusTag, "src/domain/game-status.ts"),
  ReplayOutcome: own(ReplayOutcome, "src/domain/replay.ts"),
  ReplayResult: own(ReplayResult, "src/domain/replay.ts"),
  RecordPlace: own(RecordPlace, "src/domain/decisions.ts"),
  ReachedOnTag: own(ReachedOnTag, "src/domain/state.ts"),
  Team: own(Team, game),
  Half: own(Half, game),
  RulesProfile: own(RulesProfile, game),
  CallReason: own(CallReason, game),
  IllegalLineupReason: own(IllegalLineupReason, game),
  Base: own(Base, bases),
  PlateBase: spreading(PlateBase, bases, Base),
  RunnerOrigin: spreading(RunnerOrigin, bases, Base),
  DestinationKind: own(DestinationKind, bases),
  FieldingPosition: own(FieldingPosition, positions),
  DesignatedHitterStatus: own(
    DesignatedHitterStatus, "src/domain/designated-hitter.ts",
  ),
  SubstitutionRoleTag: own(SubstitutionRoleTag, positions),
  PitchOutcome: own(PitchOutcome, pitch),
  CountEffect: own(CountEffect, pitch),
  PendingResult: own(PendingResult, pitch),
  RuleDivergence: own(RuleDivergence, "src/domain/divergence.ts"),
  RunnerPlayKind: own(RunnerPlayKind, plays),
  RunnerPlayTiming: own(RunnerPlayTiming, plays),
  BatterResult: own(BatterResult, plays),
  BattedBallType: own(BattedBallType, plays),
  PlayMark: own(PlayMark, plays),
  ThirdOutKind: own(ThirdOutKind, plays),
  RunMark: own(RunMark, plays),
  RbiMark: own(RbiMark, plays),
}

/** The strings a vocabulary owns, excluding inherited member keys. */
export const ownedBy = ({
  schema,
  spread,
}: Vocabulary): ReadonlyArray<string> => {
  const sharedKeys = spread.flatMap((source) => Rec.keys(source.enums))
  return Rec.values(Rec.filter(schema.enums, (_value, key) => !sharedKeys.includes(key)))
}
