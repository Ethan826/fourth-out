import { Base } from "../../src/domain/bases.ts"
import { RecordPlace } from "../../src/domain/decisions.ts"
import type { EncodedGameEvent } from "../../src/domain/events.ts"
import type { Game } from "../../src/domain/game-ledger.ts"
import type { DeviceId, EntryId } from "../../src/domain/ledger.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { ReplayOutcome } from "../../src/domain/replay.ts"
import type { GameState } from "../../src/domain/state.ts"
import {
  decideCorrect, decideRecord, decideRetract, decideUndo, type ActRefusal, type Decided,
} from "../../src/features/decide.ts"
import { Arbitrary, Match, Option, Predicate, Result, Schema } from "effect"
import { A, B, afterEntry, before, end, replacement } from "./decisions.ts"
import { raw, root } from "./batter-moves.ts"
import { modelGame, sameId, type GameModel } from "./decision-model.ts"
import { ref, show } from "./ledger.ts"
import { ball, balk, between, comment, observed, play, stolenBase, strikeout, throwTo } from "./plays.ts"
import { calledForWeather, prefixA } from "./worked/section-13-8.ts"

type Ledger = Game["entries"]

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

/** A game with five complete innings and a home lead, before the call. */
export const officialMoveStart: Ledger = [root, ...prefixA.slice(1, -1).map(raw)]

/** Generate short scripts around each result and each way an act can move a pitch. */
export const moveScripts = (swap: boolean) => {
  const [writer, other] = swap ? [B, A] : [A, B]
  const byWriter = swap ? "B" : "A"
  const byOther = swap ? "A" : "B"
  const first = `2@${byWriter}`
  const pitch = `3@${byOther}`
  const pair = [write(end, writer, k1), write(end, other, ball)]
  return [
    ...Object.values(results).map((result) => ({ initial: [root] as const, commands: [
      write(end, writer, play(result, "d1")), write(end, other, comment("next")),
    ] })),
    { initial: [root] as const, commands: [...pair, edit(first, dropped)] },
    { initial: [root] as const, commands: [...pair, erase(first, writer)] },
    { initial: [root] as const, commands: [
      write(end, other, ball), write(before(`2@${byOther}`), writer, k1), undo(other),
    ] },
    { initial: [root] as const, commands: [
      ...pair, erase(pitch, other), erase(first, writer),
      erase(`4@${byOther}`, other), undo(writer), undo(other), undo(writer),
    ] },
    { initial: [root] as const, commands: [write(end, other, ball),
      write(before(`2@${byOther}`), writer, k1), write(afterEntry(`2@${byOther}`), other, comment("after"))] },
    { initial: [root] as const, commands: [write(end, writer, play(results.IntentionalWalkSignaled, "d1")),
      write(end, writer, strikeout("d2")), write(end, other, ball, throwTo(Base.enums.First),
        between([stolenBase(Base.enums.Second)]), observed(1, 0)), erase(`3@${byWriter}`, writer)] },
    { initial: officialMoveStart, commands: [write(end, other, calledForWeather)] },
  ]
}

/** Draw independent selections of act, device, earlier entry and event. */
export const moveDraws = Arbitrary.array(Arbitrary.schema(Schema.Int.check(Schema.isBetween({
  minimum: 0, maximum: 0xffffff,
}))), { minLength: 20, maxLength: 20 })

/** Resolve the draw against the ledger as it stands after the accepted acts. */
export const drawnMoveCommand = (draw: number, entries: Ledger): MoveCommand => {
  const device = (draw & 16) === 0 ? A : B
  const act = draw & 15
  const choice = (draw >>> 5) & 255
  const content = draw >>> 13
  if (act === 15) return undo(device)
  const model = modelGame(entries)
  if (Result.isFailure(model)) return undo(device)
  if (act === 14) {
    const target = pick(entries.slice(1).filter(({ id }) => model.success.active(id)), choice)
    return target ? erase(show(target.id), device) : undo(device)
  }
  return drawEvents(model.success, device, act, choice, content)
}

const pick = <A>(choices: ReadonlyArray<A>, draw: number) =>
  choices.length === 0 ? undefined : choices[draw % choices.length]
const applied = Predicate.isTagged(ReplayOutcome.enums.Applied)
const refused = Predicate.isTagged(ReplayOutcome.enums.Refused)

const drawEvents = (model: GameModel, device: DeviceId, act: number, choice: number, content: number) => {
  const isAfter = act === 10 || act === 11
  const rows = model.played.rows.filter(isAfter ? applied : canWriteAt)
  const subjects = model.walk.filter((id) => rows.some(({ event }) => sameId(event.entry, id)))
  const target = act >= 7 ? pick(subjects, choice) : undefined
  if (!target) return write(end, device, eventAt(model.state, content))
  const state = stateAt(model, target, isAfter)
  const event = eventAt(state, content)
  if (act >= 12) return {
    label: "correction",
    run: (entries: Ledger) => decideCorrect(entries, device, target, replacement(event)),
  }
  return write(isAfter ? afterEntry(show(target)) : before(show(target)), device, event)
}

const canWriteAt = (row: GameModel["played"]["rows"][number]) => applied(row) || refused(row)

const stateAt = (model: GameModel, target: EntryId, after: boolean) => {
  const rows = model.played.rows.filter(({ event }) => sameId(event.entry, target))
  const row = after ? rows.at(-1) : rows[0]
  if (!row || !applied(row)) return model.state
  return after ? row.after : row.before
}

const eventAt = ({ bases, plateAppearance }: GameState, draw: number): EncodedGameEvent => {
  const due = plateAppearance.batter
  const occupied = Object.values(Base.enums).filter((base) => Option.isSome(bases[base]))
  const choice = draw % 16
  if (choice < 4) return ball
  if (choice < 7) return strikeout(due)
  if (choice === 7) return play(results.IntentionalWalkSignaled, due)
  if (choice === 8) return observed(0, 0)
  if (choice === 9) return throwTo(pick(occupied, draw >>> 4) ?? Base.enums.First)
  if (choice === 10) return between([balk])
  if (choice === 11) return comment(String(draw))
  if (choice === 12) return calledForWeather
  return play(pick(Object.values(results), draw >>> 4) ?? results.Strikeout, due)
}
