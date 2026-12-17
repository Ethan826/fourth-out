// The card check (T03, property 3; design section 7.8; claim R10, the
// lineup-card part): `checkLineupCards` succeeds exactly when both cards
// meet the relations, and otherwise reports one broken relation, the
// visitors' card first and then the order of `IllegalLineupReason`
// (coordinator ruling 5). Players are compared by identifier alone.
import { describe, expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import {
  IllegalLineupReason,
  Team,
} from "../../src/domain/game.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import {
  checkLineupCards,
  IllegalLineupCard,
  lineupFault,
} from "../../src/features/lineup-card.ts"
import {
  legalCard,
  player,
  setupWith,
  slotsOf,
  type Card,
  type LineupKind,
} from "../support/cards.ts"
import { brokenRelations } from "./lineup-oracle.ts"

const kinds: ReadonlyArray<LineupKind> = ["none", "separate", "pitcherAsHitter"]
const teams: ReadonlyArray<Team> = [
  Team.enums.VisitingTeam,
  Team.enums.HomeTeam,
]
const { LeftField, Shortstop } = FieldingPosition.enums

/** The setup with `card` for `team`, and a legal card for the other. */
const setupFor = (team: Team, card: Card) =>
  team === Team.enums.VisitingTeam
    ? setupWith(card, legalCard("separate", "h"))
    : setupWith(legalCard("separate", "v"), card)

/** What the check reports for a setup: success, or the team and reason. */
const reported = (visitors: Card, home: Card) =>
  Result.match(checkLineupCards(setupWith(visitors, home)), {
    onSuccess: () => "accepted" as const,
    onFailure: ({ team, reason }) => ({ team, reason }),
  })

/** A card's fault and the relations it breaks, by the oracle. */
const faultsOf = (card: Card) => {
  const lineup = setupWith(card, card).lineups[Team.enums.HomeTeam]
  return { fault: lineupFault(lineup), broken: brokenRelations(lineup) }
}

/** The card with one slot changed. */
const withSlot = (card: Card, index: number, changed: Card["slots"][number]): Card => ({
  ...card,
  slots: slotsOf(card.slots.map((each, at) => (at === index ? changed : each))),
})

/** The card with one position changed. */
const withFielder = (card: Card, position: keyof Card["fielders"], changed: Card["slots"][number]): Card => ({
  ...card,
  fielders: { ...card.fielders, [position]: changed },
})

/** One failing card for each reason, built from a legal card. */
const failing: ReadonlyArray<
  readonly [IllegalLineupReason, (prefix: string) => Card]
> = [
  [
    IllegalLineupReason.enums.DuplicateBatter,
    (p) => withSlot(legalCard("none", p), 1, player(`${p}1`)),
  ],
  [
    IllegalLineupReason.enums.BattersAreNotFielders,
    (p) => withFielder(legalCard("none", p), LeftField, player("stranger")),
  ],
  [
    IllegalLineupReason.enums.DesignatedHitterFields,
    (p) => withFielder(legalCard("separate", p), LeftField, player(`${p}9`)),
  ],
  [
    IllegalLineupReason.enums.PitcherBats,
    (p) => withSlot(legalCard("separate", p), 0, player(`${p}10`)),
  ],
  [
    IllegalLineupReason.enums.BattingAndFieldingDiffer,
    (p) => withFielder(legalCard("separate", p), LeftField, player("stranger")),
  ],
]

describe("accepted cards", () => {
  it.each(kinds.flatMap((kind) => teams.map((team) => [kind, team] as const)))(
    "%s, for %s",
    (kind, team) => {
      const setup = setupFor(team, legalCard(kind, "x"))
      expect(checkLineupCards(setup)).toEqual(Result.succeed(setup))
    },
  )
})

describe("one failing card for each reason", () => {
  it.each(failing.flatMap(([reason, build]) => teams.map((team) => [reason, team, build] as const)))(
    "%s, for %s",
    (reason, team, build) => {
      expect(checkLineupCards(setupFor(team, build("x")))).toEqual(
        Result.fail(new IllegalLineupCard({ team, reason })),
      )
    },
  )

  it("each failing card breaks its reason first, by the oracle too", () => {
    failing.forEach(([reason, build]) => {
      expect(
        brokenRelations(
          setupWith(build("x"), build("x")).lineups[Team.enums.HomeTeam],
        )[0],
      ).toBe(reason)
    })
  })
})

describe("the order of reasons", () => {
  it("both cards wrong: the visitors', though the home card's reason is earlier", () => {
    const visitors = withFielder(legalCard("separate", "v"), LeftField, player("stranger"))
    const home = withSlot(legalCard("none", "h"), 1, player("h1"))
    expect(reported(visitors, home)).toEqual({
      team: Team.enums.VisitingTeam,
      reason: IllegalLineupReason.enums.BattingAndFieldingDiffer,
    })
  })

  it("two reasons on one card: the first in the order", () => {
    // A separate DH; the pitcher x10 also bats first in place of x1, who
    // still fields. Broken: P bats in a slot other than D's, and B minus D
    // ({x10, x2..x8}) differs from F minus P ({x1..x8}).
    const card = withSlot(legalCard("separate", "x"), 0, player("x10"))
    const { fault, broken } = faultsOf(card)
    expect(broken).toEqual([
      IllegalLineupReason.enums.PitcherBats,
      IllegalLineupReason.enums.BattingAndFieldingDiffer,
    ])
    expect(fault).toEqual(Option.some(IllegalLineupReason.enums.PitcherBats))
  })
})

describe("one player at two positions", () => {
  it("no DH: x1 at shortstop and left field; B has nine, F eight, so B differs from F", () => {
    const card = withFielder(legalCard("none", "x"), LeftField, player("x1"))
    expect(faultsOf(card).fault).toEqual(
      Option.some(IllegalLineupReason.enums.BattersAreNotFielders),
    )
  })

  it("separate DH: x1 at catcher and left field; B minus D is x1..x8, F minus P lacks x6", () => {
    const card = withFielder(
      legalCard("separate", "x"),
      LeftField,
      player("x1"),
    )
    expect(faultsOf(card).fault).toEqual(
      Option.some(IllegalLineupReason.enums.BattingAndFieldingDiffer),
    )
  })

  it("pitcher as DH: x9 also at shortstop, a position other than pitcher", () => {
    const card = withFielder(legalCard("pitcherAsHitter", "x"), Shortstop, player("x9"))
    expect(faultsOf(card)).toEqual({
      fault: Option.some(IllegalLineupReason.enums.DesignatedHitterFields),
      broken: [
        IllegalLineupReason.enums.DesignatedHitterFields,
        IllegalLineupReason.enums.BattingAndFieldingDiffer,
      ],
    })
  })
})

describe("players are compared by identifier alone (claim V2)", () => {
  it("one identifier under two names is one player", () => {
    const card = withFielder(
      legalCard("none", "x"),
      LeftField,
      player("x6", "X Six, Senior"),
    )
    expect(faultsOf(card).fault).toEqual(Option.none())
    const twice = withSlot(
      legalCard("none", "x"),
      1,
      player("x1", "Another Name"),
    )
    expect(faultsOf(twice).fault).toEqual(
      Option.some(IllegalLineupReason.enums.DuplicateBatter),
    )
  })

  it("two identifiers under one name are two players", () => {
    const sameName = withSlot(
      withSlot(legalCard("none", "x"), 0, player("x1", "Pat Smith")),
      1,
      player("x2", "Pat Smith"),
    )
    const named = withFielder(
      withFielder(
        sameName,
        FieldingPosition.enums.Catcher,
        player("x1", "Pat Smith"),
      ),
      FieldingPosition.enums.FirstBase,
      player("x2", "Pat Smith"),
    )
    expect(faultsOf(named).fault).toEqual(Option.none())
  })
})
