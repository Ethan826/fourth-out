import { Array as Arr, Option } from "effect"
import { ClickButton } from "../domain/click-button.ts"
import {
  ClickButtonGroup, ClickButtonRefusalKind,
  type ClickButtonMenu, type ClickButtonStatus,
} from "../domain/click-menu.ts"
import type { ClickEntry } from "../domain/click-play.ts"
import type { LikelyResults } from "../domain/likely-results.ts"
import { PendingResult } from "../domain/pitch.ts"
import type { GameState } from "../domain/state.ts"
import {
  entriesAt, occupiedBases, requiresRunner, trialAt, trialRefusal,
} from "./click-menu-trials.ts"
import type { ClickIdentity } from "./click-play.ts"
import { usualEntry } from "./click-usual.ts"
import type { Inconsistency } from "./step.ts"

const group = ClickButtonGroup.enums
const button = ClickButton.enums
type DisplayGroup = readonly [ClickButtonGroup, ReadonlyArray<ClickButton>]
const displayGroups: ReadonlyArray<DisplayGroup> = [
  [group.BallInPlay, [
    button.Single, button.Double, button.Triple, button.HomeRun,
    button.Ground, button.Fly, button.Line, button.Pop, button.Bunt,
    button.Error, button.FieldersChoice,
  ]],
  [group.Runners, [
    button.Steal, button.CaughtStealing, button.WildPitch, button.PassedBall,
    button.Balk, button.Pickoff,
  ]],
  [group.Other, [
    button.Walk, button.Strikeout, button.HitByPitch,
    button.IntentionalWalkSignaled, button.GroundRuleDouble,
    button.InsideTheParkHomeRun, button.CatchersInterference,
    button.DroppedFoulFly, button.PickoffCaughtStealing,
    button.DefensiveIndifference, button.OtherAdvance,
  ]],
]

/**
 * Give every button in display order, ready or refused, and suggest its
 * starting group. Empty bases give runner plays and fielder's choice
 * NobodyOnBase. The nine buttons without table rows try their usual result.
 * A missing broad row leaves a button ready with no choices for a click
 * without fielders. If every trial is refused, the first refusal stands.
 */
export const buttonsAt = (
  table: LikelyResults, state: GameState, identity: ClickIdentity,
): ClickButtonMenu<Inconsistency> => {
  const bases = occupiedBases(state)
  const buttons = Arr.flatMap(displayGroups, ([section, members]) =>
    Arr.map(members, (selected): ClickButtonStatus<Inconsistency> => ({
      button: selected,
      group: section,
      refusal: availability(table, state, bases, selected, identity),
    })))
  const wanted =
    state.plateAppearance.pending === PendingResult.enums.BallInPlay
      ? group.BallInPlay : group.Runners
  return { buttons, wanted }
}

const availability = (
  table: LikelyResults, state: GameState,
  bases: ReturnType<typeof occupiedBases>, selected: ClickButton,
  identity: ClickIdentity,
): ClickButtonStatus<Inconsistency>["refusal"] => {
  if (Arr.isReadonlyArrayEmpty(bases) && requiresRunner(selected)) {
    return Option.some({ _tag: ClickButtonRefusalKind.enums.NobodyOnBase })
  }
  const click = { button: selected, fielders: Arr.empty() }
  const entries = Option.match(usualEntry(state, selected), {
    onNone: () => entriesAt(table, state.outs, bases, click),
    onSome: Arr.of,
  })
  return firstRefusalUnlessReady(entries, trialAt(state, click, identity))
}

const firstRefusalUnlessReady = (
  entries: ReadonlyArray<ClickEntry>, attempt: ReturnType<typeof trialAt>,
) => {
  if (!Arr.isReadonlyArrayNonEmpty(entries)) return Option.none()
  const [first] = entries
  const refusal = trialRefusal(attempt(first))
  if (Option.isNone(refusal)) return refusal
  const ready = Arr.some(Arr.tailNonEmpty(entries), (entry) =>
    Option.isNone(trialRefusal(attempt(entry))))
  return ready ? Option.none() : refusal
}
