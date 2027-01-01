import { Array as Arr, Match, Option, Record as Rec, String } from "effect"
import type { EventRef } from "../domain/effective.ts"
import type { Substitution } from "../domain/events.ts"
import { ExportRecordKind, type ExportHeader, type ExportRecord } from
  "../domain/export.ts"
import { Team, type GameSetup, type Lineup } from "../domain/game.ts"
import type { Player } from "../domain/players.ts"
import { FieldingPosition, SubstitutionRoleTag } from "../domain/positions.ts"

const kinds = ExportRecordKind.enums
const positions = Rec.values(FieldingPosition.enums)
/** Retrosheet's scorekeeping numbers for fielding assignments. */
const catcherNumber = 2
const firstBaseNumber = 3
const secondBaseNumber = 4
const thirdBaseNumber = 5
const shortstopNumber = 6
const leftFieldNumber = 7
const centerFieldNumber = 8
const rightFieldNumber = 9
const positionNumber: Readonly<Record<FieldingPosition, number>> = {
  [FieldingPosition.enums.Pitcher]: 1,
  [FieldingPosition.enums.Catcher]: catcherNumber,
  [FieldingPosition.enums.FirstBase]: firstBaseNumber,
  [FieldingPosition.enums.SecondBase]: secondBaseNumber,
  [FieldingPosition.enums.ThirdBase]: thirdBaseNumber,
  [FieldingPosition.enums.Shortstop]: shortstopNumber,
  [FieldingPosition.enums.LeftField]: leftFieldNumber,
  [FieldingPosition.enums.CenterField]: centerFieldNumber,
  [FieldingPosition.enums.RightField]: rightFieldNumber,
}
/** Position numbers for non-fielding assignments (ruling 5). */
const designated = 10
const pinchHitter = 11
const pinchRunner = 12
/** Width of the month and day in the event file date. */
const dateWidth = 2

const info = (key: string, value: string): ExportRecord =>
  ({ _tag: kinds.Info, sources: Arr.empty(), key, value })

/** Format the export date with two digits each for month and day. */
export const exportDateText = (
  { year, month, day }: ExportHeader["date"],
): string => {
  const padded = (value: number) => String.padStart(
    globalThis.String(value), dateWidth, "0",
  )
  return `${globalThis.String(year)}/${padded(month)}/${padded(day)}`
}

/** Opening information and starting assignments in file order (ruling 3). */
export const openingRecords = (
  setup: GameSetup, header: ExportHeader,
): ReadonlyArray<ExportRecord> => {
  const used = Arr.some(Rec.values(setup.lineups),
    (card) => Option.isSome(card.designatedHitterSlot))
  const opening: ReadonlyArray<ExportRecord> = [
    { _tag: kinds.GameId, sources: Arr.empty(), id: header.id },
    { _tag: kinds.Version, sources: Arr.empty() },
    info("visteam", setup.teams[Team.enums.VisitingTeam].id),
    info("hometeam", setup.teams[Team.enums.HomeTeam].id),
    info("date", exportDateText(header.date)),
    info("number", globalThis.String(header.number)),
    info("usedh", globalThis.String(used)),
  ]
  const starts = (team: Team) => teamStarts(team, setup.lineups[team])
  return Arr.appendAll(opening, Arr.flatMap(Rec.values(Team.enums), starts))
}

const startRecord = (
  player: Player, team: Team, slot: number, position: number,
): ExportRecord => ({
  _tag: kinds.Start, sources: Arr.empty(), playerId: player.id,
  name: player.name, team, slot, position,
})

/** A checked lineup has a fielding assignment for every non-DH batter. */
const battingPosition = (card: Lineup, player: Player, slot: number) =>
  Option.contains(card.designatedHitterSlot, slot)
    ? Option.some(designated)
    : Option.map(Arr.findFirst(positions, (each) =>
      card.fielders[each].id === player.id),
      (position) => positionNumber[position])

/** A DH card also writes the pitcher in slot zero, even for a dual role. */
const teamStarts = (team: Team, card: Lineup): ReadonlyArray<ExportRecord> => {
  const startingBatter = (player: Player, index: number) =>
    Option.map(battingPosition(card, player, index + 1),
      (position) => startRecord(player, team, index + 1, position))
  const starts = Arr.getSomes(Arr.map(card.slots, startingBatter))
  return Option.isSome(card.designatedHitterSlot)
    ? Arr.append(starts, startRecord(
      card.fielders[FieldingPosition.enums.Pitcher], team, 0,
      positionNumber[FieldingPosition.enums.Pitcher]))
    : starts
}

/** One substitution assignment with its effective reference (ruling 5). */
export const substitutionRecord = (
  change: typeof Substitution.Type, ref: EventRef,
): ExportRecord => ({
  _tag: kinds.Sub, sources: [ref], playerId: change.player.id,
  name: change.player.name, team: change.team,
  slot: Option.getOrElse(change.slot, () => 0),
  position: Match.valueTags(change.role, {
    [SubstitutionRoleTag.enums.Fielder]: ({ position }) =>
      positionNumber[position],
    [SubstitutionRoleTag.enums.DesignatedHitter]: () => designated,
    [SubstitutionRoleTag.enums.PinchHitter]: () => pinchHitter,
    [SubstitutionRoleTag.enums.PinchRunner]: () => pinchRunner,
  }),
})
