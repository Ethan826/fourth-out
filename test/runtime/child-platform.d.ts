declare module "node:child_process" {
  /** A test child with captured stdout, killed and reaped by its test scope. */
  export interface RuntimeTestChild {
    readonly stdout: {
      setEncoding(encoding: "utf8"): void
      on(event: "data", listener: (chunk: string) => void): void
    }
    kill(signal: "SIGKILL" | "SIGTERM"): boolean
    on(event: "error", listener: (error: Error) => void): void
    on(event: "close", listener: (code: number | null, signal: string | null) => void): void
  }
  /** Runs a Bun fixture with protocol output on stdout. */
  export function spawn(
    file: string,
    args: ReadonlyArray<string>,
    options: { readonly stdio: readonly ["ignore", "pipe", "inherit"] },
  ): RuntimeTestChild
}
declare module "node:process" {
  /** The subprocess's executable, script and positional arguments. */
  export const argv: ReadonlyArray<string>
  /** The subprocess's protocol output stream. */
  export const stdout: { readonly write: (text: string) => boolean }
  /** The lock-race child's release signal and parent-lifetime channel. */
  export const stdin: { readonly once: (event: "data" | "end", listener: () => void) => void }
  /** Sends a status to the launcher when it opened an IPC channel. */
  export const send: ((text: string) => void) | undefined
  /** The current Bun executable for launching more test contenders. */
  export const execPath: string
  /** Ends the fixture if its launcher disappears. */
  export function exit(status: number): never
  /** Registers and removes the launcher's graceful interruption handler. */
  export function once(event: "SIGTERM", listener: () => void): void
  export function removeListener(event: "SIGTERM", listener: () => void): void
}
