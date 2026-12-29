import { Array as Arr, Option, Predicate, Result } from "effect"
import { Base } from "../domain/bases.ts"
import { ClickButton } from "../domain/click-button.ts"
import {
  ClickEntryKind, ClickResultKind, type ClickEntry,
} from "../domain/click-play.ts"
import type { BatterPlay } from "../domain/events.ts"
import type { LikelyResults } from "../domain/likely-results.ts"
import type { OnPitchChoice, RunnerButton } from "../domain/on-pitch.ts"
import { sameSituation } from "../domain/situation.ts"
import type { Applied, GameState } from "../domain/state.ts"
import { entriesAt, noAnswers, occupiedBases } from "./click-menu-trials.ts"
import type { ClickIdentity } from "./click-play.ts"
import { rankClickEntries } from "./click-ranking.ts"
import {
  handSetOnPitch, recordedAt, recordedBatter, recordedEntry, strikeoutFirst,
} from "./on-pitch-places.ts"
import { onPitchTrial } from "./on-pitch-play.ts"
import type { Inconsistency } from "./step.ts"

type Recorded = typeof BatterPlay.Type
type Choice = OnPitchChoice<Inconsistency>
const kind = ClickResultKind.enums
const buttons = ClickButton.enums
const bareEntry: ClickEntry = {
  _tag: ClickEntryKind.enums.Table,
  batter: Option.none(),
  runners: Arr.empty(),
  partBases: Option.some(Arr.empty()),
  outOrder: Arr.empty(),
}

/** Read the runner button's row from the bases and outs before the result. */
export const onPitchRow = (
  table: LikelyResults, state: GameState, button: RunnerButton,
) => entriesAt(table, state.outs, occupiedBases(state), runnerClick(button))

/** Offer checked choices that change the situation, in table order. */
export const onPitchChoices = (
  table: LikelyResults, state: GameState, recorded: Recorded,
  button: RunnerButton, identity: ClickIdentity,
): ReadonlyArray<Choice> => {
  if (button === buttons.Balk) return Arr.empty()
  const original = recordedAt(state, recorded, identity)
  if (Result.isFailure(original)) return Arr.empty()
  const trial = (entry: ClickEntry) =>
    onPitchTrial(state, recorded, Option.some(button), entry, noAnswers,
      identity)
  const entries = proposedEntries(table, state, recorded, button,
    original.success)
  return Arr.getSomes(Arr.map(entries, (entry) =>
    changedChoice(entry, original.success.after, trial,
      tryAtFirst(recorded, button, entry))))
}

/** Start a hand-set entry from the first choice or the recorded places. */
export const startingEntry = (
  table: LikelyResults, state: GameState, recorded: Recorded,
  button: Option.Option<RunnerButton>, identity: ClickIdentity,
): ClickEntry => {
  const first = Option.flatMap(button, (each) =>
    Arr.head(onPitchChoices(table, state, recorded, each, identity)))
  const entry = Option.match(first, {
    onNone: () => recordedEntry(state, recorded, button, identity),
    onSome: (choice) => choice.entry,
  })
  return handSetOnPitch(state, recorded, entry)
}

const runnerClick = (button: RunnerButton) =>
  ({ button, fielders: Arr.empty() })

const proposedEntries = (
  table: LikelyResults, state: GameState, recorded: Recorded,
  button: RunnerButton, applied: Applied,
) => {
  const batter = recordedBatter(applied)
  const fillBatter = (entry: ClickEntry) => ({ ...entry, batter })
  const row = onPitchRow(table, state, button)
  const canOfferBare = Arr.isReadonlyArrayEmpty(row) &&
    Arr.isReadonlyArrayEmpty(occupiedBases(state)) &&
    tryAtFirst(recorded, button, fillBatter(bareEntry))
  const entries = canOfferBare ? Arr.of(bareEntry) : row
  return rankClickEntries(runnerClick(button), Arr.map(entries, fillBatter))
}

const tryAtFirst = (
  recorded: Recorded, button: RunnerButton, entry: ClickEntry,
) =>
  (button === buttons.WildPitch || button === buttons.PassedBall) &&
  Arr.isReadonlyArrayNonEmpty(strikeoutFirst(recorded, entry))

const changedChoice = (
  original: ClickEntry, after: GameState,
  trial: (entry: ClickEntry) => ReturnType<typeof onPitchTrial>,
  run: boolean,
): Option.Option<Choice> => {
  const entry = run ? {
    ...original, batter: Option.some({
      base: Base.enums.First, retired: false, onError: false,
    }),
  } : original
  const checked = trial(entry)
  const fellBack = run && Predicate.isTagged(checked.act, kind.Refused) &&
    Predicate.isTagged(checked.act.refusal, "BatterMayNotRun")
  return fellBack
    ? acceptChoice(original, after, trial(original))
    : acceptChoice(entry, after, checked)
}

const acceptChoice = (
  entry: ClickEntry, after: GameState,
  { act, after: trialAfter }: ReturnType<typeof onPitchTrial>,
): Option.Option<Choice> => {
  const legal = Predicate.isTagged(act, kind.Ready) ||
    Predicate.isTagged(act, kind.Missing)
  return legal && Arr.isReadonlyArrayEmpty(act.uncounted) &&
    Option.exists(trialAfter, (each) => !sameSituation(after, each))
    ? Option.some({ entry, act }) : Option.none()
}
