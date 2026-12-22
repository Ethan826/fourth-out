import { expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import {
  IllegalLineupReason, Team, type EncodedGameSetup,
} from "../../src/domain/game.ts"
import { decodeGameEntry } from "../../src/domain/game-ledger.ts"
import { EntryKind, ReferenceRole } from "../../src/domain/ledger.ts"
import { ReplayOutcome, ReplayResult } from "../../src/domain/replay.ts"
import {
  CounterExhausted, EntryNotInLedger, LedgerDoesNotFold,
  RecordAfterSetupRefused,
  decideCorrect, decideRecord, decideRetract, decideStart, decideUndo,
} from "../../src/features/decide.ts"
import {
  AnchorNotEvent, Fork, MissingReference, ReplacementKindMismatch,
  TargetKindMismatch,
} from "../../src/features/fold.ts"
import {
  StateOfRefusedSetup, currentState, stateAt,
} from "../../src/features/replay.ts"
import {
  AssertedBatterMismatch, IllegalLineup,
} from "../../src/features/step.ts"
import {
  A, B, append, before, opened, replayOf, replacement, success,
} from "../support/decisions.ts"
import { recordEntry, setupEntry } from "../support/encoded.ts"
import { decoded } from "../support/issues.ts"
import { fixtureGame, ref } from "../support/ledger.ts"
import { ball, strikeout } from "../support/plays.ts"
import {
  applied, at, eventRef, playerId, setupOf, startOf,
} from "../support/step.ts"
import { boxFour } from "../support/worked/section-13-1.ts"
import { boxFourSetup } from "../support/worked/setup.ts"

const raw = (input: unknown) => decoded(decodeGameEntry(input))
const setup = setupOf(boxFourSetup)
const H = Team.enums.HomeTeam
const homeCard = boxFourSetup.lineups[H]
const [leadoff, , ...rest] = homeCard.slots
const badSetup: EncodedGameSetup = {
  ...boxFourSetup,
  lineups: {
    ...boxFourSetup.lineups,
    [H]: { ...homeCard, slots: [leadoff, leadoff, ...rest] },
  },
}
const legalReplacement = { _tag: EntryKind.enums.Setup, setup }
const illegalReplacement = {
  _tag: EntryKind.enums.Setup, setup: setupOf(badSetup),
}
const setupId = ref("1@A")
const lineupError = (version = setupId) => new IllegalLineup({
  setup: setupId, version, team: H,
  reason: IllegalLineupReason.enums.DuplicateBatter,
})

it("accepts a legal setup correction that breaks a later play", () => {
  const root = opened().entry
  const first = success(append([root], strikeout("d1"))).entry
  const second = success(append([root, first], strikeout("d2"))).entry
  const last = success(append([root, first, second], strikeout("d3"))).entry
  const visitors = Team.enums.VisitingTeam
  const card = boxFourSetup.lineups[visitors]
  const [lead, next, third, ...tail] = card.slots
  const changedCard: EncodedGameSetup = {
    ...boxFourSetup,
    lineups: {
      ...boxFourSetup.lineups,
      [visitors]: { ...card, slots: [lead, third, next, ...tail] },
    },
  }
  const reordered = setupOf(changedCard)
  const written = success(decideCorrect([root, first, second, last], B,
    root.id, { ...legalReplacement, setup: reordered }))
  const refused = eventRef("3@A#0")
  expect(written.entry.act).toEqual({
    target: root.id,
    _tag: EntryKind.enums.Correct,
    replacement: { ...legalReplacement, setup: reordered },
  })
  const initial = startOf(changedCard)
  const leadoff = at("2@A#0", strikeout("d1"))
  expect(written.replay).toEqual({
    _tag: ReplayResult.enums.Replayed,
    initial,
    rows: [
      { _tag: ReplayOutcome.enums.Applied, event: leadoff.ref, before: initial,
        ...applied(initial, leadoff) },
      { _tag: ReplayOutcome.enums.Refused, event: refused,
        inconsistency: new AssertedBatterMismatch({
          event: refused, stated: playerId("d2"), expected: playerId("d3"),
        }) },
      { _tag: ReplayOutcome.enums.AfterError, event: eventRef("4@A#0"),
        refused },
    ],
    divergences: [],
  })
})

it("prioritizes the complete fold diagnostic over counter and target checks",
  () => {
    const max = `${String(Number.MAX_SAFE_INTEGER)}@B`
    const branches = [
      raw(recordEntry("2@A", "1@A", "1@A", ball)),
      raw(recordEntry(max, "1@A", "70@B", ball)),
    ]
    const [first, second] = branches
    if (!first || !second) return expect.unreachable("missing branches")
    const root = opened().entry
    const named = ref("80@A")
    const broken = [second, root, first, second]
    const missing = new MissingReference({
      entry: second.id, role: ReferenceRole.enums.Anchor,
      missing: ref("70@B"),
    })
    const fork = new Fork({ parent: root.id, children: [first.id, second.id] })
    expect(decideRetract(broken, A, named)).toEqual(
      Result.fail(new LedgerDoesNotFold({ refusals: [missing, fork] })),
    )
    const valid = [raw(setupEntry(max, boxFourSetup))]
    expect(decideRetract(valid, A, named)).toEqual(Result.fail(
      new CounterExhausted({ highest: ref(max).counter }),
    ))
    expect(decideRetract([root], A, named)).toEqual(Result.fail(
      new EntryNotInLedger({ named }),
    ))
  })

it("exposes no state for a refused setup, even from a refused correction",
  () => {
    const records = boxFour.slice(1, 7).map(raw)
    const root = opened().entry
    const badRoot = raw(setupEntry("1@A", badSetup))
    const version = ref("8@A")
    const badCorrection = raw({
      id: version, parents: [ref("7@A")],
      act: { _tag: EntryKind.enums.Correct, target: root.id,
        replacement: { _tag: EntryKind.enums.Setup, setup: badSetup } },
    })
    const examples = [
      { ledger: [badRoot], events: [], version: root.id },
      { ledger: [badRoot, ...records], events: records, version: root.id },
      { ledger: [root, ...records, badCorrection], events: records, version },
    ]
    expect(decideStart(A, fixtureGame, illegalReplacement.setup)).toEqual(
      Result.fail(lineupError()),
    )
    expect(decideCorrect([root, ...records], A, root.id, illegalReplacement))
      .toEqual(Result.fail(lineupError(version)))
    for (const example of examples) {
      const { ledger, events, version } = example
      const refs = events.map(({ id }) => ({ entry: id, version: id, item: 0 }))
      const played = replayOf(ledger)
      expect(played).toEqual({
        _tag: ReplayResult.enums.SetupRefused,
        refusal: lineupError(version), events: refs,
      })
      const noState = Result.fail(new StateOfRefusedSetup({
        setup: root.id, version,
      }))
      expect(currentState(played)).toEqual(noState)
      for (const after of [Option.none(), ...refs.map(Option.some)]) {
        expect(stateAt(played, after)).toEqual(noState)
      }
      const noRecord = Result.fail(new RecordAfterSetupRefused({
        setup: root.id, version,
      }))
      expect(append(ledger, ball)).toEqual(noRecord)
      if (events.length > 0) {
        expect(decideCorrect(ledger, B, ref("2@A"), replacement(ball)))
          .toEqual(noRecord)
      }
      const repaired = success(decideCorrect(
        ledger, B, root.id, legalReplacement,
      ))
      expect(repaired.entry.act).toMatchObject({ target: version })
      expect(repaired.replay).toMatchObject({
        rows: events.map(() => ({ _tag: ReplayOutcome.enums.Applied })),
      })
    }
    expect(success(decideUndo([root, ...records, badCorrection], A)).replay)
      .toEqual(replayOf([root, ...records]))
  })

it("uses the first named-entry or fold refusal before checking the setup",
  () => {
    const root = raw(setupEntry("1@A", badSetup))
    const pitch = raw(recordEntry("2@A", "1@A", "1@A", ball))
    const ledger = [root, pitch]
    const named = ref("90@B")
    const entry = ref("3@B")
    expect(decideCorrect(ledger, B, named, illegalReplacement))
      .toEqual(Result.fail(new EntryNotInLedger({ named })))
    expect(decideRecord(ledger, B, {
      ...replacement(ball), place: before("1@A"),
    })).toEqual(Result.fail(new AnchorNotEvent({ entry, anchor: root.id })))
    expect(decideCorrect(ledger, B, root.id, replacement(ball)))
      .toEqual(Result.fail(new ReplacementKindMismatch({
        entry, target: root.id,
      })))
    expect(decideCorrect(ledger, B, pitch.id, illegalReplacement))
      .toEqual(Result.fail(new ReplacementKindMismatch({
        entry, target: pitch.id,
      })))
    const retraction = success(decideRetract(ledger, A, pitch.id)).entry
    const restored = success(decideRetract(
      [...ledger, retraction], A, retraction.id,
    )).entry
    const restoredLedger = [...ledger, retraction, restored]
    expect(decideCorrect(restoredLedger, B, retraction.id, replacement(ball)))
      .toEqual(Result.fail(new TargetKindMismatch({
        entry: ref("5@B"), target: retraction.id,
      })))
  })
