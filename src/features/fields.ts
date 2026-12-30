/**
 * Reading the fields of an act without looking at its content: its kind,
 * its anchor, its target and whether its writer's computer may undo it.
 * The fold never looks inside a setup or an event.
 */
import { Match, Option } from "effect"
import {
  EntryKind,
  RetractionCause,
  type Act,
  type EntryId,
  type RetractAct,
  type SetupAct,
} from "../domain/ledger.ts"

/** The kind of an act, one of {@link EntryKind} (design section 5.3). */
export const kindOf = <S, E>(act: Act<S, E>): EntryKind =>
  Match.valueTags(act, {
    [EntryKind.enums.Setup]: () => EntryKind.enums.Setup,
    [EntryKind.enums.Record]: () => EntryKind.enums.Record,
    [EntryKind.enums.Correct]: () => EntryKind.enums.Correct,
    [EntryKind.enums.Retract]: () => EntryKind.enums.Retract,
  })

/** The anchor of a `record` act; none for the other three kinds. */
export const anchorOf = <S, E>(act: Act<S, E>): Option.Option<EntryId> =>
  Match.valueTags(act, {
    [EntryKind.enums.Setup]: () => Option.none(),
    [EntryKind.enums.Record]: (found) => Option.some(found.anchor),
    [EntryKind.enums.Correct]: () => Option.none(),
    [EntryKind.enums.Retract]: () => Option.none(),
  })

/** The target of a `correct` or `retract` act; none otherwise. */
export const targetOf = <S, E>(act: Act<S, E>): Option.Option<EntryId> =>
  Match.valueTags(act, {
    [EntryKind.enums.Setup]: () => Option.none(),
    [EntryKind.enums.Record]: () => Option.none(),
    [EntryKind.enums.Correct]: (found) => Option.some(found.target),
    [EntryKind.enums.Retract]: (found) => Option.some(found.target),
  })

/** The `retract` act itself, when `act` is one. */
export const retractionOf = <S, E>(
  act: Act<S, E>,
): Option.Option<RetractAct> =>
  Match.valueTags(act, {
    [EntryKind.enums.Setup]: () => Option.none(),
    [EntryKind.enums.Record]: () => Option.none(),
    [EntryKind.enums.Correct]: () => Option.none(),
    [EntryKind.enums.Retract]: (found) => Option.some(found),
  })

/** The original setup act (section 5.2), or none for the other kinds. */
export const setupOf = <S, E>(
  act: Act<S, E>,
): Option.Option<SetupAct<S>> =>
  Match.valueTags(act, {
    [EntryKind.enums.Setup]: Option.some,
    [EntryKind.enums.Record]: () => Option.none(),
    [EntryKind.enums.Correct]: () => Option.none(),
    [EntryKind.enums.Retract]: () => Option.none(),
  })

/** Whether a retraction was written by undo (design section 6.5). */
const isUndoCause = (act: RetractAct): boolean =>
  act.cause === RetractionCause.enums.Undo

/** Whether an act is an undo: a `retract` with cause `undo` (6.5). */
export const isUndo = <S, E>(act: Act<S, E>): boolean =>
  Option.exists(retractionOf(act), isUndoCause)

/**
 * Whether the writer's computer may undo the act: a `record`, a `correct`,
 * or a `retract` with cause `scorer`. Setup and undo entries are ineligible
 * (design section 6.5).
 */
export const isUndoable = <S, E>(act: Act<S, E>): boolean =>
  kindOf(act) !== EntryKind.enums.Setup && !isUndo(act)
