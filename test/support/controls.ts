// Fixed controls: one legal encoded value of every event kind, with every
// optional field present, and the setups of the three kinds of lineup.
// Refusal tests change one fact of a control and assert where the decoder
// points; the controls themselves must decode.
import {
  Bases,
  DestinationKinds,
  PlateBases,
  RunnerOrigins,
} from "../../src/domain/bases.ts"
import { GameEventKinds, type EncodedGameEvent } from "../../src/domain/events.ts"
import { CallReasons, Teams, type EncodedGameSetup } from "../../src/domain/game.ts"
import { PitchOutcomes } from "../../src/domain/pitch.ts"
import {
  BattedBallTypes,
  BatterResults,
  PlayMarks,
  RbiMarks,
  RunMarks,
  RunnerPlayKinds,
  RunnerPlayTimings,
} from "../../src/domain/plays.ts"
import {
  FieldingPositions,
  SubstitutionRoles,
} from "../../src/domain/positions.ts"
import type { EncodedOf, EncodedOutcome } from "./encoded.ts"
import { boxFourSetup } from "./worked/setup.ts"

const { Catcher, FirstBase, Pitcher, SecondBase, Shortstop } = FieldingPositions

/** A part with a base: a caught stealing of second, catcher to second. */
export const caughtStealingPart = {
  _tag: RunnerPlayKinds.CaughtStealing,
  base: Bases.Second,
  fielders: [Catcher, SecondBase],
} as const

/** A credit group with an error: shortstop, then the first baseman's error. */
const creditGroup = {
  handlers: [
    { position: Shortstop, madeError: false },
    { position: FirstBase, madeError: true },
  ],
  throwingError: true,
} as const

/** The encoded outcome of one destination. */
type OutcomeTo<K> = Extract<EncodedOutcome, { readonly _tag: K }>

/** A `reached` outcome with every field. */
export const reachedOutcome: OutcomeTo<typeof DestinationKinds.Reached> = {
  _tag: DestinationKinds.Reached,
  base: Bases.Third,
  credits: [creditGroup],
  cause: caughtStealingPart,
}

/** A `home` outcome with every field. */
export const homeOutcome: OutcomeTo<typeof DestinationKinds.Home> = {
  _tag: DestinationKinds.Home,
  credits: [],
  cause: { _tag: RunnerPlayKinds.WildPitch, fielders: [] },
  order: 1,
  runMark: RunMarks.TeamUnearned,
  rbi: RbiMarks.Denied,
}

/** An `out` outcome with every field. */
export const outOutcome: OutcomeTo<typeof DestinationKinds.Out> = {
  _tag: DestinationKinds.Out,
  at: PlateBases.HomePlate,
  credits: [creditGroup],
  cause: caughtStealingPart,
  order: 2,
  forceRemovedAtOut: true,
}

/** A pitch with both markers. */
export const pitchControl: EncodedOf<typeof GameEventKinds.Pitch> = {
  _tag: GameEventKinds.Pitch,
  outcome: PitchOutcomes.FoulTipOnBunt,
  catcherBlocked: true,
  runnerGoing: true,
}

/** A pickoff throw by the catcher. */
export const pickoffThrowControl: EncodedOf<typeof GameEventKinds.PickoffThrow> = {
  _tag: GameEventKinds.PickoffThrow,
  base: Bases.Third,
  byCatcher: true,
}

/** A runner play with two parts and an outcome for every runner. */
export const runnerPlayControl: EncodedOf<typeof GameEventKinds.RunnerPlay> = {
  _tag: GameEventKinds.RunnerPlay,
  parts: [
    { _tag: RunnerPlayKinds.StolenBase, base: PlateBases.HomePlate, fielders: [] },
    { _tag: RunnerPlayKinds.Pickoff, base: Bases.First, fielders: [Pitcher, FirstBase] },
  ],
  timing: RunnerPlayTimings.BetweenPitches,
  runners: {
    [Bases.First]: reachedOutcome,
    [Bases.Second]: outOutcome,
    [Bases.Third]: homeOutcome,
  },
}

/** A batter play with every field, and an outcome for every runner. */
export const batterPlayControl: EncodedOf<typeof GameEventKinds.BatterPlay> = {
  _tag: GameEventKinds.BatterPlay,
  result: BatterResults.FieldersChoice,
  fielders: [Shortstop, SecondBase],
  assertedBatter: "murre001",
  alongside: [caughtStealingPart],
  battedBall: { type: BattedBallTypes.GroundBunt, location: "56" },
  marks: [PlayMarks.ForceOut, PlayMarks.SacrificeHit],
  runners: {
    [RunnerOrigins.Batter]: reachedOutcome,
    [Bases.First]: outOutcome,
    [Bases.Second]: homeOutcome,
    [Bases.Third]: homeOutcome,
  },
}

/** A substitution with a slot. */
export const substitutionControl: EncodedOf<typeof GameEventKinds.Substitution> = {
  _tag: GameEventKinds.Substitution,
  team: Teams.HomeTeam,
  player: { id: "pr", name: "PR" },
  slot: 9,
  role: { _tag: SubstitutionRoles.Fielder, position: FieldingPositions.LeftField },
}

/** An observed count at its largest. */
export const observedCountControl: EncodedOf<typeof GameEventKinds.ObservedCount> = {
  _tag: GameEventKinds.ObservedCount,
  balls: 3,
  strikes: 2,
}

/** A responsibility override. */
export const overrideControl: EncodedOf<typeof GameEventKinds.ResponsibilityOverride> = {
  _tag: GameEventKinds.ResponsibilityOverride,
  base: Bases.Second,
  responsiblePitcher: "morrj001",
}

/** A called game. */
export const gameCalledControl: EncodedOf<typeof GameEventKinds.GameCalled> = {
  _tag: GameEventKinds.GameCalled,
  reason: CallReasons.Curfew,
}

/** A comment. */
export const commentControl: EncodedOf<typeof GameEventKinds.Comment> = {
  _tag: GameEventKinds.Comment,
  text: "rain delay",
}

/** The reserved batting-order adjustment. */
export const adjustmentControl: EncodedOf<typeof GameEventKinds.BattingOrderAdjustment> = {
  _tag: GameEventKinds.BattingOrderAdjustment,
}

/** The control of each event kind. */
export const eventControls: Readonly<Record<string, EncodedGameEvent>> = {
  [GameEventKinds.Pitch]: pitchControl,
  [GameEventKinds.PickoffThrow]: pickoffThrowControl,
  [GameEventKinds.RunnerPlay]: runnerPlayControl,
  [GameEventKinds.BatterPlay]: batterPlayControl,
  [GameEventKinds.Substitution]: substitutionControl,
  [GameEventKinds.ObservedCount]: observedCountControl,
  [GameEventKinds.ResponsibilityOverride]: overrideControl,
  [GameEventKinds.GameCalled]: gameCalledControl,
  [GameEventKinds.Comment]: commentControl,
  [GameEventKinds.BattingOrderAdjustment]: adjustmentControl,
}

/** The setup of section 13: both teams with a separate designated hitter. */
export const separateDesignatedHitter: EncodedGameSetup = boxFourSetup

/** The visitors' card of section 13. */
const visitors = boxFourSetup.lineups[Teams.VisitingTeam]

/** A card with no designated hitter: Morris bats seventh in place of D7. */
const noDesignatedHitterCard = {
  slots: [
    visitors.slots[0],
    visitors.slots[1],
    visitors.slots[2],
    visitors.slots[3],
    visitors.slots[4],
    visitors.slots[5],
    visitors.fielders[Pitcher],
    visitors.slots[7],
    visitors.slots[8],
  ],
  fielders: visitors.fielders,
} as const

/** The setup with the visitors under no designated hitter. */
export const noDesignatedHitter: EncodedGameSetup = {
  ...boxFourSetup,
  lineups: { ...boxFourSetup.lineups, [Teams.VisitingTeam]: noDesignatedHitterCard },
}

/** The setup with the visitors' pitcher as their designated hitter (5.11(b)). */
export const pitcherAsDesignatedHitter: EncodedGameSetup = {
  ...boxFourSetup,
  lineups: {
    ...boxFourSetup.lineups,
    [Teams.VisitingTeam]: { ...noDesignatedHitterCard, designatedHitterSlot: 7 },
  },
}
