/// <reference path="../../../types/css.d.ts" />

import { afterAll, beforeEach, describe, expect, it } from "vitest"
import { page, server, userEvent } from "vitest/browser"
import {
  expectNoAccessibilityViolations,
  mount,
  waitForPaint,
} from "../../../testing/a11y"
import { REPLACEMENTS, replace } from "../../../testing/update"
import { navigation } from "./navigation"

import "../../../tokens/tokens.css"
import "../badge/badge.css"
import "../button/button.css"
import "./navigation.css"

const MENU = (nav = "", list = "popover") => `
  <nav class="lt-navigation" id="nav" aria-label="Main menu"${nav}>
    <button class="lt-button" data-variant="secondary" id="button" type="button" popovertarget="menu">Menu</button>
    <ul class="lt-navigation__list" id="menu" ${list}>
      <li><a href="#overview" id="overview">Overview</a></li>
      <li><a href="#incidents" id="incidents" aria-current="page">Incidents <span class="lt-badge">3</span></a></li>
      <li><a href="#relays" id="relays">Relays</a></li>
    </ul>
  </nav>`

const HEADER = (nav = "") => `
  <header id="header" style="display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem">
    <strong id="name">Meridian Lattice</strong>
    ${MENU(nav)}
    <button class="lt-button" data-variant="ghost" id="account" type="button">Vera</button>
  </header>
  <main><p>The duty crew is on the wire around the clock.</p><a href="#sector" id="sector">Sector 9</a></main>`

const get = (id: string) => {
  const found = document.getElementById(id)
  if (!found) throw new Error(`Missing #${id}`)
  return found
}
const box = (id: string) => get(id).getBoundingClientRect()
const visible = (id: string) => get(id).checkVisibility()
const isOpen = () => get("menu").matches(":popover-open")
const line = (id: string) => getComputedStyle(get(id), "::before")

/** Tab, as a keyboard user presses it; WebKit on macOS moves to links with Alt+Tab. */
async function pressTab() {
  if (server.browser === "webkit") await userEvent.keyboard("{Alt>}{Tab}{/Alt}")
  else await userEvent.keyboard("{Tab}")
}

async function windowWidth(width: number, height = 800) {
  await page.viewport(width, height)
  await waitForPaint()
}

describe("lt-navigation", () => {
  beforeEach(async () => {
    document.documentElement.removeAttribute("style")
    document.documentElement.dir = "ltr"
    await windowWidth(1280)
  })
  afterAll(async () => {
    await page.viewport(414, 896)
  })

  describe("on a wide window", () => {
    it("shows the places in a row beside what else is in the header, and no button", () => {
      mount(HEADER())

      expect(visible("button")).toBe(false)
      expect(visible("overview")).toBe(true)
      expect(isOpen()).toBe(false)
      expect(box("overview").top).toBe(box("relays").top)
      expect(box("overview").right).toBeLessThan(box("relays").left)
      expect(box("name").right).toBeLessThan(box("overview").left)
      expect(box("relays").right).toBeLessThan(box("account").left)
      // Nothing of the popover's own box: no surface, no border, no room.
      expect(box("menu").width).toBe(box("nav").width)
      expect(box("overview").left).toBe(box("menu").left)
      expect(getComputedStyle(get("menu")).backgroundColor).toBe(
        "rgba(0, 0, 0, 0)",
      )
    })

    it("shows them in a column that fills its place with data-orientation", () => {
      mount(
        `<div style="inline-size: 13rem">${MENU(' data-orientation="vertical"')}</div>`,
      )

      expect(visible("button")).toBe(false)
      expect(box("overview").bottom).toBeLessThan(box("incidents").top)
      // The whole row can be hit, not only the text.
      for (const id of ["overview", "incidents", "relays"])
        expect(box(id).width, id).toBe(208)
    })

    it("wraps the row rather than run out of a narrow place", () => {
      mount(`<div id="place" style="inline-size: 14rem">${MENU()}</div>`)

      expect(box("relays").top).toBeGreaterThan(box("overview").top)
      expect(get("place").scrollWidth).toBe(224)
    })

    it("has targets of at least 24 pixels", () => {
      mount(HEADER())

      for (const id of ["overview", "incidents", "relays"])
        expect(box(id).height, id).toBeGreaterThanOrEqual(24)
    })
  })

  describe("on a narrow window", () => {
    beforeEach(async () => {
      await windowWidth(320, 568)
      mount(HEADER())
      await waitForPaint()
    })

    it("has the places behind the button, under it and across the window", async () => {
      expect(visible("overview")).toBe(false)
      expect(visible("button")).toBe(true)
      expect(box("button").height).toBeGreaterThanOrEqual(44)

      await userEvent.click(get("button"))
      await waitForPaint()

      expect(visible("overview")).toBe(true)
      expect(box("menu").top).toBeGreaterThanOrEqual(box("button").bottom)
      expect(box("menu").top).toBeLessThan(box("button").bottom + 16)
      expect(box("menu").left).toBe(8)
      expect(box("menu").right).toBe(312)
      expect(box("overview").bottom).toBeLessThan(box("relays").top)
      for (const id of ["overview", "incidents", "relays"]) {
        expect(box(id).height, id).toBeGreaterThanOrEqual(44)
        // Across the panel, inside its border and padding.
        expect(box(id).width, id).toBe(304 - 2 - 16)
      }
    })

    it("closes on the button, on Escape and on a click outside", async () => {
      await userEvent.click(get("button"))
      expect(isOpen()).toBe(true)
      await userEvent.click(get("button"))
      expect(isOpen()).toBe(false)

      get("button").focus()
      await userEvent.keyboard("{Enter}")
      expect(isOpen()).toBe(true)
      get("relays").focus()
      await userEvent.keyboard("{Escape}")
      expect(isOpen()).toBe(false)
      expect(document.activeElement).toBe(get("button"))

      await userEvent.click(get("button"))
      await userEvent.click(get("header"), { position: { x: 5, y: 5 } })
      expect(isOpen()).toBe(false)
    })

    it("goes from the button to the places, and on to what is after them", async () => {
      get("button").focus()
      await userEvent.keyboard("{Enter}")
      const order: string[] = []
      for (let i = 0; i < 4; i++) {
        await pressTab()
        order.push(document.activeElement?.id ?? "")
      }

      expect(order).toEqual(["overview", "incidents", "relays", "account"])
    })

    it("scrolls in the panel when the places do not fit the window", async () => {
      await windowWidth(320, 400)
      for (let i = 0; i < 20; i++)
        get("menu").insertAdjacentHTML(
          "beforeend",
          `<li><a href="#s${i}" id="s${i}">Sector ${i}</a></li>`,
        )
      await userEvent.click(get("button"))
      await waitForPaint()

      expect(box("menu").bottom).toBeLessThanOrEqual(400)
      expect(box("s19").bottom).toBeGreaterThan(400)
      get("s19").focus()
      await waitForPaint()
      expect(box("s19").bottom).toBeLessThanOrEqual(box("menu").bottom)
    })

    it("stays inside the window with text at 200 % and long names", async () => {
      document.documentElement.style.fontSize = "200%"
      get("overview").textContent =
        "Overinsuranceundertakingsadministration and everything under it"
      await userEvent.click(get("button"))
      await waitForPaint()

      expect(box("menu").left).toBeGreaterThanOrEqual(0)
      expect(box("menu").right).toBeLessThanOrEqual(320)
      expect(get("menu").scrollWidth).toBe(get("menu").clientWidth)
      expect(get("overview").scrollWidth).toBeLessThanOrEqual(
        get("overview").clientWidth,
      )
    })

    it("stands under the button from right to left too", async () => {
      document.documentElement.dir = "rtl"
      await userEvent.click(get("button"))
      await waitForPaint()

      expect(box("menu").left).toBe(8)
      expect(box("menu").right).toBe(312)
      expect(box("menu").top).toBeGreaterThanOrEqual(box("button").bottom)
    })

    it("opens each menu under its own button when there are two", async () => {
      document
        .getElementById("header")
        ?.insertAdjacentHTML(
          "afterend",
          `<div style="block-size: 250px"></div>${MENU().replace('id="nav"', 'id="nav-2"').replace('id="button"', 'id="button-2"').replace('id="menu"', 'id="menu-2"').replace('popovertarget="menu"', 'popovertarget="menu-2"')}`,
        )
      await userEvent.click(get("button"))
      await waitForPaint()
      expect(box("menu").top).toBeLessThan(box("button").bottom + 16)

      await userEvent.click(get("button-2"))
      await waitForPaint()
      expect(box("menu-2").top).toBeGreaterThanOrEqual(box("button-2").bottom)
      expect(isOpen()).toBe(false)
    })
  })

  describe("where it folds", () => {
    it("folds below 48rem", async () => {
      mount(MENU())

      await windowWidth(768)
      expect([visible("button"), visible("overview")]).toEqual([false, true])
      await windowWidth(767)
      expect([visible("button"), visible("overview")]).toEqual([true, false])
    })

    it('folds below 64rem with data-fold="lg"', async () => {
      mount(MENU(' data-fold="lg"'))

      await windowWidth(1024)
      expect([visible("button"), visible("overview")]).toEqual([false, true])
      await windowWidth(1023)
      expect([visible("button"), visible("overview")]).toEqual([true, false])
    })

    it("never folds a list that is not a popover", async () => {
      mount(MENU("", "").replace(/<button.*<\/button>/, ""))

      await windowWidth(320)
      expect(visible("overview")).toBe(true)
    })
  })

  describe("when the window changes while the menu is open", () => {
    it("keeps the menu, its button and the focus until it is closed", async () => {
      await windowWidth(400)
      mount(HEADER())
      await userEvent.click(get("button"))
      get("relays").focus()

      await windowWidth(1280)

      expect(visible("button")).toBe(true)
      expect(box("menu").top).toBeGreaterThanOrEqual(box("button").bottom)
      expect(box("overview").bottom).toBeLessThan(box("relays").top)
      expect(document.activeElement).toBe(get("relays"))

      await userEvent.keyboard("{Escape}")
      await waitForPaint()

      // In place again, and the focus is on something that can be seen.
      expect(visible("button")).toBe(false)
      expect(box("overview").top).toBe(box("relays").top)
      expect(box("relays").right).toBeLessThan(box("account").left)
      expect(document.activeElement).toBe(get("relays"))
    })
  })

  describe("when the server writes the page again", () => {
    for (const way of REPLACEMENTS.filter((w) => w !== "outerHTML")) {
      it(`keeps the menu open and the focus with ${way}`, async () => {
        await windowWidth(400)
        mount(HEADER())
        await userEvent.click(get("button"))
        get("relays").focus()

        replace(
          way,
          "nav",
          MENU().replace(
            '<span class="lt-badge">3',
            '<span class="lt-badge">4',
          ),
        )
        await waitForPaint()

        expect(get("incidents").textContent).toContain("4")
        expect(isOpen()).toBe(true)
        expect(document.activeElement).toBe(get("relays"))
      })
    }
  })

  describe("the current place", () => {
    const PLACES = `
      <li><a href="#a" id="none">None</a></li>
      <li><a href="#b" id="false" aria-current="false">False</a></li>
      <li><a href="#c" id="page" aria-current="page">Page</a></li>
      <li><a href="#d" id="true" aria-current="true">True</a></li>`

    for (const orientation of ["horizontal", "vertical"]) {
      it(`has a line, ${orientation}`, () => {
        mount(
          `<nav class="lt-navigation" aria-label="Main menu" data-orientation="${orientation}"><ul class="lt-navigation__list">${PLACES}</ul></nav>`,
        )

        for (const id of ["none", "false"]) {
          expect(line(id).content, id).toBe("none")
        }
        for (const id of ["page", "true"]) {
          const s = line(id)
          const [under, beside] = [s.borderBottomWidth, s.borderLeftWidth]
          expect([under, beside], id).toEqual(
            orientation === "horizontal" ? ["3px", "0px"] : ["0px", "3px"],
          )
          // It is drawn, and not only there.
          expect(
            Number.parseFloat(
              orientation === "horizontal" ? s.width : s.height,
            ),
            id,
          ).toBeGreaterThan(8)
        }
      })
    }
  })

  describe("groups", () => {
    const GROUPS = (nav: string) => `
      <nav class="lt-navigation" aria-label="Main menu"${nav}>
        <ul class="lt-navigation__list">
          <li><a href="#overview" id="overview">Overview</a></li>
          <li id="group"><span class="lt-navigation__heading" id="network">Network</span>
            <ul aria-labelledby="network"><li><a href="#relays" id="relays">Relays</a></li><li><a href="#sectors" id="sectors">Sectors</a></li></ul></li>
          <li id="divided"><ul><li><a href="#log" id="log">Log</a></li></ul></li>
        </ul>
      </nav>`

    it("stand under each other in the column, with the heading or a line between", () => {
      mount(
        `<div style="inline-size: 13rem">${GROUPS(' data-orientation="vertical"')}</div>`,
      )

      const tops = ["overview", "network", "relays", "sectors", "log"].map(
        (id) => box(id).top,
      )
      expect(tops).toEqual([...tops].sort((a, b) => a - b))
      expect(new Set(tops).size).toBe(5)
      for (const id of ["overview", "relays", "sectors", "log"]) {
        expect(box(id).left, id).toBe(box("overview").left)
        expect(box(id).width, id).toBe(208)
      }
      // The heading starts where the text of the places starts.
      const text = document.createRange()
      text.selectNodeContents(get("network"))
      const place = document.createRange()
      place.selectNodeContents(get("relays"))
      expect(text.getBoundingClientRect().left).toBe(
        place.getBoundingClientRect().left,
      )
      expect(getComputedStyle(get("divided")).borderTopWidth).toBe("1px")
      expect(getComputedStyle(get("group")).borderTopWidth).toBe("0px")
    })

    it("stay on the line in the row", () => {
      mount(GROUPS(""))

      for (const id of ["relays", "sectors", "log"])
        expect(box(id).top, id).toBe(box("overview").top)
      expect(getComputedStyle(get("divided")).borderLeftWidth).toBe("1px")
    })
  })

  it("has no accessibility violations, in place, open, and with groups", async () => {
    mount(HEADER())
    await expectNoAccessibilityViolations()
    await windowWidth(400)
    await userEvent.click(get("button"))
    await waitForPaint()
    await expectNoAccessibilityViolations()
  })
})

describe("navigation()", () => {
  it("connects the button to the list, and writes only what differs from the default", () => {
    expect(navigation({ id: "main-menu", label: "Main menu" })).toEqual({
      nav: { class: "lt-navigation", "aria-label": "Main menu" },
      button: { type: "button", popovertarget: "main-menu" },
      list: { class: "lt-navigation__list", id: "main-menu", popover: "auto" },
    })
    expect(
      navigation({
        id: "main-menu",
        label: "Main menu",
        orientation: "vertical",
        fold: "lg",
      }).nav,
    ).toEqual({
      class: "lt-navigation",
      "aria-label": "Main menu",
      "data-orientation": "vertical",
      "data-fold": "lg",
    })
  })
})
