import { assert, expect } from "@effect/vitest"
import { Array as Arr, Option, Record as Rec, Result } from "effect"
import { RunnerPlayKind, RunnerPlayTiming } from "../../src/domain/plays.ts"
import { DestinationKind, PlateBase } from "../../src/domain/bases.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import type { GameState } from "../../src/domain/state.ts"
import { creditPlay } from "../../tools/chadwick/credit-check.ts"
import type { Row } from "../../tools/chadwick/input.ts"
import { previewEvent, replayLedger, type Replay } from
  "../../tools/chadwick/replay.ts"
import { translate, translateLegacy } from "../../tools/chadwick/translate.ts"

/** Compares both fully credited events at the same next ledger reference. */
export const expectEquivalent = (replay: Replay, input: Row, text: string) => {
  const onPitch = replay.state.plateAppearance.afterPitch
  const old = translateLegacy(input, text, onPitch).value
  const next = translate(input, text, onPitch).value
  assert(Result.isSuccess(old))
  assert(Result.isSuccess(next))
  const oldState = previewEvent(replay, creditPlay(old.success, text).event)
  assert(Result.isSuccess(oldState))
  expect(previewEvent(replay, next.success)).toEqual(oldState)
}

/** Expected runner part with no fielding credits. */
export const part = (tag: RunnerPlayKind) => ({
  _tag: tag, fielders: Arr.empty(),
})

/** A safe destination with its optional advance cause. */
export const reached = (base: PlateBase, cause?: RunnerPlayKind) => ({
  _tag: DestinationKind.enums.Reached, base, credits: Arr.empty(),
  ...(cause === undefined ? Rec.empty() : { cause: part(cause) }),
})

/** The expected crossing with its optional advance cause. */
export const home = (cause?: RunnerPlayKind) => ({
  _tag: DestinationKind.enums.Home, credits: Arr.empty(),
  ...(cause === undefined ? Rec.empty() : { cause: part(cause) }),
})

/** A runner play between pitches, to be extended with parts and outcomes. */
export const runnerPlay = { _tag: GameEventKind.enums.RunnerPlay,
  timing: RunnerPlayTiming.enums.BetweenPitches }

/** The full state of a scoreless, outless runner play opening the PA. */
export const expectRunnerState = (replay: Replay, before: GameState,
  bases: GameState["bases"]) => {
  const record = replayLedger(replay).at(-1)
  assert(record !== undefined)
  const ref = { entry: record.id, version: record.id,
    item: replay.events.length - 1 }
  expect(replay.state).toEqual({ ...before, bases, plateAppearance: {
    ...before.plateAppearance, firstEvent: Option.some(ref), afterPitch: false,
    pitcherParticipated: true, batterParticipated: true,
  } })
}
