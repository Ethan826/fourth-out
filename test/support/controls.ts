// Fixed controls: one legal encoded value of every event kind, with every
// optional field present, and the setups of the three kinds of lineup.
// Refusal tests change one fact of a control and assert where the decoder
// points; the controls themselves must decode.
import {
  Base,
  DestinationKind,
  PlateBase,
  RunnerOrigin,
} from "../../src/domain/bases.ts"
import {
  GameEventKind,
  type EncodedGameEvent,
} from "../../src/domain/events.ts"
import {
  CallReason,
  Team,
  type EncodedGameSetup,
} from "../../src/domain/game.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import {
  BattedBallType,
  BatterResult,
  PlayMark,
  RbiMark,
  RunMark,
  RunnerPlayKind,
  RunnerPlayTiming,
} from "../../src/domain/plays.ts"
import {
  FieldingPosition,
  SubstitutionRoleTag,
} from "../../src/domain/positions.ts"
import type { EncodedOf, EncodedOutcome } from "./encoded.ts"
import { boxFourSetup } from "./worked/setup.ts"

const { Catcher, FirstBase, Pitcher, SecondBase, Shortstop } =
  FieldingPosition.enums

/** A part with a base: a caught stealing of second, catcher to second. */
export const caughtStealingPart = {
  _tag: RunnerPlayKind.enums.CaughtStealing,
  base: Base.enums.Second,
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
export const reachedOutcome: OutcomeTo<typeof DestinationKind.enums.Reached> = {
  _tag: DestinationKind.enums.Reached,
  base: Base.enums.Third,
  credits: [creditGroup],
  cause: caughtStealingPart,
}

/** A `home` outcome with every field. */
export const homeOutcome: OutcomeTo<typeof DestinationKind.enums.Home> = {
  _tag: DestinationKind.enums.Home,
  credits: [],
  cause: { _tag: RunnerPlayKind.enums.WildPitch, fielders: [] },
  order: 1,
  runMark: RunMark.enums.TeamUnearned,
  rbi: RbiMark.enums.Denied,
}

/** An `out` outcome with every field. */
export const outOutcome: OutcomeTo<typeof DestinationKind.enums.Out> = {
  _tag: DestinationKind.enums.Out,
  at: PlateBase.enums.HomePlate,
  credits: [creditGroup],
  cause: caughtStealingPart,
  order: 2,
  forceRemovedAtOut: true,
}

/** A pitch with both markers. */
export const pitchControl: EncodedOf<typeof GameEventKind.enums.Pitch> = {
  _tag: GameEventKind.enums.Pitch,
  outcome: PitchOutcome.enums.FoulTipOnBunt,
  catcherBlocked: true,
  runnerGoing: true,
}

/** A pickoff throw by the catcher. */
export const pickoffThrowControl: EncodedOf<
  typeof GameEventKind.enums.PickoffThrow
> = {
  _tag: GameEventKind.enums.PickoffThrow,
  base: Base.enums.Third,
  byCatcher: true,
}

/** A runner play with two parts and an outcome for every runner. */
export const runnerPlayControl: EncodedOf<
  typeof GameEventKind.enums.RunnerPlay
> = {
  _tag: GameEventKind.enums.RunnerPlay,
  parts: [
    {
      _tag: RunnerPlayKind.enums.StolenBase,
      base: PlateBase.enums.HomePlate,
      fielders: [],
    },
    {
      _tag: RunnerPlayKind.enums.Pickoff,
      base: Base.enums.First,
      fielders: [Pitcher, FirstBase],
    },
  ],
  timing: RunnerPlayTiming.enums.BetweenPitches,
  runners: {
    [Base.enums.First]: reachedOutcome,
    [Base.enums.Second]: outOutcome,
    [Base.enums.Third]: homeOutcome,
  },
}

/** A batter play with every field, and an outcome for every runner. */
export const batterPlayControl: EncodedOf<
  typeof GameEventKind.enums.BatterPlay
> = {
  _tag: GameEventKind.enums.BatterPlay,
  result: BatterResult.enums.FieldersChoice,
  fielders: [Shortstop, SecondBase],
  assertedBatter: "murre001",
  alongside: [caughtStealingPart],
  battedBall: { type: BattedBallType.enums.GroundBunt, location: "56" },
  marks: [PlayMark.enums.ForceOut, PlayMark.enums.SacrificeHit],
  runners: {
    [RunnerOrigin.enums.Batter]: reachedOutcome,
    [Base.enums.First]: outOutcome,
    [Base.enums.Second]: homeOutcome,
    [Base.enums.Third]: homeOutcome,
  },
}

/** A substitution with a slot. */
export const substitutionControl: EncodedOf<
  typeof GameEventKind.enums.Substitution
> = {
  _tag: GameEventKind.enums.Substitution,
  team: Team.enums.HomeTeam,
  player: { id: "pr", name: "PR" },
  slot: 9,
  role: {
    _tag: SubstitutionRoleTag.enums.Fielder,
    position: FieldingPosition.enums.LeftField,
  },
}

/** An observed count at its largest. */
export const observedCountControl: EncodedOf<
  typeof GameEventKind.enums.ObservedCount
> = {
  _tag: GameEventKind.enums.ObservedCount,
  balls: 3,
  strikes: 2,
}

/** A responsibility override. */
export const overrideControl: EncodedOf<
  typeof GameEventKind.enums.ResponsibilityOverride
> = {
  _tag: GameEventKind.enums.ResponsibilityOverride,
  base: Base.enums.Second,
  responsiblePitcher: "morrj001",
}

/** A called game. */
export const gameCalledControl: EncodedOf<
  typeof GameEventKind.enums.GameCalled
> = {
  _tag: GameEventKind.enums.GameCalled,
  reason: CallReason.enums.Curfew,
}

/** A comment. */
export const commentControl: EncodedOf<typeof GameEventKind.enums.Comment> = {
  _tag: GameEventKind.enums.Comment,
  text: "rain delay",
}

/** The reserved batting-order adjustment. */
export const adjustmentControl: EncodedOf<
  typeof GameEventKind.enums.BattingOrderAdjustment
> = {
  _tag: GameEventKind.enums.BattingOrderAdjustment,
}

/** The control of each event kind. */
export const eventControls: Readonly<Record<string, EncodedGameEvent>> = {
  [GameEventKind.enums.Pitch]: pitchControl,
  [GameEventKind.enums.PickoffThrow]: pickoffThrowControl,
  [GameEventKind.enums.RunnerPlay]: runnerPlayControl,
  [GameEventKind.enums.BatterPlay]: batterPlayControl,
  [GameEventKind.enums.Substitution]: substitutionControl,
  [GameEventKind.enums.ObservedCount]: observedCountControl,
  [GameEventKind.enums.ResponsibilityOverride]: overrideControl,
  [GameEventKind.enums.GameCalled]: gameCalledControl,
  [GameEventKind.enums.Comment]: commentControl,
  [GameEventKind.enums.BattingOrderAdjustment]: adjustmentControl,
}

/** The setup of section 13: both teams with a separate designated hitter. */
export const separateDesignatedHitter: EncodedGameSetup = boxFourSetup

/** The visitors' card of section 13. */
const visitors = boxFourSetup.lineups[Team.enums.VisitingTeam]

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
  lineups: {
    ...boxFourSetup.lineups,
    [Team.enums.VisitingTeam]: noDesignatedHitterCard,
  },
}

/** The setup with the visitors' pitcher as their designated hitter (5.11(b)). */
export const pitcherAsDesignatedHitter: EncodedGameSetup = {
  ...boxFourSetup,
  lineups: {
    ...boxFourSetup.lineups,
    [Team.enums.VisitingTeam]: {
      ...noDesignatedHitterCard,
      designatedHitterSlot: 7,
    },
  },
}
