import { Arbitrary, Array as Arr, Option, Schema } from "effect"
import { Base, PlateBase, RunnerOrigin } from "../../src/domain/bases.ts"
import { ClickButton } from "../../src/domain/click-button.ts"
import { ClickEntryKind, type ClickEntry, type PlayClick } from "../../src/domain/click-play.ts"
import { Half } from "../../src/domain/game.ts"
import type { LikelyPlace } from "../../src/domain/likely-results.ts"
import { PitchOutcome } from "../../src/domain/pitch.ts"
import { FieldingPosition } from "../../src/domain/positions.ts"
import type { GameState } from "../../src/domain/state.ts"
import { usualEntry } from "../../src/features/click-usual.ts"
import { pitch } from "../support/encoded.ts"
import { shuffled } from "../support/orders.ts"
import { after, at, seeded } from "../support/step.ts"

const { First, Second, Third } = Base.enums
const home = PlateBase.enums.HomePlate
const batter = RunnerOrigin.enums.Batter
const buttons = ClickButton.enums
const bases = [First, Second, Third]
const destinations = [First, Second, Third, home]
const players = { [First]: "v6", [Second]: "v7", [Third]: "v8" }
const early = seeded({ bases: players })
const late = seeded({ bases: { [First]: "d6", [Second]: "d7", [Third]: "d8" },
  half: Half.enums.Bottom, inning: 9 })
const hitBases: Readonly<Partial<Record<ClickButton, number>>> = {
  [buttons.Single]: 1, [buttons.Double]: 2, [buttons.Triple]: 3,
}
const outButtons: ReadonlyArray<ClickButton> = [
  buttons.Ground, buttons.Bunt, buttons.Line, buttons.Fly, buttons.Pop,
]
const runnerButtons: ReadonlyArray<ClickButton> = [
  buttons.Steal, buttons.CaughtStealing, buttons.Pickoff, buttons.PickoffCaughtStealing,
  buttons.WildPitch, buttons.PassedBall, buttons.Balk, buttons.DefensiveIndifference,
  buttons.OtherAdvance,
]
const targeted: ReadonlyArray<ClickButton> = [
  buttons.Steal, buttons.CaughtStealing, buttons.Pickoff, buttons.PickoffCaughtStealing,
]
const number = (maximum: number) => Schema.Int.check(Schema.isBetween({ minimum: 0, maximum }))
const moves = Schema.Struct({ distance: number(23), putout: number(3), error: Schema.Boolean })
const drawSchema = Schema.Struct({
  mask: number(7),
  outs: number(2),
  inning: number(7),
  finish: number(7),
  fielders: Schema.Array(FieldingPosition).check(Schema.isMaxLength(4)),
  order: number(9999),
  manual: Schema.Boolean,
  moves: Schema.Tuple([moves, moves, moves, moves]),
})
type Draw = typeof drawSchema.Type
type Move = typeof moves.Type

/** Choices for all participants, sampled independently before building a play. */
export const clickDraw = Arbitrary.schema(drawSchema)

/** Every button gets the same number of independently drawn cases. */
export const allButtons = Object.values(buttons)

/** The entry paired with its independent participant list and scoring situation. */
export interface GeneratedClick {
  readonly state: GameState
  readonly click: PlayClick
  readonly entry: ClickEntry
  readonly people: ReadonlyArray<readonly [RunnerOrigin, LikelyPlace]>
  readonly walkOffPossible: boolean
}

/** Number the bases in running order, with home fourth. */
export const rank = (base: PlateBase) => destinations.indexOf(base) + 1

const place = (distance: number, retired: boolean, onError: boolean): LikelyPlace =>
  ({ base: Arr.get(destinations, distance - 1).pipe(Option.getOrElse(() => home)),
    retired, onError })

/** Seed any base occupancy and outs, with marked tied home ninths. */
const stateFor = (button: ClickButton, draw: Draw): GameState => {
  const template = draw.finish === 0 ? late : early
  const needsRunner = button === buttons.FieldersChoice || runnerButtons.includes(button)
  const mask = needsRunner ? Math.max(1, draw.mask) : draw.mask
  const occupied = (base: Base) =>
    (mask & (1 << (rank(base) - 1))) === 0 ? Option.none() : template.bases[base]
  return {
    ...template, inning: template === late ? late.inning : 1 + draw.inning, outs: draw.outs,
    bases: { [First]: occupied(First), [Second]: occupied(Second), [Third]: occupied(Third) },
  }
}

const occupiedBy = ({ bases: held }: GameState) =>
  bases.filter((base) => Option.isSome(held[base]))

const batterPlace = (button: ClickButton, move: Move, hasRunners: boolean): LikelyPlace => {
  if (outButtons.includes(button)) return place(1, true, false)
  const hit = hitBases[button] ?? 1
  const stretching = button !== buttons.FieldersChoice && move.putout === 0 &&
    (hit < rank(Third) || !hasRunners)
  const extraOnError = hitBases[button] !== undefined && move.error && move.distance % 2 === 0
  return place(hit + Number(stretching || extraOnError), stretching && !extraOnError, extraOnError)
}

interface RunningSpace {
  readonly ceiling: number
  readonly outsLeft: number
}

const nextSpace = (space: RunningSpace, end: LikelyPlace): RunningSpace => ({
  ceiling: end.retired || end.base === home ? space.ceiling : rank(end.base) - 1,
  outsLeft: space.outsLeft - Number(end.retired),
})

const anySafe = (low: number, high: number, move: Move, origin: number) => {
  const distance = low + move.distance % (high - low + 1)
  return place(distance, false, move.error && distance > origin)
}

/** Give room to everyone still behind, reserving outs for the batter. */
const ballInPlayRunners = (
  state: GameState, batterEnd: LikelyPlace, draws: Draw["moves"],
) => {
  const occupied = occupiedBy(state)
  const floor = rank(batterEnd.base)
  let space = { ceiling: 4, outsLeft: 3 - state.outs - Number(batterEnd.retired) }
  return occupied.map((origin, index) => ({ origin, index })).reverse().map(({ origin, index }) => {
    const move = draws[rank(origin) - 1] ?? draws[0]
    const low = Math.min(4, Math.max(rank(origin), floor + index + 1))
    const end = space.outsLeft > 0 && move.putout === 0
      ? place(Math.min(4, rank(origin) + 1), true, move.error)
      : anySafe(low, space.ceiling, move, rank(origin))
    space = nextSpace(space, end)
    return end
  }).reverse()
}

const targetedPlace = (
  button: ClickButton, origin: Base, move: Move,
): readonly [PlateBase, LikelyPlace] => {
  const pickoff = button === buttons.Pickoff
  const steal = button === buttons.Steal
  const target = place(rank(origin) + Number(!pickoff), false, false)
  if (steal) return [target.base, { ...target, onError: move.error }]
  const end = move.error ? place(rank(target.base) + Number(pickoff), false, true)
    : { ...target, retired: true }
  return [target.base, end]
}

const awardedOrOpen = (button: ClickButton, origin: Base, ceiling: number, move: Move) => {
  if (button !== buttons.Balk) return anySafe(rank(origin) + 1, 4, move, rank(origin))
  const extra = move.error && move.distance % 2 === 0 && rank(origin) + 1 < ceiling
  return place(rank(origin) + 1 + Number(extra), false, extra)
}

const runnerEntry = (state: GameState, button: ClickButton, draw: Draw) => {
  const occupied = occupiedBy(state)
  const lead = occupied.at(-1)
  const move = draw.moves[3]
  if (lead !== undefined && targeted.includes(button)) {
    const [target, end] = targetedPlace(button, lead, move)
    const runners = occupied.map((base) =>
      base === lead ? end : place(rank(base), false, false))
    return { runners, partBases: Option.some([target]), batter: Option.none<LikelyPlace>() }
  }
  let space = { ceiling: 4, outsLeft: 3 - state.outs }
  const runners = occupied.slice().reverse().map((origin) => {
    const runnerDraw = draw.moves[rank(origin) - 1] ?? draw.moves[0]
    const end = button === buttons.Balk || origin === lead
      ? awardedOrOpen(button, origin, space.ceiling, runnerDraw)
      : anySafe(rank(origin), space.ceiling, runnerDraw, rank(origin))
    space = nextSpace(space, end)
    return end
  }).reverse()
  return { runners, partBases: Option.some(Arr.empty<PlateBase>()), batter: Option.none<LikelyPlace>() }
}

const placesFor = (state: GameState, button: ClickButton, draw: Draw) =>
  Option.match(usualEntry(state, button), {
    onNone: () => tablePlaces(state, button, draw),
    onSome: (entry) => button === buttons.Strikeout && Option.isSome(state.bases[First])
      ? { ...entry, runners: occupiedBy(state).map((base) => place(rank(base) + 1, false, false)) }
      : entry,
  })

const tablePlaces = (state: GameState, button: ClickButton, draw: Draw) => {
  if (runnerButtons.includes(button)) return runnerEntry(state, button, draw)
  const end = batterPlace(button, draw.moves[3], occupiedBy(state).length > 0)
  return { runners: ballInPlayRunners(state, end, draw.moves),
    partBases: Option.none<ReadonlyArray<PlateBase>>(), batter: Option.some(end) }
}

/** Build a legal play lead runner first, then attach a generated order of outs. */
export const generateClick = (button: ClickButton, draw: Draw): GeneratedClick => {
  const initial = stateFor(button, draw)
  const state = draw.order % 3 === 0
    ? after(initial, at("3@A#0", pitch(PitchOutcome.enums.Unknown))) : initial
  const places = placesFor(state, button, draw)
  const people = Arr.appendAll(
    Arr.map(Arr.fromOption(places.batter), (end): readonly [RunnerOrigin, LikelyPlace] => [batter, end]),
    Arr.zip(occupiedBy(state), places.runners),
  )
  const outs = people.filter(([, end]) => end.retired).map(([origin]) => origin)
  const outOrder = shuffled(outs, draw.order)
  const _tag = draw.manual ? ClickEntryKind.enums.HandSet : ClickEntryKind.enums.Table
  const chain = draw.manual || outButtons.includes(button) ? outOrder : Arr.empty<RunnerOrigin>()
  return { state, click: { button, fielders: draw.fielders }, people,
    entry: { ...places, _tag, outOrder: chain }, walkOffPossible: draw.finish === 0 }
}

/** End the half on two outs with a crossing, exercising both hand-set orders. */
export const generateTimingClicks = (draw: Draw): ReadonlyArray<GeneratedClick> => {
  const button = Arr.get(outButtons, draw.order % outButtons.length)
    .pipe(Option.getOrElse(() => buttons.Ground))
  const mask = draw.mask % 2 === 0 ? 5 : 6
  const [first, second, third, batter] = draw.moves
  const fixture = generateClick(button, {
    ...draw, outs: 1, finish: 2, manual: true, mask,
    moves: [{ ...first, putout: 0 }, { ...second, putout: 0 },
      { ...third, distance: 1, putout: 1 }, batter],
  })
  const { entry } = fixture
  return [fixture, { ...fixture, entry: { ...entry, outOrder: Arr.reverse(entry.outOrder) } }]
}
