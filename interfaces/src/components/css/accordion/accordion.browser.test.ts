/// <reference path="../../../types/css.d.ts" />

import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { server, userEvent } from "vitest/browser"
import {
  expectNoAccessibilityViolations,
  mount,
  waitForPaint,
} from "../../../testing/a11y"
import { accordion } from "./accordion"

import "../../../tokens/tokens.css"
import "./accordion.css"
import { recipePage } from "../../../testing/recipe-pages"
import { blocks } from "../../../testing/recipes"

describe("lt-accordion", () => {
  afterEach(() => {
    document.getElementById("recipe")?.remove()
  })

  beforeEach(() => {
    mount(`
      <details class="lt-accordion" id="first">
        <summary>Who can take out a runner's policy?</summary>
        <div class="lt-accordion__content">
          <p>Anyone who jacks in for a living, once our medical has cleared them.</p>
        </div>
      </details>
      <details class="lt-accordion" id="second" open>
        <summary>How long does a claim take?</summary>
        <div class="lt-accordion__content">
          <p>We process a claim within three weeks.</p>
        </div>
      </details>
    `)
  })

  it("lets the browser handle opening and closing", () => {
    const panel = document.getElementById("first") as HTMLDetailsElement
    const button = panel.querySelector("summary") as HTMLElement

    expect(panel.open).toBe(false)
    button.click()
    expect(panel.open).toBe(true)
  })

  it("replaces the browser's own triangle with one that is the same in every browser", () => {
    const button = document.querySelector("summary") as HTMLElement

    expect(getComputedStyle(button).listStyleType).toBe("none")
    expect(getComputedStyle(button, "::after").content).not.toBe("normal")
  })

  it("turns the arrow when the panel is open", () => {
    const closed = getComputedStyle(
      document.querySelector("#first summary") as Element,
      "::after",
    ).transform
    const open = getComputedStyle(
      document.querySelector("#second summary") as Element,
      "::after",
    ).transform

    expect(closed).not.toBe(open)
  })

  it("lets the recipe on the page replace the arrow without it being turned", () => {
    // The page shows how to replace the arrow. The rotation is in `transform`
    // and changes when the panel is open, so a snippet that only overrode
    // `content` and `border` gave a tilted "+", and a "×" when the panel was
    // open. The character must also have empty alternative text, or it
    // becomes part of the button's name: the screen reader says "Who can
    // apply? +" when `<summary>` gets focus. The snippet is read from the
    // page, so it cannot drift from the code.
    const snippet = blocks(recipePage("accordion"), {
      tab: "rest",
      lang: "css",
    })[0]
    if (snippet === undefined)
      throw new Error("Found no CSS snippet on the page")
    const style = document.createElement("style")
    style.id = "recipe"
    style.textContent = snippet
    document.head.append(style)

    const closed = getComputedStyle(
      document.querySelector("#first summary") as Element,
      "::after",
    )
    const open = getComputedStyle(
      document.querySelector("#second summary") as Element,
      "::after",
    )

    expect(closed.transform).toBe("none")
    expect(open.transform).toBe("none")
    expect(closed.content).not.toBe('""')
    if (CSS.supports("content", '"/" / ""')) {
      expect(closed.content).toMatch(/\/\s*""$/)
    }
  })

  /*
   * <details> keeps the content searchable. Build the same thing from buttons
   * and aria-expanded, and the text is hidden with `hidden`, and the browser's
   * find does not find it. The test used to check only `textContent`, which is
   * set in both cases, so it could not tell them apart. `window.find` is
   * find-in-page from script. It is not standard, and whether it finds text in
   * a closed <details> differs between the engines, so the test runs where
   * that has been checked.
   */
  it.skipIf(server.browser !== "chromium")(
    "lets find-in-page find the text in a closed panel",
    () => {
      mount(`
        <details class="lt-accordion" id="closed">
          <summary>Who can take out a runner's policy?</summary>
          <div class="lt-accordion__content"><p>Dustbunnyhabitat</p></div>
        </details>
        <button type="button" aria-expanded="false">Who can take out a policy?</button>
        <div hidden><p>Dormerwindowmotif</p></div>
      `)
      const find = (text: string) => {
        getSelection()?.removeAllRanges()
        return (window as unknown as { find(text: string): boolean }).find(text)
      }

      expect(find("Dustbunnyhabitat")).toBe(true)
      expect(find("Dormerwindowmotif")).toBe(false)
    },
  )

  it("gives a heading in summary the same size as without one", () => {
    // The documentation shows `<summary><h3>`. The heading used to get the
    // browser's margin and size.
    mount(`
      <details class="lt-accordion"><summary id="without">Question</summary></details>
      <details class="lt-accordion"><summary><h3 id="with">Question</h3></summary></details>
    `)
    const heading = getComputedStyle(document.getElementById("with") as Element)
    const without = getComputedStyle(
      document.getElementById("without") as Element,
    )

    expect(heading.marginBlockStart).toBe("0px")
    expect(heading.fontSize).toBe(without.fontSize)
  })

  it("gives the heading and the content the same inline padding", () => {
    mount(`
      <details class="lt-accordion" open style="--lt-accordion-padding-inline: 40px">
        <summary id="top">Question</summary>
        <div class="lt-accordion__content" id="content"><p>Answer</p></div>
      </details>
    `)

    expect(
      getComputedStyle(document.getElementById("content") as Element)
        .paddingInlineStart,
    ).toBe("40px")
    expect(
      getComputedStyle(document.getElementById("top") as Element)
        .paddingInlineStart,
    ).toBe("40px")
  })

  it("sets the attributes from the builder function", () => {
    expect(accordion()).toEqual({ class: "lt-accordion" })
    expect(accordion({ variant: "plain" })).toEqual({
      class: "lt-accordion",
      "data-variant": "plain",
    })
    expect(accordion({ variant: "ghost" })).toEqual({
      class: "lt-accordion",
      "data-variant": "ghost",
    })
    expect(accordion.content).toBe("lt-accordion__content")
  })

  it("has no accessibility violations", async () => {
    await waitForPaint()
    await expectNoAccessibilityViolations()
  })
})

/*
 * The ghost variant: one panel inside something else, a card or a form. No
 * border and no background, so the surface behind shows, and less room at
 * the sides than the default, the same for the summary and the content, so
 * they stand on one line with each other.
 */
describe("lt-accordion ghost", () => {
  const CONTAINER = "rgb(10, 120, 60)"
  function ghost(style = "", dir = "ltr", around = "") {
    mount(`
      <div dir="${dir}" style="background: ${CONTAINER}; padding: 24px; inline-size: 320px; ${around}">
        <details class="lt-accordion" data-variant="ghost" id="ghost" open style="${style}">
          <summary id="ghost-summary"><span id="ghost-text">Who can take out a runner's policy?</span></summary>
          <div class="lt-accordion__content" id="ghost-content"><p id="ghost-first">Anyone who jacks in for a living.</p></div>
        </details>
      </div>`)
    const $ = (id: string) => document.getElementById(id) as HTMLElement
    return {
      panel: $("ghost"),
      summary: $("ghost-summary"),
      text: $("ghost-text"),
      content: $("ghost-content"),
      first: $("ghost-first"),
    }
  }
  /** A length token as the browser resolves it. */
  const length = (token: string) => {
    const probe = document.createElement("div")
    probe.style.paddingInlineStart = `var(${token})`
    document.body.append(probe)
    const value = getComputedStyle(probe).paddingInlineStart
    probe.remove()
    return value
  }

  it("has no border, no radius and no background of its own", () => {
    const { panel } = ghost()
    const style = getComputedStyle(panel)

    expect([
      style.borderTopWidth,
      style.borderRightWidth,
      style.borderBottomWidth,
      style.borderLeftWidth,
    ]).toEqual(["0px", "0px", "0px", "0px"])
    expect(style.borderTopLeftRadius).toBe("0px")
    expect(style.backgroundColor).toBe("rgba(0, 0, 0, 0)")
  })

  for (const dir of ["ltr", "rtl"])
    it(`gives the summary and the content the same smaller room at the sides, and lines them up, ${dir}`, () => {
      const { summary, content, text, first } = ghost("", dir)
      const room = length("--lt-spacing-2")

      for (const part of [summary, content]) {
        const style = getComputedStyle(part)
        expect(
          [style.paddingInlineStart, style.paddingInlineEnd],
          part.id,
        ).toEqual([room, room])
      }
      const edge = (element: HTMLElement) => {
        const box = element.getBoundingClientRect()
        return Math.round(dir === "rtl" ? box.right : box.left)
      }
      expect(edge(text), "the summary's text and the content's").toBe(
        edge(first),
      )
    })

  it("takes --lt-accordion-padding-inline for both", () => {
    const { summary, content } = ghost("--lt-accordion-padding-inline: 0px")

    for (const part of [summary, content])
      expect(getComputedStyle(part).paddingInlineStart, part.id).toBe("0px")
  })

  it("takes --lt-accordion-padding-inline from an ancestor for both", () => {
    const { summary, content } = ghost(
      "",
      "ltr",
      "--lt-accordion-padding-inline: 0px",
    )

    for (const part of [summary, content]) {
      const style = getComputedStyle(part)
      expect(
        [style.paddingInlineStart, style.paddingInlineEnd],
        part.id,
      ).toEqual(["0px", "0px"])
    }
  })

  it("keeps the hover background and the focus ring within its box", async () => {
    const { panel, summary } = ghost()
    const box = panel.getBoundingClientRect()
    const within = (inner: {
      left: number
      right: number
      top: number
      bottom: number
    }) =>
      inner.left >= box.left - 0.5 &&
      inner.right <= box.right + 0.5 &&
      inner.top >= box.top - 0.5 &&
      inner.bottom <= box.bottom + 0.5

    // The hover background is the summary's own box.
    await userEvent.hover(summary)
    expect(getComputedStyle(summary).backgroundColor).not.toBe(
      "rgba(0, 0, 0, 0)",
    )
    expect(
      within(summary.getBoundingClientRect()),
      "the hover background",
    ).toBe(true)

    // The ring, from the keyboard.
    document.body.insertAdjacentHTML(
      "afterbegin",
      '<button id="before" type="button">Before</button>',
    )
    ;(document.getElementById("before") as HTMLElement).focus()
    await userEvent.tab()
    expect(document.activeElement).toBe(summary)
    const style = getComputedStyle(summary)
    const out =
      Number.parseFloat(style.outlineWidth) +
      Number.parseFloat(style.outlineOffset)
    const ring = summary.getBoundingClientRect()
    expect(
      within({
        left: ring.left - out,
        right: ring.right + out,
        top: ring.top - out,
        bottom: ring.bottom + out,
      }),
      `the ring, ${out} px outside the summary`,
    ).toBe(true)
    document.getElementById("before")?.remove()
  })
})

describe("an accordion inside another", () => {
  const arrow = (id: string) =>
    getComputedStyle(
      document.querySelector(`#${id} > summary`) as Element,
      "::after",
    ).transform

  for (const direction of ["ltr", "rtl"]) {
    it(`shows its own state in the arrow (${direction})`, () => {
      mount(`
        <div dir="${direction}">
          <details class="lt-accordion" id="alone"><summary>Alone</summary></details>
          <details class="lt-accordion" id="outer" open>
            <summary>Outer</summary>
            <div class="lt-accordion__content">
              <details class="lt-accordion" id="inner"><summary>Inner</summary></details>
            </div>
          </details>
        </div>
      `)

      expect(arrow("inner")).toBe(arrow("alone"))
      expect(arrow("inner")).not.toBe(arrow("outer"))
    })
  }

  it("keeps its own spacing inside a ghost", () => {
    const panel = (id: string) => `
      <details class="lt-accordion" id="${id}" open>
        <summary>Panel</summary>
        <div class="lt-accordion__content"><p>The answer.</p></div>
      </details>`
    mount(`
      ${panel("alone")}
      <details class="lt-accordion" data-variant="ghost" open>
        <summary>Outer</summary>
        <div class="lt-accordion__content">${panel("inner")}</div>
      </details>
    `)

    for (const part of ["summary", ".lt-accordion__content"]) {
      const padding = (id: string) =>
        getComputedStyle(document.querySelector(`#${id} > ${part}`) as Element)
          .paddingInlineStart
      expect(padding("inner"), part).toBe(padding("alone"))
    }
  })
})
