import { expect, it } from "@effect/vitest"
import { String as Str } from "effect"
import { Base, RunnerOrigin } from "../../src/domain/bases.ts"
import { LeftOutReason } from "../../src/domain/export.ts"
import { boxFourLedger, continued, kinds, markedWalk, pitches } from
  "../support/divergence.ts"
import { incomplete } from "../support/export.ts"
import { boxFourOpening, expectDivergenceFile } from
  "../support/export-divergence.ts"
import { home, out, reached, strikeout, walk } from "../support/plays.ts"
import { gameOf } from "../support/step-rows.ts"
import { dueForStrikeouts } from "../support/worked/setup.ts"

const { First, Second, Third } = Base.enums
const outs = dueForStrikeouts(51)
const strikeoutLine = (batter: string, index: number) => {
  const half = Math.floor(index / 3)
  const inning = String(Math.floor(half / 2) + 1)
  const side = String(half % 2)
  return `play,${inning},${side},${batter},00,,K\n`
}
const firstEightAndTopNine =
  Str.ReducerConcat.combineAll(outs.map(strikeoutLine))

it.each([
  { reason: LeftOutReason.enums.ReimportRefused, batter: reached(Second) },
  { reason: LeftOutReason.enums.ReimportStateDiffers, batter: out(Second) },
])("omits a marked walk-off line and its held pitches on $reason",
  ({ reason, batter }) => {
    const ledger = boxFourLedger(...outs.map((id) => strikeout(id)),
      walk("b7"), walk("b8"), walk("b9"), ...pitches("BBBB"),
      continued("B", 2, 2), markedWalk("bumba001", kinds.MissedCountWalk, {
        runners: {
          [First]: home(), [Second]: home(), [Third]: home(),
          [RunnerOrigin.enums.Batter]: batter,
        },
      }))
    const result = expectDivergenceFile(ledger,
      boxFourOpening + firstEightAndTopNine +
      `play,9,1,b7,00,,W
play,9,1,b8,00,,W.1-2
play,9,1,b9,00,,W.2-3;1-2
`)
    const game = gameOf(ledger)
    expect(result.projection.leftOut).toEqual(game.events.slice(-6)
      .map(({ ref }) => ({ event: ref, reason })))
    incomplete(result)
  })
