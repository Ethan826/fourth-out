// Design section 13.9: run timing on a third out. Three prefixes, and the
// plays each is followed by, every play written as the section states
// it. Stored entries only; the plays the step refuses at their own place
// are attempts, kept apart from every ledger.
import { Bases, RunnerOrigins } from "../../../src/domain/bases.ts"
import type { EncodedGameEntry } from "../../../src/domain/game-ledger.ts"
import { PitchOutcomes } from "../../../src/domain/pitch.ts"
import { BatterResults, PlayMarks } from "../../../src/domain/plays.ts"
import { FieldingPositions } from "../../../src/domain/positions.ts"
import {
  batterPlay,
  credit,
  home,
  out,
  pitch,
  reached,
  recordEntry,
  type EncodedBatterPlay,
} from "../encoded.ts"
import { setupOneA } from "./setup.ts"

const { CenterField, FirstBase, RightField, SecondBase, Shortstop, ThirdBase } =
  FieldingPositions

/** Prefix X: one out, D3 on first, D1 on third, D4 at the plate. */
export const prefixX: ReadonlyArray<EncodedGameEntry> = [
  setupOneA,
  recordEntry("2@A", "1@A", "1@A", batterPlay(BatterResults.Single, "d1", { fielders: [CenterField] })),
  recordEntry("3@A", "2@A", "2@A", batterPlay(BatterResults.Strikeout, "d2")),
  recordEntry(
    "4@A",
    "3@A",
    "3@A",
    batterPlay(BatterResults.Single, "d3", {
      fielders: [RightField],
      runners: { [Bases.First]: reached(Bases.Third) },
    }),
  ),
]

/** Prefix Y: prefix X and D4's strikeout; two out, D5 at the plate. */
export const prefixY: ReadonlyArray<EncodedGameEntry> = [
  ...prefixX,
  recordEntry("5@A", "4@A", "4@A", batterPlay(BatterResults.Strikeout, "d4")),
]

/** Prefix Z: two out, D1 on third, D4 at the plate. */
export const prefixZ: ReadonlyArray<EncodedGameEntry> = [
  setupOneA,
  recordEntry("2@A", "1@A", "1@A", batterPlay(BatterResults.Triple, "d1", { fielders: [CenterField] })),
  recordEntry("3@A", "2@A", "2@A", batterPlay(BatterResults.Strikeout, "d2")),
  recordEntry("4@A", "3@A", "3@A", batterPlay(BatterResults.Strikeout, "d3")),
]

/** A prefix followed by `[pitch inPlay, play]` at the next entry. */
const after = (
  prefix: ReadonlyArray<EncodedGameEntry>,
  at: string,
  parent: string,
  play: EncodedBatterPlay,
): ReadonlyArray<EncodedGameEntry> => [
  ...prefix,
  recordEntry(at, parent, parent, pitch(PitchOutcomes.InPlay), play),
]

/** The runner from first out at third, right fielder to third baseman. */
const outAtThird = (order?: number) =>
  out(Bases.Third, { credits: [credit(RightField, ThirdBase)], ...(order === undefined ? {} : { order }) })

/** P's single, with the orders of the crossing and the tag. */
const tagPlay = (crossing?: number, tag?: number) =>
  batterPlay(BatterResults.Single, "d5", {
    fielders: [RightField],
    runners: { [Bases.Third]: home(crossing), [Bases.First]: outAtThird(tag) },
  })

/** The fielder's choice at second, with its orders, mark and force flag. */
const forcePlay = (
  crossing: number,
  force: number,
  more: { mark?: boolean; forceRemoved?: true } = {},
) =>
  batterPlay(BatterResults.FieldersChoice, "d5", {
    fielders: [Shortstop],
    marks: more.mark === true ? [PlayMarks.ForceOut] : [],
    runners: {
      [Bases.Third]: home(crossing),
      [Bases.First]: out(Bases.Second, {
        credits: [credit(Shortstop, SecondBase)],
        order: force,
        ...(more.forceRemoved === undefined ? {} : { forceRemovedAtOut: true }),
      }),
    },
  })

/** The plays on prefix Y at `6@A`. */
export const onPrefixY = {
  P: after(prefixY, "6@A", "5@A", tagPlay(1, 2)),
  Q: after(prefixY, "6@A", "5@A", tagPlay(2, 1)),
  F: after(prefixY, "6@A", "5@A", forcePlay(1, 2, { mark: true })),
  F2: after(prefixY, "6@A", "5@A", forcePlay(2, 1, { mark: true })),
  F0: after(prefixY, "6@A", "5@A", forcePlay(1, 2)),
  O: after(prefixY, "6@A", "5@A", forcePlay(1, 2, { forceRemoved: true })),
  R: after(prefixY, "6@A", "5@A", forcePlay(1, 2)),
} as const

/** The batter out at first, credited as given. */
const batterOut = (credits: ReadonlyArray<ReturnType<typeof credit>>, order?: number) =>
  out(Bases.First, { credits, ...(order === undefined ? {} : { order }) })

/** The runner from first out at second, first baseman to shortstop. */
const runnerOut = (order?: number) =>
  out(Bases.Second, { credits: [credit(FirstBase, Shortstop)], ...(order === undefined ? {} : { order }) })

/** A double play by D4 on prefix X, with the outcomes and marks given. */
const doublePlay = (
  runners: EncodedBatterPlay["runners"],
  marks: EncodedBatterPlay["marks"] = [PlayMarks.DoublePlay],
) =>
  batterPlay(BatterResults.FieldedOut, "d4", { fielders: [FirstBase], marks, runners })

/** The batter's out in M1, first baseman unassisted. */
const batterFirst = (order?: number) => batterOut([credit(FirstBase)], order)

/** The batter's out in M2, shortstop to first baseman. */
const batterLast = (order?: number) => batterOut([credit(Shortstop, FirstBase)], order)

/** The plays on prefix X at `5@A`. */
export const onPrefixX = {
  M1: after(prefixX, "5@A", "4@A", doublePlay({
    [RunnerOrigins.Batter]: batterFirst(1),
    [Bases.Third]: home(2),
    [Bases.First]: runnerOut(3),
  })),
  M2: after(prefixX, "5@A", "4@A", doublePlay({
    [Bases.First]: runnerOut(1),
    [Bases.Third]: home(2),
    [RunnerOrigins.Batter]: batterLast(3),
  })),
  M1c: after(prefixX, "5@A", "4@A", doublePlay({
    [RunnerOrigins.Batter]: batterFirst(1),
    [Bases.First]: runnerOut(2),
  })),
  M2c: after(prefixX, "5@A", "4@A", doublePlay({
    [Bases.First]: runnerOut(1),
    [RunnerOrigins.Batter]: batterLast(2),
  })),
  Mc: after(prefixX, "5@A", "4@A", doublePlay({
    [RunnerOrigins.Batter]: batterFirst(),
    [Bases.First]: runnerOut(),
  })),
  // The marks in the order of PlayMarks, the one spelling of the set.
  McF: after(prefixX, "5@A", "4@A", doublePlay(
    { [RunnerOrigins.Batter]: batterFirst(), [Bases.First]: runnerOut() },
    [PlayMarks.ForceOut, PlayMarks.DoublePlay],
  )),
} as const

/** The `[pitch inPlay, play]` an attempt at the next entry would hold. */
const attempt = (
  ledger: ReadonlyArray<EncodedGameEntry>,
  play: EncodedBatterPlay,
) => ({ ledger, events: [pitch(PitchOutcomes.InPlay), play] })

/**
 * The plays with a crossing and no `order`: P0 on prefix Y, and M1 and M2
 * on prefix X. Each is `PlayOrderMissing` at its own place, so
 * `decideRecord` refuses it and writes nothing (design sections 5.4 and
 * 13.9). Each is an attempt beside the prefix it was tried on, and no
 * stored entry (review mxq6fkan-how1ag, F5).
 */
export const attemptsWithoutOrder = {
  P0: attempt(prefixY, tagPlay()),
  M1WithoutOrder: attempt(prefixX, doublePlay({
    [RunnerOrigins.Batter]: batterFirst(),
    [Bases.Third]: home(),
    [Bases.First]: runnerOut(),
  })),
  M2WithoutOrder: attempt(prefixX, doublePlay({
    [Bases.First]: runnerOut(),
    [Bases.Third]: home(),
    [RunnerOrigins.Batter]: batterLast(),
  })),
} as const

/** T0 and T1's play: the run, then the batter out at first. */
const throwToFirst = (forceRemoved: boolean) =>
  batterPlay(BatterResults.FieldedOut, "d4", {
    fielders: [RightField, FirstBase],
    runners: {
      [Bases.Third]: home(1),
      [RunnerOrigins.Batter]: out(Bases.First, {
        credits: [credit(RightField, FirstBase)],
        order: 2,
        ...(forceRemoved ? { forceRemovedAtOut: true } : {}),
      }),
    },
  })

/** The plays on prefix Z at `5@A`. */
export const onPrefixZ = {
  T0: after(prefixZ, "5@A", "4@A", throwToFirst(false)),
  T1: after(prefixZ, "5@A", "4@A", throwToFirst(true)),
} as const
