import { Base } from "../../src/domain/bases.ts"
import { GameEventKind, type EncodedGameEvent } from "../../src/domain/events.ts"
import { Team, type EncodedGameSetup } from "../../src/domain/game.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import {
  BattedBallType, BatterResult, PlayMark, RunnerPlayKind,
} from "../../src/domain/plays.ts"
import { FieldingPosition, SubstitutionRoleTag } from "../../src/domain/positions.ts"
import {
  appended, correctEntry, credit, home, out, pitch, reached, recordEntry, retractEntry, setupEntry,
  type EncodedBatterPlay,
} from "./encoded.ts"
import { pitches } from "./divergence.ts"
import { between, comment, onPitch, play, stolenBase } from "./plays.ts"
import { gameOf } from "./step-rows.ts"
import { extraInning } from "./worked/section-13-6.ts"
import { boxFourSetup } from "./worked/setup.ts"

const results = BatterResult.enums
const bases = Base.enums
const positions = FieldingPosition.enums
const types = BattedBallType.enums
const roles = SubstitutionRoleTag.enums
const teams = Team.enums

const visiting = boxFourSetup.lineups[teams.VisitingTeam]
const homeCard = boxFourSetup.lineups[teams.HomeTeam]
const [lemon, whitaker, trammell, cabell, herndon, brookens, ...detroitTail] = visiting.slots
const [bumbry, dwyer, lowenstein, murray, ripken, ...baltimoreTail] = homeCard.slots

const setup: EncodedGameSetup = {
  ...boxFourSetup,
  lineups: {
    [teams.VisitingTeam]: {
      ...visiting,
      slots: [
        { ...lemon, name: "Lemon" }, { ...whitaker, name: "Whitaker" },
        { ...trammell, name: "Trammell" }, { ...cabell, name: "Cabell" },
        { ...herndon, name: "Herndon" }, { ...brookens, name: "Brookens" },
        ...detroitTail,
      ],
    },
    [teams.HomeTeam]: {
      ...homeCard,
      slots: [
        { ...bumbry, name: "Bumbry" }, { ...dwyer, name: "Dwyer" },
        { ...lowenstein, name: "Lowenstein" }, { ...murray, name: "Murray" },
        { ...ripken, name: "Ripken" }, ...baltimoreTail,
      ],
      fielders: {
        ...homeCard.fielders,
        [positions.Pitcher]: { id: "bp", name: "Palmer" },
      },
    },
  },
}

const root = setupEntry("1@A", setup)
const game = (events: ReadonlyArray<EncodedGameEvent>) =>
  gameOf([root, ...appended("1@A", 2, events)])

const appearance = (sequence: string, event: EncodedGameEvent) => [
  ...Array.from(sequence).flatMap((letter) =>
    letter === "I" ? [pitch(PitchOutcome.enums.IntentionalBall)] : pitches(letter)),
  event,
]

const ballInPlay = (
  result: BatterResult, batter: string, fielders: EncodedBatterPlay["fielders"],
  type: BattedBallType, location: string, more: Partial<EncodedBatterPlay> = {},
) => play(result, batter, { fielders, battedBall: { type, location }, ...more })

const fly = (batter: string, fielder: FieldingPosition, location: string) =>
  ballInPlay(results.FieldedOut, batter, [fielder], types.Fly, location)

const ground = (batter: string, fielders: EncodedBatterPlay["fielders"], location: string) =>
  ballInPlay(results.FieldedOut, batter, fielders, types.Ground, location)

const strikeout = (sequence: string, batter: string) =>
  appearance(sequence, play(results.Strikeout, batter))

const single = (batter: string, fielder: FieldingPosition, location: string) =>
  ballInPlay(results.Single, batter, [fielder], types.Line, location)

const top = [
  ...strikeout("SSC", "d1"),
  ...appearance("X", ground("d2", [positions.Shortstop, positions.FirstBase], "6")),
  ...appearance("X", fly("d3", positions.CenterField, "8")),
]

/** Example 1, an ordinary half-inning still going. */
export const ordinaryHalf = () => game([
  ...appearance("BCX", single("d1", positions.LeftField, "78S")),
  ...appearance("BBFX", ballInPlay(results.HomeRun, "d2", [], types.Fly, "78D",
    { runners: { [bases.First]: home() } })),
  ...appearance("CX", ground("d3", [positions.SecondBase, positions.FirstBase], "4")),
  ...strikeout("BFBSFC", "d4"),
  ...appearance("BX", ballInPlay(results.Double, "d5", [positions.RightField], types.Line, "9L")),
  ...pitches("BC"),
])

/** Example 2, a ground-ball double play. */
export const doublePlayGame = () => game([
  ...appearance("BBBB", play(results.Walk, "d1")),
  ...appearance("CX", ballInPlay(results.FieldedOut, "d2",
    [positions.SecondBase, positions.FirstBase], types.Ground, "6", {
      marks: [PlayMark.enums.GroundedIntoDoublePlay],
      runners: { [bases.First]: out(bases.Second, {
        credits: [credit(positions.Shortstop, positions.SecondBase)],
      }) },
    })),
  ...appearance("BX", ballInPlay(results.ReachedOnError, "d3", [positions.Shortstop],
    types.Ground, "56")),
])

const boxFourLead = [
  ...top,
  ...strikeout("SFS", "bumba001"),
  ...appearance("BX", ballInPlay(results.Single, "b2", [positions.SecondBase], types.Ground, "34")),
  ...pitches("CBX"),
]

const boxFourTail = [
  ballInPlay(results.Single, "b3", [positions.LeftField], types.Line, "7", {
    runners: { [bases.First]: reached(bases.Second) },
  }),
  ...appearance("I", onPitch([{ _tag: RunnerPlayKind.enums.PassedBall, fielders: [] }], {
    [bases.Second]: reached(bases.Third), [bases.First]: reached(bases.Second),
  })),
  ...appearance("III", play(results.IntentionalWalk, "murre001")),
  ...pitches("B"),
]

/** Examples 3 and 6, the box before and after the single becomes a fly out. */
export const boxExample = (corrected: boolean) => {
  const records = appended("1@A", 2, [...boxFourLead, ...boxFourTail])
  const head = records.length + 1
  const target = boxFourLead.length + 2
  return gameOf([root, ...records, ...(corrected ? [
    correctEntry(`${String(head + 1)}@A`, `${String(head)}@A`, `${String(target)}@A`,
      fly("b3", positions.LeftField, "7")),
  ] : [])])
}

const smith = { id: "smith", name: "Smith" }
const substitution = (
  team: Team, player: { id: string; name: string },
  role: Extract<EncodedGameEvent, { readonly _tag: typeof GameEventKind.enums.Substitution }>["role"],
  slot?: number,
): EncodedGameEvent => ({
  _tag: GameEventKind.enums.Substitution, team, player, role, ...(slot === undefined ? {} : { slot }),
})

const fielder = (position: FieldingPosition) => ({ _tag: roles.Fielder, position })

/** Example 4, a pinch hitter, a new pitcher and a player staying in. */
export const changesGame = () => game([
  ...pitches("BC"), substitution(teams.VisitingTeam, smith, { _tag: roles.PinchHitter }, 1),
  ...appearance("SF", play(results.FoulFlyError, smith.id, { fielders: [positions.FirstBase] })),
  ...strikeout("S", smith.id),
  substitution(teams.HomeTeam, { id: "jones", name: "Jones" }, fielder(positions.Pitcher)),
  ...appearance("BX", fly("d2", positions.CenterField, "89")),
  ...appearance("X", ground("d3", [positions.Shortstop, positions.FirstBase], "6")),
  substitution(teams.VisitingTeam, smith, fielder(positions.CenterField), 1),
  ...appearance("X", ballInPlay(results.FieldedOut, "bumba001", [positions.Shortstop], types.Pop, "6")),
])

/** Example 4, a move from right to left and a replacement in a different slot. */
export const positionGame = () => game([
  ...appearance("X", fly("d1", positions.CenterField, "8")),
  substitution(teams.HomeTeam, { id: "b2", name: "Dwyer" }, fielder(positions.LeftField), 2),
  substitution(teams.HomeTeam, { id: "adams", name: "Adams" }, fielder(positions.RightField), 3),
  ...appearance("BX", ground("d2", [positions.FirstBase], "3")),
])

const caught = {
  _tag: RunnerPlayKind.enums.CaughtStealing,
  base: bases.Second,
  fielders: [positions.Catcher, positions.SecondBase],
}

/** Example 5, the runner makes the third out. */
export const caughtGame = () => game([
  ...strikeout("SFC", "d1"),
  ...appearance("BX", fly("d2", positions.CenterField, "8")),
  ...appearance("BX", single("d3", positions.LeftField, "7")),
  ...appearance("BCB", onPitch([caught])),
  comment("Great throw by Nolan"),
  ...appearance("CX", ground("bumba001", [positions.Shortstop, positions.FirstBase], "6")),
  ...appearance("X", ballInPlay(results.FieldedOut, "b2", [positions.RightField], types.Line, "9")),
  ...appearance("BBX", ground("b3", [positions.ThirdBase, positions.FirstBase], "5")),
  ...pitches("C"),
])

/** Example 7, the first at-bat has been taken out. */
export const removedGame = () => gameOf([
  root,
  recordEntry("2@A", "1@A", "1@A", play(results.Strikeout, "d1")),
  recordEntry("3@A", "2@A", "2@A", pitch(PitchOutcome.enums.Ball),
    ...pitches("CX"), fly("d2", positions.CenterField, "8"),
    ...appearance("BX", ground("d3", [positions.Shortstop, positions.FirstBase], "6"))),
  retractEntry("4@A", "3@A", "2@A"),
])

/** Example 8, replay cannot see the third out that would end the half. */
export const brokenHalf = () => game([
  ...strikeout("SSS", "d1"),
  ...appearance("X", fly("d2", positions.CenterField, "8")),
  ...appearance("X", fly("d3", positions.LeftField, "7")),
  ...appearance("BX", single("bumba001", positions.CenterField, "8")),
  ...strikeout("SFS", "b2"),
  ...appearance("X", fly("b3", positions.RightField, "9")),
  ...appearance("B", between([stolenBase(bases.Third)])),
  ...appearance("C", onPitch([caught])),
  ...appearance("BX", ground("d4", [positions.ThirdBase, positions.FirstBase], "56")),
])

/** Example 9, with the same players named as in the other examples. */
export const walkOffGame = () => gameOf([root, ...extraInning.slice(1)])
