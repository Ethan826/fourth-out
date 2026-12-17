// What the strict decoder of a game's setup accepts and refuses (T03,
// property 1; coordinator rulings 3 and F6): a card has exactly nine
// slots and a player at each of the nine positions, a slot is 1 to 9, and
// an unknown or missing field anywhere is an error with its path.
import { describe, expect, it } from "@effect/vitest"
import { Option, Result } from "effect"
import {
  decodeGameSetup,
  encodeGameSetup,
  Team,
} from "../../src/domain/game.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import {
  noDesignatedHitter,
  pitcherAsDesignatedHitter,
  separateDesignatedHitter,
} from "../support/controls.ts"
import { without } from "../support/encoded.ts"
import { decoded, refusedAt } from "../support/issues.ts"

/** Where the decoder refuses a setup. */
const refused = (input: unknown) => refusedAt(decodeGameSetup(input))

const home = Team.enums.HomeTeam
const card = separateDesignatedHitter.lineups[home]

/** The setup with the home card changed. */
const withCard = (changed: object) => ({
  ...separateDesignatedHitter,
  lineups: { ...separateDesignatedHitter.lineups, [home]: { ...card, ...changed } },
})

describe("the setups of the three kinds of lineup", () => {
  it.each([
    ["separate designated hitter", separateDesignatedHitter],
    ["no designated hitter", noDesignatedHitter],
    ["pitcher as designated hitter", pitcherAsDesignatedHitter],
  ])("%s decodes and encodes back to its form", (_, setup) => {
    expect(decoded(encodeGameSetup(decoded(decodeGameSetup(setup))))).toEqual(setup)
  })

  it("no designated hitter decodes to an absent slot", () => {
    expect(
      decoded(decodeGameSetup(noDesignatedHitter)).lineups[
        Team.enums.VisitingTeam
      ].designatedHitterSlot,
    ).toEqual(Option.none())
  })
})

describe("shape", () => {
  it.each(["rulesProfile", "teams", "lineups"])("a missing %s", (field) => {
    const rest = without(separateDesignatedHitter, field)
    expect(refused(rest)).toEqual([[field]])
  })

  it("an unknown field at the top, in a team, in a card and in a player", () => {
    expect(refused({ ...separateDesignatedHitter, venue: "Memorial Stadium" })).toEqual([["venue"]])
    const teams = { ...separateDesignatedHitter.teams, [home]: { id: "BAL", name: "Orioles", league: "AL" } }
    expect(refused({ ...separateDesignatedHitter, teams })).toEqual([["teams", home, "league"]])
    expect(refused(withCard({ manager: "Weaver" }))).toEqual([["lineups", home, "manager"]])
    const slots = [{ ...card.slots[0], bats: "R" }, ...card.slots.slice(1)]
    expect(refused(withCard({ slots }))).toEqual([["lineups", home, "slots", 0, "bats"]])
  })

  it("a third team", () => {
    const teams = { ...separateDesignatedHitter.teams, neutralTeam: { id: "X", name: "X" } }
    expect(refused({ ...separateDesignatedHitter, teams })).toEqual([["teams", "neutralTeam"]])
  })

  it("a missing team, and a missing card", () => {
    const teams = without(separateDesignatedHitter.teams, home)
    expect(refused({ ...separateDesignatedHitter, teams })).toEqual([["teams", home]])
    const lineups = without(separateDesignatedHitter.lineups, home)
    expect(refused({ ...separateDesignatedHitter, lineups })).toEqual([["lineups", home]])
  })

  it("an empty identifier or name", () => {
    const teams = { ...separateDesignatedHitter.teams, [home]: { id: "", name: "Orioles" } }
    expect(refused({ ...separateDesignatedHitter, teams })).toEqual([["teams", home, "id"]])
    const slots = [{ ...card.slots[0], name: "" }, ...card.slots.slice(1)]
    expect(refused(withCard({ slots }))).toEqual([["lineups", home, "slots", 0, "name"]])
  })

  it("undefined, null and none for the designated hitter's slot", () => {
    for (const designatedHitterSlot of [undefined, null, "none"]) {
      expect(refused(withCard({ designatedHitterSlot }))).toEqual([["lineups", home, "designatedHitterSlot"]])
    }
  })
})

describe("range", () => {
  it("eight and ten batting slots", () => {
    expect(refused(withCard({ slots: card.slots.slice(0, 8) }))).toEqual([["lineups", home, "slots", 8]])
    expect(refused(withCard({ slots: [...card.slots, card.slots[0]] }))).toEqual([["lineups", home, "slots", 9]])
  })

  it("a missing position", () => {
    const fielders = without(card.fielders, FieldingPosition.enums.LeftField)
    expect(refused(withCard({ fielders }))).toEqual([
      ["lineups", home, "fielders", FieldingPosition.enums.LeftField],
    ])
  })

  it("a tenth position", () => {
    const fielders = { ...card.fielders, rover: card.slots[8] }
    expect(refused(withCard({ fielders }))).toEqual([["lineups", home, "fielders", "rover"]])
  })

  it("the designated hitter's slot 0, 10, 1.5, -1 and text; 1 and 9 decode", () => {
    for (const designatedHitterSlot of [0, 10, 1.5, -1, "9"]) {
      expect(refused(withCard({ designatedHitterSlot }))).toEqual([["lineups", home, "designatedHitterSlot"]])
    }
    for (const designatedHitterSlot of [1, 9]) {
      expect(Result.isSuccess(decodeGameSetup(withCard({ designatedHitterSlot })))).toBe(true)
    }
  })
})
