import { Array as Arr } from "effect"
import ts from "typescript"
import type { Finding, Source } from "./tsdoc-gate.ts"

/** Reference parser using transpilation before building the syntax tree. */
export const parseReference = ({ text, path }: Source): ts.SourceFile | Finding => {
  const { diagnostics = Arr.empty<ts.Diagnostic>() } = ts.transpileModule(text, {
    fileName: path, reportDiagnostics: true,
    compilerOptions: { noResolve: true, noLib: true },
  })
  if (diagnostics.length === 0) {
    return ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true)
  }
  const message = "does not parse; the gate cannot check it"
  return { file: path, line: 0, message }
}
