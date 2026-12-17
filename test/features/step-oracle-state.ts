// The plain scorer's state (see ./step-oracle.ts): the fields the
// tables show, kept as plain numbers and strings, and the moves every
// event kind shares: the batter at the plate, a fresh plate appearance,
// and the end of a half after three outs.
import { GameEndReason, GameStatusTag, type GameStatus } from
  "../../src/domain/game-status.ts"

/** How the last known pitch ended the plate appearance; "" if it did not. */
export type Ended = "" | "ballFour" | "strikeThree" | "batted" | "plunked"

/** The three bases, first to third: a runner's name, or undefined. */
export type Occupants = readonly [
  string | undefined,
  string | undefined,
  string | undefined,
]

/**
 * What the oracle read on a play: each runner's destination as a code,
 * and the third out as "origin/kind", or "" for none (see
 * ./step-oracle-outs.ts).
 */
export interface PlainPlay {
  readonly codes: Record<string, string>
  readonly thirdOut: string
}

/**
 * The oracle's state. `recorded` says whether a pitch other than a
 * no-pitch was recorded in the plate appearance, which the count checks
 * need (design section 8.3; coordinator ruling R3, item F1). `mayRun`
 * says whether, at the last pitch, the batter could have run on an
 * uncaught third strike (owner ruling R3, point B). `strikeUnseen` says
 * whether that pitch added a strike and left the count unknown, with no
 * observed count since, so that a strikeout now is on it (coordinator
 * ruling R8, F2). `atPitch` is who was
 * on each base at the last pitch, for a ground-rule double (coordinator
 * ruling R6, F1). `play` is what the last event read, if it was a play.
 */
export interface Plain {
  readonly status: GameStatus
  readonly inningStart: Plain["score"]
  readonly actionTaken: boolean
  readonly play?: PlainPlay | undefined
  readonly inning: number
  readonly top: boolean
  readonly outs: number
  readonly score: readonly [number, number]
  readonly bases: Occupants
  readonly due: readonly [number, number]
  readonly balls: number
  readonly strikes: number
  readonly known: boolean
  readonly recorded: boolean
  readonly ended: Ended
  readonly pitchLast: boolean
  readonly mayRun: boolean
  readonly strikeUnseen: boolean
  readonly atPitch: Occupants
}

/** The two batting orders, visitors first. */
export type Orders = readonly [ReadonlyArray<string>, ReadonlyArray<string>]

/** The batter-runner while a play is worked out, before he is named. */
export const atBat = "(at bat)"

/** Empty bases. */
export const emptyBases: Occupants = [undefined, undefined, undefined]

/** The game's first state. */
export const opening: Plain = {
  status: { _tag: GameStatusTag.enums.InProgress },
  inningStart: [0, 0],
  actionTaken: false,
  inning: 1,
  top: true,
  outs: 0,
  score: [0, 0],
  bases: emptyBases,
  due: [0, 0],
  balls: 0,
  strikes: 0,
  known: true,
  recorded: false,
  ended: "",
  pitchLast: false,
  mayRun: false,
  strikeUnseen: false,
  atPitch: emptyBases,
}

/** The side at bat: 0 the visitors, 1 home. */
export const side = (state: Plain) => (state.top ? 0 : 1)

/** The batter at the plate. */
export const batterUp = (state: Plain, orders: Orders): string =>
  orders[side(state)][state.due[side(state)] % 9] ?? ""

/** A fresh plate appearance. */
export const freshPlate = (state: Plain): Plain => ({
  ...state,
  balls: 0,
  strikes: 0,
  known: true,
  recorded: false,
  ended: "",
  pitchLast: false,
  mayRun: false,
  strikeUnseen: false,
  atPitch: emptyBases,
})

/** The player in the batting slot immediately before the leadoff (7.01(b)). */
export const previousBatter = (state: Plain, orders: Orders, back: number) =>
  orders[side(state)][(state.due[side(state)] + 9 - back) % 9]

/** The next half or the game ending after a play (OBR rule 7.01). */
export const overIfThree = (state: Plain, orders: Orders): Plain => {
  const [away, home] = state.score
  if (state.inning >= 9 && !state.top && home > away) {
    return { ...state, status: {
      _tag: GameStatusTag.enums.GameEnded, reason: GameEndReason.enums.WalkOff,
    } }
  }
  if (state.outs < 3) return state
  if (state.inning >= 9 && (home > away || (!state.top && away > home))) {
    return { ...state, status: {
      _tag: GameStatusTag.enums.GameEnded,
      reason: GameEndReason.enums.Regulation,
    } }
  }
  const next = freshPlate({
    ...state, outs: 0, top: !state.top, bases: emptyBases, actionTaken: false,
    inning: state.top ? state.inning : state.inning + 1,
    inningStart: state.top ? state.inningStart : state.score,
  })
  return next.inning < 10 ? next : {
    ...next, bases: [undefined, previousBatter(next, orders, 1), undefined],
  }
}

/** The fields the step's view shows, from the oracle's state. */
export const oracleView = (state: Plain, orders: Orders) => ({
  inn: `${state.top ? "T" : "B"}${String(state.inning)}`,
  out: state.outs,
  bases: state.bases.map((each) => each ?? "-").join(" "),
  score: `${String(state.score[0])}-${String(state.score[1])}`,
  due: batterUp(state, orders),
  count: state.known ? `${String(state.balls)}-${String(state.strikes)}` : "?",
})
