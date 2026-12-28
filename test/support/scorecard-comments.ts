import { Option, Predicate } from "effect"
import type { EventRef } from "../../src/domain/effective.ts"
import { CardElementKind } from "../../src/domain/scorecard.ts"
import type { Scorecard } from "../../src/features/scorecard.ts"
import { sameId } from "./decision-model.ts"

type Element = Scorecard["elements"][number]
type Row = Extract<Element, { readonly _tag: typeof CardElementKind.enums.Row }>
type Line = Row["lines"][number]

const sameRef = (left: EventRef, right: EventRef) =>
  sameId(left.entry, right.entry) && sameId(left.version, right.version) &&
  left.item === right.item

const withoutCommentLine = (
  lines: Row["lines"], index: number, line: Line,
): Row["lines"] => {
  const following = lines[index + 1]
  if (following) {
    return [...lines.slice(0, index), {
      ...following, pitches: [...line.pitches, ...following.pitches],
    }, ...lines.slice(index + 2)]
  }
  return line.pitches.length === 0
    ? lines.slice(0, index)
    : [...lines.slice(0, index), { ...line, event: Option.none() }]
}

const withoutComment = (row: Row, ref: EventRef): Row => {
  const index = row.lines.findIndex(({ event }) =>
    Option.exists(event, (each) => sameRef(each.ref, ref)))
  const line = row.lines[index]
  return line ? { ...row, lines: withoutCommentLine(row.lines, index, line) } : row
}

/** Remove an inserted comment, returning held pitches to the next line. */
export const removeComment = (card: Scorecard, ref: EventRef): Scorecard => ({
  ...card,
  elements: card.elements.flatMap((element): ReadonlyArray<Element> => {
    if (Predicate.isTagged(element, CardElementKind.enums.Row)) {
      return [withoutComment(element, ref)]
    }
    if (Predicate.isTagged(element, CardElementKind.enums.Note) &&
        sameRef(element.event.ref, ref)) return []
    return [element]
  }),
})
