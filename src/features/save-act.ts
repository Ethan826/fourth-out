import {
  Array as Arr, Equal, HashSet, Option, Predicate, Result,
} from "effect"
import {
  GameDoesNotFold, IdentifierTaken, ProposalDiffers, ViewOutOfDate,
} from "../domain/game-store-refusals.ts"
import type { Game, GameEntry } from "../domain/game-ledger.ts"
import type { DeviceId } from "../domain/ledger.ts"
import { SavedKind, type ActSaved, type AlreadySaved } from
  "../domain/saved-game.ts"
import { ScorerAnswerKind, type ScorerIntent } from "../domain/scorer-intent.ts"
import { foldLedger } from "./fold.ts"
import type { GameFoldRefusal } from "./game-catalog.ts"
import { proposeAct, type ScorerAnswer } from "./propose-act.ts"

/** A refusal to replace a held ledger with the supplied proposal. */
export type CommitRefusal = IdentifierTaken | ViewOutOfDate |
  ProposalDiffers<ScorerAnswer> | GameFoldRefusal

/** Find a saved proposal of this tap, or none when no earlier one is held. */
export const savedProposal = (
  game: Game, earlier: ReadonlyArray<DeviceId>,
): Option.Option<AlreadySaved> => {
  const identifiers = HashSet.fromIterable(earlier)
  return Option.map(Arr.findFirst(game.entries,
    ({ id }) => HashSet.has(identifiers, id.device)), alreadySaved)
}

/**
 * Check for the exact entry first, then identifier collision, stale parent
 * and a changed proposal. None means the entry already exists and its file
 * must be checked. Some gives the folded ledger to publish.
 */
export const decideCommit = (
  game: Game, intent: ScorerIntent, entry: GameEntry,
  propose: typeof proposeAct = proposeAct,
): Result.Result<Option.Option<Game>, CommitRefusal> => {
  const named = Arr.findFirst(game.entries, ({ id }) =>
    Equal.equals(id, entry.id))
  return Option.match(named, {
    onNone: () => commitNew(game, intent, entry, propose),
    onSome: (existing) => compareEntries(existing, entry),
  })
}

/** Confirm the current ledger after a successful write or read comparison. */
export const actSaved = (game: Game): ActSaved =>
  ({ _tag: SavedKind.enums.ActSaved, game })

const alreadySaved = (entry: GameEntry): AlreadySaved =>
  ({ _tag: SavedKind.enums.AlreadySaved, entry })

const compareEntries = (existing: GameEntry, requested: GameEntry) =>
  Equal.equals(existing, requested) ? Result.succeed(Option.none())
    : Result.fail(new IdentifierTaken({ entry: existing }))

const commitNew = (
  game: Game, intent: ScorerIntent, entry: GameEntry,
  propose: typeof proposeAct,
) => {
  if (hasOldParent(game, entry)) return Result.fail(new ViewOutOfDate({ game }))
  const answer = propose(game.entries, entry.id.device, intent)
  return agrees(entry, answer)
    ? foldCommit(game, entry)
    : Result.fail(new ProposalDiffers({ answer }))
}

const hasOldParent = ({ head }: Game, { parents }: GameEntry) =>
  Arr.length(parents) === 1 && !Option.contains(Arr.head(parents), head)

const agrees = (entry: GameEntry, answer: ScorerAnswer) =>
  Arr.length(entry.parents) === 1 &&
  Predicate.isTagged(answer, ScorerAnswerKind.enums.Proposal) &&
  Equal.equals(entry, answer.entry)

const foldCommit = ({ entries }: Game, entry: GameEntry) =>
  Result.mapBoth(foldLedger(Arr.append(entries, entry)), {
    onFailure: (refusals) => new GameDoesNotFold({ refusals }),
    onSuccess: Option.some,
  })
