/**
 * Vitest's global setup for the browser tests: waits until no other browser
 * run is going on this machine, and holds the slot until the process ends.
 * See `test-slot.ts`.
 *
 * It returns nothing. Vitest runs what a setup returns before it closes its
 * browsers ("do teardown before closing the server" in `close()`, vitest
 * 4.1.12), and the next run would then start while these three shut down.
 */
import { holdTestSlot } from "./test-slot"

export default async function setup(): Promise<void> {
  await holdTestSlot("vitest")
}
