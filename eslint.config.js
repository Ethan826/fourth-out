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
    { constant: "EntryKinds", module: "src/domain/ledger.ts", names: ["setup", "record", "correct", "retract"] },
    { constant: "RetractionCauses", module: "src/domain/ledger.ts", names: ["scorer", "undo"] },
    { constant: "ReferenceRoles", module: "src/domain/ledger.ts", names: ["parent", "anchor", "target"] },
    { constant: "GameEventKinds", module: "src/domain/events.ts", names: ["pitch", "pickoffThrow", "runnerPlay", "batterPlay", "substitution", "observedCount", "responsibilityOverride", "gameCalled", "comment", "battingOrderAdjustment"] },
    { constant: "Teams", module: "src/domain/game.ts", names: ["visitingTeam", "homeTeam"] },
    { constant: "Halves", module: "src/domain/game.ts", names: ["top", "bottom"] },
    { constant: "RulesProfiles", module: "src/domain/game.ts", names: ["mlbRegularSeason"] },
    { constant: "CallReasons", module: "src/domain/game.ts", names: ["weather", "darkness", "curfew", "other"] },
    { constant: "IllegalLineupReasons", module: "src/domain/game.ts", names: ["duplicateBatter", "battersAreNotFielders", "designatedHitterFields", "pitcherBats", "battingAndFieldingDiffer"] },
    { constant: "Bases", module: "src/domain/bases.ts", names: ["first", "second", "third"] },
    { constant: "PlateBases", module: "src/domain/bases.ts", names: ["homePlate"] },
    { constant: "RunnerOrigins", module: "src/domain/bases.ts", names: ["batter"] },
    { constant: "DestinationKinds", module: "src/domain/bases.ts", names: ["reached", "home", "out"] },
    { constant: "FieldingPositions", module: "src/domain/positions.ts", names: ["pitcher", "catcher", "firstBase", "secondBase", "thirdBase", "shortstop", "leftField", "centerField", "rightField"] },
    { constant: "SubstitutionRoles", module: "src/domain/positions.ts", names: ["fielder", "designatedHitter", "pinchHitter", "pinchRunner"] },
    { constant: "PitchOutcomes", module: "src/domain/pitch.ts", names: ["ball", "calledStrike", "swingingStrike", "foul", "foulTip", "foulBunt", "missedBunt", "foulTipOnBunt", "inPlay", "hitBatter", "intentionalBall", "pitchout", "swingingOnPitchout", "foulOnPitchout", "inPlayOnPitchout", "automaticStrike", "automaticBall", "strikeOfUnknownType", "unknown", "noPitch"] },
    { constant: "CountEffects", module: "src/domain/pitch.ts", names: ["addBall", "addStrike", "addStrikeBeforeTwo", "addStrikeAlways", "noEffect", "endsPlateAppearance", "makesCountUnknown"] },
    { constant: "PendingResults", module: "src/domain/pitch.ts", names: ["open", "fourthBall", "thirdStrike", "ballInPlay", "pitchHitBatter"] },
    { constant: "RunnerPlayKinds", module: "src/domain/plays.ts", names: ["balk", "caughtStealing", "defensiveIndifference", "otherAdvance", "passedBall", "wildPitch", "pickoff", "pickoffCaughtStealing", "stolenBase"] },
    { constant: "RunnerPlayTimings", module: "src/domain/plays.ts", names: ["onPitch", "betweenPitches"] },
    { constant: "BatterResults", module: "src/domain/plays.ts", names: ["fieldedOut", "strikeout", "single", "double", "triple", "homeRun", "groundRuleDouble", "walk", "intentionalWalk", "intentionalWalkSignaled", "hitByPitch", "reachedOnError", "fieldersChoice", "catchersInterference", "foulFlyError"] },
    { constant: "BattedBallTypes", module: "src/domain/plays.ts", names: ["ground", "line", "pop", "fly", "groundBunt", "popBunt", "lineBunt"] },
    { constant: "PlayMarks", module: "src/domain/plays.ts", names: ["forceOut", "doublePlay", "groundedIntoDoublePlay", "linedIntoDoublePlay", "triplePlay", "sacrificeFly", "sacrificeHit", "interference", "obstruction", "insideTheParkHomeRun", "throw"] },
    { constant: "ThirdOutKinds", module: "src/domain/plays.ts", names: ["force", "batterBeforeFirst", "timePlay"] },
    { constant: "RunMarks", module: "src/domain/plays.ts", names: ["unearned", "teamUnearned"] },
    { constant: "RbiMarks", module: "src/domain/plays.ts", names: ["credited", "denied"] },
  ],
  ignores: ["lint-fixtures/**", ".claude/skills/**", "tools/**"],
})
