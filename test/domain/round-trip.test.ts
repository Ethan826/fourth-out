// The round trip (T03, property 2): for every value of each schema,
// encoding and then decoding strictly gives an equal value. The values
// come from arbitraries derived from the schemas themselves.
import { describe, expect, it } from "@effect/vitest"
import { Arbitrary } from "effect"
import {
  decodeGameEvent,
  encodeGameEvent,
  GameEvent,
} from "../../src/domain/events.ts"
import {
  decodeGameEntry,
  encodeGameEntry,
  GameEntry,
} from "../../src/domain/game-ledger.ts"
import {
  decodeGameSetup,
  encodeGameSetup,
  GameSetup,
} from "../../src/domain/game.ts"
import { decoded } from "../support/issues.ts"

/** Runs per property. */
const runs = { arbitrary: { runs: 300 } }

describe("property 2: encoding then decoding gives an equal value", () => {
  it.prop(
    "every game event",
    [Arbitrary.schema(GameEvent)],
    ([event]) => {
      expect(decoded(decodeGameEvent(decoded(encodeGameEvent(event))))).toEqual(event)
    },
    runs,
  )

  it.prop(
    "every setup",
    [Arbitrary.schema(GameSetup)],
    ([setup]) => {
      expect(decoded(decodeGameSetup(decoded(encodeGameSetup(setup))))).toEqual(setup)
    },
    runs,
  )

  it.prop(
    "every ledger entry",
    [Arbitrary.schema(GameEntry)],
    ([entry]) => {
      expect(decoded(decodeGameEntry(decoded(encodeGameEntry(entry))))).toEqual(entry)
    },
    runs,
  )
})
