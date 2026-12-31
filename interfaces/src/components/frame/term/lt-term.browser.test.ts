/// <reference path="../../../types/css.d.ts" />

import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"
import { page, userEvent } from "vitest/browser"

import {
  expectNoAccessibilityViolations,
  mount,
  waitForPaint,
} from "../../../testing/a11y"
import { frameDocument, keepsComponents } from "../../../testing/frame"
import { attr } from "../../../testing/markup"
import { datastarPatch, morph, replace } from "../../../testing/update"
import { defineLtPopover, type LtPopover } from "../popover/lt-popover"
import { defineLtTerm, LtTerm } from "./lt-term"
import { term } from "./term"

import "../../../tokens/tokens.css"
import "./term.css"
import "../popover/popover.css"
import "../../css/button/button.css"

const SIGNAL = term({ id: "term-signal" })
const PATCH = term({ id: "term-patch" })

const GLOSSARY = `
  <dl id="glossary">
    <div ${attr(SIGNAL.entry)}>
      <dt>Signal</dt>
      <dd>A value Datastar keeps in the browser and sends to the server with
        every request. <a href="#more" id="in-card">More</a></dd>
    </div>
    <div ${attr(PATCH.entry)}>
      <dt>Patch</dt>
      <dd>The markup the server sends back, morphed into the page.</dd>
    </div>
  </dl>
`

function page1(): void {
  mount(`
    <p><button class="lt-button" type="button" id="elsewhere">Elsewhere</button></p>
    <p id="text">Datastar keeps
      <lt-term id="host"><a ${attr(SIGNAL.word)} id="word">signals</a></lt-term>
      in the browser, and a
      <lt-term id="host-2"><a ${attr(PATCH.word)} id="word-2">patch</a></lt-term>
      brings new markup.
    </p>
    ${GLOSSARY}
  `)
}

/** The box of the last line of an inline element: the card goes under it. */
const lastBox = (element: Element) => {
  const boxes = element.getClientRects()
  return boxes[boxes.length - 1]
}

const $ = (id: string) => document.getElementById(id) as HTMLElement

async function paint() {
  await customElements.whenDefined("lt-term")
  await waitForPaint()
}

/** Waits for the hover delay and a frame. */
async function rest(ms = 400) {
  await new Promise((resolve) => setTimeout(resolve, ms))
  await waitForPaint()
}

/**
 * Moves the mouse to a corner, away from where the next word is mounted.
 * A click on the word leaves the mouse over it, and a new word mounted in
 * the same place then gets `pointerenter` from the browser by itself: the
 * card opens after the hover delay, while the test measures the closed page.
 */
async function parkMouse() {
  document.getElementById("lt-park")?.remove()
  const park = document.createElement("div")
  park.id = "lt-park"
  park.style.cssText =
    "position: fixed; inset-block-end: 0; inset-inline-end: 0; inline-size: 8px; block-size: 8px"
  document.body.append(park)
  await userEvent.hover(park)
}

/**
 * Gives the test its own clock, for the tests about the hover delays. With
 * the machine's clock, one hover on a busy machine took longer than the 300
 * ms the card waits, and the card was open before the test could see it
 * closed. `userEvent` works with a fake `setTimeout`, as in the model test.
 *
 * The mouse is parked in a corner first, on the machine's clock. The test
 * before may have left it over the word, and the browser then sends
 * `pointerenter` to the new word by itself, with the delay started on a
 * clock the test does not move.
 */
async function useClock() {
  await parkMouse()
  await rest()
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
}

async function tick(ms: number) {
  vi.advanceTimersByTime(ms)
  await waitForPaint()
}

function pointer(type: string, target: Element, pointerType: string) {
  target.dispatchEvent(
    new PointerEvent(type, { pointerType, bubbles: type !== "pointerenter" }),
  )
}

/**
 * Clicks `link` and answers whether the web component left the click to the
 * browser. The test stops the navigation itself afterwards: a click with
 * Cmd opens a new tab, and the test runner lost its page to it.
 */
function leftToTheBrowser(link: Element, keys: MouseEventInit): boolean {
  let left = false
  const stop = (event: Event) => {
    left = !event.defaultPrevented
    event.preventDefault()
  }
  document.addEventListener("click", stop)
  link.dispatchEvent(
    new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      button: 0,
      ...keys,
    }),
  )
  document.removeEventListener("click", stop)
  return left
}

describe("lt-term", () => {
  beforeAll(() => {
    defineLtTerm()
  })

  // Wider than `sm`, where the card is next to the word. Vitest's window is
  // 414 pixels, and there the card is a sheet; those tests set their own.
  beforeEach(async () => {
    await page.viewport(1280, 720)
  })

  afterAll(async () => {
    await page.viewport(414, 896)
  })

  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ""
  })

  it("leaves the server's markup as a link, and adds only aria-expanded", async () => {
    page1()
    await paint()
    const word = $("word")
    expect(word.getAttribute("href")).toBe("#term-signal")
    expect(word.getAttribute("aria-details")).toBe("term-signal")
    expect(word.getAttribute("aria-expanded")).toBe("false")
    // Closed, the entry is an ordinary part of the glossary.
    const entry = $("term-signal")
    expect(entry.hasAttribute("popover")).toBe(false)
    expect(getComputedStyle(entry).display).toBe("block")
    expect(entry.getBoundingClientRect().height).toBeGreaterThan(0)
  })

  // The label says where the card comes from, and says it quietly: in the
  // case it is written in and in the subtle text colour, not as a label in
  // capitals in the accent colour. The card has one edge all round, with no
  // stripe in the accent colour at the start.
  it("labels the card quietly, with one edge all round", async () => {
    page1()
    await paint()
    await userEvent.click($("word"))
    await paint()
    const entry = $("term-signal")
    const label = getComputedStyle(entry, "::before")
    const probe = document.createElement("span")
    probe.style.color = "var(--lt-color-neutral-text-subtle)"
    document.body.append(probe)

    expect(label.textTransform).toBe("none")
    expect(label.letterSpacing).toBe("normal")
    expect(label.color).toBe(getComputedStyle(probe).color)
    const card = getComputedStyle(entry)
    expect(card.borderInlineStartWidth).toBe(card.borderInlineEndWidth)
    expect(card.borderInlineStartColor).toBe(card.borderInlineEndColor)
  })

  it("leaves the label out when its text is none", async () => {
    page1()
    $("glossary").style.setProperty("--lt-term-label-text", "none")
    await paint()
    await userEvent.click($("word"))
    await paint()

    expect(getComputedStyle($("term-signal"), "::before").content).toBe("none")
  })

  it("opens the entry itself as a card under the word on a click, and pins it", async () => {
    page1()
    await paint()
    const word = $("word")
    const entry = $("term-signal")
    const before = location.href

    await userEvent.click(word)
    await paint()

    expect(entry.matches(":popover-open")).toBe(true)
    expect(word.getAttribute("aria-expanded")).toBe("true")
    expect(location.href).toBe(before)
    const card = entry.getBoundingClientRect()
    const box = lastBox(word)
    expect(card.top).toBeGreaterThanOrEqual(box.bottom)
    expect(card.top - box.bottom).toBeLessThan(12)

    // Pinned: the mouse leaving does not close it.
    await userEvent.hover($("elsewhere"))
    await rest()
    expect(entry.matches(":popover-open")).toBe(true)

    await userEvent.click(word)
    await paint()
    expect(entry.matches(":popover-open")).toBe(false)
    expect(entry.hasAttribute("popover")).toBe(false)
    expect(word.getAttribute("aria-expanded")).toBe("false")
  })

  it("opens on hover after a rest, stays while the pointer is in the card, and closes when it leaves", async () => {
    page1()
    await paint()
    const word = $("word")
    const entry = $("term-signal")
    await useClock()

    await userEvent.hover(word)
    await tick(299)
    expect(entry.matches(":popover-open")).toBe(false)
    await tick(1)
    expect(entry.matches(":popover-open")).toBe(true)

    await userEvent.hover($("in-card"))
    await tick(400)
    expect(entry.matches(":popover-open")).toBe(true)

    await userEvent.hover($("elsewhere"))
    await tick(199)
    expect(entry.matches(":popover-open")).toBe(true)
    await tick(1)
    expect(entry.matches(":popover-open")).toBe(false)
  })

  it("does not open when the pointer only passes over the word", async () => {
    page1()
    await paint()
    await useClock()
    await userEvent.hover($("word"))
    await userEvent.hover($("elsewhere"))
    await tick(400)
    expect($("term-signal").matches(":popover-open")).toBe(false)
  })

  it("pins a card opened by hover on a click, rather than closing it", async () => {
    page1()
    await paint()
    const word = $("word")
    const entry = $("term-signal")

    await userEvent.hover(word)
    await rest()
    await userEvent.click(word)
    await paint()
    expect(entry.matches(":popover-open")).toBe(true)

    await userEvent.hover($("elsewhere"))
    await rest()
    expect(entry.matches(":popover-open")).toBe(true)
  })

  it("ignores a touch pointer, and opens on the tap's click", async () => {
    page1()
    await paint()
    const word = $("word")
    const entry = $("term-signal")

    pointer("pointerenter", word, "touch")
    await rest()
    expect(entry.matches(":popover-open")).toBe(false)

    word.click()
    await paint()
    expect(entry.matches(":popover-open")).toBe(true)
    pointer("pointerleave", word, "touch")
    await rest()
    expect(entry.matches(":popover-open")).toBe(true)
  })

  it("opens with Enter, and closes with Escape with focus back on the word, without scrolling", async () => {
    mount(`
      <div style="block-size: 150vh"></div>
      <p>Datastar keeps <lt-term><a ${attr(SIGNAL.word)} id="word">signals</a></lt-term>.</p>
      <div style="block-size: 150vh"></div>
      ${GLOSSARY}
    `)
    await paint()
    const word = $("word")
    const entry = $("term-signal")
    word.scrollIntoView({ block: "center" })
    await paint()
    const y = window.scrollY

    word.focus()
    await userEvent.keyboard("{Enter}")
    await paint()
    expect(entry.matches(":popover-open")).toBe(true)
    expect(window.scrollY).toBe(y)

    await userEvent.keyboard("{Escape}")
    await paint()
    expect(entry.matches(":popover-open")).toBe(false)
    expect(document.activeElement).toBe(word)
    expect(window.scrollY).toBe(y)
  })

  it("closes on a click outside, and not on a click in the card", async () => {
    page1()
    await paint()
    const entry = $("term-signal")
    await userEvent.click($("word"))
    await paint()

    $("in-card").addEventListener("click", (event) => event.preventDefault())
    await userEvent.click($("in-card"))
    await paint()
    expect(entry.matches(":popover-open")).toBe(true)

    await userEvent.click($("elsewhere"))
    await paint()
    expect(entry.matches(":popover-open")).toBe(false)
  })

  it("closes when the word scrolls out of view", async () => {
    mount(`
      <p>Datastar keeps <lt-term><a ${attr(SIGNAL.word)} id="word">signals</a></lt-term>.</p>
      <div style="block-size: 300vh"></div>
      ${GLOSSARY}
    `)
    await paint()
    await userEvent.click($("word"))
    await paint()
    expect($("term-signal").matches(":popover-open")).toBe(true)

    window.scrollBy({ top: window.innerHeight * 1.5, behavior: "instant" })
    await rest(200)
    expect($("term-signal").matches(":popover-open")).toBe(false)
    window.scrollTo({ top: 0, behavior: "instant" })
  })

  it("puts the gap in --lt-term-gap between the word and the card", async () => {
    page1()
    await paint()
    const word = $("word")
    const entry = $("term-signal")
    const gap = () => entry.getBoundingClientRect().top - lastBox(word).bottom

    await userEvent.click(word)
    await paint()
    // The default is `--lt-spacing-2`, 0.5rem.
    expect(Math.abs(gap() - 8)).toBeLessThan(1.5)
    await userEvent.click(word)
    await paint()

    document.documentElement.style.setProperty("--lt-term-gap", "1.5rem")
    try {
      await userEvent.click(word)
      await paint()
      expect(Math.abs(gap() - 24)).toBeLessThan(1.5)
    } finally {
      document.documentElement.style.removeProperty("--lt-term-gap")
    }
  })

  it("hands the entry over when another word opens it", async () => {
    mount(`
      <p>
        <lt-term><a ${attr(SIGNAL.word)} id="a">signals</a></lt-term> and
        <lt-term><a ${attr(SIGNAL.word)} id="b">the signal</a></lt-term>
      </p>
      ${GLOSSARY}
    `)
    await paint()
    await userEvent.click($("a"))
    await paint()
    await userEvent.click($("b"))
    await paint()
    expect($("term-signal").matches(":popover-open")).toBe(true)
    expect($("a").getAttribute("aria-expanded")).toBe("false")
    expect($("b").getAttribute("aria-expanded")).toBe("true")
    const card = $("term-signal").getBoundingClientRect()
    expect(card.top).toBeGreaterThanOrEqual(
      $("b").getBoundingClientRect().bottom,
    )
  })

  it("wires hand-written markup, and takes off what it set when the card closes", async () => {
    mount(`
      <p>Datastar keeps <lt-term><a href="#term-signal" id="word">signals</a></lt-term>.</p>
      <dl><div id="term-signal"><dt>Signal</dt><dd>A value.</dd></div></dl>
    `)
    await paint()
    const word = $("word")
    const entry = $("term-signal")
    expect(word.classList.contains("lt-term")).toBe(true)
    expect(word.getAttribute("aria-details")).toBe("term-signal")

    await userEvent.click(word)
    await paint()
    expect(entry.getAttribute("popover")).toBe("manual")
    expect(entry.classList.contains("lt-term__entry")).toBe(true)

    await userEvent.keyboard("{Escape}")
    await paint()
    expect(entry.hasAttribute("popover")).toBe(false)
    expect(entry.hasAttribute("class")).toBe(false)
    expect(entry.hasAttribute("style")).toBe(false)
  })

  it("keeps the card open through a patch that strips the entry and the word", async () => {
    page1()
    await paint()
    await userEvent.click($("word"))
    await paint()

    // Datastar and idiomorph remove every attribute the server did not send.
    datastarPatch(GLOSSARY)
    morph(
      $("host"),
      `<lt-term id="host"><a ${attr(SIGNAL.word)} id="word">signals</a></lt-term>`,
    )
    await paint()
    expect($("term-signal").matches(":popover-open")).toBe(true)
    expect($("word").getAttribute("aria-expanded")).toBe("true")
    const card = $("term-signal").getBoundingClientRect()
    expect(card.top).toBeGreaterThanOrEqual(
      $("word").getBoundingClientRect().bottom,
    )
  })

  it("puts back the class it set on the word after a morph takes it", async () => {
    mount(`
      <p><lt-term><a href="#term-signal" id="word">signals</a></lt-term></p>
      <dl><div id="term-signal"><dt>Signal</dt><dd>A value.</dd></div></dl>
    `)
    await paint()
    expect($("word").classList.contains("lt-term")).toBe(true)
    // What a morph does to an attribute the server did not send, and nothing
    // else: no node changes, so only the observer on the element sees it.
    $("word").removeAttribute("class")
    await paint()
    expect($("word").classList.contains("lt-term")).toBe(true)
  })

  it("notices an entry that arrives after the word, and one that goes", async () => {
    mount(`
      <p><lt-term><a ${attr(SIGNAL.word)} id="word">signals</a></lt-term></p>
      <div id="later"></div>
    `)
    await paint()
    expect($("word").hasAttribute("aria-expanded")).toBe(false)

    // The glossary arrives in a later update, outside the element.
    $("later").innerHTML = GLOSSARY
    await paint()
    expect($("word").getAttribute("aria-expanded")).toBe("false")

    $("term-signal").removeAttribute("id")
    await paint()
    expect($("word").hasAttribute("aria-expanded")).toBe(false)
  })

  it("follows a new link out of view after an update replaces it while the card is open", async () => {
    mount(`
      <p><lt-term id="host"><a ${attr(SIGNAL.word)} id="word">signals</a></lt-term></p>
      <div style="block-size: 300vh"></div>
      ${GLOSSARY}
    `)
    await paint()
    await userEvent.click($("word"))
    await paint()
    $("host").innerHTML = `<a ${attr(SIGNAL.word)} id="word">signals</a>`
    await rest(200)
    expect($("term-signal").matches(":popover-open")).toBe(true)

    window.scrollBy({ top: window.innerHeight * 1.5, behavior: "instant" })
    await rest(200)
    expect($("term-signal").matches(":popover-open")).toBe(false)
    window.scrollTo({ top: 0, behavior: "instant" })
  })

  it("points aria-details at the entry the link points at now, and leaves the server's", async () => {
    mount(`
      <p>
        <lt-term><a href="#term-signal" id="mine">signals</a></lt-term>
        <lt-term><a href="#term-signal" aria-details="server-said" id="theirs">signals</a></lt-term>
      </p>
      ${GLOSSARY}
    `)
    await paint()
    expect($("mine").getAttribute("aria-details")).toBe("term-signal")

    $("mine").setAttribute("href", "#term-patch")
    $("theirs").setAttribute("href", "#term-patch")
    await paint()
    expect($("mine").getAttribute("aria-details")).toBe("term-patch")
    expect($("theirs").getAttribute("aria-details")).toBe("server-said")

    $("mine").setAttribute("href", "#term-nowhere")
    await paint()
    expect($("mine").hasAttribute("aria-details")).toBe(false)
  })

  it("closes a card in an open popover with Escape, and leaves the popover open", async () => {
    defineLtPopover()
    mount(`
      <lt-popover id="menu">
        <button class="lt-button" type="button">Policy</button>
        <div class="lt-popover" id="panel">
          <p>Paid unless an <lt-term><a ${attr(SIGNAL.word)} id="word">act of God</a></lt-term>.</p>
        </div>
      </lt-popover>
      ${GLOSSARY}
    `)
    await paint()
    ;(document.getElementById("menu") as LtPopover).show()
    await paint()
    $("word").focus()
    await userEvent.keyboard("{Enter}")
    await paint()
    expect($("term-signal").matches(":popover-open")).toBe(true)

    await userEvent.keyboard("{Escape}")
    await paint()
    expect($("term-signal").matches(":popover-open")).toBe(false)
    expect($("panel").matches(":popover-open")).toBe(true)

    await userEvent.keyboard("{Escape}")
    await paint()
    expect($("panel").matches(":popover-open")).toBe(false)
  })

  describe("a word in a popover's panel", () => {
    // The recipe's panel, which the browser closes on a press outside it,
    // and a panel the component makes manual, which the component closes.
    const panels = {
      auto: `<lt-popover id="menu">
          <button class="lt-button" type="button" popovertarget="panel" aria-controls="panel" aria-expanded="false">Policy</button>
          <div class="lt-popover" id="panel" popover="auto">
            <p>Paid unless an <lt-term><a ${attr(SIGNAL.word)} id="word">act of God</a></lt-term>.</p>
          </div>
        </lt-popover>`,
      manual: `<lt-popover id="menu">
          <button class="lt-button" type="button">Policy</button>
          <div class="lt-popover" id="panel">
            <p>Paid unless an <lt-term><a ${attr(SIGNAL.word)} id="word">act of God</a></lt-term>.</p>
          </div>
        </lt-popover>`,
    }

    async function openPanel(kind: keyof typeof panels) {
      defineLtPopover()
      mount(
        `<button class="lt-button" type="button" id="outside">Outside</button>${panels[kind]}${GLOSSARY}`,
      )
      await paint()
      ;(document.getElementById("menu") as LtPopover).show()
      await paint()
    }

    async function openCard(kind: keyof typeof panels) {
      await openPanel(kind)
      await userEvent.click($("word"))
      await paint()
      expect($("term-signal").matches(":popover-open")).toBe(true)
      expect($("panel").matches(":popover-open")).toBe(true)
    }

    const state = () => ({
      panel: $("panel").matches(":popover-open"),
      card: $("term-signal").matches(":popover-open"),
      host: $("menu").hasAttribute("open"),
      expanded: $("word").getAttribute("aria-expanded"),
    })

    for (const kind of ["auto", "manual"] as const) {
      describe(`that is ${kind}`, () => {
        afterEach(parkMouse)

        it("keeps the panel and the card open on a press in the card", async () => {
          await openCard(kind)
          await userEvent.click($("term-signal").querySelector("dt") as Element)
          await rest()
          expect(state()).toEqual({
            panel: true,
            card: true,
            host: true,
            expanded: "true",
          })
        })

        it("keeps the panel open while the focus is on a link in the card", async () => {
          await openCard(kind)
          $("in-card").focus()
          await rest()
          expect(state()).toEqual({
            panel: true,
            card: true,
            host: true,
            expanded: "true",
          })
        })

        it("closes only the card on a second press on the word", async () => {
          await openCard(kind)
          await userEvent.click($("word"))
          await rest()
          expect(state()).toEqual({
            panel: true,
            card: false,
            host: true,
            expanded: "false",
          })
          expect($("term-signal").hasAttribute("popover")).toBe(false)
        })

        it("closes the card and the panel on a press outside both", async () => {
          await openCard(kind)
          await userEvent.click($("outside"))
          await rest()
          expect(state()).toEqual({
            panel: false,
            card: false,
            host: false,
            expanded: "false",
          })
          expect($("term-signal").hasAttribute("popover")).toBe(false)
        })

        it("keeps a second popover from the panel open while the mouse rests on the word", async () => {
          await openPanel(kind)
          $("panel").insertAdjacentHTML(
            "beforeend",
            `<button class="lt-button" type="button" id="more" popovertarget="more-panel">More</button>
            <div id="more-panel" popover="auto" style="inset: auto auto 0 0"><p>More terms.</p></div>`,
          )
          await userEvent.click($("more"))
          await rest()
          expect($("more-panel").matches(":popover-open")).toBe(true)

          try {
            await userEvent.hover($("word"))
            await rest(800)
            expect({
              ...state(),
              more: $("more-panel").matches(":popover-open"),
            }).toEqual({
              panel: true,
              card: true,
              host: true,
              expanded: "true",
              more: true,
            })
          } finally {
            $("more-panel").hidePopover()
          }
        })

        it("keeps the panel and the card open on a press in a card the mouse opened", async () => {
          await openPanel(kind)
          await userEvent.hover($("word"))
          await rest(800)
          expect($("term-signal").matches(":popover-open")).toBe(true)
          await userEvent.click($("term-signal").querySelector("dt") as Element)
          await rest()
          expect(state()).toEqual({
            panel: true,
            card: true,
            host: true,
            expanded: "true",
          })
        })
      })
    }
  })

  it("leaves the focus in a field outside its shadow root on Escape", async () => {
    mount(
      `<div id="shadow-host"></div><input id="field" aria-label="Claim number" />`,
    )
    const root = $("shadow-host").attachShadow({ mode: "open" })
    root.innerHTML = `<p><lt-term><a ${attr(SIGNAL.word)} id="word">signals</a></lt-term></p>${GLOSSARY}`
    await paint()
    const word = root.getElementById("word") as HTMLElement
    word.click()
    await paint()
    expect(root.getElementById("term-signal")?.matches(":popover-open")).toBe(
      true,
    )

    $("field").focus()
    await userEvent.keyboard("{Escape}")
    await paint()
    expect(root.getElementById("term-signal")?.matches(":popover-open")).toBe(
      false,
    )
    expect(document.activeElement).toBe($("field"))
  })

  it("finds an entry whose id is written with a percent sign, as the browser does", async () => {
    mount(`
      <p><lt-term><a href="#term-a%41" id="word">signals</a></lt-term></p>
      <dl><div id="term-a%41"><dt>Signal</dt><dd>A value.</dd></div></dl>
    `)
    await paint()
    expect($("word").getAttribute("aria-expanded")).toBe("false")
    expect($("word").getAttribute("aria-details")).toBe("term-a%41")
  })

  it("shows the new entry when the glossary is replaced while the card is open, and closes when it is gone", async () => {
    page1()
    await paint()
    await userEvent.click($("word"))
    await paint()

    $("glossary").outerHTML = GLOSSARY.replace("A value", "A new value")
    await paint()
    const entry = $("term-signal")
    expect(entry.matches(":popover-open")).toBe(true)
    expect(entry.textContent).toContain("A new value")

    $("glossary").outerHTML = "<dl id='glossary'></dl>"
    await paint()
    expect($("word").hasAttribute("aria-expanded")).toBe(false)
  })

  it("stays a plain link, and says so once, when the id does not exist or is not an entry", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    mount(`
      <p>
        <lt-term id="missing"><a href="#term-nowhere" id="w1">signals</a></lt-term>
        <lt-term id="dt"><a href="#term-dt" id="w2">patch</a></lt-term>
      </p>
      <dl><dt id="term-dt">Patch</dt><dd>The markup.</dd></dl>
    `)
    await paint()
    await rest(100)
    const said = warn.mock.calls.map((call) => String(call[0]))
    warn.mockRestore()
    expect(
      said.filter((text) => text.includes("an id the page does not have")),
    ).toHaveLength(1)
    expect(
      said.filter((text) => text.includes("not a glossary entry")),
    ).toHaveLength(1)
    expect($("w1").hasAttribute("aria-expanded")).toBe(false)

    expect(leftToTheBrowser($("w2"), {})).toBe(true)
  })

  it("says nothing about markup that is right", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    page1()
    await paint()
    await rest(100)
    const said = warn.mock.calls.length
    warn.mockRestore()
    expect(said).toBe(0)
  })

  /*
   * A modal dialog makes everything outside it inert, the top layer
   * included. A card from an entry outside the dialog is drawn, and cannot
   * be read by a screen reader, focused or clicked. The component cannot
   * move the entry, so it opens the card as before and says once what to do.
   */
  describe("with the word in a modal dialog", () => {
    const KIN = term({ id: "term-kin" })
    const ENTRY = `<dl><div ${attr(KIN.entry)}><dt>Next of kin</dt>
      <dd>The person who is told first.</dd></div></dl>`
    const dialogWith = (inside: string) => `
      <dialog id="cover" aria-labelledby="cover-title">
        <h2 id="cover-title">The cover in full</h2>
        <p>The <lt-term><a ${attr(KIN.word)} id="kin">next of kin</a></lt-term> is told within one day.</p>
        ${inside}
      </dialog>`

    afterEach(() => {
      for (const dialog of document.querySelectorAll("dialog")) dialog.close()
    })

    async function openAndClick(markup: string, modal: boolean) {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
      mount(markup)
      await paint()
      const dialog = $("cover") as HTMLDialogElement
      if (modal) dialog.showModal()
      else dialog.show()
      await paint()
      // Twice open and once closed: the warning still comes once.
      await userEvent.click($("kin"))
      await paint()
      await userEvent.click($("kin"))
      await paint()
      await userEvent.click($("kin"))
      await rest(100)
      const said = warn.mock.calls.map((call) => String(call[0]))
      warn.mockRestore()
      return said
    }

    it("opens the card from an entry outside the dialog, and says once that it is inert there", async () => {
      const said = await openAndClick(`${dialogWith("")}${ENTRY}`, true)
      expect($("term-kin").matches(":popover-open")).toBe(true)
      const inert = said.filter((text) => text.includes("modal dialog"))
      expect(inert).toHaveLength(1)
      expect(inert[0]).toContain("term-kin")
      expect(said).toHaveLength(1)
    })

    it("says nothing when the entry is in the dialog", async () => {
      const said = await openAndClick(dialogWith(ENTRY), true)
      expect($("term-kin").matches(":popover-open")).toBe(true)
      expect(said).toEqual([])
    })

    it("says nothing when the dialog is not modal", async () => {
      const said = await openAndClick(`${dialogWith("")}${ENTRY}`, false)
      expect($("term-kin").matches(":popover-open")).toBe(true)
      expect(said).toEqual([])
    })
  })

  it("leaves the card to a modal dialog opened over it on Escape", async () => {
    page1()
    document.body.insertAdjacentHTML(
      "beforeend",
      `<dialog id="over"><button type="button" id="in-dialog">Close</button></dialog>`,
    )
    await paint()
    await userEvent.click($("word"))
    await paint()
    const dialog = $("over") as HTMLDialogElement
    dialog.showModal()
    await paint()
    await userEvent.keyboard("{Escape}")
    await rest(100)
    expect(dialog.open).toBe(false)
    expect($("term-signal").matches(":popover-open")).toBe(true)
    await userEvent.click($("word"))
    await paint()
  })

  it("leaves a click with a modifier key to the browser", async () => {
    page1()
    await paint()
    expect(leftToTheBrowser($("word"), { metaKey: true })).toBe(true)
    expect($("term-signal").matches(":popover-open")).toBe(false)
  })

  it("places the card from the word's start edge in a right-to-left document", async () => {
    mount(`
      <div dir="rtl">
        <p>نص <lt-term><a ${attr(SIGNAL.word)} id="word">إشارة</a></lt-term> نص</p>
        ${GLOSSARY}
      </div>
    `)
    await paint()
    await userEvent.click($("word"))
    await paint()
    const card = $("term-signal").getBoundingClientRect()
    const word = $("word").getBoundingClientRect()
    // The card's right edge lines up with the word's, unless the window
    // pushed it in.
    expect(Math.abs(card.right - word.right) < 2 || card.left <= 5).toBe(true)
  })

  /*
   * A glossary folded in a closed section: an accordion, a closed record or
   * a tab that is not selected. The browser cannot draw a card there. The
   * word used to cancel the link, open a popover nobody saw and say it was
   * expanded, where the plain link opens the section and goes to the entry.
   */
  describe("with the glossary in a section the reader has not opened", () => {
    const ENTRY = `<dl><div ${attr(SIGNAL.entry)}><dt>Signal</dt><dd>A value kept in the browser.</dd></div></dl>`
    const sections = [
      [
        "a closed <details>",
        `<details id="box"><summary>Glossary</summary>${ENTRY}</details>`,
      ],
      [
        'hidden="until-found", as on a tab panel or a closed record',
        `<div id="box" hidden="until-found">${ENTRY}</div>`,
      ],
      ["hidden", `<div id="box" hidden>${ENTRY}</div>`],
    ] as const

    afterEach(() => {
      history.replaceState(null, "", location.pathname + location.search)
    })

    for (const [name, section] of sections) {
      it(`leaves the click to the link, which does what it does without the web component: ${name}`, async () => {
        // What the browser does with the same link and no web component,
        // asked of it here: it opens a <details> and `until-found`, where
        // it can, and never plain `hidden`.
        mount(`<p><a href="#term-signal" id="word">signals</a></p>${section}`)
        await parkMouse()
        await userEvent.click($("word"))
        await rest(200)
        const plain = $("term-signal").checkVisibility()
        history.replaceState(null, "", location.pathname + location.search)
        document.body.innerHTML = ""

        mount(
          `<p><lt-term><a ${attr(SIGNAL.word)} id="word">signals</a></lt-term></p>${section}`,
        )
        await paint()
        await parkMouse()
        const word = $("word")
        const entry = $("term-signal")
        await userEvent.click(word)
        await rest(200)

        expect(location.hash).toBe("#term-signal")
        expect(entry.checkVisibility()).toBe(plain)
        expect(entry.matches(":popover-open")).toBe(false)
        expect(word.getAttribute("aria-expanded")).toBe("false")
      })

      it(`does not say it is expanded when the mouse rests on the word: ${name}`, async () => {
        mount(
          `<p><lt-term><a ${attr(SIGNAL.word)} id="word">signals</a></lt-term></p>${section}`,
        )
        await paint()
        await useClock()
        await userEvent.hover($("word"))
        await tick(400)
        expect($("term-signal").matches(":popover-open")).toBe(false)
        expect($("word").getAttribute("aria-expanded")).toBe("false")
        vi.useRealTimers()
        await parkMouse()
      })
    }

    it("shows the card once the reader has opened the section", async () => {
      mount(
        `<p><lt-term><a ${attr(SIGNAL.word)} id="word">signals</a></lt-term></p>${sections[0][1]}`,
      )
      await paint()
      await parkMouse()
      ;($("box") as HTMLDetailsElement).open = true
      await paint()
      const before = location.href
      await userEvent.click($("word"))
      await paint()
      expect($("term-signal").matches(":popover-open")).toBe(true)
      expect($("term-signal").checkVisibility()).toBe(true)
      expect($("word").getAttribute("aria-expanded")).toBe("true")
      expect(location.href).toBe(before)
      await userEvent.click($("word"))
      await paint()
    })
  })

  it("keeps the card inside a narrow window", async () => {
    await page.viewport(320, 640)
    try {
      mount(`
        <p style="text-align: end">Keeps <lt-term><a ${attr(SIGNAL.word)} id="word">signals</a></lt-term></p>
        ${GLOSSARY}
      `)
      await paint()
      await userEvent.click($("word"))
      await paint()
      const card = $("term-signal").getBoundingClientRect()
      expect(card.left).toBeGreaterThanOrEqual(0)
      expect(card.right).toBeLessThanOrEqual(
        document.documentElement.clientWidth,
      )
    } finally {
      await page.viewport(1280, 720)
    }
  })

  describe("on a narrow screen", () => {
    it("is a sheet across the bottom of the window, with the word above it", async () => {
      await page.viewport(390, 700)
      page1()
      await paint()
      await userEvent.click($("word"))
      await paint()
      const card = $("term-signal").getBoundingClientRect()
      expect(card.left).toBe(0)
      expect(Math.round(card.right)).toBe(document.documentElement.clientWidth)
      expect(Math.round(card.bottom)).toBe(
        document.documentElement.clientHeight,
      )
      expect($("word").getBoundingClientRect().bottom).toBeLessThanOrEqual(
        card.top,
      )
    })

    it("goes to the top when the word is down where the sheet would cover it", async () => {
      await page.viewport(390, 700)
      mount(`
        <div style="block-size: 560px"></div>
        <p>Datastar keeps <lt-term><a ${attr(SIGNAL.word)} id="word">signals</a></lt-term>.</p>
        <div style="block-size: 150vh"></div>
        ${GLOSSARY}
      `)
      await paint()
      await userEvent.click($("word"))
      await paint()
      const card = $("term-signal").getBoundingClientRect()
      expect(Math.round(card.top)).toBe(0)
      expect($("word").getBoundingClientRect().top).toBeGreaterThanOrEqual(
        card.bottom,
      )
    })

    it("scrolls an explanation taller than the sheet inside it", async () => {
      await page.viewport(390, 500)
      mount(`
        <p>Datastar keeps <lt-term><a ${attr(SIGNAL.word)} id="word">signals</a></lt-term>.</p>
        <dl><div ${attr(SIGNAL.entry)}><dt>Signal</dt><dd>${"A value Datastar keeps in the browser. ".repeat(40)}</dd></div></dl>
      `)
      await paint()
      await userEvent.click($("word"))
      await paint()
      const entry = $("term-signal")
      expect(entry.getBoundingClientRect().height).toBeLessThanOrEqual(
        window.innerHeight * 0.6 + 1,
      )
      expect(entry.scrollHeight).toBeGreaterThan(entry.clientHeight)
      // Scrolling to the end of it does not move the page behind.
      expect(getComputedStyle(entry).overscrollBehaviorY).toBe("contain")
    })
  })

  /*
   * The card is the entry itself, and while it is open the entry is not in
   * its place in the glossary. The documentation's advice is a glossary
   * after the text, and a reader at the end of such a page has the glossary
   * as the last thing on it. Nothing the reader sees may move when the card
   * opens or closes: the page is where it was, the word is where it was,
   * and the page is as long as it was. A page that got shorter under a
   * reader at its end was scrolled by the browser, and under a resting
   * mouse the word then left the pointer, the card closed, the word came
   * back, and the card opened again.
   */
  describe("at the end of the page", () => {
    /** A long text with its two words at the end, and the glossary last. */
    function endPage(glossary = GLOSSARY, style = ""): void {
      mount(`
        ${style}
        <div style="block-size: 150vh"></div>
        <p id="text">Datastar keeps
          <lt-term id="host"><a ${attr(SIGNAL.word)} id="word">signals</a></lt-term>
          in the browser, and a
          <lt-term id="host-2"><a ${attr(PATCH.word)} id="word-2">patch</a></lt-term>
          brings new markup.
        </p>
        ${glossary}
      `)
    }

    /** Scrolls as far as the page goes, and says that it did. */
    async function toTheEnd() {
      await paint()
      window.scrollTo({
        top: document.documentElement.scrollHeight,
        behavior: "instant",
      })
      await paint()
      const root = document.documentElement
      expect(window.scrollY, "the page scrolls").toBeGreaterThan(100)
      expect(
        Math.abs(root.scrollHeight - root.clientHeight - window.scrollY),
        "pixels from the end of the page",
      ).toBeLessThanOrEqual(1)
    }

    /** What the reader has in front of them, in whole pixels. */
    const view = (word = "word") => ({
      scrolled: Math.round(window.scrollY),
      word: Math.round($(word).getBoundingClientRect().top),
      pageHeight: document.documentElement.scrollHeight,
    })

    const WAYS_TO_OPEN = [
      ["a click", () => userEvent.click($("word"))],
      [
        "Enter",
        async () => {
          $("word").focus({ preventScroll: true })
          await userEvent.keyboard("{Enter}")
        },
      ],
    ] as const
    const WAYS_TO_CLOSE = {
      "a click": () => userEvent.click($("word")),
      Enter: () => userEvent.keyboard("{Escape}"),
    }
    const SCREENS = [
      ["a wide screen", 1280, 720],
      ["a narrow screen, where the card is a sheet", 390, 700],
    ] as const

    for (const [screen, width, height] of SCREENS)
      for (const [way, open] of WAYS_TO_OPEN)
        it(`leaves the page where it is when ${way} opens the card and when it closes, on ${screen}`, async () => {
          await page.viewport(width, height)
          endPage()
          await toTheEnd()
          const before = view()

          await open()
          await paint()
          await waitForPaint()
          expect($("term-signal").matches(":popover-open")).toBe(true)
          expect(view(), "with the card open").toEqual(before)

          await WAYS_TO_CLOSE[way]()
          await paint()
          await waitForPaint()
          expect($("term-signal").matches(":popover-open")).toBe(false)
          expect(view(), "with the card closed again").toEqual(before)
        })

    it("keeps the card open under a mouse that rests on the word", async () => {
      endPage()
      await toTheEnd()
      await userEvent.hover($("text"), { position: { x: 2, y: 2 } })
      await rest()
      const before = view()
      const said: (string | null)[] = []
      const watching = new MutationObserver(() =>
        said.push($("word").getAttribute("aria-expanded")),
      )
      watching.observe($("word"), {
        attributes: true,
        attributeFilter: ["aria-expanded"],
      })

      try {
        await userEvent.hover($("word"))
        // The 300 ms the card waits, and then long enough for a card that
        // closes and opens again to have done it several times.
        await rest(2000)
        expect(
          {
            open: $("term-signal").matches(":popover-open"),
            said,
            view: view(),
          },
          "what aria-expanded was set to, in order, while the mouse lay still",
        ).toEqual({ open: true, said: ["true"], view: before })
      } finally {
        watching.disconnect()
        await userEvent.hover(document.body, { position: { x: 1, y: 1 } })
        await rest()
      }
    })

    it("leaves a scrolling container where it is, with the glossary at its end", async () => {
      mount(`
        <div id="scroller" tabindex="0" style="block-size: 300px; overflow: auto">
          <div style="block-size: 600px"></div>
          <p>Datastar keeps <lt-term><a ${attr(SIGNAL.word)} id="word">signals</a></lt-term>.</p>
          ${GLOSSARY}
        </div>
      `)
      await paint()
      const scroller = $("scroller")
      scroller.scrollTop = scroller.scrollHeight
      await paint()
      expect(scroller.scrollTop).toBeGreaterThan(100)
      const inside = () => ({
        scrolled: Math.round(scroller.scrollTop),
        word: Math.round($("word").getBoundingClientRect().top),
        height: scroller.scrollHeight,
        page: Math.round(window.scrollY),
      })
      const before = inside()

      await userEvent.click($("word"))
      await paint()
      await waitForPaint()
      expect($("term-signal").matches(":popover-open")).toBe(true)
      expect(inside(), "with the card open").toEqual(before)

      await userEvent.keyboard("{Escape}")
      await paint()
      await waitForPaint()
      expect(inside(), "with the card closed again").toEqual(before)
    })

    it("leaves the page where it is with two cards from one glossary open, as each closes, and the glossary as it was written", async () => {
      endPage()
      await toTheEnd()
      const written = $("glossary").outerHTML
      const before = view()

      // One pinned, and the other under the mouse: a click on the second
      // word is a click outside the first card, and closes it.
      await userEvent.click($("word"))
      await paint()
      await userEvent.hover($("word-2"))
      await rest()
      expect(
        ["term-signal", "term-patch"].map((id) =>
          $(id).matches(":popover-open"),
        ),
        "both cards open",
      ).toEqual([true, true])
      expect(view(), "with both cards open").toEqual(before)

      await userEvent.hover($("text"), { position: { x: 2, y: 2 } })
      await rest()
      expect(
        ["term-signal", "term-patch"].map((id) =>
          $(id).matches(":popover-open"),
        ),
        "the card the mouse opened is closed",
      ).toEqual([true, false])
      expect(view(), "with one card closed").toEqual(before)

      await userEvent.keyboard("{Escape}")
      await paint()
      await waitForPaint()
      expect($("term-signal").matches(":popover-open")).toBe(false)
      expect(view(), "with both cards closed").toEqual(before)
      expect($("glossary").outerHTML).toBe(written)
    })

    it("leaves the page where it is when the entry's margin goes through the glossary", async () => {
      // The last entry's margin under it is not inside the list's box: it
      // collapses through a list with no padding or border of its own, and
      // is part of how long the page is all the same.
      endPage(
        GLOSSARY,
        "<style>#glossary { margin: 0; padding: 0; border: 0 } #glossary > div { margin-block-end: 1rem }</style>",
      )
      await toTheEnd()
      const before = view("word-2")

      await userEvent.click($("word-2"))
      await paint()
      await waitForPaint()
      expect($("term-patch").matches(":popover-open")).toBe(true)
      expect(view("word-2"), "with the card open").toEqual(before)

      await userEvent.keyboard("{Escape}")
      await paint()
      await waitForPaint()
      expect(view("word-2"), "with the card closed again").toEqual(before)
    })

    for (const mode of ["vertical-rl", "vertical-lr"] as const)
      it(`leaves a box in ${mode} where it is when the entry's margin goes through the glossary`, async () => {
        // The same, in a box whose lines run downwards: the list's height
        // is its width there, and the box scrolls sideways.
        mount(`
          <style>#glossary { margin: 0; padding: 0; border: 0 } #glossary > div { margin-block-end: 1rem }</style>
          <div id="box" style="writing-mode: ${mode}; inline-size: 300px; block-size: 400px; overflow: auto">
            <div style="block-size: 600px"></div>
            <p>A <lt-term><a ${attr(PATCH.word)} id="word-2">patch</a></lt-term> brings new markup.</p>
            ${GLOSSARY}
          </div>
        `)
        await paint()
        const box = $("box")
        // To the end of the block direction: the left in `vertical-rl`.
        box.scrollLeft =
          mode === "vertical-rl" ? -box.scrollWidth : box.scrollWidth
        await paint()
        expect(
          Math.abs(box.scrollLeft),
          "the box scrolls sideways",
        ).toBeGreaterThan(100)
        const seen = () => ({
          scrolled: Math.round(box.scrollLeft),
          word: Math.round($("word-2").getBoundingClientRect().left),
          width: box.scrollWidth,
        })
        const before = seen()

        await userEvent.click($("word-2"))
        await paint()
        await waitForPaint()
        expect($("term-patch").matches(":popover-open")).toBe(true)
        expect(seen(), "with the card open").toEqual(before)

        await userEvent.keyboard("{Escape}")
        await paint()
        await waitForPaint()
        expect(seen(), "with the card closed again").toEqual(before)
      })

    for (const way of ["idiomorph", "Datastar"] as const)
      it(`is where it was after ${way} has written the glossary again under the open card`, async () => {
        endPage()
        await toTheEnd()
        const before = view()
        await userEvent.click($("word"))
        await paint()

        // The glossary as the server sent it: the update takes off
        // everything else, on the list and on its entries.
        const sent = document.createElement("div")
        sent.innerHTML = GLOSSARY.trim()
        replace(way, "glossary", GLOSSARY)
        await paint()
        await waitForPaint()
        await waitForPaint()
        expect($("term-signal").matches(":popover-open")).toBe(true)
        expect(view(), "after the update, with the card open").toEqual(before)

        await userEvent.keyboard("{Escape}")
        await paint()
        await waitForPaint()
        expect(view(), "with the card closed again").toEqual(before)
        expect($("glossary").outerHTML).toBe(sent.innerHTML)
      })
  })

  /*
   * What holds today and has to go on holding: the entry is out of its
   * place while the card is open, the entries after it close up, and when
   * the card closes the glossary is what the server wrote, to the letter.
   */
  describe("and the glossary around an open card", () => {
    beforeEach(parkMouse)

    it("closes up where the open entry was, and has it back in its place when the card closes", async () => {
      page1()
      await paint()
      const fromList = (id: string) =>
        Math.round(
          $(id).getBoundingClientRect().top -
            $("glossary").getBoundingClientRect().top,
        )
      const closed = {
        signal: fromList("term-signal"),
        patch: fromList("term-patch"),
      }
      expect(closed.patch).toBeGreaterThan(closed.signal)

      await userEvent.click($("word"))
      await paint()
      expect($("term-signal").matches(":popover-open")).toBe(true)
      expect(
        fromList("term-patch"),
        "the next entry, where the open one was",
      ).toBe(closed.signal)

      await userEvent.keyboard("{Escape}")
      await paint()
      expect({
        signal: fromList("term-signal"),
        patch: fromList("term-patch"),
      }).toEqual(closed)
    })

    const LIST_STYLE = "margin-block: 2rem; color: inherit"
    for (const [whose, entryStyle] of [
      ["the list's own style", ""],
      [
        "the list's and the entry's own styles",
        ' style="padding-inline-start: 4px"',
      ],
    ] as const)
      it(`leaves the entry and its list exactly as the server wrote them, with ${whose}`, async () => {
        mount(`
          <p>Datastar keeps <lt-term><a ${attr(SIGNAL.word)} id="word">signals</a></lt-term>.</p>
          <dl id="glossary" class="notes" style="${LIST_STYLE}" data-kind="glossary">
            <div ${attr(SIGNAL.entry)}${entryStyle}><dt>Signal</dt><dd>A value Datastar keeps in the browser.</dd></div>
            <div ${attr(PATCH.entry)}><dt>Patch</dt><dd>The markup the server sends back.</dd></div>
          </dl>
        `)
        await paint()
        const written = $("glossary").outerHTML
        expect(written).toContain(`${entryStyle}><dt>Signal`)

        for (const close of [
          () => userEvent.keyboard("{Escape}"),
          () => userEvent.click($("word")),
        ]) {
          await userEvent.click($("word"))
          await paint()
          expect($("term-signal").matches(":popover-open")).toBe(true)
          await close()
          await paint()
          await waitForPaint()
          expect($("glossary").getAttribute("style")).toBe(LIST_STYLE)
          expect($("glossary").outerHTML).toBe(written)
        }
      })
    /*
     * A patch that writes the list's style anew and takes the word away, in
     * one task, while the card is open: the list then has what the server
     * wrote last, and nothing of the height the component held.
     */
    it("leaves the list with the server's new style when a patch rewrites it and removes the word in the same task", async () => {
      mount(`
        <p>Datastar keeps <lt-term id="host"><a ${attr(SIGNAL.word)} id="word">signals</a></lt-term>.</p>
        <dl id="glossary" style="min-block-size: 12rem">
          <div ${attr(SIGNAL.entry)}><dt>Signal</dt><dd>A value Datastar keeps in the browser.</dd></div>
          <div ${attr(PATCH.entry)}><dt>Patch</dt><dd>The markup the server sends back.</dd></div>
        </dl>
      `)
      await paint()
      await userEvent.click($("word"))
      await paint()
      expect($("term-signal").matches(":popover-open")).toBe(true)
      expect(
        $("glossary").getAttribute("style"),
        "the component holds the list's height",
      ).not.toBe("min-block-size: 12rem")

      // One task, as a patch: the style first, then the word.
      $("glossary").setAttribute("style", "min-block-size: 20rem")
      $("host").remove()
      await paint()
      await waitForPaint()

      expect($("glossary").getAttribute("style")).toBe("min-block-size: 20rem")
    })
    /*
     * A patch that takes other entries out of the list, or puts new ones
     * in, while the card is open: the list is as tall as it would be with
     * the entries it now has and the open one still in its place. A twin
     * list beside it, with the same entries and no card, is what that
     * height is: the same changes are made to it.
     *
     * The hold was the list's height, taken once when the card opened, so
     * the list stayed too tall when entries went and too short by the open
     * entry when entries came. A block list, and a grid.
     */
    const entries = (prefix: string, count: number) =>
      Array.from(
        { length: count },
        (_, n) =>
          `<div id="${prefix}-${n}"><dt>Entry ${n}</dt><dd>What entry ${n} says about the word.</dd></div>`,
      ).join("")
    for (const [what, change] of [
      [
        "takes two other entries out",
        (prefix: string) => {
          $(`${prefix}-2`).remove()
          $(`${prefix}-3`).remove()
        },
      ],
      [
        "puts two new entries in",
        (prefix: string) =>
          $(`${prefix}-3`).insertAdjacentHTML(
            "afterend",
            `<div id="${prefix}-new-a"><dt>New a</dt><dd>A new entry.</dd></div><div id="${prefix}-new-b"><dt>New b</dt><dd>Another new entry.</dd></div>`,
          ),
      ],
    ] as const)
      for (const layout of ["block", "grid"] as const)
        it(`keeps a ${layout} list as tall as its entries when a patch ${what} while the card is open`, async () => {
          const list = `margin: 0; inline-size: 240px; display: ${layout}`
          mount(`
          <p>Datastar keeps <lt-term><a href="#list-1" id="word">signals</a></lt-term>.</p>
          <div style="display: flex; gap: 16px; align-items: start">
            <dl id="list" style="${list}">${entries("list", 5)}</dl>
            <dl id="twin" style="${list}">${entries("twin", 5)}</dl>
          </div>
        `)
          await paint()
          const height = (id: string) => $(id).getBoundingClientRect().height
          expect(height("list"), "the two lists are alike").toBe(height("twin"))
          await userEvent.click($("word"))
          await paint()
          expect($("list-1").matches(":popover-open"), "the card opened").toBe(
            true,
          )

          change("list")
          change("twin")
          await paint()
          await waitForPaint()

          expect($("list-1").matches(":popover-open"), "the card is open").toBe(
            true,
          )
          expect(
            Math.abs(height("list") - height("twin")),
            `the list is ${height("list")} pixels, and with its entries and the open one in its place ${height("twin")}`,
          ).toBeLessThan(1)
        })
  })

  /*
   * The same promise in glossaries laid out in other ways: nothing the
   * reader sees moves, the entries that are left are not reshaped, and
   * what the server wrote comes back to the letter. Each is stated by what
   * the reader has in front of them, not by how the page is kept still.
   */
  describe("and glossaries laid out in other ways", () => {
    beforeEach(parkMouse)

    const MORPH = term({ id: "term-morph" })
    const top = (id: string) => Math.round($(id).getBoundingClientRect().top)
    const opened = (...ids: string[]) =>
      ids.map((id) => $(id).matches(":popover-open"))
    const frames = async () => {
      await paint()
      await waitForPaint()
      await waitForPaint()
    }

    /**
     * A long glossary first, the text with its two words after it, and
     * more page after that: scrolled so entries of the glossary fill the
     * window above the words, which stand 500 pixels down.
     */
    async function glossaryAbove() {
      const more = Array.from(
        { length: 38 },
        (_, index) =>
          `<div id="term-more-${index}"><dt>Term ${index}</dt><dd>What term ${index} means.</dd></div>`,
      ).join("")
      mount(`
        <dl id="glossary">
          <div ${attr(SIGNAL.entry)}><dt>Signal</dt><dd>A value Datastar keeps in the browser.</dd></div>
          <div ${attr(PATCH.entry)}><dt>Patch</dt><dd>The markup the server sends back.</dd></div>
          ${more}
        </dl>
        <p id="text">Datastar keeps
          <lt-term><a ${attr(SIGNAL.word)} id="word">signals</a></lt-term>
          in the browser, and a
          <lt-term><a ${attr(PATCH.word)} id="word-2">patch</a></lt-term>
          brings new markup.
        </p>
        <div style="block-size: 200vh"></div>
      `)
      await paint()
      window.scrollBy({ top: top("word") - 500, behavior: "instant" })
      await frames()
      expect(top("word")).toBe(500)
      const list = $("glossary").getBoundingClientRect()
      expect(
        [list.top < 0, list.bottom > 300],
        "entries of the glossary fill the window above the words",
      ).toEqual([true, true])
    }

    it("leaves the word where it is with the glossary above it in view, as the card opens and closes", async () => {
      await glossaryAbove()
      const before = { word: top("word"), word2: top("word-2") }
      const now = () => ({ word: top("word"), word2: top("word-2") })

      await userEvent.click($("word"))
      await frames()
      expect(opened("term-signal")).toEqual([true])
      expect(now(), "with the card open").toEqual(before)

      await userEvent.keyboard("{Escape}")
      await frames()
      expect(opened("term-signal")).toEqual([false])
      expect(now(), "with the card closed again").toEqual(before)
    })

    it("keeps a second card open under a resting mouse, with the glossary above the words in view", async () => {
      await glossaryAbove()
      const before = { word: top("word"), word2: top("word-2") }
      await userEvent.click($("word"))
      await frames()
      const said: (string | null)[] = []
      const watching = new MutationObserver(() =>
        said.push($("word-2").getAttribute("aria-expanded")),
      )
      watching.observe($("word-2"), {
        attributes: true,
        attributeFilter: ["aria-expanded"],
      })

      try {
        await userEvent.hover($("word-2"))
        await rest(2000)
        expect(
          {
            open: opened("term-signal", "term-patch"),
            said,
            words: { word: top("word"), word2: top("word-2") },
          },
          "the cards, what aria-expanded was set to on the second word, and where the words are",
        ).toEqual({ open: [true, true], said: ["true"], words: before })
      } finally {
        watching.disconnect()
        await userEvent.hover(document.body, { position: { x: 1, y: 1 } })
        await rest()
      }
    })

    for (const overflow of ["hidden", "auto"])
      it(`leaves the page where it is when the glossary is in a box with overflow: ${overflow} that does not scroll`, async () => {
        // The entries' margins go through the list and stop in the box
        // around it, which is as tall as what it holds.
        mount(`
          <style>#glossary { margin: 0; padding: 0; border: 0 } #glossary > div { margin-block-end: 24px }</style>
          <div style="block-size: 150vh"></div>
          <p>A <lt-term><a ${attr(PATCH.word)} id="word">patch</a></lt-term> brings new markup.</p>
          <div id="box" style="overflow: ${overflow}">${GLOSSARY}</div>
        `)
        await paint()
        window.scrollTo({
          top: document.documentElement.scrollHeight,
          behavior: "instant",
        })
        await frames()
        const box = $("box")
        expect(box.scrollHeight, "the box does not scroll").toBe(
          box.clientHeight,
        )
        const view = () => ({
          scrolled: Math.round(window.scrollY),
          word: top("word"),
          pageHeight: document.documentElement.scrollHeight,
          box: Math.round(box.getBoundingClientRect().height),
          boxScrolled: box.scrollTop,
        })
        const before = view()
        expect(before.scrolled).toBeGreaterThan(100)

        await userEvent.click($("word"))
        await frames()
        expect(opened("term-patch")).toEqual([true])
        expect(view(), "with the card open").toEqual(before)

        await userEvent.keyboard("{Escape}")
        await frames()
        expect(view(), "with the card closed again").toEqual(before)
      })

    it("gives back a style on the list and on the entry that sets what the component may set itself", async () => {
      const LIST = "min-block-size: 20rem; color: inherit"
      const ENTRY = "min-block-size: 3rem;color:inherit"
      mount(`
        <p>Datastar keeps <lt-term><a ${attr(SIGNAL.word)} id="word">signals</a></lt-term>.</p>
        <dl id="glossary" style="${LIST}">
          <div ${attr(SIGNAL.entry)} style="${ENTRY}"><dt>Signal</dt><dd>A value Datastar keeps in the browser.</dd></div>
          <div ${attr(PATCH.entry)}><dt>Patch</dt><dd>The markup the server sends back.</dd></div>
        </dl>
      `)
      await paint()
      const height = () => $("glossary").getBoundingClientRect().height
      const written = $("glossary").outerHTML
      const before = height()
      expect(before).toBeGreaterThanOrEqual(320)

      await userEvent.click($("word"))
      await frames()
      expect(opened("term-signal")).toEqual([true])
      expect(height(), "the list's height with the card open").toBe(before)

      await userEvent.keyboard("{Escape}")
      await frames()
      expect({
        list: $("glossary").getAttribute("style"),
        entry: $("term-signal").getAttribute("style"),
        height: height(),
      }).toEqual({ list: LIST, entry: ENTRY, height: before })
      expect($("glossary").outerHTML).toBe(written)
    })

    for (const [layout, list, entry] of [
      ["a grid", "display: grid; gap: 8px", ""],
      [
        "a row that wraps",
        "display: flex; flex-flow: row wrap; gap: 8px",
        "flex: 0 0 100%; box-sizing: border-box;",
      ],
      // Layouts that share out room they are given among the entries: the
      // list held taller than what is left in it stretched them.
      ["a grid with rows of 1fr", "display: grid; grid-auto-rows: 1fr", ""],
      [
        "a column whose entries grow",
        "display: flex; flex-direction: column; gap: 8px",
        "flex-grow: 1;",
      ],
      [
        "a grid with align-content: stretch",
        "display: grid; gap: 8px; align-content: stretch",
        "",
      ],
    ] as const)
      it(`leaves the entries that are left as tall as they were in a glossary that is ${layout}, and the page where it is`, async () => {
        mount(`
          <style>#glossary { margin: 0; ${list} } #glossary > div { ${entry} border: 1px solid; padding: 4px } #glossary dd { margin: 0 }</style>
          <div style="block-size: 150vh"></div>
          <p>Datastar keeps <lt-term><a ${attr(SIGNAL.word)} id="word">signals</a></lt-term>.</p>
          <dl id="glossary">
            <div ${attr(SIGNAL.entry)}><dt>Signal</dt><dd>A value Datastar keeps in the browser.</dd></div>
            <div ${attr(PATCH.entry)}><dt>Patch</dt><dd>The markup the server sends back.</dd></div>
            <div ${attr(MORPH.entry)}><dt>Morph</dt><dd>Changing the page into the new markup.</dd></div>
          </dl>
        `)
        await paint()
        window.scrollTo({
          top: document.documentElement.scrollHeight,
          behavior: "instant",
        })
        await frames()
        const heights = () =>
          ["term-patch", "term-morph"].map((id) =>
            Math.round($(id).getBoundingClientRect().height),
          )
        const view = () => ({
          scrolled: Math.round(window.scrollY),
          word: top("word"),
          pageHeight: document.documentElement.scrollHeight,
        })
        const before = { heights: heights(), view: view() }
        expect(before.view.scrolled).toBeGreaterThan(100)

        await userEvent.click($("word"))
        await frames()
        expect(opened("term-signal")).toEqual([true])
        expect(
          { heights: heights(), view: view() },
          "with the card open",
        ).toEqual(before)

        await userEvent.keyboard("{Escape}")
        await frames()
        expect(
          { heights: heights(), view: view() },
          "with the card closed again",
        ).toEqual(before)
      })

    it("leaves nothing on a list its open entry was moved out of", async () => {
      const markup = `
        <dl id="glossary">
          <div ${attr(SIGNAL.entry)}><dt>Signal</dt><dd>A value Datastar keeps in the browser.</dd></div>
          <div ${attr(PATCH.entry)}><dt>Patch</dt><dd>The markup the server sends back.</dd></div>
        </dl>
        <dl id="other">
          <div ${attr(MORPH.entry)}><dt>Morph</dt><dd>Changing the page into the new markup.</dd></div>
        </dl>
      `
      mount(`
        <p>Datastar keeps <lt-term><a ${attr(SIGNAL.word)} id="word">signals</a></lt-term>.</p>
        ${markup}
      `)
      await paint()
      // The two lists as the page has them once the entry is moved, made
      // from the same markup beside the page.
      const beside = document.createElement("div")
      beside.innerHTML = markup
      const [from, to] = [...beside.querySelectorAll("dl")]
      to.append(from.querySelector("#term-signal") as Element)
      const lists = () => [$("glossary").outerHTML, $("other").outerHTML]

      await userEvent.click($("word"))
      await frames()
      expect(opened("term-signal")).toEqual([true])

      $("other").append($("term-signal"))
      await frames()
      expect(
        {
          open: opened("term-signal"),
          expanded: $("word").getAttribute("aria-expanded"),
          left: $("glossary").outerHTML,
        },
        "the card, and the list the entry left",
      ).toEqual({ open: [true], expanded: "true", left: from.outerHTML })

      await userEvent.keyboard("{Escape}")
      await frames()
      expect(opened("term-signal")).toEqual([false])
      expect(lists()).toEqual([from.outerHTML, to.outerHTML])
    })

    it("leaves the list as written after the card closes, whatever fractions of a pixel its entries are", async () => {
      // Heights and margins the browser does not print back the way it
      // was given them.
      const SIZES = [
        ["20.8px", "21.7px"],
        ["20.8px", "33.33px"],
        ["1.3em", "21.7px"],
        ["1.3em", "33.33px"],
      ]
      const left: string[] = []
      for (const [margin, size] of SIZES)
        for (const [word, entry] of [
          [SIGNAL.word, "term-signal"],
          [PATCH.word, "term-patch"],
        ] as const) {
          mount(`
            <style>#glossary { margin: 0; padding: 0; border: 0 } #glossary dd { margin: 0 } #glossary > div { margin-block-end: ${margin}; block-size: ${size}; overflow: hidden }</style>
            <div style="block-size: 150vh"></div>
            <p>Datastar has <lt-term><a ${attr(word)} id="word">a word</a></lt-term> for it.</p>
            ${GLOSSARY}
          `)
          await paint()
          window.scrollTo({
            top: document.documentElement.scrollHeight,
            behavior: "instant",
          })
          await frames()
          const written = $("glossary").outerHTML

          await userEvent.click($("word"))
          await frames()
          expect(opened(entry)).toEqual([true])
          await userEvent.keyboard("{Escape}")
          await frames()
          expect(opened(entry)).toEqual([false])
          if ($("glossary").outerHTML !== written)
            left.push(
              `margin ${margin}, height ${size}, ${entry}: ${$("glossary").outerHTML.slice(0, $("glossary").outerHTML.indexOf(">") + 1)}`,
            )
          // The click left the mouse where the next word is mounted. The
          // first word has the mouse parked by the describe's beforeEach.
          await parkMouse()
        }
      expect(left.join("\n"), "lists that are not as written").toBe("")
      // Eight times a page, a click, Escape and the frames after each. Run
      // alone on a busy machine it took 16 to 18 s in Chromium and 30 to
      // 31 s in WebKit, past the default limit of 15 s.
    }, 90_000)

    it("leaves the page where it is when the body is what scrolls", async () => {
      const page = document.createElement("style")
      page.textContent = `
        html { overflow: hidden; block-size: 100% }
        body { block-size: 100%; overflow: auto; margin: 0 }
        #glossary { margin: 0; padding: 0; border: 0 }
        #glossary > div { margin-block-end: 1rem }
      `
      document.head.append(page)
      try {
        mount(`
          <div style="block-size: 150vh"></div>
          <p>A <lt-term><a ${attr(PATCH.word)} id="word">patch</a></lt-term> brings new markup.</p>
          ${GLOSSARY}
        `)
        await paint()
        const body = document.body
        body.scrollTop = body.scrollHeight
        await frames()
        const view = () => ({
          scrolled: Math.round(body.scrollTop),
          word: top("word"),
          height: body.scrollHeight,
          window: Math.round(window.scrollY),
        })
        const before = view()
        expect(before.scrolled, "the body scrolls").toBeGreaterThan(100)
        expect(
          Math.abs(body.scrollHeight - body.clientHeight - body.scrollTop),
          "pixels from the end",
        ).toBeLessThanOrEqual(1)

        await userEvent.click($("word"))
        await frames()
        expect(opened("term-patch")).toEqual([true])
        expect(view(), "with the card open").toEqual(before)

        await userEvent.keyboard("{Escape}")
        await frames()
        expect(view(), "with the card closed again").toEqual(before)
      } finally {
        page.remove()
        document.body.scrollTop = 0
      }
    })

    it("leaves a scroller in a shadow tree where it is, with the glossary slotted into it", async () => {
      mount(`
        <style>#glossary { margin: 0; padding: 0; border: 0 } #glossary > div { margin-block-end: 1rem }</style>
        <div id="shadow-host">
          <div style="block-size: 600px"></div>
          <p>A <lt-term><a ${attr(PATCH.word)} id="word">patch</a></lt-term> brings new markup.</p>
          ${GLOSSARY}
        </div>
      `)
      const shadow = $("shadow-host").attachShadow({ mode: "open" })
      shadow.innerHTML = `<div id="scroller" style="overflow: auto; block-size: 300px"><slot></slot></div>`
      const scroller = shadow.getElementById("scroller") as HTMLElement
      await paint()
      scroller.scrollTop = scroller.scrollHeight
      await frames()
      const view = () => ({
        scrolled: Math.round(scroller.scrollTop),
        word: top("word"),
        height: scroller.scrollHeight,
        page: Math.round(window.scrollY),
      })
      const before = view()
      expect(before.scrolled, "the scroller scrolls").toBeGreaterThan(100)
      expect(
        Math.abs(
          scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop,
        ),
        "pixels from the end",
      ).toBeLessThanOrEqual(1)

      await userEvent.click($("word"))
      await frames()
      expect(opened("term-patch")).toEqual([true])
      expect(view(), "with the card open").toEqual(before)

      await userEvent.keyboard("{Escape}")
      await frames()
      expect(view(), "with the card closed again").toEqual(before)
    })
  })

  /*
   * While the card is open the component has written in `style` on two
   * elements: where the card stands, on the entry, and how tall the list
   * is held, on the `<dl>`. A server never writes either, so an update
   * with the server's markup takes them off. The card must be back by its
   * word and the list as tall as it was when the component has settled.
   * Both are measured by their boxes, and nothing here reads the attribute
   * before it is taken: one browser tells the component of the removal only
   * when the attribute has been read since it was last written, and a test
   * that looks first would do that reading for the component.
   */
  describe("and an update that takes what the component wrote in style", () => {
    const box = (element: Element) => {
      const { left, top, width, height } = element.getBoundingClientRect()
      return [left, top, width, height].map((n) => Math.round(n * 10) / 10)
    }
    /** The card, the list and the entry after the open one, as the reader has them. */
    const seen = () => ({
      card: box($("term-signal")),
      list: box($("glossary")),
      next: box($("term-patch")),
      open: $("term-signal").matches(":popover-open"),
    })
    /** What is wrong with where the card stands, measured against its word. */
    function astray(): string[] {
      const [card, word] = [$("term-signal"), $("word")].map((e) =>
        e.getBoundingClientRect(),
      )
      if (!$("term-signal").matches(":popover-open"))
        return ["the card is not open"]
      const faults: string[] = []
      if (card.top < word.bottom - 1 || card.top - word.bottom > 16)
        faults.push(
          `the card starts at ${Math.round(card.top)} down the window, and the word ends at ${Math.round(word.bottom)}`,
        )
      if (card.right < word.left || card.left > word.right)
        faults.push(
          `the card, from ${Math.round(card.left)} to ${Math.round(card.right)}, is not by the word, from ${Math.round(word.left)} to ${Math.round(word.right)}`,
        )
      return faults
    }
    async function open() {
      page1()
      await paint()
      const closed = box($("glossary"))
      await userEvent.click($("word"))
      await paint()
      await waitForPaint()
      expect(astray().join("; "), "before the update").toBe("")
      expect(
        box($("glossary"))[3],
        "the list is as tall with the card open as it was",
      ).toBe(closed[3])
    }
    async function settled() {
      await paint()
      await waitForPaint()
      await waitForPaint()
    }

    for (const [what, id] of [
      ["the card", "term-signal"],
      ["the list", "glossary"],
    ] as const)
      it(`has the card by its word and the list as tall as it was after style is removed from ${what}`, async () => {
        await open()
        const before = seen()

        $(id).removeAttribute("style")
        await settled()

        expect(astray().join("; ")).toBe("")
        expect(seen()).toEqual(before)
      })

    it("has them so after style is removed from both at once", async () => {
      await open()
      const before = seen()

      $("term-signal").removeAttribute("style")
      $("glossary").removeAttribute("style")
      await settled()

      expect(astray().join("; ")).toBe("")
      expect(seen()).toEqual(before)
    })

    it("has them so after a morph writes the glossary as the server sent it", async () => {
      await open()
      const before = seen()

      morph($("glossary"), GLOSSARY.trim())
      await settled()

      expect(astray().join("; ")).toBe("")
      expect(seen()).toEqual(before)
    })

    it("writes nothing on the card or the list while nothing changes", async () => {
      await open()
      let writes = 0
      const watching = new MutationObserver(() => {})
      const frames = async (count: number) => {
        for (let i = 0; i < count; i++) await waitForPaint()
        writes += watching.takeRecords().length
      }
      try {
        // Without the old value: an observer that asks for it makes the
        // browser read the attribute, which is the component's to do.
        for (const id of ["term-signal", "glossary"])
          watching.observe($(id), { attributes: true })
        await frames(10)
        expect(writes, "writes with nothing changing").toBe(0)

        $("term-signal").removeAttribute("style")
        $("glossary").removeAttribute("style")
        await frames(10)
        expect(writes, "writes while it settles").toBeLessThanOrEqual(20)
        writes = 0
        await frames(10)
        expect(writes, "writes after it has settled").toBe(0)
      } finally {
        watching.disconnect()
      }
    })
  })

  it("marks the word whose card is open", async () => {
    // The test before clicked the word, and this one mounts a new word under
    // the mouse. WebKit sends it `pointerenter` about 90 ms later, and where
    // `paint()` took longer than that and the hover delay, the card was open
    // when the closed look was read.
    await parkMouse()
    page1()
    await paint()
    const word = $("word")
    expect(word.getAttribute("aria-expanded"), "closed at first").not.toBe(
      "true",
    )
    const closed = getComputedStyle(word).backgroundColor
    await userEvent.click(word)
    expect(word.getAttribute("aria-expanded"), "open after the click").toBe(
      "true",
    )
    expect(getComputedStyle(word).backgroundColor).not.toBe(closed)
  })

  it("is the class the web component exports, and lt.term() has the state it writes", () => {
    expect(customElements.get("lt-term")).toBe(LtTerm)
    expect(term({ id: "term-signal" }).word["aria-expanded"]).toBe("false")
    expect(() => term({ id: "" })).toThrow()
  })

  it("has no accessibility violations, closed and open", async () => {
    page1()
    await paint()
    await expectNoAccessibilityViolations(document.body)
    await userEvent.click($("word"))
    await paint()
    await expectNoAccessibilityViolations(document.body)
  })
})

/*
 * `moveBefore()` moves an element and keeps its state: an open popover stays
 * open. A script that sorts a list or lets the reader drag it moves the item
 * with the word, and the card closed, since the browser calls
 * `disconnectedCallback()` on a move when the element has no
 * `connectedMoveCallback()`. WebKit has no `moveBefore()`, and there a move is
 * a removal, which closes the card.
 */
describe("lt-term moved with moveBefore", () => {
  type Movable = Node & { moveBefore(node: Node, child: Node | null): void }
  const moves = "moveBefore" in Element.prototype

  beforeAll(() => {
    defineLtTerm()
  })

  beforeEach(async () => {
    await page.viewport(1280, 720)
  })

  afterAll(async () => {
    await page.viewport(414, 896)
  })

  afterEach(() => {
    document.body.innerHTML = ""
  })

  async function pinned() {
    mount(`
      <ol id="clauses">
        <li id="c0">The job is booked by the fixer.</li>
        <li id="c1">Datastar keeps
          <lt-term><a ${attr(SIGNAL.word)} id="word">signals</a></lt-term>
          in the browser.</li>
      </ol>
      ${GLOSSARY}`)
    await paint()
    await userEvent.click($("word"))
    await paint()
    expect($("term-signal").matches(":popover-open")).toBe(true)
    return $("clauses") as HTMLElement & Movable
  }

  it.runIf(moves)("keeps a pinned card open, beside the word", async () => {
    const clauses = await pinned()
    clauses.moveBefore($("c1"), $("c0"))
    await paint()

    const entry = $("term-signal")
    expect(entry.matches(":popover-open")).toBe(true)
    expect($("word").getAttribute("aria-expanded")).toBe("true")
    const box = lastBox($("word"))
    const card = entry.getBoundingClientRect()
    expect(card.top).toBeGreaterThanOrEqual(box.bottom)
    expect(card.top - box.bottom).toBeLessThan(12)

    // Still the component's: a click closes it.
    await userEvent.click($("word"))
    await paint()
    expect(entry.matches(":popover-open")).toBe(false)
  })

  it.runIf(moves)(
    "follows the entries of a shadow root it is moved into",
    async () => {
      await pinned()
      const host = document.createElement("div")
      document.body.append(host)
      const root = host.attachShadow({ mode: "open" })
      root.innerHTML = `<ol id="inside"></ol>${GLOSSARY.replace("A value", "Another value")}`
      ;(root.getElementById("inside") as unknown as Movable).moveBefore(
        $("c1"),
        null,
      )
      await paint()

      const word = root.getElementById("word") as HTMLElement
      const entry = root.getElementById("term-signal") as HTMLElement
      expect(entry.matches(":popover-open")).toBe(true)
      expect(word.getAttribute("aria-expanded")).toBe("true")

      // With the card closed, only the observer on the root sees the entry
      // lose its id.
      await userEvent.click(word)
      await paint()
      expect(word.getAttribute("aria-expanded")).toBe("false")
      entry.id = "term-gone"
      await paint()
      expect(word.hasAttribute("aria-expanded")).toBe(false)
    },
  )

  it.runIf(moves)(
    "does not open a card the mouse had started to open before the move",
    async () => {
      mount(`
        <ol id="clauses">
          <li id="c0">The job is booked by the fixer.</li>
          <li id="c1">Datastar keeps
            <lt-term><a ${attr(SIGNAL.word)} id="word">signals</a></lt-term>
            in the browser.</li>
        </ol>
        ${GLOSSARY}`)
      await paint()
      // The pointer rests on the word, and the delay starts. Firefox sends
      // no `pointerleave` when the word is moved from under it.
      pointer("pointerenter", $("word"), "mouse")
      const clauses = $("clauses") as HTMLElement & Movable
      clauses.moveBefore($("c1"), $("c0"))
      await rest(600)

      expect($("term-signal").matches(":popover-open")).toBe(false)
      expect($("word").getAttribute("aria-expanded")).toBe("false")
    },
  )

  it("closes the card when the word is removed and put back", async () => {
    const clauses = await pinned()
    clauses.insertBefore($("c1"), $("c0"))
    await paint()

    expect($("term-signal").matches(":popover-open")).toBe(false)
    expect($("word").getAttribute("aria-expanded")).toBe("false")
  })
})

/*
 * A term moved into another document of the same origin, an `<iframe>` or a
 * Document Picture-in-Picture window, with its glossary. The card listened
 * for a click outside and for Escape on the `document` of the window whose
 * script defined the element, and stayed open there.
 */
describe("lt-term in another document", () => {
  beforeAll(() => {
    defineLtTerm()
  })

  afterEach(() => {
    document.body.innerHTML = ""
  })

  async function pinned(moved: boolean) {
    mount(`<div id="block">
      <p><button type="button" id="elsewhere">Elsewhere</button></p>
      <p>Datastar keeps <lt-term><a ${attr(SIGNAL.word)} id="word">signals</a></lt-term> in the browser.</p>
      ${GLOSSARY}
    </div>`)
    let into = document
    if (moved) {
      into = await frameDocument()
      into.body.append($("block"))
    }
    await paint()
    const find = (id: string) => into.getElementById(id) as HTMLElement
    find("word").focus()
    find("word").click()
    await paint()
    expect(find("term-signal").matches(":popover-open")).toBe(true)
    return { into, find }
  }

  for (const [where, moved] of [
    ["in the page", false],
    ["moved into an iframe", true],
  ] as const) {
    it(`closes the card on a click outside, ${where}`, async (context) => {
      if (moved && !(await keepsComponents())) return context.skip()
      const { find } = await pinned(moved)
      find("elsewhere").dispatchEvent(
        new MouseEvent("click", { bubbles: true, composed: true }),
      )
      await paint()

      expect(find("term-signal").matches(":popover-open")).toBe(false)
      expect(find("word").getAttribute("aria-expanded")).toBe("false")
    })

    it(`closes the card on Escape and leaves the focus on the word, ${where}`, async (context) => {
      if (moved && !(await keepsComponents())) return context.skip()
      const { into, find } = await pinned(moved)
      find("word").dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          composed: true,
          cancelable: true,
        }),
      )
      await paint()

      expect(find("term-signal").matches(":popover-open")).toBe(false)
      expect(into.activeElement?.id).toBe("word")
    })
  }

  /*
   * The app removes the iframe while a card in it is open. The document in
   * the frame is then no longer fully active, and `hidePopover()` throws
   * there: the card's timer and its IntersectionObserver ran on, and the
   * page got an uncaught `InvalidStateError`. A card the mouse had only
   * started to open does not open, since `canShow()` finds no box.
   */
  describe("and the frame removed", () => {
    let errors: string[] = []
    const collect = (event: ErrorEvent) => {
      errors.push(event.message)
      event.preventDefault()
    }

    beforeEach(() => {
      errors = []
      window.addEventListener("error", collect)
    })

    afterEach(() => {
      window.removeEventListener("error", collect)
    })

    async function inFrame() {
      mount(`<div id="block">
        <p>Datastar keeps <lt-term><a ${attr(SIGNAL.word)} id="word">signals</a></lt-term> in the browser.</p>
        ${GLOSSARY}
      </div>`)
      const into = await frameDocument()
      into.body.append($("block"))
      await paint()
      const find = (id: string) => into.getElementById(id) as HTMLElement
      return {
        frame: into.defaultView?.frameElement as HTMLIFrameElement,
        find,
      }
    }

    it("throws nothing when a pinned card's frame is removed", async (context) => {
      if (!(await keepsComponents())) return context.skip()
      const { frame, find } = await inFrame()
      find("word").click()
      await paint()
      expect(find("term-signal").matches(":popover-open")).toBe(true)

      frame.remove()
      await rest(500)

      expect(errors).toEqual([])
    })

    it("throws nothing when the card the mouse left closes after its frame is removed", async (context) => {
      if (!(await keepsComponents())) return context.skip()
      const { frame, find } = await inFrame()
      pointer("pointerenter", find("word"), "mouse")
      await rest(500)
      expect(find("term-signal").matches(":popover-open")).toBe(true)

      pointer("pointerleave", find("word"), "mouse")
      frame.remove()
      await rest(500)

      expect(errors).toEqual([])
    })
  })
})
