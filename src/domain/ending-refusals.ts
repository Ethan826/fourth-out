import { Data } from "effect"
import type { EventRef } from "./effective.ts"
import type { Half } from "./game.ts"
import type { PendingResult } from "./pitch.ts"
import type { PlayerId } from "./players.ts"
import type { GameState } from "./state.ts"

/** An event other than a comment after the game's end (section 8.5). */
export class EventAfterGameEnded extends Data.TaggedError(
  "EventAfterGameEnded",
)<{
  /** The non-comment event recorded after the game had already ended. */
  readonly event: EventRef
}> {}

/** Choosing a runner outside the exception in OBR rule 7.01(b)(2)(B). */
export class PlacedRunnerNotAllowed extends Data.TaggedError(
  "PlacedRunnerNotAllowed",
)<{
  /** The extra-inning placement selection that the rules refused. */
  readonly event: EventRef;
  /** The player the scorer tried to place on second base. */
  readonly player: PlayerId
}> {}

/** A call with a batter play still owed (design sections 8.3 and 8.5). */
export class CallBeforePlay extends Data.TaggedError("CallBeforePlay")<{
  /** The game call that arrived before the pending batter play. */
  readonly event: EventRef
  /** The result still owed from the last pitch at the time of the call. */
  readonly pending: Exclude<PendingResult, typeof PendingResult.enums.Open>
}> {}

/** A call before the game is official (OBR rules 7.01(d) and 7.02(a)). */
export class GameNotYetOfficial extends Data.TaggedError(
  "GameNotYetOfficial",
)<{
  /** The premature game call. */
  readonly event: EventRef
  /** The one-based inning number when the scorer called the game. */
  readonly inning: number
  /** The half-inning underway when the scorer called the game. */
  readonly half: Half
  /** The outs in that half at the time of the call, from 0 to 2. */
  readonly outs: number
}> {}

/** A call with the score tied (OBR rule 7.02(a)). */
export class CalledGameTied extends Data.TaggedError("CalledGameTied")<{
  /** The game call attempted with a tied score. */
  readonly event: EventRef
  /** The tied run totals for the visitors and home team at the call. */
  readonly score: GameState["score"]
}> {}

/** A call with the visitors newly ahead this inning (OBR rule 7.02(a)(3)). */
export class CalledWithVisitorsLeadUnanswered extends Data.TaggedError(
  "CalledWithVisitorsLeadUnanswered",
)<{
  /** The game call attempted after the visitors took an unanswered lead. */
  readonly event: EventRef
  /**
   * The one-based inning number when the lead changed and the call was
   * attempted.
   */
  readonly inning: number
  /** The half of that inning in progress at the time of the call. */
  readonly half: Half
  /**
   * Each team's runs at the start of this inning, when the visitors were tied
   * or behind.
   */
  readonly inningStartScore: GameState["score"]
  /** Each team's runs at the attempted call, with the visitors ahead. */
  readonly score: GameState["score"]
}> {}
