// Property P14 (design section 14, claim R6; coordinator ruling R1, item
// 8). For generated third-out plays with a crossing: a swap of the
// orders of the crossing and a time-play third out flips whether the run
// counts, and the same swap never changes it when the third out is a
// force or the batter before first. With the crossing ordered first,
// `forceRemovedAtOut` on a forced runner's third out at or before his
// forced base turns `force` into `timePlay`, and on the batter's third
// out at first turns `batterBeforeFirst` into `timePlay`; the run then
// counts. The flag is set only where the play stays valid. The pairs F0
// and O, O and R, and T0 and T1 of section 13.9 are always included.
import { describe, expect, it } from "@effect/vitest"
import { Arbitrary, Option, Result, Schema } from "effect"
import { Base, PlateBase, RunnerOrigin } from "../../src/domain/bases.ts"
import { BatterResult, ThirdOutKind } from "../../src/domain/plays.ts"
import { step } from "../../src/features/step.ts"
import { chooser, shuffled, type Choose } from "../support/choices.ts"
import { home, out, play, reached } from "../support/plays.ts"
import { codesOf, success, thirdOutOf } from "../support/resolved.ts"
import { at, seeded, type Seed } from "../support/step.ts"
import { rowsOf } from "../support/step-rows.ts"
import * as s9 from "../support/worked/section-13-9.ts"

/** One runner's part in a generated play: place, order, removed force. */
interface Part {
  readonly place: number
  readonly order: number | undefined
  readonly removed: boolean
}

/** A generated play: the state's outs and runners, and each part. */
interface Built {
  readonly outs: number
  readonly onBase: ReadonlyArray<number>
  readonly parts: ReadonlyMap<number, Part>
}

const names = [
  RunnerOrigin.enums.Batter,
  Base.enums.First,
  Base.enums.Second,
  Base.enums.Third,
]
const players = ["", "d5", "d6", "d7"]
const baseNames = [
  Base.enums.First,
  Base.enums.Second,
  Base.enums.Third,
] as const

/** A base by number, 1 to 3. */
const baseAt = (place: number) => baseNames[place - 1] ?? Base.enums.First

/** A place an out is made, by number, 1 to 4. */
const plateAt = (place: number) =>
  place === 4 ? PlateBase.enums.HomePlate : baseAt(place)

/**
 * A third-out play with a crossing: the lead runner crosses, enough of
 * the others are out to end the half, and the rest advance one base;
 * the outs and the crossing are in a random order.
 */
const build = (choose: Choose): Built => {
  const mask = choose(7) + 1
  const onBase = [1, 2, 3].filter(
    (_, index) => Math.floor(mask / 2 ** index) % 2 === 1,
  )
  const lead = Math.max(...onBase)
  const others = shuffled(choose, [0, ...onBase.filter((o) => o !== lead)])
  const outs = Math.max(choose(3), 3 - others.length)
  const outOrigins = others.slice(0, 3 - outs)
  const moments = [lead, ...outOrigins]
  const orders = shuffled(choose, moments.map((_, index) => index + 1))
  const parts = new Map<number, Part>()
  const orderOf = (origin: number) => orders[moments.indexOf(origin)]
  parts.set(lead, { place: 4, order: orderOf(lead), removed: false })
  for (const origin of others) {
    const isOut = outOrigins.includes(origin)
    const beyond = origin > 0 && choose(3) === 0 ? 2 : 1
    const place = isOut ? -Math.min(origin + beyond, 4) : origin + 1
    const order = isOut ? orderOf(origin) : undefined
    parts.set(origin, { place, order, removed: false })
  }
  return { outs, onBase, parts }
}

/** A part as a stated outcome. */
const outcomeOf = ({ place, order, removed }: Part) => {
  if (place === 4) return home(order)
  if (place > 0) return reached(baseAt(place))
  const more = removed ? { forceRemovedAtOut: true as const } : {}
  const ordered = order === undefined ? {} : { order }
  return out(plateAt(-place), { ...ordered, ...more })
}

/** The state and the step's result for a built play. */
const stepped = (built: Built) => {
  const bases: Record<string, string> = {}
  for (const origin of built.onBase) {
    bases[names[origin] ?? ""] = players[origin] ?? ""
  }
  const seed: Seed = { outs: built.outs, bases }
  const runners: Record<string, ReturnType<typeof outcomeOf>> = {}
  for (const [origin, part] of built.parts) {
    runners[names[origin] ?? ""] = outcomeOf(part)
  }
  const batterOut = (built.parts.get(0)?.place ?? 1) < 0
  const result = batterOut
    ? BatterResult.enums.FieldedOut
    : BatterResult.enums.FieldersChoice
  const event = at("2@A#0", play(result, "d1", { runners }))
  return success(step(seeded(seed), event))
}

/** The crossing's code and the third out's kind, origin and codes. */
const readOf = (built: Built) => {
  const applied = stepped(built)
  const third = Option.getOrUndefined(thirdOutOf(applied))
  const lead = Math.max(...built.onBase)
  const codes = codesOf(applied)
  return {
    run: codes[names[lead] ?? ""],
    kind: Option.getOrUndefined(third?.kind ?? Option.none()),
    origin: Option.getOrUndefined(third?.origin ?? Option.none()),
    codes,
  }
}

/** The play with a part replaced. */
const withPart = (built: Built, origin: number, part: Part): Built => ({
  ...built,
  parts: new Map([...built.parts, [origin, part]]),
})

/** Asserts P14 on one built play. */
const checkP14 = (built: Built) => {
  const before = readOf(built)
  const lead = Math.max(...built.onBase)
  const third = names.indexOf(before.origin ?? RunnerOrigin.enums.Batter)
  const crossing = built.parts.get(lead)
  const out = built.parts.get(third)
  if (crossing?.order === undefined || out?.order === undefined) {
    return expect.unreachable("an unordered part")
  }
  const low = Math.min(crossing.order, out.order)
  const high = Math.max(crossing.order, out.order)
  const between = [...built.parts.values()].some(
    (each) =>
      each.place < 0 &&
      each.order !== undefined &&
      each.order > low &&
      each.order < high,
  )
  if (!between) {
    const swapped = withPart(
      withPart(built, lead, { ...crossing, order: out.order }),
      third,
      { ...out, order: crossing.order },
    )
    const after = readOf(swapped)
    expect(after.kind).toBe(before.kind)
    const flips = before.kind === ThirdOutKind.enums.TimePlay
    expect(after.run === before.run).toBe(!flips)
  }
  const removable =
    before.kind === ThirdOutKind.enums.Force ||
    (before.kind === ThirdOutKind.enums.BatterBeforeFirst && out.place === -1)
  if (removable && crossing.order < out.order) {
    expect(before.run).toBe("h")
    const flagged = readOf(withPart(built, third, { ...out, removed: true }))
    expect(flagged.kind).toBe(ThirdOutKind.enums.TimePlay)
    expect(flagged.codes).toEqual({ ...before.codes, [names[lead] ?? ""]: "H" })
  }
  return before.kind
}

/** Script numbers, one play each. */
const scripts = Arbitrary.array(
  Arbitrary.schema(
    Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 1_000_000 })),
  ),
  { minLength: 10, maxLength: 30 },
)

describe("property P14", () => {
  it.prop(
    "a swap flips a time play's run, and the flag turns a kind",
    [scripts],
    ([script]) => {
      for (const seed of script) checkP14(build(chooser(seed)))
    },
    { arbitrary: { runs: 40 } },
  )

  it("the fixed plays reach every kind", () => {
    const kinds = new Set(
      Array.from({ length: 200 }, (_, seed) => checkP14(build(chooser(seed)))),
    )
    expect([...kinds].sort()).toEqual(Object.values(ThirdOutKind.enums).sort())
  })
})

describe("property P14's fixed pairs (section 13.9)", () => {
  const last = (ledger: Parameters<typeof rowsOf>[0]) => {
    const rows = rowsOf(ledger)
    const result = rows[rows.length - 1]?.result
    if (result === undefined || Result.isFailure(result)) {
      return expect.unreachable("the step refused the event")
    }
    return result.success
  }
  const kindOf = (ledger: Parameters<typeof rowsOf>[0]) =>
    Option.flatMap(thirdOutOf(last(ledger)), (each) => each.kind)

  it("F0 and O: the flag turns force into a time play, the run in", () => {
    expect(kindOf(s9.onPrefixY.F0)).toEqual(
      Option.some(ThirdOutKind.enums.Force),
    )
    expect(kindOf(s9.onPrefixY.O)).toEqual(
      Option.some(ThirdOutKind.enums.TimePlay),
    )
  })

  it("O and R: the same touch, only the flag differs", () => {
    expect(codesOf(last(s9.onPrefixY.O))[Base.enums.Third]).toBe("H")
    expect(codesOf(last(s9.onPrefixY.R))[Base.enums.Third]).toBe("h")
  })

  it("T0 and T1: the batter's flag turns batterBeforeFirst", () => {
    expect(kindOf(s9.onPrefixZ.T0)).toEqual(
      Option.some(ThirdOutKind.enums.BatterBeforeFirst),
    )
    expect(kindOf(s9.onPrefixZ.T1)).toEqual(
      Option.some(ThirdOutKind.enums.TimePlay),
    )
  })
})
