import { expect } from "@effect/vitest"
import { Predicate, SchemaAST } from "effect"
import { GameEntry } from "../../src/domain/game-ledger.ts"

/** The encoded schema, with optional keys and without Domain transforms. */
export const wireEntry = SchemaAST.toEncoded(GameEntry.ast)

type Samples = readonly [unknown, ...Array<unknown>]

/** One base and its one-field changes, including alternate union branches. */
export const samples = (ast: SchemaAST.AST): Samples => {
  if (SchemaAST.isObjects(ast)) return objectSamples(ast)
  if (SchemaAST.isArrays(ast)) return arraySamples(ast)
  if (SchemaAST.isUnion(ast)) return unionSamples(ast)
  if (SchemaAST.isEnum(ast)) {
    return nonempty(ast.enums.map(([, value]) => value))
  }
  if (SchemaAST.isLiteral(ast)) return [ast.literal]
  if (SchemaAST.isBoolean(ast)) return [false, true]
  if (SchemaAST.isString(ast)) return ["sample", "changed"]
  if (SchemaAST.isNumber(ast)) return [1, 2]
  return expect.unreachable("unsupported handoff schema node")
}

const nonempty = (values: ReadonlyArray<unknown>): Samples => {
  const [first, ...rest] = values
  if (values.length === 0) return expect.unreachable("empty sample set")
  return [first, ...rest]
}

const unionSamples = (union: SchemaAST.Union): Samples =>
  nonempty(union.types.flatMap((branch) => samples(branch)))

const field = ({ name, type }: SchemaAST.PropertySignature) => ({
  name, optional: SchemaAST.isOptional(type), values: samples(type),
})

const objectSamples = ({
  propertySignatures, indexSignatures,
}: SchemaAST.Objects): Samples => {
  expect(indexSignatures).toEqual([])
  const fields = propertySignatures.map(field)
  const base = Object.fromEntries(fields.map(({ name, values: [first] }) =>
    [name, first]))
  const variations = fields.flatMap(({ name, optional, values: [, ...rest] }) =>
    changeField(base, name, optional, rest))
  return [base, ...variations]
}

const changeField = (
  base: Readonly<Record<PropertyKey, unknown>>, name: PropertyKey,
  optional: boolean, variants: ReadonlyArray<unknown>,
) => {
  const changes = variants.map((value) => ({ ...base, [name]: value }))
  const { [name]: omitted, ...withoutKey } = base
  return optional && omitted !== undefined ? [...changes, withoutKey] : changes
}

const arraySamples = ({ elements, rest }: SchemaAST.Arrays): Samples => {
  const [repeated] = rest
  expect(rest.length).toBeLessThanOrEqual(1)
  const items = (elements.length > 0 || !repeated
    ? elements : [repeated]).map(samples)
  const base = items.map(([first]) => first)
  const changes = items.flatMap(([, ...variants], index) =>
    variants.map((value) => settingItem(base, index, value)))
  const empty = elements.length === 0 && repeated ? [[]] : []
  return [base, ...changes, ...empty]
}

const settingItem = (
  items: ReadonlyArray<unknown>, index: number, value: unknown,
) => items.map((item, at) => at === index ? value : item)

/** Each object or vocabulary under the wire schema, including union arms. */
export const wireNodes = (ast: SchemaAST.AST): ReadonlyArray<SchemaAST.AST> => {
  if (SchemaAST.isObjects(ast)) {
    const fields = ast.propertySignatures.flatMap(({ type }) => wireNodes(type))
    return [ast, ...fields]
  }
  if (SchemaAST.isArrays(ast)) {
    return [...ast.elements, ...ast.rest].flatMap(wireNodes)
  }
  if (SchemaAST.isUnion(ast)) return ast.types.flatMap(wireNodes)
  return [ast]
}

/** A stable set of wire object keys, one signature per object shape. */
export const objectKeys = (nodes: ReadonlyArray<SchemaAST.AST>) =>
  sortedUnique(nodes.filter(SchemaAST.isObjects).map(({ propertySignatures }) =>
    propertySignatures.map(({ name }) => String(name)).sort().join(" ")))

/** All enum value lists on the wire, in their declared order. */
export const enums = (nodes: ReadonlyArray<SchemaAST.AST>) =>
  sortedUnique(nodes.filter(SchemaAST.isEnum).map(({ enums: members }) =>
    members.map(([, value]) => String(value)).join(" ")))

/** Fixed string tokens used in tagged union arms. */
export const literals = (nodes: ReadonlyArray<SchemaAST.AST>) =>
  sortedUnique(nodes.filter(SchemaAST.isLiteral).map(({ literal }) => literal)
    .filter(Predicate.isString))

const sortedUnique = (values: ReadonlyArray<string>) =>
  [...new Set(values)].sort()
