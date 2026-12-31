import { Data, Effect, Option, Predicate } from "effect"

/** A synchronous platform failure with its diagnostic and optional code. */
export class FileCallFailed extends Data.TaggedError("FileCallFailed")<{
  /** The operating system error code, absent for an unclassified failure. */
  readonly code: Option.Option<string>
  /** The platform diagnostic or the reason a file operation was refused. */
  readonly detail: string
}> {}

/** Lifts a throwing synchronous platform call into a typed Effect. */
export const fileCall = <A>(
  operation: () => A,
): Effect.Effect<A, FileCallFailed> =>
  Effect.try({ try: operation, catch: fileCallFailure })

/** Tests one exact platform error code without coercing the thrown value. */
export const hasFileCode = (failure: FileCallFailed, code: string): boolean =>
  Option.contains(failure.code, code)

const fileCallFailure = (failure: unknown): FileCallFailed =>
  new FileCallFailed({
    code: platformCode(failure),
    detail: Predicate.isError(failure)
      ? failure.message
      : "The platform call failed",
  })

const platformCode = (failure: unknown): Option.Option<string> =>
  Predicate.hasProperty(failure, "code") && Predicate.isString(failure.code)
    ? Option.some(failure.code)
    : Option.none()
