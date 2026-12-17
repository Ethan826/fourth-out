import { Data } from "effect"
import type { EventRef } from "./effective.ts"
import type { Half } from "./game.ts"
import type { PendingResult } from "./pitch.ts"
import type { PlayerId } from "./players.ts"
import type { GameState } from "./state.ts"

/** An event other than a comment after the game's end (section 8.5). */
export class EventAfterGameEnded extends Data.TaggedError(
  "EventAfterGameEnded",
)<{ readonly event: EventRef }> {}

/** Choosing a runner outside the exception in OBR rule 7.01(b)(2)(B). */
export class PlacedRunnerNotAllowed extends Data.TaggedError(
  "PlacedRunnerNotAllowed",
)<{ readonly event: EventRef; readonly player: PlayerId }> {}

/** A call with a batter play still owed (design sections 8.3 and 8.5). */
export class CallBeforePlay extends Data.TaggedError("CallBeforePlay")<{
  readonly event: EventRef
  readonly pending: Exclude<PendingResult, typeof PendingResult.enums.Open>
}> {}

/** A call before the game is official (OBR rules 7.01(d) and 7.02(a)). */
export class GameNotYetOfficial extends Data.TaggedError(
  "GameNotYetOfficial",
)<{
  readonly event: EventRef
  readonly inning: number
  readonly half: Half
  readonly outs: number
}> {}

/** A call with the score tied (OBR rule 7.02(a)). */
export class CalledGameTied extends Data.TaggedError("CalledGameTied")<{
  readonly event: EventRef
  readonly score: GameState["score"]
}> {}

/** A call with the visitors newly ahead this inning (OBR rule 7.02(a)(3)). */
export class CalledWithVisitorsLeadUnanswered extends Data.TaggedError(
  "CalledWithVisitorsLeadUnanswered",
)<{
  readonly event: EventRef
  readonly inning: number
  readonly half: Half
  readonly inningStartScore: GameState["score"]
  readonly score: GameState["score"]
}> {}
