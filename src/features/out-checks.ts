/**
 * The checks of a play that read its forces (design section 7.6; task
 * ruling 6): `forceRemovedAtOut` on an outcome that cannot carry it, and
 * a play mark its outs do not bear out.
 */
import {
  Array as Arr,
  HashSet,
  Match,
  Option,
  Record as Rec,
  pipe,
} from "effect"
import { Base, RunnerOrigin } from "../domain/bases.ts"
import type { EventRef } from "../domain/effective.ts"
import { PlayMark, ThirdOutKind } from "../domain/plays.ts"
import type { ResolvedOutcomes } from "../domain/resolution.ts"
import { kindsInOrder, ordersOf, type Forces, type PlayOut } from "./forces.ts"
import {
  ForceRemovedInvalid,
  MarkInconsistentWithOuts,
} from "./inconsistencies.ts"
import { momentsOf, outsAmong, type Moment } from "./play-order.ts"
import { inStatedOrder, outsOf, type Made } from "./third-out.ts"

/** The outs a double-play mark needs (task ruling 6). */
const outsForDoublePlay = 2

/** The outs a triple-play mark needs (task ruling 6). */
const outsForTriplePlay = 3

/**
 * The first `ForceRemovedInvalid`, in the order of origins (design
 * section 7.6): the flag on a runner not forced at the start of the
 * play, on the batter's out anywhere but first, or on the batter's out
 * when he is no runner. On a strikeout the flag at first is what makes
 * him one (owner ruling R3, point A), so it is refused there only by
 * `BatterMayNotRun`, earlier.
 */
export const forceRemovedInvalid = (
  ref: EventRef,
  forces: Forces,
  outcomes: ResolvedOutcomes,
): Option.Option<ForceRemovedInvalid> => {
  const isInvalid = (out: PlayOut) =>
    out.forceRemoved &&
    Match.value(out.origin).pipe(
      Match.when(
        RunnerOrigin.enums.Batter,
        () => !forces.batterRuns || out.place !== Base.enums.First,
      ),
      Match.orElse((base) => !forces.forced[base]),
    )
  return pipe(
    outsOf(momentsOf(outcomes)),
    Arr.findFirst(isInvalid),
    Option.map(
      (out) => new ForceRemovedInvalid({ event: ref, origin: out.origin }),
    ),
  )
}

/**
 * The first mark, in the order of `PlayMark`, that the play's outs do
 * not bear out (task ruling 6): a double-play mark with fewer than two
 * outs, the triple-play mark with fewer than three, and `forceOut` with
 * no out derived as a force: in the stated order, or with none stated,
 * in any order of the outs. On a third-out play whose kind is open,
 * `forceOut` is not checked (coordinator ruling R1, item 3). `made` is
 * the play's third out, worked out once by the step (design section
 * 8.2).
 */
export const markInconsistent = (
  ref: EventRef,
  marks: HashSet.HashSet<PlayMark>,
  forces: Forces,
  outcomes: ResolvedOutcomes,
  made: Option.Option<Made>,
): Option.Option<MarkInconsistentWithOuts> => {
  const moments = momentsOf(outcomes)
  const outs = Arr.length(outsAmong(moments))
  const kindOpen = Option.exists(made, (third) => Option.isNone(third.kind))
  const fails = (mark: PlayMark) =>
    Match.value(mark).pipe(
      Match.whenOr(
        PlayMark.enums.DoublePlay,
        PlayMark.enums.GroundedIntoDoublePlay,
        PlayMark.enums.LinedIntoDoublePlay,
        () => outs < outsForDoublePlay,
      ),
      Match.when(PlayMark.enums.TriplePlay, () => outs < outsForTriplePlay),
      Match.when(
        PlayMark.enums.ForceOut,
        () => !kindOpen && !someForce(forces, moments),
      ),
      Match.orElse(() => false),
    )
  const isFailing = (mark: PlayMark) => HashSet.has(marks, mark) && fails(mark)
  return pipe(
    Arr.findFirst(Rec.values(PlayMark.enums), isFailing),
    Option.map(
      (mark) => new MarkInconsistentWithOuts({ event: ref, mark, outs }),
    ),
  )
}

/** Whether some out is a force: in the stated order, or in any order. */
const someForce = (forces: Forces, moments: ReadonlyArray<Moment>) => {
  const hasForce = (outs: ReadonlyArray<PlayOut>) =>
    Arr.contains(kindsInOrder(forces, outs), ThirdOutKind.enums.Force)
  const outMoments = outsAmong(moments)
  return Option.match(inStatedOrder(outMoments), {
    onNone: () => Arr.some(ordersOf(outsOf(outMoments)), hasForce),
    onSome: (ordered) => hasForce(outsOf(ordered)),
  })
}
