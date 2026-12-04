/// <reference path="../../../types/css.d.ts" />

import { beforeEach, describe, expect, it } from "vitest"

import {
  expectNoAccessibilityViolations,
  mount,
  waitForPaint,
} from "../../../testing/a11y"
import { paragraph } from "./paragraph"

import "../../../tokens/tokens.css"
import "../table/table.css"
import "./paragraph.css"

describe("lt-paragraph", () => {
  beforeEach(() => {
    mount(`
      <p class="lt-paragraph" data-variant="lead" id="lead">
        Everything a runner's policy covers, and everything it does not.
      </p>
      <p class="lt-paragraph" id="body">
        The premium is drawn on the first of every month. A claim must be filed within 30 days.
      </p>
      <p class="lt-paragraph" id="second">Next paragraph.</p>
    `)
  })

  it("keeps the line length down", () => {
    const style = getComputedStyle(document.getElementById("body") as Element)

    // 70ch. Longer lines make it hard to find the start of the next line.
    expect(style.maxInlineSize).not.toBe("none")
  })

  it("tells the lead apart from the body text", () => {
    const lead = getComputedStyle(document.getElementById("lead") as Element)
    const body = getComputedStyle(document.getElementById("body") as Element)

    expect(lead.fontSize).not.toBe(body.fontSize)
    expect(lead.color).not.toBe(body.color)
  })

  it("adds space between consecutive paragraphs", () => {
    const second = getComputedStyle(
      document.getElementById("second") as Element,
    )

    expect(second.marginBlockStart).not.toBe("0px")
  })

  it("sets the attributes from the builder function", () => {
    expect(paragraph()).toEqual({ class: "lt-paragraph" })
    expect(paragraph({ size: "large", variant: "lead" })).toEqual({
      class: "lt-paragraph",
      "data-size": "large",
      "data-variant": "lead",
    })
  })

  it("has no accessibility violations", async () => {
    await waitForPaint()
    await expectNoAccessibilityViolations()
  })
})

describe("lt-paragraph, muted", () => {
  const css = (id: string) =>
    getComputedStyle(document.getElementById(id) as Element)

  it("mutes the text and leaves the size to data-size", () => {
    mount(`
      <p class="lt-paragraph" id="body">Job 222-0481</p>
      <p class="lt-paragraph" data-variant="muted" id="muted">Ordered 4 March</p>
      <p class="lt-paragraph" data-variant="muted" data-size="small" id="small">Ordered 4 March</p>
      <p class="lt-paragraph" data-size="small" id="only-small">Ordered 4 March</p>
    `)

    expect(css("muted").color).not.toBe(css("body").color)
    expect(css("muted").fontSize).toBe(css("body").fontSize)
    expect(css("small").color).toBe(css("muted").color)
    expect(css("small").fontSize).toBe(css("only-small").fontSize)
    expect(css("small").fontSize).not.toBe(css("body").fontSize)
  })

  it("is as large as the text around it on a <span> and a <time>, and changes no line", () => {
    const cell = (content: string) =>
      `<table class="lt-table" style="font-size: 0.75rem"><tbody><tr><td>Sixpence ${content}</td></tr></tbody></table>`
    mount(`
      <div id="without">${cell("yesterday")}</div>
      <div id="with">${cell('<time class="lt-paragraph" data-variant="muted" id="time">yesterday</time>')}</div>
      <p class="lt-paragraph" data-variant="lead" id="lead">
        Job 222-0481 <span class="lt-paragraph" data-variant="muted" id="span">clean</span>
        <span class="lt-paragraph" data-variant="muted" data-size="small" id="small">4 March</span>
      </p>
    `)

    expect(css("time").fontSize).toBe("12px")
    expect(css("span").fontSize).toBe(css("lead").fontSize)
    expect(css("small").fontSize).toBe("14px")
    const height = (id: string) =>
      (document.getElementById(id) as HTMLElement).getBoundingClientRect()
        .height
    expect(height("with")).toBe(height("without"))
  })

  it("puts no room over a second <span> or <time> in a row", () => {
    mount(`
      <div style="display: flex; gap: 0.5rem">
        <span class="lt-paragraph" data-variant="muted" id="first">4 March</span>
        <time class="lt-paragraph" data-variant="muted" id="second">09:12</time>
      </div>
      <p class="lt-paragraph">The job is open.</p>
      <p class="lt-paragraph" data-variant="muted" id="after">Ordered 4 March</p>
    `)

    expect(css("second").marginBlockStart).toBe("0px")
    expect(css("after").marginBlockStart).not.toBe("0px")
  })

  it("has enough contrast on the page and on a surface", async () => {
    const texts = `
      <p class="lt-paragraph" data-variant="muted" data-size="small">Ordered 4 March</p>
      <time class="lt-paragraph" data-variant="muted" data-size="small">4 March</time>`
    mount(
      ["canvas", "surface", "raised"]
        .map(
          (layer) =>
            `<div style="background: var(--lt-color-neutral-${layer})">${texts}</div>`,
        )
        .join(""),
    )
    await waitForPaint()
    await expectNoAccessibilityViolations()
  })

  it("sets the attributes from the builder function", () => {
    expect(paragraph({ variant: "muted", size: "small" })).toEqual({
      class: "lt-paragraph",
      "data-size": "small",
      "data-variant": "muted",
    })
  })
})
