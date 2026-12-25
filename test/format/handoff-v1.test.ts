import { expect, it } from "@effect/vitest"
import { Result } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { CallReason, RulesProfile, Team } from "../../src/domain/game.ts"
import type { EncodedGameEntry } from "../../src/domain/game-ledger.ts"
import { EntryKind } from "../../src/domain/ledger.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { decodeLedger } from "../../src/format/handoff/index.ts"
import { fieldersOf, player, slotsOf } from "../support/cards.ts"
import {
  batterPlay, correctEntry, credit, id, out, pitch, recordEntry, retractEntry,
  setupEntry,
} from "../support/encoded.ts"
import { handoffText, readEntry } from "../support/handoff.ts"
import { enums, literals, objectKeys, wireEntry, wireNodes } from
  "../support/handoff-schema.ts"
import {
  balk, between, comment, observed, override, throwTo,
} from "../support/plays.ts"
import { fielder, substitute } from "../support/substitutions.ts"

const onePlayer = player("p", "P")
const nine = Array.from({ length: 9 }, () => onePlayer)
const card = { slots: slotsOf(nine), fielders: fieldersOf(nine) }
const home = Team.enums.HomeTeam
const visitors = Team.enums.VisitingTeam
const setup = {
  rulesProfile: RulesProfile.enums.MlbRegularSeason,
  teams: { [visitors]: { id: "v", name: "Visitors" },
    [home]: { id: "h", name: "Home" } },
  lineups: { [visitors]: card, [home]: { ...card, designatedHitterSlot: 9 } },
}

const fixedRecord = recordEntry("2@A", "1@A", "1@A",
  pitch(PitchOutcome.enums.Ball),
  throwTo(Base.enums.Second),
  between([balk]),
  batterPlay(BatterResult.enums.FieldedOut, "p", {
    fielders: [
      FieldingPosition.enums.Shortstop, FieldingPosition.enums.FirstBase,
    ],
    runners: { batter: out(Base.enums.First, {
      credits: [credit(FieldingPosition.enums.Shortstop,
        FieldingPosition.enums.FirstBase)], order: 1,
    }) },
  }),
  substitute(home, "q", fielder(FieldingPosition.enums.Pitcher)),
  observed(2, 1),
  override(Base.enums.Third, "p"),
  { _tag: GameEventKind.enums.GameCalled, reason: CallReason.enums.Weather },
  { _tag: GameEventKind.enums.PlacedRunner, player: "p" },
  comment("kept"),
  { _tag: GameEventKind.enums.BattingOrderAdjustment },
)

const fixedCorrection: EncodedGameEntry = {
  id: id("4@A"), parents: [id("3@A")],
  act: { _tag: EntryKind.enums.Correct, target: id("1@A"),
    replacement: { _tag: EntryKind.enums.Setup, setup } },
}

const expected = [
  setupEntry("1@A", setup, "version-one"), fixedRecord,
  correctEntry("3@A", "2@A", "2@A", comment("revised")),
  fixedCorrection, retractEntry("5@A", "4@A", "3@A"),
].map(readEntry)

// Handwritten JSON fragments keep source lines short while the file's lines
// remain whole. The expected entries above are built from Domain fixtures.
const playerText = '{"id":"p","name":"P"}'
const slots = Array.from({ length: 9 }, () => playerText).join(",")
const fielders = [
  `"catcher":${playerText},"centerField":${playerText}`,
  `"firstBase":${playerText},"leftField":${playerText}`,
  `"pitcher":${playerText},"rightField":${playerText}`,
  `"secondBase":${playerText},"shortstop":${playerText}`,
  `"thirdBase":${playerText}`,
].join(",")
const setupText = [
  '{"lineups":{"homeTeam":{"designatedHitterSlot":9,',
  `"fielders":{${fielders}},"slots":[${slots}]},`,
  `"visitingTeam":{"fielders":{${fielders}},"slots":[${slots}]}},`,
  '"rulesProfile":"mlbRegularSeason",',
  '"teams":{"homeTeam":{"id":"h","name":"Home"},',
  '"visitingTeam":{"id":"v","name":"Visitors"}}}',
].join("")
const allEvents = [
  '{"_tag":"pitch","catcherBlocked":false,'
    + '"outcome":"ball","runnerGoing":false}',
  '{"_tag":"pickoffThrow","base":"second","byCatcher":false}',
  '{"_tag":"runnerPlay","parts":[{"_tag":"balk","fielders":[]}],'
    + '"runners":{},"timing":"betweenPitches"}',
  [
    '{"_tag":"batterPlay","alongside":[],"assertedBatter":"p",',
    '"fielders":["shortstop","firstBase"],"marks":[],"result":"fieldedOut",',
    '"runners":{"batter":{"_tag":"out","at":"first","credits":[{"handlers":[',
    '{"madeError":false,"position":"shortstop"},',
    '{"madeError":false,"position":"firstBase"}],"throwingError":false}],',
    '"order":1}}}',
  ].join(""),
  '{"_tag":"substitution","player":{"id":"q","name":"q"},'
    + '"role":{"_tag":"fielder","position":"pitcher"},"team":"homeTeam"}',
  '{"_tag":"observedCount","balls":2,"strikes":1}',
  '{"_tag":"responsibilityOverride","base":"third","responsiblePitcher":"p"}',
  '{"_tag":"gameCalled","reason":"weather"}',
  '{"_tag":"placedRunner","player":"p"}',
  '{"_tag":"comment","text":"kept"}',
  '{"_tag":"battingOrderAdjustment"}',
].join(",")

const fixedText = [
  '{"format":"fourth-out","version":1}',
  `{"act":{"_tag":"setup","game":"version-one","setup":${setupText}},`
    + '"id":{"counter":1,"device":"A"},"parents":[]}',
  '{"act":{"_tag":"record","anchor":{"counter":1,"device":"A"},'
    + `"events":[${allEvents}]},"id":{"counter":2,"device":"A"},`
    + '"parents":[{"counter":1,"device":"A"}]}',
  '{"act":{"_tag":"correct","replacement":{"_tag":"record",'
    + '"events":[{"_tag":"comment","text":"revised"}]},'
    + '"target":{"counter":2,"device":"A"}},"id":{"counter":3,"device":"A"},'
    + '"parents":[{"counter":2,"device":"A"}]}',
  '{"act":{"_tag":"correct","replacement":{"_tag":"setup",'
    + `"setup":${setupText}},"target":{"counter":1,"device":"A"}},`
    + '"id":{"counter":4,"device":"A"},"parents":[{"counter":3,"device":"A"}]}',
  '{"act":{"_tag":"retract","cause":"scorer",'
    + '"target":{"counter":3,"device":"A"}},"id":{"counter":5,"device":"A"},'
    + '"parents":[{"counter":4,"device":"A"}]}',
  '{"entries":5}',
  "",
].join("\n")

it("pins the complete handwritten version 1 file byte for byte", () => {
  expect(handoffText(expected)).toBe(fixedText)
  expect(decodeLedger(fixedText)).toEqual(Result.succeed(expected))
})

it("writes exactly one final line ending", () => {
  expect(handoffText(expected).endsWith('{"entries":5}\n')).toBe(true)
})

it("pins the version 1 wire vocabularies and object keys", () => {
  const nodes = wireNodes(wireEntry)
  expect(enums(nodes)).toEqual(versionOneEnums.split("\n"))
  expect(literals(nodes)).toEqual(versionOneTags.split(/\s+/u))
  expect(objectKeys(nodes)).toEqual(versionOneKeys.split("\n"))
})

const versionOneEnums = [
  "ball calledStrike swingingStrike foul foulTip foulBunt missedBunt"
    + " foulTipOnBunt inPlay hitBatter intentionalBall pitchout"
    + " swingingOnPitchout foulOnPitchout inPlayOnPitchout automaticStrike"
    + " automaticBall strikeOfUnknownType unknown noPitch",
  "credited denied",
  "fieldedOut strikeout single double triple homeRun groundRuleDouble walk"
    + " intentionalWalk intentionalWalkSignaled hitByPitch reachedOnError"
    + " fieldersChoice catchersInterference foulFlyError",
  "first second third",
  "first second third homePlate",
  "forceOut doublePlay groundedIntoDoublePlay linedIntoDoublePlay triplePlay"
    + " sacrificeFly sacrificeHit interference obstruction insideTheParkHomeRun"
    + " throw",
  `ground line pop fly groundBunt popBunt lineBunt
mlbRegularSeason
onPitch betweenPitches`,
  "pitcher catcher firstBase secondBase thirdBase shortstop leftField"
    + " centerField rightField",
  `scorer undo
second third homePlate
unearned teamUnearned
visitingTeam homeTeam
weather darkness curfew other`,
].join("\n")

const versionOneTags =
  `balk batterPlay battingOrderAdjustment caughtStealing comment correct
defensiveIndifference designatedHitter fielder gameCalled home improperReentry
missedCountContinued missedCountStrikeout missedCountWalk observedCount
otherAdvance out passedBall pickoff pickoffCaughtStealing pickoffThrow
pinchHitter pinchRunner pitch placedRunner reached record responsibilityOverride
retract runnerPlay setup stolenBase substitution wildPitch`

const versionOneKeys = [
  "_tag",
  "_tag alongside assertedBatter battedBall divergence fielders marks result"
    + " runners",
  `_tag anchor events
_tag at cause credits forceRemovedAtOut order
_tag balls strikes
_tag base byCatcher
_tag base cause credits
_tag base fielders
_tag base responsiblePitcher
_tag catcherBlocked divergence outcome runnerGoing
_tag cause credits order rbi runMark
_tag cause target
_tag divergence player role slot team
_tag events
_tag fielders
_tag game setup
_tag parts runners timing
_tag player
_tag position
_tag reason
_tag replacement target
_tag setup
_tag text
act id parents
balls strikes
batter first second third`,
  "catcher centerField firstBase leftField pitcher rightField secondBase"
    + " shortstop thirdBase",
  `counter device
designatedHitterSlot fielders slots
first second third
handlers throwingError
homeTeam visitingTeam
id name
kind umpireCount
lineups rulesProfile teams
location type
madeError position`,
].join("\n")
