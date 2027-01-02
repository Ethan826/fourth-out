export type SaveCall =
  | "reserve" | "write" | "flushFile" | "close" | "read"
  | "link" | "rename" | "flushFolder" | "remove"

export interface Moment {
  readonly call: SaveCall
  readonly side: "before" | "during" | "after"
  readonly published: boolean
  readonly temporary: "absent" | "empty" | "half" | "full"
}

// These images are the save contract. The child does not use this table to
// decide when it has reached a boundary.
export const creationMoments: ReadonlyArray<Moment> = [
  { call: "reserve", side: "before", published: false, temporary: "absent" },
  { call: "reserve", side: "after", published: false, temporary: "empty" },
  { call: "write", side: "before", published: false, temporary: "empty" },
  { call: "write", side: "during", published: false, temporary: "half" },
  { call: "write", side: "after", published: false, temporary: "full" },
  { call: "flushFile", side: "before", published: false, temporary: "full" },
  { call: "flushFile", side: "after", published: false, temporary: "full" },
  { call: "close", side: "before", published: false, temporary: "full" },
  { call: "close", side: "after", published: false, temporary: "full" },
  { call: "link", side: "before", published: false, temporary: "full" },
  { call: "link", side: "after", published: true, temporary: "full" },
  { call: "flushFolder", side: "before", published: true, temporary: "full" },
  { call: "flushFolder", side: "after", published: true, temporary: "full" },
  { call: "remove", side: "before", published: true, temporary: "full" },
  { call: "remove", side: "after", published: true, temporary: "absent" },
]

export const replacementMoments: ReadonlyArray<Moment> = [
  { call: "reserve", side: "before", published: false, temporary: "absent" },
  { call: "reserve", side: "after", published: false, temporary: "empty" },
  { call: "write", side: "before", published: false, temporary: "empty" },
  { call: "write", side: "during", published: false, temporary: "half" },
  { call: "write", side: "after", published: false, temporary: "full" },
  { call: "flushFile", side: "before", published: false, temporary: "full" },
  { call: "flushFile", side: "after", published: false, temporary: "full" },
  { call: "close", side: "before", published: false, temporary: "full" },
  { call: "close", side: "after", published: false, temporary: "full" },
  { call: "read", side: "before", published: false, temporary: "full" },
  { call: "read", side: "after", published: false, temporary: "full" },
  { call: "rename", side: "before", published: false, temporary: "full" },
  { call: "rename", side: "after", published: true, temporary: "absent" },
  { call: "flushFolder", side: "before", published: true, temporary: "absent" },
  { call: "flushFolder", side: "after", published: true, temporary: "absent" },
  { call: "remove", side: "before", published: true, temporary: "absent" },
  { call: "remove", side: "after", published: true, temporary: "absent" },
]
