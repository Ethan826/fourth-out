// Builders for the tests of a mark on a play the rules let stand (T06g):
// marked walks, strikeouts, pitches and re-entries, pitch sequences
// written as Retrosheet letters, and box four ledgers replayed whole.
import { assert } from "@effect/vitest"
import { Predicate } from "effect"
import {
  RuleDivergence,
  type DivergenceEntry,
} from "../../src/domain/divergence.ts"
import {
  GameEventKind, type EncodedGameEvent,
} from "../../src/domain/events.ts"
import type { Team } from "../../src/domain/game.ts"
import type { EncodedGameEntry } from "../../src/domain/game-ledger.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import type { SubstitutionRole } from "../../src/domain/positions.ts"
import { ReplayResult } from "../../src/domain/replay.ts"
import { replay } from "../../src/features/replay.ts"
import { appended, pitch, type EncodedBatterPlay } from "./encoded.ts"
import { strikeout, walk } from "./plays.ts"
import { eventRef } from "./step.ts"
import { gameOf } from "./step-rows.ts"
import { player } from "./cards.ts"
import { setupOneA } from "./worked/setup.ts"

/** The kinds of mark. */
export const kinds = RuleDivergence.enums

/** The pitch outcome of each Retrosheet letter these tests use. */
const letters: Readonly<Record<string, PitchOutcome>> = {
  B: PitchOutcome.enums.Ball,
  C: PitchOutcome.enums.CalledStrike,
  S: PitchOutcome.enums.SwingingStrike,
  F: PitchOutcome.enums.Foul,
  X: PitchOutcome.enums.InPlay,
  H: PitchOutcome.enums.HitBatter,
  T: PitchOutcome.enums.FoulTip,
  N: PitchOutcome.enums.NoPitch,
}

/** The pitches of a sequence of letters, such as "BSBBCFB". */
export const pitches = (sequence: string): Array<EncodedGameEvent> =>
  Array.from(sequence, (letter) =>
    pitch(letters[letter] ?? PitchOutcome.enums.Unknown))

/** One pitch, by its letter, marked as going on from the umpire's count. */
export const continued = (
  letter: string,
  balls: number,
  strikes: number,
): EncodedGameEvent => ({
  ...pitch(letters[letter] ?? PitchOutcome.enums.Unknown),
  divergence: {
    kind: kinds.MissedCountContinued,
    umpireCount: { balls, strikes },
  },
})

/** A walk of `batter` marked with `kind`. */
export const markedWalk = (
  batter: string,
  kind: EncodedBatterPlay["divergence"] = kinds.MissedCountWalk,
  more: Partial<EncodedBatterPlay> = {},
) => walk(batter, { ...more, divergence: kind })

/** A strikeout of `batter` marked with `kind`. */
export const markedStrikeout = (
  batter: string,
  kind: EncodedBatterPlay["divergence"] = kinds.MissedCountStrikeout,
  more: Partial<EncodedBatterPlay> = {},
) => strikeout(batter, { ...more, divergence: kind })

/** A substitution marked as an improper re-entry. */
export const reentry = (
  team: Team,
  id: string,
  role: SubstitutionRole,
  slot?: number,
): EncodedGameEvent => ({
  _tag: GameEventKind.enums.Substitution,
  team,
  player: player(id),
  role,
  ...(slot === undefined ? {} : { slot }),
  divergence: kinds.ImproperReentry,
})

/** Box four's setup at 1@A, then one record per event from 2@A. */
export const boxFourLedger = (
  ...events: ReadonlyArray<EncodedGameEvent>
): ReadonlyArray<EncodedGameEntry> => [
  setupOneA, ...appended("1@A", 2, events),
]

/** The replay of a ledger, which must start. */
export const replayed = (ledger: ReadonlyArray<EncodedGameEntry>) => {
  const played = replay(gameOf(ledger))
  return Predicate.isTagged(played, ReplayResult.enums.Replayed)
    ? played
    : assert.fail("setup refused")
}

/** A ledger's game-level list of divergences. */
export const listed = (ledger: ReadonlyArray<EncodedGameEntry>) =>
  replayed(ledger).divergences

/** An expected entry of the list: the reference "8@A#0", kind and rule. */
export const entry = (
  text: string,
  kind: RuleDivergence,
  rule: string,
): DivergenceEntry => ({ event: eventRef(text), kind, rule })
