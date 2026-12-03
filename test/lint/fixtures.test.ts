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
// - each clean control to report nothing, and no file to have a parse error.
//
// Blind spot: it checks the vendored config against the fixtures written for
// it, not against this project's own layer table in eslint.config.js. The
// layer edges are the same today; if eslint.config.js departs from the
// fixtures' table, add fixtures for the new edges.
import { expect, layer } from "@effect/vitest"
import { Array as Arr, Context, Effect, Layer, Order as Ord, Record as Rec } from "effect"
import { ESLint } from "eslint"
import expected from "../../lint-fixtures/expected.json"

/** One (rule id, message fragment) pair a must-fail fixture has to report. */
type Pair = readonly [string, string]

// vitest runs from the repository root; no @types/node is installed.
declare const process: { cwd: () => string }

/** The fixture directory, linted with its own eslint.config.js. */
const fixtureRoot = `${process.cwd()}/lint-fixtures`

/** ESLint failed to run at all. */
class LintFailed extends Error {}

/** The pair a native method's ban reports. */
const restricted = (method: string): Pair => ["no-restricted-properties", `'${method}' is restricted`]

/** Every must-fail fixture with every pair it has to report. */
const wants: Readonly<Record<string, ReadonlyArray<Pair>>> = Rec.union(
  Rec.map(expected.mustFail, (pairs) => Arr.map(pairs, ([rule, text]): Pair => [rule ?? "", text ?? ""])),
  Rec.map(expected.nativeMethods, (methods) => Arr.map(methods, restricted)),
  (fromRules, fromMethods) => Arr.appendAll(fromRules, fromMethods),
)

/** Lint results keyed by path relative to the fixture directory. */
type Linted = Readonly<Record<string, ESLint.LintResult>>

// The fixtures are linted once and shared: typescript-eslint in single-run
// mode (CI=true) treats a second parse of a file in one process as an
// autofix pass and parses it without lint-fixtures/tsconfig.json.
class LintedFixtures extends Context.Service<LintedFixtures, Linted>()("LintedFixtures") {}

/** Lints every fixture once. */
const lintFixtures = Effect.map(
  Effect.tryPromise({
    try: () => new ESLint({ cwd: fixtureRoot }).lintFiles(["src/**/*.ts", "test/**/*.ts"]),
    catch: (cause) => new LintFailed("eslint did not run", { cause }),
  }),
  (results): Linted =>
    Rec.fromEntries(Arr.map(results, (result) => [result.filePath.slice(fixtureRoot.length + 1), result])),
)

/** Whether `result` holds a report matching `pair`. */
const isReported = (result: ESLint.LintResult | undefined, [rule, text]: Pair): boolean =>
  Arr.some(result?.messages ?? [], (found) => found.ruleId === rule && found.message.includes(text))

/** The expected pairs no fixture reported. */
const missingIn = (linted: Linted): ReadonlyArray<string> =>
  Arr.flatMap(Rec.toEntries(wants), ([file, pairs]) =>
    Arr.flatMap(pairs, (pair) => (isReported(linted[file], pair) ? [] : [`${file}: ${pair[0]} "${pair[1]}"`])),
  )

/** Every report in a clean control. */
const dirtyIn = (linted: Linted): ReadonlyArray<string> =>
  Arr.flatMap(expected.clean, (file) =>
    Arr.map(linted[file]?.messages ?? [{ ruleId: "not linted", message: "", line: 0 }], (found) =>
      `${file}:${String(found.line)}: ${found.ruleId ?? "parse"}: ${found.message}`,
    ),
  )

/** Every parse error, which ESLint reports with no rule id. */
const parseErrorsIn = (linted: Linted): ReadonlyArray<string> =>
  Arr.flatMap(Rec.toEntries(linted), ([file, result]) =>
    Arr.map(
      Arr.filter(result.messages, (found) => found.ruleId === null),
      (found) => `${file}:${String(found.line)}: ${found.message}`,
    ),
  )

/** The time ESLint gets for a type-aware pass over every fixture. */
const lintTimeout = 120_000

layer(Layer.effect(LintedFixtures, lintFixtures), { timeout: lintTimeout })("lint fixtures", (it) => {
  it.effect("every fixture is listed exactly once, as must-fail or clean", () =>
    Effect.map(LintedFixtures, (linted) => {
      const listed = Arr.appendAll(Rec.keys(wants), expected.clean)
      expect(Arr.isReadonlyArrayNonEmpty(listed)).toBe(true)
      expect(Arr.sort(Rec.keys(linted), Ord.String)).toEqual(Arr.sort(listed, Ord.String))
    }),
  )

  it.effect("each must-fail fixture reports every expected rule", () =>
    Effect.map(LintedFixtures, (linted) => {
      expect(missingIn(linted)).toEqual([])
    }),
  )

  it.effect("each clean control reports nothing, and nothing fails to parse", () =>
    Effect.map(LintedFixtures, (linted) => {
      expect(dirtyIn(linted)).toEqual([])
      expect(parseErrorsIn(linted)).toEqual([])
    }),
  )
})
