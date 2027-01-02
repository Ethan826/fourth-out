declare module "node:process" {
  /** Sends a fatal signal to this fixture process. */
  export const pid: number
  export function kill(process: number, signal: "SIGKILL"): boolean
}
