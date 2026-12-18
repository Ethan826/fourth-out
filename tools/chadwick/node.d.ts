declare module "node:fs" {
  /** Reads an entire event file or CSV as UTF-8. */
  export function readFileSync(path: string, encoding: "utf8"): string
  /** Reads the names of the generated CSV files. */
  export function readdirSync(path: string): ReadonlyArray<string>
  /** Writes the complete UTF-8 report at the given path. */
  export function writeFileSync(path: string, data: string): void
}
