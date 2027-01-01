import { Array as Arr, Effect, String } from "effect"
import {
  GameFileChanged, GameFileExists, GameFileFailed, GameFileNotPlain,
  GameFileOperation, GameFileUncertain,
} from "../domain/game-file-errors.ts"
import type { GameFileName } from "../domain/game-files.ts"
import type { FileCalls } from "./file-calls.ts"
import { sameBytes } from "./game-text.ts"
import { randomHex, type SecureBytes } from "./identifiers.ts"
import { hasFileCode, type FileCallFailed } from "./runtime-failure.ts"

/**
 * Writes and flushes a temporary file, links it to an unused name, then
 * flushes the folder before reporting success. A preparation failure or
 * an occupied name leaves the destination intact. Any other link failure
 * or a folder flush failure leaves publication uncertain. Cleanup never
 * changes the save answer.
 */
export const createOnDisk = Effect.fnUntraced(function* <
  Handle, Name extends string,
>(
  calls: FileCalls<Handle>,
  bytes: SecureBytes,
  name: Name,
  text: Uint8Array,
) {
  yield* save(calls, bytes, name, text, (temporary) =>
    linkPrepared(calls, temporary, name),
  )
})

/**
 * Writes and flushes a temporary file, checks the exact prior bytes, then
 * renames and flushes the folder before reporting success. Failures before
 * the rename leave the destination intact. A failed rename or folder flush
 * leaves publication uncertain. Cleanup never changes the save answer.
 */
export const replaceOnDisk = Effect.fnUntraced(function* <Handle>(
  calls: FileCalls<Handle>,
  bytes: SecureBytes,
  name: GameFileName,
  before: Uint8Array,
  after: Uint8Array,
) {
  yield* save(calls, bytes, name, after, (temporary) =>
    replacePrepared(calls, temporary, name, before),
  )
})

/**
 * Removes only plain files with the exact reserved temporary name pattern.
 * A failed scan or removal can be retried on the next startup.
 */
export const cleanTemporaryFiles = Effect.fnUntraced(function* <Handle>(
  calls: FileCalls<Handle>,
) {
  yield* Effect.forEach(
    Arr.filter(yield* calls.plainNames, (name) => temporaryPattern.test(name)),
    (name) => clean(calls, name),
    { discard: true },
  )
}, Effect.ignore({ log: true }))

const save = Effect.fnUntraced(function* <Handle, Name extends string, E>(
  calls: FileCalls<Handle>,
  bytes: SecureBytes,
  name: Name,
  text: Uint8Array,
  publish: (temporary: string) => Effect.Effect<void, E>,
) {
  const suffix = yield* randomHex(bytes).pipe(
    Effect.mapError(preparationFailed),
  )
  const temporary = distinctTemporaryName(name, suffix)
  const handle = yield* calls.reserve(temporary).pipe(
    Effect.mapError(preparationFailed),
  )
  yield* prepareAndPublish(calls, handle, temporary, name, text, publish).pipe(
    Effect.ensuring(clean(calls, temporary)),
  )
})

const prepareAndPublish = Effect.fnUntraced(function* <
  Handle, Name extends string, E,
>(
  calls: FileCalls<Handle>,
  handle: Handle,
  temporary: string,
  name: Name,
  text: Uint8Array,
  publish: (temporary: string) => Effect.Effect<void, E>,
) {
  yield* writeAndFlush(calls, handle, text).pipe(
    Effect.ensuring(calls.close(handle).pipe(Effect.ignore({ log: true }))),
    Effect.mapError(preparationFailed),
  )
  yield* publish(temporary)
  yield* calls.flushFolder.pipe(Effect.mapError(uncertain(name)))
})

const writeAndFlush = Effect.fnUntraced(function* <Handle>(
  calls: FileCalls<Handle>, handle: Handle, text: Uint8Array,
) {
  yield* calls.write(handle, text)
  yield* calls.flushFile(handle)
})

const linkPrepared = <Handle, Name extends string>(
  calls: FileCalls<Handle>, temporary: string, name: Name,
) =>
  calls.link(temporary, name).pipe(Effect.mapError((failure) =>
    hasFileCode(failure, "EEXIST")
      ? new GameFileExists<Name>({ name })
      : uncertain(name)(failure),
  ))

const replacePrepared = Effect.fnUntraced(function* <Handle>(
  calls: FileCalls<Handle>,
  temporary: string,
  name: GameFileName,
  before: Uint8Array,
) {
  const actual = yield* calls.read(name).pipe(
    Effect.mapError(replacementReadFailed(name)),
  )
  if (!sameBytes(actual, before)) {
    return yield* new GameFileChanged({ name })
  }
  yield* calls.rename(temporary, name).pipe(Effect.mapError(uncertain(name)))
})

const replacementReadFailed = (name: GameFileName) => (
  failure: FileCallFailed,
) => {
  if (hasFileCode(failure, "ENOENT")) return new GameFileChanged({ name })
  if (hasFileCode(failure, "ELOOP")) return new GameFileNotPlain({ name })
  return new GameFileFailed({
    operation: GameFileOperation.enums.Read, detail: failure.detail,
  })
}

const preparationFailed = ({ detail }: { readonly detail: string }) =>
  new GameFileFailed({ operation: GameFileOperation.enums.Prepare, detail })

const uncertain = <Name extends string>(name: Name) =>
  ({ detail }: FileCallFailed) =>
    new GameFileUncertain<Name>({ name, detail })

const clean = <Handle>(calls: FileCalls<Handle>, name: string) =>
  calls.remove(name).pipe(
    Effect.catchIf(
      (failure) => hasFileCode(failure, "ENOENT"), () => Effect.void,
    ),
    Effect.ignore({ log: true }),
  )

const distinctTemporaryName = (name: string, suffix: string): string => {
  const candidate = temporaryName(suffix)
  return String.toLowerCase(name) === candidate
    ? temporaryName(otherSuffix(suffix)) : candidate
}

const otherSuffix = (suffix: string): string =>
  `${String.startsWith(suffix, "0") ? "1" : "0"}${String.slice(suffix, 1)}`

const temporaryName = (suffix: string): string =>
  `${temporaryPrefix}${suffix}${temporarySuffix}`

const temporaryPrefix = ".fourth-out-"
const temporarySuffix = ".tmp"
const temporaryPattern = /^\.fourth-out-[0-9a-f]{32}\.tmp(?![\s\S])/
