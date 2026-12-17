import { Option, Predicate } from "effect"
import { DesignatedHitterStatus } from "../../src/domain/designated-hitter.ts"
import type { Substitution } from "../../src/domain/events.ts"
import type { Lineup } from "../../src/domain/game.ts"
import type { PlayerId } from "../../src/domain/players.ts"
import {
  FieldingPosition, SubstitutionRoleTag,
} from "../../src/domain/positions.ts"

const DH = DesignatedHitterStatus.enums
const P = FieldingPosition.enums.Pitcher
const R = SubstitutionRoleTag.enums
const positions = Object.values(FieldingPosition.enums)

/** One card in the plain scorer (sections 7.8 and 8.1). */
export interface ScorerLineup {
  readonly batters: ReadonlyArray<PlayerId>
  readonly defense: ReadonlyMap<FieldingPosition, PlayerId>
  readonly status: DesignatedHitterStatus
  readonly dhSlot: number | undefined
  readonly starter: PlayerId | undefined
  readonly cannotPitch: boolean
  readonly lostAssignments: ReadonlySet<PlayerId>
  readonly mound: ReadonlySet<PlayerId>
  readonly gone: ReadonlySet<PlayerId>
  readonly orderHistory: ReadonlyMap<PlayerId, number>
}

/** Read a starting card into the plain scorer (section 7.8). */
export const cardFor = (card: Lineup): ScorerLineup => {
  const batters = card.slots.map((player) => player.id)
  const defense = new Map(positions.map((pos) => [pos, card.fielders[pos].id]))
  const dhSlot = Option.getOrUndefined(card.designatedHitterSlot)
  const dh = dhSlot === undefined ? undefined : batters[dhSlot - 1]
  return {
    batters, defense, dhSlot,
    status: dhSlot === undefined ? DH.NotUsed : DH.Active,
    starter: dh === defense.get(P) ? dh : undefined,
    cannotPitch: false,
    lostAssignments: new Set(),
    mound: new Set(),
    gone: new Set(),
    orderHistory: new Map(batters.map((id, index) => [id, index + 1])),
  }
}

/** Whether the next action can be scored against this defense (section 7.8). */
export const defenseReady = (side: ScorerLineup): boolean => {
  if (side.defense.size !== positions.length) return false
  const active = side.status === DH.Active
  const fielders = new Set([...side.defense].flatMap(([pos, id]) =>
    active && pos === P ? [] : [id],
  ))
  const dh = side.dhSlot === undefined
    ? undefined : side.batters[side.dhSlot - 1]
  if (active && dh !== undefined && fielders.has(dh)) return false
  const battingFielders = side.batters.filter((_, index) =>
    !active || index + 1 !== side.dhSlot,
  )
  return fielders.size === battingFielders.length &&
    battingFielders.every((id) => fielders.has(id)) &&
    new Set(side.batters).size === positions.length
}

/** Finish a team's open substitution run at the next action (section 7.8). */
export const closeLineup = (side: ScorerLineup): ScorerLineup => {
  const onField = new Set(side.defense.values())
  const gone = new Set(side.gone)
  for (const id of side.lostAssignments) {
    if (!onField.has(id) && !side.batters.includes(id)) gone.add(id)
  }
  const starter = side.starter
  const cannotPitch = side.cannotPitch ||
    (starter !== undefined && side.mound.has(starter) &&
      side.defense.has(P) && !onField.has(starter))
  return {
    ...side, gone, cannotPitch, mound: new Set(), lostAssignments: new Set(),
  }
}

/** The at-bat facts a change may need (rulings 5–7). */
interface Situation {
  readonly batting: boolean
  readonly nextSlot: number
  readonly runners: ReadonlyArray<string | undefined>
}

/** Only the original two-way player can keep batting after pitching (R10). */
const canBeDesignatedHitter = (side: ScorerLineup, id: PlayerId) => {
  if (side.defense.get(P) === id) return false
  if (!side.mound.has(id)) return true
  return id === side.starter && side.dhSlot !== undefined &&
    side.batters[side.dhSlot - 1] === id
}

/** Check one substitution by its role, independently of refusal precedence. */
const isAllowed = (
  side: ScorerLineup, change: typeof Substitution.Type, situation: Situation,
): boolean => {
  const id = change.player.id
  const role = change.role
  const slot = Option.getOrUndefined(change.slot)
  const occupying = slot === undefined ? undefined : side.batters[slot - 1]
  const held = side.orderHistory.get(id)
  if (side.gone.has(id)) return false
  if (held !== undefined && (slot !== held || occupying !== id)) return false
  if (Predicate.isTagged(role, R.Fielder)) {
    return !situation.batting &&
      !(role.position === P && side.cannotPitch && id === side.starter)
  }
  const active = side.status === DH.Active
  const isPitcher = side.defense.get(P) === id
  if (Predicate.isTagged(role, R.DesignatedHitter)) {
    return !situation.batting && active && slot === side.dhSlot &&
      canBeDesignatedHitter(side, id)
  }
  if (!situation.batting || occupying === id || occupying === undefined) {
    return false
  }
  if (isPitcher && active && slot !== side.dhSlot) return false
  return Predicate.isTagged(role, R.PinchHitter)
    ? slot === situation.nextSlot
    : situation.runners.includes(occupying)
}

/** Derive the permanent end of the DH role from the new assignments (7.8). */
const afterStatus = (side: ScorerLineup): DesignatedHitterStatus => {
  if (side.status !== DH.Active || side.dhSlot === undefined) return side.status
  const pitcher = side.defense.get(P)
  const dh = side.batters[side.dhSlot - 1]
  for (const [pos, id] of side.defense) {
    if (pos !== P && (id === dh || side.mound.has(id))) return DH.Ended
  }
  if (pitcher === undefined || !side.batters.includes(pitcher)) return DH.Active
  return pitcher === dh && pitcher === side.starter ? DH.Active : DH.Ended
}

/** Apply one legal change to a copied lineup, or refuse it (section 7.8). */
export const lineupChanged = (
  side: ScorerLineup, change: typeof Substitution.Type, situation: Situation,
): ScorerLineup | undefined => {
  if (!isAllowed(side, change, situation)) return undefined
  const { role, player: { id } } = change
  const slot = Option.getOrUndefined(change.slot)
  const replaced = slot === undefined ? undefined : side.batters[slot - 1]
  if (Predicate.isTagged(role, R.DesignatedHitter) && replaced === id) {
    return side
  }
  const batters = [...side.batters]
  const defense = new Map(side.defense)
  const orderHistory = new Map(side.orderHistory)
  const lostAssignments = new Set(side.lostAssignments)
  const mound = new Set(side.mound)
  const oldPitcher = defense.get(P)
  if (oldPitcher !== undefined) mound.add(oldPitcher)
  if (slot !== undefined) {
    batters[slot - 1] = id
    orderHistory.set(id, slot)
    if (replaced !== undefined && replaced !== id) lostAssignments.add(replaced)
  }
  if (Predicate.isTagged(role, R.Fielder)) {
    const displaced = defense.get(role.position)
    if (displaced !== undefined && displaced !== id) {
      lostAssignments.add(displaced)
    }
    for (const [pos, incumbent] of defense) {
      if (incumbent === id) defense.delete(pos)
    }
    defense.set(role.position, id)
    if (role.position === P) mound.add(id)
  } else if (situation.batting) {
    for (const [pos, incumbent] of defense) {
      const dual = pos === P && incumbent === side.starter &&
        side.status === DH.Active
      if (replaced === incumbent && !dual) defense.delete(pos)
    }
  }
  const next = {
    ...side, batters, defense, orderHistory, lostAssignments, mound,
  }
  return { ...next, status: afterStatus(next) }
}
