// What the strict decoder of a game event refuses, shape layer (T03,
// property 1; coordinator rulings F5 and F6): a missing field, a missing
// tag and an unknown field for each kind, unknown keys in nested values,
// a number written as text, an empty required list, an empty PlayerId,
// and undefined, null or "none" where only absence is allowed. Each case
// changes one fact of a fixed control and asserts the path of the error.
import { describe, expect, it } from "@effect/vitest"
import { Record as Rec } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import {
  adjustmentControl,
  batterPlayControl,
  caughtStealingPart,
  commentControl,
  eventControls,
  homeOutcome,
  observedCountControl,
  outOutcome,
  overrideControl,
  reachedOutcome,
  runnerPlayControl,
  substitutionControl,
} from "../support/controls.ts"
import { without } from "../support/encoded.ts"
import { refused, withOutcome, withPart } from "../support/event-refusals.ts"

/** The one optional field of an event: a batter play's batted ball. */
const optionalFields = ["battedBall"]

/** Each control's required fields, for the missing-field cases. */
const fieldsOf = Rec.map(eventControls, (control) =>
  Object.keys(control).filter(
    (key) => key !== "_tag" && !optionalFields.includes(key),
  ),
)

describe("fields of each kind", () => {
  it.each(Object.entries(eventControls))("%s: an unknown field", (_, control) => {
    expect(refused({ ...control, spin: 2400 })).toEqual([["spin"]])
  })

  it.each(Object.entries(eventControls))("%s: the tag missing", (_, control) => {
    // With no tag the union has no member to try, so the issue is at the
    // value itself, as for an unknown tag (ruling R2).
    expect(refused(without(control, "_tag"))).toEqual([[]])
  })

  it.each(
    Object.entries(eventControls).flatMap(([kind, control]) =>
      (fieldsOf[kind] ?? []).map((field) => [kind, field, control] as const),
    ),
  )("%s: the field %s missing", (_, field, control) => {
    expect(refused(without(control, field))).toEqual([[field]])
  })

  it("the adjustment has no field to miss, and refuses any", () => {
    expect(Object.keys(adjustmentControl)).toEqual(["_tag"])
    expect(refused({ ...adjustmentControl, slot: 3 })).toEqual([["slot"]])
  })
})

describe("nested values", () => {
  it("an unknown field in a player, an outcome, a part, a handler and a role", () => {
    expect(
      refused({
        ...substitutionControl,
        player: { id: "pr", name: "PR", bats: "L" },
      }),
    ).toEqual([["player", "bats"]])
    expect(
      refused(withOutcome(Base.enums.First, { ...reachedOutcome, safe: true })),
    ).toEqual([["runners", Base.enums.First, "safe"]])
    expect(refused(withPart({ ...caughtStealingPart, catcherArm: 1 }))).toEqual(
      [["parts", 0, "catcherArm"]],
    )
    const group = {
      handlers: [
        {
          position: FieldingPosition.enums.Catcher,
          madeError: false,
          assist: true,
        },
      ],
      throwingError: false,
    }
    expect(
      refused(
        withOutcome(Base.enums.First, { ...reachedOutcome, credits: [group] }),
      ),
    ).toEqual([
      ["runners", Base.enums.First, "credits", 0, "handlers", 0, "assist"],
    ])
    expect(
      refused({
        ...substitutionControl,
        role: { ...substitutionControl.role, slot: 9 },
      }),
    ).toEqual([["role", "slot"]])
  })

  it("an unknown field in a batted ball and in the outcomes", () => {
    expect(refused({ ...batterPlayControl, battedBall: { location: "7", depth: "deep" } })).toEqual([["battedBall", "depth"]])
    expect(refused({ ...runnerPlayControl, runners: { ...runnerPlayControl.runners, fourth: homeOutcome } })).toEqual([["runners", "fourth"]])
  })
})

describe("values of the wrong kind", () => {
  it("a number written as text", () => {
    expect(refused({ ...observedCountControl, balls: "2" })).toEqual([
      ["balls"],
    ])
    expect(refused({ ...substitutionControl, slot: "9" })).toEqual([["slot"]])
    expect(
      refused(withOutcome(Base.enums.First, { ...outOutcome, order: "2" })),
    ).toEqual([["runners", Base.enums.First, "order"]])
  })

  it("an empty list where one item is required", () => {
    // A nonempty list reports its missing first item (ruling R2).
    expect(refused({ ...runnerPlayControl, parts: [] })).toEqual([["parts", 0]])
    const group = { handlers: [], throwingError: false }
    expect(
      refused(
        withOutcome(Base.enums.First, { ...reachedOutcome, credits: [group] }),
      ),
    ).toEqual([["runners", Base.enums.First, "credits", 0, "handlers", 0]])
  })

  it("an empty PlayerId", () => {
    expect(refused({ ...batterPlayControl, assertedBatter: "" })).toEqual([["assertedBatter"]])
    expect(refused({ ...overrideControl, responsiblePitcher: "" })).toEqual([["responsiblePitcher"]])
    expect(refused({ ...substitutionControl, player: { id: "", name: "PR" } })).toEqual([["player", "id"]])
  })

  it("an empty name and an empty location", () => {
    expect(refused({ ...substitutionControl, player: { id: "pr", name: "" } })).toEqual([["player", "name"]])
    expect(refused({ ...batterPlayControl, battedBall: { location: "" } })).toEqual([["battedBall", "location"]])
  })

  it("undefined, null and none where only absence is allowed", () => {
    expect(refused({ ...batterPlayControl, battedBall: undefined })).toEqual([
      ["battedBall"],
    ])
    expect(refused({ ...batterPlayControl, battedBall: null })).toEqual([
      ["battedBall"],
    ])
    expect(
      refused({
        ...batterPlayControl,
        battedBall: { type: null, location: "7" },
      }),
    ).toEqual([["battedBall", "type"]])
    expect(refused({ ...substitutionControl, slot: "none" })).toEqual([
      ["slot"],
    ])
    expect(refused({ ...substitutionControl, slot: null })).toEqual([["slot"]])
    expect(
      refused(withOutcome(Base.enums.Third, { ...homeOutcome, rbi: "none" })),
    ).toEqual([["runners", Base.enums.Third, "rbi"]])
    expect(
      refused(
        withOutcome(Base.enums.First, { ...outOutcome, order: undefined }),
      ),
    ).toEqual([["runners", Base.enums.First, "order"]])
    expect(
      refused({ ...batterPlayControl, runners: { [Base.enums.First]: null } }),
    ).toEqual([["runners", Base.enums.First]])
  })

  it("a comment's text that is not text", () => {
    expect(refused({ ...commentControl, text: 3 })).toEqual([["text"]])
  })
})
