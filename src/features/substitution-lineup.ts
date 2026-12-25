import { Array as Arr, Option, Predicate, Record as Rec } from "effect"
import { DesignatedHitterStatus } from "../domain/designated-hitter.ts"
import type { Substitution } from "../domain/events.ts"
import type { PlayerId } from "../domain/players.ts"
import {
  FieldingPosition, SubstitutionRoleTag, type SubstitutionRole,
} from "../domain/positions.ts"
import type { TeamLineup } from "../domain/state.ts"
import { batterIn, fielderAt, pitcherOf } from "./sides.ts"

const Roles = SubstitutionRoleTag.enums
const Pitcher = FieldingPosition.enums.Pitcher
const Status = DesignatedHitterStatus.enums

/** Whether a role is pinch hitter or pinch runner (design section 7.8). */
export const isPinchRole = (role: SubstitutionRole): boolean =>
  Predicate.isTagged(role, Roles.PinchHitter) ||
  Predicate.isTagged(role, Roles.PinchRunner)

/** The player in the active DH slot, if there is one (section 7.8). */
export const activeDesignatedHitter = (lineup: TeamLineup) =>
  Option.map(
    Option.filter(
      lineup.designatedHitterSlot,
      () => lineup.designatedHitterStatus === Status.Active,
    ),
    (slot) => batterIn(lineup, slot),
  )

/** The player already at this position, if the role names one (7.8). */
const fielderReplaced = (lineup: TeamLineup, role: SubstitutionRole) =>
  Predicate.isTagged(role, Roles.Fielder)
    ? fielderAt(lineup, role.position)
    : Option.none()

/** Assign the position, vacating the entrant's former position (7.8). */
const assignedPosition = (
  lineup: TeamLineup,
  position: FieldingPosition,
  player: PlayerId,
): TeamLineup["fielders"] => ({
  ...Rec.map(lineup.fielders, (occupant) =>
    Option.filter(occupant, (id) => id !== player)),
  [position]: Option.some(player),
})

/** A pinch change vacates the replaced player's position (section 7.8). */
const pinchVacancy = (
  lineup: TeamLineup,
  replaced: Option.Option<PlayerId>,
): TeamLineup["fielders"] =>
  Rec.map(lineup.fielders, (occupant, position) =>
    Option.filter(occupant, (id) =>
      !Option.exists(replaced, (player) => id === player) ||
      (position === Pitcher &&
        lineup.designatedHitterStatus === Status.Active &&
        Option.exists(lineup.dualRoleStarter, (starter) => starter === id))),
  )

/** Fielding assignments after the substitution (section 7.8). */
const fieldersAfter = (
  lineup: TeamLineup,
  { role, player }: typeof Substitution.Type,
  replaced: Option.Option<PlayerId>,
): TeamLineup["fielders"] => {
  if (Predicate.isTagged(role, Roles.Fielder)) {
    return assignedPosition(lineup, role.position, player.id)
  }
  return isPinchRole(role) ? pinchVacancy(lineup, replaced) : lineup.fielders
}

/** Whether a player from the mound now fields elsewhere (OBR 5.11(a)(8)). */
const pitcherMoved = (lineup: TeamLineup) =>
  Rec.some(lineup.fielders, (player, position) =>
    position !== Pitcher && Option.exists(player, (id) =>
      Arr.contains(lineup.pitchersInRun, id)),
  )

/** The starter still occupies both of his OBR 5.11(b) roles. */
const starterInBoth = (
  lineup: TeamLineup,
  dh: Option.Option<PlayerId>,
  pitcher: Option.Option<PlayerId>,
): boolean => Option.exists(lineup.dualRoleStarter, (starter) =>
  Option.exists(dh, (player) => player === starter) &&
  Option.exists(pitcher, (player) => player === starter),
)

/** The active DH ends immediately when any rule 5.11 condition is met. */
const dhStatusAfter = (lineup: TeamLineup): DesignatedHitterStatus => {
  if (lineup.designatedHitterStatus !== Status.Active) {
    return lineup.designatedHitterStatus
  }
  const dh = activeDesignatedHitter(lineup)
  const pitcher = pitcherOf(lineup)
  const pitcherBats = Option.exists(pitcher, (player) =>
    Arr.contains(lineup.slots, player),
  )
  const dhFields = Option.exists(dh, (player) => fields(lineup, player))
  const breaksSeparation = (pitcherBats || dhFields) &&
    !starterInBoth(lineup, dh, pitcher)
  return breaksSeparation || pitcherMoved(lineup) ? Status.Ended : Status.Active
}

/** Apply a checked substitution and retain displacements until a play (7.8). */
export const substituteLineup = (
  lineup: TeamLineup,
  change: typeof Substitution.Type,
): TeamLineup => {
  const player = change.player.id
  const replaced = Option.map(change.slot, (slot) => batterIn(lineup, slot))
  if (Predicate.isTagged(change.role, Roles.DesignatedHitter) &&
      Option.exists(replaced, (id) => id === player)) return lineup
  const displaced = Arr.getSomes([
    replaced, fielderReplaced(lineup, change.role),
  ])
  const assignments = {
    ...lineup,
    slots: Arr.map(lineup.slots, (held, index) =>
      Option.exists(change.slot, (slot) => slot === index + 1) ? player : held,
    ),
    fielders: fieldersAfter(lineup, change, replaced),
    slotsHeld: Option.match(change.slot, {
      onNone: () => lineup.slotsHeld,
      onSome: (slot) => ({ ...lineup.slotsHeld, [player]: slot }),
    }),
    displaced: Arr.dedupe(Arr.appendAll(
      lineup.displaced, Arr.filter(displaced, (id) => id !== player),
    )),
  }
  const next = {
    ...assignments,
    pitchersInRun: Arr.dedupe(Arr.appendAll(lineup.pitchersInRun,
      Arr.getSomes([pitcherOf(lineup), pitcherOf(assignments)]))),
  }
  return { ...next, designatedHitterStatus: dhStatusAfter(next) }
}

/** Whether a player still holds a fielding position (section 7.8). */
const fields = (lineup: TeamLineup, player: PlayerId): boolean =>
  Rec.some(lineup.fielders, (occupant) =>
    Option.exists(occupant, (id) => id === player))

/** The dual-role starter who lost the mound without moving (OBR 5.11(b)). */
const starterReplaced = (lineup: TeamLineup): boolean =>
  Option.exists(lineup.dualRoleStarter, (starter) =>
    Arr.contains(lineup.pitchersInRun, starter) &&
    Option.exists(pitcherOf(lineup), (pitcher) => pitcher !== starter) &&
    !fields(lineup, starter),
  )

/** Finalize one team's displacements at either side's next action (7.8). */
export const closeSubstitutionRun = (lineup: TeamLineup): TeamLineup => {
  if (Arr.isReadonlyArrayEmpty(lineup.displaced) &&
      Arr.isReadonlyArrayEmpty(lineup.pitchersInRun)) return lineup
  const gone = Arr.filter(lineup.displaced, (player) =>
    !Arr.contains(lineup.slots, player) && !fields(lineup, player),
  )
  return {
    ...lineup,
    displaced: Arr.empty(),
    pitchersInRun: Arr.empty(),
    left: Arr.union(lineup.left, gone),
    pitcherMayNotReturn: lineup.pitcherMayNotReturn || starterReplaced(lineup),
  }
}
