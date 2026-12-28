import { Array as Arr, Match, Option, Schema } from "effect"
import { Base, type PlateBase } from "../domain/bases.ts"
import type { ClickButton } from "../domain/click-button.ts"
import { PlayButton } from "../domain/likely-results.ts"
import { RunnerPlayKind, RunnerPlayTiming } from "../domain/plays.ts"
import { StealBase, type RunnerPlayPart } from "../domain/runner-parts.ts"
import type { GameState } from "../domain/state.ts"

const button = PlayButton.enums
const kind = RunnerPlayKind.enums
const timing = RunnerPlayTiming.enums
const isBase = Schema.is(Base)
const isStealBase = Schema.is(StealBase)
const isTableButton = Schema.is(PlayButton)

const noRunnerKind = Option.none<RunnerPlayKind>()
type ButtonKinds = Readonly<Record<PlayButton, Option.Option<RunnerPlayKind>>>
const kindByButton: ButtonKinds = {
  [button.Steal]: Option.some(kind.StolenBase),
  [button.CaughtStealing]: Option.some(kind.CaughtStealing),
  [button.Pickoff]: Option.some(kind.Pickoff),
  [button.PickoffCaughtStealing]: Option.some(kind.PickoffCaughtStealing),
  [button.Balk]: Option.some(kind.Balk),
  [button.DefensiveIndifference]: Option.some(kind.DefensiveIndifference),
  [button.OtherAdvance]: Option.some(kind.OtherAdvance),
  [button.PassedBall]: Option.some(kind.PassedBall),
  [button.WildPitch]: Option.some(kind.WildPitch),
  [button.Single]: noRunnerKind,
  [button.Double]: noRunnerKind,
  [button.Triple]: noRunnerKind,
  [button.Ground]: noRunnerKind,
  [button.Fly]: noRunnerKind,
  [button.Line]: noRunnerKind,
  [button.Pop]: noRunnerKind,
  [button.Bunt]: noRunnerKind,
  [button.Error]: noRunnerKind,
  [button.FieldersChoice]: noRunnerKind,
}

/** The part kind of a runner button, or none for a batted ball. */
export const runnerKindOf = (
  selected: ClickButton,
): Option.Option<RunnerPlayKind> =>
  isTableButton(selected) ? kindByButton[selected] : Option.none()

/** The ordered parts for the given targets, or none for invalid targets. */
export const partsFor = (
  kind: RunnerPlayKind, bases: ReadonlyArray<PlateBase>,
): Option.Option<Arr.NonEmptyReadonlyArray<RunnerPlayPart>> => {
  if (Arr.length(Arr.dedupe(bases)) !== Arr.length(bases)) return Option.none()
  return Match.value(kind).pipe(
    Match.when(RunnerPlayKind.enums.Pickoff, (each) =>
      targeted(bases, isBase, each)),
    Match.whenOr(
      RunnerPlayKind.enums.StolenBase,
      RunnerPlayKind.enums.CaughtStealing,
      RunnerPlayKind.enums.PickoffCaughtStealing,
      (each) => targeted(bases, isStealBase, each),
    ),
    Match.whenOr(
      RunnerPlayKind.enums.Balk, RunnerPlayKind.enums.DefensiveIndifference,
      RunnerPlayKind.enums.OtherAdvance, RunnerPlayKind.enums.PassedBall,
      RunnerPlayKind.enums.WildPitch,
      (each) => Arr.isReadonlyArrayEmpty(bases)
        ? Option.some(Arr.make({ _tag: each, fielders: Arr.empty() }))
        : Option.none(),
    ),
    Match.exhaustive,
  )
}

const targeted = <Target extends PlateBase, Kind extends RunnerPlayKind>(
  bases: ReadonlyArray<PlateBase>,
  fits: (base: PlateBase) => base is Target,
  kind: Kind,
) => {
  const targets = Arr.filter(bases, fits)
  const partAt = (base: Target) => ({ _tag: kind, base, fielders: Arr.empty() })
  return Arr.isReadonlyArrayNonEmpty(targets) &&
    Arr.length(bases) === Arr.length(targets)
    ? Option.some(Arr.map(targets, partAt))
    : Option.none()
}

/** Timing of a runner play, with throws and balks always between pitches. */
export const timingFor = (
  state: GameState, part: RunnerPlayPart,
): RunnerPlayTiming =>
  Match.value(part).pipe(
    Match.tag(kind.Pickoff, kind.PickoffCaughtStealing, kind.Balk,
      () => timing.BetweenPitches),
    Match.orElse(() => state.plateAppearance.afterPitch
      ? timing.OnPitch : timing.BetweenPitches),
  )
