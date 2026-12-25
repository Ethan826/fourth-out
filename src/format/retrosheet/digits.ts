import { Array as Arr, String } from "effect"
import { PlateBase, RunnerOrigin } from "../../domain/bases.ts"
import { FieldingPosition } from "../../domain/positions.ts"
import { Team } from "../../domain/game.ts"

/** Retrosheet destination spelling (section 7.4). */
export const baseDigits: Readonly<Record<PlateBase, string>> = {
  [PlateBase.enums.First]: "1",
  [PlateBase.enums.Second]: "2",
  [PlateBase.enums.Third]: "3",
  [PlateBase.enums.HomePlate]: "H",
}

/** Retrosheet origin spelling (section 7.5). */
export const originDigits: Readonly<Record<RunnerOrigin, string>> = {
  [RunnerOrigin.enums.First]: baseDigits[PlateBase.enums.First],
  [RunnerOrigin.enums.Second]: baseDigits[PlateBase.enums.Second],
  [RunnerOrigin.enums.Third]: baseDigits[PlateBase.enums.Third],
  [RunnerOrigin.enums.Batter]: "B",
}

/** Retrosheet fielding position numbers (section 7.5). */
export const fielderDigits: Readonly<Record<FieldingPosition, string>> = {
  [FieldingPosition.enums.Pitcher]: "1",
  [FieldingPosition.enums.Catcher]: "2",
  [FieldingPosition.enums.FirstBase]: "3",
  [FieldingPosition.enums.SecondBase]: "4",
  [FieldingPosition.enums.ThirdBase]: "5",
  [FieldingPosition.enums.Shortstop]: "6",
  [FieldingPosition.enums.LeftField]: "7",
  [FieldingPosition.enums.CenterField]: "8",
  [FieldingPosition.enums.RightField]: "9",
}

/** The handlers' position numbers in the supplied order. */
export const digitsOf = (fielders: ReadonlyArray<FieldingPosition>) => {
  const digitOf = (position: FieldingPosition) => fielderDigits[position]
  return String.ReducerConcat.combineAll(Arr.map(fielders, digitOf))
}

/** Retrosheet side numbers, visitor zero and home one. */
export const teamDigits: Readonly<Record<Team, string>> = {
  [Team.enums.VisitingTeam]: "0",
  [Team.enums.HomeTeam]: "1",
}
