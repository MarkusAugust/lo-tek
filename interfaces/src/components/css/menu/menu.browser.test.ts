/// <reference path="../../../types/css.d.ts" />

import { afterEach, beforeAll, describe, expect, it } from "vitest"
import { userEvent } from "vitest/browser"

import {
  expectNoAccessibilityViolations,
  mount,
  waitForPaint,
} from "../../../testing/a11y"
import { attr } from "../../../testing/markup"
import { defineLtPopover } from "../../frame/popover/lt-popover"
import { popover } from "../../frame/popover/popover"
import { menu } from "./menu"

import "../../../tokens/tokens.css"
import "./menu.css"
// After the menu's, so the panel's own rules come last and must not win.
import "../../frame/popover/popover.css"
import "../button/button.css"
import "../icon/icon.css"
import "../table/table.css"

const BOX = popover({ id: "actions", menu: true })
/** A panel with something else in it. */
const OTHER = popover({ id: "actions" })
const ICON = `<svg class="lt-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" stroke="currentColor" /></svg>`

const ITEMS = `
  <li><button class="lt-button" data-variant="ghost" type="button" id="short">Open</button></li>
  <li><form method="post"><button class="lt-button" data-variant="ghost" id="in-form">${ICON} Charge the late fee for all three nights</button></form></li>
  <li><a class="lt-button" data-variant="ghost" href="#" id="link">Rental history</a></li>
  <li class="lt-menu__group" id="group"><button class="lt-button" data-variant="danger" type="button" id="danger">Write it off</button></li>`

/** The popover, open. */
async function open(items = ITEMS, around = (markup: string) => markup) {
  mount(
    around(`<lt-popover open>
      <button ${attr(BOX.trigger)} class="lt-button" id="trigger">Actions</button>
      <ul ${attr(BOX.panel)}>${items}</ul>
    </lt-popover>`),
  )
  await waitForPaint()
  expect(element("actions").matches(":popover-open")).toBe(true)
}

function element(id: string) {
  const found = document.getElementById(id)
  if (!found) throw new Error(`Missing #${id}`)
  return found
}
const box = (id: string) => element(id).getBoundingClientRect()

function textStart(id: string) {
  const range = document.createRange()
  range.selectNodeContents(element(id))
  return range.getBoundingClientRect().left
}

describe("lt-menu", () => {
  beforeAll(() => defineLtPopover())
  afterEach(() => {
    // The panel is in the top layer, and covers the page for the next test.
    document.body.innerHTML = ""
  })

  it("has items as wide as the panel, so the whole row can be hit", async () => {
    await open()

    const panel = box("actions")
    for (const id of ["short", "in-form", "link", "danger"]) {
      const item = box(id)
      expect(item.width, id).toBeCloseTo(box("in-form").width, 0)
      const atTheEnd = document.elementFromPoint(
        panel.right - 12,
        item.top + item.height / 2,
      )
      expect(atTheEnd?.closest("[id]")?.id, id).toBe(id)
    }
  })

  it("has the texts in one straight line at the start, in either direction", async () => {
    await open()
    for (const id of ["in-form", "link", "danger"])
      expect(textStart(id), id).toBeCloseTo(textStart("short"), 0)

    await open(ITEMS, (markup) => `<div dir="rtl">${markup}</div>`)
    const range = document.createRange()
    const end = (id: string) => {
      range.selectNodeContents(element(id))
      return range.getBoundingClientRect().right
    }
    for (const id of ["in-form", "link", "danger"])
      expect(end(id), id).toBeCloseTo(end("short"), 0)
  })

  it("keeps its room in a table where the buttons have less", async () => {
    await open()
    const alone = box("short").height

    await open(
      ITEMS,
      (markup) =>
        `<table class="lt-table" style="--lt-button-padding: 1px 2px"><tbody><tr><td data-align="end">${markup}</td></tr></tbody></table>`,
    )
    expect(box("trigger").height).toBeLessThan(alone)
    expect(box("short").height).toBe(alone)
    expect(textStart("short")).toBeCloseTo(textStart("link"), 0)
  })

  it("draws a line above a new group, and none above one that comes first", async () => {
    await open()
    expect(getComputedStyle(element("group")).borderBlockStartWidth).toBe("1px")

    await open(
      `<li class="lt-menu__group" id="group"><button class="lt-button" data-variant="ghost" type="button">Open</button></li>`,
    )
    expect(getComputedStyle(element("group")).borderBlockStartWidth).toBe("0px")
  })

  it("shows the danger in the text, and fills the row only under the mouse", async () => {
    await open()
    const rest = getComputedStyle(element("danger"))
    expect(rest.backgroundColor).toBe("rgba(0, 0, 0, 0)")
    expect(rest.color).not.toBe(getComputedStyle(element("short")).color)

    await userEvent.hover(element("danger"))
    await waitForPaint()
    expect(getComputedStyle(element("danger")).backgroundColor).not.toBe(
      "rgba(0, 0, 0, 0)",
    )
  })

  it("marks the current one, and not by colour alone", async () => {
    await open(`
      <li><a class="lt-button" data-variant="ghost" href="#" aria-current="page" id="here">Open jobs</a></li>
      <li><a class="lt-button" data-variant="ghost" href="#" aria-current="false" id="there">Crews</a></li>`)

    const here = getComputedStyle(element("here"))
    const there = getComputedStyle(element("there"))
    expect(here.backgroundColor).not.toBe(there.backgroundColor)
    expect(Number(here.fontWeight)).toBeGreaterThan(Number(there.fontWeight))
    expect(box("here").height).toBe(box("there").height)
  })

  it("leaves a popover with other content alone", async () => {
    mount(`<lt-popover open>
      <button ${attr(BOX.trigger)} class="lt-button">What is the late fee?</button>
      <div ${attr(OTHER.panel)}>EB 100 a night. <button class="lt-button" id="own">Pay</button></div>
    </lt-popover>`)
    await waitForPaint()

    expect(getComputedStyle(element("actions")).padding).toBe("12px")
    expect(box("own").width).toBeLessThan(box("actions").width / 2)
  })

  it("stays closed until it is opened", async () => {
    mount(`<ul class="lt-popover lt-menu" id="closed">${ITEMS}</ul>`)
    expect(getComputedStyle(element("closed")).display).toBe("none")
  })

  it("gives its class alone, and the panel's with it from the popover", () => {
    expect(menu()).toEqual({ class: "lt-menu", role: "list" })
    expect(BOX.panel).toEqual({
      ...OTHER.panel,
      class: "lt-popover lt-menu",
      role: "list",
    })
    expect(BOX.trigger).toEqual(OTHER.trigger)
    expect(menu.group).toBe("lt-menu__group")
  })

  it("has no accessibility violations", async () => {
    await open()
    await expectNoAccessibilityViolations()
  })
})
