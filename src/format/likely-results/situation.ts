import {
  Array as Arr, Number as Num, Option, Record as Rec, Schema, String,
} from "effect"
import { constant } from "effect/Function"
import { Base, RunnerOrigin } from "../../domain/bases.ts"
import {
  LikelyOutCount, PlayButton, type LikelyEntry, type LikelySituation,
} from "../../domain/likely-results.ts"
import { FieldingPosition } from "../../domain/positions.ts"
import { digitsOf, fielderDigits } from "../retrosheet/digits.ts"

const buttonAlphabet = "ABCDEFGHIJKLMNOPQRS"
const buttons = Rec.values(PlayButton.enums)
const bases = Rec.values(Base.enums)
const positions = Rec.values(FieldingPosition.enums)
const secondBaseBit = 2
const thirdBaseBit = 4
const baseWeights: Readonly<Record<Base, number>> = {
  [Base.enums.First]: 1, [Base.enums.Second]: secondBaseBit,
  [Base.enums.Third]: thirdBaseBit,
}
const decodeOutCount = Schema.decodeUnknownOption(LikelyOutCount)
const button = PlayButton.enums
const outButtons: ReadonlyArray<PlayButton> =
  [button.Ground, button.Fly, button.Line, button.Pop, button.Bunt]
const runnerButtons: ReadonlyArray<PlayButton> = [
  button.Steal, button.CaughtStealing, button.WildPitch, button.PassedBall,
  button.Balk, button.Pickoff, button.PickoffCaughtStealing,
  button.DefensiveIndifference, button.OtherAdvance,
]

/** A compact key with button, outs, occupied-base mask and fielding digits. */
export const situationText = (situation: LikelySituation): string => {
  const index = Arr.findFirstIndex(buttons, (each) => each === situation.button)
  const symbol = Option.getOrElse(Option.flatMap(index, readSymbol),
    constant(String.empty))
  const mask = Num.ReducerSum.combineAll(Arr.map(situation.bases, baseWeight))
  const counts = Arr.map([situation.outs, mask], globalThis.String)
  return String.ReducerConcat.combineAll([
    symbol, ...counts, digitsOf(situation.fielders),
  ])
}

const readSymbol = (position: number) => String.charAt(buttonAlphabet, position)
const baseWeight = (base: Base) => baseWeights[base]

/** Parse a row key with a one-character base mask and zero to two outs. */
export const readSituation = (text: string): Option.Option<LikelySituation> =>
  Option.gen(function* () {
    const [, symbol = String.empty, count = String.empty,
      maskText = String.empty, digits = String.empty] =
      yield* Option.fromNullOr(/^([A-S])([012])([0-7])([1-9]*)$/u.exec(text))
    const index = yield* String.indexOf(buttonAlphabet, symbol)
    const button = yield* Arr.get(buttons, index)
    const outCount = yield* decodeOutCount(Number(count))
    const mask = yield* Num.parse(maskText)
    const fielders = yield* Option.all(
      Arr.map(Arr.fromIterable(digits), readFielder),
    )
    const occupied = Arr.filter(bases, inMask(mask))
    return { button, outs: outCount, bases: occupied, fielders }
  })

const inMask = (mask: number) => (base: Base) =>
  Math.floor(mask / baseWeights[base]) % secondBaseBit === 1

const readFielder = (digit: string) =>
  Arr.findFirst(positions, (position) => fielderDigits[position] === digit)

/** Whether an entry has the shape and out participants required by its row. */
export const fitsSituation = (
  entry: LikelyEntry, situation: LikelySituation,
): boolean => {
  const runnerPlay = Arr.contains(runnerButtons, situation.button)
  return Arr.length(entry.runners) === Arr.length(situation.bases) &&
    Option.isNone(entry.batter) === runnerPlay &&
    Option.isSome(entry.partBases) === runnerPlay &&
    (!runnerPlay || Arr.isReadonlyArrayEmpty(situation.fielders)) &&
    fitsOrder(entry, situation)
}

const fitsOrder = (entry: LikelyEntry, situation: LikelySituation): boolean => {
  const order = entry.outOrder
  if (Arr.isReadonlyArrayEmpty(order)) return true
  return Arr.contains(outButtons, situation.button) &&
    Arr.length(Arr.dedupe(order)) === Arr.length(order) &&
    Arr.some(order, (origin) => origin !== RunnerOrigin.enums.Batter) &&
    Arr.every(order, isRetired(entry, situation))
}

const isRetired = (entry: LikelyEntry, situation: LikelySituation) =>
  (origin: RunnerOrigin): boolean => {
    const place = origin === RunnerOrigin.enums.Batter ? entry.batter :
      runnerPlace(entry, situation, origin)
    return Option.exists(place, ({ retired }) => retired)
  }

const runnerPlace = (
  entry: LikelyEntry, situation: LikelySituation, base: Base,
) =>
  Option.flatMap(Arr.findFirstIndex(situation.bases, (each) => each === base),
    (index) => Arr.get(entry.runners, index))
