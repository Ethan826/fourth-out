// The TSDoc gate (AGENTS.md, "Documentation"; skill readable-functional-
// code, "Document with TSDoc"): every exported declaration in src/ has a
// TSDoc comment, and the scan covers at least as many exports as T02 adds,
// so an empty or shrunken scan cannot pass. Must-fail cases show that the
// gate can fail: a missing comment, an empty comment, a line comment in
// between, an export list naming nothing, a file that does not parse, an
// empty scan, a scan below the minimum, and an undocumented export in a
// .tsx file that source discovery must find. The property cases live in
// tsdoc-properties.test.ts.
import { describe, expect, it } from "@effect/vitest"
import ts from "typescript"
import {
  checkFile,
  checkSources,
  checkSourcesReference,
  isScanned,
  sourcesUnder,
  type FileSystem,
} from "../support/tsdoc-gate.ts"

// vitest runs from the repository root; no @types/node is installed.
declare const process: { cwd: () => string }

/**
 * The exported declarations src/ held when tranche T02 landed, after the
 * correction of review mxphwa8j-7ieuoa added standing.ts, identity.ts,
 * tree.ts and cycles.ts, and the correction of review mxpiozrv-om4n7v
 * added structure.ts and sealed each stage of the fold, and the
 * correction of review mxpj4fk4-mj5dpp added sealed.ts, copies.ts and the
 * index's read functions; and T03 added 110 more: the game's events, its
 * setup, their vocabularies, the game ledger and the card check, and 8
 * with the correction of review mxq6fkan-how1ag: the branded bounds, the
 * set of marks and two types; and T04 added 117: the state, the
 * resolution, the count and the step with its refusals; and T05 added 41
 * and removed 4: the third out's kinds, seven refusals, forces, orders,
 * awards and the third out, less T04's deferrals. V01 removed 25 records
 * and two ranks, and added nine type aliases, two orders and memberOrder.
 * T06a added 34 exports for lineup state, refusals and the step modules,
 * and removed one export, the unchecked battery lookup.
 * T06b adds 20 exports for endings, calls and placed runners, and removes
 * five exports for deferring those rules.
 * T06c adds 33 exports for replay, state queries and decisions and
 * removes none.
 * T06d replaces two exports with CountState and countStateAfter.
 * T07a adds ten exports for game identity and ledger receipt.
 * T07b adds 18 exports for the handoff codec, its refusals and vocabulary.
 * T09a adds 43 exports for the export records, pitch items, Retrosheet
 * writer and its refusals.
 * The T09a correction adds four refusals for unrepresentable event fields.
 * The T09b correction adds the shared implication type and batter-out rule.
 * T09c adds 35 exports for the export domain types, the header, the two
 * refusals and the projection modules.
 * Before T09e, the tree held 594 exports, two above the earlier minimum
 * of 592. T09e adds nine exports (mainOutOrigins, writeChain, hasError,
 * hasHandler, mixedCredit, creditOrder, writeCredit, checkOutCredits and
 * MissingOutFielders), bringing the total to 603, and moves parenthetical
 * into credits.ts.
 * T09f adds writeCreditBody, bringing the total to 604.
 * T08a5 adds staysUnstated, bringing the total to 605.
 * T09g adds batterOutOnAdvance, bringing the total to 606.
 * T06g adds 29 exports for the divergence mark: nine in its Domain module,
 * four in its Features module, continuedFrom, CountCheck, countAnswered,
 * stepReentry, the two of step-marked.ts, seven of the substitution checks
 * and three of the step's field gate, each moved to its own module,
 * bringing the total to 635.
 * T06g's second correction adds the UmpireCount type and unmarked.ts's
 * noMark, UnmarkedPitch and UnmarkedBatterPlay, bringing the total to 639.
 * T09h removes the two unmarked schemas and adds eleven exports for the
 * narrower batter play, divergence records, projection and comment writer.
 * S01 adds seventeen exports for the scorecard and its replay facts.
 * S02 adds 26 exports for the likely-results types, lookup and codec.
 * S03a adds 34 exports for interpreting a play click.
 * S03b adds twelve exports for the new buttons and pitch-plus-play acts.
 * S03c adds thirteen net exports for the ranked choices and button menu.
 * S04a adds ten exports for pitch acts and the continued count.
 * S04b adds 23 exports for joined plays, choices and runner-button readiness.
 * S04c adds seven exports for moved events and at-bat replacements.
 * S04d adds 27 exports for result lookup, menu actions and their checks.
 * U02 removes computerOf when undo becomes ledger-wide.
 * R01 adds the game-file services, their errors, and the Runtime storage layers.
 * The lock relies on SQLite and no longer exports a folder identity.
 * The shared entry metadata reader adds one export.
 */
const exportsAddedByT02 = 865

/** The messages the gate reports for one in-memory file. */
const messagesFor = (text: string): ReadonlyArray<string> =>
  checkFile(ts.createSourceFile("case.ts", text, ts.ScriptTarget.Latest, true), "case.ts").findings.map(
    (finding) => finding.message,
  )

/**
 * A source tree held in memory: a documented .ts file, an undocumented
 * .tsx file at the top and one nested, a .d.ts file, a Markdown file, and
 * an undocumented file under node_modules.
 */
const tree: Readonly<Record<string, ReadonlyArray<string>>> = {
  "/src": ["a.ts", "b.tsx", "c.d.ts", "d.md", "node_modules", "sub"],
  "/src/sub": ["e.tsx"],
  "/src/node_modules": ["f.ts"],
}

/** The text of each file in {@link tree}. */
const texts: Readonly<Record<string, string>> = {
  "/src/a.ts": "/** A. */\nexport const a = 1\n",
  "/src/b.tsx": "export const b = 1\n",
  "/src/c.d.ts": "export declare const c: number\n",
  "/src/d.md": "export const d = 1\n",
  "/src/sub/e.tsx": "export const e = 1\n",
  "/src/node_modules/f.ts": "export const f = 1\n",
}

/** {@link tree} as a file system for source discovery. */
const inMemory: FileSystem = {
  namesIn: (directory) => tree[directory] ?? [],
  isDirectory: (path) => path in tree,
  read: (path) => texts[path] ?? "",
}

describe("source discovery", () => {
  it("scans .ts and .tsx files, and no .d.ts or other file", () => {
    expect(["a.ts", "b.tsx", "c.d.ts", "d.md", "e.js"].filter(isScanned)).toEqual([
      "a.ts",
      "b.tsx",
    ])
  })
})

describe("the TSDoc gate over src/", () => {
  it("finds every export documented, and scans at least T02's exports", () => {
    const result = checkSources(sourcesUnder(`${process.cwd()}/src`), exportsAddedByT02)
    expect(result.findings).toEqual([])
    expect(result.exported).toBeGreaterThanOrEqual(exportsAddedByT02)
  })
})

it("matches the reference scan on documented, undocumented and invalid files", () => {
  const sources = [...sourcesUnder("/src", inMemory),
    { path: "/src/bad.ts", text: "export const = \n" },
    { path: "/src/fields.ts", text: "export const fields = { value: Schema.String }\n" },
    { path: "/src/reader.ts", text: "import { fields } from './fields.ts'\nexport const S = Schema.Struct(fields)\n" },
    { path: "/src/exports.ts", text: "export { missing }\n" },
    { path: "/src/empty.ts", text: "/** */\nexport const empty = 1\n" },
    { path: "/src/line.ts", text: "/** A. */\n// note\nexport const a = 1\n" },
  ]
  expect(checkSources(sources, 10, 10)).toEqual(checkSourcesReference(sources, 10, 10))
})

it("documents the checker exports", () => {
  const result = checkSources(sourcesUnder("tools/chadwick"), 137)
  expect(result.findings).toEqual([])
  expect(result.exported).toBeGreaterThanOrEqual(137)
})

describe("the gate fails", () => {
  it("on an export with no comment", () => {
    expect(messagesFor("export const a = 1\n")).toEqual(["a: exported without TSDoc"])
  })

  it("on an empty TSDoc comment", () => {
    expect(messagesFor("/** */\nexport const a = 1\n")).toEqual(["a: exported without TSDoc"])
    expect(messagesFor("/**/\nexport type A = number\n")).toEqual(["A: exported without TSDoc"])
  })

  it("on a line comment between the TSDoc and the export", () => {
    expect(messagesFor("/** A. */\n// note\nexport const a = 1\n")).toEqual([
      "a: exported without TSDoc",
    ])
  })

  it("on an export list naming nothing in the file", () => {
    expect(messagesFor("export { missing }\n")).toEqual([
      "export { missing } names no declaration in this file",
    ])
  })

  it("on a file that does not parse", () => {
    expect(checkSources([{ path: "bad.ts", text: "export const = \n" }], 0).findings.map((each) => each.message)).toEqual([
      "does not parse; the gate cannot check it",
    ])
  })

  it("on an empty scan", () => {
    expect(checkSources([], 1).findings.map((each) => each.message)).toEqual([
      "no TypeScript files to check",
    ])
  })

  it("on a nonempty scan below the minimum", () => {
    expect(
      checkSources([{ path: "one.ts", text: "/** A. */\nexport const a = 1\n" }], 2).findings.map(
        (each) => each.message,
      ),
    ).toEqual(["scanned 1 exported declarations, fewer than the minimum 2"])
  })

  it("on an undocumented export in a .tsx file it finds", () => {
    const sources = sourcesUnder("/src", inMemory)
    expect(sources.map((source) => source.path)).toEqual([
      "/src/a.ts",
      "/src/b.tsx",
      "/src/sub/e.tsx",
    ])
    expect(checkSources(sources, 1).findings).toEqual([
      { file: "/src/b.tsx", line: 1, message: "b: exported without TSDoc" },
      { file: "/src/sub/e.tsx", line: 1, message: "e: exported without TSDoc" },
    ])
  })

  it("passes a documented export, a documented export list and a commented-out export", () => {
    expect(
      messagesFor("/** A. */\nexport const a = 1\n/** B. */\nconst b = 2\nexport { b }\n// export const c = 3\n"),
    ).toEqual([])
  })
})
