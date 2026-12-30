// The ledger's Domain types: the schemas decode what section 5 allows and
// refuse what it does not, every reference is an `EntryId` and no entry
// field is a number but the counter (claim L1), `parents` is a set that
// may hold two members (claim L11), identifiers are ordered as section
// 5.1 says. Claim V1, for these three vocabularies and every later one,
// is in test/domain/vocabularies.test.ts.
import { describe, expect, it } from "@effect/vitest"
import { Array as Arr, Order, Result, Schema, SchemaAST, String as Text } from "effect"
import {
  Entry,
  EntryId,
  EntryIdOrder,
  EntryKind,
  DeviceId,
  computerOf,
  type Entry as EntryType,
} from "../../src/domain/ledger.ts"
import { ref } from "../support/ledger.ts"

it.each([
  ["mac/1", "mac"], ["mac", "mac"], ["mac/", "mac"], ["mac/1/2", "mac"],
  ["/1", Text.empty], [Text.empty, Text.empty],
])("finds the computer part of %j", (device, expected) => {
  expect(computerOf(DeviceId.make(device))).toBe(expected)
})

it("orders openings by the full device identifier at equal counters", () => {
  expect(EntryIdOrder(ref("2@mac/1"), ref("2@mac/2"))).toBe(-1)
})

/** Entries whose setup and events are strings. */
const StringEntry = Entry(Schema.String, Schema.String)

/** Decodes an entry, keeping the result. */
const decode = Schema.decodeUnknownResult(StringEntry)

/** An identifier as it is encoded. */
const encodedId = (counter: number, device: string) => ({ counter, device })

/** A record entry as it is encoded, with the given parents. */
const encodedRecord = (parents: ReadonlyArray<ReturnType<typeof encodedId>>) => ({
  id: encodedId(7, "A"),
  parents,
  act: {
    _tag: EntryKind.enums.Record,
    anchor: encodedId(5, "A"),
    events: ["a ball"],
  },
})

describe("the Entry schema", () => {
  it("decodes a record to the Entry type", () => {
    const decoded = decode(encodedRecord([encodedId(5, "A")]))
    expect(Result.isSuccess(decoded)).toBe(true)
    const typed: Result.Result<EntryType<string, string>, unknown> = decoded
    expect(Result.getOrElse(typed, () => undefined)?.parents).toEqual([ref("5@A")])
  })

  it("accepts two parents in either order (claim L11)", () => {
    expect(Result.isSuccess(decode(encodedRecord([encodedId(5, "A"), encodedId(6, "B")])))).toBe(true)
    expect(Result.isSuccess(decode(encodedRecord([encodedId(6, "B"), encodedId(5, "A")])))).toBe(true)
  })

  it("refuses a repeated parent, since parents is a set", () => {
    expect(Result.isFailure(decode(encodedRecord([encodedId(5, "A"), encodedId(5, "A")])))).toBe(true)
  })

  it("refuses a counter that is not a whole number from 1", () => {
    expect(Result.isFailure(decode({ ...encodedRecord([]), id: encodedId(0, "A") }))).toBe(true)
    expect(Result.isFailure(decode({ ...encodedRecord([]), id: encodedId(1.5, "A") }))).toBe(true)
  })

  it("refuses a record with no events and a retraction with an unknown cause", () => {
    const record = encodedRecord([])
    expect(Result.isFailure(decode({ ...record, act: { ...record.act, events: [] } }))).toBe(true)
    expect(
      Result.isFailure(
        decode({
          ...record,
          act: {
            _tag: EntryKind.enums.Retract,
            target: encodedId(5, "A"),
            cause: "elsewhere",
          },
        }),
      ),
    ).toBe(true)
  })

  it("keeps a setup and events offered as replacements apart", () => {
    const correction = (replacement: unknown) => ({
      ...encodedRecord([]),
      act: {
        _tag: EntryKind.enums.Correct,
        target: encodedId(5, "A"),
        replacement,
      },
    })
    expect(
      Result.isSuccess(
        decode(correction({ _tag: EntryKind.enums.Setup, setup: "x" })),
      ),
    ).toBe(true)
    expect(
      Result.isSuccess(
        decode(correction({ _tag: EntryKind.enums.Record, events: ["x"] })),
      ),
    ).toBe(true)
    expect(
      Result.isFailure(
        decode(correction({ _tag: EntryKind.enums.Record, setup: "x" })),
      ),
    ).toBe(true)
  })
})

/** What the walk of a schema found, and where. */
interface Found {
  readonly path: string
  readonly found: "identifier" | "number"
}

/** Every identifier and every number in a schema, with its path. */
const inspect = (ast: SchemaAST.AST, path: string): ReadonlyArray<Found> => {
  if (ast === EntryId.ast) return [{ path, found: "identifier" }]
  if (SchemaAST.isNumber(ast)) return [{ path, found: "number" }]
  if (SchemaAST.isObjects(ast)) {
    return ast.propertySignatures.flatMap((field) =>
      inspect(field.type, `${path}.${String(field.name)}`),
    )
  }
  if (SchemaAST.isArrays(ast)) {
    return [...ast.elements, ...ast.rest].flatMap((item) => inspect(item, `${path}[]`))
  }
  if (SchemaAST.isUnion(ast)) {
    return ast.types.flatMap((member, index) => inspect(member, `${path}|${String(index)}`))
  }
  return []
}

describe("claim L1: references are identifiers, never positions", () => {
  it("every field that names an entry is an EntryId, and no other field is a number", () => {
    const found = Arr.dedupe(inspect(StringEntry.ast, "entry").map((each) => `${each.found} ${each.path}`))
    expect([...found].sort()).toEqual(
      [
        "identifier entry.act|1.anchor",
        "identifier entry.act|2.target",
        "identifier entry.act|3.target",
        "identifier entry.id",
        "identifier entry.parents[]",
      ].sort(),
    )
  })

  it("the only number in an identifier is its counter", () => {
    expect(
      SchemaAST.isObjects(EntryId.ast)
        ? EntryId.ast.propertySignatures.flatMap((field) =>
            inspect(field.type, String(field.name)),
          )
        : [],
    ).toEqual([{ path: "counter", found: "number" }])
  })
})

describe("the order on identifiers (design section 5.1)", () => {
  it("orders by counter, then by device", () => {
    const sorted = Arr.sort([ref("2@B"), ref("10@A"), ref("2@A"), ref("1@C")], EntryIdOrder)
    expect(sorted).toEqual([ref("1@C"), ref("2@A"), ref("2@B"), ref("10@A")])
    expect(EntryIdOrder(ref("3@A"), ref("3@A"))).toBe(0)
    expect(Order.isLessThan(EntryIdOrder)(ref("9@Z"), ref("10@A"))).toBe(true)
  })
})
