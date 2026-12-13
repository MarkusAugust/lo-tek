/// <reference path="../../../types/css.d.ts" />

/*
 * Which code the form sends with the text in the field, when an update or a
 * script writes the code as well as the user. An open problem, for the owner
 * to decide (h4-7).
 *
 * The component takes any code it did not write as the server's word for the
 * text in the field. So an update that writes an old code back after the
 * user has typed past a choice, or chosen another option, pairs the old code
 * with the user's text: idiomorph with `ignoreActiveValue` keeps the text of
 * a field with focus, Datastar keeps a text whose `value` it sent before, and
 * React writes `defaultValue` again on every render. Three fixes were tried,
 * and each broke a case the one before held: a script that writes the code
 * before its text, a server that looks up a name the user typed, two options
 * with one name. The cases are all here. Those marked `it.fails` are wrong
 * today, and the others must stay as they are.
 */

import { createElement as h, useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { createRoot } from "react-dom/client"
import { beforeAll, describe, expect, it } from "vitest"

type Datastar = { mergePatch(patch: Record<string, unknown>): void }
// By address, as a page loads it. The bundle has no types to import it by.
const BUNDLE = "/src/testing/datastar/datastar-v1.0.4.js"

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

const later = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms))

describe("lt-suggestion and a code written by someone else", () => {
  let datastar: Datastar
  beforeAll(async () => {
    defineLtSuggestion()
    datastar = (await import(/* @vite-ignore */ BUNDLE)) as Datastar
  })

  it.fails("a new choice, then React writes the server's old code again", async () => {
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

  it.fails("choose, type past, choose again, then idiomorph sends the old pair", async () => {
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

  it.fails("React re-renders a form whose defaultValue pair is stale, after a new choice", async () => {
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

  it.fails("a reset after the emptying goes back to the server's pair", async () => {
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

  it.fails("two suggestions on one page keep their own codes", async () => {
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

  it("a choice, then the server's code and, in another update, its text", async () => {
    mount(form("Crowbar", "LDG-117"))
    await settle()
    field().focus()
    pick(1)
    await settle()
    hidden().value = "LDG-117"
    await settle()
    field().value = "Crowbar"
    await settle()
    expect(sent()).toEqual({ breaker: "Crowbar", "breaker-code": "LDG-117" })
  })

  it("the user types the server's text again, and React writes its code", async () => {
    mount(form("Crowbar", "LDG-117"))
    await settle()
    field().focus()
    type("Crowbarx")
    await settle()
    type("Crowbar")
    await settle()
    hidden().setAttribute("value", "LDG-117")
    await settle()
    expect(sent()).toEqual({ breaker: "Crowbar", "breaker-code": "LDG-117" })
  })

  it("the server looks up a name the user typed, through Datastar's signals", async () => {
    mount(`<div data-signals="{breaker: 'Needle', code: 'LDG-042'}">
      <form id="order"><lt-suggestion>
        <label for="breaker">Breaker</label>
        <input class="lt-input" id="breaker" name="breaker" data-bind:breaker>
        <input type="hidden" class="lt-suggestion__value" name="breaker-code" data-bind:code>
        <ul class="lt-suggestion__list">${OPTIONS}</ul>
        <span class="lt-sr-only" role="status"></span>
      </lt-suggestion></form></div>`)
    await later()
    field().focus()
    pick(0)
    await later()
    type("Needle")
    await later()
    expect(sent()).toEqual({ breaker: "Needle", "breaker-code": "" })
    datastar.mergePatch({ code: "LDG-042" })
    await later()
    await settle()
    expect(sent()).toEqual({ breaker: "Needle", "breaker-code": "LDG-042" })
  })

  /*
   * The React code on the page, "Text and code": the text and the code in
   * state, the code from `suggestion-select`, and emptied when the text
   * changes. Without the emptying, React's `value` put the old code back
   * when the user typed past a choice, and the form sent "Needlex" with the
   * code for Needle.
   */
  function pageApp(rerender: { now: (n: number) => void }) {
    return function BreakerOrder() {
      const [breaker, setBreaker] = useState("Crowbar")
      const [code, setCode] = useState("LDG-117")
      const [n, setN] = useState(0)
      rerender.now = setN
      const ref = useRef<HTMLElement>(null)
      useEffect(() => {
        const element = ref.current
        if (!element) return
        const chosen = (e: Event) =>
          setCode((e as CustomEvent<{ value: string }>).detail.value)
        element.addEventListener("suggestion-select", chosen)
        return () => element.removeEventListener("suggestion-select", chosen)
      }, [])
      return h("form", { id: "order", "data-n": n }, [
        h("lt-suggestion", { key: "s", ref }, [
          h("label", { key: "l", htmlFor: "breaker" }, "Breaker"),
          h("input", {
            key: "t",
            className: "lt-input",
            id: "breaker",
            name: "breaker",
            value: breaker,
            onChange: (e: { target: HTMLInputElement }) => {
              setBreaker(e.target.value)
              setCode("")
            },
          }),
          h("input", {
            key: "c",
            type: "hidden",
            className: "lt-suggestion__value",
            name: "breaker-code",
            value: code,
          }),
          h("ul", { key: "u", className: "lt-suggestion__list" }, [
            h("li", { key: "a", "data-value": "LDG-117" }, "Crowbar"),
            h("li", { key: "b", "data-value": "LDG-042" }, "Needle"),
          ]),
          h("span", { key: "st", className: "lt-sr-only", role: "status" }),
        ]),
      ])
    }
  }

  /** Types as a user does, past React's own record of the value. */
  const typeInReact = (text: string) => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set?.call(field(), text)
    field().dispatchEvent(new Event("input", { bubbles: true }))
  }

  async function inReact(
    steps: (rerender: () => Promise<void>) => Promise<void>,
  ) {
    const surface = mount("")
    const rerender = { now: (_: number) => {} }
    let n = 0
    const root = createRoot(surface)
    flushSync(() => root.render(h(pageApp(rerender))))
    await settle()
    try {
      await steps(async () => {
        flushSync(() => rerender.now(++n))
        await settle()
      })
    } finally {
      root.unmount()
    }
  }

  it("React as the page shows it: a choice stays through a render", async () => {
    await inReact(async (rerender) => {
      field().focus()
      pick(1)
      await settle()
      expect(sent()).toEqual({ breaker: "Needle", "breaker-code": "LDG-042" })
      await rerender()
      expect(sent()).toEqual({ breaker: "Needle", "breaker-code": "LDG-042" })
    })
  })

  it("React as the page shows it: typing past a choice empties the code", async () => {
    await inReact(async (rerender) => {
      field().focus()
      pick(1)
      await settle()
      typeInReact("Needlex")
      await settle()
      expect(sent()).toEqual({ breaker: "Needlex", "breaker-code": "" })
      await rerender()
      expect(sent()).toEqual({ breaker: "Needlex", "breaker-code": "" })
      field().blur()
      await settle()
      expect(sent()).toEqual({ breaker: "Needlex", "breaker-code": "" })
    })
  })

  it("React as the page shows it: the server's pair, typed past, then a new choice", async () => {
    await inReact(async (rerender) => {
      field().focus()
      typeInReact("Crowbarx")
      await settle()
      expect(sent()).toEqual({ breaker: "Crowbarx", "breaker-code": "" })
      typeInReact("Ne")
      await settle()
      pick(1)
      await settle()
      await rerender()
      expect(sent()).toEqual({ breaker: "Needle", "breaker-code": "LDG-042" })
    })
  })
})
