// The card check against a second check written from the set relations
// of design section 7.8 (test/features/lineup-oracle.ts): for a legal
// card of each kind with one player replaced, two players swapped between
// the order and the field, two fielders swapped, or nothing changed, both
// give the same first broken relation, or none. A property samples the
// changes; a sweep tries every distinct card they make, once each, from
// one decoded setup. Every player's name differs
// from his identifier, and names are shared, so a check that compared
// players by name would fail here too.
import { describe, expect, it } from "@effect/vitest"
import { Arbitrary, Option, Record as Rec, Result, Schema } from "effect"
import {
  IllegalLineupReasons,
  Teams,
  type GameSetup,
  type IllegalLineupReason,
  type Team,
} from "../../src/domain/game.ts"
import { FieldingPositions } from "../../src/domain/positions.ts"
import {
  checkLineupCards,
  IllegalLineupCard,
} from "../../src/features/lineup-card.ts"
import {
  fieldersOf,
  legalCard,
  player,
  positions,
  setupWith,
  slotsOf,
  type Card,
  type LineupKind,
} from "../support/cards.ts"
import { brokenRelations } from "./lineup-oracle.ts"

const kinds: ReadonlyArray<LineupKind> = ["none", "separate", "pitcherAsHitter"]

/** One change to a legal card, picked by small numbers. */
interface Change {
  readonly kind: number
  readonly change: number
  readonly at: number
  readonly other: number
  readonly pool: number
  readonly home: boolean
}

/** A whole number from 0 to `most`. */
const upTo = (most: number) => Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: most }))

const changes = Arbitrary.schema(
  Schema.Struct({
    kind: upTo(2),
    change: upTo(4),
    at: upTo(8),
    other: upTo(8),
    pool: upTo(12),
    home: Schema.Boolean,
  }),
)

/** A player of the card, x1 to x10, or one from outside it. */
const fromPool = (pool: number) =>
  pool < 10 ? player(`x${String(pool + 1)}`) : player(`outsider${String(pool)}`)

/** The position at an index. */
const positionAt = (index: number) => positions[index] ?? FieldingPositions.Pitcher

/** The card a change makes. */
const changedCard = ({ kind, change, at, other, pool }: Change): Card => {
  const card = legalCard(kinds[kind] ?? "none", "x")
  const slots = [...card.slots]
  const fielders = { ...card.fielders }
  const position = positionAt(at)
  const otherPosition = positionAt(other)
  if (change === 1) slots[at] = fromPool(pool)
  if (change === 2) fielders[position] = fromPool(pool)
  if (change === 3) {
    const batter = slots[at]
    const fielder = fielders[otherPosition]
    if (batter !== undefined) fielders[otherPosition] = batter
    slots[at] = fielder
  }
  if (change === 4) {
    const first = fielders[position]
    fielders[position] = fielders[otherPosition]
    fielders[otherPosition] = first
  }
  return { ...card, slots: slotsOf(slots), fielders }
}

/** How many names the generated players share among them. */
const sharedNames = 3

/**
 * A name for an identifier, never equal to it, and shared by every third
 * identifier, so a check that compared players by name would see
 * repeats and differences where the identifiers have none (claim V2).
 */
const nameFor = (id: string) =>
  `name${String(Number(id.replace(/\D/g, "")) % sharedNames)}`

/** A player renamed by {@link nameFor}. */
const renamed = ({ id }: Card["slots"][number]) => player(id, nameFor(id))

/** A card whose players carry names that are not their identifiers. */
const withNames = (card: Card): Card => ({
  ...card,
  slots: slotsOf(card.slots.map(renamed)),
  fielders: fieldersOf(positions.map((position) => renamed(card.fielders[position]))),
})

/** The legal card of the other team, with names. */
const otherCard = withNames(legalCard("separate", "y"))

/** One case: the changed card, with names, and the team it is on. */
interface Case {
  readonly card: Card
  readonly home: boolean
}

/** The case a change makes. */
const caseOf = (change: Change): Case => ({
  card: withNames(changedCard(change)),
  home: change.home,
})

/** The team a case's card is on. */
const teamOf = ({ home }: Case) => (home ? Teams.HomeTeam : Teams.VisitingTeam)

/** The setup of a case, decoded once. */
const setupOf = ({ card, home }: Case) =>
  home ? setupWith(otherCard, card) : setupWith(card, otherCard)

/** What the oracle expects of a setup: success, or the team and its first reason. */
const expected = (setup: GameSetup, team: Team) =>
  Option.match(Option.fromNullishOr(brokenRelations(setup.lineups[team])[0]), {
    onNone: () => Result.succeed(setup),
    onSome: (reason: IllegalLineupReason) => Result.fail(new IllegalLineupCard({ team, reason })),
  })

/** The check's answer and the oracle's for a case, from one decoded setup. */
const answers = (each: Case) => {
  const setup = setupOf(each)
  return { actual: checkLineupCards(setup), expected: expected(setup, teamOf(each)) }
}

/** The whole numbers below `count`. */
const below = (count: number) => Array.from({ length: count }, (_, index) => index)

/**
 * Every change of the sweep: each kind, change, position, other position
 * and pool player, on the team that the parity of the two positions picks.
 */
const everyChange: ReadonlyArray<Change> = below(3).flatMap((kind) =>
  below(5).flatMap((change) =>
    below(9).flatMap((at) =>
      below(9).flatMap((other) =>
        below(13).map((pool) => ({ kind, change, at, other, pool, home: (at + other) % 2 === 0 })),
      ),
    ),
  ),
)

/** How many changes the sweep enumerates: 3 × 5 × 9 × 9 × 13. */
const sweptChanges = 15_795

/**
 * How many distinct cases they make (review mxq72spc-54wzcz, F1). The sweep
 * once checked all 15,795 changes and decoded each setup twice; it now
 * checks each of these once, from one decoded setup.
 */
const sweptCases = 1_600

/** A case with the number of the first change that made it. */
interface SweptCase {
  readonly each: Case
  readonly change: number
}

/** A swept case keyed by its encoded form. */
const keyed = (change: Change): readonly [string, SweptCase] => {
  const each = caseOf(change)
  return [JSON.stringify(each), { each, change: change.change }]
}

/**
 * The distinct cases among `everyChange`. Many changes make the same card
 * on the same team, since a change reads only some of its numbers, so the
 * sweep keys each case by its encoded form and keeps the first change that
 * made it.
 */
const distinctCases: ReadonlyArray<SweptCase> = [
  ...new Map([...everyChange].reverse().map(keyed)).values(),
]

describe("the card check agrees with the set relations of section 7.8", () => {
  it.prop(
    "for a generated change to a legal card",
    [changes],
    ([change]) => {
      const { actual, expected: wanted } = answers(caseOf(change))
      expect(actual).toEqual(wanted)
    },
    { arbitrary: { runs: 500 } },
  )

  it("for every change, with legal and illegal cards of every reason among them", () => {
    const outcomes = new Map<string, number>()
    expect([everyChange.length, distinctCases.length]).toEqual([sweptChanges, sweptCases])
    for (const { each, change } of distinctCases) {
      const { actual, expected: wanted } = answers(each)
      expect(actual).toEqual(wanted)
      const key = Result.match(actual, {
        onSuccess: () => `accepted ${String(change)}`,
        onFailure: ({ reason }) => reason,
      })
      outcomes.set(key, (outcomes.get(key) ?? 0) + 1)
    }
    expect([...outcomes.keys()].sort()).toEqual(
      [
        "accepted 0",
        "accepted 1",
        "accepted 2",
        "accepted 3",
        "accepted 4",
        ...Rec.values(IllegalLineupReasons),
      ].sort(),
    )
  })
})
