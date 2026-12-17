import { assert, describe, expect, it } from "@effect/vitest"
import { Result, SchemaIssue, type Schema } from "effect"
import { GameEventKind, decodeGameEvent } from "../../src/domain/events.ts"
import { decodeGameSetup } from "../../src/domain/game.ts"
import {
  caughtStealingPart,
  separateDesignatedHitter,
} from "../support/controls.ts"
import { vocabularyCases, withPart } from "../support/event-refusals.ts"

const format = SchemaIssue.makeFormatterStandardSchemaV1()

const expectIssue = (
  result: Result.Result<unknown, Schema.SchemaError>,
  path: ReadonlyArray<PropertyKey>,
  message: string,
) => {
  Result.match(result, {
    onSuccess: () => {
      assert.fail("expected a codec refusal")
    },
    onFailure: (error) => {
      expect(format(error.issue).issues).toEqual([{ path, message }])
    },
  })
}

/** Effect's tagged-object wording before the enum refactor. */
const tagged = (quoted: string) => `{ readonly "_tag": ${quoted}, ... }`

/** The complete expectations in the order Effect printed them. */
const messages: Readonly<Record<string, string>> = {
  GameEventKind: [
    tagged('"pitch"'),
    tagged('"pickoffThrow"'),
    tagged('"runnerPlay"'),
    tagged('"batterPlay"'),
    tagged('"substitution"'),
    tagged('"observedCount"'),
    tagged('"responsibilityOverride"'),
    tagged('"gameCalled"'),
    tagged(`"${GameEventKind.enums.PlacedRunner}"`),
    tagged('"comment"'),
    tagged('"battingOrderAdjustment"'),
  ].join(" | "),
  Team: '"visitingTeam" | "homeTeam"',
  Base: '"first" | "second" | "third"',
  PlateBase: '"first" | "second" | "third" | "homePlate"',
  RunnerOrigin: "no excess property",
  DestinationKind: [
    tagged('"reached"'),
    tagged('"home"'),
    '{ readonly "_tag": "out", readonly "forceRemovedAtOut"?: true, ... }',
  ].join(" | "),
  FieldingPosition:
    '"pitcher" | "catcher" | "firstBase" | "secondBase" | "thirdBase" | ' +
    '"shortstop" | "leftField" | "centerField" | "rightField"',
  SubstitutionRoleTag: [
    tagged('"fielder"'),
    tagged('"designatedHitter"'),
    tagged('"pinchHitter"'),
    tagged('"pinchRunner"'),
  ].join(" | "),
  PitchOutcome:
    '"ball" | "calledStrike" | "swingingStrike" | "foul" | "foulTip" | ' +
    '"foulBunt" | "missedBunt" | "foulTipOnBunt" | "inPlay" | "hitBatter" | ' +
    '"intentionalBall" | "pitchout" | "swingingOnPitchout" | ' +
    '"foulOnPitchout" | "inPlayOnPitchout" | "automaticStrike" | ' +
    '"automaticBall" | "strikeOfUnknownType" | "unknown" | "noPitch"',
  RunnerPlayKind: [
    tagged('"stolenBase"'),
    tagged('"caughtStealing"'),
    tagged('"pickoffCaughtStealing"'),
    tagged('"pickoff"'),
    tagged('"balk"'),
    tagged('"defensiveIndifference"'),
    tagged('"otherAdvance"'),
    tagged('"passedBall"'),
    tagged('"wildPitch"'),
  ].join(" | "),
  RunnerPlayTiming: '"onPitch" | "betweenPitches"',
  BatterResult:
    '"fieldedOut" | "strikeout" | "single" | "double" | "triple" | ' +
    '"homeRun" | "groundRuleDouble" | "walk" | "intentionalWalk" | ' +
    '"intentionalWalkSignaled" | "hitByPitch" | "reachedOnError" | ' +
    '"fieldersChoice" | "catchersInterference" | "foulFlyError"',
  BattedBallType:
    '"ground" | "line" | "pop" | "fly" | "groundBunt" | "popBunt" | "lineBunt"',
  PlayMark:
    '"forceOut" | "doublePlay" | "groundedIntoDoublePlay" | ' +
    '"linedIntoDoublePlay" | "triplePlay" | "sacrificeFly" | ' +
    '"sacrificeHit" | "interference" | "obstruction" | ' +
    '"insideTheParkHomeRun" | "throw"',
  RunMark: '"unearned" | "teamUnearned"',
  RbiMark: '"credited" | "denied"',
  CallReason: '"weather" | "darkness" | "curfew" | "other"',
}

describe("vocabulary codec messages before the refactor", () => {
  it.each(vocabularyCases)(
    "%s keeps its message and path",
    (name, input, path) => {
      const expected = messages[name] ?? "missing reference message"
      expectIssue(decodeGameEvent(input), path, `Expected ${expected}`)
    },
  )

  it("StealBase keeps its message and path", () => {
    const input = withPart({ ...caughtStealingPart, base: "fourth" })
    expectIssue(
      decodeGameEvent(input),
      ["parts", 0, "base"],
      'Expected "second" | "third" | "homePlate"',
    )
  })

  it("RulesProfile keeps its message and path", () => {
    const input = { ...separateDesignatedHitter, rulesProfile: "mlbPostseason" }
    expectIssue(
      decodeGameSetup(input),
      ["rulesProfile"],
      'Expected "mlbRegularSeason"',
    )
  })
})
