import { expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import { pitchingChange } from "../support/worked/section-13-5.ts"
import { expectRows, rowsOf } from "../support/step-rows.ts"

it("section 13.5: from the first pitch through the walk after a new pitcher",
  () => {
    const rows = rowsOf(pitchingChange)
    const loaded = "murre001 b3 b2"
    expectRows(rows, [
      ["2@A#0", "T1", 1, "- - -", "0-0", "d2", "0-0"],
      ["3@A#0", "T1", 2, "- - -", "0-0", "d3", "0-0"],
      ["4@A#0", "B1", 0, "- - -", "0-0", "bumba001", "0-0"],
      ["5@A#0", "B1", 1, "- - -", "0-0", "b2", "0-0"],
      ["6@A#0", "B1", 1, "b2 - -", "0-0", "b3", "0-0"],
      ["7@A#0", "B1", 1, "b3 b2 -", "0-0", "murre001", "0-0"],
      ["8@A#0", "B1", 1, "b3 b2 -", "0-0", "murre001", "1-0"],
      ["8@A#1", "B1", 1, "- b3 b2", "0-0", "murre001", "1-0"],
      ["9@A#0", "B1", 1, "- b3 b2", "0-0", "murre001", "2-0"],
      ["9@A#1", "B1", 1, "- b3 b2", "0-0", "murre001", "3-0"],
      ["9@A#2", "B1", 1, "- b3 b2", "0-0", "murre001", "4-0"],
      ["9@A#3", "B1", 1, loaded, "0-0", "ripkc001", "0-0"],
      ["10@A#0", "B1", 1, loaded, "0-0", "ripkc001", "1-0"],
      ["11@A#0", "B1", 1, loaded, "0-0", "ripkc001", "2-0"],
      ["12@A#0", "B1", 1, loaded, "0-0", "ripkc001", "2-0"],
      ["13@A#0", "B1", 1, loaded, "0-0", "ripkc001", "3-0"],
      ["14@A#0", "B1", 1, loaded, "0-0", "ripkc001", "4-0"],
      ["14@A#1", "B1", 1, "ripkc001 murre001 b3", "0-1", "b6", "0-0"],
    ])
    const morris = { player: "morrj001", count: Option.some({
      balls: 0, strikes: 0,
    }) }
    const relief = { player: "r1", count: Option.some({
      balls: 2, strikes: 0,
    }) }
    expect(rows.map(({ result }) =>
      Result.isSuccess(result)
        ? result.success.after.plateAppearance.pitchers
        : undefined,
    )).toEqual([
      [{ ...morris, player: "bp" }], [{ ...morris, player: "bp" }],
      ...Array.from({ length: 10 }, () => [morris]),
      [morris], [morris], [morris, relief], [morris, relief], [morris, relief],
      [{ ...morris, player: "r1" }],
    ])
  },
)
