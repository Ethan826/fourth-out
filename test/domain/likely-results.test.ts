import { expect, it } from "@effect/vitest"
import { Option } from "effect"
import { PlateBase } from "../../src/domain/bases.ts"
import { likelyRowAt, PlayButton, type LikelyRow } from "../../src/domain/likely-results.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"

it("finds the broad row only when asked for the broad situation", () => {
  const broad: LikelyRow = {
    situation: { button: PlayButton.enums.Single, bases: [], outs: 0, fielders: [] },
    entries: [{
      batter: Option.some({ base: PlateBase.enums.First, retired: false, onError: false }),
      runners: [], outOrder: [], partBases: Option.none(),
    }],
  }
  expect(likelyRowAt([broad], broad.situation)).toEqual(Option.some(broad))
  expect(likelyRowAt([broad], {
    ...broad.situation, fielders: [FieldingPosition.enums.RightField],
  })).toEqual(Option.none())
})
