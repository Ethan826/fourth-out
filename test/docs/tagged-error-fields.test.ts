import { expect, it } from "@effect/vitest"
import ts from "typescript"
import { sourcesUnder, type Source } from "../support/tsdoc-gate.ts"
import { checkerFor } from "../support/tsdoc-properties.ts"

/** Bun's own Error fields can hide payload values from deep equality. */
const reservedFields = Object.keys({
  line: true,
  column: true,
  sourceURL: true,
  originalLine: true,
  originalColumn: true,
  message: true,
  cause: true,
  stack: true,
})

/** The number of Data.TaggedError classes in src/ when the gate was added. */
const taggedErrorMinimum = 74

it("checks tagged error payloads throughout tools/chadwick", () => {
  const errors = taggedErrorsIn(sourcesUnder("tools/chadwick"))
  expect(errors.length).toBeGreaterThanOrEqual(1)
  expect(reservedFindings(errors)).toEqual([])
})

const lineupRefusalsPath = "src/domain/lineup-refusals.ts"
const sharedLineupPayloadCount = 10

it.each(reservedFields)("flags the tagged error field %s", (field) => {
  const errors = taggedErrorsInFixture(`{ readonly ${field}: string }`)
  expect(reservedFindings(errors)).toEqual([`example.ts: Example.${field}`])
})

const namedPayloads = [
  {
    shape: "an intersection",
    declarations: "interface Base { readonly event: string }",
    payload: "Base & { readonly line: number }",
  },
  {
    shape: "a named interface",
    declarations: "interface Payload { readonly line: number }",
    payload: "Payload",
  },
  {
    shape: "an inherited interface field",
    declarations: `interface Base { readonly line: number }
      interface Payload extends Base { readonly event: string }`,
    payload: "Payload",
  },
  {
    shape: "a type alias",
    declarations: "type Payload = { readonly line: number }",
    payload: "Payload",
  },
  {
    shape: "a union member",
    declarations: "type Payload = { readonly event: string }",
    payload: "Payload | { readonly line: number }",
  },
]

it.each(namedPayloads)("flags a reserved field in $shape", (fixture) => {
  const errors = taggedErrorsInFixture(fixture.payload, fixture.declarations)
  expect(reservedFindings(errors)).toEqual(["example.ts: Example.line"])
})

it("allows lineNumber and ignores fields outside the error payload", () => {
  const errors = taggedErrorsInFixture(`{
    readonly lineNumber: number
    readonly detail: { readonly line: number }
  }`, "class Ordinary { readonly line = 0 }")
  expect(errors).toEqual([{
    path: "example.ts", name: "Example", fields: ["detail", "lineNumber"],
  }])
  expect(reservedFindings(errors)).toEqual([])
})

it("checks tagged error payloads throughout src/", () => {
  const errors = taggedErrorsIn(sourcesUnder("src"))
  expect(errors.length).toBeGreaterThanOrEqual(taggedErrorMinimum)
  expect(reservedFindings(errors)).toEqual([])

  const sharesLineupPayload = ({ path, fields }: TaggedError) =>
    path === lineupRefusalsPath &&
    fields.includes("event") && fields.includes("team")
  const lineupErrors = errors.filter(sharesLineupPayload)
  expect(lineupErrors).toHaveLength(sharedLineupPayloadCount)
  expect(lineupErrors).toContainEqual({
    path: lineupRefusalsPath,
    name: "NobodyToPinchFor",
    fields: ["event", "player", "slot", "team"],
  })
})

interface TaggedError {
  /** The source path of the error class. */
  readonly path: string
  /** The class name, or an anonymous placeholder. */
  readonly name: string
  /** The sorted names of the top-level payload properties. */
  readonly fields: ReadonlyArray<string>
}

const taggedErrorsInFixture = (payload: string, declarations = "") =>
  taggedErrorsIn([{
    path: "example.ts",
    text: `${declarations}
      export class Example extends Data.TaggedError("Example")<${payload}> {}`,
  }])

const reservedFindings = (errors: ReadonlyArray<TaggedError>) => {
  const findingsFor = ({ path, name, fields }: TaggedError) => {
    const qualifies = (field: string) => reservedFields.includes(field)
    const describe = (field: string) => `${path}: ${name}.${field}`
    return fields.filter(qualifies).map(describe)
  }
  return errors.flatMap(findingsFor)
}

/** Resolves payloads in one program and keeps the original source paths. */
const taggedErrorsIn = (sources: ReadonlyArray<Source>) => {
  const parse = ({ path, text }: Source) => ({
    path,
    file: ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true),
  })
  const parsed = sources.map(parse)
  const fileOf = ({ file }: (typeof parsed)[number]) => file
  const checker = checkerFor(parsed.map(fileOf))
  const scan = ({ path, file }: (typeof parsed)[number]) =>
    errorsInFile(path, file, checker)
  return parsed.flatMap(scan)
}

const errorsInFile = (
  path: string, file: ts.SourceFile, checker: ts.TypeChecker,
) => {
  const errors: Array<TaggedError> = []
  const visit = (node: ts.Node): void => {
    if (ts.isClassDeclaration(node) || ts.isClassExpression(node)) {
      const name = node.name?.text ?? "<anonymous>"
      const bases = node.heritageClauses?.flatMap(extendedTypes) ?? []
      const taggedBases = bases.filter(isTaggedErrorBase)
      const describe = (base: ts.ExpressionWithTypeArguments) => ({
        path, name, fields: payloadFields(base, checker),
      })
      errors.push(...taggedBases.map(describe))
    }
    ts.forEachChild(node, visit)
  }
  visit(file)
  return errors
}

const extendedTypes = (clause: ts.HeritageClause) =>
  clause.token === ts.SyntaxKind.ExtendsKeyword ? clause.types : []

const isTaggedErrorBase = ({ expression }: ts.ExpressionWithTypeArguments) => {
  if (!ts.isCallExpression(expression)) return false
  const factory = expression.expression
  return ts.isPropertyAccessExpression(factory) &&
    ts.isIdentifier(factory.expression) && factory.expression.text === "Data" &&
    factory.name.text === "TaggedError"
}

/** Reads the top-level properties that can become Error fields. */
const payloadFields = (
  base: ts.ExpressionWithTypeArguments, checker: ts.TypeChecker,
) => {
  const propertyNamesIn = (type: ts.Type) => {
    const nameOf = (property: ts.Symbol) => property.getName()
    return checker.getPropertiesOfType(type).map(nameOf)
  }
  const fieldsIn = (payload: ts.TypeNode) => {
    const type = checker.getTypeFromTypeNode(payload)
    const members = type.isUnion() ? type.types : [type]
    return members.flatMap(propertyNamesIn)
  }
  return Array.from(new Set((base.typeArguments ?? []).flatMap(fieldsIn)))
    .sort()
}
