declare module "node:fs" {
  /** Reads an entire event file or CSV as UTF-8. */
  export function readFileSync(path: string, encoding: "utf8"): string
  /** Reads the names of the generated CSV files. */
  export function readdirSync(path: string): ReadonlyArray<string>
  /** Writes the complete UTF-8 report at the given path. */
  export function writeFileSync(path: string, data: string): void
  /** Creates a directory and any missing parents. */
  export function mkdirSync(path: string, options: { recursive: true }): string | undefined
  /** Removes a generated directory tree, allowing an absent path. */
  export function rmSync(path: string, options: { recursive: true; force: true }): void
  /** Copies a season's TEAM file without altering its bytes. */
  export function copyFileSync(source: string, destination: string): void
}
/** Command-line status and diagnostics. */
declare const console: { log(message: string): void; error(detail: unknown): void }
/** Exit status of the local check command. */
declare const process: { exitCode: number }
declare module "node:child_process" {
  /** Runs Chadwick in a season directory and captures the ASCII output. */
  export function spawnSync(command: string, args: ReadonlyArray<string>,
    options: { cwd: string; encoding: "utf8"; maxBuffer: number }): {
      readonly status: number | null
      readonly stdout: string
      readonly stderr: string
      readonly error?: Error
    }
}
