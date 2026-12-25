import { expect, it } from "@effect/vitest"
import { ordersOf } from "../../src/features/forces.ts"

it.each([
  { items: [], orders: [[]] },
  { items: [1], orders: [[1]] },
  { items: [1, 2], orders: [[1, 2], [2, 1]] },
  { items: [1, 2, 3], orders: [
    [1, 2, 3], [1, 3, 2], [2, 1, 3], [2, 3, 1], [3, 1, 2], [3, 2, 1],
  ] },
  { items: [3, 1, 2], orders: [
    [3, 1, 2], [3, 2, 1], [1, 3, 2], [1, 2, 3], [2, 3, 1], [2, 1, 3],
  ] },
  { items: [1, 2, 3, 4], orders: [
    [1, 2, 3, 4], [1, 2, 4, 3], [1, 3, 2, 4],
    [1, 3, 4, 2], [1, 4, 2, 3], [1, 4, 3, 2],
    [2, 1, 3, 4], [2, 1, 4, 3], [2, 3, 1, 4],
    [2, 3, 4, 1], [2, 4, 1, 3], [2, 4, 3, 1],
    [3, 1, 2, 4], [3, 1, 4, 2], [3, 2, 1, 4],
    [3, 2, 4, 1], [3, 4, 1, 2], [3, 4, 2, 1],
    [4, 1, 2, 3], [4, 1, 3, 2], [4, 2, 1, 3],
    [4, 2, 3, 1], [4, 3, 1, 2], [4, 3, 2, 1],
  ] },
  { items: [1, 1], orders: [[1, 1], [1, 1]] },
])("permutations of $items follow input position", ({ items, orders }) => {
  expect(ordersOf(items)).toEqual(orders)
})
