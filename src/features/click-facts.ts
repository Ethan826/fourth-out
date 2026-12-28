import { Array as Arr, HashMap, Option } from "effect"
import type { RunnerOrigin } from "../domain/bases.ts"
import { ClickButton } from "../domain/click-button.ts"
import {
  ClickFactKind, type ClickAnswers, type ClickEntry, type ClickFact,
  type ParticipantAnswers,
  type PlayClick,
} from "../domain/click-play.ts"
import { PlayButton } from "../domain/likely-results.ts"
import type { CreditGroup } from "../domain/outcomes.ts"
import { FieldingPosition } from "../domain/positions.ts"
import type { ClickPlaces, Participant } from "./click-entry.ts"
import { clickedOutFielders } from "./click-out-fielders.ts"

type Fielders = Arr.NonEmptyReadonlyArray<FieldingPosition>
const kind = ClickFactKind.enums
const standIn: Fielders = [FieldingPosition.enums.Pitcher]
const button = ClickButton.enums

/** Fielding credits as known before checking the play, with missing facts. */
export interface ClickFielding {
  /** The main error's fielders, or none on other buttons. */
  readonly mainError: Option.Option<Fielders>
  /** Each unanswered question, main error first and then by origin. */
  readonly missing: ReadonlyArray<ClickFact>
  /** Fielders credited with an out, using the pitcher until answered. */
  readonly outAt: (origin: RunnerOrigin) => Fielders
  /** Fielders on a participant's error, using the pitcher until answered. */
  readonly errorAt: (origin: RunnerOrigin) => Fielders
  /** Whether fielders clicked for the button cover a runner's out. */
  readonly clickedFor: (origin: RunnerOrigin) => boolean
}

/** Read answers only for facts that the click and entry leave open. */
export const fieldingFor = (
  click: PlayClick, entry: ClickEntry, places: ClickPlaces,
  answers: ClickAnswers,
): ClickFielding => {
  const covered = Option.isNone(places.parts)
    ? clickedOutFielders(click, entry, places.outs)
    : HashMap.empty<RunnerOrigin, ReadonlyArray<FieldingPosition>>()
  const clicked = (origin: RunnerOrigin) =>
    Option.filter(HashMap.get(covered, origin), Arr.isReadonlyArrayNonEmpty)
  const answered = (origin: RunnerOrigin) => participantAnswer(answers, origin)
  const out = (origin: RunnerOrigin) => Option.orElse(clicked(origin), () =>
    Option.flatMap(answered(origin), suppliedOut))
  const error = (origin: RunnerOrigin) =>
    Option.flatMap(answered(origin), suppliedError)
  const asked = Arr.flatMap(places.people, missingFor(out, error))
  return {
    ...mainFielding(click, answers, asked),
    outAt: (origin) => withStandIn(out(origin)),
    errorAt: (origin) => withStandIn(error(origin)),
    clickedFor: (origin) => Option.isSome(clicked(origin)),
  }
}

const suppliedOut = ({ outFielders }: ParticipantAnswers) =>
  nonempty(outFielders)
const suppliedError = ({ errorFielders }: ParticipantAnswers) =>
  nonempty(errorFielders)

/** The answers supplied for one origin, or none if the scorer gave none. */
export const participantAnswer = (
  { byOrigin }: ClickAnswers, origin: RunnerOrigin,
): Option.Option<ParticipantAnswers> =>
  Option.flatMap(byOrigin, (each) => HashMap.get(each, origin))

const mainFielding = (
  click: PlayClick, answers: ClickAnswers, missing: ReadonlyArray<ClickFact>,
): Pick<ClickFielding, "mainError" | "missing"> => {
  const single = click.button === button.CatchersInterference ||
    click.button === button.DroppedFoulFly
  if (!single && click.button !== PlayButton.enums.Error) {
    return { mainError: Option.none(), missing }
  }
  const supplied = Option.orElse(nonempty(Option.some(click.fielders)), () =>
    nonempty(answers.mainError))
  const fielders = single ? Option.map(supplied, (each): Fielders =>
    [Arr.lastNonEmpty(each)]) : supplied
  return {
    mainError: Option.some(withStandIn(fielders)),
    missing: Option.isNone(fielders)
      ? Arr.prepend(missing, { _tag: kind.MainError }) : missing,
  }
}

const missingFor = (
  out: (origin: RunnerOrigin) => Option.Option<Fielders>,
  error: (origin: RunnerOrigin) => Option.Option<Fielders>,
) => ([origin, place]: Participant): ReadonlyArray<ClickFact> => {
  const outFact = place.retired && Option.isNone(out(origin))
    ? Option.some<ClickFact>({ _tag: kind.Out, origin }) : Option.none()
  const errorFact = place.onError && Option.isNone(error(origin))
    ? Option.some<ClickFact>({ _tag: kind.Error, origin }) : Option.none()
  return Arr.getSomes([outFact, errorFact])
}

const nonempty = (fielders: Option.Option<ReadonlyArray<FieldingPosition>>) =>
  Option.filter(fielders, Arr.isReadonlyArrayNonEmpty)

const withStandIn = (fielders: Option.Option<Fielders>) =>
  Option.getOrElse(fielders, () => standIn)

/** One credit group, with only the last handler charged on an error. */
export const creditGroup = (
  fielders: Fielders, error: boolean,
): typeof CreditGroup.Type => {
  const last = Arr.length(fielders) - 1
  const handler = (position: FieldingPosition, index: number) =>
    ({ position, madeError: error && index === last })
  return { handlers: Arr.map(fielders, handler), throwingError: false }
}
