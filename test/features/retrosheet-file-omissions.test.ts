import { expect, it } from "@effect/vitest"
import { Result } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { Half } from "../../src/domain/game.ts"
import { extend, ledgerOf } from "../support/export.ts"
import { comment, foul, strike, throwTo, walk } from "../support/plays.ts"
import {
  calledPlays, omitted, openingText, partial, writtenFile,
} from "../support/retrosheet-file.ts"
import { gameOf } from "../support/step-rows.ts"
import { calledForWeather, prefixA } from "../support/worked/section-13-8.ts"

const partialName = "BAL201404010-partial.txt"
const { Top } = Half.enums

it("marks a called game when only a two-strike foul is missing", () => {
  const note = comment("Rain delay")
  const game = gameOf(extend(prefixA.slice(0, -1),
    strike, strike, note, foul, calledForWeather))

  expect(writtenFile(game)).toEqual(Result.succeed({
    name: partialName, status: partial(true, 1, { inning: 6, half: Top, outs: 0 }),
    leftOut: [omitted("36@A#0", foul), omitted("37@A#0", calledForWeather)],
    text: openingText() + calledPlays + 'play,6,0,d7,02,CC,NP\ncom,"Rain delay"\n' +
      'com,"fourth-out: partial game. 1 event is left out. The file stops in the top of inning 6 with 0 outs."\n',
  }))
})

it("counts both strikes and both two-strike fouls in an unwritten at-bat", () => {
  const game = gameOf(ledgerOf(strike, strike, foul, foul))

  expect(writtenFile(game)).toEqual(Result.succeed({
    name: partialName, status: partial(false, 4, { inning: 1, half: Top, outs: 0 }),
    leftOut: [
      omitted("2@A#0", strike), omitted("3@A#0", strike),
      omitted("4@A#0", foul), omitted("5@A#0", foul),
    ],
    text: openingText() +
      'com,"fourth-out: partial game. The game is not over. 4 events are left out. The file stops in the top of inning 1 with 0 outs."\n',
  }))
})

it("counts a pickoff throw left out when the game stops", () => {
  const pickoff = throwTo(Base.enums.First)
  const game = gameOf(ledgerOf(walk("d1"), pickoff))

  expect(writtenFile(game)).toEqual(Result.succeed({
    name: partialName, status: partial(false, 1, { inning: 1, half: Top, outs: 0 }),
    leftOut: [omitted("3@A#0", pickoff)],
    text: openingText() + 'play,1,0,d1,00,,W\n' +
      'com,"fourth-out: partial game. The game is not over. 1 event is left out. The file stops in the top of inning 1 with 0 outs."\n',
  }))
})
