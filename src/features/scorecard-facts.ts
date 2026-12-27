import {
  Array as Arr, Equal, HashMap, Option, Predicate, Record as Rec,
} from "effect"
import {
  GameEventKind, type GameEvent, type Substitution,
} from "../domain/events.ts"
import { Team, type GameSetup, type Lineup } from "../domain/game.ts"
import type { Player, PlayerId, PlayerName } from "../domain/players.ts"
import { FieldingPosition } from "../domain/positions.ts"
import { ReplayOutcome, type ReplayRow } from "../domain/replay.ts"
import {
  CardChangeKind, CardStanding, type CardChange, type CardEvent,
} from "../domain/scorecard.ts"
import type { TeamLineup } from "../domain/state.ts"
import { outsOf } from "./resolve.ts"
import { batterIn, pitcherOf } from "./sides.ts"
import type { IllegalLineup, Inconsistency } from "./step.ts"

type Names = HashMap.HashMap<PlayerId, typeof PlayerName.Type>
type AppliedRow = Extract<
  ReplayRow<Inconsistency>,
  { readonly _tag: typeof ReplayOutcome.enums.Applied }
>

const positions = Rec.values(FieldingPosition.enums)

const namePlayer = (names: Names, player: Player): Names =>
  HashMap.set(names, player.id, player.name)

const fieldersOf = (card: Lineup) =>
  Arr.map(positions, (position) => card.fielders[position])

/** Collect starter names, giving batting orders precedence over fielders. */
export const starterNames = ({ lineups }: GameSetup): Names => {
  const cards = [lineups[Team.enums.VisitingTeam], lineups[Team.enums.HomeTeam]]
  const fielders = Arr.flatMap(cards, fieldersOf)
  const batters = Arr.flatMap(cards, (card) => card.slots)
  return Arr.reduce(
    Arr.appendAll(fielders, batters), HashMap.empty(), namePlayer,
  )
}

/** Record the name from a substitution, whether or not replay reached it. */
export const eventNames = (names: Names, event: GameEvent): Names =>
  Predicate.isTagged(event, GameEventKind.enums.Substitution)
    ? namePlayer(names, event.player)
    : names

const priorPosition = (lineup: TeamLineup, player: PlayerId) =>
  Arr.findFirst(positions, (position) =>
    Option.exists(lineup.fielders[position], (id) => id === player))

/** Look up the replaced slot or pitcher in the lineup from before the event. */
const substitutionChange = (
  change: typeof Substitution.Type, row: AppliedRow,
): CardChange => {
  const lineup = row.before.lineups[change.team]
  const outgoing = Option.match(change.slot, {
    onNone: () => pitcherOf(lineup),
    onSome: (slot) => Option.some(batterIn(lineup, slot)),
  })
  return Option.exists(outgoing, (id) => id === change.player.id)
    ? {
        _tag: CardChangeKind.enums.Moved,
        from: priorPosition(lineup, change.player.id),
      }
    : { _tag: CardChangeKind.enums.Entered, outgoing }
}

/** Copy the applied event's facts from its replay row and preceding lineup. */
export const appliedStanding = (
  event: GameEvent, row: AppliedRow,
): CardEvent<IllegalLineup, Inconsistency>["standing"] => ({
  _tag: CardStanding.enums.Applied,
  resolution: row.resolution,
  outs: Arr.map(
    Option.map(row.resolution, (result) => outsOf(result.play.outcomes))
      .pipe(Option.getOrElse(() => Arr.empty())),
    (_, index) => row.before.outs + index + 1,
  ),
  score: Equal.equals(row.before.score, row.after.score)
    ? Option.none()
    : Option.some(row.after.score),
  change: Predicate.isTagged(event, GameEventKind.enums.Substitution)
    ? Option.some(substitutionChange(event, row))
    : Option.none(),
})
