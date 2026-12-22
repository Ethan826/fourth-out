import {
  Array as Arr, Match, Option, Predicate, Record as Rec, Result,
} from "effect"
import type { EventRef } from "../domain/effective.ts"
import type { Substitution } from "../domain/events.ts"
import {
  ReentryNotAllowed,
  RoleNotForSide,
  SubstitutionBeforePlay,
  type LineupRefusal,
} from "../domain/lineup-refusals.ts"
import { PendingResult } from "../domain/pitch.ts"
import {
  SubstitutionRoleTag, type SubstitutionRole,
} from "../domain/positions.ts"
import type { Applied, GameState } from "../domain/state.ts"
import { afterSubstitution } from "./appearance-entries.ts"
import { batterIn, battingTeam, fieldingTeam, pitcherOf } from "./sides.ts"
import {
  factsOf, identityOf, keepsSlot, laterChecks, namesHeld,
  type ChangeFacts, type SlotRule,
} from "./substitution-checks.ts"
import { isPinchRole, substituteLineup } from "./substitution-lineup.ts"

const Roles = SubstitutionRoleTag.enums

const roleTagOf = (role: SubstitutionRole) =>
  Match.valueTags(role, {
    [Roles.Fielder]: () => Roles.Fielder,
    [Roles.DesignatedHitter]: () => Roles.DesignatedHitter,
    [Roles.PinchHitter]: () => Roles.PinchHitter,
    [Roles.PinchRunner]: () => Roles.PinchRunner,
  })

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

/** The checks before re-entry: play owed, then the role's side (8.6). */
const openingChecks = (
  state: GameState,
  event: EventRef,
  change: typeof Substitution.Type,
) =>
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
    return facts
  })

/** The checks after re-entry, then the change applied (8.6). */
const closingChecks = (
  state: GameState,
  facts: ChangeFacts,
  slotRule: SlotRule,
) =>
  Result.map(laterChecks(state, facts, slotRule), () => changed(state, facts))

/** The facts with the player no longer among the departed (ruling 4). */
const rejoined = (facts: ChangeFacts): ChangeFacts => {
  const player = facts.change.player.id
  const left = Arr.filter(facts.lineup.left, (id) => id !== player)
  return { ...facts, lineup: { ...facts.lineup, left } }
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
    const facts = yield* openingChecks(state, event, change)
    if (Arr.contains(facts.lineup.left, change.player.id)) {
      return yield* Result.fail(new ReentryNotAllowed(identityOf(facts)))
    }
    return yield* closingChecks(state, facts, keepsSlot)
  })

/**
 * Check and apply a marked re-entry (OBR rule 5.10(d) read with rule
 * 4.03(c); T06g rulings 3 and 4): every check of a substitution but
 * re-entry, with the slot named the one the player held, though the
 * player he displaces bats in it. The player leaves the departed, and
 * joins them again when a later substitution removes him.
 */
export const stepReentry = (
  state: GameState,
  event: EventRef,
  change: typeof Substitution.Type,
): Result.Result<Applied, LineupRefusal> =>
  Result.gen(function* () {
    const facts = yield* openingChecks(state, event, change)
    return yield* closingChecks(state, rejoined(facts), namesHeld)
  })
