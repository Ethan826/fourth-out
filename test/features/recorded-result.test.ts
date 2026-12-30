import { expect, it } from "@effect/vitest"
import { Option } from "effect"
import { Team } from "../../src/domain/game.ts"
import { SubstitutionRoleTag } from "../../src/domain/positions.ts"
import { decideRecord } from "../../src/features/decide.ts"
import { latestResult, resultIn } from "../../src/features/recorded-result.ts"
import { historyOf, raw, retract, root } from "../support/batter-moves.ts"
import { B, before, end, replacement, success } from "../support/decisions.ts"
import { correctEntry, recordEntry, setupEntry } from "../support/encoded.ts"
import { ref } from "../support/ledger.ts"
import { ball, between, comment, observed, play, strike, strikeout, throwTo, wildPitch } from "../support/plays.ts"
import { refusedLineup } from "../support/scorecard-setups.ts"
import { applied, at, startOf, typed } from "../support/step.ts"
import { substitute } from "../support/substitutions.ts"
import { calledForWeather } from "../support/worked/section-13-8.ts"
import { boxFourSetup } from "../support/worked/setup.ts"
import { First, results } from "./click-fixtures.ts"
import { cases, inspected, unknown } from "./result-menu-fixtures.ts"

const record = "2@A"
const k1 = strikeout("d1")
const k2 = strikeout("d2")
const note = comment("checked")

it.each(cases)("finds %s alone, with one pitch and with the whole at-bat", (result, pitches) => {
  const ending = play(result, "d1")
  for (const prefix of [[], [unknown], pitches]) {
    const [bareFirst = ending, ...bareRest] = [...prefix, ending]
    const bareAct = raw(recordEntry(record, "1@A", "1@A", bareFirst, ...bareRest))
    const bare = inspected([root, bareAct])
    expect(Option.map(resultIn(bare.game, bare.played, ref(record)), ({ play: effective }) =>
      effective)).toEqual(Option.some(at(`2@A#${String(prefix.length)}`, ending)))
    const item = prefix.length
    const inspectedAct = raw(recordEntry(record, "1@A", "1@A", ending))
    const versions = [ref(record), ref("3@A"), ref("4@B")] as const
    const older = raw(correctEntry("3@A", record, record, ending))
    const active = raw(correctEntry("4@B", "3@A", "3@A", ending, note))
    const [first = ending, ...rest] = [...prefix, ending, note]
    const current = raw(correctEntry("5@A", "4@B", "4@B", first, ...rest))
    const ledger = [root, inspectedAct, older, active, current]
    const entries = [...ledger, retract(ledger, "4@B").entry]
    const { game, played } = inspected(entries)
    const history = [...versions, ref("5@A")] as const
    let state = startOf()
    const earlier = prefix.map((event, index) => {
      const effective = { ...at(`2@A#${String(index)} (5@A)`, event), versions: history }
      const beforeEvent = state
      state = applied(state, effective).after
      return { event: effective, before: beforeEvent }
    })
    const effective = { ...at(`2@A#${String(item)} (5@A)`, ending), versions: history }
    const expected = Option.some({
      record: ref(record), play: effective, prefix: earlier,
      before: state, after: applied(state, effective).after, comments: [typed(note)],
    })
    for (const named of [record, "3@A", "4@B"]) {
      expect(resultIn(game, played, ref(named))).toEqual(expected)
    }
    expect(latestResult(game, played)).toEqual(expected)
  }
})

it.each([
  ["signaled walk", historyOf(play(results.IntentionalWalkSignaled, "d1")), record],
  ["single base hit", historyOf(play(results.Single, "d1")), record],
  ["refused result", historyOf(k2), record],
  ["result after refusal", historyOf(k2, k1), "3@A"],
  ["refused setup", [raw(setupEntry("1@A", refusedLineup(boxFourSetup))),
    raw(recordEntry(record, "1@A", "1@A", k1))], record],
  ["pitch alone", historyOf(ball), record],
  ["two completing plays", [root, raw(recordEntry(record, "1@A", "1@A", k1, k2))], record],
  ["same-act pitch after result", [root, raw(recordEntry(record, "1@A", "1@A", k1, strike))], record],
] as const)("has no result for %s", (_, entries, named) => {
  const { game, played } = inspected(entries)
  expect(resultIn(game, played, ref(named))).toEqual(Option.none())
  expect(latestResult(game, played)).toEqual(Option.none())
})

it("finds the older applied result across a refusal and ignores non-record names", () => {
  const { game, played } = inspected(historyOf(k1, k1))
  expect(Option.map(resultIn(game, played, ref(record)), ({ play: each }) => each.ref))
    .toEqual(Option.some(at("2@A#0", k1).ref))
  expect(latestResult(game, played)).toEqual(Option.none())
  const ledger = historyOf(k1, k2)
  const versions = historyOf(k1, k2)
  const entries = [...versions, retract(versions, record).entry]
  const effective = inspected(ledger)
  expect(resultIn(effective.game, effective.played, ref("99@B"))).toEqual(Option.none())
  expect(resultIn(effective.game, effective.played, ref("1@A"))).toEqual(Option.none())
  expect(Option.map(latestResult(effective.game, effective.played), ({ record: each }) => each))
    .toEqual(Option.some(ref("3@A")))
  const removed = inspected(entries)
  for (const named of [record, "4@A"]) {
    expect(resultIn(removed.game, removed.played, ref(named))).toEqual(Option.none())
  }
})

it.each([
  ball, throwTo(First), between([wildPitch]), observed(0, 0),
  substitute(Team.enums.VisitingTeam, "pinch", { _tag: SubstitutionRoleTag.enums.PinchHitter }, 2),
  calledForWeather, k1,
] as const)("a later $_tag on the other device closes the question", (event) => {
  const entries = historyOf(k1)
  const next = raw(recordEntry("3@B", record, record, event))
  const { game, played } = inspected([...entries, next])
  expect(latestResult(game, played)).toEqual(Option.none())
})

it("keeps the latest result after a comment and an earlier insertion", () => {
  const entries = historyOf(k1)
  const added = success(decideRecord(entries, B, { ...replacement(note), place: end }))
  const both = [...entries, added.entry]
  const earlier = success(decideRecord(both, B, { ...replacement(unknown), place: before(record) }))
  const { game, played } = inspected([...both, earlier.entry])
  expect(Option.map(latestResult(game, played), ({ record: each }) => each))
    .toEqual(Option.some(ref(record)))
})
