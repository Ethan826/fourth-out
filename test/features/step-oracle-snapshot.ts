import { Option } from "effect"
import { Half, Team } from "../../src/domain/game.ts"
import { PendingResult } from "../../src/domain/pitch.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import type { GameState, TeamLineup } from "../../src/domain/state.ts"
import type { Scorer } from "./step-oracle-game.ts"
import type { ScorerLineup } from "./step-oracle-lineups.ts"
import { baseKeys, countOf } from "./step-oracle-records.ts"
import { side, type Ended } from "./step-oracle-state.ts"

const V = Team.enums.VisitingTeam
const H = Team.enums.HomeTeam
const positions = Object.values(FieldingPosition.enums)
const pending: Readonly<Record<Ended, PendingResult>> = {
  "": PendingResult.enums.Open,
  ballFour: PendingResult.enums.FourthBall,
  strikeThree: PendingResult.enums.ThirdStrike,
  batted: PendingResult.enums.BallInPlay,
  plunked: PendingResult.enums.PitchHitBatter,
}

/** The plain scorer's lineup expressed in the state of section 8.1. */
const expectedLineup = (side: ScorerLineup) => ({
  slots: side.batters,
  fielders: Object.fromEntries(positions.map((pos) =>
    [pos, Option.fromNullishOr(side.defense.get(pos))])),
  designatedHitterSlot: Option.fromNullishOr(side.dhSlot),
  designatedHitterStatus: side.status,
  dualRoleStarter: Option.fromNullishOr(side.starter),
  pitcherMayNotReturn: side.cannotPitch,
  displaced: [...side.lostAssignments].sort(),
  pitchersInRun: [...side.mound].sort(),
  left: [...side.gone].sort(),
  slotsHeld: Object.fromEntries(side.orderHistory),
})

/** Express every scored field in the section 8.1 shape for comparison. */
export const expectedState = (scorer: Scorer) => {
  const { plain, lineups } = scorer
  const third = plain.ended === "strikeThree" || plain.strikeUnseen
  return {
    status: plain.status,
    inning: plain.inning,
    half: plain.top ? Half.enums.Top : Half.enums.Bottom,
    outs: plain.outs,
    score: { [V]: plain.score[0], [H]: plain.score[1] },
    inningStartScore: {
      [V]: plain.inningStart[0], [H]: plain.inningStart[1],
    },
    bases: Object.fromEntries(baseKeys.map((base, index) =>
      [base, Option.fromNullishOr(scorer.bases[index])])),
    lineups: {
      [V]: expectedLineup(lineups[0]), [H]: expectedLineup(lineups[1]),
    },
    due: { [V]: plain.due[0] + 1, [H]: plain.due[1] + 1 },
    plateAppearance: {
      batter: lineups[side(plain)].batters[plain.due[side(plain)]],
      firstEvent: Option.fromNullishOr(scorer.first),
      count: countOf(plain),
      pitchRecorded: plain.recorded,
      pending: pending[plain.ended],
      afterPitch: plain.pitchLast,
      pitchers: scorer.pitching.entries,
      batters: scorer.batting.entries,
      pitcherParticipated: scorer.pitching.used,
      batterParticipated: scorer.batting.used,
      mayRunOnThirdStrike: third ? Option.some(plain.mayRun) : Option.none(),
      runnersAtPitch: Object.fromEntries(baseKeys.map((base, index) =>
        [base, Option.fromNullishOr(plain.atPitch[index])])),
    },
  }
}

/** A section 8.1 lineup with its unordered player lists sorted. */
const orderedLists = (lineup: TeamLineup): TeamLineup => ({
  ...lineup,
  displaced: [...lineup.displaced].sort(),
  pitchersInRun: [...lineup.pitchersInRun].sort(),
  left: [...lineup.left].sort(),
})

/** The entire applied state, in the same list order as the oracle (8.1). */
export const actualState = (state: GameState): GameState => ({
  ...state,
  lineups: {
    [V]: orderedLists(state.lineups[V]), [H]: orderedLists(state.lineups[H]),
  },
})
