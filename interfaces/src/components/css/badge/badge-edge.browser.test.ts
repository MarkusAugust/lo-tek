import { afterEach, describe, expect, it } from "vitest"

import { mount } from "../../../testing/a11y"

import "../../../tokens/tokens.css"
import "./badge.css"
import "../alert/alert.css"
import "../card/card.css"
import "../table/table.css"

/*
 * A badge without a colour is the neutral surface, which is also the colour
 * of a table's stripe, a filled card and an alert without a colour. On those
 * it would be bold text with nothing round it, so it has an edge of 1px
 * (the owner, 2026-12-26). A badge with a colour has none, and the edge
 * takes no room, so every badge is as high as before.
 */
const style = (id: string) =>
  getComputedStyle(document.getElementById(id) as Element)

const markup = `
  <table class="lt-table" data-variant="striped"><tbody>
    <tr><td>LR-2079-0110</td></tr>
    <tr id="stripe"><td><span class="lt-badge" id="in-stripe">Archived</span></td></tr>
  </tbody></table>
  <div class="lt-card" data-variant="filled" id="card"><span class="lt-badge" data-color="neutral" id="in-card">Archived</span></div>
  <div class="lt-alert" id="alert"><p>Relay 14 <span class="lt-badge" id="in-alert">Archived</span></p></div>
  <span class="lt-badge" data-color="danger" id="danger">Overdue</span>
  <span id="edge" style="color: var(--lt-color-neutral-border-subtle)">p</span>`

describe("a badge without a colour", () => {
  afterEach(() => document.documentElement.removeAttribute("data-theme"))

  for (const theme of ["light", "dark"])
    it(`has an edge that differs from the surface it is on, in the ${theme} theme`, () => {
      document.documentElement.setAttribute("data-theme", theme)
      mount(markup)
      for (const [badge, surface] of [
        ["in-stripe", "stripe"],
        ["in-card", "card"],
        ["in-alert", "alert"],
      ]) {
        expect(style(badge).backgroundColor).toBe(
          style(surface).backgroundColor,
        )
        expect(style(badge).boxShadow).toContain(style("edge").color)
        expect(style(badge).boxShadow).toContain("inset")
        expect(style("edge").color).not.toBe(style(surface).backgroundColor)
      }
    })

  // An empty or misspelt colour still gets the neutral surface from
  // `.lt-badge`, so it needs the edge too. `lotek check` reports the value,
  // but the badge must not lose its outline until it is put right.
  it("has the edge also with an empty or unknown colour", () => {
    mount(`
      <div class="lt-alert"><p>
        <span class="lt-badge" data-color="" id="empty">Archived</span>
        <span class="lt-badge" data-color="blue" id="unknown">Archived</span>
        <span class="lt-badge" id="none">Archived</span>
      </p></div>`)
    for (const id of ["empty", "unknown"]) {
      expect(style(id).backgroundColor).toBe(style("none").backgroundColor)
      expect(style(id).boxShadow).toBe(style("none").boxShadow)
    }
  })

  it("takes no room with its edge, and a badge with a colour has none", () => {
    mount(markup)
    expect(style("danger").boxShadow).toBe("none")
    expect(style("in-alert").borderTopWidth).toBe("0px")
    expect(document.getElementById("in-alert")?.offsetHeight).toBe(
      document.getElementById("danger")?.offsetHeight,
    )
  })
})
