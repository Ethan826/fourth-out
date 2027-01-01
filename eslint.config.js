// House lint rules. The rules themselves are the reference config vendored
// with the effect-v4 skill (.claude/skills/effect-v4/lint/eslint.rules.js,
// pinned by hash in .claude/skills/VENDORED.json); only the parameters below
// belong to this project. Change a rule in the skills repository and
// re-vendor; never edit the vendored copy or switch a rule off in place.
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { buildConfig } from "./.claude/skills/effect-v4/lint/eslint.rules.js"

// The layer table lives in eslint.layers.json so that the architecture
// diagram's drift test (test/docs/onion.test.ts) can read the same table.
const layers = JSON.parse(readFileSync(new URL("./eslint.layers.json", import.meta.url), "utf8"))

export default buildConfig({
  tsconfigRootDir: fileURLToPath(new URL(".", import.meta.url)),
  layers,
  coreLayers: ["domain", "features", "format"],
  aliases: { Array: ["Arr"], Record: ["Rec"] },
  vocabularies: [
    { constant: "GamesCommandKind", module: "src/domain/games-command.ts", names: ["GamesList", "GamesReceive", "GamesHandoff", "GamesRetrosheet"] },
    { constant: "RetrosheetStatus", module: "src/domain/retrosheet-file.ts", names: ["Whole", "Partial"] },
    {
      constant: "ScorerIntentKind", module: "src/domain/scorer-intent.ts",
      names: ["intentPitch", "intentClick", "intentMistypedLastPitch", "intentAtBatWentOn", "intentKeptAtPlate", "intentChangeResult", "intentJoinOnPitch", "intentRecord", "intentCorrect", "intentReplaceAtBatEnd", "intentRetract", "intentUndo"],
    },
    {
      constant: "ScorerAnswerKind", module: "src/domain/scorer-intent.ts",
      names: ["scorerQuestion", "scorerRefusal", "scorerProposal"],
    },
    { constant: "GameFileOperation", module: "src/domain/game-file-errors.ts", names: ["listGameFiles", "readGameFile", "prepareGameFile"] },
    { constant: "SavedKind", module: "src/domain/saved-game.ts", names: ["AlreadySaved", "ActSaved", "GameStarted", "GameReceived"] },
    { constant: "ReceiveAction", module: "src/domain/saved-game.ts", names: ["Create", "Replace", "Compare"] },
    { constant: "ClickButtonGroup", module: "src/domain/click-menu.ts", names: ["ballInPlayButtons", "runnerButtons", "otherButtons"] },
    { constant: "ClickButtonRefusalKind", module: "src/domain/click-menu.ts", names: ["NobodyOnBase"] },
    { constant: "ClickEntryKind", module: "src/domain/click-play.ts", names: ["clickTableEntry", "clickHandSetEntry"] },
    { constant: "ClickMisfit", module: "src/domain/click-play.ts", names: ["clickBatterPlace", "clickRunnerPlaces", "clickPartBases", "clickDuplicateMainError", "clickRepeatedOut", "clickUnknownOut", "clickMissingOut"] },
    { constant: "ClickResultKind", module: "src/domain/click-play.ts", names: ["clickMisfit", "clickRefused", "clickShortCount", "clickMissingFacts", "clickForceQuestion", "clickUmpireCountQuestion", "clickReady"] },
    { constant: "PitchActKind", module: "src/domain/pitch-act.ts", names: ["pitchActRefused", "pitchActUmpireCountQuestion", "pitchActReady"] },
    { constant: "ResultChoice", module: "src/domain/result-menu.ts", names: ["mistypedLastPitch", "atBatWentOn", "keptAtPlate", "changeResult", "joinOnPitch"] },
    { constant: "ShortCountFix", module: "src/domain/click-play.ts", names: ["clickMissedPitch", "clickUmpireLostCount"] },
    { constant: "ClickButton", module: "src/domain/click-button.ts", names: ["walkButton", "strikeoutButton", "hitByPitchButton", "intentionalWalkSignaledButton", "homeRunButton", "insideTheParkHomeRunButton", "groundRuleDoubleButton", "catchersInterferenceButton", "droppedFoulFlyButton"] },
    { constant: "ClickFactKind", module: "src/domain/click-play.ts", names: ["clickMainError", "clickRunnerError", "clickRunnerOut"] },
    { constant: "PlayButton", module: "src/domain/likely-results.ts", names: ["singleButton", "doubleButton", "tripleButton", "groundButton", "flyButton", "lineButton", "popButton", "buntButton", "errorButton", "fieldersChoiceButton", "stealButton", "caughtStealingButton", "wildPitchButton", "passedBallButton", "balkButton", "pickoffButton", "pickoffCaughtStealingButton", "defensiveIndifferenceButton", "otherAdvanceButton"] },
    { constant: "CardElementKind", module: "src/domain/scorecard.ts", names: ["cardHalf", "cardRow", "cardNote"] },
    { constant: "RowEnding", module: "src/domain/scorecard.ts", names: ["rowCompleted", "rowCutShort", "rowOpen", "rowUnknown"] },
    { constant: "CardStanding", module: "src/domain/scorecard.ts", names: ["cardApplied", "cardRefused", "cardUnchecked"] },
    { constant: "CardChangeKind", module: "src/domain/scorecard.ts", names: ["cardEntered", "cardMoved"] },
    { constant: "LeftOutReason", module: "src/domain/export.ts", names: ["reimportRefused", "reimportStateDiffers", "notInSubset"] },
    { constant: "ExportResultKind", module: "src/domain/export.ts", names: ["exportComplete", "exportIncomplete"] },
    { constant: "PitchMarker", module: "src/domain/export-records.ts", names: ["runnerPlayMarker"] },
    { constant: "ExportRecordKind", module: "src/domain/export-records.ts", names: ["gameIdRecord", "versionRecord", "infoRecord", "startRecord", "subRecord", "playRecord", "commentRecord", "divergenceRecord", "runnerPlacedRecord", "responsibilityOverrideRecord"] },
    {
      constant: "HandoffProblem", module: "src/domain/handoff-problem.ts",
      names: ["brokenJson", "invalidEntry", "noncanonicalEntry"],
    },
    { constant: "EntryKind", module: "src/domain/ledger.ts", names: ["setup", "record", "correct", "retract"] },
    { constant: "RetractionCause", module: "src/domain/ledger.ts", names: ["scorer", "undo"] },
    { constant: "ReferenceRole", module: "src/domain/ledger.ts", names: ["parent", "anchor", "target"] },
    { constant: "GameEventKind", module: "src/domain/events.ts", names: ["pitch", "pickoffThrow", "runnerPlay", "batterPlay", "substitution", "observedCount", "responsibilityOverride", "gameCalled", "placedRunner", "comment", "battingOrderAdjustment"] },
    { constant: "GameEndReason", module: "src/domain/game-status.ts", names: ["regulation", "walkOff", "called"] },
    { constant: "GameStatusTag", module: "src/domain/game-status.ts", names: ["inProgress", "gameEnded"] },
    {
      constant: "ReplayOutcome", module: "src/domain/replay.ts",
      names: ["applied", "refused", "afterError"],
    },
    {
      constant: "ReplayResult", module: "src/domain/replay.ts",
      names: ["replayed", "setupRefused"],
    },
    {
      constant: "RecordPlace", module: "src/domain/decisions.ts",
      names: ["atEnd", "beforeEntry", "afterEntry"],
    },
    { constant: "ReachedOnTag", module: "src/domain/state.ts", names: ["reachedOnPlay", "placedOnBase"] },
    { constant: "Team", module: "src/domain/game.ts", names: ["visitingTeam", "homeTeam"] },
    { constant: "Half", module: "src/domain/game.ts", names: ["top", "bottom"] },
    { constant: "RulesProfile", module: "src/domain/game.ts", names: ["mlbRegularSeason"] },
    { constant: "CallReason", module: "src/domain/game.ts", names: ["weather", "darkness", "curfew", "other"] },
    { constant: "IllegalLineupReason", module: "src/domain/game.ts", names: ["duplicateBatter", "battersAreNotFielders", "designatedHitterFields", "pitcherBats", "battingAndFieldingDiffer"] },
    { constant: "Base", module: "src/domain/bases.ts", names: ["first", "second", "third"] },
    { constant: "PlateBase", module: "src/domain/bases.ts", names: ["homePlate"] },
    { constant: "RunnerOrigin", module: "src/domain/bases.ts", names: ["batter"] },
    { constant: "DestinationKind", module: "src/domain/bases.ts", names: ["reached", "home", "out"] },
    { constant: "FieldingPosition", module: "src/domain/positions.ts", names: ["pitcher", "catcher", "firstBase", "secondBase", "thirdBase", "shortstop", "leftField", "centerField", "rightField"] },
    { constant: "DesignatedHitterStatus", module: "src/domain/designated-hitter.ts", names: ["notUsed", "active", "ended"] },
    { constant: "SubstitutionRoleTag", module: "src/domain/positions.ts", names: ["fielder", "designatedHitter", "pinchHitter", "pinchRunner"] },
    { constant: "PitchOutcome", module: "src/domain/pitch.ts", names: ["ball", "calledStrike", "swingingStrike", "foul", "foulTip", "foulBunt", "missedBunt", "foulTipOnBunt", "inPlay", "hitBatter", "intentionalBall", "pitchout", "swingingOnPitchout", "foulOnPitchout", "inPlayOnPitchout", "automaticStrike", "automaticBall", "strikeOfUnknownType", "unknown", "noPitch"] },
    {
      constant: "CountEffect",
      module: "src/domain/pitch.ts",
      names: [
        "addBall", "addStrike", "addStrikeBeforeTwo", "noEffect",
        "putsBallInPlay", "hitsBatter", "makesCountUnknown",
      ],
    },
    { constant: "PendingResult", module: "src/domain/pitch.ts", names: ["open", "fourthBall", "thirdStrike", "ballInPlay", "pitchHitBatter"] },
    {
      constant: "RuleDivergence", module: "src/domain/divergence.ts",
      names: [
        "missedCountWalk", "missedCountStrikeout", "missedCountContinued",
        "improperReentry",
      ],
    },
    { constant: "RunnerPlayKind", module: "src/domain/plays.ts", names: ["balk", "caughtStealing", "defensiveIndifference", "otherAdvance", "passedBall", "wildPitch", "pickoff", "pickoffCaughtStealing", "stolenBase"] },
    { constant: "RunnerPlayTiming", module: "src/domain/plays.ts", names: ["onPitch", "betweenPitches"] },
    { constant: "BatterResult", module: "src/domain/plays.ts", names: ["fieldedOut", "strikeout", "single", "double", "triple", "homeRun", "groundRuleDouble", "walk", "intentionalWalk", "intentionalWalkSignaled", "hitByPitch", "reachedOnError", "fieldersChoice", "catchersInterference", "foulFlyError"] },
    { constant: "BattedBallType", module: "src/domain/plays.ts", names: ["ground", "line", "pop", "fly", "groundBunt", "popBunt", "lineBunt"] },
    { constant: "PlayMark", module: "src/domain/plays.ts", names: ["forceOut", "doublePlay", "groundedIntoDoublePlay", "linedIntoDoublePlay", "triplePlay", "sacrificeFly", "sacrificeHit", "interference", "obstruction", "insideTheParkHomeRun", "throw"] },
    { constant: "ThirdOutKind", module: "src/domain/plays.ts", names: ["force", "batterBeforeFirst", "timePlay"] },
    { constant: "RunMark", module: "src/domain/plays.ts", names: ["unearned", "teamUnearned"] },
    { constant: "RbiMark", module: "src/domain/plays.ts", names: ["credited", "denied"] },
  ],
  testFiles: [
    "test/**/*.ts",
  ],
  ignores: ["lint-fixtures/**", ".claude/skills/**", "tools/*",
    "!tools/chadwick/", "!tools/chadwick/**", "!tools/timing/", "!tools/timing/**"],
})
