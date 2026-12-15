/**
 * Checks that no page scrolls sideways on a mobile screen.
 *
 * The site was built for large screens first: the heading broke mid-word,
 * the menu at the top stuck out, and the cards on the front page were wider
 * than the phone. It is easy to reintroduce, since nothing tells you in an
 * ordinary development window.
 *
 * The first check is the one the user notices: can the page actually be
 * dragged sideways? `scrollWidth` alone is misleading, because a code block
 * clipped by `overflow: hidden` counts there without anything being
 * scrollable.
 *
 * The second is content that sticks out of the screen without making the
 * page draggable, because something further out clips it. It does not show
 * as a scrollbar, but the text is gone. The "Remove <file name>" button in
 * the file upload was exactly this. The previews live in shadow roots, so
 * the check has to go into them to see it.
 *
 * Run with: bun run test:docs (build first)
 */

import type { Page } from "playwright"
import { everyPage, readCount, site } from "./site"

/** iPhone SE, the narrowest screen worth taking into account. */
const WIDTH = 375

/*
 * The narrowest window WCAG asks a page to reflow into (1.4.10), with the
 * browser's text size at 200 % (1.4.4): 320 CSS pixels and 32-pixel text.
 * It is the text size, and not zoom, that a person sets in the browser,
 * and it is what a `rem` follows. Asked of the front page and the theme
 * builder, whose layout is written here: the builder was 398 pixels wide
 * there, and the front page 537. The sizes in between are asked too: a
 * plate on the front page fitted at 32 pixels and stood out at 20 to 28,
 * in windows of 320 to 414. The pages inside Starlight are 321 to 738
 * pixels wide at 320 and 32 today, most of them 369 from Starlight's own
 * header, and are not held to it yet.
 */
const WINDOWS = [320, 375, 414]
const TEXT_SIZES = [20, 24, 28, 32]
const AT_LARGE_TEXT = ["/", "/theme-builder/"]

/*
 * The pages are split across several tabs, because the check waits rather
 * than computes.
 *
 * With one tab the 59 pages took 32 seconds, and only 5 seconds of that was
 * CPU time: 19 per cent of one core. The rest was waiting for the network
 * to be quiet (`quiet.ts`). That is why it scales past the core count, and
 * why the number is eight and not four: 32 s with one tab, 8.7 with four, 5.0 with
 * eight, 4.3 with twelve. After eight there is little left to gain.
 */
/** What makes the page wider than `width`, as findings. */
async function outsideTheScreen(page: Page, width: number): Promise<string[]> {
  const result = await page.evaluate((width) => {
    /*
     * `behavior: "instant"`, or we always read 0.
     *
     * Starlight sets `scroll-behavior: smooth` on `<html>`, so a plain
     * `scrollTo` is animated and `window.scrollX` on the next line is
     * still 0. This check was therefore dead on every single page, and it
     * is the only one of the two that covers `body` itself and
     * pseudo-elements, since `collect(document.body)` only collects
     * descendants. A page with a wide `body::after` could be dragged 375
     * pixels sideways and reported green.
     */
    window.scrollTo({ left: width, behavior: "instant" })
    const scrolled = window.scrollX
    window.scrollTo({ left: 0, behavior: "instant" })

    // Every element, including those inside a shadow root.
    const all: HTMLElement[] = []
    const collect = (root: ParentNode) => {
      for (const element of root.querySelectorAll<HTMLElement>("*")) {
        all.push(element)
        if (element.shadowRoot) collect(element.shadowRoot)
      }
    }
    collect(document.body)

    // What sticks out and is not inside something that can scroll on its
    // own. A code block and a wide table have their own scrollbar, and are
    // therefore fine. `hidden` and `clip` do not count: they clip without
    // giving any way to the content, and are exactly the bug we are
    // looking for.
    const outside: string[] = []
    for (const element of all) {
      const box = element.getBoundingClientRect()
      if (box.width === 0 || box.right <= width + 1) continue

      let parent = element.parentElement
      let ownScroll = false
      while (parent) {
        const overflow = getComputedStyle(parent).overflowX
        if (overflow === "auto" || overflow === "scroll") {
          ownScroll = true
          break
        }
        parent = parent.parentElement
      }
      if (ownScroll) continue

      const className = (element.className || "").toString().split(" ")[0]
      const text = (element.textContent ?? "").trim().slice(0, 30)
      outside.push(
        `${element.tagName.toLowerCase()}${className ? `.${className}` : ""} is ${Math.round(box.width)} pixels wide${text ? ` ("${text}")` : ""}`,
      )
    }

    return {
      scrolled,
      culprit: [...new Set(outside)].slice(0, 3).join("; "),
    }
  }, width)

  if (result.scrolled === 0 && result.culprit === "") return []
  return [
    `${result.scrolled > 0 ? `the page can be dragged ${result.scrolled} pixels sideways. ` : ""}${result.culprit || "could not find which element"}`,
  ]
}

const code = await everyPage({
  parallel: readCount("PAGES_IN_PARALLEL", 8),
  viewport: { width: WIDTH, height: 800 },
  check: (page) => outsideTheScreen(page, WIDTH),
})
if (code === 0) console.log(`Everything stays within ${WIDTH} pixels.`)
else if (code === 1)
  console.error(`\nContent stands outside the screen at ${WIDTH} pixels.`)

const large = await site({ pages: AT_LARGE_TEXT.length })
let sizes = 0
const largeCode = await large.run(async () => {
  const cdp = await large.page.context().newCDPSession(large.page)
  for (const path of AT_LARGE_TEXT) {
    await large.open(path)
    for (const width of WINDOWS)
      for (const text of TEXT_SIZES) {
        await large.page.setViewportSize({ width, height: 800 })
        // After the page has loaded: the setting is the browser's, and the
        // page lays itself out again.
        await cdp.send("Page.setFontSizes", {
          fontSizes: { standard: text, fixed: Math.round(text * 0.8125) },
        })
        // Read back, so a setting that did not take is not a green run.
        const root = await large.page.evaluate(
          () => getComputedStyle(document.documentElement).fontSize,
        )
        if (root !== `${text}px`)
          throw new Error(`the text size on ${path} is ${root}, not ${text}px`)
        for (const finding of await outsideTheScreen(large.page, width))
          large.fail(`${path} at ${width} pixels, text ${text}: ${finding}`)
        sizes++
      }
  }
})
// Every size was asked, so a loop cut short is not a green run.
const asked = AT_LARGE_TEXT.length * WINDOWS.length * TEXT_SIZES.length
if (largeCode === 0 && sizes !== asked) {
  console.error(`Checked ${sizes} sizes, where the check says ${asked}.`)
  process.exit(2)
}
if (largeCode === 0)
  console.log(
    `${AT_LARGE_TEXT.join(" and ")} stay within ${WINDOWS.join(", ")} pixels with the text at ${TEXT_SIZES.join(", ")} pixels: ${sizes} sizes.`,
  )
else if (largeCode === 1)
  console.error(
    "\nContent stands outside the screen with large text in a narrow window.",
  )
process.exit(Math.max(code, largeCode))
