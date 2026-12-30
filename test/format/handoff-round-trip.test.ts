import { expect, it } from "@effect/vitest"
import { Arbitrary, Array as Arr, Effect, Option, Predicate, Schema } from "effect"
import { GameEventKind, type GameEvent } from "../../src/domain/events.ts"
import { Team, TeamName, type GameSetup } from "../../src/domain/game.ts"
import { GameEntry } from "../../src/domain/game-ledger.ts"
import {
  EntryKind, type Content, type CorrectAct, type EventsContent,
} from "../../src/domain/ledger.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import {
  decideCorrect, decideRecord, decideRetract, decideStart, decideUndo,
} from "../../src/features/decide.ts"
import { foldLedger } from "../../src/features/fold.ts"
import { currentState, replay } from "../../src/features/replay.ts"
import { legalCard, setupWith, type LineupKind } from "../support/cards.ts"
import { A, B, end, replacement, success } from "../support/decisions.ts"
import { handoff } from "../support/handoff.ts"
import { fixtureGame, ref, undo } from "../support/ledger.ts"
import { ball, comment, strike } from "../support/plays.ts"
import { view } from "../support/step.ts"

it("preserves full writer identifiers through handoff and allows undo after reopening", () => {
  const mac = ref("1@mac/1").device
  const phone = ref("3@phone/1").device
  const setup = setupWith(legalCard("none", "v"), legalCard("none", "h"))
  const root = success(decideStart(mac, fixtureGame, setup)).entry
  const first = success(decideRecord([root], mac, {
    ...replacement(ball), place: end,
  })).entry
  const second = success(decideRecord([root, first], phone, {
    ...replacement(strike), place: end,
  })).entry

  const reopening = ref("4@mac/2").device
  const { entry } = success(decideUndo([root, first, second], reopening))
  const expectedUndo = undo("4@mac/2", "3@phone/1", "3@phone/1")
  expect(entry).toEqual(expectedUndo)
  const decoded = handoff([root, first, second, entry])
  expect(decoded).toEqual([root, first, second, expectedUndo])
  expect(decoded.map(({ id }) => id))
    .toEqual([ref("1@mac/1"), ref("2@mac/1"), ref("3@phone/1"), ref("4@mac/2")])
  expect(decoded.flatMap(({ parents }) => parents))
    .toEqual([ref("1@mac/1"), ref("2@mac/1"), ref("3@phone/1")])
  expect(decoded.flatMap(({ act }) => Predicate.isTagged(act, EntryKind.enums.Record)
    ? [act.anchor] : Arr.empty())).toEqual([ref("1@mac/1"), ref("2@mac/1")])
  expect(decoded.flatMap(({ act }) => Predicate.isTagged(act, EntryKind.enums.Retract)
    ? [act.target] : Arr.empty())).toEqual([ref("3@phone/1")])
  expect(success(foldLedger(decoded)).events.map(({ ref }) => ref.entry))
    .toEqual([ref("2@mac/1")])
})

const validEntry = Arbitrary.schema(GameEntry)
const smallLedger = Arbitrary.array(validEntry, { minLength: 1, maxLength: 5 })
const isCorrection = (
  act: GameEntry["act"],
): act is CorrectAct<GameSetup, GameEvent> =>
  Predicate.isTagged(act, EntryKind.enums.Correct)

const hasEvents = (
  act: GameEntry["act"] | Content<GameSetup, GameEvent>,
): act is EventsContent<GameEvent> =>
  Predicate.isTagged(act, EntryKind.enums.Record)

it.prop("H1 round-trips schema-generated entries in their given order",
  [smallLedger],
  ([entries]) => { expect(handoff(entries)).toEqual(entries) },
  { arbitrary: { runs: 50 } },
)

it.effect("the entry generator reaches every event, act and replacement", () =>
  Effect.gen(function* () {
    const entries = yield* Arbitrary.sampleEffect(validEntry, {
      seed: 726, count: 180,
    })
    const acts = entries.map(({ act }) => act)
    const corrections = acts.filter(isCorrection)
    const replacements = corrections.map(({ replacement }) => replacement)
    const records = [...acts, ...replacements].filter(hasEvents)
    const events = records.flatMap(({ events }) => events)
    const tagOf = ({ _tag }: { readonly _tag: string }) => _tag
    expect(new Set(acts.map(tagOf))).toEqual(
      new Set(Object.values(EntryKind.enums)),
    )
    expect(new Set(replacements.map(tagOf))).toEqual(
      new Set([EntryKind.enums.Setup, EntryKind.enums.Record]),
    )
    expect(new Set(events.map(tagOf))).toEqual(
      new Set(Object.values(GameEventKind.enums)),
    )
  }))

const lineupKinds: ReadonlyArray<LineupKind> = [
  "none", "separate", "pitcherAsHitter",
]

const generatedGame = (kind: LineupKind, message: string, balls: number) => {
  const setup = setupWith(legalCard(kind, "v"), legalCard(kind, "h"))
  const root = success(decideStart(A, fixtureGame, setup)).entry
  const entries: Array<GameEntry> = [root]
  const home = Team.enums.HomeTeam
  const changed = { ...setup, teams: { ...setup.teams,
    [home]: { ...setup.teams[home], name: TeamName.make(`Home ${message}`) },
  } }
  entries.push(success(decideCorrect(entries, B, root.id, {
    _tag: EntryKind.enums.Setup, setup: changed,
  })).entry)
  const original = success(decideRecord(entries, A, {
    ...replacement(comment(message)), place: end,
  })).entry
  entries.push(original)
  entries.push(success(decideCorrect(entries, B, original.id,
    replacement(comment(`Revised ${message}`)))).entry)
  const unused = success(decideRecord(entries, A, {
    ...replacement(comment("removed")), place: end,
  })).entry
  entries.push(unused)
  entries.push(success(decideRetract(entries, B, unused.id)).entry)
  entries.push(success(decideRecord(entries, B, {
    ...replacement(strike, ...Array.from({ length: balls }, () => ball)),
    place: end,
  })).entry)
  return entries
}

const ballsDraw = Arbitrary.schema(Schema.Int.check(Schema.isBetween({
  minimum: 1, maximum: 3,
})))

it.prop("H1 preserves decided two-device games and their open counts",
  [Arbitrary.schema(Schema.String), ballsDraw],
  ([message, balls]) => {
    const seen = new Set<LineupKind>()
    for (const kind of lineupKinds) {
      const entries = generatedGame(kind, message, balls)
      const original = success(foldLedger(entries))
      const decoded = handoff(entries)
      expect(decoded).toEqual(entries)
      const folded = success(foldLedger(decoded))
      expect(folded).toEqual(original)
      const played = replay(folded)
      expect(played).toEqual(replay(original))
      expect(view(success(currentState(played))).count)
        .toBe(`${String(balls)}-1`)
      seen.add(lineupKind(folded.setup.setup))
      expect(new Set(decoded.map(({ id }) => id.device)))
        .toEqual(new Set([A, B]))
    }
    expect(seen).toEqual(new Set(lineupKinds))
  },
  { arbitrary: { runs: 8 } },
)

const lineupKind = (setup: ReturnType<typeof setupWith>): LineupKind => {
  const card = setup.lineups[Team.enums.HomeTeam]
  if (Option.isNone(card.designatedHitterSlot)) return "none"
  const hitter = card.slots[card.designatedHitterSlot.value - 1]
  return hitter?.id === card.fielders[FieldingPosition.enums.Pitcher].id
    ? "pitcherAsHitter" : "separate"
}
