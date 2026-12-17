/**
 * Copies that keep a ledger's state fixed (review finding
 * mxpj4fk4-mj5dpp:F2): nothing reachable from a checked ledger, or from
 * what a read of it returns, can change what a later read returns. The
 * fold copies each entry it is given, so the caller's objects are never
 * part of its state, and every read hands out a fresh copy of what it
 * holds. The house lint bans `Object.freeze` in the core layers, so
 * copying is the way to keep the state fixed. The setup and event values
 * inside an entry stay the caller's, as they are: the fold never looks
 * inside them.
 */
import { Array as Arr, Match } from "effect"
import {
  EntryIdOrder,
  EntryKind,
  type Act,
  type Content,
  type Entry,
  type EntryId,
} from "../domain/ledger.ts"
import type { Version } from "./ledger-index.ts"

/** A copy of an identifier. */
export const copyId = (id: EntryId): EntryId => ({
  device: id.device,
  counter: id.counter,
})

/**
 * A copy of an entry in canonical form: its parents as a set, each once
 * and in the order of identifiers (coordinator ruling F3), so a repeated
 * or reordered parent never makes a different entry; and its act copied
 * down to the list of events.
 */
export const copyEntry = <S, E>(entry: Entry<S, E>): Entry<S, E> => ({
  id: copyId(entry.id),
  parents: Arr.map(Arr.dedupe(Arr.sort(entry.parents, EntryIdOrder)), copyId),
  act: copyAct(entry.act),
})

/** A copy of a setup version; the setup itself is the caller's. */
export const copySetupVersion = <S>(version: Version<S>): Version<S> => ({
  id: copyId(version.id),
  content: version.content,
})

/** A copy of a record version, down to its list of events. */
export const copyEventsVersion = <E>(
  version: Version<Arr.NonEmptyReadonlyArray<E>>,
): Version<Arr.NonEmptyReadonlyArray<E>> => ({
  id: copyId(version.id),
  content: Arr.copy(version.content),
})

/** A copy of an act and the identifiers and content it holds. */
const copyAct = <S, E>(act: Act<S, E>): Act<S, E> =>
  Match.valueTags(act, {
    [EntryKind.enums.Setup]: (found): Act<S, E> => ({
      _tag: EntryKind.enums.Setup,
      game: found.game,
      setup: found.setup,
    }),
    [EntryKind.enums.Record]: (found): Act<S, E> => ({
      _tag: EntryKind.enums.Record,
      anchor: copyId(found.anchor),
      events: Arr.copy(found.events),
    }),
    [EntryKind.enums.Correct]: (found): Act<S, E> => ({
      _tag: EntryKind.enums.Correct,
      target: copyId(found.target),
      replacement: copyContent(found.replacement),
    }),
    [EntryKind.enums.Retract]: (found): Act<S, E> => ({
      _tag: EntryKind.enums.Retract,
      target: copyId(found.target),
      cause: found.cause,
    }),
  })

/** A copy of a replacement, down to its list of events. */
const copyContent = <S, E>(content: Content<S, E>): Content<S, E> =>
  Match.valueTags(content, {
    [EntryKind.enums.Setup]: (found): Content<S, E> => ({
      _tag: EntryKind.enums.Setup,
      setup: found.setup,
    }),
    [EntryKind.enums.Record]: (found): Content<S, E> => ({
      _tag: EntryKind.enums.Record,
      events: Arr.copy(found.events),
    }),
  })
