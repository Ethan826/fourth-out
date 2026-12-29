import { expect, it } from "@effect/vitest"
import { Option } from "effect"
import type { ClickButton } from "../../src/domain/click-button.ts"
import { ClickButtonRefusalKind } from "../../src/domain/click-menu.ts"
import { ClickMisfit } from "../../src/domain/click-play.ts"
import { Half } from "../../src/domain/game.ts"
import { actFor } from "../../src/features/click-act.ts"
import { buttonsAt } from "../../src/features/click-buttons.ts"
import { RunnersOnOneBase } from "../../src/features/step.ts"
import { act, p, pitches } from "./click-act-fixtures.ts"
import {
  B, First, H, Second, Third, answersFor, batting, buttons, f, facts,
  identity, kinds, manual, retired, safe,
} from "./click-fixtures.ts"
import { choices, refusalAt, row, runnerButtons, shippedTable } from "./click-menu-fixtures.ts"
import { ballFour, strikeThree, umpire } from "./pitch-act-fixtures.ts"

const runner = { bases: { [First]: "v6" } }
const nextRef = { ...identity.ref, item: 3 }
const single = batting(safe(First), [safe(Second)])
const collision = batting(safe(First), [safe(First)])
const refused = {
  _tag: kinds.Refused, refusal: new RunnersOnOneBase({
    event: nextRef, base: First, origins: [B, First],
  }),
}
const offer = { _tag: kinds.UmpireCount, offered: umpire(0, 2), uncounted: [] }

it("keeps a misfit, a step refusal, and missing fielders ahead of the count question", () => {
  const state = strikeThree(runner)
  expect(act(state, buttons.Single, batting(safe(First)))).toEqual({
    _tag: kinds.Misfit, reason: ClickMisfit.enums.RunnerPlaces,
  })
  expect(act(state, buttons.Single, collision)).toEqual(refused)
  expect(act(state, buttons.Single, batting(safe(First), [retired(Third)]))).toEqual({
    _tag: kinds.Missing, facts: [{ _tag: facts.Out, origin: First }], uncounted: [],
  })
})

it("asks about the third-out force before the count and carries the surviving uncounted run", () => {
  const state = strikeThree({ outs: 2, bases: { [First]: "v6", [Third]: "v8" } })
  const click = { button: buttons.Single, fielders: [f.RightField] }
  const entry = manual(batting(safe(First), [retired(Second), safe(H)]), [First])
  const outFielders = [f.Shortstop, f.SecondBase]
  const decide = (forceHeld?: boolean) => actFor(state, click, entry, answersFor({
    byOrigin: { [First]: forceHeld === undefined ? { outFielders } : { outFielders, forceHeld } },
  }), identity)
  expect(decide()).toEqual({ _tag: kinds.Force, origin: First })
  expect(decide(true)).toEqual({ ...offer, uncounted: [Third] })
  expect(decide(false)).toEqual(offer)
})

it("keeps the ready in-play and runner buttons, with Walk after ball four and Strikeout after strike three", () => {
  const table = shippedTable()
  const ready = (state: ReturnType<typeof strikeThree>) =>
    buttonsAt(table, state, identity).buttons
      .filter(({ refusal }) => Option.isNone(refusal)).map(({ button }) => button)
  const inPlay: ReadonlyArray<ClickButton> = [
    buttons.Single, buttons.Double, buttons.Triple, buttons.HomeRun, buttons.Ground,
    buttons.Fly, buttons.Line, buttons.Pop, buttons.Bunt, buttons.Error, buttons.FieldersChoice,
    buttons.GroundRuleDouble, buttons.InsideTheParkHomeRun, buttons.CatchersInterference,
  ]
  const open = ready(pitches(runner, p.Ball))
  const common = [...open.filter((button) => inPlay.includes(button)), ...runnerButtons]
  for (const [state, result] of [[ballFour(runner), buttons.Walk], [strikeThree(runner), buttons.Strikeout]] as const) {
    expect(new Set(ready(state))).toEqual(new Set([...common, result]))
  }
})

it("checks later rows after strike three, reports the first refusal and preserves missing rows and NobodyOnBase", () => {
  const state = strikeThree(runner)
  const misfit = batting(safe(First))
  expect(refusalAt([row(buttons.Single, [First], [collision, single])], state, buttons.Single)).toEqual(Option.none())
  expect(refusalAt([row(buttons.Single, [First], [collision, misfit])], state, buttons.Single)).toEqual(Option.some(refused))
  expect(refusalAt([], state, buttons.Single)).toEqual(Option.none())
  expect(choices([], state, buttons.Single)).toEqual([])
  expect(refusalAt([], strikeThree(), buttons.FieldersChoice)).toEqual(Option.some({
    _tag: ClickButtonRefusalKind.enums.NobodyOnBase,
  }))
})

it("keeps the entries and their order after either strike three or X, while asking for the count or fielders", () => {
  const tag = batting(safe(First), [retired(Third)])
  const extra = batting(safe(First), [safe(Third)])
  const table = [row(buttons.Single, [First], [extra, tag, single])]
  const direct = choices(table, pitches(runner, p.InPlay), buttons.Single)
  const continued = choices(table, strikeThree(runner), buttons.Single)
  expect(continued.map(({ entry }) => entry)).toEqual(direct.map(({ entry }) => entry))
  expect(continued).toEqual([
    { entry: extra, act: offer },
    { entry: tag, act: { _tag: kinds.Missing, facts: [{ _tag: facts.Out, origin: First }], uncounted: [] } },
    { entry: single, act: offer },
  ])
})

it("drops a walk-off Single with an uncounted run and keeps the usual Ground-rule double", () => {
  const state = strikeThree({ inning: 9, half: Half.enums.Bottom, bases: { [Second]: "d7", [Third]: "d8" } })
  const twoCross = batting(safe(First), [safe(H), safe(H)])
  const winning = batting(safe(First), [safe(Third), safe(H)])
  const table = [row(buttons.Single, [Second, Third], [twoCross, winning])]
  expect(act(state, buttons.Single, twoCross)).toEqual({ ...offer, uncounted: [Second] })
  expect(choices(table, state, buttons.Single)).toEqual([{ entry: winning, act: offer }])
  expect(choices(table, state, buttons.GroundRuleDouble)).toEqual([{
    entry: batting(safe(Second), [safe(H), safe(H)]), act: { ...offer, uncounted: [Second] },
  }])
})
