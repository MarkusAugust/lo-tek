import { playwright } from "@vitest/browser-playwright"
import { defineConfig } from "vitest/config"
import { emulateColorScheme } from "./scripts/emulate-color-scheme"
import { firefoxLaunch } from "./scripts/firefox-launch"
import { wheelOver } from "./scripts/wheel-over"

export default defineConfig({
  test: {
    include: ["src/**/*.browser.test.ts"],
    // The model tests run on their own, before a pull request:
    // `vitest.model.config.ts`.
    exclude: ["src/**/*.model.browser.test.ts"],
    // One browser run at a time on the machine. The run waits here for
    // another one to finish, and says which.
    globalSetup: ["./scripts/test-slot-setup.ts"],
    // A whole allowance of `history.replaceState` for each file in WebKit.
    // The file says why.
    setupFiles: ["./src/testing/address-budget.ts"],
    browser: {
      enabled: true,
      provider: playwright(),
      // Three browsers, because the whole premise is that we use the
      // browser's own APIs. Those are exactly what differ: :has(),
      // ::file-selector-button, <details name>, popover and pseudo-elements
      // on <input> behave differently.
      instances: [
        { browser: "chromium" },
        /*
         * Firefox runs one file at a time. Each file gets its own page, but
         * all the pages share one Firefox, and Playwright makes the page that
         * gets a mouse action the active window. The tests run in an iframe,
         * where Playwright's focus emulation does not apply: the other pages
         * get `blur`, `:focus` stops matching, and `:hover` goes away. The
         * test is correct, but another file took focus and mouse from it.
         * https://github.com/microsoft/playwright/issues/42933 (focus, open)
         * https://github.com/microsoft/playwright/issues/40562 (mouse)
         * Chromium and WebKit emulate focus and mouse per page.
         *
         * Undocumented: Firefox 150 sends a wheel to the box the last wheel
         * scrolled, for 1.5 s after it (`mousewheel.transaction.timeout`),
         * also when that box is gone and the mouse is over another. A test
         * that turned the wheel right after another one scrolled nothing
         * (2026-12-15, `overscroll.browser.test.ts`). A user does not turn
         * the wheel over two pages within a second and a half.
         */
        {
          browser: "firefox",
          fileParallelism: false,
          provider: playwright({
            launchOptions: {
              ...firefoxLaunch(),
              firefoxUserPrefs: { "mousewheel.transaction.timeout": 0 },
            },
          }),
        },
        { browser: "webkit" },
      ],
      headless: true,
      /*
       * Three minutes, not one, to reach a browser page.
       *
       * The default is 30 seconds, and on a busy machine, such as when two
       * test runs share three browsers, Firefox did not answer before the
       * deadline: "Failed to connect to the browser session … within the
       * timeout", in the middle of a run where 31 files were already green.
       * The deadline is not a test, and a run that stops on it says nothing
       * about the code.
       */
      connectTimeout: 180_000,
      // No test compares images, so the screenshots from failed runs just
      // piled up. The error message says the same. Set it back to true if you
      // ever need the image.
      screenshotFailures: false,
      // What the page reads from `prefers-color-scheme`, and a real mouse
      // wheel, in all three engines.
      commands: { emulateColorScheme, wheelOver },
    },
  },
})
