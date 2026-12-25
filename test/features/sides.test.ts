import { expect, it } from "@effect/vitest"
import { Team } from "../../src/domain/game.ts"
import { initialState } from "../../src/features/sides.ts"
import { legalCard, setupWith } from "../support/cards.ts"

it("records the last one-based batting slot for a repeated player", () => {
  const visiting = legalCard("none", "v")
  const [first, , ...rest] = visiting.slots
  const setup = setupWith(
    { ...visiting, slots: [first, first, ...rest] }, legalCard("none", "h"),
  )

  expect(initialState(setup).lineups[Team.enums.VisitingTeam].slotsHeld)
    .toEqual({ v1: 2, v3: 3, v4: 4, v5: 5, v6: 6, v7: 7, v8: 8, v9: 9 })
})
