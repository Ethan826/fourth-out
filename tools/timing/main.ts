import { readdirSync } from "node:fs"
import { resolve } from "node:path"
import { argv, exit } from "node:process"
import { Array as Arr, Order, Result, String as Text } from "effect"
import { judge, summarize } from "./judge.ts"
import { readReport } from "./report.ts"

const coreDirectories = [
  "test/domain", "test/features", "test/format", "test/lint",
]
/** Position of the report path after the executable and script in argv. */
const reportArgument = 2
/** Shell status that requests the captured Vitest output. */
const unreadableReport = 2

const listTests = (directory: string) => Result.try({
  try: () => filesIn(directory),
  catch: (error) => `Cannot list test files in ${directory}\n${String(error)}`,
})

const filesIn = (directory: string): ReadonlyArray<string> => {
  const entries = readdirSync(directory, {
    recursive: true, withFileTypes: true,
  })
  const tests = Arr.filter(entries,
    (entry) => entry.isFile() && Text.endsWith(entry.name, ".test.ts"))
  return Arr.map(tests, (entry) => resolve(entry.parentPath, entry.name))
}

const status = Result.gen(function* () {
  const path = yield* Result.fromOption(Arr.get(argv, reportArgument),
    () => "Missing Vitest report path")
  const report = yield* readReport(path)
  const directories = yield* Result.all(Arr.map(coreDirectories, listTests))
  const expected = Arr.sort(Arr.flatten(directories), Order.String)
  const problems = judge(report, expected)
  if (Arr.isReadonlyArrayNonEmpty(problems)) {
    console.error(Arr.join(problems, "\n"))
    return 1
  }
  console.log(summarize(report))
  return 0
})

exit(Result.match(status, {
  onFailure: (error) => {
    console.error(error)
    return unreadableReport
  },
  onSuccess: (code) => code,
}))
