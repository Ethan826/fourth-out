import { expect, it } from "@effect/vitest"
import { Result } from "effect"
import {
  GameEventKind, decodeGameEvent, encodeGameEvent,
} from "../../src/domain/events.ts"
import { decoded } from "../support/issues.ts"

const tag = GameEventKind.enums.PlacedRunner

it("round trips the choice of a placed runner", () => {
  const encoded = { _tag: tag, player: "d8" }
  expect(encodeGameEvent(decoded(decodeGameEvent(encoded)))).toEqual(
    Result.succeed(encoded),
  )
})

it.each([
  { _tag: tag },
  { _tag: tag, player: "" },
  { _tag: tag, player: "d8", extra: true },
])("strictly refuses an invalid placed-runner choice %j", (event) => {
  expect(Result.isFailure(decodeGameEvent(event))).toBe(true)
})
