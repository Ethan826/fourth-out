import { Array as Arr, HashSet, Match, Option, Schema, Struct } from "effect"
import { DestinationKind, PlateBase, RunnerOrigin } from "../domain/bases.ts"
import { ClickButton } from "../domain/click-button.ts"
import { ClickEntryKind, type ClickEntry } from "../domain/click-play.ts"
import { PlayButton, type LikelyPlace } from "../domain/likely-results.ts"
import type { PlayerId } from "../domain/players.ts"
import { BatterResult, PlayMark } from "../domain/plays.ts"
import type { Destination, ResolvedOutcome } from "../domain/resolution.ts"
import type { GameState } from "../domain/state.ts"
import { awardOfResult, batterDefault } from "./batter-awards.ts"
import { unstated } from "./click-outcomes.ts"
import { baseOrder } from "./places.ts"
import { resolveOutcomes } from "./resolve.ts"
import { batterPlayStated, claimsOf } from "./runner-claims.ts"

const button = ClickButton.enums
const result = BatterResult.enums
const destination = DestinationKind.enums
const noClaims = claimsOf(batterPlayStated(unstated), Arr.empty())
const isTableButton = Schema.is(PlayButton)

type UsualButton = Exclude<ClickButton, PlayButton>
const resultFor: Readonly<Record<UsualButton, BatterResult>> = {
  [button.Walk]: result.Walk,
  [button.Strikeout]: result.Strikeout,
  [button.HitByPitch]: result.HitByPitch,
  [button.IntentionalWalkSignaled]: result.IntentionalWalkSignaled,
  [button.HomeRun]: result.HomeRun,
  [button.InsideTheParkHomeRun]: result.HomeRun,
  [button.GroundRuleDouble]: result.GroundRuleDouble,
  [button.CatchersInterference]: result.CatchersInterference,
  [button.DroppedFoulFly]: result.FoulFlyError,
}

/** A batter result without table rows, or none for the original buttons. */
export const usualResult = (
  selected: ClickButton,
): Option.Option<BatterResult> =>
  isTableButton(selected) ? Option.none() : Option.some(resultFor[selected])

/** The step's unstated destinations for the nine buttons without rows. */
export const usualEntry = (
  state: GameState, selected: ClickButton,
): Option.Option<ClickEntry> =>
  Option.map(usualResult(selected), (each) => entryFor(state, selected, each))

const entryFor = (
  state: GameState, selected: ClickButton, each: BatterResult,
): ClickEntry => {
  const marks = selected === button.InsideTheParkHomeRun
    ? HashSet.make(PlayMark.enums.InsideTheParkHomeRun)
    : HashSet.empty<PlayMark>()
  const withPlayer = (end: Destination): readonly [PlayerId, Destination] =>
    [state.plateAppearance.batter, end]
  const batter = Option.map(batterDefault(each), withPlayer)
  const award = awardOfResult(state, each, marks)
  const outcomes = resolveOutcomes(state, noClaims, batter, award)
  const placeAt = (origin: RunnerOrigin) =>
    Option.map(outcomes[origin], placeOf)
  return {
    _tag: ClickEntryKind.enums.Table,
    batter: Option.map(outcomes[batterOrigin], placeOf),
    runners: Arr.getSomes(Arr.map(baseOrder, placeAt)),
    outOrder: Arr.empty(),
    partBases: Option.none(),
  }
}

const batterOrigin = RunnerOrigin.enums.Batter
const placeOf = ({ destination: end }: ResolvedOutcome): LikelyPlace =>
  Match.value(end).pipe(
    Match.tag(destination.Reached, ({ base }) =>
      ({ base, retired: false, onError: false })),
    Match.tag(destination.Out, (out) =>
      ({ base: Struct.get(out, "at"), retired: true, onError: false })),
    Match.tag(destination.Home, () =>
      ({ base: PlateBase.enums.HomePlate, retired: false, onError: false })),
    Match.exhaustive,
  )
