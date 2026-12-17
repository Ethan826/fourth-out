// The count of design section 8.3 (claim C1, property P11): every pitch
// outcome at 0-0, at 3-2 and at an unknown count, against tables written
// out by hand, and generated pitch lists against a direct count written
// here from the table of section 8.3, not from count.ts.
import { describe, expect, it } from "@effect/vitest"
import { Arbitrary, Option, Record as Rec, Schema } from "effect"
import {
  PendingResult,
  PitchOutcome,
  countEffectOf,
  type Count,
} from "../../src/domain/pitch.ts"
import {
  countStateAfter,
  startingCount,
} from "../../src/features/count.ts"

const P = PitchOutcome.enums
const R = PendingResult.enums

/** A known count. */
const known = (balls: number, strikes: number): Count =>
  Option.some({ balls, strikes })

/** The unknown count. */
const unknown: Count = Option.none()

/** One row: the count after the pitch, and the pending result after it. */
type Row = readonly [Count, PendingResult]

/** Every outcome at 0-0, by hand. */
const fromNothing: Readonly<Record<PitchOutcome, Row>> = {
  [P.Ball]: [known(1, 0), R.Open],
  [P.CalledStrike]: [known(0, 1), R.Open],
  [P.SwingingStrike]: [known(0, 1), R.Open],
  [P.Foul]: [known(0, 1), R.Open],
  [P.FoulTip]: [known(0, 1), R.Open],
  [P.FoulBunt]: [known(0, 1), R.Open],
  [P.MissedBunt]: [known(0, 1), R.Open],
  [P.FoulTipOnBunt]: [known(0, 1), R.Open],
  [P.InPlay]: [known(0, 0), R.BallInPlay],
  [P.HitBatter]: [known(0, 0), R.PitchHitBatter],
  [P.IntentionalBall]: [known(1, 0), R.Open],
  [P.Pitchout]: [known(1, 0), R.Open],
  [P.SwingingOnPitchout]: [known(0, 1), R.Open],
  [P.FoulOnPitchout]: [known(0, 1), R.Open],
  [P.InPlayOnPitchout]: [known(0, 0), R.BallInPlay],
  [P.AutomaticStrike]: [known(0, 1), R.Open],
  [P.AutomaticBall]: [known(1, 0), R.Open],
  [P.StrikeOfUnknownType]: [known(0, 1), R.Open],
  [P.Unknown]: [unknown, R.Open],
  [P.NoPitch]: [known(0, 0), R.Open],
}

/** Every outcome at 3-2, by hand. */
const fromFull: Readonly<Record<PitchOutcome, Row>> = {
  [P.Ball]: [known(4, 2), R.FourthBall],
  [P.CalledStrike]: [known(3, 3), R.ThirdStrike],
  [P.SwingingStrike]: [known(3, 3), R.ThirdStrike],
  [P.Foul]: [known(3, 2), R.Open],
  [P.FoulTip]: [known(3, 3), R.ThirdStrike],
  [P.FoulBunt]: [known(3, 3), R.ThirdStrike],
  [P.MissedBunt]: [known(3, 3), R.ThirdStrike],
  [P.FoulTipOnBunt]: [known(3, 3), R.ThirdStrike],
  [P.InPlay]: [known(3, 2), R.BallInPlay],
  [P.HitBatter]: [known(3, 2), R.PitchHitBatter],
  [P.IntentionalBall]: [known(4, 2), R.FourthBall],
  [P.Pitchout]: [known(4, 2), R.FourthBall],
  [P.SwingingOnPitchout]: [known(3, 3), R.ThirdStrike],
  [P.FoulOnPitchout]: [known(3, 2), R.Open],
  [P.InPlayOnPitchout]: [known(3, 2), R.BallInPlay],
  [P.AutomaticStrike]: [known(3, 3), R.ThirdStrike],
  [P.AutomaticBall]: [known(4, 2), R.FourthBall],
  [P.StrikeOfUnknownType]: [known(3, 3), R.ThirdStrike],
  [P.Unknown]: [unknown, R.Open],
  [P.NoPitch]: [known(3, 2), R.Open],
}

/** Every outcome at an unknown count, by hand: it stays unknown. */
const fromUnknown: Readonly<Record<PitchOutcome, Row>> = {
  [P.Ball]: [unknown, R.Open],
  [P.CalledStrike]: [unknown, R.Open],
  [P.SwingingStrike]: [unknown, R.Open],
  [P.Foul]: [unknown, R.Open],
  [P.FoulTip]: [unknown, R.Open],
  [P.FoulBunt]: [unknown, R.Open],
  [P.MissedBunt]: [unknown, R.Open],
  [P.FoulTipOnBunt]: [unknown, R.Open],
  [P.InPlay]: [unknown, R.BallInPlay],
  [P.HitBatter]: [unknown, R.PitchHitBatter],
  [P.IntentionalBall]: [unknown, R.Open],
  [P.Pitchout]: [unknown, R.Open],
  [P.SwingingOnPitchout]: [unknown, R.Open],
  [P.FoulOnPitchout]: [unknown, R.Open],
  [P.InPlayOnPitchout]: [unknown, R.BallInPlay],
  [P.AutomaticStrike]: [unknown, R.Open],
  [P.AutomaticBall]: [unknown, R.Open],
  [P.StrikeOfUnknownType]: [unknown, R.Open],
  [P.Unknown]: [unknown, R.Open],
  [P.NoPitch]: [unknown, R.Open],
}

describe("the count of section 8.3, every outcome", () => {
  it("covers every outcome in each table", () => {
    const outcomes = [...Rec.values(PitchOutcome.enums)].sort()
    for (const table of [fromNothing, fromFull, fromUnknown]) {
      expect(Object.keys(table).sort()).toEqual(outcomes)
    }
  })

  it.each([
    ["0-0", known(0, 0), fromNothing],
    ["3-2", known(3, 2), fromFull],
    ["an unknown count", unknown, fromUnknown],
  ] as const)("at %s", (_, before, table) => {
    for (const [outcome, [count, pending]] of Object.entries(table)) {
      const pitch = Schema.decodeUnknownOption(PitchOutcome)(outcome)
      expect(Option.isSome(pitch)).toBe(true)
      Option.map(pitch, (each) => {
        const { count: after, pending: pendingNow } =
          countStateAfter(before, countEffectOf[each])
        expect([outcome, after]).toEqual([outcome, count])
        expect([outcome, pendingNow]).toEqual([outcome, pending])
      })
    }
  })

  it("a plate appearance starts at 0-0", () => {
    expect(startingCount).toEqual(known(0, 0))
  })
})

/** The outcomes that add a ball, from the table of section 8.3. */
const balls: ReadonlyArray<string> = [
  P.Ball,
  P.IntentionalBall,
  P.Pitchout,
  P.AutomaticBall,
]

/** The outcomes that add a strike whatever the count. */
const strikes: ReadonlyArray<string> = [
  P.CalledStrike, P.SwingingStrike, P.AutomaticStrike, P.StrikeOfUnknownType,
  P.MissedBunt, P.SwingingOnPitchout, P.FoulTip, P.FoulTipOnBunt, P.FoulBunt,
]

/** The outcomes that add a strike below two strikes only. */
const fouls: ReadonlyArray<string> = [P.Foul, P.FoulOnPitchout]

/** A direct count of a pitch list from 0-0, as a pair, or "?" when unknown. */
const directCount = (pitches: ReadonlyArray<string>): string => {
  let ball = 0
  let strike = 0
  let seen = true
  for (const pitch of pitches) {
    if (pitch === P.Unknown) seen = false
    if (balls.includes(pitch)) ball += 1
    if (strikes.includes(pitch)) strike += 1
    if (fouls.includes(pitch) && strike < 2) strike += 1
  }
  return seen ? `${String(ball)}-${String(strike)}` : "?"
}

/** A count written as the direct count writes it. */
const written = (count: Count): string =>
  Option.match(count, {
    onNone: () => "?",
    onSome: ({ balls: ball, strikes: strike }) =>
      `${String(ball)}-${String(strike)}`,
  })

/**
 * The outcomes that end a plate appearance; the rest never do, so a list
 * may hold any run of them.
 */
const ending: ReadonlyArray<string> = [
  P.InPlay,
  P.InPlayOnPitchout,
  P.HitBatter,
]
const continuing = Rec.values(PitchOutcome.enums).filter(
  (outcome) => !ending.includes(outcome),
)

/** Lists of up to six continuing pitches. */
const pitchLists = Arbitrary.array(
  Arbitrary.schema(Schema.Literals(continuing)),
  { maxLength: 6 },
)

const countOfPitch = (before: Count, outcome: PitchOutcome): Count =>
  countStateAfter(before, countEffectOf[outcome]).count

describe("property P11: the count comes from the pitches", () => {
  it("F F F is 0-2; a count with a strike for every foul gives 0-3", () => {
    const fff = [P.Foul, P.Foul, P.Foul].reduce(countOfPitch, startingCount)
    expect(written(fff)).toBe("0-2")
  })

  it.prop(
    "countStateAfter over a generated list equals a direct count",
    [pitchLists],
    ([pitches]) => {
      const counted = pitches.reduce(countOfPitch, startingCount)
      expect(written(counted)).toBe(directCount(pitches))
    },
    { arbitrary: { runs: 300 } },
  )
})
