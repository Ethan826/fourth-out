// Design section 13.8: calling the game. Stored entries only. A call that
// section 13.8 says `decideRecord` refuses before it is written is kept
// apart from the ledger, as the event the scorer attempted (coordinator
// ruling F4).
import { GameEventKinds } from "../../../src/domain/events.ts"
import { CallReasons } from "../../../src/domain/game.ts"
import type { EncodedGameEntry } from "../../../src/domain/game-ledger.ts"
import { BatterResults } from "../../../src/domain/plays.ts"
import { FieldingPositions } from "../../../src/domain/positions.ts"
import { appended, batterPlay, recordEntry } from "../encoded.ts"
import { baltimoreOrder, detroitOrder, dueForStrikeouts, setupOneA } from "./setup.ts"

/** A strikeout by `batter`. */
const strikeout = (batter: string) => batterPlay(BatterResults.Strikeout, batter)

/** The call, for weather. */
export const calledForWeather = {
  _tag: GameEventKinds.GameCalled,
  reason: CallReasons.Weather,
} as const

/**
 * The batters who strike out from `6@A` to `32@A`: Dwyer, Lowenstein and
 * Murray after Bumbry's home run, then four innings of six strikeouts.
 */
const laterStrikeouts: ReadonlyArray<string> = [
  "b2",
  "b3",
  "murre001",
  ...[0, 1, 2, 3].flatMap((inning) => [
    ...[0, 1, 2].map((each) => detroitOrder[(3 + inning * 3 + each) % 9] ?? ""),
    ...[0, 1, 2].map((each) => baltimoreOrder[(4 + inning * 3 + each) % 9] ?? ""),
  ]),
]

/** Prefix A without its call: five innings, Baltimore ahead 0-1, D7 due. */
const fiveInnings: ReadonlyArray<EncodedGameEntry> = [
  setupOneA,
  ...appended("1@A", 2, ["d1", "d2", "d3"].map(strikeout)),
  recordEntry("5@A", "4@A", "4@A", batterPlay(BatterResults.HomeRun, "bumba001")),
  ...appended("5@A", 6, laterStrikeouts.map(strikeout)),
]

/** Prefix A: the five innings, then `33@A`, the call. */
export const prefixA: ReadonlyArray<EncodedGameEntry> = [
  ...fiveInnings,
  recordEntry("33@A", "32@A", "32@A", calledForWeather),
]

/** Prefix B: twelve strikeouts, two innings, D7 due; the call is refused. */
export const prefixB: ReadonlyArray<EncodedGameEntry> = [
  setupOneA,
  ...appended("1@A", 2, dueForStrikeouts(12).map(strikeout)),
]

/** Prefix C: the visitors take the lead in the open sixth. */
export const prefixC: ReadonlyArray<EncodedGameEntry> = [
  ...fiveInnings,
  recordEntry(
    "33@A",
    "32@A",
    "32@A",
    batterPlay(BatterResults.Single, "d7", {
      fielders: [FieldingPositions.CenterField],
    }),
  ),
  recordEntry("34@A", "33@A", "33@A", batterPlay(BatterResults.HomeRun, "d8")),
]

/** Prefix D: D7's home run ties the game 1-1. */
export const prefixD: ReadonlyArray<EncodedGameEntry> = [
  ...fiveInnings,
  recordEntry("33@A", "32@A", "32@A", batterPlay(BatterResults.HomeRun, "d7")),
]

/**
 * The calls refused before anything is written: after prefix B, prefix C
 * (at `35@A`) and prefix D (at `34@A`). Each is the call above.
 */
export const refusedCalls = {
  afterB: calledForWeather,
  afterC: calledForWeather,
  afterD: calledForWeather,
} as const
