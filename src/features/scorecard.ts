import { Array as Arr, Iterable, Match, Option, Predicate } from "effect"
import type { EffectiveEvent } from "../domain/effective.ts"
import { GameEventKind, type GameEvent } from "../domain/events.ts"
import type { Game } from "../domain/game-ledger.ts"
import { GameStatusTag } from "../domain/game-status.ts"
import type { PlayerId } from "../domain/players.ts"
import { BatterResult } from "../domain/plays.ts"
import {
  ReplayOutcome, ReplayResult, type ReplayRow,
} from "../domain/replay.ts"
import {
  CardElementKind, CardStanding, RowEnding, type CardElement, type CardEvent,
  type CardHalf, type CardLine, type ScorecardOf,
} from "../domain/scorecard.ts"
import type { GameState } from "../domain/state.ts"
import { replay } from "./replay.ts"
import { appliedStanding, eventNames, starterNames } from "./scorecard-facts.ts"
import { push, type Stack } from "./stack.ts"
import type { IllegalLineup, Inconsistency } from "./step.ts"

/** A linear scorecard with the start and step refusals filled in. */
export type Scorecard = ScorecardOf<IllegalLineup, Inconsistency>

type Element = CardElement<IllegalLineup, Inconsistency>
type Line = CardLine<IllegalLineup, Inconsistency>
type Event = CardEvent<IllegalLineup, Inconsistency>
type Effective = EffectiveEvent<GameEvent>
type Ending = typeof RowEnding.Type
type ReplayPair = readonly [Effective, ReplayRow<Inconsistency>]

interface Pending {
  readonly batter: Option.Option<PlayerId>
  readonly half: Option.Option<CardHalf>
  readonly lines: Stack<Line>
  readonly held: Stack<Event>
}

interface Cursor {
  readonly elements: Stack<Element>
  readonly row: Option.Option<Pending>
  readonly heading: Option.Option<CardHalf>
  readonly state: Option.Option<GameState>
  readonly names: Scorecard["names"]
}

const kinds = GameEventKind.enums
const endings = RowEnding.enums
const elements = CardElementKind.enums

/** Replay the effective game and group its events into a linear scorecard. */
export const scorecard = (game: Game): Scorecard =>
  Match.valueTags(replay(game), {
    [ReplayResult.enums.SetupRefused]: ({ refusal }) =>
      finish(Arr.reduce(game.events, startCard(game, Option.none()),
        (cursor, event) => afterSetupRefusal(cursor, event, refusal)),
      Option.some(refusal)),
    [ReplayResult.enums.Replayed]: ({ initial, rows }) =>
      finish(Iterable.reduce(Iterable.zip(game.events, rows),
        startCard(game, Option.some(initial)), nextEvent), Option.none()),
  })

const startCard = (game: Game, state: Option.Option<GameState>): Cursor => ({
  elements: Option.none(),
  row: Option.none(),
  heading: Option.none(),
  state,
  names: starterNames(game.setup.setup),
})

const nextEvent = (cursor: Cursor, [effective, row]: ReplayPair): Cursor =>
  Match.valueTags(row, {
    [ReplayOutcome.enums.Applied]: (applied) =>
      placeEvent(cursor, effective, appliedStanding(effective.event, applied),
        Option.some(applied.before), Option.some(applied.after)),
    [ReplayOutcome.enums.Refused]: ({ inconsistency }) =>
      placeEvent(cursor, effective, {
        _tag: CardStanding.enums.Refused, refusal: inconsistency,
      }, cursor.state, Option.none()),
    [ReplayOutcome.enums.AfterError]: ({ refused }) =>
      placeEvent(cursor, effective, {
        _tag: CardStanding.enums.Unchecked,
        stoppedBy: { _tag: ReplayOutcome.enums.Refused, ref: refused },
      }, Option.none(), Option.none()),
  })

const afterSetupRefusal = (
  cursor: Cursor, effective: Effective, refusal: IllegalLineup,
) =>
  placeEvent(cursor, effective, {
    _tag: CardStanding.enums.Unchecked,
    stoppedBy: { _tag: ReplayResult.enums.SetupRefused, refusal },
  }, Option.none(), Option.none())

/** Place the event with the last known state, then advance past it. */
const placeEvent = (
  cursor: Cursor, { ref, event }: Effective, standing: Event["standing"],
  before: Option.Option<GameState>, after: Option.Option<GameState>,
): Cursor => {
  const live = Option.filter(before, inProgress)
  const headed = leadsHalf(event) ? headingBefore(cursor, live) : cursor
  const placed = putEvent(headed, { ref, event, standing }, live)
  const ending = eventEnding(event, before, after)
  const names = eventNames(placed.names, event)
  const advanced = { ...placed, state: after, names }
  return Option.match(ending, {
    onNone: () => advanced,
    onSome: (reason) => closeRow(advanced, reason),
  })
}

const inProgress = (state: GameState): boolean =>
  Predicate.isTagged(state.status, GameStatusTag.enums.InProgress)

const sameHalf = (one: CardHalf, another: CardHalf): boolean =>
  one.inning === another.inning && one.half === another.half

const halfOf = ({ inning, half }: GameState): CardHalf => ({ inning, half })

const leadsHalf = (event: GameEvent): boolean =>
  !Predicate.isTagged(event, kinds.Comment) &&
  !Predicate.isTagged(event, kinds.GameCalled)

const headingBefore = (
  cursor: Cursor, state: Option.Option<GameState>,
): Cursor =>
  Option.match(Option.map(state, halfOf), {
    onNone: () => cursor,
    onSome: (half) => putHeading(cursor, half),
  })

const putHeading = (cursor: Cursor, half: CardHalf): Cursor =>
  Option.exists(cursor.heading, (previous) => sameHalf(previous, half))
    ? cursor
    : {
        ...cursor,
        heading: Option.some(half),
        elements: push(cursor.elements, { _tag: elements.Half, ...half }),
      }

const heldForLine = (event: GameEvent): boolean =>
  Predicate.isTagged(event, kinds.Pitch) ||
  Predicate.isTagged(event, kinds.PickoffThrow)

const opensRow = (event: GameEvent): boolean =>
  heldForLine(event) || Predicate.isTagged(event, kinds.RunnerPlay) ||
  Predicate.isTagged(event, kinds.BatterPlay) ||
  Predicate.isTagged(event, kinds.ObservedCount)

const newRow = (state: Option.Option<GameState>): Pending => ({
  batter: Option.map(state, (known) => known.plateAppearance.batter),
  half: Option.map(state, halfOf),
  lines: Option.none(),
  held: Option.none(),
})

const putEvent = (
  cursor: Cursor, event: Event, state: Option.Option<GameState>,
): Cursor =>
  Option.match(cursor.row, {
    onSome: (row) => ({ ...cursor, row: Option.some(putInRow(row, event)) }),
    onNone: () => opensRow(event.event)
      ? { ...cursor, row: Option.some(putInRow(newRow(state), event)) }
      : {
          ...cursor,
          elements: push(cursor.elements, { _tag: elements.Note, event }),
        },
  })

const putInRow = (row: Pending, event: Event): Pending =>
  heldForLine(event.event)
    ? { ...row, held: push(row.held, event) }
    : {
        ...row,
        lines: push(row.lines, {
          pitches: inOrder(row.held), event: Option.some(event),
        }),
        held: Option.none(),
      }

/** Restore game order in linear time, with the stack held outside the card. */
const inOrder = <A>(stack: Stack<A>): ReadonlyArray<A> =>
  Arr.reverse(Arr.unfold(stack, (cell) =>
    Option.map(cell, ({ top, rest }) => [top, rest])))

const completesRow = (event: GameEvent): boolean =>
  Predicate.isTagged(event, kinds.BatterPlay) &&
  event.result !== BatterResult.enums.FoulFlyError

/** Once replay stops, only a terminal batter play can close the row. */
const eventEnding = (
  event: GameEvent,
  before: Option.Option<GameState>, after: Option.Option<GameState>,
): Option.Option<Ending> =>
  Option.match(after, {
    onNone: () => completesRow(event)
      ? Option.some(endings.Unknown)
      : Option.none(),
    onSome: (state) => appliedEnding(event, before, state),
  })

const appliedEnding = (
  event: GameEvent, before: Option.Option<GameState>, after: GameState,
): Option.Option<Ending> => {
  if (completesRow(event)) return Option.some(endings.Completed)
  const halfChanged = Option.exists(before, (state) => !sameHalf(state, after))
  return halfChanged || !inProgress(after)
    ? Option.some(endings.CutShort)
    : Option.none()
}

const rowLines = ({ lines, held }: Pending) =>
  inOrder(Option.isNone(held)
    ? lines
    : push(lines, { pitches: inOrder(held), event: Option.none() }))

const closeRow = (cursor: Cursor, ending: Ending): Cursor =>
  Option.match(cursor.row, {
    onNone: () => cursor,
    onSome: (row) => ({
      ...cursor,
      row: Option.none(),
      elements: push(cursor.elements, {
        _tag: elements.Row, batter: row.batter, half: row.half,
        lines: rowLines(row), ending,
      }),
    }),
  })

const finish = (
  cursor: Cursor, setupRefusal: Scorecard["setupRefusal"],
): Scorecard => {
  const finished = Option.match(Option.filter(cursor.state, inProgress), {
    onNone: () => closeRow(cursor, endings.Unknown),
    onSome: (state) => closeOpenRow(cursor, state),
  })
  return {
    elements: inOrder(finished.elements), names: finished.names, setupRefusal,
  }
}

const closeOpenRow = (cursor: Cursor, state: GameState): Cursor => {
  const live = Option.some(state)
  const headed = headingBefore(cursor, live)
  const row = Option.orElse(cursor.row, () => Option.some(newRow(live)))
  return closeRow({ ...headed, row }, endings.Open)
}
