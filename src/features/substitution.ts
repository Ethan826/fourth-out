import {
  Array as Arr, Match, Option, Predicate, Record as Rec, Result,
} from "effect"
import { DesignatedHitterStatus } from "../domain/designated-hitter.ts"
import type { EventRef } from "../domain/effective.ts"
import type { Substitution } from "../domain/events.ts"
import {
  BattingSlotChanged,
  DesignatedHitterRoleNotAvailable,
  NobodyToPinchFor,
  PitcherAsDesignatedHitterAfterStart,
  PitcherMayNotReturn,
  PitcherMayPinchOnlyForDesignatedHitter,
  ReentryNotAllowed,
  RoleNotForSide,
  SubstitutionBeforePlay,
  type LineupRefusal,
} from "../domain/lineup-refusals.ts"
import { PendingResult } from "../domain/pitch.ts"
import type { PlayerId } from "../domain/players.ts"
import {
  FieldingPosition, SubstitutionRoleTag, type SubstitutionRole,
} from "../domain/positions.ts"
import type { Applied, GameState, TeamLineup } from "../domain/state.ts"
import { afterSubstitution } from "./appearance-entries.ts"
import { batterIn, battingTeam, fieldingTeam, pitcherOf } from "./sides.ts"
import {
  activeDesignatedHitter, isPinchRole, substituteLineup,
} from "./substitution-lineup.ts"

const Roles = SubstitutionRoleTag.enums
const Active = DesignatedHitterStatus.enums.Active

const roleTagOf = (role: SubstitutionRole) =>
  Match.valueTags(role, {
    [Roles.Fielder]: () => Roles.Fielder,
    [Roles.DesignatedHitter]: () => Roles.DesignatedHitter,
    [Roles.PinchHitter]: () => Roles.PinchHitter,
    [Roles.PinchRunner]: () => Roles.PinchRunner,
  })

/** The facts a section 7.8 substitution names or replaces. */
interface ChangeFacts {
  readonly event: EventRef
  readonly change: typeof Substitution.Type
  readonly lineup: TeamLineup
  readonly replaced: Option.Option<PlayerId>
  readonly pitcher: boolean
  readonly batting: boolean
}

const factsOf = (
  state: GameState, event: EventRef, change: typeof Substitution.Type,
): ChangeFacts => {
  const lineup = state.lineups[change.team]
  return {
    event, change, lineup,
    replaced: Option.map(change.slot, (slot) => batterIn(lineup, slot)),
    pitcher: Option.exists(pitcherOf(lineup), (id) => id === change.player.id),
    batting: change.team === battingTeam(state.half),
  }
}

/** The event, team and player identifying a substitution refusal (8.6). */
const identityOf = ({ event, change }: ChangeFacts) => ({
  event, team: change.team, player: change.player.id,
})

/** The dual-role starter can keep his active DH slot off the mound (R10). */
const starterStillDesignatedHitter = (lineup: TeamLineup, player: PlayerId) =>
  Option.exists(lineup.dualRoleStarter, (starter) => starter === player) &&
  Option.exists(activeDesignatedHitter(lineup), (dh) => dh === player)

/** Check the DH role under OBR 5.11(a)(3), (7) and (b), and T06a R10. */
const checkDesignatedHitter = (facts: ChangeFacts) =>
  Result.gen(function* () {
    const { change, lineup, pitcher } = facts
    if (!Predicate.isTagged(change.role, Roles.DesignatedHitter)) return
    const player = change.player.id
    const pitchedInRun = Arr.contains(lineup.pitchersInRun, player)
    if (pitcher || (pitchedInRun &&
        !starterStillDesignatedHitter(lineup, player))) {
      return yield* Result.fail(
        new PitcherAsDesignatedHitterAfterStart(identityOf(facts)),
      )
    }
    const status = lineup.designatedHitterStatus
    const unavailable = Option.filter(change.slot, (slot) =>
      status !== Active ||
      !Option.exists(lineup.designatedHitterSlot, (held) => held === slot),
    )
    if (Option.isSome(unavailable)) {
      return yield* Result.fail(new DesignatedHitterRoleNotAvailable({
        ...identityOf(facts), slot: unavailable.value, status,
      }))
    }
  })

/** The dual-role starter cannot return to the mound (OBR rule 5.11(b)). */
const checkPitcherReturn = (facts: ChangeFacts) => {
  const { change, lineup } = facts
  const role = change.role
  const forbidden = lineup.pitcherMayNotReturn &&
    Predicate.isTagged(role, Roles.Fielder) &&
    role.position === FieldingPosition.enums.Pitcher &&
    Option.exists(lineup.dualRoleStarter, (id) => id === change.player.id)
  return forbidden
    ? Result.fail(new PitcherMayNotReturn(identityOf(facts)))
    : Result.void
}

/** Preserve the only slot a player ever held (OBR 5.10(a), ruling 13). */
const checkSlot = (facts: ChangeFacts) => {
  const { change, lineup } = facts
  const player = change.player.id
  const broken = Option.filter(Rec.get(lineup.slotsHeld, player), (held) =>
    !Option.exists(change.slot, (named) => named === held) ||
    batterIn(lineup, held) !== player,
  )
  return Option.match(broken, {
    onNone: () => Result.void,
    onSome: (held) => Result.fail(new BattingSlotChanged({
      ...identityOf(facts), held, named: change.slot,
    })),
  })
}

/** The game pitcher only pinches for the DH (OBR rule 5.11(a)(10)). */
const checkPitcherPinching = (facts: ChangeFacts) => {
  const { change, lineup, pitcher } = facts
  if (!pitcher || lineup.designatedHitterStatus !== Active ||
      !isPinchRole(change.role)) return Result.void
  const wrongSlot = Option.filter(change.slot, (slot) =>
    !Option.exists(lineup.designatedHitterSlot, (held) => held === slot),
  )
  return Option.match(wrongSlot, {
    onNone: () => Result.void,
    onSome: (slot) => Result.fail(new PitcherMayPinchOnlyForDesignatedHitter({
      ...identityOf(facts), slot,
    })),
  })
}

/** The named slot must be due or have its batter on base (ruling 6). */
const checkReplacement = (state: GameState, facts: ChangeFacts) => {
  const { change, replaced } = facts
  if (!isPinchRole(change.role)) return Result.void
  const onBase = (id: PlayerId) => Rec.some(state.bases, (runner) =>
    Option.exists(runner, (each) => each.player === id),
  )
  const canReplace = (slot: number) =>
    Option.exists(replaced, (id) => id !== change.player.id &&
      (Predicate.isTagged(change.role, Roles.PinchHitter)
        ? slot === state.due[change.team]
        : onBase(id)),
    )
  return Option.match(Option.filter(change.slot, (slot) => !canReplace(slot)), {
    onNone: () => Result.void,
    onSome: (slot) => Result.fail(new NobodyToPinchFor({
      ...identityOf(facts), slot,
    })),
  })
}

/** The runners keep their records when the pinch runner enters (ruling 6). */
const basesAfter = (
  state: GameState, { change, replaced }: ChangeFacts,
): GameState["bases"] =>
  Predicate.isTagged(change.role, Roles.PinchRunner)
    ? Rec.map(state.bases, (runner) => Option.map(runner, (each) =>
      Option.exists(replaced, (player) => player === each.player)
        ? { ...each, player: change.player.id }
        : each))
    : state.bases

/** Derive the open plate appearance and each assignment (sections 7.8, 8.4). */
const changed = (state: GameState, facts: ChangeFacts): Applied => {
  const { event, change, lineup } = facts
  const lineups = {
    ...state.lineups, [change.team]: substituteLineup(lineup, change),
  }
  const offense = battingTeam(state.half)
  const defense = fieldingTeam(state.half)
  const plateAppearance = afterSubstitution(
    state.plateAppearance, event,
    batterIn(lineups[offense], state.due[offense]),
    pitcherOf(state.lineups[defense]), pitcherOf(lineups[defense]),
  )
  return {
    after: {
      ...state, lineups, plateAppearance, bases: basesAfter(state, facts),
    },
    resolution: Option.none(),
  }
}

/**
 * Check and apply a substitution atomically after the support check
 * (sections 7.8, 8.2, 8.6). A refusal leaves the run and count intact.
 * See step.ts for check order.
 */
export const stepSubstitution = (
  state: GameState,
  event: EventRef,
  change: typeof Substitution.Type,
): Result.Result<Applied, LineupRefusal> =>
  Result.gen(function* () {
    const pending = state.plateAppearance.pending
    if (pending !== PendingResult.enums.Open) {
      return yield* Result.fail(new SubstitutionBeforePlay({ event, pending }))
    }
    const facts = factsOf(state, event, change)
    if (facts.batting !== isPinchRole(change.role)) {
      return yield* Result.fail(new RoleNotForSide({
        event, team: change.team, role: roleTagOf(change.role),
      }))
    }
    if (Arr.contains(facts.lineup.left, change.player.id)) {
      return yield* Result.fail(new ReentryNotAllowed(identityOf(facts)))
    }
    yield* checkDesignatedHitter(facts)
    yield* checkPitcherReturn(facts)
    yield* checkSlot(facts)
    yield* checkPitcherPinching(facts)
    yield* checkReplacement(state, facts)
    return changed(state, facts)
  })
