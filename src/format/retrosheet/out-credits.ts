import { Array as Arr, Match, Option, Predicate, Result } from "effect"
import { DestinationKind, RunnerOrigin } from "../../domain/bases.ts"
import { GameEventKind } from "../../domain/events.ts"
import type { ExportPlay } from "../../domain/export.ts"
import type { RunnerOutcome } from "../../domain/outcomes.ts"
import { BatterResult } from "../../domain/plays.ts"
import { implicationOf, type RunnerPlayPart }
  from "../../domain/runner-parts.ts"
import { MissingOutFielders, refuse } from "./errors.ts"

/** Refuse an uncredited stated out after validating its cause (T09e R4). */
export const checkOutCredits = (
  play: ExportPlay, outcome: RunnerOutcome, origin: RunnerOrigin,
  recordIndex: number,
) => {
  if (!Predicate.isTagged(outcome, DestinationKind.enums.Out) ||
    Arr.isReadonlyArrayNonEmpty(outcome.credits) ||
    Option.exists(outcome.cause, creditedPart) ||
    creditedOnPlay(play, origin)) {
    return Result.void
  }
  return refuse(MissingOutFielders, recordIndex,
    `play.runners.${origin}.credits`, "This out needs fielding credits")
}

const creditedPart = (part: RunnerPlayPart) =>
  Arr.isReadonlyArrayNonEmpty(part.fielders) &&
  Option.exists(implicationOf(part), ([, destination]) =>
    Predicate.isTagged(destination, DestinationKind.enums.Out))

const creditedByParts = (
  parts: ReadonlyArray<RunnerPlayPart>, origin: RunnerOrigin,
) => Arr.some(parts, (part) => creditedPart(part) &&
  Option.exists(implicationOf(part), ([runner]) => runner === origin))

const creditedOnPlay = (play: ExportPlay, origin: RunnerOrigin) =>
  Match.valueTags(play, {
    [GameEventKind.enums.RunnerPlay]: ({ parts }) =>
      creditedByParts(parts, origin),
    [GameEventKind.enums.BatterPlay]: (each) =>
      origin === RunnerOrigin.enums.Batter
        ? each.result === BatterResult.enums.Strikeout ||
          (each.result === BatterResult.enums.FieldedOut &&
            Arr.isReadonlyArrayNonEmpty(each.fielders))
        : creditedByParts(each.alongside, origin),
  })
