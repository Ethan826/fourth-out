// The strict decoders' promise over plain JSON data (coordinator rulings
// F5 and R3; review mxq6fkan-how1ag, F1): take a valid encoded value, add
// one unknown key to any object in it, at any depth, and the decoder
// refuses it with the one error at that key of that object. Values come
// from arbitraries derived from the schemas, and the object is picked
// by a generated index among every object the value holds.
import { describe, expect, it } from "@effect/vitest"
import { Arbitrary, Predicate, Result, Schema } from "effect"
import {
  decodeGameEvent,
  encodeGameEvent,
  GameEvent,
} from "../../src/domain/events.ts"
import {
  decodeGameEntry,
  encodeGameEntry,
  GameEntry,
} from "../../src/domain/game-ledger.ts"
import {
  decodeGameSetup,
  encodeGameSetup,
  GameSetup,
} from "../../src/domain/game.ts"
import { decoded, refusedAt } from "../support/issues.ts"

/** A path into an encoded value. */
type Path = ReadonlyArray<string | number>

/** The key no schema declares. */
const unknownKey = "unexpectedKey"

/** The path of every object in a JSON value, the value itself first. */
const objectPaths = (value: unknown, path: Path = []): ReadonlyArray<Path> => {
  if (Array.isArray(value)) {
    return value.flatMap((item: unknown, index) => objectPaths(item, [...path, index]))
  }
  if (Predicate.isObject(value)) {
    return [path, ...Object.entries(value).flatMap(([key, item]) => objectPaths(item, [...path, key]))]
  }
  return []
}

/** A copy of a JSON value with the unknown key added to the object at `path`. */
const withUnknownKey = (value: unknown, path: Path): unknown => {
  const [head, ...rest] = path
  if (head === undefined) return { ...(Predicate.isObject(value) ? value : {}), [unknownKey]: 1 }
  if (Array.isArray(value)) {
    return value.map((item: unknown, index) => (index === head ? withUnknownKey(item, rest) : item))
  }
  return Predicate.isObject(value)
    ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, key === head ? withUnknownKey(item, rest) : item]))
    : value
}

/** A generated index, to pick one object among a value's objects. */
const pick = Arbitrary.schema(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 10_000 })))

/** Runs per property. */
const runs = { arbitrary: { runs: 300 } }

/** Adds the key at a picked object, and asserts where the decoder refuses. */
const refusesAtPickedObject = (
  encoded: unknown,
  index: number,
  decode: (input: unknown) => Result.Result<unknown, Schema.SchemaError>,
) => {
  const paths = objectPaths(encoded)
  const path = paths[index % paths.length] ?? []
  expect(Result.isSuccess(decode(encoded))).toBe(true)
  expect(refusedAt(decode(withUnknownKey(encoded, path)))).toEqual([[...path, unknownKey]])
}

describe("an unknown key in any object, at any depth, is refused there", () => {
  it.prop(
    "in a game event",
    [Arbitrary.schema(GameEvent), pick],
    ([event, index]) => {
      refusesAtPickedObject(decoded(encodeGameEvent(event)), index, decodeGameEvent)
    },
    runs,
  )

  it.prop(
    "in a setup",
    [Arbitrary.schema(GameSetup), pick],
    ([setup, index]) => {
      refusesAtPickedObject(decoded(encodeGameSetup(setup)), index, decodeGameSetup)
    },
    runs,
  )

  it.prop(
    "in a ledger entry",
    [Arbitrary.schema(GameEntry), pick],
    ([entry, index]) => {
      refusesAtPickedObject(decoded(encodeGameEntry(entry)), index, decodeGameEntry)
    },
    runs,
  )

  it("the walk finds every object of a nested value", () => {
    const value = { a: [{ b: {} }, 2], c: { d: null } }
    expect(objectPaths(value)).toEqual([[], ["a", 0], ["a", 0, "b"], ["c"]])
    expect(withUnknownKey(value, ["a", 0, "b"])).toEqual({ a: [{ b: { [unknownKey]: 1 } }, 2], c: { d: null } })
  })
})
