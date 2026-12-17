import { Schema } from "effect"

/** Why an entry line was refused (design section 11.3). */
export const HandoffProblem = Schema.Enum({
  BrokenJson: "brokenJson",
  InvalidEntry: "invalidEntry",
  NoncanonicalEntry: "noncanonicalEntry",
})

/** The problem found on one handoff entry line (design section 11.3). */
export type HandoffProblem = typeof HandoffProblem.Type
