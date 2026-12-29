import { commands } from "vitest/browser"
import { waitForPaint } from "./a11y"

declare module "vitest/browser" {
  interface BrowserCommands {
    /** `scripts/emulate-color-scheme.ts`, wired in `vitest.config.ts`. */
    emulateColorScheme: (
      scheme: "light" | "dark" | null,
      media?: "screen" | "print",
    ) => Promise<void>
  }
}

/**
 * Tells the page that the machine is set to light or dark, and whether it is
 * printed, in every engine. It applies to the whole page and would carry
 * over into the next file, so an `afterEach` calls `resetSystemScheme()`.
 */
export async function setSystemScheme(
  scheme: "light" | "dark" | null,
  media?: "screen" | "print",
): Promise<void> {
  await commands.emulateColorScheme(scheme, media)
  await waitForPaint()
}

/**
 * Puts the page back to light and on a screen, Playwright's own start, for
 * an `afterEach`. Not to the machine's own setting: Playwright's WebKit
 * (26.4 and 26.6) follows a Mac set to dark, and every colour test after
 * it read the dark theme (2026-12-27). Chromium does not.
 */
export async function resetSystemScheme(): Promise<void> {
  await setSystemScheme("light", "screen")
}

/**
 * The colour scheme the browser draws its own parts in, read from what it
 * gives `CanvasText` on the element. The computed `color-scheme` cannot say
 * it: `light dark` and `normal` are both what was written, not what was
 * chosen. CanvasText is dark text in the light scheme and light text in the
 * dark one, in all three engines.
 */
export function usedScheme(element: Element): "light" | "dark" {
  const probe = document.createElement("span")
  probe.style.color = "CanvasText"
  element.append(probe)
  const [r, g, b] = (getComputedStyle(probe).color.match(/\d+/g) ?? []).map(
    Number,
  )
  probe.remove()
  if (r === undefined || g === undefined || b === undefined)
    throw new Error(`could not read CanvasText in ${element.tagName}`)
  return r + g + b > 382 ? "dark" : "light"
}
