import {
  Array as Arr, Match, Option, Record as Rec, Result, Struct,
} from "effect"
import { DestinationKind, RunnerOrigin } from "../domain/bases.ts"
import {
  GameEventKind, type BatterPlay, type RunnerPlay,
} from "../domain/events.ts"
import {
  PlayOrder, type CreditGroup, type RunnerOutcome,
} from "../domain/outcomes.ts"
import { ThirdOutKind } from "../domain/plays.ts"
import type { FieldingPosition } from "../domain/positions.ts"
import {
  PlayOrderNotDerivable, type RawPlayLine, type StatedPlay,
} from "../domain/raw-line.ts"
import type { ResolvedOutcome, ResolvedOutcomes } from "../domain/resolution.ts"
import { implicationOf, type RunnerPlayPart } from "../domain/runner-parts.ts"
import type { GameState } from "../domain/state.ts"
import { forcesOf, kindsInOrder } from "./forces.ts"
import { momentsOf, outsAmong, type Moment } from "./play-order.ts"
import { batterPlayTerms, runnerPlayTerms, type Play } from "./play-terms.ts"
import { outsAfter, outsPerHalf, resolveOutcomes } from "./resolve.ts"
import { claimsOf, type StatedOutcomes } from "./runner-claims.ts"
import { outsOf } from "./third-out.ts"

type Normalized = typeof BatterPlay.Type | typeof RunnerPlay.Type

/**
 * Normalize the play facts from a raw line (sections 8.8 and 8.11).
 * Only a third out with a crossing requires a derived order. The third
 * out must permit the listed runs, and every crossing must be listed.
 * Other game-state inconsistencies are checked by the step.
 */
export const normalizePlay = (
  state: GameState,
  stated: StatedPlay,
  line: RawPlayLine,
): Result.Result<Normalized, PlayOrderNotDerivable> => {
  const play = asRecorded(stated, line)
  const terms = termsOf(state, play)
  const outcomes = resolved(state, terms)
  const moments = momentsOf(outcomes)
  const crossing = (moment: Moment) => Option.isNone(moment.out)
  return outsAfter(state, outcomes) === outsPerHalf &&
    Arr.some(moments, crossing)
    ? orderedPlay(state, play, terms, outcomes, stated, line)
    : Result.succeed(play)
}

/** The line supplies the asserted batter, and no order is yet written. */
const asRecorded = (stated: StatedPlay, line: RawPlayLine): Normalized =>
  Match.value(stated).pipe(
    Match.tag(GameEventKind.enums.BatterPlay, (play) => ({
      ...Struct.omit(play, ["listed"]), assertedBatter: line.batter,
    })),
    Match.tag(GameEventKind.enums.RunnerPlay, (play) =>
      Struct.omit(play, ["listed"])),
    Match.exhaustive,
  )

const termsOf = (state: GameState, play: Normalized): Play =>
  Match.value(play).pipe(
    Match.tag(GameEventKind.enums.BatterPlay, (each) =>
      batterPlayTerms(state, each)),
    Match.tag(GameEventKind.enums.RunnerPlay, (each) =>
      runnerPlayTerms(state, each)),
    Match.exhaustive,
  )

/** Resolve defaults and awards exactly as replay does. */
const resolved = (state: GameState, terms: Play): ResolvedOutcomes => {
  const claims = claimsOf(terms.stated, terms.parts)
  return resolveOutcomes(state, claims, terms.batter, terms.awardFor(claims))
}

/** Keep listed outs and crossings in text order, omitting safe advances. */
const listedMoments = (
  moments: ReadonlyArray<Moment>,
  listed: ReadonlyArray<RunnerOrigin>,
): ReadonlyArray<Moment> => {
  const momentFor = (origin: RunnerOrigin) =>
    Arr.findFirst(moments, (each) => each.origin === origin)
  return Arr.getSomes(Arr.map(listed, momentFor))
}

/** Every listed crossing after the third out moves just before that out. */
const beforeThird = (moments: ReadonlyArray<Moment>): ReadonlyArray<Moment> =>
  Option.match(Arr.findLastIndex(moments, isOutMoment), {
    onNone: () => moments,
    onSome: (index) => Arr.appendAll(
      Arr.remove(moments, index), Arr.take(Arr.drop(moments, index), 1)),
  })

const isOutMoment = (moment: Moment): boolean => Option.isSome(moment.out)

/** A listed crossing on a third out requires a determinate time play. */
const orderedPlay = (
  state: GameState,
  play: Normalized,
  terms: Play,
  outcomes: ResolvedOutcomes,
  stated: StatedPlay,
  line: RawPlayLine,
): Result.Result<Normalized, PlayOrderNotDerivable> => {
  const moments = momentsOf(outcomes)
  const listed = listedMoments(moments, stated.listed)
  const forces = forcesOf(state, outcomes, terms.struckOut)
  const kind = Arr.last(kindsInOrder(forces, outsOf(outsAmong(listed))))
  return Arr.length(listed) === Arr.length(moments) &&
    Option.contains(kind, ThirdOutKind.enums.TimePlay)
    ? Result.succeed(
      withOrders(play, terms.stated, outcomes, beforeThird(listed)),
    )
    : Result.fail(new PlayOrderNotDerivable({ rawLine: line }))
}

/** Materialize only the moments which need order, preserving stated facts. */
const withOrders = (
  play: Normalized,
  stated: StatedOutcomes,
  outcomes: ResolvedOutcomes,
  moments: ReadonlyArray<Moment>,
): Normalized => {
  const orderFor = (
    original: Option.Option<RunnerOutcome>, origin: RunnerOrigin,
  ) => Option.orElse(
    orderedOutcome(outcomes[origin], origin, moments, play), () => original,
  )
  const runners: StatedOutcomes = Rec.map(stated, orderFor)
  return Match.value(play).pipe(
    Match.tag(GameEventKind.enums.BatterPlay, (each) => ({ ...each, runners })),
    Match.tag(GameEventKind.enums.RunnerPlay, (each) => ({
      ...each, runners: Struct.omit(runners, [RunnerOrigin.enums.Batter]),
    })),
    Match.exhaustive,
  )
}

const orderedOutcome = (
  outcome: Option.Option<ResolvedOutcome>,
  origin: RunnerOrigin,
  moments: ReadonlyArray<Moment>,
  play: Normalized,
): Option.Option<RunnerOutcome> => {
  const index = Arr.findFirstIndex(moments, (each) => each.origin === origin)
  const fielders = impliedFielders(play, origin)
  return Option.flatMap(outcome, (each) =>
    Option.match(index, {
      onNone: () => each.stated,
      onSome: (position) => Option.some(
        withOrder(each, PlayOrder.makeOption(position + 1), fielders),
      ),
    }))
}

/** Fielders named on the result or part that implies this runner's out. */
const impliedFielders = (
  play: Normalized, origin: RunnerOrigin,
): ReadonlyArray<FieldingPosition> =>
  Match.value(play).pipe(
    Match.tag(GameEventKind.enums.BatterPlay, (each) =>
      origin === RunnerOrigin.enums.Batter
        ? each.fielders
        : partFielders(each.alongside, origin)),
    Match.tag(GameEventKind.enums.RunnerPlay, (each) =>
      partFielders(each.parts, origin)),
    Match.exhaustive,
  )

/** The fielders of the first part naming this runner, as in claimsOf. */
const partFielders = (
  parts: ReadonlyArray<RunnerPlayPart>, origin: RunnerOrigin,
): ReadonlyArray<FieldingPosition> => {
  const namesRunner = (part: RunnerPlayPart) =>
    Option.exists(implicationOf(part), ([base]) => base === origin)
  return Option.match(Arr.findFirst(parts, namesRunner), {
    onNone: Arr.empty,
    onSome: (part) => part.fielders,
  })
}

/** A line's fielders form one clean credit group, last making the putout. */
const outCredits = (
  fielders: ReadonlyArray<FieldingPosition>,
): ReadonlyArray<typeof CreditGroup.Type> => {
  const handler = (position: FieldingPosition) => ({
    position, madeError: false,
  })
  return Arr.isReadonlyArrayNonEmpty(fielders)
    ? [{ handlers: Arr.map(fielders, handler), throwingError: false }]
    : Arr.empty()
}

/** Materialize an implied moment, crediting an out to the line's fielders. */
const asOutcome = (
  outcome: ResolvedOutcome, fielders: ReadonlyArray<FieldingPosition>,
): RunnerOutcome =>
  Match.value(outcome.destination).pipe(
    Match.tag(DestinationKind.enums.Home, (): RunnerOutcome => ({
      _tag: DestinationKind.enums.Home,
      credits: Arr.empty(), cause: Option.none(), order: Option.none(),
      runMark: Option.none(), rbi: Option.none(),
    })),
    Match.tag(DestinationKind.enums.Out, (destination): RunnerOutcome => ({
      ...destination, credits: outCredits(fielders), cause: Option.none(),
      order: Option.none(), forceRemovedAtOut: Option.none(),
    })),
    Match.tag(DestinationKind.enums.Reached, (destination): RunnerOutcome => ({
      ...destination, credits: Arr.empty(), cause: Option.none(),
    })),
    Match.exhaustive,
  )

/** Set only order on the resolved moment; force removal stays derived. */
const withOrder = (
  outcome: ResolvedOutcome,
  order: Option.Option<typeof PlayOrder.Type>,
  fielders: ReadonlyArray<FieldingPosition>,
): RunnerOutcome =>
  Match.value(Option.getOrElse(outcome.stated, () =>
    asOutcome(outcome, fielders))).pipe(
    Match.tag(DestinationKind.enums.Home, (each) => ({ ...each, order })),
    Match.tag(DestinationKind.enums.Out, (each) => ({ ...each, order })),
    Match.orElse((each) => each),
  )
