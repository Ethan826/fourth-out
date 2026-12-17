// The generated games reach the cases T05 adds (task, Properties): each
// third-out kind, the open kind, a crossing that did not count, a
// foul-fly error, and a batter left at the plate by a third out on the
// bases, or by a foul-fly error that ends the half, who then opens his
// team's next half; and a strikeout whose stated batter became a
// runner, both accepted and refused as BatterMayNotRun (owner ruling R3,
// points A and B), the refusal also after an automatic third strike; and
// a ground-rule double after a runner play that moved a runner since the
// in-play pitch (coordinator ruling R6). The same fixed scripts as
// ./step-properties.test.ts, each checked against the oracle, the
// balance and the batting order.
import { describe, expect, it } from "@effect/vitest"
import { Match, Option, Predicate, Result } from "effect"
import { Base, DestinationKind } from "../../src/domain/bases.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import type { RunnerOutcome } from "../../src/domain/outcomes.ts"
import { PendingResult, PitchOutcome } from "../../src/domain/pitch.ts"
import { BatterResult, ThirdOutKind } from "../../src/domain/plays.ts"
import {
  BatterMayNotRun,
  type Inconsistency,
} from "../../src/features/step.ts"
import type { GameState } from "../../src/domain/state.ts"
import {
  batting,
  checkBalance,
  checkBattingOrder,
  checkOracle,
  checkRows,
  isFoulFlyError,
  uncounted,
} from "../support/game-checks.ts"
import { parkMiller, playScript, type Stepped } from "../support/games.ts"

/** The largest script number. */
const largest = 1_000_000

/** Twenty-five fixed scripts of 120 events, from the Park–Miller stream. */
const sweep = Array.from({ length: 25 }, (_, game) => {
  let seed = parkMiller(game + 7)
  return Array.from({ length: 120 }, () => {
    seed = parkMiller(seed)
    return seed % largest
  })
})

/** What the sweep saw. */
interface Seen {
  kinds: Set<string>
  open: number
  uncounted: number
  foulFlyErrors: number
  reopened: number
  ranOnStrikeout: number
  mayNotRun: number
  mayNotRunAutomatic: number
  groundRuleAfterMove: number
}

/**
 * What a game has shown since its last batter play: the last pitch, and
 * whether a runner play moved a runner after a pitch put in play.
 */
interface SincePlay {
  lastPitch: string
  movedAfterInPlay: boolean
}

/** The pending result of a recorded third strike. */
const thirdStrike = PendingResult.enums.ThirdStrike

/** Pitches put in play. */
const inPlay: ReadonlyArray<string> = [
  PitchOutcome.enums.InPlay,
  PitchOutcome.enums.InPlayOnPitchout,
]

/** Whether a row's bases differ before and after it. */
const moved = (row: Stepped, after: GameState) =>
  Object.values(Base.enums).some(
    (base) =>
      Option.getOrUndefined(row.before.bases[base])?.player !==
      Option.getOrUndefined(after.bases[base])?.player,
  )

/**
 * Counts an accepted ground-rule double after a runner play that moved a
 * runner since the in-play pitch, and keeps what `since` tracks.
 */
const tallySince = (row: Stepped, since: SincePlay, seen: Seen) => {
  const event = row.event.event
  if (!Result.isSuccess(row.result)) return
  const after = row.result.success.after
  Match.value(event).pipe(
    Match.tag(GameEventKind.enums.Pitch, ({ outcome }) => {
      since.lastPitch = outcome
      since.movedAfterInPlay = false
    }),
    Match.tag(GameEventKind.enums.RunnerPlay, () => {
      const batted = inPlay.includes(since.lastPitch)
      if (batted && moved(row, after)) since.movedAfterInPlay = true
    }),
    Match.tag(GameEventKind.enums.BatterPlay, ({ result }) => {
      const split = since.movedAfterInPlay
      if (result === BatterResult.enums.GroundRuleDouble && split) {
        seen.groundRuleAfterMove += 1
      }
      since.lastPitch = ""
      since.movedAfterInPlay = false
    }),
    Match.orElse(() => undefined),
  )
}

/** Whether a stated outcome is an out at first with no removed force. */
const outAtFirstUntouched = (outcome: RunnerOutcome) =>
  Predicate.isTagged(outcome, DestinationKind.enums.Out) &&
  outcome.at === Base.enums.First &&
  Option.isNone(outcome.forceRemovedAtOut)

/** Whether a row is a strikeout whose stated batter became a runner. */
const statesStrikeoutRunner = (row: Stepped) => {
  const event = row.event.event
  return (
    Predicate.isTagged(event, GameEventKind.enums.BatterPlay) &&
    event.result === BatterResult.enums.Strikeout &&
    Option.exists(event.runners.batter, (each) => !outAtFirstUntouched(each))
  )
}

/**
 * Counts a strikeout whose batter ran: accepted, or BatterMayNotRun, and
 * that refusal when the recorded third strike was an automatic strike.
 */
const tallyStrikeout = (row: Stepped, since: SincePlay, seen: Seen) => {
  if (!statesStrikeoutRunner(row)) return
  if (Result.isSuccess(row.result)) seen.ranOnStrikeout += 1
  const isMayNotRun = (failure: Inconsistency) =>
    Match.value(failure).pipe(
      Match.tag("BatterMayNotRun", () => true),
      Match.orElse(() => false),
    )
  if (Result.isFailure(row.result) && isMayNotRun(row.result.failure)) {
    const refusal = new BatterMayNotRun({ event: row.event.ref })
    expect(row.result.failure).toEqual(refusal)
    seen.mayNotRun += 1
    const struck = row.before.plateAppearance.pending === thirdStrike
    if (struck && since.lastPitch === PitchOutcome.enums.AutomaticStrike) {
      seen.mayNotRunAutomatic += 1
    }
  }
}

/** Whether a play is a batter play that completes an appearance. */
const completes = (row: Stepped) =>
  Predicate.isTagged(row.event.event, GameEventKind.enums.BatterPlay) &&
  !isFoulFlyError(row)

/** A batter left at the plate when his team's half ended. */
interface Left {
  readonly team: string
  readonly batter: string
}

/**
 * When a half ends and `after` opens the next one, asserts that its
 * batter is the one his team left at the plate, if it left one, and
 * counts it.
 */
const checkReopened = (
  after: GameState,
  waiting: Array<Left>,
  seen: Seen,
) => {
  const index = waiting.findIndex(({ team }) => team === batting(after))
  const left = waiting[index]
  if (left === undefined) return
  const fresh = Option.some({ balls: 0, strikes: 0 })
  expect(after.plateAppearance.batter).toBe(left.batter)
  expect(after.plateAppearance.count).toEqual(fresh)
  waiting.splice(index, 1)
  seen.reopened += 1
}

/** Counts what one game shows, after checking it. */
const tallyGame = (rows: ReadonlyArray<Stepped>, seen: Seen) => {
  checkRows(rows)
  checkOracle(rows)
  checkBalance(rows)
  checkBattingOrder(rows)
  const waiting: Array<Left> = []
  const since: SincePlay = { lastPitch: "", movedAfterInPlay: false }
  for (const row of rows) {
    tallyStrikeout(row, since, seen)
    tallySince(row, since, seen)
    if (!Result.isSuccess(row.result)) continue
    const { after, resolution } = row.result.success
    if (isFoulFlyError(row)) seen.foulFlyErrors += 1
    seen.uncounted += uncounted(resolution)
    const thirdOut = Option.flatMap(resolution, (each) => each.thirdOut)
    if (Option.isNone(thirdOut)) continue
    Option.match(thirdOut.value.kind, {
      onNone: () => {
        seen.open += 1
      },
      onSome: (kind) => {
        seen.kinds.add(kind)
      },
    })
    checkReopened(after, waiting, seen)
    if (!completes(row)) {
      const team = batting(row.before)
      waiting.push({ team, batter: row.before.plateAppearance.batter })
    }
  }
}

describe("the generated games reach the cases T05 adds", () => {
  it("each kind, the open one, an uncounted crossing, a foul-fly error", () => {
    const seen: Seen = {
      kinds: new Set(),
      open: 0,
      uncounted: 0,
      foulFlyErrors: 0,
      reopened: 0,
      ranOnStrikeout: 0,
      mayNotRun: 0,
      mayNotRunAutomatic: 0,
      groundRuleAfterMove: 0,
    }
    for (const script of sweep) tallyGame(playScript(script), seen)
    expect([...seen.kinds].sort()).toEqual(
      Object.values(ThirdOutKind.enums).sort(),
    )
    expect(seen.open).toBeGreaterThan(0)
    expect(seen.uncounted).toBeGreaterThan(0)
    expect(seen.foulFlyErrors).toBeGreaterThan(0)
    expect(seen.reopened).toBeGreaterThan(0)
    expect(seen.ranOnStrikeout).toBeGreaterThan(0)
    expect(seen.mayNotRun).toBeGreaterThan(0)
    expect(seen.mayNotRunAutomatic).toBeGreaterThan(0)
    expect(seen.groundRuleAfterMove).toBeGreaterThan(0)
  })
})
