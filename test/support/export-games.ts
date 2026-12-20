import { Predicate, Result } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { encodeGameEvent, GameEventKind, type EncodedGameEvent } from
  "../../src/domain/events.ts"
import type { EncodedGameSetup } from "../../src/domain/game.ts"
import { Team } from "../../src/domain/game.ts"
import type { Game, GameEntry } from "../../src/domain/game-ledger.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { ReplayOutcome, ReplayResult } from "../../src/domain/replay.ts"
import { foldLedger } from "../../src/features/fold.ts"
import { modelGame } from "./decision-model.ts"
import { opened, success } from "./decisions.ts"
import { appended, setupEntry } from "./encoded.ts"
import { parkMiller, playScript, type Stepped } from "./games.ts"
import { commandFrom, runCommand, type CommandModel } from "./generated-decisions.ts"
import { decoded } from "./issues.ts"
import { lateGame } from "./late-games.ts"
import { ball, comment, override, play, strike, strikeout, thrown } from "./plays.ts"
import { gameOf } from "./step-rows.ts"
import { fielder, lineupSetup, substitute } from "./substitutions.ts"
import { boxFourSetup } from "./worked/setup.ts"

/** Fold the applied attempts into a real ledger with fresh event references. */
const appliedGame = (setup: EncodedGameSetup, attempts: ReadonlyArray<Stepped>) =>
  gameOf([setupEntry("1@A", setup), ...appended("1@A", 2,
    attempts.filter(({ result }) => Result.isSuccess(result))
      .map(({ event }) => decoded(encodeGameEvent(event.event))))])

/** Draw a stream with explicit coverage of both count classes and a change. */
const signalGame = (script: ReadonlyArray<number>, known: boolean) => {
  const prefix = [
    ...(known ? [ball, comment("between pitches"), strike]
      : [thrown(PitchOutcome.enums.Unknown)]),
    play(BatterResult.enums.IntentionalWalkSignaled, "d1"),
    substitute(Team.enums.HomeTeam, "relief", fielder(FieldingPosition.enums.Pitcher)),
  ]
  return appliedGame(boxFourSetup, playScript(script, { setup: boxFourSetup, prefix }))
}

/** Keep generated scorer commands whose resulting ledgers still replay. */
export const decisionGameReference = (script: ReadonlyArray<number>): Game => {
  let entries: ReadonlyArray<GameEntry> = [opened().entry]
  for (const draw of script) {
    const game = success(foldLedger(entries))
    const model = success(modelGame(game.entries))
    const attempt = runCommand(entries, commandFrom(draw, model))
    if (Result.isFailure(attempt)) continue
    const candidate = [...entries, attempt.success.entry]
    const folded = foldLedger(candidate)
    if (Result.isFailure(folded)) continue
    const replayed = modelGame(folded.success.entries)
    if (Result.isFailure(replayed)) continue
    if (replayed.success.played.rows.every((row) =>
      Predicate.isTagged(row, ReplayOutcome.enums.Applied))) entries = candidate
  }
  return success(foldLedger(entries))
}

/** Keep replayable decisions, reusing the replay the decision already computed. */
export const decisionGame = (script: ReadonlyArray<number>): Game => {
  const root = opened().entry
  let model: CommandModel = success(modelGame([root]))
  for (const draw of script) {
    const { entries, setup } = model.game
    const attempt = runCommand(entries, commandFrom(draw, model))
    if (Result.isFailure(attempt)) continue
    const { entry, replay: played } = attempt.success
    if (!Predicate.isTagged(played, ReplayResult.enums.Replayed)) continue
    const rows = played.rows
    if (!rows.every(Predicate.isTagged(ReplayOutcome.enums.Applied))) continue
    const last = rows.at(-1)
    const state = Predicate.isTagged(last, ReplayOutcome.enums.Applied)
      ? last.after : played.initial
    model = { game: { entries: [...entries, entry], setup }, played, state,
      firstError: undefined }
  }
  return success(foldLedger(model.game.entries))
}

/** Nine scoreless innings with each team's pitcher batting ninth. */
export const extraHalfStrikeouts = () => Array.from({ length: 54 }, (_, index) => {
  const half = Math.floor(index / 3)
  const side = half % 2 === 0 ? "v" : "h"
  const slot = (Math.floor(half / 2) * 3 + index % 3) % 9 + 1
  return strikeout(`${side}${String(slot)}`)
})

/** Generate continuations after a stop with a placed-runner choice waiting. */
const placementGame = (script: ReadonlyArray<number>) => {
  const setup = lineupSetup("none", "none")
  const prefix: ReadonlyArray<EncodedGameEvent> = [
    ...extraHalfStrikeouts(),
    { _tag: GameEventKind.enums.PlacedRunner, player: "v8" },
    thrown(PitchOutcome.enums.InPlay), override(Base.enums.Second, "h9"),
  ]
  return appliedGame(setup, playScript(script, { setup, prefix }))
}

/** Generate a sample with live action, generated edits, calls and extra halves. */
export const exportGames = (seed: number, script: ReadonlyArray<number>) => {
  const lateSetup = lineupSetup("separate", "pitcherAsHitter")
  const lateDraw = parkMiller(seed)
  return [
    signalGame(script, true),
    signalGame(script, false),
    decisionGame(script.slice(0, 12)),
    placementGame(script.slice(0, 4)),
    ...[lateDraw, 1, 3, 7].map((number) =>
      appliedGame(lateSetup, lateGame(number, script.slice(0, 4)))),
  ]
}
