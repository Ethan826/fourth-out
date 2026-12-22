/**
 * The refusal of a divergence mark, for every schema that reuses the
 * recorded events but has no way to state a mark: the raw Retrosheet line,
 * which has no syntax for one, and the export writer's input, which leaves
 * marked events out until the file can name them (T06g ruling 6). The
 * recorded events in `./events.ts` and the codecs built on them are the
 * only schemas that carry the mark.
 */
import { Option, Schema } from "effect"
import { BatterPlay, Pitch } from "./events.ts"

/**
 * A mark field that is always none, for a schema built from field
 * records: a value under its key fails to decode.
 */
export const noMark = Schema.OptionFromOptionalKey(Schema.Never)

/** The check that an event carries no mark, on decoding and encoding. */
const withoutMark = <Event extends {
  readonly divergence: Option.Option<unknown>
}>() => Schema.makeFilter<Event>((event) => Option.isNone(event.divergence), {
  expected: "an event without a divergence mark",
})

/** A pitch with no divergence mark (design section 7.2). */
export const UnmarkedPitch = Pitch.check(withoutMark())

/** A batter play with no divergence mark (design section 7.5). */
export const UnmarkedBatterPlay = BatterPlay.check(withoutMark())
