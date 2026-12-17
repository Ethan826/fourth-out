// A second check of a lineup card, written straight from the set
// relations of design section 7.8 with plain sets, for the property that
// the card check agrees with it. B is the set of players in the slots, F
// the set at the positions, P the pitcher and D the designated hitter;
// players are compared by identifier alone (claim V2).
import { Option } from "effect"
import {
  IllegalLineupReason,
  type Lineup,
} from "../../src/domain/game.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"

/** `left` minus `right`. */
const minus = <A>(left: ReadonlySet<A>, right: ReadonlySet<A>): Set<A> =>
  new Set([...left].filter((each) => !right.has(each)))

/** Whether two sets are equal. */
const sameSet = <A>(left: ReadonlySet<A>, right: ReadonlySet<A>): boolean =>
  minus(left, right).size === 0 && minus(right, left).size === 0

/**
 * Every relation of section 7.8 the card breaks, in the order of
 * `IllegalLineupReason`:
 *
 * - any card: nine distinct players in the slots;
 * - no DH: B = F;
 * - DH: D at no position but pitcher (D not in F for a separate DH, and
 *   D = P under rule 5.11(b)); P in no slot but D's; B minus D = F minus P.
 *
 * Nine distinct players at the positions follows from the others: with
 * fewer, F has at most eight players, so B = F, and B minus D = F minus
 * P, both fail.
 */
export const brokenRelations = (
  lineup: Lineup,
): ReadonlyArray<IllegalLineupReason> => {
  const batters: ReadonlyArray<string> = lineup.slots.map((player) => player.id)
  const B = new Set(batters)
  const fielders = Object.entries(lineup.fielders)
  const F = new Set<string>(fielders.map(([, player]) => player.id))
  const P: string = lineup.fielders[FieldingPosition.enums.Pitcher].id
  const broken: Array<IllegalLineupReason> = []
  if (B.size !== 9) broken.push(IllegalLineupReason.enums.DuplicateBatter)
  const slot = Option.getOrUndefined(lineup.designatedHitterSlot)
  if (slot === undefined) {
    if (!sameSet(B, F))
      broken.push(IllegalLineupReason.enums.BattersAreNotFielders)
    return broken
  }
  const D = batters[slot - 1] ?? ""
  const elsewhere = new Set<string>(
    fielders
      .filter(([position]) => position !== FieldingPosition.enums.Pitcher)
      .map(([, player]) => player.id),
  )
  if (elsewhere.has(D))
    broken.push(IllegalLineupReason.enums.DesignatedHitterFields)
  if (minus(B, new Set([D])).has(P))
    broken.push(IllegalLineupReason.enums.PitcherBats)
  if (!sameSet(minus(B, new Set([D])), minus(F, new Set([P])))) {
    broken.push(IllegalLineupReason.enums.BattingAndFieldingDiffer)
  }
  return broken
}
