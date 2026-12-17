/**
 * The two checks of a batter play that come first, where T04 deferred
 * the play to T05 (task ruling 7; coordinator ruling R1, item 2): a balk
 * alongside a batter play, and a stated outcome for a batter whom a
 * foul-fly error leaves at the plate.
 */
import { Array as Arr, Option } from "effect"
import { RunnerOrigin } from "../domain/bases.ts"
import type { EventRef } from "../domain/effective.ts"
import type { BatterPlay } from "../domain/events.ts"
import { BatterResult } from "../domain/plays.ts"
import {
  BalkAlongsideBatterPlay,
  BatterStillAtBat,
} from "./inconsistencies.ts"
import { isBalk } from "./support.ts"

/**
 * `BalkAlongsideBatterPlay` when a part in `alongside` is a balk: under
 * OBR rule 6.02(a) either the balk is enforced and there is no batter
 * play, or play goes on without regard to the balk (task ruling 7).
 */
export const balkAlongside = (
  ref: EventRef,
  play: typeof BatterPlay.Type,
): Option.Option<BalkAlongsideBatterPlay> =>
  Arr.some(play.alongside, isBalk)
    ? Option.some(new BalkAlongsideBatterPlay({ event: ref }))
    : Option.none()

/**
 * `BatterStillAtBat` when a foul-fly error states an outcome for the
 * batter, who stays at the plate with his count (task rulings 1 and 7).
 * The batter's outcome is read by its declared key (coordinator ruling
 * R3, item F3).
 */
export const batterStillAtBat = (
  ref: EventRef,
  play: typeof BatterPlay.Type,
): Option.Option<BatterStillAtBat> =>
  play.result === BatterResult.enums.FoulFlyError &&
  Option.isSome(play.runners[RunnerOrigin.enums.Batter])
    ? Option.some(new BatterStillAtBat({ event: ref }))
    : Option.none()
