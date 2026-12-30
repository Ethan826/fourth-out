import { Arbitrary, Array as Arr, Option, Predicate, Result, Schema } from
  "effect"
import {
  EntryNotInLedger, NothingToUndo, RecordPlace, type RecordIntent,
} from "../../src/domain/decisions.ts"
import type { GameEvent } from "../../src/domain/events.ts"
import {
  Team, type EncodedGameSetup, type GameSetup,
} from "../../src/domain/game.ts"
import type { Game, GameEntry } from "../../src/domain/game-ledger.ts"
import {
  EntryKind, RetractionCause, type Content, type DeviceId, type EntryId,
} from "../../src/domain/ledger.ts"
import { ReplayOutcome } from "../../src/domain/replay.ts"
import type { PlayerId } from "../../src/domain/players.ts"
import {
  decideCorrect, decideRecord, decideRetract, decideUndo, type ActRefusal,
} from "../../src/features/decide.ts"
import {
  AnchorNotEvent, CorrectionOfRetracted, ReplacementKindMismatch,
  RetractionOfRetracted, TargetKindMismatch,
} from "../../src/features/refusals.ts"
import { currentVersionOf, original, sameId, type GameModel } from
  "./decision-model.ts"
import { A, B, end, replacement } from "./decisions.ts"
import { ref } from "./ledger.ts"
import { comment, strikeout } from "./plays.ts"
import { setupOf } from "./step.ts"
import { calledForWeather } from "./worked/section-13-8.ts"
import { boxFourSetup } from "./worked/setup.ts"

/** Draw 28 scorer commands per game, each encoded as a random integer. */
export const commands = Arbitrary.array(Arbitrary.schema(
  Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 0xffffff })),
), { minLength: 28, maxLength: 28 })

/** The public inputs selected by one generator draw (design section 8.10). */
export type Command = { readonly device: DeviceId } & (
  | { readonly kind: "write"; readonly intent: RecordIntent }
  | { readonly kind: "replace"; readonly named: EntryId;
    readonly content: Content<GameSetup, GameEvent> }
  | { readonly kind: "remove"; readonly named: EntryId }
  | { readonly kind: "takeBack" }
)

/** The portion of the model needed to choose a command. */
export type CommandModel = Pick<GameModel, "played" | "state" | "firstError"> & {
  readonly game: {
    readonly entries: Game["entries"]
    readonly setup: { readonly entry: EntryId }
  }
}

/** Draw an act, place, name and content. Draw a writer when none is supplied. */
export const commandFrom = (
  draw: number, model: CommandModel, device = (draw & 8) === 0 ? A : B,
): Command => {
  const kind = draw & 7
  const named = pickName(draw, model)
  const place = pickPlace(draw, named)
  if (kind === 7) return { kind: "takeBack", device }
  if (kind === 6) return { kind: "remove", device, named }
  if (kind >= 4) return correction(draw, model, device, named)
  const before = isBefore(place) ? named : undefined
  const { events } = eventContent(draw, batterAt(model, before))
  return { kind: "write", device, intent: { place, events } }
}

/** Run the generated command through the scorer API (design section 8.10). */
export const runCommand = (entries: Iterable<GameEntry>, command: Command) => {
  const { device } = command
  switch (command.kind) {
    case "write": return decideRecord(entries, device, command.intent)
    case "replace": return decideCorrect(
      entries, device, command.named, command.content,
    )
    case "remove": return decideRetract(entries, device, command.named)
    case "takeBack": return decideUndo(entries, device)
  }
}

/** Predict the stored act or its structural refusal (sections 6.5–6.9). */
export const expectedAct = (
  model: GameModel, command: Command, entry: EntryId,
): Result.Result<GameEntry["act"], ActRefusal> => {
  switch (command.kind) {
    case "write": return recordAct(model, command.intent, entry)
    case "replace": return correctionAct(model, command, entry)
    case "remove": return retractionAct(model, command.named, entry)
    case "takeBack": return undoAct(model, command.device)
  }
}

const isSetup = Predicate.isTagged(EntryKind.enums.Setup)
const isRetraction = Predicate.isTagged(EntryKind.enums.Retract)
const isApplied = Predicate.isTagged(ReplayOutcome.enums.Applied)
const isBefore = Predicate.isTagged(RecordPlace.enums.Before)
const namedEntry = (game: Game, named: EntryId) =>
  game.entries.find(({ id }) => sameId(id, named))

const pickName = (draw: number, { game }: CommandModel): EntryId => {
  const choice = (draw >>> 6) & 255
  if (choice % 17 === 0) return ref("999@B")
  return game.entries[choice % game.entries.length]?.id ?? game.setup.entry
}

const pickPlace = (draw: number, entry: EntryId): RecordPlace => {
  const place = (draw >>> 4) & 3
  if (place === 0) return { _tag: RecordPlace.enums.Before, entry }
  if (place === 1) return { _tag: RecordPlace.enums.After, entry }
  return end
}

const batterAt = (model: CommandModel, before?: EntryId) => {
  const row = before && model.played.rows.find(({ event }) =>
    sameId(event.entry, before))
  const state = row && isApplied(row)
    ? row.before : model.state
  return state.plateAppearance.batter
}

const eventContent = (draw: number, due: PlayerId) => {
  const choice = (draw >>> 14) & 15
  const note = comment(String(draw))
  if (choice < 5) return replacement(note, comment("second item"))
  if (choice === 5) return replacement(calledForWeather)
  if (choice === 6) return replacement(strikeout(due === "d1" ? "d2" : "d1"))
  return replacement(strikeout(due), note)
}

const correction = (
  draw: number, model: CommandModel, device: DeviceId, candidate: EntryId,
): Command => {
  const named = ((draw >>> 18) & 3) === 0
    ? model.firstError?.entry ?? candidate : candidate
  const content = ((draw >>> 20) & 3) === 0
    ? setupContent((draw & 0x400000) === 0)
    : eventContent(draw, batterAt(model, named))
  return { kind: "replace", named, device, content }
}

const setupContent = (duplicate: boolean): Content<GameSetup, GameEvent> => {
  const visitors = Team.enums.VisitingTeam
  const card = boxFourSetup.lineups[visitors]
  const [first, second, ...tail] = card.slots
  const slots: typeof card.slots = duplicate
    ? [first, first, ...tail] : [second, first, ...tail]
  const setup: EncodedGameSetup = {
    ...boxFourSetup, lineups: { ...boxFourSetup.lineups,
      [visitors]: { ...card, slots } },
  }
  return { _tag: EntryKind.enums.Setup, setup: setupOf(setup) }
}

const recordAct = (
  { game, walk }: GameModel, { place, events }: RecordIntent, entry: EntryId,
) => {
  const record = (anchor: EntryId): GameEntry["act"] =>
    ({ _tag: EntryKind.enums.Record, anchor, events })
  if (!("entry" in place)) {
    return Result.succeed(
      record(game.events.at(-1)?.ref.entry ?? game.setup.entry),
    )
  }
  const named = namedEntry(game, place.entry)
  if (!named) return Result.fail(new EntryNotInLedger({ named: place.entry }))
  const index = walk.findIndex((id) => sameId(id, named.id))
  const anchor = isBefore(place) ? walk[index - 1] : walk[index]
  return anchor
    ? Result.succeed(record(anchor))
    : Result.fail(new AnchorNotEvent({ entry, anchor: named.id }))
}

const correctionAct = (
  model: GameModel, { named, content }: Extract<Command, { kind: "replace" }>,
  entry: EntryId,
): Result.Result<GameEntry["act"], ActRefusal> => {
  const found = namedEntry(model.game, named)
  if (!found) return Result.fail(new EntryNotInLedger({ named }))
  const subject = original(model.game.entries, found)
  if (isRetraction(subject.act)) {
    return Result.fail(new TargetKindMismatch({ entry, target: named }))
  }
  if (!model.active(named)) {
    return Result.fail(new CorrectionOfRetracted({ entry, target: named }))
  }
  if (!model.active(subject.id)) {
    return Result.fail(new CorrectionOfRetracted({ entry, target: subject.id }))
  }
  const target = currentVersionOf(model, subject)
  if (isSetup(subject.act) !== isSetup(content)) {
    return Result.fail(new ReplacementKindMismatch({ entry, target }))
  }
  return Result.succeed({
    _tag: EntryKind.enums.Correct, target, replacement: content,
  })
}

const retractionAct = (
  { game, active }: GameModel, target: EntryId, entry: EntryId,
): Result.Result<GameEntry["act"], ActRefusal> => {
  const found = namedEntry(game, target)
  if (!found) return Result.fail(new EntryNotInLedger({ named: target }))
  if (isSetup(found.act)) {
    return Result.fail(new TargetKindMismatch({ entry, target }))
  }
  if (!active(target)) {
    return Result.fail(new RetractionOfRetracted({ entry, target }))
  }
  return Result.succeed({
    _tag: EntryKind.enums.Retract, target, cause: RetractionCause.enums.Scorer,
  })
}

const undoAct = ({ game, active }: GameModel, device: DeviceId) => {
  const [computer] = device.split("/", 1)
  const candidate = Arr.findLast(game.entries, ({ id, act }) =>
    id.device.split("/", 1)[0] === computer && active(id) && !isSetup(act) &&
    !(isRetraction(act) && act.cause === RetractionCause.enums.Undo))
  if (Option.isNone(candidate)) {
    return Result.fail(new NothingToUndo({ device }))
  }
  const act: GameEntry["act"] = {
    _tag: EntryKind.enums.Retract, target: candidate.value.id,
    cause: RetractionCause.enums.Undo,
  }
  return Result.succeed(act)
}
