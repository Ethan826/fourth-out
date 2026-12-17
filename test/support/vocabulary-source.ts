import { readFileSync } from "node:fs"
import ts from "typescript"
import { sourcesUnder } from "./tsdoc-gate.ts"

const sourcePaths = sourcesUnder("src").map((source) => source.path)
const testPaths = sourcesUnder("test").map((source) => source.path)
const program = ts.createProgram(sourcePaths, {
  allowImportingTsExtensions: true,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  strict: true,
})
const checker = program.getTypeChecker()

/** All syntax nodes of a file, including nodes nested in declarations. */
const nodesIn = (file: ts.Node): ReadonlyArray<ts.Node> => {
  const found: Array<ts.Node> = []
  const visit = (node: ts.Node): void => {
    found.push(node)
    ts.forEachChild(node, visit)
  }
  visit(file)
  return found
}

const readSource = (path: string) =>
  ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest)

/** Every direct string spelling in a source module, with repeats. */
export const stringsIn = (path: string): ReadonlyArray<string> =>
  nodesIn(readSource(path))
    .filter(ts.isStringLiteralLike)
    .map((node) => node.text)

/** The modules that may contain a duplicate spelling of an unlinted tag. */
export const modulesWithStrings = (strings: ReadonlyArray<string>) =>
  [...sourcePaths, ...testPaths].filter((path) =>
    stringsIn(path).some((value) => strings.includes(value)),
  )

const stringValue = (type: ts.Type): ReadonlyArray<string> =>
  type.isStringLiteral() ? [type.value] : []

const valuesOf = (property: ts.ObjectLiteralElementLike) => {
  if (ts.isPropertyAssignment(property)) {
    return stringValue(checker.getTypeAtLocation(property.initializer))
  }
  if (ts.isShorthandPropertyAssignment(property)) {
    return stringValue(checker.getTypeAtLocation(property.name))
  }
  if (ts.isSpreadAssignment(property)) {
    const spread = checker.getTypeAtLocation(property.expression)
    return spread.getProperties().flatMap((member) =>
      stringValue(checker.getTypeOfSymbolAtLocation(member, property)),
    )
  }
  return []
}

const initializerShape = (node: ts.Node): ts.Node =>
  ts.isParenthesizedExpression(node.parent) ||
  ts.isSatisfiesExpression(node.parent)
    ? initializerShape(node.parent)
    : node

const isConstAssertion = (node: ts.Node): node is ts.AsExpression =>
  ts.isAsExpression(node) &&
  ts.isTypeReferenceNode(node.type) &&
  ts.isIdentifier(node.type.typeName) &&
  node.type.typeName.text === "const"

const isExported = (declaration: ts.VariableDeclaration): boolean => {
  const local = checker.getSymbolAtLocation(declaration.name)
  const module = checker.getSymbolAtLocation(declaration.getSourceFile())
  if (local === undefined || module === undefined) return false
  const name = checker.getExportSymbolOfSymbol(local)
  return checker.getExportsOfModule(module).some((exported) =>
    exported === name ||
    ((exported.flags & ts.SymbolFlags.Alias) !== 0 &&
      checker.getAliasedSymbol(exported) === name),
  )
}

const exportedOrConst = (object: ts.ObjectLiteralExpression) => {
  const parent = initializerShape(object).parent
  return (
    isConstAssertion(parent) ||
    ts.isExportAssignment(parent) ||
    (ts.isVariableDeclaration(parent) && isExported(parent))
  )
}

/** Plain exported or const-asserted records whose members are vocabulary. */
export const vocabularyRecords = (strings: ReadonlyArray<string>) =>
  sourcePaths.flatMap((path) => {
    const file = program.getSourceFile(path)
    if (file === undefined) return [path]
    return nodesIn(file)
      .filter(ts.isObjectLiteralExpression)
      .filter(exportedOrConst)
      .filter(
        (object) =>
          object.properties.length > 0 &&
          object.properties.every((property) => {
            if (property.name && ts.isComputedPropertyName(property.name)) {
              return false
            }
            if (property.name?.getText() === "_tag") return false
            const values = valuesOf(property)
            return (
              values.length > 0 &&
              values.every((value) => strings.includes(value))
            )
          }),
      )
      .map((object) => {
        const { line } = file.getLineAndCharacterOfPosition(object.getStart())
        return `${path}:${String(line + 1)}`
      })
  })
