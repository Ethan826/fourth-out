/**
 * A persistent stack, so that the walks over deep ledgers keep their own
 * stack as a value instead of using the call stack (coordinator ruling 6:
 * a chain of 10,000 entries must fold).
 */
import { Array as Arr, Option, pipe } from "effect"

/** One cell of a {@link Stack}. */
export interface StackCell<A> {
  /** The item at the top of this stack. */
  readonly top: A
  /** The cells below the top, or none when the top is the last item. */
  readonly rest: Stack<A>
}

/** A persistent stack: none when empty. */
export type Stack<A> = Option.Option<StackCell<A>>

/** The stack holding `items`, the last of them on top. */
export const stackOf = <A>(items: ReadonlyArray<A>): Stack<A> =>
  pushAll(Option.none(), items)

/** `stack` with `item` on top. */
export const push = <A>(stack: Stack<A>, item: A): Stack<A> =>
  Option.some({ top: item, rest: stack })

/** `stack` with each of `items` pushed in turn, the last on top. */
export const pushAll = <A>(stack: Stack<A>, items: ReadonlyArray<A>) =>
  Arr.reduce(items, stack, push)

/**
 * Runs `step` from `initial` until it returns none, and gives the last
 * state. The loop is `Array.unfold`'s, so it uses no call stack.
 */
export const iterate = <S>(
  initial: S,
  step: (state: S) => Option.Option<S>,
): S =>
  pipe(
    Arr.unfold(Option.some(initial), stateAndNext(step)),
    Arr.last,
    Option.getOrElse(() => initial),
  )

/** One unfolding step: emit the state, and compute the next one. */
const stateAndNext =
  <S>(step: (state: S) => Option.Option<S>) =>
  (state: Option.Option<S>): Option.Option<readonly [S, Option.Option<S>]> =>
    Option.map(state, withNext(step))

/** A state paired with the state `step` gives after it. */
const withNext =
  <S>(step: (state: S) => Option.Option<S>) =>
  (current: S): readonly [S, Option.Option<S>] => [current, step(current)]
