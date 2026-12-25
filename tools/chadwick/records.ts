import { Array as Arr, Option, Predicate, Result, String as Str } from "effect"
import { Base } from "../../src/domain/bases.ts"
import { GameEventKind, type GameEvent } from "../../src/domain/events.ts"
import { decodeGameSetup, RulesProfile, Team } from "../../src/domain/game.ts"
import { FieldingPosition, SubstitutionRoleTag } from
  "../../src/domain/positions.ts"
import { ReachedOnTag, type GameState } from "../../src/domain/state.ts"
import { batterIn, battingTeam } from "../../src/features/sides.ts"
import { baseCodes, positionCodes } from "./columns.ts"
import type { FileRecord, GameRecords } from "./input.ts"
import { checked } from "./translate.ts"
import { Untranslated } from "./problem.ts"

const side = (code: string | undefined) =>
  code === "0" ? Team.enums.VisitingTeam :
    code === "1" ? Team.enums.HomeTeam : undefined

const player = (fields: ReadonlyArray<string>) =>
  ({ id: fields[1], name: fields[2] })

/** Reads the starters of one side, converting slots and positions. */
const lineup = (records: ReadonlyArray<FileRecord>, code: string) => {
  const starters = records.filter(({ fields }) =>
    Option.contains(Arr.head(fields), "start") && fields[3] === code)
  const slots = starters.filter(({ fields }) => fields[4] !== "0")
    .sort((left, right) => Number(left.fields[4]) - Number(right.fields[4]))
    .map(({ fields }) => player(fields))
  const fielders = Object.fromEntries(starters.flatMap(({ fields }) => {
    const position = positionCodes[fields[5] ?? Str.empty]
    return position === undefined ? Arr.empty() : [[position, player(fields)]]
  }))
  const dh = starters.find(({ fields }) => fields[5] === "10")
  return { slots, fielders, ...(dh === undefined ? {} :
    { designatedHitterSlot: Number(dh.fields[4]) }) }
}

/** Reads the setup records and runs the core's strict setup decoder. */
export const setupOf = ({ records }: GameRecords) => {
  const info = (key: string) => records.find(({ fields }) =>
    Option.contains(Arr.head(fields), "info") && fields[1] === key)?.fields[2]
  const team = (key: string) => ({ id: info(key), name: info(key) })
  if (!["true", "false"].includes(info("usedh") ?? Str.empty)) {
    return Result.fail(new Untranslated({ detail: "usedh" }))
  }
  return Result.mapError(decodeGameSetup({
    rulesProfile: RulesProfile.enums.MlbRegularSeason,
    teams: {
      [Team.enums.VisitingTeam]: team("visteam"),
      [Team.enums.HomeTeam]: team("hometeam"),
    },
    lineups: {
      [Team.enums.VisitingTeam]: lineup(records, "0"),
      [Team.enums.HomeTeam]: lineup(records, "1"),
    },
  }), () => new Untranslated({ detail: "setupDecode" }))
}

const role = (code: string) => {
  const tags = SubstitutionRoleTag.enums
  const position = positionCodes[code]
  if (position !== undefined) return { _tag: tags.Fielder, position }
  if (code === "10") return { _tag: tags.DesignatedHitter }
  if (code === "11") return { _tag: tags.PinchHitter }
  if (code === "12") return { _tag: tags.PinchRunner }
  return undefined
}

/** Reads a substitution, with zero representing the nonbatting pitcher. */
export const substitution = (fields: ReadonlyArray<string>) => checked({
  _tag: GameEventKind.enums.Substitution,
  player: player(fields), team: side(fields[3]),
  ...(fields[4] === "0" ? {} : { slot: Number(fields[4]) }),
  role: role(fields[5] ?? Str.empty),
})

/** Reads a placed-runner record with the approved pitcher alternative. */
export const adjustment = (
  fields: ReadonlyArray<string>, state: GameState,
): Result.Result<Array<GameEvent>, Untranslated> => {
  const placed = Option.filter(state.bases[Base.enums.Second], (occupied) =>
    Predicate.isTagged(occupied.reachedOn, ReachedOnTag.enums.PlacedOnBase))
  const current = Option.map(placed, (occupied) => occupied.player)
  const team = battingTeam(state.half)
  const lineup = state.lineups[team]
  const pitcher = lineup.fielders[FieldingPosition.enums.Pitcher]
  if (fields[2] === "2" && Option.exists(current,
    (id) => id === fields[1])) return Result.succeed(Arr.empty())
  if (fields[2] === "2" && Option.isSome(current) &&
      Option.contains(pitcher, current.value) &&
      fields[1] === batterIn(lineup, state.due[team] - 2)) {
    return Result.map(checked({ _tag: GameEventKind.enums.PlacedRunner,
      player: fields[1] }), (event) => [event])
  }
  return Result.fail(new Untranslated({ detail: "placedRunnerMismatch" }))
}

/** Reads the non-play records that produce core events. */
export const recordEvents = (
  fields: ReadonlyArray<string>, state: GameState,
): Result.Result<Array<GameEvent>, Untranslated> => {
  const kind = Option.getOrUndefined(Arr.head(fields))
  if (kind === "radj") return adjustment(fields, state)
  if (kind === "sub") return Result.map(substitution(fields), oneEvent)
  if (kind === "com") return Result.map(checked({
    _tag: GameEventKind.enums.Comment, text: fields[1],
  }), oneEvent)
  if (kind === "presadj") return Result.map(checked({
    _tag: GameEventKind.enums.ResponsibilityOverride,
    responsiblePitcher: fields[1], base: baseCodes[fields[2] ?? Str.empty],
  }), oneEvent)
  if (kind === "ladj") return Result.map(checked({
    _tag: GameEventKind.enums.BattingOrderAdjustment,
  }), oneEvent)
  if (["id", "info", "start", "version", "data", "badj", "padj"]
    .includes(kind ?? Str.empty)) return Result.succeed(Arr.empty())
  return Result.fail(new Untranslated({ detail: `record:${String(kind)}` }))
}

const oneEvent = (event: GameEvent) => [event]
