/**
 * The parse options of every decoder and encoder that Domain exports for
 * the game's content (coordinator ruling F5), and the promise those
 * decoders make (coordinator ruling R3).
 */
import type { SchemaAST } from "effect"

/**
 * Strict parsing: a key the schema does not declare is an error at every
 * depth, never dropped (T03, property 1; coordinator ruling F5). The
 * exported decoders apply these options and take no options of their
 * own, so no caller can loosen them.
 *
 * The promise holds for plain data as JSON can express it (coordinator
 * ruling R3): null, booleans, numbers, strings, arrays with no property
 * besides their items, and objects with ordinary enumerable string keys.
 * Every value a file or a typed line can produce is of this kind. Within
 * it, every excess key of every object, at every depth, is an error at
 * that object. An array with an extra property, a nonenumerable or symbol
 * key, a getter, and a class instance are outside the promise: the
 * decoders may drop such a property rather than refuse it.
 */
export const strictParsing: SchemaAST.ParseOptions = {
  onExcessProperty: "error",
}
