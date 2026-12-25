// Gate integrity for the lint rules (skill gate-integrity). The house rules
// are the reference config vendored with the effect-v4 skill; the fixtures
// under lint-fixtures/ and their expectations in lint-fixtures/expected.json
// are copied from checks/effect-v4-lint in the same skills commit. This test
// lints the fixtures and requires:
//
// - every fixture to be listed in expected.json exactly once, as a must-fail
//   fixture or a clean control, so a new fixture cannot sit unchecked;
// - each must-fail fixture to report every listed (rule, message) pair,
//   including each native method by name, so a rule dropped from the config
//   fails here;
// - each exact must-fail fixture to report precisely its listed (rule, whole
//   message) pairs, including their multiplicities;
// - each clean control to report nothing, and no file to have a parse error;
// - each expected rule report to be an error;
// - each ruleless notice to match one must-fail expectation by line and
//   full message, with exactly one report per expectation.
//
// Blind spot: it checks the vendored config against the fixtures written for
// it, not against this project's own layer table in eslint.config.js. The
// layer edges are the same today; if eslint.config.js departs from the
// fixtures' table, add fixtures for the new edges.
import { expect, layer } from "@effect/vitest"
import {
  Array as Arr, Context, Effect, Layer, Order as Ord, Record as Rec, Schema,
} from "effect"
import { ESLint } from "eslint"
import expected from "../../lint-fixtures/expected.json"
import { decoded } from "../support/issues.ts"
import {
  type Linted,
  type Pair,
  type RuleExpectations,
  matchesExactly,
  missingIn,
  noticeProblemsIn,
  parseErrorsIn,
  repeatedClassifications,
} from "../support/lint-report.ts"

// vitest runs from the repository root; no @types/node is installed.
declare const process: { cwd: () => string }

/** The fixture directory, linted with its own eslint.config.js. */
const fixtureRoot = `${process.cwd()}/lint-fixtures`

/** ESLint failed to run at all. */
class LintFailed extends Error {}

/** The pair a native method's ban reports. */
const restricted = (method: string): Pair => ["no-restricted-properties", `'${method}' is restricted`]

/** Every must-fail fixture with every pair it has to report. */
const wants: RuleExpectations = Rec.union(
  Rec.map(expected.mustFail, (pairs) => Arr.map(pairs, ([rule, text]): Pair => [rule ?? "", text ?? ""])),
  Rec.map(expected.nativeMethods, (methods) => Arr.map(methods, restricted)),
  (fromRules, fromMethods) => Arr.appendAll(fromRules, fromMethods),
)

/** The full messages required of each exact must-fail fixture. */
const decodeExactWants = Schema.decodeUnknownResult(Schema.Record(
  Schema.String, Schema.Array(Schema.Tuple([Schema.String, Schema.String])),
))
const exactWants = decoded(decodeExactWants(expected.exactMustFail))

const listed = [
  ...Rec.keys(wants), ...Rec.keys(exactWants), ...expected.clean,
]

// The fixtures are linted once and shared: typescript-eslint in single-run
// mode (CI=true) treats a second parse of a file in one process as an
// autofix pass and parses it without lint-fixtures/tsconfig.json.
class LintedFixtures extends Context.Service<LintedFixtures, Linted>()("LintedFixtures") {}

/** Lints every fixture once. */
const lintFixtures = Effect.map(
  Effect.tryPromise({
    try: () => new ESLint({ cwd: fixtureRoot }).lintFiles([
      "src/**/*.ts", "test/**/*.ts", "tools/**/*.ts",
    ]),
    catch: (cause) => new LintFailed("eslint did not run", { cause }),
  }),
  (results): Linted =>
    Rec.fromEntries(Arr.map(results, (result) => [result.filePath.slice(fixtureRoot.length + 1), result])),
)

/** Every report in a clean control. */
const dirtyIn = (linted: Linted): ReadonlyArray<string> =>
  Arr.flatMap(expected.clean, (file) =>
    Arr.map(linted[file]?.messages ?? [{ ruleId: "not linted", message: "", line: 0 }], (found) =>
      `${file}:${String(found.line)}: ${found.ruleId ?? "parse"}: ${found.message}`,
    ),
  )

/** The time ESLint gets for a type-aware pass over every fixture. */
const lintTimeout = 120_000

layer(Layer.effect(LintedFixtures, lintFixtures), { timeout: lintTimeout })("lint fixtures", (it) => {
  it.effect("every fixture is listed exactly once, as must-fail or clean", () =>
    Effect.map(LintedFixtures, (linted) => {
      expect(repeatedClassifications(listed), "repeated classifications")
        .toEqual([])
      expect(Arr.isReadonlyArrayNonEmpty(listed)).toBe(true)
      expect(Arr.sort(Rec.keys(linted), Ord.String)).toEqual(Arr.sort(listed, Ord.String))
    }),
  )

  it.effect("each must-fail fixture reports every expected rule", () =>
    Effect.map(LintedFixtures, (linted) => {
      expect(missingIn(linted, wants)).toEqual([])
    }),
  )

  it.effect("each exact must-fail fixture has exactly its listed errors", () =>
    Effect.map(LintedFixtures, (linted) => {
      for (const [file, pairs] of Rec.toEntries(exactWants)) {
        const messages = linted[file]?.messages
        expect(messages && matchesExactly(messages, pairs), file)
          .toBe(true)
      }
    }),
  )

  it.effect("ruleless notices match the must-fail expectations exactly", () =>
    Effect.map(LintedFixtures, (linted) => {
      const expectations = { rules: wants, notices: expected.notices }
      expect(noticeProblemsIn(linted, expectations)).toEqual([])
    }),
  )

  it.effect("each clean control reports nothing, and nothing fails to parse", () =>
    Effect.map(LintedFixtures, (linted) => {
      expect(dirtyIn(linted)).toEqual([])
      expect(parseErrorsIn(linted)).toEqual([])
    }),
  )
})
