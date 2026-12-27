import { Schema } from "effect"

/**
 * The raw Retrosheet line's mark field, always none because the line has
 * no syntax for a mark. A value under its key fails to decode.
 */
export const noMark = Schema.OptionFromOptionalKey(Schema.Never)
