// Type-level checks (coordinator rulings 3, F3 and F6): each state the
// rulings call impossible has no typed form. Each check is a constant
// whose declared type is `true` only when the type relation holds, so a
// wrong relation fails to compile; the test asserts the constants as
// well, so the file also runs.
import { describe, expect, it } from "@effect/vitest"
import type { Brand, HashSet, Option } from "effect"
import type {
  Base,
  DestinationKind,
  PlateBase,
  RunnerOrigin,
} from "../../src/domain/bases.ts"
import type { GameEvent, GameEventKind } from "../../src/domain/events.ts"
import type { GameSetup, Lineup, Team } from "../../src/domain/game.ts"
import type {
  BatterPlayOutcomes,
  RunnerOutcome,
  RunnerPlayOutcomes,
} from "../../src/domain/outcomes.ts"
import type { Player } from "../../src/domain/players.ts"
import type {
  BattedBallType,
  PlayMark,
  RunnerPlayKind,
} from "../../src/domain/plays.ts"
import type { FieldingPosition } from "../../src/domain/positions.ts"
import type { RunnerPlayPart } from "../../src/domain/runner-parts.ts"

/** `true` exactly when each of `A` and `B` is assignable to the other. */
type Equals<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false

/** `true` exactly when `T` has the key `K`. */
type Has<T, K extends PropertyKey> = K extends keyof T ? true : false

/** The member of a tagged union with tag `K`. */
type Tagged<U, K> = Extract<U, { readonly _tag: K }>

type Reached = Tagged<RunnerOutcome, typeof DestinationKind.enums.Reached>
type Home = Tagged<RunnerOutcome, typeof DestinationKind.enums.Home>
type Out = Tagged<RunnerOutcome, typeof DestinationKind.enums.Out>

const forceOnlyOnOut: [false, false, true] = [
  false satisfies Has<Reached, "forceRemovedAtOut">,
  false satisfies Has<Home, "forceRemovedAtOut">,
  true satisfies Has<Out, "forceRemovedAtOut">,
]
const forceIsTrueOrAbsent: Equals<Out["forceRemovedAtOut"], Option.Option<true>> = true
const orderOnlyOnHomeAndOut: [false, true, true] = [
  false satisfies Has<Reached, "order">,
  true satisfies Has<Home, "order">,
  true satisfies Has<Out, "order">,
]
const marksOnlyOnHome: [false, true, false, false, true, false] = [
  false satisfies Has<Reached, "rbi">,
  true satisfies Has<Home, "rbi">,
  false satisfies Has<Out, "rbi">,
  false satisfies Has<Reached, "runMark">,
  true satisfies Has<Home, "runMark">,
  false satisfies Has<Out, "runMark">,
]

type Part<K> = Tagged<RunnerPlayPart, K>
type StealTarget =
  | typeof Base.enums.Second
  | typeof Base.enums.Third
  | typeof PlateBase.enums.HomePlate
type PickoffBase =
  typeof Base.enums.First | typeof Base.enums.Second | typeof Base.enums.Third

const basesOfParts: [true, true, true, true] = [
  true satisfies Equals<
    Part<typeof RunnerPlayKind.enums.StolenBase>["base"],
    StealTarget
  >,
  true satisfies Equals<
    Part<typeof RunnerPlayKind.enums.CaughtStealing>["base"],
    StealTarget
  >,
  true satisfies Equals<
    Part<typeof RunnerPlayKind.enums.PickoffCaughtStealing>["base"],
    StealTarget
  >,
  true satisfies Equals<
    Part<typeof RunnerPlayKind.enums.Pickoff>["base"],
    PickoffBase
  >,
]
const noBaseOnOtherParts: [false, false, false, false, false] = [
  false satisfies Has<Part<typeof RunnerPlayKind.enums.Balk>, "base">,
  false satisfies Has<
    Part<typeof RunnerPlayKind.enums.DefensiveIndifference>,
    "base"
  >,
  false satisfies Has<Part<typeof RunnerPlayKind.enums.OtherAdvance>, "base">,
  false satisfies Has<Part<typeof RunnerPlayKind.enums.PassedBall>, "base">,
  false satisfies Has<Part<typeof RunnerPlayKind.enums.WildPitch>, "base">,
]

const batterOnlyOnBatterPlays: [false, true] = [
  false satisfies Has<RunnerPlayOutcomes, typeof RunnerOrigin.enums.Batter>,
  true satisfies Has<BatterPlayOutcomes, typeof RunnerOrigin.enums.Batter>,
]
const oneOutcomePerRunner: Equals<
  RunnerPlayOutcomes[typeof Base.enums.First],
  Option.Option<RunnerOutcome>
> = true

const adjustmentHasOnlyItsTag: Equals<
  Tagged<GameEvent, typeof GameEventKind.enums.BattingOrderAdjustment>,
  { readonly _tag: typeof GameEventKind.enums.BattingOrderAdjustment }
> = true

const nineSlots: Equals<
  Lineup["slots"],
  readonly [Player, Player, Player, Player, Player, Player, Player, Player, Player]
> = true
const everyPositionFilled: Equals<
  Lineup["fielders"],
  Readonly<Record<FieldingPosition, Player>>
> = true

/** `true` exactly when `A` is assignable to `B`. */
type Assignable<A, B> = [A] extends [B] ? true : false

/** The value an `Option` holds. */
type Value<T> = T extends Option.Option<infer A> ? A : never

type Substitution = Tagged<GameEvent, typeof GameEventKind.enums.Substitution>
type ObservedCount = Tagged<GameEvent, typeof GameEventKind.enums.ObservedCount>
type BatterPlay = Tagged<GameEvent, typeof GameEventKind.enums.BatterPlay>
type BattedBall = Value<BatterPlay["battedBall"]>
type TeamInfo = GameSetup["teams"][Team]

/** The key a brand adds to a type. */
type BrandKey = keyof Brand.Brand<string>

/** The keys of `T` apart from its brand. */
type Unbranded<T> = Exclude<keyof T, BrandKey>

/** `T` with its brand taken off: the same fields, with no check behind them. */
type Plain<T> = { readonly [K in Unbranded<T>]: T[K] }

// Ruling 3's bounds (review mxq6fkan-how1ag, F2): a plain number is no
// slot, count or order, so only a decoder or the schema's own checked
// constructor makes one.
const noPlainNumberIsBounded: [false, false, false, false, false, false] = [
  false satisfies Assignable<number, Value<Lineup["designatedHitterSlot"]>>,
  false satisfies Assignable<number, Value<Substitution["slot"]>>,
  false satisfies Assignable<number, ObservedCount["balls"]>,
  false satisfies Assignable<number, ObservedCount["strikes"]>,
  false satisfies Assignable<number, Value<Home["order"]>>,
  false satisfies Assignable<number, Value<Out["order"]>>,
]
// The nonempty strings: a plain string is no identifier, name or location.
const noPlainStringIsNonempty: [false, false, false, false, false] = [
  false satisfies Assignable<string, Player["id"]>,
  false satisfies Assignable<string, Player["name"]>,
  false satisfies Assignable<string, TeamInfo["id"]>,
  false satisfies Assignable<string, TeamInfo["name"]>,
  false satisfies Assignable<string, Value<BattedBall["location"]>>,
]
// Marks are a set (F3), and a batted ball's two facts are each an Option
// (F4).
const marksAreASet: Equals<BatterPlay["marks"], HashSet.HashSet<PlayMark>> =
  true
const marksAreNoList: false = false satisfies Assignable<
  ReadonlyArray<PlayMark>,
  BatterPlay["marks"]
>
const battedBallFactsAreOptions: [true, true, true] = [
  true satisfies Equals<BattedBall["type"], Option.Option<BattedBallType>>,
  true satisfies Assignable<BattedBall["location"], Option.Option<string>>,
  true satisfies Equals<Unbranded<BattedBall>, "type" | "location">,
]

// Review mxq72spc-54wzcz, F2: a rule that a check holds is in the type as
// a brand, so a value built without the check, such as a batted ball with
// neither fact or a substitution with no slot at a role that needs one,
// has no typed form; only a decoder or the checked `makeOption` gives one.
const checkedRulesAreBranded: [false, false] = [
  false satisfies Assignable<Plain<BattedBall>, BattedBall>,
  false satisfies Assignable<Plain<Substitution>, Substitution>,
]

describe("states the rulings call impossible have no type", () => {
  it("bounds, sets and absent facts are held by the decoded types", () => {
    expect([
      noPlainNumberIsBounded,
      noPlainStringIsNonempty,
      marksAreASet,
      marksAreNoList,
      battedBallFactsAreOptions,
      checkedRulesAreBranded,
    ]).toEqual([
      [false, false, false, false, false, false],
      [false, false, false, false, false],
      true,
      false,
      [true, true, true],
      [false, false],
    ])
  })

  it("compiles, and each relation holds", () => {
    expect([
      forceOnlyOnOut,
      forceIsTrueOrAbsent,
      orderOnlyOnHomeAndOut,
      marksOnlyOnHome,
      basesOfParts,
      noBaseOnOtherParts,
      batterOnlyOnBatterPlays,
      oneOutcomePerRunner,
      adjustmentHasOnlyItsTag,
      nineSlots,
      everyPositionFilled,
    ]).toEqual([
      [false, false, true],
      true,
      [false, true, true],
      [false, true, false, false, true, false],
      [true, true, true, true],
      [false, false, false, false, false],
      [false, true],
      true,
      true,
      true,
      true,
    ])
  })
})
