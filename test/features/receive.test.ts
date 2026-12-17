import { expect, it } from "@effect/vitest"
import { Predicate, Result } from "effect"
import { GameId, Team } from "../../src/domain/game.ts"
import {
  decodeGameEntry, type EncodedGameEntry, type GameEntry,
} from "../../src/domain/game-ledger.ts"
import { EntryKind, ReferenceRole } from "../../src/domain/ledger.ts"
import { ReplayResult } from "../../src/domain/replay.ts"
import { decideCorrect, decideRecord } from "../../src/features/decide.ts"
import {
  foldLedger, Fork, IdentifierConflict, MissingParent, MissingReference,
  SetupMissing,
} from "../../src/features/fold.ts"
import {
  DifferentGames, LedgersDoNotJoin, LocalDoesNotFold, ReceivedDoesNotFold,
  receive,
} from "../../src/features/receive.ts"
import { replay } from "../../src/features/replay.ts"
import { B, append, end, opened, success } from "../support/decisions.ts"
import { recordEntry, setupEntry } from "../support/encoded.ts"
import { fixtureGame, ref } from "../support/ledger.ts"
import { ball, comment } from "../support/plays.ts"
import { setupOf } from "../support/step.ts"
import { expectWorkedReplay, writeWorked } from "../support/worked-decisions.ts"
import { foulOnB, handedOff, onDeviceA } from
  "../support/worked/section-13-3.ts"
import { boxFourSetup } from "../support/worked/setup.ts"

const otherGame = GameId.make("other-game")
const root = opened().entry
const otherRoot = opened(otherGame).entry
const older = [root]
const newer = [...older, success(append(older, ball)).entry]

const readEntry = (entry: EncodedGameEntry) => success(decodeGameEntry(entry))

it.each([
  ["without a play in the incoming ledger", [otherRoot]],
  ["with plays in both ledgers", [
    otherRoot, success(append([otherRoot], comment("other game"))).entry,
  ]],
] satisfies ReadonlyArray<readonly [string, ReadonlyArray<GameEntry>]>)(
  "distinguishes games begun on one device %s",
  (_label, other) => {
    expect(otherRoot.id).toEqual(root.id)
    expect(receive(newer, other)).toEqual(Result.fail(new DifferentGames({
      local: fixtureGame, received: otherGame,
    })))
  },
)

it("keeps game identity while the corrected setup and version take effect",
  () => {
    const home = Team.enums.HomeTeam
    const changed = setupOf({
      ...boxFourSetup,
      teams: {
        ...boxFourSetup.teams,
        [home]: { ...boxFourSetup.teams[home], name: "Changed name" },
      },
    })
    const { entry } = success(decideCorrect(older, B, root.id, {
      _tag: EntryKind.enums.Setup, setup: changed,
    }))
    const corrected = [root, entry]
    const joined = success(receive(older, corrected))
    expect(joined.setup).toEqual({
      game: fixtureGame, entry: root.id, version: ref("2@B"), setup: changed,
      versions: [root.id, ref("2@B")],
    })
    expect(joined.entries).toEqual(corrected)
    expect(receive(corrected, older)).toEqual(Result.succeed(joined))
  })

it("joins older, newer, and repeated copies to the whole newer game", () => {
  const expected = foldLedger(newer)
  expect(receive(older, newer)).toEqual(expected)
  expect(receive(newer, older)).toEqual(expected)
  expect(receive(newer, newer)).toEqual(expected)
  const repeated = [...newer].reverse().concat(newer)
  expect(receive(repeated, newer)).toEqual(expected)
  expect(receive(newer, repeated)).toEqual(expected)
})

it("takes the whole received game when local is empty", () => {
  expect(receive([], newer)).toEqual(foldLedger(newer))
})

it("refuses empty received ledgers, even when local is empty", () => {
  const expected = Result.fail(new ReceivedDoesNotFold({
    refusals: [new SetupMissing()],
  }))
  expect(receive(newer, [])).toEqual(expected)
  expect(receive([], [])).toEqual(expected)
})

it("reports the identifier conflict and fork in canonical order", () => {
  const left = [
    root,
    readEntry(recordEntry("2@A", "1@A", "1@A", ball)),
    readEntry(recordEntry("3@A", "2@A", "2@A", ball)),
  ]
  const right = [
    root,
    readEntry(recordEntry("2@B", "1@A", "1@A", ball)),
    readEntry(recordEntry("3@A", "2@B", "2@B", ball)),
  ]
  expect(Result.isSuccess(foldLedger(left))).toBe(true)
  expect(Result.isSuccess(foldLedger(right))).toBe(true)
  expect(receive(left, right)).toEqual(Result.fail(new LedgersDoNotJoin({
    refusals: [
      new IdentifierConflict({ id: ref("3@A") }),
      new Fork({ parent: root.id, children: [ref("2@A"), ref("2@B")] }),
    ],
  })))
})

const missingAnchor = readEntry(recordEntry("3@A", "1@A", "2@A", ball))
const anchorRefusal = new MissingReference({
  entry: missingAnchor.id, role: ReferenceRole.enums.Anchor,
  missing: ref("2@A"),
})
const brokenOther = [otherRoot, missingAnchor]

const parentless = {
  ...readEntry(recordEntry("2@A", "1@A", "1@A", ball)), parents: [],
}
const brokenLocal = [root, parentless]
const parentRefusal = new MissingParent({ entry: parentless.id })

it("reports the received diagnostic before comparing game identifiers", () => {
  expect(receive(newer, brokenOther)).toEqual(
    Result.fail(new ReceivedDoesNotFold({ refusals: [anchorRefusal] })),
  )
})

it("reports the local diagnostic before comparing game identifiers", () => {
  expect(receive(brokenLocal, [otherRoot])).toEqual(
    Result.fail(new LocalDoesNotFold({ refusals: [parentRefusal] })),
  )
})

it("reports the received diagnostic when both ledgers have faults", () => {
  expect(receive(brokenLocal, brokenOther)).toEqual(
    Result.fail(new ReceivedDoesNotFold({ refusals: [anchorRefusal] })),
  )
})

it("refuses a local ledger missing a parent held by the received copy", () => {
  const orphan = readEntry(recordEntry("3@A", "2@A", "1@A", ball))
  const complete = [...newer, orphan]
  expect(Result.isSuccess(foldLedger(complete))).toBe(true)
  expect(receive([root, orphan], complete)).toEqual(
    Result.fail(new LocalDoesNotFold({ refusals: [
      new MissingReference({
        entry: orphan.id, role: ReferenceRole.enums.Parent, missing: ref("2@A"),
      }),
    ] })),
  )
})

it("receives a game whose setup is refused during replay", () => {
  const home = Team.enums.HomeTeam
  const card = boxFourSetup.lineups[home]
  const [first, , ...rest] = card.slots
  const bad = readEntry(setupEntry("1@A", {
    ...boxFourSetup,
    lineups: {
      ...boxFourSetup.lineups,
      [home]: { ...card, slots: [first, first, ...rest] },
    },
  }))
  const incoming = [bad, readEntry(recordEntry("2@A", "1@A", "1@A", ball))]
  const expected = foldLedger(incoming)
  for (const local of [[], [bad]]) {
    const joined = receive(local, incoming)
    expect(joined).toEqual(expected)
    expect(replay(success(joined))).toMatchObject({
      _tag: ReplayResult.enums.SetupRefused,
    })
  }
})

it("hands off the paused plate appearance and receives B's entries", () => {
  const local = writeWorked(onDeviceA, {}, true)
  const paused = success(receive([], local))
  expect(paused.entries).toEqual(onDeviceA.map(readEntry))
  expectWorkedReplay(onDeviceA, replay(paused))

  const prefix = writeOnB(paused.entries, foulOnB)
  const afterFoul = replay(success(foldLedger(prefix)))
  expectWorkedReplay(handedOff.slice(0, 6), afterFoul)
  const single = handedOff.at(-1)
  if (!single) return expect.unreachable("missing single")
  const continued = writeOnB(prefix, single)
  const returned = success(receive(local, continued))
  expect(returned.entries).toEqual(handedOff.map(readEntry))
  expectWorkedReplay(handedOff, replay(returned))
})

const writeOnB = (
  entries: ReadonlyArray<GameEntry>, encoded: EncodedGameEntry,
) => {
  const expected = readEntry(encoded)
  const { act } = expected
  if (!Predicate.isTagged(EntryKind.enums.Record)(act)) {
    return expect.unreachable("expected a record fixture")
  }
  const written = success(decideRecord(entries, B, { place: end,
    events: act.events }))
  expect(written.entry).toEqual(expected)
  return [...entries, written.entry]
}

it("uses each iterator once, received first, even for arrays", () => {
  const reads: Array<string> = []
  const once = (name: string, entries: ReadonlyArray<GameEntry>) => ({
    [Symbol.iterator]: () => {
      const fresh = !reads.includes(name)
      reads.push(name)
      return (fresh ? entries : [])[Symbol.iterator]()
    },
  })
  expect(receive(once("local", older), once("received", newer)))
    .toEqual(foldLedger(newer))
  expect(reads).toEqual(["received", "local"])
  const localArray = Object.assign([], once("local array", newer))
  const receivedArray = Object.assign(
    [otherRoot], once("received array", older),
  )
  expect(receive(localArray, receivedArray)).toEqual(foldLedger(newer))
  expect(reads).toEqual(["received", "local", "received array", "local array"])
  reads.length = 0
  expect(receive(once("unread", older), once("empty", []))).toEqual(
    Result.fail(new ReceivedDoesNotFold({ refusals: [new SetupMissing()] })),
  )
  expect(reads).toEqual(["empty"])
})
