import { Array as Arr, Option, Record as Rec, Schema, String } from "effect"
import { constant } from "effect/Function"
import { PlateBase, RunnerOrigin } from "../../domain/bases.ts"
import type { LikelyEntry, LikelyPlace } from "../../domain/likely-results.ts"
import { baseDigits, originDigits } from "../retrosheet/digits.ts"

const noBatter = "-"
const retired = "X"
const error = "e"
const bases = Rec.values(PlateBase.enums)
const origins = Rec.values(RunnerOrigin.enums)
const placePattern = /^(X?)([123H])(e?)$/u
const entryPattern =
  /^([^/|]+)(?:\/([B123]+)|\|([^/|]*))?$/u
const decodePartBase = Schema.decodeUnknownOption(PlateBase)

/** Spell a distinct table entry as in S02 ruling 10. */
export const entryText = (entry: LikelyEntry): string => {
  const batter = Option.match(entry.batter, {
    onNone: () => noBatter, onSome: placeText,
  })
  const places = Arr.join([batter, ...Arr.map(entry.runners, placeText)], ",")
  return String.ReducerConcat.combine(places, suffixText(entry))
}

const placeText = (place: LikelyPlace): string =>
  String.ReducerConcat.combineAll([
    place.retired ? retired : String.empty,
    baseDigits[place.base],
    place.onError ? error : String.empty,
  ])

const suffixText = ({ outOrder, partBases }: LikelyEntry): string => {
  if (Option.isSome(partBases)) return `|${Arr.join(partBases.value, "+")}`
  if (Arr.isReadonlyArrayEmpty(outOrder)) return String.empty
  return `/${String.ReducerConcat.combineAll(Arr.map(outOrder, originDigit))}`
}

const originDigit = (origin: RunnerOrigin) => originDigits[origin]

/** Parse an entry's complete text before checking whether it fits a row. */
export const readEntry = (text: string): Option.Option<LikelyEntry> =>
  Option.gen(function* () {
    const [, places = String.empty, order = String.empty, parts] =
      yield* Option.fromNullOr(entryPattern.exec(text))
    const [batterText, ...runnerTexts] = String.split(places, ",")
    const batter = yield* readBatter(batterText)
    const runners = yield* Option.all(Arr.map(runnerTexts, readPlace))
    const outOrder = yield* Option.all(
      Arr.map(Arr.fromIterable(order), readOrigin),
    )
    const partBases = yield* readParts(Option.fromUndefinedOr(parts))
    return { batter, runners, outOrder, partBases }
  })

const readBatter = (text: string | undefined) =>
  text === noBatter ? Option.some(Option.none<LikelyPlace>()) :
    Option.map(readPlace(Option.getOrElse(Option.fromUndefinedOr(text),
      constant(String.empty))), Option.some)

const readPlace = (text: string): Option.Option<LikelyPlace> =>
  Option.gen(function* () {
    const match = yield* Option.fromNullOr(placePattern.exec(text))
    const [, outMark, digit, errorMark] = match
    const base = yield* Arr.findFirst(bases, (member) =>
      baseDigits[member] === digit)
    return { base, retired: outMark === retired, onError: errorMark === error }
  })

const readOrigin = (digit: string) =>
  Arr.findFirst(origins, (origin) => originDigits[origin] === digit)

const readParts = (partText: Option.Option<string>) => {
  if (Option.isNone(partText)) {
    return Option.some(Option.none<ReadonlyArray<PlateBase>>())
  }
  const text = partText.value
  const bases = String.isEmpty(text) ? Arr.empty<string>() :
    String.split(text, "+")
  const readBase = (base: string) => decodePartBase(base)
  return Option.map(Option.all(Arr.map(bases, readBase)), Option.some)
}
