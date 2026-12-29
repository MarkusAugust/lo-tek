/// <reference path="./types/css.d.ts" />
/// Without this, Vitest's `CDPSession` is an empty interface. The provider
/// fills it, and here it is Playwright that gives us `send`.
/// <reference types="@vitest/browser-playwright" />

import { afterEach, describe, expect, it } from "vitest"
import { cdp, server } from "vitest/browser"
import { waitForPaint } from "./testing/a11y"
import {
  resetSystemScheme,
  setSystemScheme,
  usedScheme,
} from "./testing/color-scheme"
import tokenSource from "./tokens/tokens.css?inline"

import "./tokens/tokens.css"

/**
 * `data-theme` is a theme boundary, and LO-TEK leaves the host alone.
 *
 * Both came from a component that is embedded in a host page it does not
 * own. It sets `data-theme="light"` on its own root element and expects
 * light colours whatever the machine is set to.
 *
 * Two things failed. `[data-theme="light"]` only declared `color-scheme`,
 * while `[data-theme="dark"]` declared all 90 tokens, so the light theme only
 * worked on `<html>`: a child cannot override a variable it inherits without
 * declaring it again. And `color-scheme: light dark` was on `:root`, so the
 * whole host page got dark scrollbars and form controls in dark mode. A page
 * that follows the system now says so with `data-theme="auto"`.
 *
 * Most of it runs in all three engines, what the machine is set to and paper
 * included, through `setSystemScheme`. On paper Firefox reports a light
 * preference whatever the machine is set to, so a test of paper can only
 * fail in Chromium and WebKit. The block at the end is older and emulates
 * through CDP, which only Chromium has.
 */

const LIGHT = "#0d4e8c"
const DARK = "#99c8ff"
const TOKEN = "--lt-color-accent-text"

/** The value an element actually sees, inheritance included. */
function token(el: Element): string {
  return getComputedStyle(el).getPropertyValue(TOKEN).trim()
}

function get(id: string): HTMLElement {
  const el = document.getElementById(id)
  if (!el) throw new Error(`did not find #${id}`)
  return el
}

function cleanUp() {
  document.documentElement.removeAttribute("data-theme")
  document.body.innerHTML = ""
}

describe("data-theme is a theme boundary in every engine", () => {
  afterEach(cleanUp)

  it("gives light tokens in a div, whatever the machine is set to", () => {
    document.body.innerHTML = `<div data-theme="light"><p id="i">i</p></div>`
    expect(token(get("i"))).toBe(LIGHT)
  })

  it("gives dark tokens in a div, whatever the machine is set to", () => {
    document.body.innerHTML = `<div data-theme="dark"><p id="i">i</p></div>`
    expect(token(get("i"))).toBe(DARK)
  })

  it("lets one theme sit inside another, both ways", () => {
    document.body.innerHTML = `
      <div data-theme="dark">
        <p id="outer">outer</p>
        <div data-theme="light"><p id="inner">inner</p></div>
      </div>
    `
    expect(token(get("outer"))).toBe(DARK)
    expect(token(get("inner"))).toBe(LIGHT)

    document.body.innerHTML = `
      <div data-theme="light">
        <p id="outer">outer</p>
        <div data-theme="dark"><p id="inner">inner</p></div>
      </div>
    `
    expect(token(get("outer"))).toBe(LIGHT)
    expect(token(get("inner"))).toBe(DARK)
  })

  it("sets color-scheme on each theme boundary", () => {
    // Without this, a light field gets a black dropdown under it.
    document.body.innerHTML = `
      <div id="light" data-theme="light"></div>
      <div id="dark" data-theme="dark"></div>
    `
    expect(getComputedStyle(get("light")).colorScheme).toBe("light")
    expect(getComputedStyle(get("dark")).colorScheme).toBe("dark")
  })
})

/**
 * `color-scheme` is set where the page has chosen a theme, and only there.
 *
 * The property tells the browser how to draw its own parts: scrollbars, the
 * calendar of a date field, the list of a `<select>` and the canvas. It is
 * inherited, so a value on the root is the whole document's, also where
 * LO-TEK is only a guest on a page it does not own (0.23.0). A page that
 * follows the system says so with `data-theme="auto"`, and gets `dark` where
 * the tokens are dark and `light` elsewhere, on paper included.
 *
 * What is compared is the scheme the browser draws in (`usedScheme`), since
 * the computed value is only what was written.
 */
describe("color-scheme is set where the page has chosen it, in every engine", () => {
  afterEach(async () => {
    await resetSystemScheme()
    document.getElementById("own-scheme")?.remove()
    document.body.removeAttribute("style")
    cleanUp()
  })

  it('follows the system with data-theme="auto" on <html>, and is light on paper', async () => {
    const html = document.documentElement
    html.setAttribute("data-theme", "auto")
    document.body.innerHTML = `<p id="outside">outside</p>`

    await setSystemScheme("light")
    expect(token(get("outside")), "light").toBe(LIGHT)
    expect(getComputedStyle(html).colorScheme, "light").toBe("light")

    await setSystemScheme("dark")
    expect(token(get("outside")), "dark").toBe(DARK)
    expect(usedScheme(html), "dark").toBe("dark")

    // The tokens are light on paper, and `light dark` was drawn dark there
    // in Chromium and WebKit.
    await setSystemScheme("dark", "print")
    // Firefox reports light on paper by itself; the others keep the dark
    // preference, so there the rule must be what keeps paper light.
    expect(matchMedia("(prefers-color-scheme: dark)").matches).toBe(
      server.browser !== "firefox",
    )
    expect(token(get("outside")), "paper").toBe(LIGHT)
    expect(usedScheme(html), "paper").toBe("light")
  })

  it("sets nothing on a page that has not chosen", async () => {
    document.body.innerHTML = `<p id="outside">outside</p>`
    for (const scheme of ["light", "dark"] as const) {
      await setSystemScheme(scheme)
      expect(
        getComputedStyle(document.documentElement).colorScheme,
        scheme,
      ).toBe("normal")
    }
  })

  it("keeps a stored data-theme against the system", async () => {
    document.body.innerHTML = `<p id="outside">outside</p>`
    const html = document.documentElement

    html.setAttribute("data-theme", "light")
    await setSystemScheme("dark")
    expect(token(get("outside"))).toBe(LIGHT)
    expect(getComputedStyle(html).colorScheme).toBe("light")
    expect(usedScheme(html)).toBe("light")

    html.setAttribute("data-theme", "dark")
    await setSystemScheme("light")
    expect(token(get("outside"))).toBe(DARK)
    expect(getComputedStyle(html).colorScheme).toBe("dark")
    expect(usedScheme(html)).toBe("dark")
  })

  it("lets the page's own color-scheme on :root win", async () => {
    // LO-TEK's rules are in `@layer lotek`, and a rule outside a layer beats them.
    document.documentElement.setAttribute("data-theme", "auto")
    document.head.insertAdjacentHTML(
      "beforeend",
      `<style id="own-scheme">:root { color-scheme: light }</style>`,
    )
    await setSystemScheme("dark")
    expect(getComputedStyle(document.documentElement).colorScheme).toBe("light")
    expect(usedScheme(document.documentElement)).toBe("light")
  })

  it("leaves a host alone when a guest without data-theme is on it", async () => {
    /*
     * The guest's stylesheet is on the host's page, so a rule on `:root`
     * would be the host's: dark scrollbars and form controls, and white text
     * from `CanvasText` on a background the host set to white. With or
     * without `data-lt-boundary`, which may come later than the stylesheet.
     */
    for (const markup of [
      `<div data-lt-boundary><p id="inside">inside</p></div>`,
      `<div><p id="inside">inside</p></div>`,
    ]) {
      document.body.innerHTML = markup
      for (const scheme of ["light", "dark"] as const) {
        await setSystemScheme(scheme)
        const where = `${scheme}, ${markup}`
        expect(
          getComputedStyle(document.documentElement).colorScheme,
          where,
        ).toBe("normal")
        expect(getComputedStyle(get("inside")).colorScheme, where).toBe(
          "normal",
        )
      }
    }
  })

  it('lets data-theme="auto" on a guest change only the guest', async () => {
    document.body.innerHTML = `
      <div data-lt-boundary data-theme="auto"><p id="inside">inside</p></div>
    `
    await setSystemScheme("dark")
    expect(token(get("inside")), "dark").toBe(DARK)
    expect(usedScheme(get("inside")), "dark").toBe("dark")
    expect(getComputedStyle(document.documentElement).colorScheme).toBe(
      "normal",
    )

    await setSystemScheme("light")
    expect(getComputedStyle(get("inside")).colorScheme, "light").toBe("light")

    await setSystemScheme("dark", "print")
    expect(usedScheme(get("inside")), "paper").toBe("light")
  })

  it('gives data-theme="auto" inside a chosen theme the scheme of that theme', async () => {
    // `auto` is not a token block: inside a chosen theme the tokens are that
    // theme's, so the browser's parts must be too.
    document.body.innerHTML = `
      <div data-theme="light"><div data-theme="auto"><p id="light">light</p></div></div>
      <div data-theme="dark"><div data-theme="auto"><p id="dark">dark</p></div></div>
    `
    for (const scheme of ["light", "dark"] as const) {
      await setSystemScheme(scheme)
      expect(usedScheme(get("light")), `in light, ${scheme}`).toBe("light")
      expect(usedScheme(get("dark")), `in dark, ${scheme}`).toBe("dark")
    }
  })

  it('gives data-theme="auto" under the picker\'s choice the scheme of that choice', async () => {
    // The picker's light and dark are on the root, not in an attribute, so
    // an `auto` part asked only about the attribute and followed the system
    // under the picker's tokens.
    for (const [choice, system] of [
      ["light", "dark"],
      ["dark", "light"],
    ] as const) {
      choose(choice)
      document.body.insertAdjacentHTML(
        "beforeend",
        `<div data-theme="auto"><p id="inside">inside</p></div>`,
      )
      await setSystemScheme(system)
      expect(token(get("inside")), choice).toBe(
        choice === "dark" ? DARK : LIGHT,
      )
      expect(usedScheme(get("inside")), choice).toBe(choice)
    }
  })

  it('gives data-theme="auto" the system\'s scheme under the picker\'s "Follow the system"', async () => {
    // Also inside an element with a `color-scheme` of its own: the tokens
    // there follow the system, so the browser's parts must too.
    choose("auto")
    document.body.insertAdjacentHTML(
      "beforeend",
      `<div style="color-scheme: dark"><div data-theme="auto"><p id="inside">inside</p></div></div>`,
    )
    await setSystemScheme("light")
    expect(token(get("inside"))).toBe(LIGHT)
    expect(usedScheme(get("inside"))).toBe("light")
  })

  it('lets the picker\'s choice win over data-theme="auto" on <html>', async () => {
    // The theme pattern writes `auto` on every page, and the buttons must
    // still decide on the page they are on.
    const html = document.documentElement
    for (const [choice, system] of [
      ["light", "dark"],
      ["dark", "light"],
    ] as const) {
      html.setAttribute("data-theme", "auto")
      choose(choice)
      await setSystemScheme(system)
      expect(token(get("outside")), choice).toBe(
        choice === "dark" ? DARK : LIGHT,
      )
      expect(getComputedStyle(html).colorScheme, choice).toBe(choice)
    }
  })

  it('gives data-theme="auto" on an element its own background and text', async () => {
    /*
     * As `light` and `dark` do. A guest that follows the system on a host
     * with a white page had near-white text on white on a dark machine.
     */
    document.body.style.background = "rgb(255, 255, 255)"
    document.body.style.color = "rgb(0, 0, 0)"
    document.body.innerHTML = `
      <div data-lt-boundary data-theme="auto" id="guest">Text</div>
    `
    const guest = get("guest")
    const resolved = (name: string) => {
      const probe = document.createElement("span")
      probe.style.color = `var(${name})`
      guest.append(probe)
      const value = getComputedStyle(probe).color
      probe.remove()
      return value
    }
    for (const scheme of ["light", "dark"] as const) {
      await setSystemScheme(scheme)
      expect(getComputedStyle(guest).backgroundColor, scheme).toBe(
        resolved("--lt-color-neutral-canvas"),
      )
      expect(getComputedStyle(guest).color, scheme).toBe(
        resolved("--lt-color-neutral-text"),
      )
    }
    expect(getComputedStyle(guest).backgroundColor).not.toBe(
      "rgb(255, 255, 255)",
    )
  })

  it("follows the system on a page with a theme picker, also with data-lt-boundary", async () => {
    choose("auto")
    document.body.insertAdjacentHTML(
      "beforeend",
      `<div data-lt-boundary data-theme="light"><p id="inside">inside</p></div>`,
    )
    await setSystemScheme("dark")
    expect(token(get("outside"))).toBe(DARK)
    expect(usedScheme(document.documentElement)).toBe("dark")
    expect(usedScheme(get("inside"))).toBe("light")
  })

  it("is light on paper with the picker, also on a dark machine", async () => {
    choose("auto")
    await setSystemScheme("dark", "print")
    expect(token(get("outside"))).toBe(LIGHT)
    expect(usedScheme(get("outside")), "follow the system").toBe("light")
  })
})

/**
 * Reads one rule block out of the source, as name to value.
 *
 * Throws if the selector is not found. An `indexOf` that returns -1 would
 * otherwise give an empty string, and an assertion that something is *not*
 * there would pass without having read a single line.
 */
function block(selector: string): Map<string, string> {
  // The selector stands alone ("… {") or first in a list ("…,"), since the
  // theme blocks got `.lt-theme-control` as an extra line.
  const start = [`${selector} {`, `${selector},`]
    .map((m) => tokenSource.indexOf(m))
    .filter((i) => i >= 0)
    .sort((a, b) => a - b)[0]
  if (start === undefined)
    throw new Error(`did not find ${selector} in tokens.css`)
  const opened = tokenSource.indexOf("{", start)
  const end = tokenSource.indexOf("\n  }", opened)
  if (end < 0) throw new Error(`found no end to ${selector}`)
  return new Map(
    [...tokenSource.slice(opened, end).matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(
      (m) => [m[1], m[2].trim()],
    ),
  )
}

/**
 * The selectors in a stylesheet with a costly \`:has()\`: one inside the
 * argument of \`:not()\`, \`:is()\` or \`:where()\` whose argument also has a
 * combinator (a space, \`>\`, \`+\` or \`~\`) outside the \`:has()\`, as
 * \`:not(:root:has(.lt-theme-control:checked) *)\`. The \`:has()\` is then on
 * a compound the combinator leads away from, such as the root, and its result
 * reaches every element below it.
 *
 * Why: with an element below the root with \`data-theme="auto"\`, that form
 * made Chromium restyle the whole document on every checkbox toggled, option
 * selected and \`value\` written: 7 to 15 ms on a page of 10,000 elements,
 * against 0.1 to 2 ms (reviews c3d and c3e). The \`:is()\` and \`:where()\`
 * forms cost the same, the latter even with no \`auto\` on the page. A
 * \`:has()\` on the compound itself, \`:not(:has(x))\`, and one outside a
 * logical pseudo-class, \`:root:has(x) [data-theme="auto"]\`, cost nothing.
 */
function costlyHas(css: string): string[] {
  const found: string[] = []
  for (const match of css.matchAll(/:(?:not|is|where)\(/g)) {
    const start = (match.index ?? 0) + match[0].length
    // The argument, to its closing parenthesis, split at its own commas.
    const parts: string[] = []
    let depth = 0
    let quote = ""
    let from = start
    let at = start
    for (; at < css.length; at++) {
      const c = css[at]
      if (quote) {
        if (c === quote) quote = ""
        continue
      }
      if (c === '"' || c === "'") quote = c
      else if (c === "(" || c === "[") depth++
      else if (c === "]") depth--
      else if (c === ")") {
        if (depth === 0) break
        depth--
      } else if (c === "," && depth === 0) {
        parts.push(css.slice(from, at))
        from = at + 1
      }
    }
    parts.push(css.slice(from, at))
    for (const part of parts.map((p) => p.trim())) {
      if (!part.includes(":has(")) continue
      // A combinator at the part's own depth, outside brackets and quotes.
      let level = 0
      let inQuote = ""
      let combinator = false
      for (const c of part) {
        if (inQuote) {
          if (c === inQuote) inQuote = ""
          continue
        }
        if (c === '"' || c === "'") inQuote = c
        else if (c === "(" || c === "[") level++
        else if (c === ")" || c === "]") level--
        else if (level === 0 && /[\s>+~]/.test(c)) combinator = true
      }
      if (combinator) found.push(part.replace(/\s+/g, " "))
    }
  }
  return found
}

describe("the two theme blocks are symmetric", () => {
  it("declares exactly the same tokens", () => {
    const light = block('[data-theme="light"]')
    const dark = block('[data-theme="dark"]')

    // The asymmetry was the whole bug: light had zero tokens, dark had 90.
    expect(light.size).toBeGreaterThan(0)
    expect([...dark.keys()].filter((t) => !light.has(t))).toEqual([])
    expect([...light.keys()].filter((t) => !dark.has(t))).toEqual([])
  })

  it("gives the light block exactly the values from :root", () => {
    // The names alone are not enough. Had `lightLines` been taken from the
    // wrong source, or had `--lt-icon-*` got its dark stroke colours, the
    // names would still have matched while the colours were wrong.
    const root = block("  :root")
    const mismatches = [...block('[data-theme="light"]')].filter(
      ([name, value]) => root.get(name) !== value,
    )
    expect(mismatches).toEqual([])
  })

  it("gives the dark block exactly the values from the media query", () => {
    const media = block('    :root:not([data-theme="light"])')
    const mismatches = [...block('[data-theme="dark"]')].filter(
      ([name, value]) => media.get(name) !== value,
    )
    expect(mismatches).toEqual([])
  })

  it("has no costly :has() in tokens.css", () => {
    expect(costlyHas(tokenSource)).toEqual([])
  })

  it("tells the costly :has() from the cheap one", () => {
    // Measured in Chromium on 10,000 elements (reviews c3d and c3e).
    for (const costly of [
      '[data-theme="auto"]:not(:root:has(.lt-theme-control:checked) *)',
      '[data-theme="auto"]:is(:root:has(.lt-theme-control:checked) *)',
      '[data-theme="auto"]:where(:root:has(.lt-theme-control:checked) *)',
      '[data-theme="auto"]:not(:where([data-theme="light"] *, :root:has(x) > p))',
    ])
      expect(costlyHas(`${costly} { color: red }`), costly).toHaveLength(1)
    for (const cheap of [
      ':root:not(:has(.lt-theme-control:checked)) [data-theme="auto"]',
      ':is(:root:has(.lt-theme-control:checked)) [data-theme="auto"]',
      ':root:has(.lt-theme-control:checked) [data-theme="auto"]',
      '[data-theme="auto"]:not(:where([data-theme="light"] *, [data-theme="dark"] *))',
      '.lt-switch:not([hidden="until-found" i])',
    ])
      expect(costlyHas(`${cheap} { color: red }`), cheap).toEqual([])
  })

  it("does not set color-scheme on bare :root", () => {
    // There it would also hold on paper, where the tokens are light. `block`
    // throws if the selector is missing, so this cannot pass empty.
    expect([...block("  :root").keys()]).not.toContain("color-scheme")
    expect(tokenSource.slice(0, tokenSource.indexOf("\n  }"))).not.toContain(
      "color-scheme",
    )
  })
})

/**
 * Writes a theme picker into body and checks one of the options.
 *
 * `:root:has()` sees the whole document, so the control can be anywhere.
 * `checked` is set as a property and not as an attribute, because the
 * property is what `:checked` reads, and it is what the user's click changes.
 */
function choose(theme: "auto" | "light" | "dark" | "none"): void {
  document.body.innerHTML = `
    <fieldset class="lt-toggle-group">
      <legend class="lt-sr-only">Theme</legend>
      ${["auto", "light", "dark"]
        .map(
          (v) => `<label class="lt-toggle-group__option">
            <input class="lt-theme-control" type="radio" name="theme"
                   value="${v}" id="option-${v}"> ${v}
          </label>`,
        )
        .join("")}
    </fieldset>
    <p id="outside">outside</p>
  `
  if (theme !== "none")
    (get(`option-${theme}`) as HTMLInputElement).checked = true
}

/**
 * `.lt-theme-control` lets the user choose a theme without a line of
 * JavaScript.
 *
 * The control must win over `data-theme` on `<html>`, because the server
 * sends the choice it has stored, and the click must take effect at once
 * rather than wait for a POST to come back. The order is a matter of
 * specificity, and it is checked here rather than argued in the generator.
 *
 * Each test sets `data-theme` on `<html>` to the opposite of what it expects.
 * Without that, a test would pass just because the machine happened to be set
 * to the same, and then it would not have asserted anything.
 */
describe("the theme picker works without JavaScript", () => {
  afterEach(async () => {
    await resetSystemScheme()
    cleanUp()
  })

  it("beats the server's light choice when the user picks dark", () => {
    document.documentElement.setAttribute("data-theme", "light")
    choose("dark")
    expect(token(get("outside"))).toBe(DARK)
  })

  it("beats the server's dark choice when the user picks light", () => {
    document.documentElement.setAttribute("data-theme", "dark")
    choose("light")
    expect(token(get("outside"))).toBe(LIGHT)
  })

  it("lets the server decide when the user chooses to follow the system", () => {
    // "Follow the system" has no token block, and that is the whole point:
    // three states out of two selectors. Its only rule is for `color-scheme`.
    document.documentElement.setAttribute("data-theme", "dark")
    choose("auto")
    expect(token(get("outside"))).toBe(DARK)
  })

  it("does nothing until someone has chosen", () => {
    // Without `:checked` in the selector, an untouched group would set the
    // theme at once.
    document.documentElement.setAttribute("data-theme", "dark")
    choose("none")
    expect(token(get("outside"))).toBe(DARK)
  })

  it("leaves a theme boundary inside the page alone", () => {
    // The control is on `:root`, and a boundary further down is closer to
    // the inheriting element. Without that, a preview panel would follow the
    // picker against its will.
    choose("dark")
    document.body.insertAdjacentHTML(
      "beforeend",
      `<div data-theme="light"><p id="inside">inside</p></div>`,
    )
    expect(token(get("outside"))).toBe(DARK)
    expect(token(get("inside"))).toBe(LIGHT)
  })

  it("is on both theme blocks in tokens.css", () => {
    // Had it been only on the dark one, the user could never get back to light.
    for (const theme of ["light", "dark"]) {
      const selector = `:root:has(.lt-theme-control[value="${theme}"]:checked)`
      expect(tokenSource).toContain(selector)
      expect(block(`  [data-theme="${theme}"]`).size).toBeGreaterThan(0)
    }
  })

  it('lets each option decide color-scheme, "follow the system" included', async () => {
    /*
     * `light` and `dark` set it in their blocks, and "follow the system" in
     * the same rule as `data-theme="auto"`: `dark` where the tokens are dark,
     * `light` elsewhere, on paper too.
     */
    const html = document.documentElement
    for (const system of ["light", "dark"] as const) {
      await setSystemScheme(system)

      choose("auto")
      expect(usedScheme(html), `auto on a ${system} machine`).toBe(system)

      choose("light")
      expect(getComputedStyle(html).colorScheme).toBe("light")

      choose("dark")
      expect(getComputedStyle(html).colorScheme).toBe("dark")
    }
  })

  it('lets "follow the system" give way to the server\'s data-theme', () => {
    /*
     * The tokens and `color-scheme` must always say the same thing.
     *
     * `auto` has no token block, so the server's `data-theme="dark"` stays.
     * Its `color-scheme` rule asks for no `data-theme` of light or dark on
     * the root: without that it won over the attribute, since `:has()` is
     * more specific, and gave dark colours with light scrollbars.
     */
    document.documentElement.setAttribute("data-theme", "dark")
    choose("auto")

    expect(token(get("outside"))).toBe(DARK)
    expect(getComputedStyle(document.documentElement).colorScheme).toBe("dark")

    // And light, to show that it is not only dark that happens to match.
    document.documentElement.setAttribute("data-theme", "light")
    choose("auto")

    expect(token(get("outside"))).toBe(LIGHT)
    expect(getComputedStyle(document.documentElement).colorScheme).toBe("light")
  })

  it("lets a data-theme without a block behave like no data-theme", async () => {
    /*
     * The rules ask about the value, not about whether the attribute exists.
     * Had they asked `:not([data-theme])`, a typo would have taken the page
     * off the system.
     */
    await setSystemScheme("dark")
    choose("auto")
    const html = document.documentElement
    expect(token(get("outside"))).toBe(DARK)
    expect(usedScheme(html)).toBe("dark")

    html.setAttribute("data-theme", "something-that-does-not-exist")
    await waitForPaint()
    expect(token(get("outside"))).toBe(DARK)
    expect(usedScheme(html)).toBe("dark")
  })
})

/*
 * These emulate through CDP, which only Chromium has. Paper and the system's
 * scheme are also tried in all three engines above.
 */
describe.skipIf(server.browser !== "chromium")(
  "against what the machine is set to",
  () => {
    async function setSystemTheme(scheme: "light" | "dark") {
      await cdp().send("Emulation.setEmulatedMedia", {
        features: [{ name: "prefers-color-scheme", value: scheme }],
      })
      await waitForPaint()
    }

    afterEach(async () => {
      // The emulation applies to the whole page and would otherwise carry
      // over into the tests that run after this file.
      await cdp().send("Emulation.setEmulatedMedia", {
        media: "",
        features: [],
      })
      cleanUp()
    })

    it("follows the system when nobody has chosen a theme", async () => {
      document.body.innerHTML = `<p id="outside">outside</p>`
      await setSystemTheme("light")
      expect(token(get("outside"))).toBe(LIGHT)

      await setSystemTheme("dark")
      expect(token(get("outside"))).toBe(DARK)
    })

    it("keeps a light component light on a dark machine", async () => {
      // This was the bug: before the fix, the div inherited the dark value
      // from `:root`, because the block did not declare the tokens again.
      document.body.innerHTML = `
        <p id="outside">outside</p>
        <div data-theme="light"><p id="inside">inside</p></div>
      `
      await setSystemTheme("dark")
      expect(token(get("inside"))).toBe(LIGHT)
      expect(token(get("outside"))).toBe(DARK)
    })

    it("lets the user choose light on a dark machine", async () => {
      /*
       * The only one of the picker's rules that needs emulation.
       *
       * Here the opponent is the media query and not an attribute, and it
       * has a different specificity. Without emulation the test would pass
       * by itself on a light machine, that is without having seen what it is
       * named after.
       */
      choose("light")
      await setSystemTheme("dark")
      expect(token(get("outside"))).toBe(LIGHT)

      // And back: "follow the system" gives the dark machine its own answer.
      ;(get("option-auto") as HTMLInputElement).checked = true
      await waitForPaint()
      expect(token(get("outside"))).toBe(DARK)
    })

    it("lets an app force the light theme on the whole document", async () => {
      document.body.innerHTML = `<p id="outside">outside</p>`
      document.documentElement.setAttribute("data-theme", "light")
      await setSystemTheme("dark")
      expect(token(get("outside"))).toBe(LIGHT)
    })

    it("prints light, also from the dark theme", async () => {
      /*
       * A browser leaves the backgrounds out on paper and keeps the text
       * colour, so a page in the dark theme came out pale grey on white.
       * Whoever chose the theme chose it for the screen.
       */
      const print = (scheme: "light" | "dark") =>
        cdp().send("Emulation.setEmulatedMedia", {
          media: "print",
          features: [{ name: "prefers-color-scheme", value: scheme }],
        })
      document.body.innerHTML = `
        <p id="outside">outside</p>
        <div data-theme="dark"><p id="inside">inside</p></div>
      `
      await print("dark")
      expect(token(get("outside")), "the system's dark theme").toBe(LIGHT)
      expect(usedScheme(get("outside")), "the system's dark theme").toBe(
        "light",
      )
      expect(token(get("inside")), "a dark section").toBe(LIGHT)

      document.documentElement.setAttribute("data-theme", "dark")
      await waitForPaint()
      expect(token(get("outside")), "data-theme on html").toBe(LIGHT)
      expect(
        getComputedStyle(document.documentElement).colorScheme,
      ).not.toContain("dark")
      document.documentElement.removeAttribute("data-theme")

      choose("dark")
      expect(token(get("outside")), "the theme picker").toBe(LIGHT)

      choose("auto")
      expect(usedScheme(get("outside")), "follow the system").toBe("light")
    })
  },
)
