// Where in a value a schema refused it: the paths of a decode's issues,
// read through Effect's Standard Schema formatter.
import { assert } from "@effect/vitest"
import { Result, SchemaIssue, type Schema } from "effect"

/** The formatter that lists each issue with its path. */
const formatter = SchemaIssue.makeFormatterStandardSchemaV1()

/** The path of each issue of a refused decode; fails the test on success. */
export const refusedAt = (
  result: Result.Result<unknown, Schema.SchemaError>,
): ReadonlyArray<ReadonlyArray<PropertyKey>> =>
  Result.match(result, {
    onSuccess: (value) => assert.fail(`decoded: ${JSON.stringify(value)}`),
    onFailure: (error) =>
      formatter(error.issue).issues.map((issue) =>
        (issue.path ?? []).map((segment) =>
          typeof segment === "object" ? segment.key : segment,
        ),
      ),
  })

/** The decoded value of a decode that must succeed. */
export const decoded = <A>(
  result: Result.Result<A, Schema.SchemaError>,
): A =>
  Result.match(result, {
    onSuccess: (value) => value,
    onFailure: (error) => assert.fail(`refused: ${error.message}`),
  })
