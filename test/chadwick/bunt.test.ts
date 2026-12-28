import { assert, expect, it } from "@effect/vitest"
import { Option, Predicate, Result } from "effect"
import { DestinationKind, RunnerOrigin } from "../../src/domain/bases.ts"
import { GameEventKind } from "../../src/domain/events.ts"
import { BattedBallType } from "../../src/domain/plays.ts"
import { translate } from "../../tools/chadwick/translate.ts"
import type { Row } from "../../tools/chadwick/input.ts"
import { row } from "./fixtures.ts"

const ball = BattedBallType.enums
const cases = [
  { code: "G", text: "14/SH/BG.1-2",
    bunt: ball.GroundBunt, plain: ball.Ground },
  { code: "P", text: "3/BP", bunt: ball.PopBunt, plain: ball.Pop },
  { code: "L", text: "3/BL", bunt: ball.LineBunt, plain: ball.Line },
]

const batterPlay = (changes: Row, text: string) => {
  const translated = translate(row(changes), text, false).value
  assert(Result.isSuccess(translated))
  assert(Predicate.isTagged(translated.success, GameEventKind.enums.BatterPlay))
  return translated.success
}

const typeOf = (changes: Row, text: string) =>
  Option.flatMap(batterPlay(changes, text).battedBall, ({ type }) => type)

it.each(cases)("refines $text only with the bunt flag set",
  ({ code, text, bunt, plain }) => {
    const changes = { BATTEDBALL_CD: code, BASE1_RUN_ID: "v9", RUN1_DEST_ID: "2" }
    expect(typeOf({ ...changes, BUNT_FL: "T" }, text)).toEqual(Option.some(bunt))
    expect(typeOf({ ...changes, BUNT_FL: "F" }, text)).toEqual(Option.some(plain))
    expect(typeOf(changes, text)).toEqual(Option.some(plain))
  })

it("has no batted-ball type on a bunted third strike", () => {
  expect(typeOf({ EVENT_CD: "3", BUNT_FL: "T", PITCH_SEQ_TX: "CCM" }, "K"))
    .toEqual(Option.none())
})

const caughtBunts = [
  { code: "P", bunt: ball.PopBunt, text: "3(1)/BP/DP.3-H" },
  { code: "L", bunt: ball.LineBunt, text: "3(1)/BL/DP.3-H" },
]

it.each(caughtBunts)("keeps the catch first on $text", ({ code, bunt, text }) => {
  const play = batterPlay({
    BUNT_FL: "T", BATTEDBALL_CD: code, OUTS_CT: "1",
    BASE1_RUN_ID: "v8", BASE3_RUN_ID: "v9", RUN3_DEST_ID: "4", DP_FL: "T",
  }, text)
  const orderOf = (origin: RunnerOrigin) =>
    Option.flatMap(play.runners[origin], (outcome) =>
      Predicate.isTagged(outcome, DestinationKind.enums.Out) ? outcome.order :
        Option.none())
  const type = Option.flatMap(play.battedBall, ({ type }) => type)
  expect(type).toEqual(Option.some(bunt))
  expect(orderOf(RunnerOrigin.enums.Batter)).toEqual(Option.some(1))
  expect(orderOf(RunnerOrigin.enums.First)).toEqual(Option.some(2))
})
