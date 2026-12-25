// Each stage of the fold takes a sealed value that only the stage before
// can make (review finding mxpiozrv-om4n7v:F1): the grouping of raw
// entries, the sound entries of phases 1 and 2, and the ledger's index.
// No literal holding plain entries, and no copy of a real value, is
// accepted as any of the three, so no exported function outside
// checkLedger and foldLedger accepts an unchecked collection of entries.
//
// The type-level cases are checked by `tsc` in `bun run check`: each
// constant's type annotation is the answer of an `Is...` question, so a
// wrong answer is a type error. Each question also answers true for its
// own type, which shows that it can come out true.
import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import type { Entry } from "../../src/domain/ledger.ts"
import type { GroupedEntries } from "../../src/features/fold.ts"
import {
  entriesIn,
  keyOf,
  placeOf,
  type LedgerIndex,
} from "../../src/features/ledger-index.ts"
import { indexOf } from "../../src/features/sealed.ts"
import type { SoundEntries } from "../../src/features/structure.ts"
import { checkedOf, record, setup } from "../support/ledger.ts"

/** Whether a type is accepted where the grouped entries are required. */
type IsGrouped<A> = [A] extends [GroupedEntries<string, string>] ? true : false

/** Whether a type is accepted where the sound entries are required. */
type IsSound<A> = [A] extends [SoundEntries<string, string>] ? true : false

/** Whether a type is accepted where a ledger's index is required. */
type IsIndex<A> = [A] extends [LedgerIndex<string, string>] ? true : false

const entries: ReadonlyArray<Entry<string, string>> = [
  setup("1@A"),
  record("2@A", "1@A", "1@A", "a ball"),
]
const checked = checkedOf(entries)

/** The checked ledger's index. */
const index = indexOf(checked)

/**
 * An index seen through its public members only, of which it has none
 * (review finding mxpj4fk4-mj5dpp:F2). The house lint refuses a spread of
 * a class instance itself (`@typescript-eslint/no-misused-spread`), so a
 * forger would spread a view like this one.
 */
const view: { readonly [K in keyof LedgerIndex<string, string>]: LedgerIndex<string, string>[K] } =
  index

/** A plain object with the same public members as `A`. */
type Literal<A> = { readonly [K in keyof A]: A[K] }

/** A literal shaped like the grouping's public members. */
type GroupedLiteral = Literal<GroupedEntries<string, string>>

/** A literal shaped like the sound entries' public members. */
type SoundLiteral = Literal<SoundEntries<string, string>>

const indexSpread = { ...view }

const groupedIsGrouped: IsGrouped<GroupedEntries<string, string>> = true
const soundIsSound: IsSound<SoundEntries<string, string>> = true
const indexIsIndex: IsIndex<typeof index> = true
const groupedLiteralIsGrouped: IsGrouped<GroupedLiteral> = false
const soundLiteralIsSound: IsSound<SoundLiteral> = false
const indexSpreadIsIndex: IsIndex<typeof indexSpread> = false
const entriesAreGrouped: IsGrouped<typeof entries> = false
const entriesAreSound: IsSound<typeof entries> = false

describe("the sealed stages of the fold", () => {
  it("accept their own values, and no literal or copy (type level)", () => {
    expect([groupedIsGrouped, soundIsSound, indexIsIndex]).toEqual([
      true,
      true,
      true,
    ])
    expect([
      groupedLiteralIsGrouped,
      soundLiteralIsSound,
      indexSpreadIsIndex,
      entriesAreGrouped,
      entriesAreSound,
    ]).toEqual([false, false, false, false, false])
  })

  it("leave an index's sealed entries out of a spread", () => {
    expect(Object.keys(indexSpread)).toEqual([])
    expect(entriesIn(index)).toEqual(entries)
  })

  it("gives the parentless setup a write depth of zero", () => {
    expect(placeOf(index, keyOf(setup("1@A").id))).toEqual(Option.some(0))
  })
})
