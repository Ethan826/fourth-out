import { Array as Arr, Option, Predicate, Schema } from "effect"
import type { Base } from "../domain/bases.ts"
import { ClickButton } from "../domain/click-button.ts"
import {
  ClickEntryKind, ClickResultKind, type ClickAnswers, type ClickEntry,
  type PlayClick,
} from "../domain/click-play.ts"
import {
  LikelyOutCount, PlayButton, likelyRowAt, type LikelyResults,
} from "../domain/likely-results.ts"
import type { GameState } from "../domain/state.ts"
import { actFor } from "./click-act.ts"
import { runnerKindOf } from "./click-parts.ts"
import type { ClickIdentity } from "./click-play.ts"
import { baseOrder } from "./places.ts"

/** No answers supplied to a click trial. */
export const noAnswers: ClickAnswers = {
  shortCount: Option.none(), mainError: Option.none(), byOrigin: Option.none(),
  umpireCount: Option.none(),
}
const isTableButton = Schema.is(PlayButton)
const isLikelyOutCount = Schema.is(LikelyOutCount)
const kind = ClickResultKind.enums

/** Check a menu entry through the same path as a click with no answers. */
export const trialAt = (
  state: GameState, click: PlayClick, identity: ClickIdentity,
) => (entry: ClickEntry) => actFor(state, click, entry, noAnswers, identity)

/**
 * Extract the misfit or refusal. Entries that still ask a question stay usable.
 */
export const trialRefusal = (act: ReturnType<ReturnType<typeof trialAt>>) =>
  Predicate.isTagged(act, kind.Refused) || Predicate.isTagged(act, kind.Misfit)
    ? Option.some(act) : Option.none()

/** Occupied bases in the table's order. */
export const occupiedBases = (state: GameState) =>
  Arr.filter(baseOrder, (base) => Option.isSome(state.bases[base]))

/** Runners and Fielder's choice require someone on before trying any entry. */
export const requiresRunner = (button: ClickButton) =>
  button === ClickButton.enums.FieldersChoice ||
  Option.isSome(runnerKindOf(button))

/** Read a table row at the given outs and fielders, or yield no entries. */
export const entriesAt = (
  table: LikelyResults, outs: number, bases: ReadonlyArray<Base>,
  { button, fielders }: PlayClick,
): ReadonlyArray<ClickEntry> => {
  if (!isTableButton(button) || !isLikelyOutCount(outs)) return Arr.empty()
  const row = likelyRowAt(table, { button, outs, bases, fielders })
  return Arr.flatMap(Arr.fromOption(row), ({ entries }) =>
    Arr.map(entries, (entry) => ({
      ...entry, _tag: ClickEntryKind.enums.Table,
    })))
}
