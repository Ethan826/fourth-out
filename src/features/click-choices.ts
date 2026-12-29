import { Array as Arr, Option, Predicate } from "effect"
import type { Base } from "../domain/bases.ts"
import { ClickButton } from "../domain/click-button.ts"
import type { ClickChoice } from "../domain/click-menu.ts"
import {
  ClickResultKind, type ClickEntry, type PlayClick,
} from "../domain/click-play.ts"
import type { LikelyResults } from "../domain/likely-results.ts"
import type { GameState } from "../domain/state.ts"
import {
  entriesAt, occupiedBases, requiresRunner, trialAt, trialRefusal,
} from "./click-menu-trials.ts"
import { runnerKindOf } from "./click-parts.ts"
import type { ClickIdentity } from "./click-play.ts"
import { rankClickEntries } from "./click-ranking.ts"
import { usualEntry } from "./click-usual.ts"
import type { Inconsistency } from "./step.ts"

const button = ClickButton.enums
const kind = ClickResultKind.enums
const firstFielderButtons: ReadonlyArray<ClickButton> = [
  button.Single, button.Double, button.Triple, button.FieldersChoice,
]
type Choice = ClickChoice<Inconsistency>

/**
 * Offer checked choices in likelihood order. The nine buttons without table
 * rows keep their usual entry even when a run does not count. No usable
 * entry leaves an empty list, as do runner plays and fielder's choice with
 * empty bases. With empty bases, keep only the first choice except for Error.
 */
export const choicesFor = (
  table: LikelyResults, state: GameState, rawClick: PlayClick,
  identity: ClickIdentity,
): ReadonlyArray<Choice> => {
  const bases = occupiedBases(state)
  if (Arr.isReadonlyArrayEmpty(bases) && requiresRunner(rawClick.button)) {
    return Arr.empty()
  }
  const attempt = trialAt(state, rawClick, identity)
  const usual = usualEntry(state, rawClick.button)
  if (Option.isSome(usual)) {
    return Arr.filter([toChoice(attempt, usual.value)], accepted)
  }
  const choices = tableChoices(table, state.outs, bases, rawClick, attempt)
  return Arr.isReadonlyArrayEmpty(bases) && rawClick.button !== button.Error
    ? Arr.take(choices, 1) : choices
}

const tableChoices = (
  table: LikelyResults, outs: number, bases: ReadonlyArray<Base>,
  rawClick: PlayClick, attempt: ReturnType<typeof trialAt>,
): ReadonlyArray<Choice> => {
  const click = { ...rawClick, fielders: Arr.dedupeAdjacent(rawClick.fielders) }
  const ranked = rankClickEntries(click, clickRows(table, outs, bases, click))
  const checkEntry = (entry: ClickEntry) => toChoice(attempt, entry)
  return Arr.filter(Arr.map(ranked, checkEntry), tableAccepts)
}

const clickRows = (
  table: LikelyResults, outs: number, bases: ReadonlyArray<Base>,
  click: PlayClick,
): ReadonlyArray<ClickEntry> => {
  const broad = entriesAt(table, outs, bases, {
    ...click, fielders: Arr.empty(),
  })
  const exactFielders = rowFielders(click)
  const exact = Arr.isReadonlyArrayEmpty(exactFielders)
    ? Arr.empty<ClickEntry>()
    : entriesAt(table, outs, bases, { ...click, fielders: exactFielders })
  return Arr.appendAll(exact, broad)
}

const rowFielders = ({ button: selected, fielders }: PlayClick) => {
  if (Option.isSome(runnerKindOf(selected))) return Arr.empty()
  return Arr.contains(firstFielderButtons, selected)
    ? Arr.take(fielders, 1) : fielders
}

const toChoice = (
  attempt: ReturnType<typeof trialAt>, entry: ClickEntry,
): Choice => ({ entry, act: attempt(entry) })

const accepted = ({ act }: Choice) => Option.isNone(trialRefusal(act))

const tableAccepts = (choice: Choice) => {
  const { act } = choice
  if (
    Predicate.isTagged(act, kind.Ready) ||
    Predicate.isTagged(act, kind.Missing) ||
    Predicate.isTagged(act, kind.UmpireCount)
  ) {
    return Arr.isReadonlyArrayEmpty(act.uncounted)
  }
  return accepted(choice)
}
