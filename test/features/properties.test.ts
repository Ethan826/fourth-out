// Properties of the fold's diagnostics and its independence of order, over
// ledgers written by the scripted writer with two devices, inserts,
// corrections, retractions and undos (design section 14, claims L2, L3,
// L4 and L6).
import { describe, expect, it } from "@effect/vitest"
import { ReferenceRole } from "../../src/domain/ledger.ts"
import {
  Fork,
  IdentifierConflict,
  MissingReference,
  MultipleRoots,
  ReferenceCycle,
  foldLedger,
  type LedgerRefusal,
} from "../../src/features/fold.ts"
import {
  record,
  ref,
  refusalsOf,
  setup,
  show,
  type TestEntry,
} from "../support/ledger.ts"
import { shuffled } from "../support/orders.ts"
import { numbers, propertyRuns, scripted, scripts } from "../support/script.ts"
import { headOf } from "../support/writer.ts"

/** One defect of phases 1 and 2 a breaker adds, with its refusal. */
interface Defect {
  readonly entries: ReadonlyArray<TestEntry>
  readonly refusal: LedgerRefusal
}

/**
 * Independent defects, each from a different check of phases 1 and 2, in
 * the order of design section 6.9: a conflict on the setup, a missing
 * parent, a self-reference and a second root. None touches the others.
 */
const defects: ReadonlyArray<Defect> = [
  {
    entries: [setup("1@A", "another lineup")],
    refusal: new IdentifierConflict({ id: ref("1@A") }),
  },
  {
    entries: [record("500@Q", "400@Z", "1@A", "q")],
    refusal: new MissingReference({
      entry: ref("500@Q"),
      role: ReferenceRole.enums.Parent,
      missing: ref("400@Z"),
    }),
  },
  {
    entries: [record("600@R", "600@R", "1@A", "r")],
    refusal: new ReferenceCycle({ entries: [ref("600@R")] }),
  },
  {
    entries: [setup("1@Z")],
    refusal: new MultipleRoots({ roots: [ref("1@A"), ref("1@Z")] }),
  },
]

/** Two different defects, picked by two numbers, in table order. */
const twoDefects = (first: number, second: number): ReadonlyArray<Defect> => {
  const one = first % defects.length
  const other = (one + 1 + (second % (defects.length - 1))) % defects.length
  return [Math.min(one, other), Math.max(one, other)].flatMap((index) => {
    const defect = defects[index]
    return defect === undefined ? [] : [defect]
  })
}

describe("claims L2 and L3: only the set of entries counts", () => {
  it.prop(
    "a permutation changes neither the game nor the diagnostic",
    [scripts, numbers],
    ([script, seed]) => {
      const { entries } = scripted(script).writer
      expect(foldLedger(shuffled(entries, seed))).toEqual(foldLedger(entries))
    },
    propertyRuns,
  )

  it.prop(
    "two independent defects are both reported, in every order",
    [scripts, numbers, numbers],
    ([script, first, second]) => {
      const chosen = twoDefects(first, second)
      const broken = [
        ...scripted(script).writer.entries,
        ...chosen.flatMap((defect) => defect.entries),
      ]
      const expected = chosen.map((defect) => defect.refusal)
      expect(expected.length).toBe(2)
      expect(refusalsOf(broken)).toEqual(expected)
      expect(refusalsOf(shuffled(broken, second))).toEqual(expected)
      expect(refusalsOf([...broken].reverse())).toEqual(expected)
    },
    propertyRuns,
  )
})

describe("claim L4: an exact duplicate changes nothing", () => {
  it.prop(
    "on valid and on refused ledgers",
    [scripts, numbers],
    ([script, choice]) => {
      const valid = scripted(script).writer.entries
      const defect = defects[choice % defects.length]
      const refused = [...valid, ...(defect?.entries ?? [])]
      for (const entries of [valid, refused]) {
        const copied = entries[choice % entries.length]
        expect(copied).toBeDefined()
        expect(foldLedger([...entries, ...(copied ? [copied] : [])])).toEqual(
          foldLedger(entries),
        )
      }
    },
    propertyRuns,
  )
})

describe("claim L6: every fork is reported with both children", () => {
  it.prop(
    "two acts after one head, on two devices, with equal or other counters",
    [scripts, numbers],
    ([script, gap]) => {
      const { writer } = scripted(script)
      const head = headOf(writer)
      const onA = `${String(head.counter + 1)}@A`
      const onB = `${String(head.counter + 1 + (gap % 3))}@B`
      const forked = [
        ...writer.entries,
        record(onA, show(head), "1@A", "x"),
        record(onB, show(head), "1@A", "y"),
      ]
      expect(refusalsOf(forked)).toEqual([
        new Fork({ parent: head, children: [ref(onA), ref(onB)] }),
      ])
    },
    propertyRuns,
  )
})
