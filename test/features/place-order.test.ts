import { describe, expect, it } from "@effect/vitest"
import { Base, PlateBase, RunnerOrigin } from "../../src/domain/bases.ts"
import {
  baseOrder,
  byDistance,
  byOrigin,
  crossed,
  originOrder,
  outAt,
  reachedAt,
} from "../../src/features/places.ts"

const bases = [Base.enums.First, Base.enums.Second, Base.enums.Third]
const origins = [RunnerOrigin.enums.Batter, ...bases]
const destinations = [
  { place: reachedAt(Base.enums.First), distance: 1 },
  { place: outAt(Base.enums.First), distance: 1 },
  { place: reachedAt(Base.enums.Second), distance: 2 },
  { place: outAt(Base.enums.Second), distance: 2 },
  { place: reachedAt(Base.enums.Third), distance: 3 },
  { place: outAt(Base.enums.Third), distance: 3 },
  { place: crossed, distance: 4 },
  { place: outAt(PlateBase.enums.HomePlate), distance: 4 },
]

describe("the order of places", () => {
  it("lists bases and origins in running order", () => {
    expect(baseOrder).toEqual(bases)
    expect(originOrder).toEqual(origins)
  })

  it("compares every pair of origins in running order", () => {
    origins.forEach((left, leftPosition) => {
      origins.forEach((right, rightPosition) => {
        expect(byOrigin(left, right)).toBe(
          Math.sign(leftPosition - rightPosition),
        )
      })
    })
  })

  it("compares every pair of destinations by distance", () => {
    destinations.forEach((left) => {
      destinations.forEach((right) => {
        expect(
          byDistance(left.place, right.place),
          JSON.stringify([left.place, right.place]),
        ).toBe(Math.sign(left.distance - right.distance))
      })
    })
  })
})
