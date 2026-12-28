import { describe, expect, it } from "@effect/vitest"
import { Array as Arr, Schema, SchemaAST } from "effect"
import { PlateBase } from "../../src/domain/bases.ts"
import { StealBase } from "../../src/domain/runner-parts.ts"
import { LedgerRefusalTag } from "../../src/features/refusals.ts"
import { ownedBy, vocabularies, type Vocabulary } from "../support/vocabulary-inventory.ts"
import { modulesWithStrings, stringsIn, vocabularyRecords } from "../support/vocabulary-source.ts"

const modules = () => Arr.dedupe(Object.values(vocabularies).map((each) => each.module))

const ownershipProblems = (inventory: ReadonlyArray<Vocabulary>) => {
  const repeated = Arr.dedupe(inventory.flatMap(ownedBy).filter(
    (value, index, all) => all.indexOf(value) !== index,
  ))
  const divergent = inventory.flatMap(({ schema, spread }) =>
    spread.flatMap((source) => Object.entries(source.enums).filter(
      ([key, value]) => schema.enums[key] !== value,
    ).map(([key]) => key)))
  const unregistered = inventory.flatMap(({ spread }) =>
    spread.filter((source) => !inventory.some(({ schema }) => schema === source)))
  return { repeated, divergent, unregistered }
}

it("each string has one owner and every registered spread keeps its source keys and values", () => {
  expect(ownershipProblems(Object.values(vocabularies))).toEqual({
    repeated: [], divergent: [], unregistered: [],
  })
})

it("rejects an altered spread and a string with two owners", () => {
  const source = Schema.Enum({ Sample: "sample" })
  const other = Schema.Enum({ Sample: "altered", Extra: "sample" })
  const owner = { schema: source, module: "source", spread: [] }
  const derived = { schema: other, module: "derived", spread: [source] }
  expect(ownershipProblems([owner, derived])).toEqual({
    repeated: ["sample"], divergent: ["Sample"], unregistered: [],
  })
})

const ledgerRefusals =
  "IdentifierConflict MissingReference ReferenceCycle ReferenceNotEarlier " +
  "MultipleParents SetupMissing MultipleRoots SetupNotRoot MissingParent " +
  "Fork AnchorNotEvent TargetKindMismatch CorrectionOfRetracted " +
  "ReplacementKindMismatch RetractionOfRetracted UndoNotLatest"

const ledgerModule = "src/features/refusals.ts"

describe("the enum definitions", () => {
  it("each vocabulary is backed by an Effect enum AST", () => {
    const registered = Object.values(vocabularies).map(({ schema }) => schema)
    const schemas = [...registered, StealBase, LedgerRefusalTag]
    expect(schemas.every((schema) => SchemaAST.isEnum(schema.ast))).toBe(true)
  })

  it("pins the names of the two unregistered enums", () => {
    expect(StealBase.enums).toEqual({
      Second: PlateBase.enums.Second,
      Third: PlateBase.enums.Third,
      HomePlate: PlateBase.enums.HomePlate,
    })
    const tags = ledgerRefusals.split(" ")
    expect(LedgerRefusalTag.enums).toEqual(
      Object.fromEntries(tags.map((tag) => [tag, tag])),
    )
  })

  it("has no second exported or const-asserted vocabulary record", () => {
    const registered = Object.values(vocabularies).flatMap(ownedBy)
    expect(vocabularyRecords([...registered, ...ledgerRefusals.split(" ")]))
      .toEqual([])
  })

  it("spells each registered string once even in its exempt module", () => {
    const spellings = new Map(
      modules().map((module) => [module, stringsIn(module)]),
    )
    Object.values(vocabularies).forEach((vocabulary) => {
      const values = spellings.get(vocabulary.module) ?? []
      const owned = ownedBy(vocabulary)
      expect(values.filter((value) => owned.includes(value)).sort())
        .toEqual([...owned].sort())
    })
  })

  it("spells each ledger refusal tag once, in its definition", () => {
    const tags = ledgerRefusals.split(" ")
    expect(modulesWithStrings(tags)).toEqual([ledgerModule])
    expect(stringsIn(ledgerModule).filter((value) => tags.includes(value)))
      .toEqual(tags)
  })
})
