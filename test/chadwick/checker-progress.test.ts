import { assert, expect, it } from "@effect/vitest"
import { HashMap, Option, Result } from "effect"
import { Counter } from "../../src/domain/ledger.ts"
import type { GameState } from "../../src/domain/state.ts"
import { checkGame } from "../../tools/chadwick/game.ts"
import { foldCheckedGame } from "../../tools/chadwick/game-records.ts"
import { matchedPlay } from "../../tools/chadwick/input.ts"
import { applyPitches, applyPlay } from "../../tools/chadwick/play.ts"
import { applyEvent, foldReplay, previewEvent } from
  "../../tools/chadwick/replay.ts"
import { checkFileWithReplays } from "../../tools/chadwick/report.ts"
import { recordsOf } from "./export-fixtures.ts"
import { csv, row, setupText } from "./fixtures.ts"
import { fixture } from "./game-fixture.ts"
import { withRunners } from "./text-fixtures.ts"

const countOf = (state: GameState | undefined) => state?.plateAppearance.count
const firstAppearance = { sequence: "" }
const countRow = row({ EVENT_CD: "2", COUNT_TX: "00" })
const eventFile = (...plays: ReadonlyArray<string>) =>
  [setupText(), ...plays].join("\n")

it("applies and folds the first four balls of a refused pitch sequence", () => {
  const { replay } = withRunners([], 0)
  const pitched = applyPitches(replay, firstAppearance, "BBBBB")
  const kind = "stepRefused:PitchAfterPlateAppearanceEnded"
  expect(pitched.problem).toEqual(Option.some({
    kind, state: pitched.replay.state,
  }))
  expect(pitched.replay.events).toHaveLength(4)
  expect(countOf(pitched.replay.state))
    .toEqual(Option.some({ balls: 4, strikes: 0 }))
  expect(pitched.cursor.sequence).toBe("")
  expect(pitched.tally).toEqual({
    "read:pitchExtension": 1, "read:pitchItem:B": 5,
  })

  const game = recordsOf(eventFile("play,1,0,v1,??,BBBBB,NP"))
  const checked = checkGame(game, [], 2023)
  expect(checked.result.kind).toBe(kind)
  expect(countOf(checked.result.derived))
    .toEqual(Option.some({ balls: 4, strikes: 0 }))
  const played = Option.getOrUndefined(checked.replay)
  expect(played?.folded?.events).toHaveLength(4)
})

it("reports the earlier count for a repeated terminal sequence", () => {
  const { replay } = withRunners([], 0)
  const first = applyPitches(replay, firstAppearance, "BC")
  const next = applyPitches(first.replay, first.cursor, "BC", countRow)
  const problem = Option.getOrUndefined(next.problem)
  expect(problem?.kind).toBe("differs:count")
  expect(countOf(problem?.state))
    .toEqual(Option.some({ balls: 1, strikes: 0 }))
  expect(countOf(next.replay.state))
    .toEqual(Option.some({ balls: 1, strikes: 1 }))
  const text = eventFile("play,1,0,v1,??,BC,NP", "play,1,0,v1,00,BC,8")
  const rows = [{ ...countRow, PITCH_SEQ_TX: "BC" }]
  const { result } = checkGame(recordsOf(text), rows, 2023)
  expect(result.kind).toBe("differs:count")
  expect(countOf(result.derived))
    .toEqual(Option.some({ balls: 1, strikes: 0 }))
})

it("compares count before the last new pitch and retains the first two", () => {
  const { replay } = withRunners([], 0)
  const pitched = applyPitches(replay, firstAppearance, "BCX", countRow)
  expect(pitched.replay.events).toHaveLength(2)
  expect(countOf(pitched.replay.state))
    .toEqual(Option.some({ balls: 1, strikes: 1 }))
  expect(pitched.problem).toEqual(Option.some({
    kind: "differs:count", state: pitched.replay.state,
  }))
})

it("preserves every field of inputs to preview, apply, fold and pitch steps",
  () => {
    const game = recordsOf(eventFile("play,1,0,v1,00,X,S"))
    const rows = [row({ EVENT_CD: "20", COUNT_TX: "00", PITCH_SEQ_TX: "X",
      BAT_DEST_ID: "1" })]
    const { replay } = checkGame(game, rows, 2023)
    assert(Option.isSome(replay))
    const original = replay.value
    expect(original.events).toHaveLength(2)
    expect(HashMap.has(original.originals, 1)).toBe(true)
    expect(original.folded).toBeDefined()
    const earlier = { ...original, events: [...original.events],
      originals: HashMap.fromIterable(HashMap.toEntries(original.originals)) }
    const pitched = applyPitches(original, firstAppearance, "B")
    const event = pitched.replay.events.at(-1)
    assert(event !== undefined)
    const preview = previewEvent(original, event)
    expect(preview).toEqual(Result.succeed(pitched.replay.state))
    const applied = applyEvent(original, event)
    expect(applied).toEqual(Result.succeed(pitched.replay))
    expect(original).toEqual(earlier)
    expect(pitched.replay.folded).toBeUndefined()
    const beforeFold = { ...pitched.replay, events: [...pitched.replay.events] }
    const folded = foldReplay(pitched.replay)
    expect(folded.replay.folded).toBeDefined()
    expect(pitched.replay).toEqual(beforeFold)
    expect(firstAppearance).toEqual({ sequence: "" })
    expect(pitched.cursor.sequence).toBe("B")
  })

it("retains the refused play's readings and counts in encounter order", () => {
  const game = recordsOf(eventFile("play,1,0,v1,00,X,S", "play,1,0,v2,00,X,8",
    "play,1,0,v3,00,X,HR"))
  const rows = [row({ EVENT_CD: "20", BAT_DEST_ID: "1", PITCH_SEQ_TX: "X" }),
    row({ EVENT_ID: "2", BAT_ID: "v2", BASE1_RUN_ID: "v1", RUN1_DEST_ID: "0",
      BAT_DEST_ID: "7", PITCH_SEQ_TX: "X" }),
    row({ EVENT_ID: "3", EVENT_CD: "23", BAT_ID: "v3" })]
  const { result } = checkGame(game, rows, 2023)
  expect(result.kind).toBe("rowNotTranslated:destination:7")
  expect(result.uses).toEqual([
    "2/24 forceRemovedAtOutFalse=1, readFallback:location=2, " +
      "runnerOutAtNextBase=1",
  ])
  expect(result.counts).toMatchObject({
    "rowNotTranslated:destination:7": 1,
    "read:eventCode:2": 1, "read:pitchItem:X": 2,
    forceRemovedAtOutFalse: 1, "readFallback:location": 2,
    runnerOutAtNextBase: 1,
  })
  expect(result.counts).not.toHaveProperty("read:eventCode:23")
})

it("shows the next unexamined row and counts headers beyond a record failure",
  () => {
    const { events, rows } = fixture()
    const game = recordsOf(events.replace("play,1,0,v2,??,,8",
      "play,1,0,v2,??,,8\nsub,nobody\ninfo,afterstop,yes\ndata,er,x,1"))
    const { result } = checkGame(game, rows, 2023)
    expect(result).toMatchObject({
      kind: "recordNotRead:eventDecode", eventId: 3, lineNumber: 27,
      text: "sub,nobody", unexamined: 29, stated: rows[2],
      counts: { "skip:info:afterstop": 1, "skip:data": 1 },
    })
  })

it("previews the replay with the current runner row's pitch", () => {
  const { replay, cursor, before } = withRunners([1], 0)
  const played = applyPlay(replay, cursor, { ...before, EVENT_CD: "5",
    PITCH_SEQ_TX: "B", COUNT_TX: "10", RUN1_DEST_ID: "3", WP_FL: "T",
  }, "DI.1-3(WP)")
  expect(played.tally["read:advanceCause:WP"]).toBe(1)
  expect(played.tally.advanceCauseKept).toBeUndefined()
  expect(played.problem).toEqual(Option.none())
})

it("returns the folded game and original plays at their event indexes", () => {
  const { events, rows } = fixture()
  const game = recordsOf(events)
  const { replay } = checkGame(game, rows, 2023)
  assert(Option.isSome(replay))
  expect(replay.value.folded?.events).toHaveLength(35)
  expect(replay.value.events).toHaveLength(35)
  const plays = game.records.filter(matchedPlay)
  const originals = HashMap.toEntries(replay.value.originals)
    .sort(([left], [right]) => left - right)
  expect(originals).toEqual(plays.map((record, index) =>
    [index + 3, { record, row: rows[index] }]))
})

it.each(["agrees", "rowNotTranslated:eventCode:99"])(
  "counts a refused fold after %s", (kind) => {
    const { replay: initial } = withRunners([], 0)
    const { replay } = foldReplay(initial)
    const missing = { ...replay.root.id, counter: Counter.make(99) }
    const broken = { ...replay, root: { ...replay.root, parents: [missing] } }
    const folded = foldReplay(broken)
    assert(Option.isSome(folded.refusal))
    const detail = folded.refusal.value.detail
    const tally = kind === "agrees" ? {} : { [kind]: 1 }
    const checked = foldCheckedGame({ replay: broken, kind, tally })
    const expected = kind === "agrees" ? "stepRefused:" + detail : kind
    expect(checked.kind).toBe(expected)
    expect(checked.tally).toEqual({ ...tally, ["fold:" + detail]: 1 })
    expect(checked.replay.folded).toBeUndefined()
  })

it.each([
  { later: "returns a replay", suffix: "", balls: 1, strikes: 1, events: 2 },
  { later: "is refused for its rows", suffix: "\nplay,1,0,v1,00,BC,8",
    balls: 0, strikes: 0, events: 3 },
])("keeps the export replay when a duplicate $later", (item) => {
  const earlier = eventFile("play,1,0,v1,??,B,NP", "play,1,0,v1,10,BX,8")
  const later = eventFile("play,1,0,v1,??,BC,NP") + item.suffix
  const events = [earlier, later].join("\n")
  const first = row({ COUNT_TX: "10", PITCH_SEQ_TX: "BX" })
  const checked = checkFileWithReplays(events, csv([first]), 2023)
  expect(checked.results.map(({ kind }) => kind))
    .toEqual(["differs:gameFinished", "rowsDoNotMatch"])
  const replay = HashMap.get(checked.replays, "TEST2023001")
  assert(Option.isSome(replay))
  expect(countOf(replay.value.state))
    .toEqual(Option.some({ balls: item.balls, strikes: item.strikes }))
  expect(replay.value.folded?.events).toHaveLength(item.events)
})
