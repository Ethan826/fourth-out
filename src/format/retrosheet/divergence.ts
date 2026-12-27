import { Match, Result } from "effect"
import { RuleDivergence, type UmpireCount } from "../../domain/divergence.ts"
import type { DivergenceRecord } from "../../domain/export-records.ts"
import { PendingResult } from "../../domain/pitch.ts"
import { writeText, type Written } from "./errors.ts"

const kinds = RuleDivergence.enums

/** Write the official rule and explanation as a Retrosheet scorer comment. */
export const writeDivergence = (
  record: DivergenceRecord, recordIndex: number,
): Written => {
  const text = `$${sentence(record)} (OBR rule ${record.rule})`
  return Result.map(writeText(recordIndex, "text", text, true),
    (comment) => `com,${comment}`)
}

const countText = ({ balls, strikes }: UmpireCount) =>
  `${String(balls)}-${String(strikes)}`

const sentence = (record: DivergenceRecord): string => Match.value(record).pipe(
  Match.discriminatorsExhaustive("kind")({
    [kinds.MissedCountWalk]: ({ count }) =>
      `walk awarded with the count ${countText(count)}`,
    [kinds.MissedCountStrikeout]: ({ count }) =>
      `strikeout recorded with the count ${countText(count)}`,
    [kinds.MissedCountContinued]: continuation,
    [kinds.ImproperReentry]: () =>
      "player came back in after leaving the game",
  }),
)

const continuation = (
  { pending, umpireCount }: Extract<DivergenceRecord, {
    kind: typeof kinds.MissedCountContinued
  }>,
): string => {
  const after = terminal(pending)
  const count = countText(umpireCount)
  return `plate appearance went on after ${after}, umpire's count ${count}`
}

const terminal = (pending: typeof PendingResult.enums.FourthBall |
  typeof PendingResult.enums.ThirdStrike) =>
  pending === PendingResult.enums.FourthBall ? "ball four" : "strike three"
