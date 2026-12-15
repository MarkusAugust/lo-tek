import type { BrowserCommand } from "vitest/node"

/**
 * Puts the mouse over an element in the test's page and turns the wheel, in
 * all three engines.
 *
 * `userEvent` has no wheel, and a `WheelEvent` made in the page scrolls
 * nothing: a browser does not take the default action of an untrusted event.
 * Documented: https://w3c.github.io/uievents/#trusted-events
 * Playwright's mouse sends real input, but only from the server side, so the
 * tests reach it through this command (`wheelOver` in `src/testing/wheel.ts`).
 */
export const wheelOver: BrowserCommand<
  [selector: string, deltaY: number]
> = async (context, selector, deltaY) => {
  if (context.provider.name !== "playwright")
    throw new Error(`wheelOver needs Playwright, not ${context.provider.name}`)
  await context.iframe.locator(selector).hover()
  await context.page.mouse.wheel(0, deltaY)
  // Away again, so no later test finds the mouse over what it mounts.
  await context.page.mouse.move(0, 0)
}
