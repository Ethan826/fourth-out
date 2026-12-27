import { expect, it } from "@effect/vitest"
import { Option, Predicate, Result, Struct } from "effect"
import { Base, RunnerOrigin } from "../../src/domain/bases.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { LeftOutReason } from "../../src/domain/export.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { BatterResult, PlayMark } from "../../src/domain/plays.ts"
import { ReplayOutcome, ReplayResult } from "../../src/domain/replay.ts"
import { changesState, ExportOfInconsistentGame, projectForExport } from
  "../../src/features/export.ts"
import { observedRefusal } from "../../src/features/export-lines.ts"
import { writtenPlay } from "../../src/features/export-play.ts"
import { replay } from "../../src/features/replay.ts"
import { step } from "../../src/features/step.ts"
import { complete, extend, header, incomplete, ledgerOf, playRecords, projected }
  from "../support/export.ts"
import { ball, between, caughtStealing, comment, home, observed, onPitch, out,
  override, play, reached,
  strikeout, thrown, walk, wildPitch } from "../support/plays.ts"
import { eventRef, typed } from "../support/step.ts"
import { gameOf } from "../support/step-rows.ts"
import { calledForWeather, prefixA } from "../support/worked/section-13-8.ts"
import { onPrefixX, onPrefixY, onPrefixZ } from
  "../support/worked/section-13-9.ts"
import { dueForStrikeouts } from "../support/worked/setup.ts"
import { fielder, substitute } from "../support/substitutions.ts"
import { Team } from "../../src/domain/game.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"

const reasons = LeftOutReason.enums
const R = BatterResult.enums
const { First, Second, Third } = Base.enums

it.each(Object.entries({
  ...onPrefixX, P: onPrefixY.P, Q: onPrefixY.Q, F: onPrefixY.F,
  F2: onPrefixY.F2, F0: onPrefixY.F0, R: onPrefixY.R, T0: onPrefixZ.T0,
}))("writes worked play %s of claim F6", (_, ledger) => {
  const result = projected(ledger)
  complete(result)
  expect(result.projection.leftOut).toEqual([])
  expect(playRecords(result).at(-1)?.sources).toEqual(
    gameOf(ledger).events.slice(-2).map(({ ref }) => ref))
})

it.each([{ ledger: onPrefixY.O }, { ledger: onPrefixZ.T1 }])(
  "refuses the force-removal play with its held pitch", ({ ledger }) => {
    const result = projected(ledger)
    incomplete(result)
    expect(result.projection.leftOut).toEqual(gameOf(ledger).events.slice(-2)
      .map(({ ref }) => ({ event: ref, reason: reasons.ReimportRefused })))
  })

it.each([{ ledger: onPrefixX.M2 }, { ledger: onPrefixY.R }])(
  "removes the uncounted crossing from the written play", ({ ledger }) => {
    const result = projected(ledger)
    complete(result)
    const written = playRecords(result).at(-1)?.play
    expect(written && Option.isSome(written) && written.value.runners[Third])
      .toEqual(Option.none())
    expect(result.text.trim().split("\n").at(-1)).not.toContain("3-H")
  })

it("refuses the walk-off single when removing crossings causes a collision", () => {
  const ledger = ledgerOf(...dueForStrikeouts(51).map((batter) => strikeout(batter)),
    walk("b7"), walk("b8"), walk("b9"), play(R.Single, "bumba001", {
      runners: { [First]: home(), [Second]: home(), [Third]: home() },
    }))
  const result = projected(ledger)
  incomplete(result)
  expect(result.projection.leftOut).toEqual([
    { event: eventRef("56@A#0"), reason: reasons.ReimportRefused },
  ])
  const game = gameOf(ledger)
  const played = replay(game)
  if (!Predicate.isTagged(played, ReplayResult.enums.Replayed)) {
    return expect.unreachable("expected replay")
  }
  const row = played.rows.at(-1)
  const input = game.events.at(-1)
  if (!row || !input || !Predicate.isTagged(row, ReplayOutcome.enums.Applied) ||
    !Predicate.isTagged(input.event, GameEventKind.enums.BatterPlay)) {
    return expect.unreachable("expected applied batter play")
  }
  const written = writtenPlay(Struct.omit(input.event, ["divergence"]),
    row.resolution)
  const event = { ...written, divergence: input.event.divergence }
  expect(step(row.before, { ...input, event }))
    .toMatchObject(Result.fail({ _tag: "RunnersOnOneBase", base: First }))
})

it("retains a flushing NP before a known-count signal whose play fails", () => {
  const ledger = ledgerOf(...dueForStrikeouts(51).map((batter) => strikeout(batter)),
    walk("b7"), walk("b8"), walk("b9"), thrown(PitchOutcome.enums.AutomaticBall),
    play(R.IntentionalWalkSignaled, "bumba001", {
      marks: [PlayMark.enums.Obstruction],
      runners: { [First]: home(), [Second]: home(), [Third]: home(),
        [RunnerOrigin.enums.Batter]: out(Second) },
    }))
  const result = projected(ledger)
  incomplete(result)
  expect(result.text.endsWith("play,9,1,bumba001,10,V,NP\n")).toBe(true)
  expect(result.projection.leftOut).toEqual([
    { event: eventRef("57@A#0"), reason: reasons.ReimportStateDiffers },
  ])
})

it("stops when the walk-off line applies but leaves other runners on base", () => {
  const ledger = ledgerOf(...dueForStrikeouts(51).map((batter) => strikeout(batter)),
    walk("b7"), walk("b8"), walk("b9"), play(R.Single, "bumba001", {
      runners: { [First]: home(), [Second]: home(), [Third]: home(),
        [RunnerOrigin.enums.Batter]: out(Second) },
    }))
  const result = projected(ledger)
  incomplete(result)
  expect(result.projection.leftOut).toEqual([
    { event: eventRef("56@A#0"), reason: reasons.ReimportStateDiffers },
  ])
})

it("stops after a refused line and lists every subsequent event", () => {
  const result = projected(extend(onPrefixY.O, strikeout("bumba001"),
    comment("later")))
  incomplete(result)
  expect(result.projection.leftOut).toEqual([
    { event: eventRef("6@A#0"), reason: reasons.ReimportRefused },
    { event: eventRef("6@A#1"), reason: reasons.ReimportRefused },
    { event: eventRef("7@A#0"), reason: reasons.ReimportStateDiffers },
    { event: eventRef("8@A#0"), reason: reasons.ReimportStateDiffers },
  ])
  expect(result.text).not.toContain("later")
})

it("a called game alone is a complete export", () => {
  const result = projected(prefixA)
  complete(result)
  expect(result.projection.leftOut).toEqual([
    { event: eventRef("33@A#0"), reason: reasons.NotInSubset },
  ])
})

it("omits the held pitch at a call and writes a later comment", () => {
  const result = projected(extend(prefixA.slice(0, -1), ball,
    calledForWeather, comment("final")))
  incomplete(result)
  expect(result.projection.leftOut).toEqual([
    { event: eventRef("33@A#0"), reason: reasons.NotInSubset },
    { event: eventRef("34@A#0"), reason: reasons.NotInSubset },
  ])
  expect(result.text.endsWith('com,"final"\n')).toBe(true)
  expect(result.text).not.toContain("play,6,0,d7")
})

it("a call after a failed play has the stopped-export reason", () => {
  const result = projected(extend(prefixA.slice(0, -1),
    thrown(PitchOutcome.enums.Unknown), play(R.IntentionalWalkSignaled, "d7"),
    calledForWeather))
  incomplete(result)
  expect(result.projection.leftOut.at(-1)).toEqual({
    event: eventRef("35@A#0"), reason: reasons.ReimportStateDiffers,
  })
})

it("replay itself refuses a substitution while an in-play pitch is pending",
  () => {
    const ledger = ledgerOf(strikeout("d1"), thrown(PitchOutcome.enums.InPlay),
      substitute(Team.enums.HomeTeam, "rp", fielder(FieldingPosition.enums.Pitcher)),
      play(R.Single, "d2"))
    const game = gameOf(ledger)
    expect(projectForExport(game, header)).toEqual(Result.fail(
      new ExportOfInconsistentGame({ refused: eventRef("4@A#0") })))
    const played = replay(game)
    if (!Predicate.isTagged(played, ReplayResult.enums.Replayed)) {
      return expect.unreachable("expected replay")
    }
    expect(played.rows[2]).toMatchObject({
      _tag: ReplayOutcome.enums.Refused, event: eventRef("4@A#0"),
      inconsistency: { _tag: "SubstitutionBeforePlay" },
    })
  })

it("stops at an applied responsibility change while a play is pending", () => {
  const ledger = ledgerOf(walk("d1"), thrown(PitchOutcome.enums.InPlay),
    override(First, "bp"), play(R.Single, "d2", {
      runners: { [First]: reached(Second) },
    }))
  const result = projected(ledger)
  incomplete(result)
  expect(result.projection.leftOut).toEqual([
    { event: eventRef("3@A#0"), reason: reasons.NotInSubset },
    { event: eventRef("4@A#0"), reason: reasons.NotInSubset },
    { event: eventRef("5@A#0"), reason: reasons.ReimportStateDiffers },
  ])
})

it("writes comments after a runner play ends the game on a terminal pitch", () => {
  const result = projected(ledgerOf(
    ...dueForStrikeouts(51).map((batter) => strikeout(batter)),
    walk("b7"), ball, ball, ball, ball,
    onPitch([wildPitch], { [First]: home() }), comment("final")))
  complete(result)
  expect(result.text.endsWith('play,9,1,b8,30,BBBB,WP.1-H\ncom,"final"\n'))
    .toBe(true)
})

it("compares the equal observed-count row and omitted comment without refs", () => {
  const played = replay(gameOf(ledgerOf(observed(0, 0), strikeout("d1"),
    comment("first note"))))
  if (!Predicate.isTagged(played, ReplayResult.enums.Replayed)) {
    return expect.unreachable("expected replay")
  }
  const [count, , note] = played.rows
  if (!count || !note || !Predicate.isTagged(count, ReplayOutcome.enums.Applied) ||
    !Predicate.isTagged(note, ReplayOutcome.enums.Applied)) {
    return expect.unreachable("expected applied rows")
  }
  const changed = { ...count, before: { ...count.before, plateAppearance: {
    ...count.before.plateAppearance, mayRunOnThirdStrike: Option.some(true),
  } } }
  const input = typed(observed(0, 0))
  if (!Predicate.isTagged(input, GameEventKind.enums.ObservedCount)) {
    return expect.unreachable("expected observed count")
  }
  expect(observedRefusal(changed, input))
    .toEqual(Option.some(reasons.ReimportStateDiffers))
  expect(changesState({ input: typed(comment("first note")), row: note }))
    .toBe(false)
})

it("clears the pitch field when a runner play makes the third out", () => {
  const result = projected(ledgerOf(walk("d1"), strikeout("d2"),
    strikeout("d3"), ball, between([caughtStealing(Second)]),
    ball, ball, ball, ball, walk("bumba001")))
  complete(result)
  expect(result.text).toContain("play,1,1,bumba001,30,BBBB,W\n")
})

it("uses the current count for a runner play without a new pitch", () => {
  const result = projected(ledgerOf(walk("d1"), ball, comment("note"),
    between([wildPitch], { [First]: reached(Second) })))
  complete(result)
  expect(result.text).toContain("play,1,0,d2,10,B.,WP.1-2\n")
})
