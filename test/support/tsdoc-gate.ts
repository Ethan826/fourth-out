// This port of the earlier TSDoc gate uses the TypeScript 6.0.3 compiler
// API. The vendored reference imports `typescript/unstable/*` and needs
// TypeScript 7, which we can adopt once typescript-eslint supports it.
//
// Each covered declaration and property needs a TSDoc comment with text
// as the last comment directly above it. The syntax tree distinguishes
// comments from strings and declarations from commented-out code.
//
// The export check covers the `export` modifier, `export default`,
// `export =`, and each name in a local `export { a, b }` list. A name in
// a local export list needs TSDoc on its declaration.
//
// The gate fails closed on a syntax error, a local export list naming a
// missing declaration, an empty scan, or a count below either minimum.
//
// The gate checks for the presence of TSDoc. Its accuracy rests on
// review. Source discovery skips .d.ts files and node_modules. The
// export check skips private declarations and re-exports. See the
// property scan for the scope of its checks.
import { lstatSync, readdirSync, readFileSync } from "node:fs"
import ts from "typescript"
import { parseReference } from "./tsdoc-parse-reference.ts"
import {
  fieldRecords, programFor, visitProperties, type SchemaRecords,
} from "./tsdoc-properties.ts"

/** A source file's path and text. */
export interface Source {
  readonly path: string
  readonly text: string
}

/** One problem reported by the gate. */
export interface Finding {
  readonly file: string
  readonly line: number
  readonly message: string
}

/** Findings and coverage counts for the scan. */
export interface GateResult {
  readonly findings: ReadonlyArray<Finding>
  readonly exported: number
  readonly properties: number
}

type Report = (node: ts.Node, message: string) => void

/** Whether the node carries the export modifier. */
const exportModifier = (node: ts.Node): boolean =>
  ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some(
    (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword,
  )

/**
 * Whether the last comment directly above `node` is a TSDoc comment
 * with text. Empty forms such as `/**\/` and `/** *\/` do not count.
 * A line comment or plain block comment also blocks an earlier TSDoc.
 */
const hasTsDoc = (node: ts.Node): boolean => {
  const text = node.getSourceFile().text
  const ranges = ts.getLeadingCommentRanges(text, node.pos) ?? []
  const last = ranges[ranges.length - 1]
  if (last?.kind !== ts.SyntaxKind.MultiLineCommentTrivia) return false
  const comment = text.slice(last.pos, last.end)
  return comment.startsWith("/**") &&
    comment.slice(3, -2).replace(/[\s*]/g, "").length > 0
}

/** The names a top-level statement declares. */
const declaredNames = (statement: ts.Statement): ReadonlyArray<string> => {
  if (ts.isVariableStatement(statement)) {
    return statement.declarationList.declarations.map(({ name }) =>
      name.getText())
  }
  if (!ts.isDeclarationStatement(statement)) return []
  if (ts.isImportEqualsDeclaration(statement)) return []
  return statement.name === undefined ? [] : [statement.name.getText()]
}

/** The name a finding gives an exported statement. */
const nameOf = (statement: ts.Statement): string => {
  if (ts.isExportAssignment(statement)) {
    return statement.isExportEquals ? "export =" : "default"
  }
  return declaredNames(statement).join(", ") || "default"
}

const localExports = (node: ts.ExportDeclaration) =>
  node.moduleSpecifier === undefined && node.exportClause !== undefined &&
    ts.isNamedExports(node.exportClause) ? node.exportClause.elements : []

const checkExports = (file: ts.SourceFile, report: Report) => {
  const declarations = new Map<ts.Statement, Set<string>>()
  let exported = 0
  const check = (site: ts.Node, declaration: ts.Statement, name: string) => {
    const names = declarations.get(declaration) ?? new Set<string>()
    const declared = site === declaration ? declaredNames(declaration) : [name]
    for (const member of declared) names.add(member)
    declarations.set(declaration, names)
    if (!hasTsDoc(declaration)) report(site, `${name}: exported without TSDoc`)
  }
  for (const statement of file.statements) {
    if (ts.isExportDeclaration(statement)) {
      for (const element of localExports(statement)) {
        exported += 1
        const name = (element.propertyName ?? element.name).getText(file)
        const declaration = file.statements.find((candidate) =>
          declaredNames(candidate).includes(name))
        if (declaration === undefined) {
          const message =
            `export { ${name} } names no declaration in this file`
          report(element, message)
        } else {
          check(element, declaration, name)
        }
      }
    } else if (ts.isExportAssignment(statement) || exportModifier(statement)) {
      exported += 1
      check(statement, statement, nameOf(statement))
    }
  }
  return { declarations, exported }
}

const checkParsed = (
  file: ts.SourceFile, path: string, records: SchemaRecords,
): GateResult => {
  const findings: Array<Finding> = []
  const report: Report = (node, message) => findings.push({
    file: path, message,
    line: file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1,
  })
  const { declarations, exported } = checkExports(file, report)
  let properties = 0
  visitProperties(file, declarations, records, (node, name) => {
    properties += 1
    if (!hasTsDoc(node)) report(node, `${name}: no TSDoc`)
  })
  return { findings, exported, properties }
}

/** Checks one parsed file. */
export const checkFile = (file: ts.SourceFile, path: string): GateResult =>
  checkParsed(file, path, fieldRecords([file]))

const isParsed = (source: ts.SourceFile | Finding): source is ts.SourceFile =>
  "fileName" in source

const below = (count: number, unit: string, minimum: number): Finding => ({
  file: "", line: 0,
  message: `scanned ${String(count)} ${unit}, ` +
    `fewer than the minimum ${String(minimum)}`,
})

const checkSourcesWith = (
  read: (sources: ReadonlyArray<Source>) => ReadonlyArray<ts.SourceFile | Finding>,
  sources: ReadonlyArray<Source>, minimum: number, minimumProperties = 0,
): GateResult => {
  if (sources.length === 0) return {
    findings: [{ file: "", line: 0, message: "no TypeScript files to check" }],
    exported: 0, properties: 0,
  }
  const parsed = read(sources)
  const records = fieldRecords(parsed.filter(isParsed))
  const findings: Array<Finding> = []
  let exported = 0
  let properties = 0
  for (const file of parsed) {
    if (!isParsed(file)) {
      findings.push(file)
      continue
    }
    const result = checkParsed(file, file.fileName, records)
    findings.push(...result.findings)
    exported += result.exported
    properties += result.properties
  }
  if (exported < minimum) {
    findings.push(below(exported, "exported declarations", minimum))
  }
  if (properties < minimumProperties) {
    findings.push(below(properties, "properties", minimumProperties))
  }
  return { findings, exported, properties }
}

/** Reference scan using transpilation to detect syntax errors. */
export const checkSourcesReference = (
  sources: ReadonlyArray<Source>, minimum: number, minimumProperties = 0,
) => checkSourcesWith((each) => each.map(parseReference), sources, minimum, minimumProperties)

/** Parse once and check syntax diagnostics without emitting JavaScript. */
const parseSources = (sources: ReadonlyArray<Source>) => {
  const files = sources.map(({ path, text }) =>
    ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true))
  const program = programFor(files)
  return files.map((file): ts.SourceFile | Finding =>
    program.getSyntacticDiagnostics(file).length === 0 ? file : {
      file: file.fileName, line: 0, message: "does not parse; the gate cannot check it",
    })
}

/** Checks every source and enforces the scan minimums. */
export const checkSources = (
  sources: ReadonlyArray<Source>, minimum: number, minimumProperties = 0,
) => checkSourcesWith(parseSources, sources, minimum, minimumProperties)

/** The three file-system reads source discovery needs. */
export interface FileSystem {
  /** The names in a directory. */
  readonly namesIn: (directory: string) => ReadonlyArray<string>
  /** Whether a path is a directory, without following a link. */
  readonly isDirectory: (path: string) => boolean
  /** A file's text. */
  readonly read: (path: string) => string
}

/** The real file system, through the calls in test/support/node.d.ts. */
export const nodeFileSystem: FileSystem = {
  namesIn: readdirSync,
  isDirectory: (path) => lstatSync(path).isDirectory(),
  read: (path) => readFileSync(path, "utf8"),
}

/** Whether the gate scans files with this name. */
export const isScanned = (name: string): boolean =>
  /\.tsx?$/.test(name) && !name.endsWith(".d.ts")

/** Reads all .ts and .tsx sources, skipping .d.ts and node_modules. */
export const sourcesUnder = (
  directory: string, files: FileSystem = nodeFileSystem,
): ReadonlyArray<Source> =>
  files.namesIn(directory).flatMap((name) => {
    const path = `${directory}/${name}`
    if (files.isDirectory(path)) {
      return name === "node_modules" ? [] : sourcesUnder(path, files)
    }
    return isScanned(name) ? [{ path, text: files.read(path) }] : []
  })
