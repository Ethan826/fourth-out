// Orders to fold a ledger in: every permutation of a small ledger, a
// deterministic shuffle, and the original, reversed and generated orders
// with and without repeats that coordinator ruling F8 asks for.

/** How many generated orders {@link ordersOf} gives. */
const generatedOrders = 200

/** Every permutation of a small list. */
export const permutations = <A>(items: ReadonlyArray<A>): Array<Array<A>> =>
  items.length === 0
    ? [[]]
    : items.flatMap((item, index) =>
        permutations([...items.slice(0, index), ...items.slice(index + 1)]).map(
          (rest) => [item, ...rest],
        ),
      )

/** Mulberry32's increment, added to the state at each step. */
const mulberryIncrement = 0x6d2b79f5

/** 2 to the 32nd: the number of 32-bit outputs, to scale one into [0, 1). */
const outputs = 4294967296

/**
 * One step of Mulberry32 (Tommy Ettinger, 2017, public domain;
 * gist.github.com/tommyettinger/46a874533244883189143505d203312c): the
 * next state and a draw in [0, 1). `Math.imul` and the 32-bit operators
 * keep every product exact, which plain multiplication of Numbers past
 * 2 to the 53rd does not (review finding mxpj4fk4-mj5dpp:F3).
 */
const mulberry32 = (state: number): readonly [number, number] => {
  const next = (state + mulberryIncrement) | 0
  const mixed = Math.imul(next ^ (next >>> 15), next | 1)
  const remixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)) ^ mixed
  return [next, ((remixed ^ (remixed >>> 14)) >>> 0) / outputs]
}

/**
 * A deterministic shuffle of `items` by `seed`: Fisher and Yates's
 * shuffle (Durstenfeld's in-place form) driven by {@link mulberry32}, so
 * a test runs a ledger in many orders without an unseeded random source.
 */
export const shuffled = <A>(items: ReadonlyArray<A>, seed: number): Array<A> => {
  const result = [...items]
  let state = seed
  for (let index = result.length - 1; index > 0; index -= 1) {
    const [next, draw] = mulberry32(state)
    state = next
    const other = Math.floor(draw * (index + 1))
    const held = result[index]
    const swapped = result[other]
    if (held !== undefined && swapped !== undefined) {
      result[index] = swapped
      result[other] = held
    }
  }
  return result
}

/**
 * `order` with a copy of every other entry placed right after it, so the
 * entries still come in the order given (coordinator ruling F8: the
 * original and reversed orders with repeats).
 */
export const repeatedInPlace = <A>(
  order: ReadonlyArray<A>,
  seed: number,
): Array<A> =>
  order.flatMap((item, index) =>
    (index + seed) % 2 === 0 ? [item, item] : [item],
  )

/**
 * The original order, the reverse and 200 generated orders, each also
 * with a repeat of every other entry. The original and the reverse keep
 * their order with the repeats placed in it; a generated order has its
 * repeats shuffled in.
 */
export const ordersOf = <A>(
  entries: ReadonlyArray<A>,
): ReadonlyArray<ReadonlyArray<A>> => {
  const original = [...entries]
  const reversed = [...entries].reverse()
  const generated = Array.from({ length: generatedOrders }, (_, seed) =>
    shuffled(entries, seed),
  )
  const generatedRepeated = generated.map((order, seed) =>
    shuffled(
      [...order, ...order.filter((_, index) => (index + seed) % 2 === 0)],
      seed,
    ),
  )
  return [
    original,
    reversed,
    ...generated,
    repeatedInPlace(original, 0),
    repeatedInPlace(reversed, 0),
    ...generatedRepeated,
  ]
}
