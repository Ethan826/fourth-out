import { Array as Arr, Option, Predicate, Result } from "effect"
import { RunnerOrigin } from "../domain/bases.ts"
import { ClickButton } from "../domain/click-button.ts"
import {
  ClickEntryKind, ClickMisfit, type ClickEntry,
} from "../domain/click-play.ts"
import { PlayButton, type LikelyPlace } from "../domain/likely-results.ts"
import type { RunnerPlayPart } from "../domain/runner-parts.ts"
import type { GameState } from "../domain/state.ts"
import { partsFor, runnerKindOf } from "./click-parts.ts"
import { baseOrder } from "./places.ts"

/** One place and the starting origin of the participant who reached it. */
export type Participant = readonly [RunnerOrigin, LikelyPlace]

/** A matching entry with its places assigned to the participants. */
export interface ClickPlaces {
  /** The batter if present, then occupied bases from first to third. */
  readonly people: ReadonlyArray<Participant>
  /** The runner parts in entry order, or none on a ball in play. */
  readonly parts: Option.Option<Arr.NonEmptyReadonlyArray<RunnerPlayPart>>
  /** The origins of all entry outs, batter first, then first to third. */
  readonly outs: ReadonlyArray<RunnerOrigin>
}

const misfit = ClickMisfit.enums
type Misfit = typeof ClickMisfit.Type

/** Match the entry's places, part targets and out order to this click. */
export const clickPlaces = (
  state: GameState, button: ClickButton, entry: ClickEntry,
): Result.Result<ClickPlaces, Misfit> => {
  const kind = runnerKindOf(button)
  const needsBatter = Option.isNone(kind) &&
    button !== ClickButton.enums.DroppedFoulFly
  const duplicateError = button === PlayButton.enums.Error &&
    Option.exists(entry.batter, ({ onError }) => onError)
  return checkPlaces(state, kind, entry, needsBatter, duplicateError)
}

/** Validate a joined result: it has a batter even when it has runner parts. */
export const onPitchPlaces = (
  state: GameState, button: Option.Option<ClickButton>, entry: ClickEntry,
): Result.Result<ClickPlaces, Misfit> =>
  checkPlaces(state, Option.flatMap(button, runnerKindOf), entry, true)

const checkPlaces = (
  state: GameState, kind: ReturnType<typeof runnerKindOf>, entry: ClickEntry,
  needsBatter: boolean, duplicateError = false,
): Result.Result<ClickPlaces, Misfit> =>
  Result.gen(function* () {
    if (needsBatter !== Option.isSome(entry.batter)) {
      return yield* Result.fail(misfit.BatterPlace)
    }
    const isOccupied = (base: typeof baseOrder[number]) =>
      Option.isSome(state.bases[base])
    const occupied = Arr.filter(baseOrder, isOccupied)
    if (Arr.length(occupied) !== Arr.length(entry.runners)) {
      return yield* Result.fail(misfit.RunnerPlaces)
    }
    const parts = yield* checkedParts(kind, entry)
    if (duplicateError) return yield* Result.fail(misfit.MainError)
    const batters = Arr.fromOption(Option.map(entry.batter, batterPlace))
    const people = Arr.appendAll(batters, Arr.zip(occupied, entry.runners))
    const outs = Arr.map(Arr.filter(people, isRetired), ([origin]) => origin)
    yield* checkOrder(entry, outs)
    return { people, parts, outs }
  })

const checkedParts = (
  kind: ReturnType<typeof runnerKindOf>, entry: ClickEntry,
) =>
  Option.match(kind, {
    onNone: () => Option.isNone(entry.partBases)
      ? Result.succeed(Option.none()) : Result.fail(misfit.PartBases),
    onSome: (each) => {
      const parts = Option.flatMap(entry.partBases, (bases) =>
        partsFor(each, bases))
      return Option.isSome(parts)
        ? Result.succeed(parts) : Result.fail(misfit.PartBases)
    },
  })

const batterPlace = (place: LikelyPlace): Participant =>
  [RunnerOrigin.enums.Batter, place]

const isRetired = ([, place]: Participant) => place.retired

const checkOrder = (
  entry: ClickEntry, outs: ReadonlyArray<RunnerOrigin>,
): Result.Result<void, Misfit> => {
  const order = entry.outOrder
  if (Arr.length(Arr.dedupe(order)) !== Arr.length(order)) {
    return Result.fail(misfit.RepeatedOut)
  }
  const isOut = (origin: RunnerOrigin) => Arr.contains(outs, origin)
  if (!Arr.every(order, isOut)) return Result.fail(misfit.UnknownOut)
  if (Predicate.isTagged(entry, ClickEntryKind.enums.HandSet) &&
    Arr.length(order) !== Arr.length(outs)) {
    return Result.fail(misfit.MissingOut)
  }
  return Result.succeed(undefined)
}
