import { beforeAll } from "vitest"
import { server } from "vitest/browser"

/**
 * Gives each test file in WebKit a whole allowance of `history.replaceState`.
 *
 * WebKit throws after a hundred `replaceState` and `pushState` calls in ten
 * seconds, and counts them for the whole page, iframes included. The ten
 * seconds are a fixed window that starts at the first call (tried on a page
 * without LO-TEK, WebKit 26.4 and 26.6, 2026-12-27). Vitest runs the test
 * files of a page one after the other, each in an iframe, so a file can
 * start with the allowance spent. `<lt-tabs>` writes the address when a tab
 * is selected that the address does not already point at, and catches the
 * throw, so `lt-tabs-server-answer` spends it without a word, and five
 * tests of the address in `lt-tabs-requirements` threw when that file came
 * next (Playwright 1.63, 2026-12-28).
 *
 * The calls are counted in the top window, which every file of the page
 * shares, and a file that starts inside a window someone has used waits for
 * it to end. The clock and the timer are taken before a test can fake them.
 * Only the calls through the test frame's own `History` are counted, not
 * those in an iframe a test makes, where the model lags behind WebKit and
 * the wait can be too short. The three files that write the address in such
 * iframes (`tabs-registration-address`, `recipe-scripts`,
 * `datastar-recipes`) were each run just before `lt-tabs-requirements`, and
 * passed.
 */
type Window = { start: number; calls: number }
const shared = window.top as unknown as { __ltAddressWindow?: Window }
const clock = (() => {
  const now = performance.now.bind(performance)
  const origin = performance.timeOrigin
  return () => origin + now()
})()
const wait = globalThis.setTimeout.bind(globalThis)
const LENGTH = 10_000

if (server.browser === "webkit") {
  for (const name of ["replaceState", "pushState"] as const) {
    const original = History.prototype[name]
    History.prototype[name] = function (
      this: History,
      ...args: Parameters<History["replaceState"]>
    ) {
      const now = clock()
      const current = shared.__ltAddressWindow
      if (!current || now - current.start >= LENGTH)
        shared.__ltAddressWindow = { start: now, calls: 1 }
      else current.calls++
      return original.apply(this, args)
    }
  }
}

beforeAll(async () => {
  const current = shared.__ltAddressWindow
  if (server.browser !== "webkit" || !current) return
  const left = current.start + LENGTH + 100 - clock()
  if (left > 0) await new Promise((done) => wait(done, left))
}, LENGTH + 5_000)
