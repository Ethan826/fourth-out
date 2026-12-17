import { Array as Arr, Order, Predicate, Record as Rec, Schema } from "effect"

const format = "fourth-out"

/** The only supported version (design section 5.6). */
export const supportedVersion = 1

/** Exact first line of a version 1 file (design sections 5.6 and 11.3). */
export const header = '{"format":"fourth-out","version":1}'

const Header = Schema.Struct({
  /** The format identifier used to recognize later headers (section 5.6). */
  format: Schema.Literal(format),
  /** A safe integer greater than the supported version (section 5.6). */
  version: Schema.Int.check(Schema.isGreaterThan(supportedVersion)),
})

const End = Schema.Struct({
  /** The stated entry count, a nonnegative safe integer (section 11.3). */
  entries: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
})

const JsonText = Schema.fromJsonString(Schema.Unknown)

/** Parses one JSON value without changing its keys (design section 11.3). */
export const readJson = Schema.decodeUnknownResult(JsonText)

/** Recognizes newer headers, allowing additional fields (section 5.6). */
export const newerHeader = Schema.decodeUnknownOption(Header)

/** Reads the potential count before its spelling is checked (section 11.3). */
export const readCount = Schema.decodeUnknownOption(End)

/** The final line for a nonnegative safe integer count (section 11.3). */
export const trailer = (count: number): string =>
  `{"entries":${count.toString()}}`

/**
 * RFC 8785 sorts object names by UTF-16 code unit and leaves arrays in order.
 * ECMAScript's Proxy ownKeys supplies that order even for integer-like keys.
 * The replacer is used only on plain data returned by the strict encoder.
 */
const inKeyOrder = (_key: string, value: unknown): unknown =>
  Predicate.isObject(value)
    ? new Proxy(value, { ownKeys: sortedKeys })
    : value

const sortedKeys = (object: Readonly<Record<string, unknown>>) =>
  Arr.sort(Rec.keys(object), Order.String)

/**
 * Writes one canonical JSON value, keeping lone surrogates in their escaped
 * spelling (design section 11.3 and ECMAScript's well-formed stringify).
 */
export const canonicalJson = Schema.encodeResult(
  Schema.fromJsonString(Schema.Unknown, { replacer: inKeyOrder }),
)
