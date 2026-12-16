/**
 * Reading the fields of an act without looking at its content: its kind,
 * its anchor, its target and whether its writer may undo it. The fold
 * never looks inside a setup or an event.
 */
import { Match, Option } from "effect"
import {
  EntryKinds,
  RetractionCauses,
  type Act,
  type EntryId,
  type EntryKind,
  type RetractAct,
} from "../domain/ledger.ts"

/** The kind of an act, one of {@link EntryKinds} (design section 5.3). */
export const kindOf = <S, E>(act: Act<S, E>): EntryKind =>
  Match.valueTags(act, {
    [EntryKinds.Setup]: () => EntryKinds.Setup,
    [EntryKinds.Record]: () => EntryKinds.Record,
    [EntryKinds.Correct]: () => EntryKinds.Correct,
    [EntryKinds.Retract]: () => EntryKinds.Retract,
  })

/** The anchor of a `record` act; none for the other three kinds. */
export const anchorOf = <S, E>(act: Act<S, E>): Option.Option<EntryId> =>
  Match.valueTags(act, {
    [EntryKinds.Setup]: () => Option.none(),
    [EntryKinds.Record]: (found) => Option.some(found.anchor),
    [EntryKinds.Correct]: () => Option.none(),
    [EntryKinds.Retract]: () => Option.none(),
  })

/** The target of a `correct` or `retract` act; none otherwise. */
export const targetOf = <S, E>(act: Act<S, E>): Option.Option<EntryId> =>
  Match.valueTags(act, {
    [EntryKinds.Setup]: () => Option.none(),
    [EntryKinds.Record]: () => Option.none(),
    [EntryKinds.Correct]: (found) => Option.some(found.target),
    [EntryKinds.Retract]: (found) => Option.some(found.target),
  })

/** The `retract` act itself, when `act` is one. */
export const retractionOf = <S, E>(
  act: Act<S, E>,
): Option.Option<RetractAct> =>
  Match.valueTags(act, {
    [EntryKinds.Setup]: () => Option.none(),
    [EntryKinds.Record]: () => Option.none(),
    [EntryKinds.Correct]: () => Option.none(),
    [EntryKinds.Retract]: (found) => Option.some(found),
  })

/** The setup a `setup` act holds; none for the other kinds. */
export const setupOf = <S, E>(act: Act<S, E>): Option.Option<S> =>
  Match.valueTags(act, {
    [EntryKinds.Setup]: (found) => Option.some(found.setup),
    [EntryKinds.Record]: () => Option.none(),
    [EntryKinds.Correct]: () => Option.none(),
    [EntryKinds.Retract]: () => Option.none(),
  })

/** Whether a retraction was written by undo (design section 6.5). */
const isUndoCause = (act: RetractAct): boolean =>
  act.cause === RetractionCauses.Undo

/** Whether an act is an undo: a `retract` with cause `undo` (6.5). */
export const isUndo = <S, E>(act: Act<S, E>): boolean =>
  Option.exists(retractionOf(act), isUndoCause)

/**
 * Whether an act is one its writer may undo: a `record`, a `correct`, or
 * a `retract` with cause `scorer`. Undo entries and the setup are not
 * (design section 6.5).
 */
export const isUndoable = <S, E>(act: Act<S, E>): boolean =>
  kindOf(act) !== EntryKinds.Setup && !isUndo(act)
