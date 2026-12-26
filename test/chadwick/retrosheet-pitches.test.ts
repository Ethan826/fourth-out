import { expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { encodePitches } from "../../src/format/retrosheet/index.ts"
import { pitchItems } from "../../tools/chadwick/pitches.ts"
import { pitch } from "../support/encoded.ts"
import { success } from "../support/decisions.ts"

it.each(Object.values(PitchOutcome.enums))(
  "the checker reads back the writer's %s pitch", (outcome) => {
    const item = { ...pitch(outcome), divergence: Option.none() }
    const text = success(encodePitches([item]))
    expect(pitchItems(text).value).toEqual(Result.succeed([item]))
  },
)
