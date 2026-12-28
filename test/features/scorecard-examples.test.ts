import { expect, it } from "@effect/vitest"
import { Option, Predicate } from "effect"
import { GameEventKind } from "../../src/domain/events.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { CardElementKind, CardStanding, RowEnding } from "../../src/domain/scorecard.ts"
import { scorecard } from "../../src/features/scorecard.ts"
import { cardRows, renderCard } from "../support/scorecard.ts"
import {
  boxExample, brokenHalf, caughtGame, changesGame, doublePlayGame,
  ordinaryHalf, positionGame, removedGame, walkOffGame,
} from "../support/scorecard-examples.ts"

it.each([
  { number: 1, game: ordinaryHalf, expected: `--- top 1
Lemon | BCX |  | S7/L78S
Whitaker | BBFX |  | HR/F78D.1-H | 2-0
Trammell | CX | 1 | 43/G4
Cabell | BFBSFC | 2 | K
Herndon | BX |  | D9/L9L
Brookens | BC (at bat)` },
  { number: 2, game: doublePlayGame, expected: `--- top 1
Lemon | BBBB |  | W
Whitaker | CX | 1,2 | 64(1)3/G6/GDP
Trammell | BX |  | E6/G56
Cabell (at bat)` },
  { number: 3, game: () => boxExample(false), expected: `--- top 1
Lemon | SSC | 1 | K
Whitaker | X | 2 | 63/G6
Trammell | X | 3 | 8/F8
--- bottom 1
Bumbry | SFS | 1 | K
Dwyer | BX |  | S4/G34
Lowenstein | CBX |  | S7/L7.1-2
Murray | I |  | PB.2-3;1-2
 | III |  | IW
Ripken | B (at bat)` },
  { number: 4, game: changesGame, expected: `--- top 1
Lemon | BC |  | Smith in, pinch hitter; Lemon out
 | SF |  | FLE3
 | S | 1 | K
  Jones in, pitcher; Palmer out
Whitaker | BX | 2 | 8/F89
Trammell | X | 3 | 63/G6
--- bottom 1
  Smith in, centerField; stays in
Bumbry | X | 1 | 6/P6
Dwyer (at bat)` },
  { number: 4, game: positionGame, expected: `--- top 1
Lemon | X | 1 | 8/F8
  Dwyer in, leftField; moves from rightField
  Adams in, rightField; Lowenstein out
Whitaker | BX | 2 | 3/G3
Trammell (at bat)` },
  { number: 5, game: caughtGame, expected: `--- top 1
Lemon | SFC | 1 | K
Whitaker | BX | 2 | 8/F8
Trammell | BX |  | S7/L7
Cabell | BCB | 3 | CS2(24) (cut short)
  "Great throw by Nolan"
--- bottom 1
Bumbry | CX | 1 | 63/G6
Dwyer | X | 2 | 9/L9
Lowenstein | BBX | 3 | 53/G5
--- top 2
Cabell | C (at bat)` },
  { number: 6, game: () => boxExample(true), expected: `--- top 1
Lemon | SSC | 1 | K
Whitaker | X | 2 | 63/G6
Trammell | X | 3 | 8/F8
--- bottom 1
Bumbry | SFS | 1 | K
Dwyer | BX |  | S4/G34
Lowenstein | CBX | 2 | 7/F7
Murray | I | ? | PB.2-3;1-2 | ? | RunnerNotOnBase
 | III | ? | IW | ? (unknown)
? | B (unknown)` },
  { number: 7, game: removedGame, expected: `--- top 1
Lemon | BCX | ? | 8/F8 | ? | AssertedBatterMismatch (unknown)
? | BX | ? | 63/G6 | ? (unknown)` },
  { number: 8, game: brokenHalf, expected: `--- top 1
Lemon | SSS | 1 | K
Whitaker | X | 2 | 8/F8
Trammell | X | 3 | 7/F7
--- bottom 1
Bumbry | BX |  | S8/L8
Dwyer | SFS | 1 | K
Lowenstein | X | 2 | 9/F9
Murray | B | ? | SB3 | ? | RunnerNotOnBase
 | C | ? | CS2(24) | ?
 | BX | ? | 53/G56 | ? (unknown)` },
])("renders design example $number as one whole card", ({ game, expected }) => {
  expect(renderCard(scorecard(game()))).toBe(expected)
})

it("renders example 9 after eighteen scoreless halves of strikeouts", () => {
  const card = scorecard(walkOffGame())
  const prefix = card.elements.slice(0, 72)
  expect(prefix.filter(Predicate.isTagged(CardElementKind.enums.Half))).toHaveLength(18)
  const rows = cardRows({ ...card, elements: prefix })
  expect(rows).toHaveLength(54)
  rows.forEach((row, index) => {
    expect(row.ending).toBe(RowEnding.enums.Completed)
    expect(row.lines).toHaveLength(1)
    expect(row.lines[0]?.event).toMatchObject(Option.some({
      event: {
        _tag: GameEventKind.enums.BatterPlay, result: BatterResult.enums.Strikeout,
      },
      standing: { _tag: CardStanding.enums.Applied, outs: [index % 3 + 1] },
    }))
  })
  expect(renderCard({ ...card, elements: card.elements.slice(72) })).toBe(`--- top 10
Lemon |  |  | S8.2-H | 1-0
Whitaker |  | 1 | K
Trammell |  | 2 | K
Cabell |  | 3 | K
--- bottom 10
  PR in, pinch runner; B9 out
Bumbry |  |  | HR | 1-2`)
})
