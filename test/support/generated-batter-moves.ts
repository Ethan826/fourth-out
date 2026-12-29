import { Base } from "../../src/domain/bases.ts"
import { RecordPlace } from "../../src/domain/decisions.ts"
import type { EncodedGameEvent } from "../../src/domain/events.ts"
import type { GameEntry } from "../../src/domain/game-ledger.ts"
import type { DeviceId } from "../../src/domain/ledger.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import {
  decideCorrect, decideRecord, decideRetract, decideUndo, type ActRefusal, type Decided,
} from "../../src/features/decide.ts"
import { Match, type Result } from "effect"
import { A, B, afterEntry, before, end, replacement } from "./decisions.ts"
import { raw, root } from "./batter-moves.ts"
import { ref } from "./ledger.ts"
import { ball, between, comment, observed, play, stolenBase, strikeout, throwTo } from "./plays.ts"
import { calledForWeather, prefixA } from "./worked/section-13-8.ts"

type Ledger = readonly [GameEntry, ...ReadonlyArray<GameEntry>]

export interface MoveCommand {
  readonly label: string
  readonly run: (entries: Ledger) => Result.Result<Decided, ActRefusal>
}

const write = (
  place: RecordPlace, device: DeviceId, first: EncodedGameEvent,
  ...rest: ReadonlyArray<EncodedGameEvent>
): MoveCommand => ({ label: Match.valueTags(place, {
  [RecordPlace.enums.End]: () => RecordPlace.enums.End,
  [RecordPlace.enums.Before]: () => RecordPlace.enums.Before,
  [RecordPlace.enums.After]: () => RecordPlace.enums.After,
}),
  run: (entries) => decideRecord(entries, device, { place, ...replacement(first, ...rest) }),
})

const erase = (name: string, device: DeviceId): MoveCommand => ({
  label: "retraction", run: (entries) => decideRetract(entries, device, ref(name)),
})

const undo = (device: DeviceId): MoveCommand => ({
  label: "undo act", run: (entries) => decideUndo(entries, device),
})

const edit = (name: string, first: EncodedGameEvent): MoveCommand => ({
  label: "correction", run: (entries) => decideCorrect(entries, B, ref(name), replacement(first)),
})

const results = BatterResult.enums
const k1 = strikeout("d1")
const dropped = play(results.FoulFlyError, "d1")

/** Generate short scripts around each result and each way an act can move a pitch. */
export const moveScripts = (swap: boolean) => {
  const [writer, other] = swap ? [B, A] : [A, B]
  const byWriter = swap ? "B" : "A"
  const byOther = swap ? "A" : "B"
  const first = `2@${byWriter}`
  const pitch = `3@${byOther}`
  const pair = [write(end, writer, k1), write(end, other, ball)]
  const official: Ledger = [root, ...prefixA.slice(1, -1).map(raw)]
  return [
    ...Object.values(results).map((result) => ({ initial: [root] as const, commands: [
      write(end, writer, play(result, "d1")), write(end, other, comment("next")),
    ] })),
    { initial: [root] as const, commands: [...pair, edit(first, dropped)] },
    { initial: [root] as const, commands: [...pair, erase(first, writer)] },
    { initial: [root] as const, commands: [...pair, undo(writer)] },
    { initial: [root] as const, commands: [...pair, erase(pitch, other), erase(first, writer), undo(other)] },
    { initial: [root] as const, commands: [write(end, other, ball),
      write(before(`2@${byOther}`), writer, k1), write(afterEntry(`2@${byOther}`), other, comment("after"))] },
    { initial: [root] as const, commands: [write(end, writer, play(results.IntentionalWalkSignaled, "d1")),
      write(end, writer, strikeout("d2")), write(end, other, ball, throwTo(Base.enums.First),
        between([stolenBase(Base.enums.Second)]), observed(1, 0)), erase(`3@${byWriter}`, writer)] },
    { initial: official, commands: [write(end, other, calledForWeather)] },
  ]
}

/** Generate a suffix of notes, pitches and undos from independent integer draws. */
export const drawnMoveCommands = (draws: ReadonlyArray<number>) => draws.map((draw) => {
  const device = draw % 2 === 0 ? A : B
  if (draw % 5 === 0) return undo(device)
  return write(end, device, draw % 3 === 0 ? ball : comment(String(draw)))
})
