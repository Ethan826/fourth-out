import {
  Array as Arr, Match, Option, Record as Rec, Result, Schema, Struct,
} from "effect"
import { Base, DestinationKind, RunnerOrigin } from "../domain/bases.ts"
import type { BatterPlayDivergence } from "../domain/divergence.ts"
import { GameEventKind } from "../domain/events.ts"
import {
  ExportPlay, LeftOutReason, PlayRecord,
} from "../domain/export.ts"
import type { RunnerOutcome } from "../domain/outcomes.ts"
import { batterOutOnAdvance, mainOutOrigins } from "../domain/out-chain.ts"
import { batterDefaultsToOut } from "../domain/plays.ts"
import { decodeRawPlayLine, decodeStatedPlay } from "../domain/raw-line.ts"
import type {
  ResolvedDestination, ResolvedOutcomes, Resolution,
} from "../domain/resolution.ts"
import { implicationOf, type RunnerPlayPart } from "../domain/runner-parts.ts"
import type { ExportRow } from "./export-cursor.ts"
import type { RecordedPlay } from "./export-divergence.ts"
import { sameExportState } from "./export-state.ts"
import { normalizePlay } from "./line.ts"
import { staysUnstated } from "./resolve.ts"
import { step } from "./step.ts"

const reasons = LeftOutReason.enums
const encodePlay = Schema.encodeResult(ExportPlay)
const encodeLine = Schema.encodeResult(PlayRecord)

const counted = (outcomes: ResolvedOutcomes, origin: RunnerOrigin) =>
  !Option.exists(outcomes[origin], ({ destination }) =>
    Match.value(destination).pipe(
      Match.tag(DestinationKind.enums.Home, (home) => !home.counted),
      Match.orElse(() => false),
    ))

/**
 * Write resolved advances for runners without a stated or part-implied
 * outcome, and omit crossings that did not score. With no resolution,
 * return the play as recorded.
 */
export const writtenPlay = (
  play: ExportPlay, resolution: Option.Option<Resolution>,
): ExportPlay => Option.match(resolution, {
  onNone: () => play,
  onSome: ({ play: { outcomes } }) => writeOutcomes(play, outcomes),
})

const writeOutcomes = (
  play: ExportPlay, outcomes: ResolvedOutcomes,
): ExportPlay => {
  const write = (parts: ReadonlyArray<RunnerPlayPart>) => {
    const named = partsOrigins(parts)
    return (stated: Option.Option<RunnerOutcome>, origin: RunnerOrigin) =>
      Option.filter(
        Option.orElse(stated, () => implicitAdvance(outcomes, named, origin)),
        () => counted(outcomes, origin),
      )
  }
  return Match.valueTags(play, {
    [GameEventKind.enums.BatterPlay]: (each) =>
      ({ ...each, runners: Rec.map(each.runners, write(each.alongside)) }),
    [GameEventKind.enums.RunnerPlay]: (each) =>
      ({ ...each, runners: Rec.map(each.runners, write(each.parts)) }),
  })
}

/** Only a runner on base who moved without being named needs an advance. */
const implicitAdvance = (
  outcomes: ResolvedOutcomes, named: ReadonlyArray<Base>, origin: RunnerOrigin,
): Option.Option<RunnerOutcome> => {
  if (origin === RunnerOrigin.enums.Batter || Arr.contains(named, origin)) {
    return Option.none()
  }
  const moved = Option.filter(outcomes[origin],
    (each) => !staysUnstated(origin, each))
  return Option.flatMap(moved, ({ destination }) => plainAdvance(destination))
}

const plainAdvance = (
  destination: ResolvedDestination,
): Option.Option<RunnerOutcome> => {
  const plain = { credits: Arr.empty(), cause: Option.none() }
  return Match.valueTags(destination, {
    [DestinationKind.enums.Reached]: ({ base }) =>
      Option.some({ ...plain, _tag: DestinationKind.enums.Reached, base }),
    [DestinationKind.enums.Home]: () => Option.some({
      ...plain, _tag: DestinationKind.enums.Home, order: Option.none(),
      runMark: Option.none(), rbi: Option.none(),
    }),
    [DestinationKind.enums.Out]: () => Option.none(),
  })
}

const partsOrigins = (parts: ReadonlyArray<RunnerPlayPart>) =>
  Arr.getSomes(Arr.map(parts, (part) =>
    Option.map(implicationOf(part), ([origin]) => origin)))

const impliedOrigins = (play: ExportPlay): ReadonlyArray<RunnerOrigin> =>
  Match.valueTags(play, {
    [GameEventKind.enums.RunnerPlay]: ({ parts }) => partsOrigins(parts),
    [GameEventKind.enums.BatterPlay]: (play) => {
      const chain = mainOutOrigins(play)
      return Arr.appendAll<RunnerOrigin, RunnerOrigin>(
        chain, batterAndParts(play, chain))
    },
  })

const batterAndParts = (
  play: Extract<ExportPlay,
    { _tag: typeof GameEventKind.enums.BatterPlay }>,
  chain: ReadonlyArray<Base>,
): ReadonlyArray<RunnerOrigin> => batterDefaultsToOut(play.result) &&
  !(Arr.isReadonlyArrayNonEmpty(chain) && batterOutOnAdvance(play))
  ? Arr.prepend(partsOrigins(play.alongside), RunnerOrigin.enums.Batter)
  : partsOrigins(play.alongside)

/**
 * Origins at their first mention (T09e ruling 6): chain, then the batter
 * when his result defaults to an out, then parts, then stated outcomes
 * in the writer's order. A batter out on a chained play's advance is
 * first mentioned among the stated outcomes (T09g R3).
 */
const listed = (play: ExportPlay): ReadonlyArray<RunnerOrigin> => {
  const outcomes = { [RunnerOrigin.enums.Batter]: Option.none(),
    ...play.runners }
  const origins = [
    Base.enums.Third, Base.enums.Second, Base.enums.First,
    RunnerOrigin.enums.Batter,
  ]
  return Arr.dedupe(Arr.appendAll(impliedOrigins(play),
    Arr.filter(origins, (origin) => Option.isSome(outcomes[origin]))))
}

const withoutOrder = (outcome: Option.Option<RunnerOutcome>) =>
  Option.map(outcome, (each) => Match.value(each).pipe(
    Match.tag(DestinationKind.enums.Home, (home) =>
      ({ ...home, order: Option.none() })),
    Match.tag(DestinationKind.enums.Out, (out) => ({
      ...out, order: Option.none(), forceRemovedAtOut: Option.none(),
    })),
    Match.orElse((each) => each),
  ))

const withoutOrders = (play: ExportPlay): ExportPlay =>
  Match.valueTags(play, {
    [GameEventKind.enums.BatterPlay]: (each) =>
      ({ ...each, runners: Rec.map(each.runners, withoutOrder) }),
    [GameEventKind.enums.RunnerPlay]: (each) =>
      ({ ...each, runners: Rec.map(each.runners, withoutOrder) }),
  })

const statedInput = (play: ExportPlay) =>
  Result.map(encodePlay(withoutOrders(play)), (encoded) =>
    Match.valueTags(encoded, {
      [GameEventKind.enums.BatterPlay]: (each) =>
        ({ ...Struct.omit(each, ["assertedBatter"]), listed: listed(play) }),
      [GameEventKind.enums.RunnerPlay]: (each) =>
        ({ ...each, listed: listed(play) }),
    }))

/** Validate the line's decoded facts using the normalizer and step (10). */
export const checkPlay = (
  record: typeof PlayRecord.Type, play: ExportPlay,
  { before, after, event: ref }: ExportRow["row"],
  mark: Option.Option<typeof BatterPlayDivergence.Type>,
): Option.Option<LeftOutReason> => {
  const checked = Result.gen(function* () {
    const input = yield* statedInput(play)
    const stated = yield* decodeStatedPlay(input)
    const encoded = yield* encodeLine(record)
    const raw = yield* decodeRawPlayLine({
      inning: encoded.inning, side: encoded.team, batter: encoded.batterId,
      ...Struct.pick(encoded, ["count", "pitches"]), play: input,
    })
    const normalized = yield* normalizePlay(before, stated, raw)
    const event = restoreMark(normalized, mark)
    return yield* step(before, { ref, event, versions: [ref.version] })
  })
  return Result.match(checked, {
    onFailure: () => Option.some(reasons.ReimportRefused),
    onSuccess: (applied) => sameExportState(after, applied.after)
      ? Option.none()
      : Option.some(reasons.ReimportStateDiffers),
  })
}

/** Restore the scorer's mark, which the play field itself cannot supply. */
const restoreMark = (
  play: RecordedPlay, divergence: Option.Option<typeof BatterPlayDivergence.Type>,
): RecordedPlay => Match.valueTags(play, {
  [GameEventKind.enums.BatterPlay]: (batter) => ({ ...batter, divergence }),
  [GameEventKind.enums.RunnerPlay]: (runner) => runner,
})
