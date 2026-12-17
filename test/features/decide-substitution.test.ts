import { expect, it } from "@effect/vitest"
import { Option, Predicate, Result } from "effect"
import {
  GameEventKind, type EncodedGameEvent,
} from "../../src/domain/events.ts"
import { Team } from "../../src/domain/game.ts"
import type { GameEntry } from "../../src/domain/game-ledger.ts"
import { BatterResult } from "../../src/domain/plays.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import { ReplayOutcome, ReplayResult } from "../../src/domain/replay.ts"
import {
  RecordAfterError, decideCorrect, decideRecord,
} from "../../src/features/decide.ts"
import type { Replay } from "../../src/features/replay.ts"
import { AssertedBatterMismatch } from "../../src/features/step.ts"
import {
  A, B, append, before, opened, replacement, success,
} from "../support/decisions.ts"
import { ref } from "../support/ledger.ts"
import { comment, play, strikeout } from "../support/plays.ts"
import { eventRef, playerId } from "../support/step.ts"
import { fielder } from "../support/substitutions.ts"
import { dueForStrikeouts } from "../support/worked/setup.ts"

const H = Team.enums.HomeTeam
const center = FieldingPosition.enums.CenterField
const incoming = "reserve-cf"
const change = {
  _tag: GameEventKind.enums.Substitution,
  team: H, player: { id: incoming, name: "Reserve center fielder" },
  role: fielder(center), slot: 1,
}

const twoInnings = (bumbryBatsAgain: boolean) => {
  const ledger = [opened().entry]
  const outs = dueForStrikeouts(12).map((batter) => strikeout(batter))
  const ordinary = outs.slice(0, 9)
  const bottomSecond = bumbryBatsAgain
    ? ["murre001", "ripkc001", "b6", "b7", "b8", "b9"].map((batter) =>
        play(BatterResult.enums.HomeRun, batter)).concat([
          strikeout("bumba001"), strikeout("b2"), strikeout("b3"),
        ])
    : outs.slice(9)
  for (const event of [...ordinary, ...bottomSecond]) {
    ledger.push(success(append(ledger, event)).entry)
  }
  return ledger
}

const insert = (ledger: ReadonlyArray<GameEntry>, event: EncodedGameEvent) =>
  success(decideRecord(ledger, B, {
    ...replacement(event), place: before("8@A"),
  }))

const appliedRows = (played: Replay) => {
  if (!Predicate.isTagged(played, ReplayResult.enums.Replayed)) {
    return expect.unreachable("expected a valid setup")
  }
  return played.rows.map((row) =>
    Predicate.isTagged(row, ReplayOutcome.enums.Applied)
      ? row : expect.unreachable(JSON.stringify(row)))
}

const checkDefense = (played: Replay) => {
  const rows = appliedRows(played)
  for (const { after } of rows.slice(6)) {
    expect(after.lineups[H].fielders[center]).toEqual(
      Option.some(playerId(incoming)),
    )
    expect(after.lineups[H].slots[0]).toEqual(playerId(incoming))
  }
}

it("inserts the late center fielder before the top of the second", () => {
  const ledger = twoInnings(false)
  const decided = insert(ledger, change)
  expect(decided.entry.act).toMatchObject({ anchor: ref("7@A") })
  checkDefense(decided.replay)
})

it("flags the old batter's play, blocks an append, then accepts a repair",
  () => {
    const ledger = twoInnings(true)
    const decided = insert(ledger, change)
    const updated = [...ledger, decided.entry]
    const event = eventRef("17@A#0")
    const played = decided.replay
    if (!Predicate.isTagged(played, ReplayResult.enums.Replayed)) {
      return expect.unreachable("expected a valid setup")
    }
    expect(played.rows.find(Predicate.isTagged(ReplayOutcome.enums.Refused)))
      .toEqual({
        _tag: ReplayOutcome.enums.Refused, event,
        inconsistency: new AssertedBatterMismatch({
          event, stated: playerId("bumba001"), expected: playerId(incoming),
        }),
      })
    expect(append(updated, comment("after the game"))).toEqual(
      Result.fail(new RecordAfterError({ refused: event })),
    )
    const repaired = success(decideCorrect(
      updated, A, event.entry, replacement(strikeout(incoming)),
    ))
    expect(repaired.entry.act).toMatchObject({ target: event.entry })
    checkDefense(repaired.replay)
  })

it("correcting the name keeps player identity and all later scoring", () => {
  const ledger = twoInnings(false)
  const initial = insert(ledger, {
    ...change, player: { ...change.player, name: "Name from the announcement" },
  })
  const corrected = success(decideCorrect(
    [...ledger, initial.entry], A, initial.entry.id, replacement(change),
  ))
  expect(corrected.entry.act).toMatchObject({ target: initial.entry.id })
  const actual = appliedRows(corrected.replay)
  const original = appliedRows(initial.replay)
  expect(actual).toHaveLength(original.length)
  actual.forEach((row, index) => {
    const there = original[index]
    if (!there) return expect.unreachable("missing original row")
    const substituted = row.event.entry.counter === initial.entry.id.counter
    const event = substituted
      ? { ...there.event, version: corrected.entry.id } : there.event
    expect(row.event).toEqual(event)
    expect(row.resolution).toEqual(there.resolution)
    expect(row.after.score).toEqual(there.after.score)
    expect(row.after.outs).toBe(there.after.outs)
    expect(row.after.bases).toEqual(there.after.bases)
    expect(row.after.lineups).toEqual(there.after.lineups)
    expect(row.after.plateAppearance.count)
      .toEqual(there.after.plateAppearance.count)
  })
  expect(Result.isSuccess(append(ledger, comment("control")))).toBe(true)
})
