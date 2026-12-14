import type { BrowserCommand } from "vitest/node"

/**
 * Sets what the page reads from `prefers-color-scheme`, in all three engines.
 *
 * The tests emulated it through CDP, which only Chromium has, so what LO-TEK
 * does on a dark machine was only ever seen there. Playwright's own
 * `emulateMedia` works in Firefox and WebKit too, but only from the server
 * side, so the tests reach it through this command
 * (`commands.emulateColorScheme` in `src/testing/color-scheme.ts`). `null`
 * gives the page the machine's own setting back.
 */
export const emulateColorScheme: BrowserCommand<
  [scheme: "light" | "dark" | null]
> = async (context, scheme) => {
  if (context.provider.name !== "playwright")
    throw new Error(
      `emulateColorScheme needs Playwright, not ${context.provider.name}`,
    )
  await context.page.emulateMedia({ colorScheme: scheme })
}
