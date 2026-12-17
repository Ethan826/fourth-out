import { Option, Predicate } from "effect"
import { Base, RunnerOrigin } from "../../src/domain/bases.ts"
import type { EventRef } from "../../src/domain/effective.ts"
import { GameEventKind, type GameEvent } from "../../src/domain/events.ts"
import type { Count } from "../../src/domain/pitch.ts"
import type { PlayerId } from "../../src/domain/players.ts"
import {
  ReachedOnTag, type AppearanceEntry, type RunnerOnBase,
} from "../../src/domain/state.ts"
import type { Plain } from "./step-oracle-state.ts"

const K = GameEventKind.enums

/** Bases and origins in the plain scorer's order (sections 7.7 and 8.1). */
export const baseKeys = [Base.enums.First, Base.enums.Second, Base.enums.Third]

/** Events that close runs and record participation (section 7.8). */
export const isAction = (event: GameEvent): boolean =>
  Predicate.isTagged(event, K.Pitch) ||
  Predicate.isTagged(event, K.PickoffThrow) ||
  Predicate.isTagged(event, K.RunnerPlay) ||
  Predicate.isTagged(event, K.BatterPlay)

/** A count at the point a participant entered (section 13.5). */
export const countOf = ({ known, balls, strikes }: Plain): Count =>
  known ? Option.some({ balls, strikes }) : Option.none()

/** One role's stints in the plain scorer (ruling 11). */
export interface Stints {
  readonly entries: ReadonlyArray<AppearanceEntry>
  readonly used: boolean
}

/** Ruling 11's participant at the opening count, or an empty mound. */
export const openingStints = (id: PlayerId | undefined): Stints => ({
  entries: id === undefined ? [] : [
    { player: id, count: Option.some({ balls: 0, strikes: 0 }) },
  ],
  used: false,
})

/** Record the entrant and keep any prior stint that saw action (ruling 11). */
export const changeStint = (
  stints: Stints, previous: PlayerId | undefined, next: PlayerId | undefined,
  count: Count,
): Stints => {
  if (previous === next) return stints
  const entries = [...stints.entries]
  if (previous !== undefined && !stints.used) entries.pop()
  if (next !== undefined) entries.push({ player: next, count })
  return { entries, used: false }
}

/** Runner records by base number, independent of the production state shape. */
export type OnBases = ReadonlyArray<RunnerOnBase | undefined>

/** Runner records after the plain scorer's resolved moves (section 8.1). */
export const movedRecords = (
  bases: OnBases,
  codes: Readonly<Record<string, string>>,
  batter: RunnerOnBase | undefined,
): OnBases => {
  const records = [batter, ...bases]
  const names = [RunnerOrigin.enums.Batter, ...baseKeys]
  const moved = Array<RunnerOnBase | undefined>(3).fill(undefined)
  for (const [index, name] of names.entries()) {
    const to = Number(codes[name])
    if (to >= 1 && to <= 3) moved[to - 1] = records[index]
  }
  return moved
}

/** Change only the runner's identity when a pinch runner takes over (7.8). */
export const replacedRunner = (
  bases: OnBases, outgoing: PlayerId | undefined, incoming: PlayerId,
): OnBases => bases.map((runner) => runner && runner.player === outgoing
  ? { ...runner, player: incoming }
  : runner)

/** Apply a responsibility override to the runner's record (7.9). */
export const overrideRecords = (bases: OnBases, event: GameEvent): OnBases =>
  Predicate.isTagged(event, K.ResponsibilityOverride)
    ? bases.map((runner, index) => runner && baseKeys[index] === event.base
      ? { ...runner, responsiblePitcher: Option.some(event.responsiblePitcher) }
      : runner)
    : bases

/** A batter's new runner record in the plain scorer (section 8.1). */
export const batterRecord = (
  batter: PlayerId | undefined,
  pitcher: PlayerId | undefined,
  catcher: PlayerId | undefined,
  reachedOn: EventRef,
): RunnerOnBase | undefined =>
  batter === undefined || pitcher === undefined || catcher === undefined
    ? undefined
    : { player: batter, pitcher: Option.some(pitcher),
      catcher: Option.some(catcher),
      reachedOn: { _tag: ReachedOnTag.enums.ReachedOnPlay, event: reachedOn },
      responsiblePitcher: Option.none() }

/** A runner placed before the first action of an extra half (OBR 7.01(b)). */
export const placedRecord = (player: PlayerId | undefined): OnBases =>
  player === undefined ? [] : [undefined, {
    player,
    reachedOn: { _tag: ReachedOnTag.enums.PlacedOnBase },
    pitcher: Option.none(), catcher: Option.none(),
    responsiblePitcher: Option.none(),
  }]

/** The first action gives the placed runner the fielding battery (8.1). */
export const batteryRecords = (
  bases: OnBases, pitcher: PlayerId | undefined, catcher: PlayerId | undefined,
): OnBases => bases.map((runner) => runner && Predicate.isTagged(
  runner.reachedOn, ReachedOnTag.enums.PlacedOnBase,
) ? { ...runner, pitcher: Option.fromNullishOr(pitcher),
  catcher: Option.fromNullishOr(catcher) } : runner)
