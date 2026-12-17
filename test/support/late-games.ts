import { Base } from "../../src/domain/bases.ts"
import { GameEventKind, type EncodedGameEvent } from
  "../../src/domain/events.ts"
import { Team, type EncodedGameSetup } from "../../src/domain/game.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import type { LineupKind } from "./cards.ts"
import { parkMiller, playScript } from "./games.ts"
import { ball, comment, home, play, strikeout, walk } from "./plays.ts"
import { lineupSetup } from "./substitutions.ts"
import { calledForWeather } from "./worked/section-13-8.ts"

const setup = lineupSetup("separate", "pitcherAsHitter")
type Slots = EncodedGameSetup["lineups"][Team]["slots"]
const orders: readonly [Slots, Slots] = [
  setup.lineups[Team.enums.VisitingTeam].slots,
  setup.lineups[Team.enums.HomeTeam].slots,
]

/**
 * Build late-inning scripts through real plate appearances, then keep
 * recording after the ending. Seed selects the terminal scenario and
 * how many early runs each side scores (OBR rules 7.01 and 7.02).
 */
export const lateGame = (seed: number, tail: ReadonlyArray<number> = []) => {
  const events: Array<EncodedGameEvent> = [calledForWeather]
  const appearances = [0, 0]
  let side: 0 | 1 = 0
  const next = (record: (batter: string) => EncodedGameEvent) => {
    const slot = appearances[side] ?? 0
    const batter = orders[side][slot % 9]?.id ?? ""
    appearances[side] = slot + 1
    events.push(record(batter))
  }
  const homer = () => {
    next((batter) => play(BatterResult.enums.HomeRun, batter))
  }
  const finishHalf = () => {
    for (let out = 0; out < 3; out += 1) next(strikeout)
    side = side === 0 ? 1 : 0
  }
  const finishInnings = (count: number) => {
    for (let half = 0; half < count * 2; half += 1) finishHalf()
  }
  const runs = Math.floor(seed / 4) % 3
  for (let half = 0; half < 2; half += 1) {
    for (let run = 0; run < runs; run += 1) homer()
    finishHalf()
  }
  finishInnings(4)
  events.push(calledForWeather)
  finishLate(seed % 4, { events, next, homer, finishHalf, finishInnings })
  events.push(comment("final"), ball)
  return playScript(tail, { setup, prefix: events })
}

interface Scorebook {
  readonly events: Array<EncodedGameEvent>
  readonly next: (record: (batter: string) => EncodedGameEvent) => void
  readonly homer: () => void
  readonly finishHalf: () => void
  readonly finishInnings: (count: number) => void
}

/** Exercise regulation, call, walk-off and extra-inning endings (7.01). */
const finishLate = (
  ending: number, { events, next, homer, finishHalf, finishInnings }: Scorebook,
) => {
  if (ending === 0) {
    homer()
    events.push(calledForWeather)
    finishInnings(4)
  } else if (ending === 1) {
    finishInnings(2)
    finishHalf()
    homer()
    finishHalf()
    events.push(ball, ball, ball, ball, calledForWeather)
    next(walk)
    events.push(calledForWeather)
  } else if (ending === 2) {
    finishInnings(3)
    finishHalf()
    next(walk)
    next(walk)
    next((batter) => play(BatterResult.enums.Single, batter, {
      runners: { [Base.enums.Second]: home(), [Base.enums.First]: home() },
    }))
  } else {
    finishInnings(4)
    events.push({ _tag: GameEventKind.enums.PlacedRunner, player: "v8" })
    events.push({ _tag: GameEventKind.enums.PlacedRunner, player: "v7" })
    finishInnings(1)
    finishHalf()
    homer()
  }
}

/** A legal late start under OBR 7.01, with visitors first in both pairs. */
export interface LateGameCase {
  readonly cards: readonly [LineupKind, LineupKind]
  readonly inning: number
  readonly score: readonly [0 | 1, 0 | 1]
  readonly seed: number
}

/** Three strikeouts per half, with an optional solo home run in the second. */
const earlyHalf = (slots: Slots, inning: number, run: 0 | 1) => {
  const outs = 3
  const battingOffset = (inning - 1) * outs + (inning > 2 ? run : 0)
  const scores = inning === 2 && run === 1
  return Array.from({ length: outs + Number(scores) }, (_, index) => {
    const batter = slots[(battingOffset + index) % slots.length]?.id ?? ""
    return scores && index === 0
      ? play(BatterResult.enums.HomeRun, batter) : strikeout(batter)
  })
}

/** Replay a legal prefix, then draw 70 events from the game generator (8.5). */
export const randomLateGame = ({
  cards, inning, score, seed,
}: LateGameCase) => {
  const setup = lineupSetup(cards[1], cards[0])
  const visiting = setup.lineups[Team.enums.VisitingTeam].slots
  const homeSlots = setup.lineups[Team.enums.HomeTeam].slots
  const prefix = Array.from({ length: inning - 1 }, (_, index) => [
    ...earlyHalf(visiting, index + 1, score[0]),
    ...earlyHalf(homeSlots, index + 1, score[1]),
  ]).flat()
  let next = seed
  const script = Array.from({ length: 70 }, () => {
    next = parkMiller(next)
    return next
  })
  const rows = playScript(script, { setup, prefix })
  return {
    prefix: rows.slice(0, prefix.length),
    random: rows.slice(prefix.length),
  }
}
