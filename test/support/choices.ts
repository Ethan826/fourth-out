// The source of choices for generated games: a stream of whole numbers
// from one script number, and picks and shuffles drawn from it.

/** A source of choices: a whole number below the number of choices. */
export type Choose = (choices: number) => number

/**
 * The Park–Miller minimal standard generator (Park and Miller, "Random
 * number generators: good ones are hard to find", CACM 1988): the next
 * of a stream of whole numbers from a seed.
 */
export const parkMiller = (seed: number): number =>
  (Math.max(1, seed) * 48271) % 2147483647

/** A stream of choices from one script number. */
export const chooser = (seed: number): Choose => {
  let state = parkMiller(seed + 1)
  return (choices) => {
    state = parkMiller(state)
    return state % choices
  }
}

/** One of `items`. */
export const oneOf = <A>(
  choose: Choose,
  items: ReadonlyArray<A>,
  fallback: A,
): A => items[choose(items.length)] ?? fallback

/**
 * The items in a random order: the Fisher–Yates shuffle (Knuth, The Art
 * of Computer Programming, volume 2, section 3.4.2, Algorithm P).
 */
export const shuffled = <A>(
  choose: Choose,
  items: ReadonlyArray<A>,
): Array<A> => {
  const result = [...items]
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = choose(index + 1)
    const here = result[index]
    const there = result[other]
    if (here === undefined || there === undefined) continue
    result[index] = there
    result[other] = here
  }
  return result
}
