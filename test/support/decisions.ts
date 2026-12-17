import { assert } from "@effect/vitest"
import { Result } from "effect"
import type {
  EncodedGameEvent, GameEvent,
} from "../../src/domain/events.ts"
import { RecordPlace } from "../../src/domain/decisions.ts"
import type { GameEntry } from "../../src/domain/game-ledger.ts"
import { EntryKind, type EventsContent } from "../../src/domain/ledger.ts"
import { decideRecord, decideStart } from "../../src/features/decide.ts"
import { foldLedger } from "../../src/features/fold.ts"
import { replay } from "../../src/features/replay.ts"
import { fixtureGame, ref } from "./ledger.ts"
import { setupOf, typed } from "./step.ts"
import { boxFourSetup } from "./worked/setup.ts"

/** The original scorer's device in the worked ledgers (section 13). */
export const A = ref("1@A").device
/** The next scorer's device in the worked ledgers (section 13). */
export const B = ref("1@B").device
/** The place for an append (design section 5.4). */
export const end: RecordPlace = { _tag: RecordPlace.enums.End }
/** The place immediately before the written identifier (section 6.7). */
export const before = (id: string): RecordPlace =>
  ({ _tag: RecordPlace.enums.Before, entry: ref(id) })
/** The place immediately after the written identifier (section 6.7). */
export const afterEntry = (id: string): RecordPlace =>
  ({ _tag: RecordPlace.enums.After, entry: ref(id) })

/** Read the result of an act expected to succeed (design section 8.10). */
export const success = <A, E>(result: Result.Result<A, E>): A =>
  Result.match(result, {
    onSuccess: (value) => value,
    onFailure: (why) => assert.fail(JSON.stringify(why)),
  })

/** Start the game from the box-four lineup cards (design section 13.1). */
export const opened = (game = fixtureGame) =>
  success(decideStart(A, game, setupOf(boxFourSetup)))

/** Build a nonempty event version from fixture events (design section 5.3). */
export const replacement = (
  first: EncodedGameEvent, ...rest: ReadonlyArray<EncodedGameEvent>
): EventsContent<GameEvent> => ({
  _tag: EntryKind.enums.Record,
  events: [typed(first), ...rest.map(typed)],
})

/** Record one or more encoded events at the end (design section 5.4). */
export const append = (
  ledger: Iterable<GameEntry>,
  first: EncodedGameEvent,
  ...rest: ReadonlyArray<EncodedGameEvent>
) => decideRecord(ledger, A, { ...replacement(first, ...rest), place: end })

/** Fold and replay a fixture ledger (design sections 6 and 8.7). */
export const replayOf = (ledger: Iterable<GameEntry>) =>
  replay(success(foldLedger(ledger)))
