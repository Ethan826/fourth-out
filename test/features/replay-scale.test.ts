import { expect, it } from "@effect/vitest"
import { Predicate } from "effect"
import { decodeGameEntry } from "../../src/domain/game-ledger.ts"
import { ReplayOutcome, ReplayResult } from "../../src/domain/replay.ts"
import { decideRecord } from "../../src/features/decide.ts"
import { A, before, opened, replayOf, replacement, success } from
  "../support/decisions.ts"
import { appended } from "../support/encoded.ts"
import { decoded } from "../support/issues.ts"
import { comment } from "../support/plays.ts"

const remarks = (size: number) => [
  opened().entry,
  ...appended("1@A", 2, Array.from({ length: size }, () => comment("note")))
    .map((entry) => decoded(decodeGameEntry(entry))),
]

it("replays 5,000 applied events with no call-stack overflow", () => {
  const played = replayOf(remarks(5000))
  if (!Predicate.isTagged(played, ReplayResult.enums.Replayed)) {
    return expect.unreachable("setup did not start")
  }
  expect(played.rows).toHaveLength(5000)
  expect(played.rows.every(Predicate.isTagged(ReplayOutcome.enums.Applied)))
    .toBe(true)
})

it("previews an insert near the start of a 600-entry game", () => {
  const ledger = remarks(599)
  const decided = success(decideRecord(ledger, A, {
    ...replacement(comment("inserted")), place: before("8@A"),
  }))
  expect(decided.entry.act).toMatchObject({ anchor: ledger[6]?.id })
})
