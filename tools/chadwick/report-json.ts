import { Predicate, Result, Schema } from "effect"
import { identity } from "effect/Function"

const encodeJson = Schema.encodeResult(Schema.fromJsonString(Schema.Unknown))

/** Encode evidence, spelling out missing values and encoding failures. */
export const reportJson = (detail: unknown): string =>
  Predicate.isUndefined(detail) ? "undefined" :
    Result.match(encodeJson(detail), {
      onSuccess: identity, onFailure: jsonFailure,
    })

const jsonFailure = (error: Schema.SchemaError) =>
  `not written as JSON: ${String(error)}`
