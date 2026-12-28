import { expect } from "@effect/vitest"
import { HashMap, Match, Option, Predicate } from "effect"
import { GameEventKind, type EncodedGameEvent } from "../../src/domain/events.ts"
import { Team } from "../../src/domain/game.ts"
import type { PlayerId } from "../../src/domain/players.ts"
import { SubstitutionRoleTag } from "../../src/domain/positions.ts"
import {
  CardChangeKind, CardElementKind, CardStanding, RowEnding,
  type CardChange, type CardHalf,
} from "../../src/domain/scorecard.ts"
import type { Scorecard } from "../../src/features/scorecard.ts"
import { encodeEventField, encodePitches } from "../../src/format/retrosheet/index.ts"
import { success } from "./decisions.ts"
import { appended } from "./encoded.ts"
import { gameOf } from "./step-rows.ts"
import { setupOneA } from "./worked/setup.ts"

type Element = Scorecard["elements"][number]
type Row = Extract<Element, { readonly _tag: typeof CardElementKind.enums.Row }>
type Line = Row["lines"][number]
type Event = Line["pitches"][number]

const kinds = GameEventKind.enums

/** A folded fixture with each event stored in a separate record. */
export const scorecardGame = (events: ReadonlyArray<EncodedGameEvent>) =>
  gameOf([setupOneA, ...appended("1@A", 2, events)])

/** The rows of a card, in order. */
export const cardRows = (card: Scorecard) =>
  card.elements.filter((element) => Predicate.isTagged(element, CardElementKind.enums.Row))

/** All effective events on the card, in order. */
export const cardEvents = (card: Scorecard): ReadonlyArray<Event> =>
  card.elements.flatMap(Match.typeTags<Element, ReadonlyArray<Event>>()({
    [CardElementKind.enums.Half]: () => [],
    [CardElementKind.enums.Note]: ({ event }) => [event],
    [CardElementKind.enums.Row]: ({ lines }) =>
      lines.flatMap(({ pitches, event }) => [...pitches, ...Option.toArray(event)]),
  }))

const nameOf = ({ names }: Scorecard, id: PlayerId): string =>
  Option.getOrElse(HashMap.get(names, id), () => id)

const renderChange = (card: Scorecard, change: CardChange) =>
  Match.valueTags(change, {
    [CardChangeKind.enums.Entered]: ({ outgoing }) =>
      Option.map(outgoing, (id) => `; ${nameOf(card, id)} out`),
    [CardChangeKind.enums.Moved]: ({ from }) =>
      Option.some(Option.match(from, {
        onNone: () => "; stays in",
        onSome: (position) => `; moves from ${position}`,
      })),
  }).pipe(Option.getOrElse(() => ""))

const renderEvent = (card: Scorecard, { event, standing }: Event): string =>
  Match.value(event).pipe(
    Match.tag(kinds.BatterPlay, (play) => success(encodeEventField(play))),
    Match.tag(kinds.RunnerPlay, (play) => success(encodeEventField(play))),
    Match.tag(kinds.Comment, ({ text }) => JSON.stringify(text)),
    Match.tag(kinds.Substitution, ({ player, role }) => {
      const detail = Predicate.isTagged(standing, CardStanding.enums.Applied)
        ? Option.match(standing.change, {
          onNone: () => "",
          onSome: (change) => renderChange(card, change),
        })
        : ""
      const { _tag: roleTag } = role
      const assignment = Predicate.isTagged(role, SubstitutionRoleTag.enums.Fielder)
        ? role.position : roleTag.replace(/([A-Z])/g, " $1").toLowerCase()
      return `${nameOf(card, player.id)} in, ${assignment}${detail}`
    }),
    Match.orElse(({ _tag: kind }) => kind),
  )

const renderPitches = (pitches: Line["pitches"]) =>
  success(encodePitches(pitches.map(({ event }) =>
    Predicate.isTagged(event, kinds.Pitch) || Predicate.isTagged(event, kinds.PickoffThrow)
      ? event : expect.unreachable(`Unexpected held event ${JSON.stringify(event)}`))))

const renderScore = (score: Readonly<Record<Team, number>>) =>
  `${String(score[Team.enums.VisitingTeam])}-${String(score[Team.enums.HomeTeam])}`

const facts = ({ event, standing }: Event) => {
  const uncertain = Predicate.isTagged(event, kinds.BatterPlay) ||
    Predicate.isTagged(event, kinds.RunnerPlay) ? "?" : ""
  return Match.valueTags(standing, {
    [CardStanding.enums.Applied]: ({ outs, score }) => ({
      outs: outs.join(","), score: Option.match(score, { onNone: () => "", onSome: renderScore }),
    }),
    [CardStanding.enums.Refused]: () => ({ outs: uncertain, score: uncertain }),
    [CardStanding.enums.Unchecked]: () => ({ outs: uncertain, score: uncertain }),
  })
}

const problem = ({ standing }: Event) => {
  if (!Predicate.isTagged(standing, CardStanding.enums.Refused)) return ""
  const { _tag: tag } = standing.refusal
  return tag
}

const renderLine = (card: Scorecard, batter: string, { pitches, event }: Line) => {
  const played = Option.map(event, (each) => facts(each))
  const get = (project: (each: Event) => string) =>
    Option.getOrElse(Option.map(event, project), () => "")
  return [
    batter, renderPitches(pitches),
    Option.getOrElse(Option.map(played, (each) => each.outs), () => ""),
    get((each) => renderEvent(card, each)),
    Option.getOrElse(Option.map(played, (each) => each.score), () => ""),
    [...pitches.map(problem), get(problem)].filter(Boolean).join(", "),
  ].join(" | ").replace(/( \| )+$/, "")
}

const rowEndings: Readonly<Record<Row["ending"], string>> = {
  [RowEnding.enums.Completed]: "",
  [RowEnding.enums.CutShort]: " (cut short)",
  [RowEnding.enums.Open]: " (at bat)",
  [RowEnding.enums.Unknown]: " (unknown)",
}

const renderRow = (card: Scorecard, row: Row): ReadonlyArray<string> => {
  const batter = Option.match(row.batter, {
    onNone: () => "?",
    onSome: (id) => nameOf(card, id),
  })
  const ending = rowEndings[row.ending]
  if (row.lines.length === 0) return [batter + ending]
  return row.lines.map((line, index) =>
    renderLine(card, index === 0 ? batter : "", line) +
    (index === row.lines.length - 1 ? ending : ""))
}

const renderHalf = ({ inning, half }: CardHalf) => `--- ${half} ${String(inning)}`

/** Render a card with the examples' facts for whole-card assertions. */
export const renderCard = (card: Scorecard): string =>
  card.elements.flatMap(Match.typeTags<Element, ReadonlyArray<string>>()({
    [CardElementKind.enums.Half]: (half) => [renderHalf(half)],
    [CardElementKind.enums.Note]: ({ event }) => [`  ${renderEvent(card, event)}` +
      (problem(event) ? ` ! ${problem(event)}` : "")],
    [CardElementKind.enums.Row]: (row) => renderRow(card, row),
  })).join("\n")
