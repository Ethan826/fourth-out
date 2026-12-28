import { expect, it } from "@effect/vitest"
import { Option, Predicate } from "effect"
import { ClickButtonGroup, ClickButtonRefusalKind } from "../../src/domain/click-menu.ts"
import { ClickMisfit } from "../../src/domain/click-play.ts"
import { PendingResult } from "../../src/domain/pitch.ts"
import { buttonsAt } from "../../src/features/click-buttons.ts"
import { PlayInconsistentWithPitch, RunnersOnOneBase, TooManyOuts } from "../../src/features/step.ts"
import { seeded } from "../support/step.ts"
import { act, p, pitches } from "./click-act-fixtures.ts"
import { B, First, H, Second, Third, batting, buttons, firstAndThird, identity, kinds,
  loaded, onFirst, results, retired, running, safe } from "./click-fixtures.ts"
import { choices, refusalAt, row, runnerButtons, shippedTable, walkOffState } from "./click-menu-fixtures.ts"

const group = ClickButtonGroup.enums
const expectedGroups = [
  { group: group.BallInPlay, buttons: [buttons.Single, buttons.Double, buttons.Triple, buttons.HomeRun,
    buttons.Ground, buttons.Fly, buttons.Line, buttons.Pop, buttons.Bunt, buttons.Error, buttons.FieldersChoice] },
  { group: group.Runners, buttons: [buttons.Steal, buttons.CaughtStealing, buttons.WildPitch,
    buttons.PassedBall, buttons.Balk, buttons.Pickoff] },
  { group: group.Other, buttons: [buttons.Walk, buttons.Strikeout, buttons.HitByPitch,
    buttons.IntentionalWalkSignaled, buttons.GroundRuleDouble, buttons.InsideTheParkHomeRun,
    buttons.CatchersInterference, buttons.DroppedFoulFly, buttons.PickoffCaughtStealing,
    buttons.DefensiveIndifference, buttons.OtherAdvance] },
]
const nobodyOn = Option.some({ _tag: ClickButtonRefusalKind.enums.NobodyOnBase })

it("shows all 28 buttons in design order and groups with nobody on and with the bases loaded", () => {
  const table = shippedTable()
  const expected = expectedGroups.flatMap(({ group, buttons }) => buttons.map((button) => ({ group, button })))
  for (const state of [seeded({}), loaded()]) {
    expect(buttonsAt(table, state, identity).buttons.map(({ group, button }) => ({ group, button }))).toEqual(expected)
  }
})

it.each([
  { outcomes: [], pending: PendingResult.enums.Open, wanted: group.Runners },
  { outcomes: [p.Ball, p.Ball, p.Ball, p.Ball], pending: PendingResult.enums.FourthBall, wanted: group.Runners },
  { outcomes: [p.CalledStrike, p.CalledStrike, p.CalledStrike], pending: PendingResult.enums.ThirdStrike, wanted: group.Runners },
  { outcomes: [p.InPlay], pending: PendingResult.enums.BallInPlay, wanted: group.BallInPlay },
  { outcomes: [p.HitBatter], pending: PendingResult.enums.PitchHitBatter, wanted: group.Runners },
])("wants $wanted when the pending result is $pending", ({ outcomes, pending, wanted }) => {
  const state = pitches({}, ...outcomes)
  expect(state.plateAppearance.pending).toBe(pending)
  expect(buttonsAt([], state, identity).wanted).toBe(wanted)
})

it("takes a later entry after a refusal and takes a Single after a ball with no X", () => {
  const collision = batting(safe(First), [safe(First)])
  const single = batting(safe(First), [safe(Second)])
  const table = [row(buttons.Single, [First], [collision, single])]
  const pitched = pitches({ bases: { [First]: "v6" } }, p.Ball)
  expect(refusalAt(table, onFirst(), buttons.Single)).toEqual(Option.none())
  expect(refusalAt(table, pitched, buttons.Single)).toEqual(Option.none())
})

it("keeps a button ready when its only entry has an uncounted run or asks for fielders", () => {
  const walkOff = walkOffState()
  const twoCross = batting(safe(First), [safe(H), safe(H)])
  const table = [row(buttons.Single, [Second, Third], [twoCross])]
  expect(choices(table, walkOff, buttons.Single)).toEqual([])
  expect(refusalAt(table, walkOff, buttons.Single)).toEqual(Option.none())

  const tag = batting(safe(First), [retired(Third)])
  const outTable = [row(buttons.Single, [First], [tag])]
  expect(Predicate.isTagged(act(onFirst(), buttons.Single, tag), kinds.Missing)).toBe(true)
  expect(refusalAt(outTable, onFirst(), buttons.Single)).toEqual(Option.none())
})

it("refuses a Single after strike three with the step's full refusal", () => {
  const state = pitches({}, p.CalledStrike, p.CalledStrike, p.CalledStrike)
  const table = [row(buttons.Single, [], [batting(safe(First))])]
  expect(refusalAt(table, state, buttons.Single)).toEqual(Option.some({
    _tag: kinds.Refused, refusal: new PlayInconsistentWithPitch({ event: identity.ref,
      pending: PendingResult.enums.ThirdStrike, result: results.Single }),
  }))
})

it("reports the first step refusal or first entry misfit when none of the entries fit", () => {
  const state = firstAndThird(2)
  const collision = batting(safe(First), [safe(First), safe(Third)])
  const tooMany = batting(retired(Second), [retired(Third), safe(H)])
  const misfit = batting(safe(First), [safe(Second)])
  const singleRow = (first: typeof collision) => [row(buttons.Single, [First, Third], [first, tooMany], 2)]
  expect(act(state, buttons.Single, tooMany)).toEqual({ _tag: kinds.Refused,
    refusal: new TooManyOuts({ event: identity.ref, outs: 4 }) })
  expect(refusalAt(singleRow(collision), state, buttons.Single)).toEqual(Option.some({
    _tag: kinds.Refused, refusal: new RunnersOnOneBase({ event: identity.ref, base: First, origins: [B, First] }),
  }))
  expect(refusalAt(singleRow(misfit), state, buttons.Single)).toEqual(Option.some({
    _tag: kinds.Misfit, reason: ClickMisfit.enums.RunnerPlaces,
  }))
})

it("refuses every runner button and Fielder's choice with nobody on, even if a row exists", () => {
  const state = seeded({})
  const table = [row(buttons.Balk, [], [running([])]), row(buttons.FieldersChoice, [], [batting(safe(First))])]
  for (const selected of [...runnerButtons, buttons.FieldersChoice]) {
    expect(refusalAt(table, state, selected)).toEqual(nobodyOn)
    expect(choices(table, state, selected)).toEqual([])
  }
})

it("offers Other alone for the missing loaded Steal row and refuses it with nobody on", () => {
  const table = shippedTable()
  expect(refusalAt(table, loaded(), buttons.Steal)).toEqual(Option.none())
  expect(choices(table, loaded(), buttons.Steal)).toEqual([])
  expect(refusalAt(table, seeded({}), buttons.Steal)).toEqual(nobodyOn)
  expect(choices(table, seeded({}), buttons.Steal)).toEqual([])
})

it("offers Other alone when a ball-in-play row is missing", () => {
  expect(refusalAt([], onFirst(), buttons.Single)).toEqual(Option.none())
  expect(choices([], onFirst(), buttons.Single)).toEqual([])
})
