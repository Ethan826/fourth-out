import { expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import { Half, Team } from "../../src/domain/game.ts"
import { GameEndReason, GameStatusTag } from "../../src/domain/game-status.ts"
import { resultOf } from "../../src/features/pitch-act.ts"
import { DefenseIncomplete, step } from "../../src/features/step.ts"
import { batterPlay, pitch } from "../support/encoded.ts"
import { after, at, typed } from "../support/step.ts"
import { fielder, lineupGame, substitute } from "../support/substitutions.ts"
import { act, p, pitches, usual } from "./click-act-fixtures.ts"
import { First, Second, Third, buttons, f, kinds, results } from "./click-fixtures.ts"
import { effectivePitch, ready, threeBalls, twoStrikes, typedAct } from "./pitch-act-fixtures.ts"

const homeTeam = Team.enums.HomeTeam
const visiting = Team.enums.VisitingTeam
const over = (state: ReturnType<typeof pitches>, outcome: Parameters<typeof pitch>[0]) =>
  resultOf(state, effectivePitch(pitch(outcome)))

it.each([
  { outcome: p.Ball, result: results.Walk },
  { outcome: p.Pitchout, result: results.Walk },
  { outcome: p.AutomaticBall, result: results.Walk },
  { outcome: p.IntentionalBall, result: results.IntentionalWalk },
])("settles ball four from $outcome as $result", ({ outcome, result }) => {
  const state = pitches({}, ...threeBalls)
  expect(over(state, outcome)).toEqual(Option.some(typed(batterPlay(result, state.plateAppearance.batter))))
})

it("uses the fourth ball to distinguish a walk after three intentional balls", () => {
  const state = pitches({}, p.IntentionalBall, p.IntentionalBall, p.IntentionalBall)
  expect(over(state, p.Ball)).toEqual(Option.some(typed(batterPlay(results.Walk, state.plateAppearance.batter))))
})

it.each([
  p.CalledStrike, p.SwingingStrike, p.AutomaticStrike, p.StrikeOfUnknownType,
  p.MissedBunt, p.SwingingOnPitchout, p.FoulTip, p.FoulTipOnBunt, p.FoulBunt,
])("settles strike three from %s", (outcome) => {
  const state = pitches({}, ...twoStrikes)
  expect(over(state, outcome)).toEqual(
    Option.some(typed(batterPlay(results.Strikeout, state.plateAppearance.batter))),
  )
})

it("keeps an ordinary foul and a pitchout fouled off open with two strikes", () => {
  const state = pitches({}, ...twoStrikes)
  expect(over(state, p.Foul)).toEqual(Option.none())
  expect(over(state, p.FoulOnPitchout)).toEqual(Option.none())
})

it("awards a hit batter at 0-0 and after an unknown pitch", () => {
  for (const state of [pitches({}), pitches({}, p.Unknown)]) {
    expect(over(state, p.HitBatter)).toEqual(
      Option.some(typed(batterPlay(results.HitByPitch, state.plateAppearance.batter))),
    )
  }
})

it("leaves open, in-play, and unknown-count pitches without an automatic result", () => {
  const mid = pitches({}, p.Ball, p.Ball, p.CalledStrike)
  for (const outcome of [p.Ball, p.InPlay, p.Unknown, p.NoPitch]) {
    expect(over(mid, outcome)).toEqual(Option.none())
  }
  const unclear = pitches({}, p.Unknown, ...threeBalls)
  expect(over(unclear, p.Ball)).toEqual(Option.none())
})

it("returns none for every pitch after the game ends", () => {
  const before = pitches({ half: Half.enums.Bottom, inning: 9 })
  const ended = after(before,
    at("8@A#0", batterPlay(results.HomeRun, before.plateAppearance.batter)))
  expect(ended.status).toMatchObject({ _tag: GameStatusTag.enums.GameEnded })
  for (const outcome of Object.values(p)) expect(over(ended, outcome)).toEqual(Option.none())
})

it("returns none when the step refuses a fourth ball because the live defense is incomplete", () => {
  const start = lineupGame("none")
  const state = after(start, ...threeBalls.map((outcome, index) =>
    at(`${String(index + 2)}@A#0`, pitch(outcome))),
  at("6@A#0", substitute(homeTeam, "h2", fielder(f.Shortstop), 2)))
  const fourth = effectivePitch(pitch(p.Ball))
  expect(step(state, fourth)).toEqual(Result.fail(new DefenseIncomplete({
    event: fourth.ref, team: homeTeam, positions: [f.FirstBase],
  })))
  expect(resultOf(state, fourth)).toEqual(Option.none())
})

it.each([
  { prefix: threeBalls, outcome: p.Ball, button: buttons.Walk, result: results.Walk },
  { prefix: threeBalls, outcome: p.IntentionalBall, button: undefined, result: results.IntentionalWalk },
  { prefix: twoStrikes, outcome: p.CalledStrike, button: buttons.Strikeout, result: results.Strikeout },
  { prefix: [], outcome: p.HitBatter, button: buttons.HitByPitch, result: results.HitByPitch },
])("builds exactly the unstated $result event and agrees with a click when available",
  ({ prefix, outcome, button, result }) => {
    const before = pitches({}, ...prefix)
    const pitched = effectivePitch(pitch(outcome))
    const play = typed(batterPlay(result, before.plateAppearance.batter))
    expect(resultOf(before, pitched)).toEqual(Option.some(play))
    expect(ready(typedAct(before, outcome))[1]?.event).toEqual(play)
    if (button === undefined) return
    const pending = after(before, pitched)
    const clicked = act(pending, button, usual(pending, button))
    expect(clicked).toMatchObject({ _tag: kinds.Ready, events: [{ event: play }] })
  })

it.each([
  { half: Half.enums.Top, team: visiting, lead: "v6", middle: "v7", trail: "v8" },
  { half: Half.enums.Bottom, team: homeTeam, lead: "d6", middle: "d7", trail: "d8" },
])("scores exactly one on a bases-loaded walk in the $half of the ninth", ({ half, team, lead, middle, trail }) => {
  const bases = { [First]: lead, [Second]: middle, [Third]: trail }
  const state = pitches({ half, inning: 9, bases }, ...threeBalls)
  const scored = after(state, ...ready(typedAct(state, p.Ball)))
  expect(scored.score[team]).toBe(1)
  if (half === Half.enums.Bottom) {
    expect(scored.status).toMatchObject({
      _tag: GameStatusTag.enums.GameEnded, reason: GameEndReason.enums.WalkOff,
    })
  } else {
    expect(Option.map(scored.bases[First], ({ player }) => player)).toEqual(Option.some(state.plateAppearance.batter))
    expect(Option.map(scored.bases[Second], ({ player }) => player)).toEqual(Option.some(lead))
    expect(Option.map(scored.bases[Third], ({ player }) => player)).toEqual(Option.some(middle))
  }
})

it("ends the half on an automatic strikeout with two outs", () => {
  const state = pitches({ outs: 2 }, ...twoStrikes)
  expect(after(state, ...ready(typedAct(state, p.CalledStrike))))
    .toMatchObject({ half: Half.enums.Bottom, inning: 1, outs: 0 })
})
