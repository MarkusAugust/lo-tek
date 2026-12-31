import { commands } from "vitest/browser"

declare module "vitest/browser" {
  interface BrowserCommands {
    /** `scripts/wheel-over.ts`, wired in `vitest.config.ts`. */
    wheelOver: (selector: string, deltaY: number) => Promise<void>
  }
}

/**
 * Turns the mouse wheel over the element the selector finds, and waits until
 * the page has stopped scrolling.
 *
 * The wait ends on `scrollend`, or after a second when the page does not
 * scroll at all. That second is the case the overscroll tests hope for, so
 * it is not a wait that runs out in silence: the control in
 * `overscroll.browser.test.ts` shows that the page does scroll in the same
 * time when nothing holds it back.
 */
export async function wheelOver(
  selector: string,
  deltaY: number,
): Promise<void> {
  const settled = new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer)
      document.removeEventListener("scrollend", done)
      resolve()
    }
    const timer = setTimeout(done, 1000)
    document.addEventListener("scrollend", done)
  })
  await commands.wheelOver(selector, deltaY)
  await settled
}
