import { Array as Arr, Equal, Option, Predicate, Record as Rec, Result,
  String as Str } from "effect"
import { PlateBase, RunnerOrigin } from "../../src/domain/bases.ts"
import { GameEventKind, type GameEvent } from "../../src/domain/events.ts"
import type { RunnerOutcome } from "../../src/domain/outcomes.ts"
import { RunnerPlayKind } from "../../src/domain/plays.ts"
import type { RunnerPlayPart } from "../../src/domain/runner-parts.ts"
import type { GameState } from "../../src/domain/state.ts"
import { baseCodes, batterColumn, runnerColumns } from "./columns.ts"
import { auditCredits, creditPlay, type CreditExamples } from
  "./credit-check.ts"
import { advances } from "./event-text.ts"
import type { Row } from "./input.ts"
import type { Untranslated } from "./problem.ts"
import { counted, increment, tallyNames, tallySum, type Counted } from
  "./tally.ts"

type Translation = Result.Result<GameEvent, Untranslated>
type Columns = (row: Row, text: string, onPitch: boolean,
  mixedText?: string) => Counted<Translation>
type Preview = (event: GameEvent) => Result.Result<GameState, Untranslated>

/** The selected translation with its counts and one play's credit evidence. */
export interface AuditedTranslation extends Counted<Translation> {
  /** Bounded evidence by credit kind, empty when translation was refused. */
  readonly examples: CreditExamples
}
interface Cause {
  readonly origin: RunnerOrigin
  readonly token: string
}

const origins = RunnerOrigin.enums
const kinds = RunnerPlayKind.enums
const wild = "WP"
const passed = "PB"
const codes: Readonly<Record<string, string>> = {
  SB: "4", DI: "5", CS: "6", PO: "8", POCS: "8", OA: "12", BK: "11",
}
const partKinds: Readonly<Record<string, RunnerPlayKind>> = {
  SB: kinds.StolenBase, CS: kinds.CaughtStealing, PO: kinds.Pickoff,
  POCS: kinds.PickoffCaughtStealing, DI: kinds.DefensiveIndifference,
  OA: kinds.OtherAdvance, BK: kinds.Balk,
}
const targets: Readonly<Record<string, PlateBase>> = {
  ...baseCodes, H: PlateBase.enums.HomePlate,
}
const causePattern = /\((WP|PB)\)/gu
const advancePattern = /^([B123])([-X])([123H])(?:\(([^)]*)\))?/u
const mainPattern = /^(SB|CS|POCS|PO)([123H])|^(DI|OA|BK)$/u

const mainParts = (text: string) => {
  const main = Option.getOrElse(Arr.head(text.split(".")), () => Str.empty)
  const beforeModifiers = Arr.head(main.split(/\/(?![^()]*\))/u))
  return Option.match(beforeModifiers, {
    onNone: Arr.empty,
    onSome: (part) => part.split(/[+;]/u),
  })
}

/** Reads causes only when the column flags and marked destinations agree. */
const causeOf = (row: Row, advance: string): Cause | undefined => {
  const tokens = Array.from(advance.matchAll(causePattern), (match) => match[1])
  const match = advancePattern.exec(advance)
  const token = Option.getOrUndefined(Arr.head(tokens))
  const columns = match?.[1] === "B" ? batterColumn :
    runnerColumns[Number(match?.[1]) - 1]
  if (Arr.length(tokens) !== 1 ||
      token === undefined || columns === undefined ||
      !row[columns.player] ||
      row[Str.ReducerConcat.combineAll([token, "_FL"])] !== "T") {
    return undefined
  }
  if (match?.[1] === match?.[3] ||
      !destinationMatches(row[columns.destination], match)) {
    return undefined
  }
  return { origin: columns.origin, token }
}

const destinationMatches = (destination: string | undefined,
  match: RegExpExecArray | null): boolean => {
  if (match === null) return false
  if (match[2] === "X" && !match[4]?.includes("E")) return destination === "0"
  return match[3] === "H" ?
    ["4", "5", "6"].some((code) => code === destination) :
    destination === match[3]
}

/** The main runner part determines the code when Chadwick reports WP/PB. */
const mainCode = (row: Row, text: string): string | undefined => {
  const parts = mainParts(text)
  if (parts.some((part) => part === wild || part === passed)) return undefined
  const first = Option.getOrElse(Arr.head(parts), () => Str.empty)
  const match = mainPattern.exec(first)
  const code = codes[match?.[1] ?? match?.[3] ?? Str.empty]
  if (code !== undefined && (row.EVENT_CD === code ||
      (row.EVENT_CD === "9" && row.WP_FL === "T") ||
      (row.EVENT_CD === "10" && row.PB_FL === "T"))) return code
  if ((/^K[1-9]*$/u.test(first) && row.EVENT_CD === "3" ||
      first === "W" && row.EVENT_CD === "14" ||
      first === "IW" && row.EVENT_CD === "15") &&
      parts.slice(1).some((part) => mainPattern.test(part))) return row.EVENT_CD
  return undefined
}

/** Ensure the text's runner parts agree with the column-derived parts. */
const partsMatch = (event: GameEvent, text: string): boolean => {
  const parts = Predicate.isTagged(event, GameEventKind.enums.RunnerPlay) ?
    event.parts : Predicate.isTagged(event, GameEventKind.enums.BatterPlay) ?
      event.alongside : Arr.empty<RunnerPlayPart>()
  const expected = mainParts(text).flatMap((token) => {
    const match = mainPattern.exec(token)
    return match === null ? Arr.empty() : [match]
  })
  return Arr.length(expected) === Arr.length(parts) && parts.every((part) =>
    expected.some((match) => partMatches(part, match)))
}

const partMatches = (part: RunnerPlayPart, match: RegExpExecArray): boolean => {
  const kind = partKinds[match[1] ?? match[3] ?? Str.empty]
  const base = targets[match[2] ?? Str.empty]
  return kind !== undefined && Predicate.isTagged(part, kind) &&
    ("base" in part ? part.base === base : base === undefined)
}

const causesOf = (row: Row, text: string): ReadonlyArray<Cause> => {
  if (row.WP_FL === "T" && row.PB_FL === "T") return Arr.empty()
  const marked = advances(text).filter((advance) =>
    advance.includes("(WP)") || advance.includes("(PB)"))
  const causes = marked.flatMap((advance) => {
    const cause = causeOf(row, advance)
    return cause === undefined ? Arr.empty() : [cause]
  })
  const originsSeen = new Set(causes.map((cause) => cause.origin))
  const causeCount = Arr.length(causes)
  if (causeCount !== Arr.length(marked) || originsSeen.size !== causeCount) {
    return Arr.empty()
  }
  return causes
}

const withCause = (causes: ReadonlyArray<Cause>, origin: RunnerOrigin,
  outcome: Option.Option<RunnerOutcome>): Option.Option<RunnerOutcome> => {
  const cause = causes.find((each) => each.origin === origin)
  if (cause === undefined) return outcome
  return Option.map(outcome, (stated) => ({ ...stated, cause: Option.some({
    _tag: cause.token === wild ? kinds.WildPitch : kinds.PassedBall,
    fielders: Arr.empty(),
  }) }))
}

const attach = (event: GameEvent, causes: ReadonlyArray<Cause>): GameEvent => {
  if (!Predicate.isTagged(event, GameEventKind.enums.RunnerPlay) &&
      !Predicate.isTagged(event, GameEventKind.enums.BatterPlay)) return event
  const runners = {
    [origins.First]: withCause(causes, origins.First,
      event.runners[origins.First]),
    [origins.Second]: withCause(causes, origins.Second,
      event.runners[origins.Second]),
    [origins.Third]: withCause(causes, origins.Third,
      event.runners[origins.Third]),
  }
  return Predicate.isTagged(event, GameEventKind.enums.BatterPlay) ?
    { ...event, runners: { ...runners, [origins.Batter]:
      withCause(causes, origins.Batter, event.runners[origins.Batter]) } } :
    { ...event, runners }
}

const allCausesPlaced = (
  event: GameEvent, causes: ReadonlyArray<Cause>,
): boolean => {
  if (!Predicate.isTagged(event, GameEventKind.enums.RunnerPlay) &&
      !Predicate.isTagged(event, GameEventKind.enums.BatterPlay)) return false
  const placed = Object.values(event.runners).filter((outcome) =>
    Option.exists(outcome, (stated) => Option.isSome(stated.cause)))
  return Arr.length(placed) === Arr.length(causes)
}

const acceptable = (next: GameEvent, old: Translation, text: string,
  preview: Preview | undefined): boolean => {
  if (preview === undefined) return true
  const proposed = preview(creditPlay(next, text).event)
  if (Result.isFailure(proposed)) return false
  if (Result.isFailure(old)) return true
  const previous = preview(creditPlay(old.success, text).event)
  return Result.isSuccess(previous) &&
    Equal.equals(previous.success, proposed.success)
}

const finish = (translated: Counted<Translation>, row: Row,
  text: string): AuditedTranslation => {
  if (Result.isFailure(translated.value)) {
    return { ...translated, examples: Rec.empty() }
  }
  const credited = creditPlay(translated.value.success, text)
  const audit = auditCredits(credited, row, text)
  return { value: Result.succeed(credited.event), examples: audit.value,
    tally: tallySum.combine(translated.tally, audit.tally) }
}

/** T08a6 tries a cause reading atomically against T08a2's column reading. */
export const translateCauses = (columns: Columns, row: Row, text: string,
  onPitch: boolean, preview?: Preview): AuditedTranslation => {
  const old = columns(row, text, onPitch)
  const causes = causesOf(row, text)
  const code = mainCode(row, text)
  if (code === undefined || Arr.isReadonlyArrayEmpty(causes) ||
      cannotRetry(old.value)) {
    return finish(old, row, text)
  }
  const candidate = columns({ ...row, EVENT_CD: code, WP_FL: "F", PB_FL: "F" },
    text, onPitch, text.replaceAll(causePattern, Str.empty))
  return finish(selectReading(old, candidate, causes, text, preview), row, text)
}

const cannotRetry = (old: Translation): boolean =>
  Result.isFailure(old) && old.failure.detail !== "combinedRunnerPlay"

const selectReading = (
  old: Counted<Translation>, candidate: Counted<Translation>,
  causes: ReadonlyArray<Cause>, text: string, preview: Preview | undefined,
): Counted<Translation> => {
  if (Result.isFailure(candidate.value) ||
      !partsMatch(candidate.value.success, text)) {
    return old
  }
  const event = attach(candidate.value.success, causes)
  if (!allCausesPlaced(event, causes)) return old
  if (!acceptable(event, old.value, text, preview)) {
    return counted(old.value, increment(old.tally, "advanceCauseKept"))
  }
  const names = Arr.map(causes, ({ token }) => `read:advanceCause:${token}`)
  return counted(Result.succeed(event), tallySum.combine(candidate.tally,
    tallyNames(...names)))
}
