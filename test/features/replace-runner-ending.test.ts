import { expect, it } from "@effect/vitest"
import { Result } from "effect"
import { PlateBase } from "../../src/domain/bases.ts"
import { GameEndReason, GameStatusTag } from "../../src/domain/game-status.ts"
import { EntryNotInLedger, decideCorrect } from "../../src/features/decide.ts"
import { movedBy } from "../../src/features/moved-by.ts"
import { currentState } from "../../src/features/replay.ts"
import { AtBatLeftUnfinished, replaceAtBatEnd } from "../../src/features/replace-at-bat-end.ts"
import { RunnerNotOnBase } from "../../src/features/step.ts"
import { countedEntries, historyOf, move, raw } from "../support/batter-moves.ts"
import { B, replacement, success } from "../support/decisions.ts"
import { recordEntry } from "../support/encoded.ts"
import { ref } from "../support/ledger.ts"
import { ball, between, caughtStealing, comment, home, onPitch, out, pickoff, play, reached, strike, strikeout, stolenBase, walk, wildPitch } from "../support/plays.ts"
import { eventRef } from "../support/step.ts"
import { baltimoreOrder, detroitOrder } from "../support/worked/setup.ts"
import { First, Second, Third, results } from "./click-fixtures.ts"
import { correctedTo, expectWrite, single } from "./result-menu-fixtures.ts"

const k2 = strikeout("d2")
const k3 = strikeout("d3")
const k4 = strikeout("d4")
const caught = caughtStealing(Second)
const caughtSecond = between([caught])
const dropped = play(results.FoulFlyError, "d4", { runners: { [First]: out(Second) } })
const top = historyOf(single, k2, k3)
const note = comment("after")
const before = comment("before")

it.each([walk("d4"), caughtSecond])("keeps comments before and after the replacement $result", (event) => {
  const entries = [...top, raw(recordEntry("5@A", "4@A", "4@A", k4, note)),
    raw(recordEntry("6@A", "5@A", "5@A", ball))]
  expectWrite(entries, replaceAtBatEnd(entries, B, ref("5@A"), replacement(before, event, note).events),
    correctedTo("7@B", "6@A", "5@A", before, event, note))
})

it("accepts a dropped foul followed only by comments when a runner made the third out", () => {
  const entries = historyOf(single, k2, k3, k4, ball)
  expectWrite(entries, replaceAtBatEnd(entries, B, ref("5@A"), replacement(dropped, note).events),
    correctedTo("7@B", "6@A", "5@A", dropped, note))
})

it("accepts a caught stealing followed by a pickoff for the third out", () => {
  const entries = historyOf(single, play(results.Single, "d2", { runners: { [First]: reached(Second) } }),
    k3, k4, ball)
  const first = between([caughtStealing(Third)])
  const last = between([pickoff(First)])
  expectWrite(entries, replaceAtBatEnd(entries, B, ref("5@A"), replacement(first, last).events),
    correctedTo("7@B", "6@A", "5@A", first, last))
})

it("preserves decideCorrect's missing runner and missing identifier with one read", () => {
  const entries = historyOf(strikeout("d1"), ball)
  const list = replacement(caughtSecond).events
  expect(replaceAtBatEnd(entries, B, ref("2@A"), list)).toEqual(Result.fail(
    new RunnerNotOnBase({ event: eventRef("2@A#0 (4@B)"), origin: First })))
  const unread = countedEntries(entries)
  expect(replaceAtBatEnd(unread, B, ref("92@A"), list)).toEqual(Result.fail(
    new EntryNotInLedger({ named: ref("92@A") })))
  expect(unread.reads()).toBe(1)
})

it.each([
  ["a second out", historyOf(single, k2, k3), "4@A", replacement(caughtSecond).events],
  ["next half's runner play", historyOf(single, k2, k3, k4), "5@A",
    replacement(caughtSecond, between([wildPitch])).events],
  ["next half's completing play", historyOf(single, k2, k3, k4), "5@A",
    replacement(caughtSecond, strikeout("bumba001")).events],
] as const)("refuses %s after the correction steps successfully", (_, entries, id, events) => {
  const named = ref(id)
  expect(Result.isSuccess(decideCorrect(entries, B, named, { ...replacement(k4), events }))).toBe(true)
  const read = countedEntries(entries)
  expect(replaceAtBatEnd(read, B, named, events)).toEqual(Result.fail(new AtBatLeftUnfinished({ named })))
  expect(read.reads()).toBe(1)
})

const halfOuts = (order: ReadonlyArray<string>, inning: number) =>
  Array.from({ length: 3 }, (_, index) =>
    strikeout(order[((inning - 1) * 3 + index) % order.length] ?? "missing"))
const eight = Array.from({ length: 8 }, (_, index) =>
  [...halfOuts(detroitOrder, index + 1), ...halfOuts(baltimoreOrder, index + 1)]).flat()
const homePlate = PlateBase.enums.HomePlate
const homeClub = play(results.HomeRun, "bumba001")
const bottom = [...eight, ...halfOuts(detroitOrder, 9)]
const bottomWithRunners = [...bottom, play(results.Triple, "b7"), play(results.Single, "b8")]
const runnerRuns = between([stolenBase(homePlate)])
const alsoThirdOut = onPitch([caught], { [Third]: home(1), [First]: out(Second, { order: 2 }) })
const oneOut = between([stolenBase(homePlate), caught], { [First]: out(Second), [Third]: home() })

it.each([
  ["winning steal", [], replacement(runnerRuns).events],
  ["winning run before the third out", [strikeout("b9"), strikeout("bumba001")],
    replacement(ball, alsoThirdOut).events],
  ["winning run and an out with none out before", [], replacement(oneOut).events],
] as const)("refuses a non-completing walk-off on %s", (_, outs, events) => {
  const atBat = outs.length === 0 ? "b9" : "b2"
  const entries = historyOf(...bottomWithRunners, ...outs, strikeout(atBat))
  const named = ref(`${String(entries.length)}@A`)
  const trial = success(decideCorrect(entries, B, named, { ...replacement(k4), events }))
  expect(success(currentState(trial.replay)).status).toEqual({
    _tag: GameStatusTag.enums.GameEnded, reason: GameEndReason.enums.WalkOff,
  })
  expect(replaceAtBatEnd(entries, B, named, events))
    .toEqual(Result.fail(new AtBatLeftUnfinished({ named })))
})

it("accepts a walk-off single and a runner out that ends a game in regulation", () => {
  const entries = historyOf(...bottomWithRunners, strikeout("b9"), strike)
  const winner = play(results.Single, "b9", {
    runners: { [Third]: home(), [First]: reached(Second) },
  })
  expectWrite(entries, replaceAtBatEnd(entries, B, ref("55@A"), replacement(winner).events),
    correctedTo("57@B", "56@A", "55@A", winner))

  const withLead = [homeClub, ...halfOuts(detroitOrder, 1)]
  const reg = historyOf(...withLead.slice(1), homeClub, strikeout("b2"), strikeout("b3"), strikeout("murre001"),
    ...Array.from({ length: 7 }, (_, index) => [
      ...halfOuts(detroitOrder, index + 2), ...halfOuts(baltimoreOrder, index + 2)
        .map((_, slot) => strikeout(baltimoreOrder[((index + 1) * 3 + slot + 1) % 9] ?? "missing")),
    ]).flat(),
    play(results.Single, "d7"), strikeout("d8"), strikeout("d9"), strikeout("d1"))
  const head = `${String(reg.length)}@A`
  expectWrite(reg, replaceAtBatEnd(reg, B, ref(head), replacement(caughtSecond).events),
    correctedTo(`${String(reg.length + 1)}@B`, head, head, caughtSecond))
})

it("uses the state at the replaced out even when a later play wins the game", () => {
  const entries = historyOf(...eight, play(results.Single, "d7"), strikeout("d8"), strikeout("d9"),
    strikeout("d1"), play(results.HomeRun, "b7"))
  expectWrite(entries, replaceAtBatEnd(entries, B, ref("53@A"), replacement(caughtSecond).events),
    correctedTo("55@B", "54@A", "53@A", caughtSecond))
})

it("reports only the next top half's pitches after replacing the third out", () => {
  const entries = historyOf(single, k2, k3, k4, ball, ball, ball, ball,
    walk("bumba001"), strikeout("b2"), strikeout("b3"), strikeout("murre001"),
    ball, strike)
  const named = ref("5@A")
  const result = replaceAtBatEnd(entries, B, named, replacement(caughtSecond).events)
  expectWrite(entries, result, correctedTo("16@B", "15@A", "5@A", caughtSecond))
  expect(movedBy(entries, success(result))).toEqual(Result.succeed([
    move("14@A#0", "d5", "d4"), move("15@A#0", "d5", "d4"),
  ]))
})
