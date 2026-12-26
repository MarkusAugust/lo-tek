/// <reference path="../../../types/css.d.ts" />

import { beforeEach, describe, expect, it } from "vitest"
import {
  expectNoAccessibilityViolations,
  mount,
  waitForPaint,
} from "../../../testing/a11y"
import { color } from "../../../testing/color"
import { badge } from "./badge"

import "../../../tokens/tokens.css"
import "./badge.css"

function css(id: string) {
  const element = document.getElementById(id)
  if (!(element instanceof HTMLElement)) {
    throw new Error(`Missing element #${id}`)
  }

  return getComputedStyle(element)
}

describe("lt-badge", () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <span id="default" class="lt-badge">Archived</span>
      <span id="info" class="lt-badge" data-color="info">New</span>
      <span id="success" class="lt-badge" data-color="success">Active</span>
      <span id="warning" class="lt-badge" data-color="warning">Warning</span>
      <span id="danger" class="lt-badge" data-color="danger">Error</span>
      <span id="neutral" class="lt-badge" data-color="neutral">Inactive</span>
    `
  })

  // A badge in the accent colour on every row of a list is what generated
  // pages are known by. Without a colour it is quiet, and a colour is for
  // what the user must notice.
  it("is neutral without a colour", () => {
    const badge = css("default")
    expect(badge.backgroundColor).toBe(color("--lt-color-neutral-surface"))
    expect(badge.color).toBe(color("--lt-color-neutral-text"))
  })

  it("applies info colors", () => {
    const badge = css("info")
    expect(badge.backgroundColor).toBe(color("--lt-color-accent-surface"))
    expect(badge.color).toBe(color("--lt-color-accent-text"))
  })

  it("sets the attributes from the builder function", () => {
    expect(badge()).toEqual({ class: "lt-badge" })
    expect(badge({ color: "neutral" })).toEqual({ class: "lt-badge" })
    expect(badge({ color: "info" })).toEqual({
      class: "lt-badge",
      "data-color": "info",
    })
    expect(badge.isColor("info")).toBe(true)
  })

  it("applies success colors", () => {
    const badge = css("success")
    expect(badge.backgroundColor).toBe(color("--lt-color-success-surface"))
    expect(badge.color).toBe(color("--lt-color-success-text"))
  })

  it("applies warning colors", () => {
    const badge = css("warning")
    expect(badge.backgroundColor).toBe(color("--lt-color-warning-surface"))
    expect(badge.color).toBe(color("--lt-color-warning-text"))
  })

  it("applies danger colors", () => {
    const badge = css("danger")
    expect(badge.backgroundColor).toBe(color("--lt-color-danger-surface"))
    expect(badge.color).toBe(color("--lt-color-danger-text"))
  })

  it("applies neutral colors", () => {
    const badge = css("neutral")
    expect(badge.backgroundColor).toBe(color("--lt-color-neutral-surface"))
    expect(badge.color).toBe(color("--lt-color-neutral-text"))
  })
})

describe("lt-badge accessibility", () => {
  it("has enough contrast in every colour variant", async () => {
    mount(`
      <span class="lt-badge">In progress</span>
      <span class="lt-badge" data-color="success">Granted</span>
      <span class="lt-badge" data-color="warning">Missing attachment</span>
      <span class="lt-badge" data-color="danger">Rejected</span>
      <span class="lt-badge" data-color="neutral">Archived</span>
      <span class="lt-badge" data-color="info">New</span>
    `)

    await waitForPaint()
    await expectNoAccessibilityViolations()
  })
})
