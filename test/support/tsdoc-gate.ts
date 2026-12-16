// TSDoc gate, ported from the vendored reference
// .claude/skills/readable-functional-code/tsdoc/tsdoc-gate.ts (left
// unchanged there) as test code that passes the house lint: no casts, no
// throw, and the Node calls declared in test/support/node.d.ts.
//
// Fact: every exported declaration in the scanned files has a TSDoc comment
// (`/** ... */` with some text) as the last comment directly above it.
// Decided on the TypeScript syntax tree, so a "/** */" inside a string does
// not count and a commented-out export is not an export.
//
// What counts as an exported declaration: a statement with the `export`
// modifier, `export default` and `export =`, and each name in a local
// `export { a, b }` list, which needs TSDoc on its local declaration.
//
// Fails closed: a file with a syntax error, an `export { a }` naming nothing
// declared in the file, no files at all, or fewer exported declarations
// than the minimum is a finding, never a skip.
//
// Blind spots, as in the reference: presence only, not whether a comment
// is true; private code, re-exports, class members and interface fields
// are not checked; `.d.ts` files and node_modules are not scanned.
import { lstatSync, readdirSync, readFileSync } from "node:fs"
import ts from "typescript"

/** One source file: its path and its text. */
export interface Source {
  readonly path: string
  readonly text: string
}

/** One problem the gate reports. */
export interface Finding {
  readonly file: string
  readonly line: number
  readonly message: string
}

/** The gate's result over a set of sources. */
export interface GateResult {
  readonly findings: ReadonlyArray<Finding>
  readonly exported: number
}

/** Whether `node` carries the `export` modifier. */
const hasExportModifier = (node: ts.Node): boolean =>
  ts.canHaveModifiers(node) &&
  (ts.getModifiers(node) ?? []).some(
    (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword,
  )

/**
 * Whether the last comment directly above `node` is a TSDoc comment with
 * some text. `/**\/` and `/** *\/` do not count, nor does a line comment
 * or a plain block comment, even with a TSDoc comment above it.
 */
const hasTsDoc = (node: ts.Node, text: string): boolean => {
  const ranges = ts.getLeadingCommentRanges(text, node.pos) ?? []
  const last = ranges[ranges.length - 1]
  if (last?.kind !== ts.SyntaxKind.MultiLineCommentTrivia) return false
  const comment = text.slice(last.pos, last.end)
  if (!comment.startsWith("/**") || comment === "/**/") return false
  return comment.slice(3, -2).replace(/[\s*]/g, "").length > 0
}

/** The names a top-level statement declares. */
const declaredNames = (statement: ts.Statement): ReadonlyArray<string> => {
  if (ts.isVariableStatement(statement)) {
    return statement.declarationList.declarations.map((declaration) => declaration.name.getText())
  }
  if (
    ts.isFunctionDeclaration(statement) ||
    ts.isClassDeclaration(statement) ||
    ts.isInterfaceDeclaration(statement) ||
    ts.isTypeAliasDeclaration(statement) ||
    ts.isEnumDeclaration(statement) ||
    ts.isModuleDeclaration(statement)
  ) {
    return statement.name === undefined ? [] : [statement.name.getText()]
  }
  return []
}

/** The name a finding gives an exported statement. */
const nameOf = (statement: ts.Statement): string => {
  if (ts.isExportAssignment(statement)) return statement.isExportEquals ? "export =" : "default"
  const names = declaredNames(statement)
  return names.length === 0 ? "default" : names.join(", ")
}

/** Checks one parsed file. */
export const checkFile = (file: ts.SourceFile, path: string): GateResult => {
  const text = file.text
  const findings: Array<Finding> = []
  let exported = 0
  const report = (node: ts.Node, message: string) => {
    findings.push({
      file: path,
      line: file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1,
      message,
    })
  }
  for (const statement of file.statements) {
    if (ts.isExportDeclaration(statement)) {
      if (statement.moduleSpecifier !== undefined || statement.exportClause === undefined) continue
      if (!ts.isNamedExports(statement.exportClause)) continue
      for (const element of statement.exportClause.elements) {
        exported += 1
        const local = (element.propertyName ?? element.name).getText(file)
        const declaration = file.statements.find(
          (candidate) =>
            !ts.isImportDeclaration(candidate) &&
            !ts.isExportDeclaration(candidate) &&
            declaredNames(candidate).includes(local),
        )
        if (declaration === undefined) report(element, `export { ${local} } names no declaration in this file`)
        else if (!hasTsDoc(declaration, text)) report(element, `${local}: exported without TSDoc`)
      }
      continue
    }
    if (!ts.isExportAssignment(statement) && !hasExportModifier(statement)) continue
    exported += 1
    if (!hasTsDoc(statement, text)) report(statement, `${nameOf(statement)}: exported without TSDoc`)
  }
  return { findings, exported }
}

/** Whether a source parses with no syntax error. */
const parses = (source: Source): boolean =>
  (
    ts.transpileModule(source.text, {
      fileName: source.path,
      reportDiagnostics: true,
      compilerOptions: { noResolve: true, noLib: true },
    }).diagnostics ?? []
  ).length === 0

/**
 * Checks every source. Fails closed: a syntax error, no sources, or fewer
 * than `minimum` exported declarations is a finding.
 */
export const checkSources = (
  sources: ReadonlyArray<Source>,
  minimum: number,
): GateResult => {
  const findings: Array<Finding> = []
  let exported = 0
  for (const source of sources) {
    if (!parses(source)) {
      findings.push({ file: source.path, line: 0, message: "does not parse; the gate cannot check it" })
      continue
    }
    const parsed = ts.createSourceFile(source.path, source.text, ts.ScriptTarget.Latest, true)
    const result = checkFile(parsed, source.path)
    findings.push(...result.findings)
    exported += result.exported
  }
  if (sources.length === 0) {
    findings.push({ file: "", line: 0, message: "no TypeScript files to check" })
  } else if (exported < minimum) {
    findings.push({
      file: "",
      line: 0,
      message: `scanned ${String(exported)} exported declarations, fewer than the minimum ${String(minimum)}`,
    })
  }
  return { findings, exported }
}

/** The three file-system reads source discovery needs. */
export interface FileSystem {
  /** The names in a directory. */
  readonly namesIn: (directory: string) => ReadonlyArray<string>
  /** Whether a path is a directory, not following a link. */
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

/** Whether the gate scans a file of this name: *.ts or *.tsx, not .d.ts. */
export const isScanned = (name: string): boolean =>
  /\.tsx?$/.test(name) && !name.endsWith(".d.ts")

/**
 * Every *.ts and *.tsx file under `directory`, skipping .d.ts files and
 * node_modules, with its text, as the vendored reference finds them.
 */
export const sourcesUnder = (
  directory: string,
  files: FileSystem = nodeFileSystem,
): ReadonlyArray<Source> =>
  files.namesIn(directory).flatMap((name) => {
    const path = `${directory}/${name}`
    if (files.isDirectory(path)) {
      return name === "node_modules" ? [] : sourcesUnder(path, files)
    }
    return isScanned(name) ? [{ path, text: files.read(path) }] : []
  })
