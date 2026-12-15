/// <reference path="../../../types/css.d.ts" />
/// <reference types="@vitest/browser-playwright" />

import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest"
import { cdp, page, server, userEvent } from "vitest/browser"

import {
  expectNoAccessibilityViolations,
  mount,
  waitForPaint,
} from "../../../testing/a11y"
import { tooltip } from "./tooltip"

import "../../../tokens/tokens.css"
import "./tooltip.css"
import "../button/button.css"

describe("lt-tooltip", () => {
  beforeEach(() => {
    mount(`
      <span class="lt-tooltip">
        <button class="lt-button" data-variant="ghost" type="button"
          aria-describedby="hint" id="trigger">Appraise</button>
        <span class="lt-tooltip__bubble" role="tooltip" id="hint">
          All chrome is appraised at street value
        </span>
      </span>
    `)
  })

  it("shows the bubble when the trigger gets focus, not only on hover", () => {
    const bubble = document.getElementById("hint") as HTMLElement
    expect(getComputedStyle(bubble).display).toBe("none")

    ;(document.getElementById("trigger") as HTMLElement).focus()

    // A bubble that only comes with the mouse does not exist for someone
    // using the keyboard. Hence :focus-within as well as :hover.
    expect(getComputedStyle(bubble).display).toBe("block")
  })

  it("keeps the text in the accessibility tree while it is hidden", () => {
    const bubble = document.getElementById("hint") as HTMLElement

    // The bubble is `display: none` until it shows, and the text is still the
    // button's description: `aria-describedby` includes the content of a
    // hidden element it points to (accname, step 2A). It used to be
    // `visibility: hidden` for this reason, and then took up space and caused
    // horizontal scrolling.
    expect(bubble.textContent?.trim()).not.toBe("")
    expect(
      (document.getElementById("trigger") as HTMLElement).getAttribute(
        "aria-describedby",
      ),
    ).toBe("hint")
  })

  it.skipIf(server.browser !== "chromium")(
    "is the button's description also while it is hidden",
    async () => {
      // The bubble is `display: none`, and the text must still be the
      // button's description through `aria-describedby`. The accessibility
      // tree can only be read over CDP, which only Chromium has from here.
      expect(
        getComputedStyle(document.getElementById("hint") as Element).display,
      ).toBe("none")
      const { frameTree } = (await cdp().send("Page.getFrameTree")) as {
        frameTree: {
          frame: { id: string; url: string }
          childFrames?: unknown[]
        }
      }
      type Frame = { frame: { id: string; url: string }; childFrames?: Frame[] }
      const find = (frame: Frame): string | undefined =>
        frame.frame.url === location.href
          ? frame.frame.id
          : (frame.childFrames ?? []).map(find).find(Boolean)
      const frameId = find(frameTree as Frame)
      const { nodes } = (await cdp().send("Accessibility.getFullAXTree", {
        frameId,
      })) as {
        nodes: Array<{
          name?: { value?: string }
          description?: { value?: string }
          role?: { value?: string }
        }>
      }
      const button = nodes.find(
        (node) =>
          node.role?.value === "button" && node.name?.value === "Appraise",
      )

      expect(button?.description?.value?.trim()).toBe(
        "All chrome is appraised at street value",
      )
    },
  )

  it("takes up no space while hidden, so it causes no horizontal scrolling", () => {
    mount(`
      <div style="inline-size: 320px; overflow: auto" id="narrow">
        <div style="display: flex; justify-content: flex-end">
          <span class="lt-tooltip">
            <button type="button" aria-describedby="edge">i</button>
            <span class="lt-tooltip__bubble" role="tooltip" id="edge">A long explanation that is wider than the button</span>
          </span>
        </div>
      </div>`)
    const narrow = document.getElementById("narrow") as HTMLElement

    expect(narrow.scrollWidth).toBe(narrow.clientWidth)
  })

  it("sets the attributes from the builder function", () => {
    expect(tooltip()).toEqual({ class: "lt-tooltip" })
    expect(tooltip.bubble).toBe("lt-tooltip__bubble")
  })

  it("has no accessibility violations", async () => {
    await waitForPaint()
    await expectNoAccessibilityViolations()
  })
})

/*
 * The bubble keeps inside the window at every edge and corner: centred
 * above the trigger with a gap, below it where there is no room above, and
 * pushed in at a side edge, still over the trigger. The pointer can move
 * from the trigger into it (WCAG 1.4.13), over the gap the wrapper bridges,
 * and nothing beside that takes a click. The window is set here, since the
 * edge is the window's and not a box's.
 */
describe("lt-tooltip at the edges of the window", () => {
  beforeAll(async () => {
    await page.viewport(400, 300)
  })
  afterAll(async () => {
    await page.viewport(414, 896)
  })

  const LONG =
    "All chrome is appraised at street value, and the fixer takes her cut"
  const TOOLTIP = (style = "") => `
    <span class="lt-tooltip" style="${style}">
      <button class="lt-button" type="button" aria-describedby="hint" id="trigger">i</button>
      <span class="lt-tooltip__bubble" role="tooltip" id="hint">${LONG}</span>
    </span>`
  /** A trigger placed in the page by `where`, absolutely, so the page scrolls with what sticks out. */
  function placed(where: string, dir = "ltr") {
    mount(`<div dir="${dir}">${TOOLTIP(`position: absolute; ${where}`)}</div>`)
    return parts()
  }
  function parts() {
    const trigger = document.getElementById("trigger") as HTMLElement
    return {
      trigger,
      wrapper: trigger.closest(".lt-tooltip") as HTMLElement,
      bubble: document.getElementById("hint") as HTMLElement,
    }
  }
  /** Shown by focus, with where the trigger and the bubble stand. */
  async function shown(where: string, dir = "ltr") {
    const found = placed(where, dir)
    found.trigger.focus()
    await waitForPaint()
    return {
      ...found,
      button: found.trigger.getBoundingClientRect(),
      box: found.bubble.getBoundingClientRect(),
    }
  }
  const rendered = (element: Element) =>
    getComputedStyle(element).display !== "none"
  const inside = (box: DOMRect) => ({
    left: box.left >= 0,
    right: box.right <= document.documentElement.clientWidth,
    top: box.top >= 0,
    bottom: box.bottom <= document.documentElement.clientHeight,
  })
  const ALL = { left: true, right: true, top: true, bottom: true }
  const overlaps = (button: DOMRect, box: DOMRect) =>
    Math.min(button.right, box.right) > Math.max(button.left, box.left)
  const centred = (button: DOMRect, box: DOMRect) =>
    Math.abs((box.left + box.right) / 2 - (button.left + button.right) / 2) < 1

  const PLACES = [
    ["the middle", "top: 150px; left: 180px", "ltr", "above", true],
    ["the top centre", "top: 0; left: 180px", "ltr", "below", true],
    ["the left edge", "top: 150px; left: 0", "ltr", "above", false],
    ["the right edge", "top: 150px; right: 0", "ltr", "above", false],
    ["the top left corner", "top: 0; left: 0", "ltr", "below", false],
    ["the top right corner", "top: 0; right: 0", "ltr", "below", false],
    ["the bottom left corner", "bottom: 0; left: 0", "ltr", "above", false],
    ["the bottom right corner", "bottom: 0; right: 0", "ltr", "above", false],
  ] as const

  for (const [place, where, dir, side, middle] of PLACES)
    it(`stands inside the window ${side} the trigger at ${place}`, async () => {
      const { button, box } = await shown(where, dir)

      if (side === "above")
        expect(box.bottom, "above the trigger").toBeLessThanOrEqual(button.top)
      else
        expect(box.top, "below the trigger").toBeGreaterThanOrEqual(
          button.bottom,
        )
      expect(inside(box)).toEqual(ALL)
      expect(overlaps(button, box), "over the trigger").toBe(true)
      if (middle) expect(centred(button, box), "centred on it").toBe(true)
    })

  /*
   * Every point on a straight line from the trigger's centre across to the
   * bubble is the trigger, the bridge over the gap, which is the wrapper's,
   * or the bubble: the pointer can go there as slowly as it likes. The line
   * runs straight up or down, where the trigger and the bubble both stand:
   * the bridge is as wide as the trigger, and a slanted line to a bubble
   * pushed in from an edge leaves it. Beside the trigger, in the gap,
   * nothing of the tooltip takes the pointer.
   */
  for (const [place, where, dir, side] of PLACES.filter(
    ([place]) =>
      place === "the middle" ||
      place === "the top centre" ||
      place === "the left edge" ||
      place === "the bottom right corner",
  ))
    it(`can be reached from the trigger straight ${side === "above" ? "up" : "down"}, at ${place}`, async () => {
      const { button, box, wrapper } = await shown(where, dir)
      const x = Math.min(
        Math.max((button.left + button.right) / 2, box.left + 1),
        box.right - 1,
      )
      const from = { x, y: (button.top + button.bottom) / 2 }
      const to = { x, y: (box.top + box.bottom) / 2 }
      const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y))
      const off: string[] = []
      for (let step = 0; step <= steps; step++) {
        const x = from.x + ((to.x - from.x) * step) / steps
        const y = from.y + ((to.y - from.y) * step) / steps
        const at = document.elementFromPoint(x, y)
        if (!(at && wrapper.contains(at)))
          off.push(`${Math.round(x)},${Math.round(y)}`)
      }
      expect(off, "points on the way that are not the tooltip").toEqual([])

      const gap =
        side === "above"
          ? (box.bottom + button.top) / 2
          : (button.bottom + box.top) / 2
      const beside = button.right + 4
      const at = document.elementFromPoint(beside, gap)
      if (beside < document.documentElement.clientWidth)
        expect(
          at !== null && wrapper.contains(at) && !(at === parts().bubble),
          "the gap beside the trigger is the tooltip's",
        ).toBe(false)
    })

  /*
   * Right to left, the bubble stands as it always did, in every browser:
   * centred above the trigger, with the bridge over the gap below it. It is
   * not kept inside the window, so at an edge or at the top part of it can
   * stand outside. That is the known limit: one browser placed an anchored
   * bubble right to left on the wrong side.
   */
  for (const [place, where] of [
    ["in the middle", "top: 150px; left: 180px"],
    ["at the right edge", "top: 150px; right: 0"],
    ["at the top", "top: 0; left: 180px"],
  ] as const)
    it(`stands centred above the trigger right to left ${place}`, async () => {
      const { button, box } = await shown(where, "rtl")

      expect(box.bottom, "above the trigger").toBeLessThanOrEqual(button.top)
      expect(centred(button, box), "centred on it").toBe(true)
      if (place === "in the middle") expect(inside(box)).toEqual(ALL)
    })

  for (const [place, where] of [
    ["in the middle", "top: 150px; left: 180px"],
    ["at the right edge", "top: 150px; right: 0"],
  ] as const)
    it(`can be reached from the trigger straight up right to left ${place}`, async () => {
      const { button, box, wrapper } = await shown(where, "rtl")
      const x = (button.left + button.right) / 2
      const off: number[] = []
      for (
        let y = (button.top + button.bottom) / 2;
        y >= Math.max(box.top + 1, (box.top + box.bottom) / 2);
        y -= 1
      ) {
        const at = document.elementFromPoint(x, y)
        if (!(at && wrapper.contains(at))) off.push(Math.round(y))
      }
      expect(off, "points on the way up that are not the tooltip").toEqual([])
    })

  /* A click right beside the trigger, on the side away from the bubble, reaches what is there. */
  for (const [place, layout, side] of [
    ["under a trigger whose bubble is above", "column", "above"],
    ["above a trigger whose bubble went below", "column-reverse", "below"],
  ] as const)
    it(`lets a click through to a link right ${place}`, async () => {
      // The trigger near the top, so a bubble above it would not fit: it
      // goes below, and the link stands over the trigger.
      const top = side === "above" ? "150px" : "0"
      mount(`
        <div style="position: absolute; top: ${top}; left: 180px; display: flex; flex-direction: ${layout}; align-items: flex-start">
          ${TOOLTIP()}
          <a href="#next" id="next">The link beside it</a>
        </div>`)
      const { trigger, bubble } = parts()
      const link = document.getElementById("next") as HTMLAnchorElement
      let followed = false
      link.addEventListener("click", (event) => {
        event.preventDefault()
        followed = true
      })
      trigger.focus()
      await waitForPaint()
      const button = trigger.getBoundingClientRect()
      const box = bubble.getBoundingClientRect()
      const near = link.getBoundingClientRect()
      expect(
        side === "above" ? box.bottom <= button.top : box.top >= button.bottom,
        `the bubble is ${side} the trigger`,
      ).toBe(true)
      const y = side === "above" ? button.bottom + 4 : button.top - 4
      expect(
        y >= near.top && y <= near.bottom,
        "the link is 4 px from the trigger",
      ).toBe(true)

      await userEvent.click(link, {
        position: {
          x: Math.min(button.width, near.width) / 2,
          y: y - near.top,
        },
        force: true,
      })

      expect(followed, "the click reached the link").toBe(true)
    })

  /*
   * An ancestor that is the containing block of a fixed element, and too
   * small for the bubble above or below: the bubble must not be pushed
   * over its own trigger, where it would take the trigger's clicks.
   */
  for (const ancestor of [
    "transform: translateX(0)",
    "backdrop-filter: blur(1px)",
  ])
    it(`does not cover its trigger in a small box with ${ancestor}`, async () => {
      mount(`
        <div style="position: absolute; top: 150px; left: 180px; inline-size: 40px; block-size: 40px; ${ancestor}">
          ${TOOLTIP()}
        </div>`)
      const { trigger } = parts()
      trigger.focus()
      await waitForPaint()
      const button = trigger.getBoundingClientRect()
      const at = document.elementFromPoint(
        (button.left + button.right) / 2,
        (button.top + button.bottom) / 2,
      )

      expect(
        at !== null && trigger.contains(at),
        `the trigger's centre is ${at?.outerHTML.slice(0, 60)}`,
      ).toBe(true)
    })

  /* Hidden, it takes no space: the window does not scroll at any edge. */
  for (const [place, where, dir, around] of [
    ["the top", "top: 0; left: 180px", "ltr", ""],
    ["the left edge", "top: 150px; left: 0", "ltr", ""],
    ["the right edge", "top: 150px; right: 0", "ltr", ""],
    ["the right edge, right to left", "top: 150px; right: 0", "rtl", ""],
    [
      "the right edge, in a box with a transform",
      "top: 150px; right: 0",
      "ltr",
      "transform: translateX(0)",
    ],
    ["the bottom right corner", "bottom: 0; right: 0", "ltr", ""],
  ] as const)
    it(`takes no space while hidden at ${place}, so the window does not scroll`, async () => {
      mount(`
        <div dir="${dir}" style="position: absolute; inset: 0; ${around}">
          ${TOOLTIP(`position: absolute; ${where}`)}
        </div>`)
      await waitForPaint()
      const root = document.scrollingElement as HTMLElement

      expect([root.scrollWidth, root.scrollHeight]).toEqual([
        root.clientWidth,
        root.clientHeight,
      ])
    })

  /* Two tooltips side by side: the one the pointer left is gone. */
  it("closes the tooltip the pointer left for its neighbour, which it does not cover", async () => {
    mount(`
      <div style="position: absolute; top: 150px; left: 150px; display: flex; gap: 4px">
        <span class="lt-tooltip"><button class="lt-button" type="button" aria-describedby="a-hint" id="a">A</button><span class="lt-tooltip__bubble" role="tooltip" id="a-hint">${LONG}</span></span>
        <span class="lt-tooltip"><button class="lt-button" type="button" aria-describedby="b-hint" id="b">B</button><span class="lt-tooltip__bubble" role="tooltip" id="b-hint">The second one</span></span>
      </div>`)
    const [a, b, aHint, bHint] = ["a", "b", "a-hint", "b-hint"].map(
      (id) => document.getElementById(id) as HTMLElement,
    )
    ;(document.activeElement as HTMLElement | null)?.blur()
    await userEvent.hover(a)
    await userEvent.hover(b)
    for (let frame = 0; frame < 60 && rendered(aHint); frame++)
      await waitForPaint()

    expect(rendered(aHint), "the first one").toBe(false)
    expect(rendered(bHint), "the second one").toBe(true)
    const box = bHint.getBoundingClientRect()
    const at = document.elementFromPoint(
      (box.left + box.right) / 2,
      (box.top + box.bottom) / 2,
    )
    expect(
      at !== null && bHint.contains(at),
      "the second bubble is on top",
    ).toBe(true)
    const button = b.getBoundingClientRect()
    const onB = document.elementFromPoint(
      (button.left + button.right) / 2,
      (button.top + button.bottom) / 2,
    )
    expect(onB !== null && b.contains(onB), "the second trigger").toBe(true)
  })

  /*
   * In WebKit a fixed, anchored pseudo-element that is taken away crashed
   * the page's process. Showing, leaving and showing again must leave a
   * page that still answers: a crash fails the test where it is asked.
   */
  it("still answers after the pointer shows, leaves and shows the bubble again", async () => {
    const { trigger, bubble } = placed("top: 150px; left: 180px")
    ;(document.activeElement as HTMLElement | null)?.blur()
    await userEvent.hover(trigger)
    await waitForPaint()
    await userEvent.hover(document.documentElement, {
      position: { x: 2, y: 2 },
      force: true,
    })
    await waitForPaint()
    await userEvent.hover(trigger)
    for (let frame = 0; frame < 60 && !rendered(bubble); frame++)
      await waitForPaint()

    expect(rendered(bubble)).toBe(true)
  })

  /*
   * On a scrolled page, or in a scrolled box. The bridge over the gap is
   * placed against the trigger and the bubble like the bubble, and must
   * stand where they do at any scroll: never over the trigger, where it
   * takes the trigger's clicks, and never beside or below it.
   */
  describe("on a scrolled page", () => {
    afterEach(() => {
      window.scrollTo({ top: 0, behavior: "instant" })
    })

    /**
     * A page `scroll` + 1000 px tall, scrolled by `scroll`, with `content`
     * placed `y` px down the window, at 180 px from the left.
     */
    async function scrolled(scroll: number, y: number, content = TOOLTIP()) {
      mount(`
        <div style="position: relative; block-size: ${scroll + 1000}px">
          <div style="position: absolute; top: ${scroll + y}px; left: 180px; display: flex; flex-direction: column; align-items: flex-start">
            ${content}
          </div>
        </div>`)
      window.scrollTo({ top: scroll, behavior: "instant" })
      await waitForPaint()
      expect(Math.round(window.scrollY), "the page is scrolled").toBe(scroll)
    }
    /** In a box that scrolls by `scroll`, the tooltip `y` px down its window. */
    async function inBox(scroll: number, y: number) {
      mount(`
        <div id="box" style="position: relative; overflow: auto; block-size: 280px; inline-size: 380px">
          <div style="position: relative; block-size: ${scroll + 1000}px">
            <div style="position: absolute; top: ${scroll + y}px; left: 170px">${TOOLTIP()}</div>
          </div>
        </div>`)
      const box = document.getElementById("box") as HTMLElement
      box.scrollTop = scroll
      await waitForPaint()
      expect(box.scrollTop, "the box is scrolled").toBe(scroll)
    }
    /** The trigger's centre is the trigger, and a click there runs its handler. */
    async function clickable() {
      const { trigger, bubble } = parts()
      let clicked = 0
      trigger.addEventListener("click", () => {
        clicked += 1
      })
      trigger.focus()
      await waitForPaint()
      expect(rendered(bubble), "shown").toBe(true)
      const button = trigger.getBoundingClientRect()
      const at = document.elementFromPoint(
        (button.left + button.right) / 2,
        (button.top + button.bottom) / 2,
      )
      expect(
        at !== null && trigger.contains(at),
        `the trigger's centre is ${at?.outerHTML.slice(0, 50)}`,
      ).toBe(true)
      await userEvent.click(trigger, { force: true })
      expect(clicked, "clicks on the trigger").toBe(1)
    }
    /** Every point straight up or down from the trigger's centre to the bubble is the tooltip's. */
    async function reachable(side: "above" | "below") {
      const { trigger, bubble, wrapper } = parts()
      trigger.focus()
      await waitForPaint()
      const button = trigger.getBoundingClientRect()
      const box = bubble.getBoundingClientRect()
      expect(
        side === "above" ? box.bottom <= button.top : box.top >= button.bottom,
        `the bubble is ${side} the trigger`,
      ).toBe(true)
      const x = Math.min(
        Math.max((button.left + button.right) / 2, box.left + 1),
        box.right - 1,
      )
      const [from, to] = [
        (button.top + button.bottom) / 2,
        (box.top + box.bottom) / 2,
      ]
      const off: number[] = []
      for (let step = 0; step <= Math.abs(to - from); step++) {
        const y = from + Math.sign(to - from) * step
        const at = document.elementFromPoint(x, y)
        if (!(at && wrapper.contains(at))) off.push(Math.round(y))
      }
      expect(off, "points on the way that are not the tooltip").toEqual([])
    }

    for (const scroll of [50, 350, 3000]) {
      it(`keeps the trigger clickable with the bubble above, scrolled by ${scroll} px`, async () => {
        await scrolled(scroll, 150)
        await clickable()
      })

      it(`can be reached straight up, scrolled by ${scroll} px`, async () => {
        await scrolled(scroll, 150)
        await reachable("above")
      })

      it(`can be reached straight down with the trigger at the top of the window, scrolled by ${scroll} px`, async () => {
        await scrolled(scroll, 0)
        await reachable("below")
      })

      it(`lets a click through to a link right under the trigger, scrolled by ${scroll} px`, async () => {
        await scrolled(
          scroll,
          150,
          `${TOOLTIP()}<a href="#under" id="under">The link under it</a>`,
        )
        const { trigger } = parts()
        const link = document.getElementById("under") as HTMLAnchorElement
        let followed = false
        link.addEventListener("click", (event) => {
          event.preventDefault()
          followed = true
        })
        trigger.focus()
        await waitForPaint()
        const button = trigger.getBoundingClientRect()
        const under = link.getBoundingClientRect()

        await userEvent.click(link, {
          position: {
            x: Math.min(button.width, under.width) / 2,
            y: button.bottom + 4 - under.top,
          },
          force: true,
        })

        expect(followed, "the click 4 px under the trigger").toBe(true)
      })
    }

    it("keeps the trigger clickable and the bubble reachable in a scrolled box", async () => {
      await inBox(350, 150)
      await clickable()
      await reachable("above")
    })
  })

  /*
   * The direction around a tooltip changed while the page is open, with a
   * second tooltip on the page. In WebKit a fixed, anchored pseudo-element
   * that stops matching crashed the page's process. After each step the
   * page must still answer: a crash fails the test where it is asked.
   */
  describe("when the direction around it changes", () => {
    /** Two tooltips in their own parents, one of which gets the direction. */
    async function pair() {
      // The pointer away from both: a bubble under it would stay shown.
      await userEvent.hover(document.documentElement, {
        position: { x: 2, y: 290 },
        force: true,
      })
      mount(`
        <p id="holder" style="position: absolute; top: 150px; left: 40px">
          <span class="lt-tooltip"><button class="lt-button" type="button" aria-describedby="one-hint" id="one">One</button><span class="lt-tooltip__bubble" role="tooltip" id="one-hint">${LONG}</span></span>
        </p>
        <p id="other" style="position: absolute; top: 150px; left: 240px">
          <span class="lt-tooltip"><button class="lt-button" type="button" aria-describedby="two-hint" id="two">Two</button><span class="lt-tooltip__bubble" role="tooltip" id="two-hint">The second one</span></span>
        </p>`)
      await waitForPaint()
      return {
        holder: document.getElementById("holder") as HTMLElement,
        one: document.getElementById("one") as HTMLElement,
        two: document.getElementById("two") as HTMLElement,
        oneHint: document.getElementById("one-hint") as HTMLElement,
        twoHint: document.getElementById("two-hint") as HTMLElement,
      }
    }
    /** The page still answers: it reads the DOM and moves focus. */
    async function answers(step: string, focusable: HTMLElement) {
      await waitForPaint()
      await waitForPaint()
      expect(document.querySelectorAll(".lt-tooltip").length, step).toBe(2)
      focusable.focus()
      expect(document.activeElement, step).toBe(focusable)
      focusable.blur()
    }
    /** Shown by focus, then hidden. */
    async function showAndHide(trigger: HTMLElement, hint: HTMLElement) {
      trigger.focus()
      await waitForPaint()
      expect(rendered(hint), "shown").toBe(true)
      trigger.blur()
      // The bubble fades out before it is gone.
      for (let frame = 0; frame < 60 && rendered(hint); frame++)
        await waitForPaint()
      expect(rendered(hint), "hidden").toBe(false)
    }

    it("still answers when one tooltip's parent turns right to left and back, with another on the page", async () => {
      const { holder, one, two, oneHint, twoHint } = await pair()
      await showAndHide(one, oneHint)
      await answers("after showing one", two)

      holder.dir = "rtl"
      await answers("after dir=rtl on its parent", two)
      await showAndHide(one, oneHint)
      await showAndHide(two, twoHint)
      await answers("after showing both right to left", one)

      holder.dir = "ltr"
      await answers("after dir=ltr again", two)
      await showAndHide(one, oneHint)
      await showAndHide(two, twoHint)
      await answers("after showing both again", one)
    })

    it("still answers when the direction changes while a bubble is shown", async () => {
      const { holder, one, two, oneHint } = await pair()
      one.focus()
      await waitForPaint()
      expect(rendered(oneHint), "shown").toBe(true)

      holder.dir = "rtl"
      await waitForPaint()
      await waitForPaint()
      expect(rendered(oneHint), "still shown right to left").toBe(true)
      holder.dir = "ltr"
      await waitForPaint()
      await waitForPaint()
      expect(rendered(oneHint), "still shown left to right").toBe(true)
      await answers("after both changes", two)
    })
  })

  describe.skipIf(server.browser !== "chromium")("with reduced motion", () => {
    afterEach(async () => {
      await cdp().send("Emulation.setEmulatedMedia", { features: [] })
      await waitForPaint()
    })

    it("shows the bubble at once", async () => {
      await cdp().send("Emulation.setEmulatedMedia", {
        features: [{ name: "prefers-reduced-motion", value: "reduce" }],
      })
      const { trigger, bubble } = placed("top: 150px; left: 180px")
      trigger.focus()

      expect(getComputedStyle(bubble).opacity).toBe("1")
    })
  })
})

/*
 * The wrapper is stretched wider than its trigger by the layout around it,
 * as in a flex column, as a block, or in a grid cell. The bubble belongs to
 * the trigger: it stands centred over it and can be reached from it, not
 * over the middle of the wrapper.
 */
describe("lt-tooltip in a wrapper wider than its trigger", () => {
  beforeAll(async () => {
    await page.viewport(800, 400)
  })
  afterAll(async () => {
    await page.viewport(414, 896)
  })

  const TEXT = "The fixer appraises the chrome before she names her cut"
  const tip = (wrapperStyle = "", buttonStyle = "") => `
    <span class="lt-tooltip" style="${wrapperStyle}">
      <button class="lt-button" type="button" aria-describedby="hint" id="trigger" style="${buttonStyle}">Appraise</button>
      <span class="lt-tooltip__bubble" role="tooltip" id="hint">${TEXT}</span>
    </span>`
  /** The box the wrapper stands in: 480px wide, with room on every side. */
  const box = (top: string, style: string, inner: string) =>
    `<div style="position: absolute; top: ${top}; left: 150px; inline-size: 480px; ${style}">${inner}</div>`
  const LAYOUTS = [
    [
      "a flex column that stretches",
      (top: string) =>
        box(
          top,
          "display: flex; flex-direction: column; align-items: stretch",
          tip(),
        ),
    ],
    [
      "a block container, as a block",
      (top: string) => box(top, "", tip("display: block")),
    ],
    [
      "a grid cell",
      (top: string) =>
        box(top, "display: grid; grid-template-columns: 1fr", tip()),
    ],
  ] as const

  async function shown(html: string) {
    mount(html)
    const trigger = document.getElementById("trigger") as HTMLElement
    const wrapper = trigger.closest(".lt-tooltip") as HTMLElement
    const bubble = document.getElementById("hint") as HTMLElement
    trigger.focus()
    await waitForPaint()
    return {
      wrapper,
      button: trigger.getBoundingClientRect(),
      bubble: bubble.getBoundingClientRect(),
    }
  }
  const middle = (r: DOMRect) => (r.left + r.right) / 2
  /** The points on the straight line from the trigger's centre to the bubble's middle row that are not the tooltip. */
  function offTheWay(button: DOMRect, bubble: DOMRect, wrapper: Element) {
    const x = middle(button)
    const from = (button.top + button.bottom) / 2
    const to = (bubble.top + bubble.bottom) / 2
    const off: number[] = []
    for (let step = 0; step <= Math.abs(to - from); step++) {
      const y = from + Math.sign(to - from) * step
      const at = document.elementFromPoint(x, y)
      if (!(at && wrapper.contains(at))) off.push(Math.round(y))
    }
    return off
  }

  for (const [layout, html] of LAYOUTS)
    for (const [where, top, side] of [
      ["with room around", "180px", "above"],
      ["at the top of the window", "0", "below"],
    ] as const)
      it(`stands centred ${side} the trigger, not the wrapper, in ${layout} ${where}`, async () => {
        const { wrapper, button, bubble } = await shown(html(top))
        const wide = wrapper.getBoundingClientRect()
        expect(
          wide.width - button.width,
          "the wrapper is wider",
        ).toBeGreaterThan(300)

        if (side === "above")
          expect(bubble.bottom, "above").toBeLessThanOrEqual(button.top)
        else expect(bubble.top, "below").toBeGreaterThanOrEqual(button.bottom)
        expect(
          Math.abs(middle(bubble) - middle(button)),
          "off the trigger's centre",
        ).toBeLessThanOrEqual(1)
        expect(
          Math.min(button.right, bubble.right) >
            Math.max(button.left, bubble.left),
          "over the trigger",
        ).toBe(true)
        expect(
          offTheWay(button, bubble, wrapper),
          `points on the way ${side === "above" ? "up" : "down"} that are not the tooltip`,
        ).toEqual([])
      })

  for (const [where, top, side] of [
    ["with room around", "180px", "above"],
    ["at the top of the window", "0", "below"],
  ] as const)
    it(`stands centred ${side} a trigger as wide as its stretched wrapper ${where}`, async () => {
      const { wrapper, button, bubble } = await shown(
        box(
          top,
          "display: flex; flex-direction: column; align-items: stretch",
          tip("", "inline-size: 100%"),
        ),
      )
      expect(button.width, "the trigger is full width").toBeGreaterThan(470)

      if (side === "above")
        expect(bubble.bottom, "above").toBeLessThanOrEqual(button.top)
      else expect(bubble.top, "below").toBeGreaterThanOrEqual(button.bottom)
      expect(
        Math.abs(middle(bubble) - middle(button)),
        "off the trigger's centre",
      ).toBeLessThanOrEqual(1)
      expect(
        offTheWay(button, bubble, wrapper),
        "points on the way that are not the tooltip",
      ).toEqual([])
    })
})

/*
 * A bubble that lies over something the pointer moves on to, as the bars of
 * the theme builder's sheet, each a tooltip over the one above. By default
 * the bubble and the bridge to it take the pointer, so it can be moved into
 * and stays (WCAG 1.4.13). `--lt-tooltip-pointer-events: none` lets the
 * pointer through both to what lies under them.
 */
describe("lt-tooltip with --lt-tooltip-pointer-events", () => {
  afterEach(async () => {
    await userEvent.hover(document.documentElement, {
      position: { x: 2, y: 2 },
      force: true,
    })
  })

  async function overTheBarAbove(style: string, dir = "ltr") {
    mount(`
      <div dir="${dir}" style="position: absolute; top: 120px; left: 40px; inline-size: 240px; ${style}">
        <button class="lt-button" type="button" id="above" style="display: block; inline-size: 100%; block-size: 80px">Above</button>
        <span class="lt-tooltip">
          <button class="lt-button" type="button" aria-describedby="hint" id="trigger">Under</button>
          <span class="lt-tooltip__bubble" role="tooltip" id="hint">The bar below</span>
        </span>
      </div>`)
    ;(document.activeElement as HTMLElement | null)?.blur()
    const trigger = document.getElementById("trigger") as HTMLElement
    const bubble = document.getElementById("hint") as HTMLElement
    await userEvent.hover(trigger)
    for (
      let frame = 0;
      frame < 60 && getComputedStyle(bubble).opacity !== "1";
      frame++
    )
      await waitForPaint()
    const shown = bubble.getBoundingClientRect()
    const under = trigger.getBoundingClientRect()
    const hit = (x: number, y: number) => document.elementFromPoint(x, y)
    return {
      trigger,
      bubble,
      wrapper: trigger.closest(".lt-tooltip") as HTMLElement,
      onBubble: hit(
        (shown.left + shown.right) / 2,
        (shown.top + shown.bottom) / 2,
      ),
      // In the gap between the trigger and the bubble, where the bridge is.
      onBridge: hit((under.left + under.right) / 2, under.top - 3),
      above: document.getElementById("above") as HTMLElement,
    }
  }

  /*
   * The bridge is `::after` where the bubble is placed by anchor, left to
   * right, and `::before` otherwise, so both directions are walked. The
   * pointer goes up from the trigger, through the gap over the bar above,
   * into the bubble, two pixels at a time, and the tooltip must keep it all
   * the way: the bubble stays open.
   */
  for (const dir of ["ltr", "rtl"])
    for (const [name, style] of [
      ["unset", ""],
      ["auto", "--lt-tooltip-pointer-events: auto"],
    ])
      it(`keeps the bubble open from the trigger across the bridge into the bubble, ${name}, ${dir}`, async () => {
        const { trigger, bubble, wrapper, onBubble, onBridge } =
          await overTheBarAbove(style, dir)
        expect(
          onBubble !== null && bubble.contains(onBubble),
          "the bubble takes the pointer",
        ).toBe(true)
        expect(onBridge, "the bridge takes the pointer").toBe(wrapper)

        const from = trigger.getBoundingClientRect()
        const to = bubble.getBoundingClientRect()
        const x = (from.left + from.right) / 2
        const lost: number[] = []
        let steps = 0
        for (let y = from.top + 4; y > (to.top + to.bottom) / 2; y -= 2) {
          // Placed against the trigger, which stays where it is.
          await userEvent.hover(trigger, {
            position: { x: x - from.left, y: y - from.top },
            force: true,
          })
          await waitForPaint()
          if (!wrapper.matches(":hover")) lost.push(Math.round(y))
          steps++
        }
        expect(steps, "points on the way").toBeGreaterThan(5)
        expect(lost, "points on the way where the tooltip let go").toEqual([])
        expect(getComputedStyle(bubble).display, "the bubble at the end").toBe(
          "block",
        )
      })

  it("lets the pointer through both with none", async () => {
    const { onBubble, onBridge, above } = await overTheBarAbove(
      "--lt-tooltip-pointer-events: none",
    )
    expect(onBubble, "under the bubble").toBe(above)
    expect(onBridge, "under the bridge").toBe(above)
  })
})
