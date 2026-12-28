import { readFileSync } from "node:fs"
import { assert } from "@effect/vitest"
import { Result, type Array as Arr } from "effect"
import type { Base } from "../../src/domain/bases.ts"
import type { ClickButton } from "../../src/domain/click-button.ts"
import { Half } from "../../src/domain/game.ts"
import type { LikelyEntry, LikelyOutCount, LikelyResults, LikelyRow, PlayButton } from "../../src/domain/likely-results.ts"
import type { FieldingPosition } from "../../src/domain/positions.ts"
import type { GameState } from "../../src/domain/state.ts"
import { buttonsAt } from "../../src/features/click-buttons.ts"
import { choicesFor } from "../../src/features/click-choices.ts"
import { decodeLikelyResults } from "../../src/format/likely-results/index.ts"
import { seeded } from "../support/step.ts"
import { First, Second, Third, buttons, identity } from "./click-fixtures.ts"

export const runnerButtons: ReadonlyArray<PlayButton> = [
  buttons.Steal, buttons.CaughtStealing, buttons.WildPitch, buttons.PassedBall,
  buttons.Balk, buttons.Pickoff, buttons.PickoffCaughtStealing, buttons.DefensiveIndifference, buttons.OtherAdvance,
]

export const shippedTable = () => {
  const decoded = decodeLikelyResults(readFileSync("assets/likely-results.txt", "utf8"))
  assert(Result.isSuccess(decoded))
  return decoded.success
}

export const row = (
  button: PlayButton, bases: ReadonlyArray<Base>, entries: Arr.NonEmptyReadonlyArray<LikelyEntry>,
  outs: typeof LikelyOutCount.Type = 0, fielders: ReadonlyArray<FieldingPosition> = [],
): LikelyRow => ({ situation: { button, bases, outs, fielders }, entries })

export const choices = (
  table: LikelyResults, state: GameState, button: ClickButton, fielders: ReadonlyArray<FieldingPosition> = [],
) => choicesFor(table, state, { button, fielders }, identity)

export const refusalAt = (table: LikelyResults, state: GameState, selected: ClickButton) => {
  const status = buttonsAt(table, state, identity).buttons.find(({ button }) => button === selected)
  assert(status !== undefined)
  return status.refusal
}

export const expectsFirstEntry = (options: ReturnType<typeof choices>) => {
  const [first] = options
  assert(first !== undefined)
  return first
}

export const walkOffState = () => seeded({
  inning: 9, half: Half.enums.Bottom, bases: { [Second]: "d7", [Third]: "d8" },
})

export const baseSets = [[], [First], [Second], [Third], [First, Second], [First, Third], [Second, Third],
  [First, Second, Third]]
