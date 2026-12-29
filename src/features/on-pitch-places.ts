import { Array as Arr, Option, Result } from "effect"
import { RunnerOrigin } from "../domain/bases.ts"
import { ClickEntryKind, type ClickEntry } from "../domain/click-play.ts"
import type { BatterPlay } from "../domain/events.ts"
import type { LikelyPlace } from "../domain/likely-results.ts"
import type { RunnerButton } from "../domain/on-pitch.ts"
import { BatterResult } from "../domain/plays.ts"
import type { Applied, GameState } from "../domain/state.ts"
import { occupiedBases } from "./click-menu-trials.ts"
import { batterOutAtFirst } from "./click-out-fielders.ts"
import { likelyPlaceOf } from "./click-outcomes.ts"
import type { ClickIdentity } from "./click-play.ts"
import { momentsOf, outsAmong } from "./play-order.ts"
import { step } from "./step.ts"
import { inStatedOrder } from "./third-out.ts"

type Recorded = typeof BatterPlay.Type
const batter = RunnerOrigin.enums.Batter

/** Resolve the recorded result on its own at the caller's reference. */
export const recordedAt = (
  state: GameState, event: Recorded, identity: ClickIdentity,
) => step(state, { ...identity, event })

/** The batter's resolved place, with the error box clear for a new entry. */
export const recordedBatter = (applied: Applied) => placeFrom(applied, batter)

/** The default destinations for editing, with no new errors charged. */
export const recordedEntry = (
  state: GameState, recorded: Recorded, button: Option.Option<RunnerButton>,
  identity: ClickIdentity,
): ClickEntry => {
  const applied = Result.getSuccess(recordedAt(state, recorded, identity))
  const placeAt = (origin: RunnerOrigin) =>
    Option.flatMap(applied, (each) => placeFrom(each, origin))
  return {
    _tag: ClickEntryKind.enums.Table,
    batter: placeAt(batter),
    runners: Arr.getSomes(Arr.map(occupiedBases(state), placeAt)),
    outOrder: recordedOutOrder(applied),
    partBases: Option.map(button, () => Arr.empty()),
  }
}

/** An out at first on strike three precedes the runner outs in a list. */
export const strikeoutFirst = (recorded: Recorded, entry: ClickEntry) =>
  recorded.result === BatterResult.enums.Strikeout &&
    batterOutAtFirst(entry.batter)
    ? Arr.of(batter) : Arr.empty<RunnerOrigin>()

/** Fill a hand-set entry's out order from the order used for a list. */
export const handSetOnPitch = (
  state: GameState, recorded: Recorded, entry: ClickEntry,
): ClickEntry => {
  const isOut = ([, place]: readonly [RunnerOrigin, LikelyPlace]) =>
    place.retired
  const runners = Arr.reverse(Arr.zip(occupiedBases(state), entry.runners))
  const runnerOuts = Arr.map(Arr.filter(runners, isOut), ([base]) => base)
  const batterOut = Option.exists(entry.batter, ({ retired }) => retired)
  const outs = batterOut ? Arr.append(runnerOuts, batter) : runnerOuts
  const preferred = Arr.appendAll(strikeoutFirst(recorded, entry),
    entry.outOrder)
  return {
    ...entry,
    _tag: ClickEntryKind.enums.HandSet,
    outOrder: Arr.dedupe(Arr.appendAll(preferred, outs)),
  }
}

const placeFrom = ({ resolution }: Applied, origin: RunnerOrigin) =>
  Option.flatMap(resolution, ({ play }) => Option.map(play.outcomes[origin],
    (outcome) => likelyPlaceOf(outcome.destination)))

const recordedOutOrder = (applied: Option.Option<Applied>) =>
  Option.gen(function* () {
    const { resolution } = yield* applied
    const { play } = yield* resolution
    const ordered = yield* inStatedOrder(outsAmong(momentsOf(play.outcomes)))
    return Arr.map(ordered, ({ origin }) => origin)
  }).pipe(Option.getOrElse(Arr.empty<RunnerOrigin>))
