/// <reference path="../../../types/css.d.ts" />

/*
 * Which code the form sends with the text in the field, when an update or a
 * script writes the code as well as the user.
 *
 * The code belongs to the text in the field. A code written by a script
 * stands with the text in the field until the user acts. A code that the
 * user's own action replaced, written back by an update (idiomorph keeps the
 * text of a field with focus, React writes `defaultValue` again on every
 * render), is the old answer, and the user's stays. A review found both
 * halves broken by a fix that only looked at the text the server sent:
 * "Needle" went with Crowbar's code, and a code a script wrote with its text
 * was lost.
 */

import { createElement as h } from "react"
import { flushSync } from "react-dom"
import { createRoot } from "react-dom/client"
import { beforeAll, describe, expect, it } from "vitest"

import { mount, waitForPaint } from "../../../testing/a11y"
import { replace } from "../../../testing/update"
import { defineLtSuggestion } from "./lt-suggestion"

import "../../../tokens/tokens.css"
import "./suggestion.css"
import "../../css/sr-only/sr-only.css"

const OPTIONS =
  '<li data-value="LDG-117">Crowbar</li><li data-value="LDG-042">Needle</li>'
const form = (text = "", code = "", list = OPTIONS, attrs = "") => `
  <form id="order">
    <lt-suggestion${attrs}>
      <label for="breaker">Breaker</label>
      <input class="lt-input" id="breaker" name="breaker"${text ? ` value="${text}"` : ""}>
      <input type="hidden" class="lt-suggestion__value" name="breaker-code"${code ? ` value="${code}"` : ""}>
      <ul class="lt-suggestion__list">${list}</ul>
      <span class="lt-sr-only" role="status"></span>
    </lt-suggestion>
  </form>`
const sent = () =>
  Object.fromEntries(
    new FormData(document.getElementById("order") as HTMLFormElement),
  )
const settle = async () => {
  await waitForPaint()
  await waitForPaint()
}
const field = () => document.getElementById("breaker") as HTMLInputElement
const hidden = () =>
  document.querySelector(".lt-suggestion__value") as HTMLInputElement
const type = (text: string) => {
  field().value = text
  field().dispatchEvent(new Event("input", { bubbles: true }))
}
const pick = (n: number) =>
  (document.querySelectorAll("li")[n] as HTMLElement).click()
const reset = async () => {
  ;(document.getElementById("order") as HTMLFormElement).reset()
  await new Promise((r) => setTimeout(r, 20))
  await settle()
}

describe("lt-suggestion and a code written by someone else", () => {
  beforeAll(() => defineLtSuggestion())

  it("a new choice, then React writes the server's old code again", async () => {
    mount(form("Crowbar", "LDG-117"))
    await settle()
    field().focus()
    pick(1)
    await settle()
    expect(sent()).toEqual({ breaker: "Needle", "breaker-code": "LDG-042" })
    hidden().setAttribute("value", "LDG-117") // React's defaultValue
    await settle()
    expect(sent()).toEqual({ breaker: "Needle", "breaker-code": "LDG-042" })
  })

  it("choose, type past, choose again, then idiomorph sends the old pair", async () => {
    mount(form("Crowbar", "LDG-117"))
    await settle()
    field().focus()
    pick(0)
    await settle()
    type("Crowbarx")
    await settle()
    field().focus()
    type("Ne")
    await settle()
    pick(1)
    await settle()
    expect(sent()).toEqual({ breaker: "Needle", "breaker-code": "LDG-042" })
    replace("idiomorph", "order", form("Crowbar", "LDG-117"))
    await settle()
    expect(sent()).toEqual({ breaker: "Needle", "breaker-code": "LDG-042" })
  })

  it("React re-renders a form whose defaultValue pair is stale, after a new choice", async () => {
    const surface = mount("")
    const App = ({ n }: { n: number }) =>
      h("form", { id: "order", "data-n": n }, [
        h("lt-suggestion", { key: "s" }, [
          h("label", { key: "l", htmlFor: "breaker" }, "Breaker"),
          h("input", {
            key: "t",
            className: "lt-input",
            id: "breaker",
            name: "breaker",
            defaultValue: "Crowbar",
          }),
          h("input", {
            key: "c",
            type: "hidden",
            className: "lt-suggestion__value",
            name: "breaker-code",
            defaultValue: "LDG-117",
          }),
          h("ul", { key: "u", className: "lt-suggestion__list" }, [
            h("li", { key: "a", "data-value": "LDG-117" }, "Crowbar"),
            h("li", { key: "b", "data-value": "LDG-042" }, "Needle"),
          ]),
          h("span", { key: "st", className: "lt-sr-only", role: "status" }),
        ]),
      ])
    const root = createRoot(surface)
    flushSync(() => root.render(h(App, { n: 0 })))
    await settle()
    field().focus()
    pick(1)
    await settle()
    expect(sent()).toEqual({ breaker: "Needle", "breaker-code": "LDG-042" })
    // Another field in the same component changes state: React renders again.
    flushSync(() => root.render(h(App, { n: 1 })))
    await settle()
    const afterRender = sent()
    root.unmount()
    expect(afterRender).toEqual({
      breaker: "Needle",
      "breaker-code": "LDG-042",
    })
  })

  it("Datastar data-bind writes text and code as properties, list empty", async () => {
    mount(form("", "", "", " prefiltered"))
    await settle()
    field().value = "Crowbar"
    hidden().value = "LDG-117"
    await settle()
    expect(sent()).toEqual({ breaker: "Crowbar", "breaker-code": "LDG-117" })
  })

  it("the code arrives before the text, in two updates", async () => {
    mount(form("", "", "", " prefiltered"))
    await settle()
    field().focus()
    type("Crow")
    await settle()
    hidden().value = "LDG-117"
    await settle()
    field().value = "Crowbar"
    await settle()
    expect(sent()).toEqual({ breaker: "Crowbar", "breaker-code": "LDG-117" })
  })

  it("two options with the same text, the server looks up the second", async () => {
    mount(
      form(
        "",
        "",
        '<li data-value="LDG-042">Needle</li><li data-value="LDG-043">Needle</li>',
      ),
    )
    await settle()
    field().focus()
    type("Needle")
    replace(
      "idiomorph",
      "order",
      form(
        "",
        "LDG-043",
        '<li data-value="LDG-042">Needle</li><li data-value="LDG-043">Needle</li>',
      ),
    )
    await settle()
    expect(sent()).toEqual({ breaker: "Needle", "breaker-code": "LDG-043" })
  })

  it("a reset after the emptying goes back to the server's pair", async () => {
    mount(form("Crowbar", "LDG-117"))
    await settle()
    field().focus()
    pick(1)
    await settle()
    type("Needlex")
    await settle()
    hidden().setAttribute("value", "LDG-117")
    await settle()
    expect(sent()).toEqual({ breaker: "Needlex", "breaker-code": "" })
    await reset()
    expect(sent()).toEqual({ breaker: "Crowbar", "breaker-code": "LDG-117" })
  })

  it("two suggestions on one page keep their own codes", async () => {
    mount(
      form("Crowbar", "LDG-117") +
        form("Needle", "LDG-042")
          .replace('id="order"', 'id="order2"')
          .replace('id="breaker"', 'id="breaker2"')
          .replace('for="breaker"', 'for="breaker2"'),
    )
    await settle()
    const f2 = document.getElementById("breaker2") as HTMLInputElement
    f2.value = "Needlex"
    f2.dispatchEvent(new Event("input", { bubbles: true }))
    const h2 = document.querySelectorAll(".lt-suggestion__value")[1]
    h2.setAttribute("value", "LDG-042")
    await settle()
    expect(sent()).toEqual({ breaker: "Crowbar", "breaker-code": "LDG-117" })
    expect(
      Object.fromEntries(
        new FormData(document.getElementById("order2") as HTMLFormElement),
      ),
    ).toEqual({ breaker: "Needlex", "breaker-code": "" })
  })

  it("autofill writes a whole name without a choice", async () => {
    mount(form())
    await settle()
    type("Crowbar") // autofill dispatches input
    await settle()
    field().blur()
    await settle()
    // No code: the user did not choose.
    expect(sent()).toEqual({ breaker: "Crowbar", "breaker-code": "" })
  })
})
