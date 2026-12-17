// The plain scorer's reading of a play's outs and crossings (see
// ./step-oracle.ts), written from design section 7.6, task rulings 5, 6,
// 8 and 9, coordinator ruling R1, items 2 and 3, owner ruling R3, point
// A (OBR rule 5.08(a)), and coordinator ruling R8, F1 (OBR rule
// 5.09(b)(9)), not from
// src/features: forces, the stated order and its checks, the marks, the
// third out, and which crossings count. Places are numbers as in
// ./step-oracle-places.ts: 0 the batter, 1 to 3 the bases, 4 home, an
// out at a place its negative.
import { Option, Predicate } from "effect"
import {
  Base,
  DestinationKind,
  RunnerOrigin,
} from "../../src/domain/bases.ts"
import type { RunnerOutcome } from "../../src/domain/outcomes.ts"
import { PlayMark, ThirdOutKind } from "../../src/domain/plays.ts"
import type { Places } from "./step-oracle-places.ts"

/** What the reading needs about a play. */
export interface Facts {
  readonly places: Places
  readonly stated: ReadonlyArray<RunnerOutcome | undefined>
  readonly outsBefore: number
  readonly struckOut: boolean
  readonly occupied: ReadonlyArray<boolean>
  readonly marks: ReadonlyArray<string>
}

/**
 * The reading: for each origin whether its crossing counts, each
 * runner's destination as a code ("1" to "3", "H" a run that counts, "h"
 * a crossing that does not, "X1" to "XH" an out), and the third out as
 * "origin/kind", "-" for none, or "" when the play makes no third out.
 */
export interface Reading {
  readonly counts: ReadonlyArray<boolean>
  readonly codes: Record<string, string>
  readonly thirdOut: string
}

/** The origins by number. */
const originNames: ReadonlyArray<string> = [
  RunnerOrigin.enums.Batter,
  Base.enums.First,
  Base.enums.Second,
  Base.enums.Third,
]

/** Every order of a list. */
const permutations = (items: ReadonlyArray<number>): Array<Array<number>> =>
  items.length === 0
    ? [[]]
    : items.flatMap((item, index) =>
        permutations(items.filter((_, other) => other !== index)).map(
          (rest) => [item, ...rest],
        ),
      )

/** A stated outcome's order, if any. */
const orderOf = (outcome: RunnerOutcome | undefined): number | undefined =>
  outcome !== undefined && "order" in outcome
    ? Option.getOrUndefined(outcome.order)
    : undefined

/** Whether a stated outcome is an out with the force removed. */
const removedOf = (outcome: RunnerOutcome | undefined): boolean =>
  outcome !== undefined &&
  Predicate.isTagged(outcome, DestinationKind.enums.Out) &&
  Option.isSome(outcome.forceRemovedAtOut)

/** A place as a code. */
const codeOf = (place: number, counts: boolean): string => {
  const name = (at: number) => (at === 4 ? "H" : String(at))
  if (place < 0) return `X${name(-place)}`
  if (place === 4) return counts ? "H" : "h"
  return name(place)
}

/** The reading of a play, or undefined when its outs break a rule. */
export const readOuts = (facts: Facts): Reading | undefined => {
  const { places, stated } = facts
  const batter = places[0]
  const removed = (origin: number) => removedOf(stated[origin])
  // A strikeout's batter is a runner unless out at first untouched.
  const batterRuns =
    batter !== undefined && (!facts.struckOut || batter !== -1 || removed(0))
  const forced = [0, 1, 2, 3].map(
    (origin) =>
      batterRuns &&
      origin > 0 &&
      facts.occupied.slice(0, origin).every(Boolean),
  )
  for (const origin of [0, 1, 2, 3]) {
    if (!removed(origin)) continue
    if (origin === 0 && (!batterRuns || batter !== -1)) return undefined
    if (origin > 0 && forced[origin] !== true) return undefined
  }
  const moments = [0, 1, 2, 3].filter((origin) => {
    const place = places[origin]
    return place !== undefined && (place === 4 || place < 0)
  })
  const outs = moments.filter((origin) => (places[origin] ?? 0) < 0)
  const order = (origin: number) => orderOf(stated[origin])
  const anyOrder = moments.some((origin) => order(origin) !== undefined)
  const endsHalf = facts.outsBefore + outs.length === 3
  const crossing = moments.some((origin) => places[origin] === 4)
  const missing = moments.some((origin) => order(origin) === undefined)
  if ((anyOrder || (endsHalf && crossing)) && missing) return undefined
  const orders = moments.map(order)
  const badOrder = orders.some(
    (each) =>
      each !== undefined &&
      (each > moments.length ||
        orders.filter((other) => other === each).length > 1),
  )
  if (badOrder) return undefined
  // Two runners who both cross do so in their order on the bases.
  const crossings = moments.filter((origin) => places[origin] === 4)
  const crossesFirst = (behind: number) => (ahead: number) =>
    ahead > behind && (order(behind) ?? 0) < (order(ahead) ?? 0)
  if (crossings.some((each) => crossings.some(crossesFirst(each)))) {
    return undefined
  }
  const kinds = (sequence: ReadonlyArray<number>) =>
    sequence.map((origin, index) => {
      if (origin === 0) {
        return !batterRuns || (batter === -1 && !removed(0))
          ? ThirdOutKind.enums.BatterBeforeFirst
          : ThirdOutKind.enums.TimePlay
      }
      const place = -(places[origin] ?? 0)
      const trailingOutFirst = sequence
        .slice(0, index)
        .some((earlier) => earlier < origin)
      return forced[origin] === true &&
        place <= origin + 1 &&
        !removed(origin) &&
        !trailingOutFirst
        ? ThirdOutKind.enums.Force
        : ThirdOutKind.enums.TimePlay
    })
  const sequences = anyOrder
    ? [[...outs].sort((a, b) => (order(a) ?? 0) - (order(b) ?? 0))]
    : permutations(outs)
  const lastKinds = [...new Set(sequences.map((each) => last(kinds(each))))]
  const lastOut = last(sequences[0] ?? [])
  const third = endsHalf
    ? {
        origin: anyOrder || outs.length === 1 ? lastOut : undefined,
        kind: lastKinds.length === 1 ? lastKinds[0] : undefined,
        order: anyOrder ? order(lastOut ?? 0) : undefined,
      }
    : undefined
  const has = (mark: string) => facts.marks.includes(mark)
  const doubles = [
    PlayMark.enums.DoublePlay,
    PlayMark.enums.GroundedIntoDoublePlay,
    PlayMark.enums.LinedIntoDoublePlay,
  ]
  if (doubles.some(has) && outs.length < 2) return undefined
  if (has(PlayMark.enums.TriplePlay) && outs.length < 3) return undefined
  const forceOpen = third !== undefined && third.kind === undefined
  const someForce = sequences.some((each) =>
    kinds(each).includes(ThirdOutKind.enums.Force),
  )
  if (has(PlayMark.enums.ForceOut) && !forceOpen && !someForce) return undefined
  const counts = [0, 1, 2, 3].map(
    (origin) =>
      third === undefined ||
      (third.kind === ThirdOutKind.enums.TimePlay &&
        (order(origin) ?? 0) < (third.order ?? 0)),
  )
  const codes: Record<string, string> = {}
  for (const origin of [0, 1, 2, 3]) {
    const place = places[origin]
    const name = originNames[origin] ?? ""
    if (place === undefined) continue
    codes[name] = codeOf(place, counts[origin] ?? false)
  }
  const thirdName =
    third?.origin === undefined ? "-" : (originNames[third.origin] ?? "")
  const thirdOut =
    third === undefined ? "" : `${thirdName}/${third.kind ?? "-"}`
  return { counts, codes, thirdOut }
}

/** The last item of a list. */
const last = <A>(items: ReadonlyArray<A>): A | undefined =>
  items[items.length - 1]
