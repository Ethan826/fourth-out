// The property scan covers nested properties of exported object types
// and interfaces, including union members and exported class heritage
// type arguments. It also covers fields written in recognized schema
// calls, including private calls and shorthand, and exported records
// those calls use as fields. Records are checked at their definition.
//
// A `_tag` identifies its variant by name. Enum members and lookup
// entries are vocabulary or data. Private types and object types in
// annotations on parameters, constants and results are outside the
// property rule. The scan does not inspect function parameter or result
// types, method signatures, or ordinary class members.
//
// Schema recognition requires the exact spelling `Schema` at the call
// site. Calls through aliases or other names are outside this scan.
import ts from "typescript"

type VisitField = (node: ts.Node, name: ts.PropertyName, owner: string) => void

/** Schema field records identified across the supplied source files. */
export type SchemaRecords = ReadonlySet<ts.ObjectLiteralExpression>

type ExportedNames = ReadonlyMap<ts.Statement, ReadonlySet<string>>

/** Visits each covered property at its declaration. */
export const visitProperties = (
  file: ts.SourceFile,
  declarations: ExportedNames,
  records: SchemaRecords,
  visit: (node: ts.Node, name: string) => void,
): void => {
  const visitProperty: VisitField = (node, name, owner) => {
    const key = ts.isIdentifier(name) || ts.isStringLiteral(name)
      ? name.text : name.getText()
    if (key !== "_tag") visit(node, `${owner}.${key}`)
  }
  for (const declaration of declarations.keys()) {
    visitTypeFields(declaration, visitProperty)
  }
  walk(file, (node) => {
    if (!ts.isObjectLiteralExpression(node)) return
    const owner = ownerOfFields(node, declarations, records)
    if (owner === undefined) return
    for (const field of node.properties) {
      if (field.name !== undefined) visitProperty(field, field.name, owner)
    }
  })
}

const directFields = new Map([["Struct", 0], ["TaggedStruct", 1]])
const curriedFields = new Map([["Class", 0], ["TaggedClass", 1]])

const fieldsInCall = (call: ts.CallExpression): ts.Expression | undefined => {
  const curried = ts.isCallExpression(call.expression)
  const factory = curried ? call.expression.expression : call.expression
  if (!ts.isPropertyAccessExpression(factory)) return undefined
  if (factory.expression.getText() !== "Schema") return undefined
  const index = (curried ? curriedFields : directFields).get(factory.name.text)
  return index === undefined ? undefined : call.arguments[index]
}

const typeFields = (node: ts.Node, owner: string, visit: VisitField): void => {
  if (ts.isFunctionLike(node) || ts.isCallExpression(node)) return
  if (ts.isPropertySignature(node)) {
    visit(node, node.name, owner)
    owner = `${owner}.${node.name.getText()}`
  }
  ts.forEachChild(node, (child) => { typeFields(child, owner, visit) })
}

const ownerOf = (node: ts.Node, fallback: string): string => {
  if (ts.isVariableDeclaration(node) || ts.isDeclarationStatement(node)) {
    return node.name?.getText() ?? fallback
  }
  return ts.isSourceFile(node) ? fallback : ownerOf(node.parent, fallback)
}

const visitTypeFields = (statement: ts.Statement, visit: VisitField): void => {
  if (ts.isTypeAliasDeclaration(statement) ||
      ts.isInterfaceDeclaration(statement)) {
    typeFields(statement, statement.name.text, visit)
  } else if (ts.isClassDeclaration(statement)) {
    for (const clause of statement.heritageClauses ?? []) {
      typeFields(clause, statement.name?.getText() ?? "default", visit)
    }
  }
}

const ownerOfFields = (
  fields: ts.ObjectLiteralExpression,
  declarations: ExportedNames,
  records: SchemaRecords,
): string | undefined => {
  const parent = fields.parent
  if (ts.isCallExpression(parent) && fieldsInCall(parent) === fields) {
    return ownerOf(parent, parent.expression.getText())
  }
  if (!records.has(fields) || !ts.isVariableDeclaration(parent)) return
  const name = parent.name.getText()
  return declarations.get(parent.parent.parent)?.has(name) ? name : undefined
}

const walk = (node: ts.Node, visit: (node: ts.Node) => void): void => {
  visit(node)
  ts.forEachChild(node, (child) => { walk(child, visit) })
}

/** Creates a compiler program using only the supplied trees. */
export const programFor = (
  files: ReadonlyArray<ts.SourceFile>,
): ts.Program => {
  const fromRoot = (path: string) => path.startsWith("/") ? path : `/${path}`
  const indexed = new Map(files.map((file) => [fromRoot(file.fileName), file]))
  const host: ts.CompilerHost = {
    getSourceFile: (path) => indexed.get(fromRoot(path)),
    fileExists: (path) => indexed.has(fromRoot(path)),
    readFile: (path) => indexed.get(fromRoot(path))?.text,
    getDefaultLibFileName: () => "",
    getCurrentDirectory: () => "/",
    getCanonicalFileName: (path) => path,
    getNewLine: () => "\n",
    useCaseSensitiveFileNames: () => true,
    writeFile: () => undefined,
  }
  const options = { noLib: true, types: [], module: ts.ModuleKind.Preserve }
  return ts.createProgram(files.map((file) => file.fileName), options, host)
}

/** Resolves local and imported types using only the supplied trees. */
export const checkerFor = (files: ReadonlyArray<ts.SourceFile>): ts.TypeChecker =>
  programFor(files).getTypeChecker()

/** Finds the record declarations used as fields by recognized schema calls. */
export const fieldRecords = (
  files: ReadonlyArray<ts.SourceFile>,
): SchemaRecords => {
  const checker = checkerFor(files)
  const records = new Set<ts.ObjectLiteralExpression>()
  const include = (argument: ts.Expression): void => {
    if (ts.isObjectLiteralExpression(argument)) {
      for (const property of argument.properties) {
        if (ts.isSpreadAssignment(property)) include(property.expression)
      }
      return
    }
    if (!ts.isIdentifier(argument)) return
    const symbol = checker.getSymbolAtLocation(argument)
    if (symbol === undefined) return
    const local = symbol.flags & ts.SymbolFlags.Alias
      ? checker.getAliasedSymbol(symbol) : symbol
    const declaration = local.valueDeclaration
    if (declaration === undefined) return
    if (!ts.isVariableDeclaration(declaration)) return
    const fields = declaration.initializer
    if (fields !== undefined && ts.isObjectLiteralExpression(fields) &&
        !records.has(fields)) {
      records.add(fields)
      include(fields)
    }
  }
  const visit = (node: ts.Node): void => {
    const fields = ts.isCallExpression(node) ? fieldsInCall(node) : undefined
    if (fields !== undefined) include(fields)
  }
  for (const file of files) walk(file, visit)
  return records
}
