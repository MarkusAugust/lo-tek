/// <reference path="../../../types/css.d.ts" />

import { describe, expect, it } from "vitest"
import { server } from "vitest/browser"

import { morph } from "../../../testing/update"
import { defineLtField } from "./lt-field"

// What a page with lotek.css has, as far as the fault goes: the tokens, with
// `:root:has(.lt-theme-control…:checked)`, the tabs, with
// `:has(> [id][hidden], …)`, and the label, with `[disabled]` in `:has()`.
import "../../../tokens/tokens.css"
import "../../css/label/label.css"
import "../../css/input/input.css"
import "../../css/help-text/help-text.css"
import "../../css/error-text/error-text.css"
import "../tabs/tabs.css"
import "./field.css"

/*
 * That registering many fields takes time in proportion to their number.
 *
 * Each field wrote an id on its help text, and `disabled` on its control
 * when the host had it, and then read the help text's computed style to see
 * whether it was shown. In Chromium an attribute named in a `:has()`
 * argument, with `:root:has()` in the tokens, makes such a write a restyle
 * of the whole document, which the next field's read paid: n fields cost n
 * restyles of n fields. 1000 fields took 120 ms and 4000 took 2 s.
 *
 * The fields are in the page before the element is registered, as when
 * `defineLt()` runs after the server's HTML, and the time runs until the
 * wiring is done. Four times the fields may take at most eight times as
 * long: linear is four, quadratic sixteen. The ratio, not the time, so a
 * slow machine does not fail it, and the best of three rounds. The same
 * for a server update of the whole form that changes one field, which
 * takes away the ids every field wrote, so every field wires itself again:
 * 1000 fields took half a second for one changed field. In Chromium
 * only: WebKit grows a little faster than linear here for another reason,
 * and Firefox takes seconds to put 4000 fields in the page.
 */
let tags = 0

const fields = (tag: string, n: number, host: string) =>
  Array.from(
    { length: n },
    (_, i) =>
      `<${tag}${host}><label class="lt-label" for="${tag}-${i}">Amount ${i}</label><input class="lt-input" id="${tag}-${i}" name="a${i}"><p class="lt-help-text">In EB, without cents.</p><p class="lt-error-text" hidden>Enter an amount.</p></${tag}>`,
  ).join("")

const frames = () =>
  new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  )

async function best(n: number, host: string): Promise<number> {
  let fastest = Number.POSITIVE_INFINITY
  for (let round = 0; round < 3; round++) {
    const tag = `growth-field-${++tags}`
    const form = document.createElement("form")
    form.innerHTML = fields(tag, n, host)
    document.body.append(form)
    await frames()
    const start = performance.now()
    defineLtField(tag)
    // Until the wiring is done, also when it is done after the registration.
    await Promise.resolve()
    fastest = Math.min(fastest, performance.now() - start)
    const last = form.querySelector(`#${tag}-${n - 1}`)
    expect(last?.getAttribute("aria-describedby"), "not wired").toBeTruthy()
    form.remove()
  }
  return fastest
}

describe.skipIf(server.browser !== "chromium")(
  "lt-field with a help text, many at once",
  () => {
    for (const [name, host] of [
      ["", ""],
      [", disabled", " disabled"],
    ])
      it(`registers in time that grows with the number of fields${name}`, async () => {
        const small = await best(1000, host)
        const large = await best(4000, host)
        console.log(
          `register 1000 fields${name}: ${small.toFixed(1)} ms, 4000: ${large.toFixed(1)} ms, ratio ${(large / small).toFixed(1)}`,
        )
        expect(large / small).toBeLessThan(8)
      }, 120_000)

    it("wires a form again in time that grows with its fields, after an update of one", async () => {
      const update = async (n: number) => {
        let fastest = Number.POSITIVE_INFINITY
        for (let round = 0; round < 3; round++) {
          const tag = `growth-field-${++tags}`
          defineLtField(tag)
          const html = (changed: string) =>
            `<form id="${tag}-form">${fields(tag, n, "").replace("Amount 0<", `Amount 0${changed}<`)}</form>`
          const holder = document.createElement("div")
          holder.innerHTML = html("")
          document.body.append(holder)
          await frames()
          const form = document.getElementById(`${tag}-form`) as HTMLElement
          const start = performance.now()
          // The server's form, with one label changed and without the ids the
          // fields wrote on their texts.
          morph(form, html(" (EB)"))
          await new Promise((resolve) => setTimeout(resolve, 0))
          fastest = Math.min(fastest, performance.now() - start)
          const last = form.querySelector(`#${tag}-${n - 1}`)
          expect(
            last?.getAttribute("aria-describedby"),
            "not wired",
          ).toBeTruthy()
          holder.remove()
        }
        return fastest
      }
      const small = await update(1000)
      const large = await update(4000)
      console.log(
        `update one of 1000 fields: ${small.toFixed(1)} ms, of 4000: ${large.toFixed(1)} ms, ratio ${(large / small).toFixed(1)}`,
      )
      expect(large / small).toBeLessThan(8)
    }, 120_000)
  },
)
