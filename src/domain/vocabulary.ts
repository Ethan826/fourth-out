import { Array as Arr, Option, Order, Record as Rec } from "effect"

/**
 * Compare members by their schema's declaration order (V01 ruling 5).
 * A value that is not a member takes the position after the last member,
 * so it sorts after every member and equal to any other non-member.
 */
export const memberOrder = <Members extends Readonly<Record<string, string>>>(
  vocabulary: { readonly enums: Members },
): Order.Order<Members[keyof Members]> => {
  const members: ReadonlyArray<string> = Rec.values(vocabulary.enums)
  const positionOf = (value: string) => {
    const isValue = (member: string) => member === value
    return Option.getOrElse(
      Arr.findFirstIndex(members, isValue),
      () => Arr.length(members),
    )
  }
  return Order.mapInput(Order.Number, positionOf)
}
