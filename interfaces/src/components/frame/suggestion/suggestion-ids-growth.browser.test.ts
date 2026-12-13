/// <reference path="../../../types/css.d.ts" />

import { describe, expect, it } from "vitest"
import { server } from "vitest/browser"

import { waitForPaint } from "../../../testing/a11y"
import { defineLtSuggestion } from "./lt-suggestion"

import "../../../tokens/tokens.css"
import "./suggestion.css"

/*
 * That the check for an id two elements share does not walk the page.
 *
 * Each field looks for every id of its own on the page when it has settled.
 * Found with `[id="…"]`, Firefox went through every element in the document
 * for each one, and 50 fields with 300 options each took 1.8 seconds to
 * register and settle, against 0.08 without the check. The cost grew with
 * the square of the page. Four times the fields may take at most eight times
 * as long here: linear is four, quadratic sixteen. The best of three rounds,
 * and in Firefox only, where the lookup was slow.
 */
let tags = 0

const fields = (tag: string, n: number, options: number) =>
  Array.from(
    { length: n },
    (_, i) =>
      `<${tag}><label for="${tag}-${i}">Breaker ${i}</label><input id="${tag}-${i}" name="b${i}"><ul class="lt-suggestion__list">${Array.from(
        { length: options },
        (_, j) => `<li>Breaker ${i}-${j}</li>`,
      ).join("")}</ul><span role="status"></span></${tag}>`,
  ).join("")

async function best(n: number): Promise<number> {
  let fastest = Number.POSITIVE_INFINITY
  for (let round = 0; round < 3; round++) {
    const tag = `ids-suggestion-${++tags}`
    const holder = document.createElement("div")
    holder.innerHTML = fields(tag, n, 300)
    document.body.append(holder)
    await waitForPaint()
    const start = performance.now()
    defineLtSuggestion(tag)
    // Two frames and a little: the check runs when the page has settled.
    await waitForPaint()
    await waitForPaint()
    await new Promise((resolve) => setTimeout(resolve, 0))
    fastest = Math.min(fastest, performance.now() - start)
    holder.remove()
  }
  return fastest
}

describe.skipIf(server.browser !== "firefox")(
  "lt-suggestion on a page with many options",
  () => {
    it("checks its ids in time that grows with the page", async () => {
      const small = await best(10)
      const large = await best(40)
      console.log(
        `10 fields of 300 options: ${small.toFixed(1)} ms, 40: ${large.toFixed(1)} ms, ratio ${(large / small).toFixed(1)}`,
      )
      expect(large / small).toBeLessThan(8)
    }, 120_000)
  },
)
