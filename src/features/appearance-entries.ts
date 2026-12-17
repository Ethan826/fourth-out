import { Array as Arr, Equal, Option } from "effect"
import type { EventRef } from "../domain/effective.ts"
import type { PlayerId } from "../domain/players.ts"
import type { AppearanceEntry, PlateAppearanceState } from "../domain/state.ts"
import { afterThrowOrRunnerPlay } from "./plate-appearance.ts"

/** Mark both entrants as having seen a pitch or play (sections 7.8, 13.5). */
export const participated = (
  plate: PlateAppearanceState,
): PlateAppearanceState => ({
  ...plate, batterParticipated: true, pitcherParticipated: true,
})

/** Keep the prior stint only if it saw a pitch or play (ruling 11). */
const entriesAfter = (
  entries: ReadonlyArray<AppearanceEntry>,
  current: Option.Option<PlayerId>,
  next: Option.Option<PlayerId>,
  tookPart: boolean,
  count: AppearanceEntry["count"],
): ReadonlyArray<AppearanceEntry> => {
  const kept = tookPart || Option.isNone(current)
    ? entries
    : Arr.dropRight(entries, 1)
  return Option.match(next, {
    onNone: () => kept,
    onSome: (player) => Arr.append(kept, { player, count }),
  })
}

/** A substitute pitcher enters at the existing count (section 13.5). */
const pitchingChange = (
  plate: PlateAppearanceState,
  current: Option.Option<PlayerId>,
  next: Option.Option<PlayerId>,
): PlateAppearanceState => Equal.equals(current, next) ? plate : {
  ...plate,
  pitchers: entriesAfter(
    plate.pitchers, current, next, plate.pitcherParticipated, plate.count,
  ),
  pitcherParticipated: false,
}

/** A pinch hitter takes the open count (design section 8.4). */
const battingChange = (
  plate: PlateAppearanceState,
  batter: PlayerId,
): PlateAppearanceState => plate.batter === batter ? plate : {
  ...plate,
  batter,
  batters: entriesAfter(
    plate.batters, Option.some(plate.batter), Option.some(batter),
    plate.batterParticipated, plate.count,
  ),
  batterParticipated: false,
}

/**
 * Record changed entrants at the current count and clear the pitch link
 * (sections 7.8, 8.4, 13.5). Even a no-op interrupts that link.
 */
export const afterSubstitution = (
  plate: PlateAppearanceState,
  ref: EventRef,
  batter: PlayerId,
  currentPitcher: Option.Option<PlayerId>,
  nextPitcher: Option.Option<PlayerId>,
): PlateAppearanceState => {
  const noted = afterThrowOrRunnerPlay(plate, ref)
  const pitched = pitchingChange(noted, currentPitcher, nextPitcher)
  return battingChange(pitched, batter)
}
