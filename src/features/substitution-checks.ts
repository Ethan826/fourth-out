/**
 * The checks of a substitution that follow the re-entry check (section
 * 8.6; T06a rulings 6, 10 and 13), shared by an ordinary substitution and
 * a marked re-entry (T06g ruling 3). See step.ts for check order.
 */
import { Array as Arr, Option, Predicate, Record as Rec, Result } from "effect"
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
} from "../domain/lineup-refusals.ts"
import type { PlayerId } from "../domain/players.ts"
import {
  FieldingPosition, SubstitutionRoleTag,
} from "../domain/positions.ts"
import type { GameState, TeamLineup } from "../domain/state.ts"
import { batterIn, battingTeam, pitcherOf } from "./sides.ts"
import {
  activeDesignatedHitter, isPinchRole,
} from "./substitution-lineup.ts"

const Roles = SubstitutionRoleTag.enums
const Active = DesignatedHitterStatus.enums.Active

/** The facts a section 7.8 substitution names or replaces. */
export interface ChangeFacts {
  /** The substitution's effective reference. */
  readonly event: EventRef
  /** The substitution as recorded. */
  readonly change: typeof Substitution.Type
  /** The changing team's lineup before the substitution. */
  readonly lineup: TeamLineup
  /** The batter in the named slot, or none when no slot is named. */
  readonly replaced: Option.Option<PlayerId>
  /** Whether the player is the team's pitcher now. */
  readonly pitcher: boolean
  /** Whether the changing team is batting. */
  readonly batting: boolean
}

/**
 * Whether a substitution keeps the slot its player held: names it, with
 * him still its batter (OBR rule 5.10(a); T06a ruling 13).
 */
export type SlotRule = (facts: ChangeFacts, held: number) => boolean

/** The facts of a substitution in a state (section 7.8). */
export const factsOf = (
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
export const identityOf = ({ event, change }: ChangeFacts) => ({
  event, team: change.team, player: change.player.id,
})

/**
 * Whether a substitution names the slot its player held: the slot rule of
 * a marked re-entry, since the player he displaces is in it (OBR rule
 * 5.10(a); T06g ruling 3).
 */
export const namesHeld: SlotRule = ({ change }, held) =>
  Option.exists(change.slot, (named) => named === held)

/**
 * The slot rule of any other substitution (T06a ruling 13): the held
 * slot named, with the player still its batter.
 */
export const keepsSlot: SlotRule = (facts, held) =>
  namesHeld(facts, held) &&
  batterIn(facts.lineup, held) === facts.change.player.id

/**
 * The checks after re-entry, in order (section 8.6): the designated
 * hitter's role, the dual-role starter's return to the mound, the slot
 * under `slotRule`, the game pitcher pinching, and whom a pinch role
 * replaces.
 */
export const laterChecks = (
  state: GameState,
  facts: ChangeFacts,
  slotRule: SlotRule,
) =>
  Result.gen(function* () {
    yield* checkDesignatedHitter(facts)
    yield* checkPitcherReturn(facts)
    yield* checkSlot(facts, slotRule)
    yield* checkPitcherPinching(facts)
    yield* checkReplacement(state, facts)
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

/**
 * Preserve the only slot a player ever held (OBR 5.10(a), ruling 13):
 * `BattingSlotChanged` when the substitution breaks `slotRule`.
 */
const checkSlot = (facts: ChangeFacts, slotRule: SlotRule) => {
  const { change, lineup } = facts
  const player = change.player.id
  const broken = Option.filter(Rec.get(lineup.slotsHeld, player), (held) =>
    !slotRule(facts, held),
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
