/// <reference path="./types/css.d.ts" />
/// Without this, Vitest's `CDPSession` is an empty interface. The provider
/// fills it, and here it is Playwright that gives us `send`.
/// <reference types="@vitest/browser-playwright" />

import { afterEach, describe, expect, it } from "vitest"
import { cdp, server } from "vitest/browser"
import { waitForPaint } from "./testing/a11y"
import { setSystemScheme, usedScheme } from "./testing/color-scheme"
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
 * whole host page got dark scrollbars and form controls in dark mode. It is
 * on the root again where the tokens are dark, but not on a page with
 * `data-lt-boundary`, which is how a guest marks its part.
 *
 * Most of it runs in all three engines, what the machine is set to and paper
 * included, through `setSystemScheme`. The block at the end is older and
 * emulates through CDP, which only Chromium has.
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
 * The browser's own parts follow the tokens, with nothing but `tokens.css`.
 *
 * A page without a theme picker and without `data-theme` got no
 * `color-scheme`. The tokens followed the system, but the scrollbars, the
 * calendar of a date field and the canvas stayed light on a dark machine,
 * and the advice to write `color-scheme` on `<html>` beat the layered
 * `data-theme` rules where a choice was stored.
 *
 * What is compared is the scheme the browser draws in (`usedScheme`), since
 * the computed value is only what was written.
 */
describe("color-scheme follows the tokens in every engine", () => {
  afterEach(async () => {
    await setSystemScheme(null)
    document.getElementById("own-scheme")?.remove()
    cleanUp()
  })

  it("follows the system on a page with only tokens.css", async () => {
    document.body.innerHTML = `<p id="outside">outside</p>`
    for (const scheme of ["light", "dark"] as const) {
      await setSystemScheme(scheme)
      expect(token(get("outside")), scheme).toBe(
        scheme === "dark" ? DARK : LIGHT,
      )
      expect(usedScheme(document.documentElement), scheme).toBe(scheme)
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
    // LO-TEK's rule is in `@layer lotek`, and a rule outside a layer beats it.
    document.head.insertAdjacentHTML(
      "beforeend",
      `<style id="own-scheme">:root { color-scheme: light }</style>`,
    )
    await setSystemScheme("dark")
    expect(getComputedStyle(document.documentElement).colorScheme).toBe("light")
    expect(usedScheme(document.documentElement)).toBe("light")
  })

  it("leaves the scheme of a page it is a guest on alone", async () => {
    /*
     * Your part, shown in a page you do not control, has `data-lt-boundary`
     * on its outermost element (`customising.mdx`). `color-scheme` is inherited, so a value on the
     * host's root gave the whole host dark scrollbars and form controls, and
     * white text from `CanvasText` on a background the host set to white.
     */
    document.body.innerHTML = `
      <div data-lt-boundary data-theme="light"><p id="inside">inside</p></div>
    `
    for (const scheme of ["light", "dark"] as const) {
      await setSystemScheme(scheme)
      expect(
        getComputedStyle(document.documentElement).colorScheme,
        scheme,
      ).toBe("normal")
      expect(usedScheme(get("inside")), scheme).toBe("light")
    }
  })

  it("follows the system on a page with a theme picker, also with data-lt-boundary", async () => {
    // A page with the picker owns its root. "Follow the system" lost the
    // dark scheme there, while the tokens stayed dark.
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

  it("gives a guest that follows the system the scheme of its tokens", async () => {
    // The root is left to the host, but the guest's own date fields and
    // lists are drawn by the browser too, under LO-TEK's colours.
    document.body.innerHTML = `
      <div data-lt-boundary><p id="inside">inside</p></div>
    `
    for (const scheme of ["light", "dark"] as const) {
      await setSystemScheme(scheme)
      expect(token(get("inside")), scheme).toBe(
        scheme === "dark" ? DARK : LIGHT,
      )
      expect(usedScheme(get("inside")), scheme).toBe(scheme)
      expect(
        getComputedStyle(document.documentElement).colorScheme,
        scheme,
      ).toBe("normal")
    }
  })

  it("keeps a guest light inside a light theme on a dark machine", async () => {
    // On <html> and on an element above the guest: the tokens there are
    // light, so the guest's scheme must be too.
    await setSystemScheme("dark")
    document.documentElement.setAttribute("data-theme", "light")
    document.body.innerHTML = `
      <div data-lt-boundary><p id="inside">inside</p></div>
    `
    expect(token(get("inside")), "on html").toBe(LIGHT)
    expect(usedScheme(get("inside")), "on html").toBe("light")

    document.documentElement.removeAttribute("data-theme")
    document.body.innerHTML = `
      <div data-theme="light">
        <div data-lt-boundary><p id="inside">inside</p></div>
      </div>
    `
    await waitForPaint()
    expect(token(get("inside")), "above the guest").toBe(LIGHT)
    expect(usedScheme(get("inside")), "above the guest").toBe("light")
  })

  it("is light on paper, also on a dark machine", async () => {
    // The tokens are light on paper, and `light dark` was drawn dark there
    // in Chromium and WebKit.
    document.body.innerHTML = `
      <p id="outside">outside</p>
      <div data-lt-boundary><p id="inside">inside</p></div>
    `
    await setSystemScheme("dark", "print")
    expect(token(get("outside"))).toBe(LIGHT)
    expect(usedScheme(get("outside")), "the page").toBe("light")
    expect(usedScheme(get("inside")), "a guest").toBe("light")

    choose("auto")
    await waitForPaint()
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

  it("gives way to a stored light theme by its selector, not by its place", () => {
    /*
     * The rule that sets \`dark\` beside the dark tokens is (0,2,0) with the
     * condition, and (0,1,0) without it, the same as \`[data-theme="light"]\`.
     * Without the condition a stored light choice won only because its block
     * comes later in the file.
     */
    const dark = [
      ...tokenSource.matchAll(/\n {4}([^{}]+?)\s*\{\s*color-scheme: dark;/g),
    ]
      .map((m) => m[1].trim())
      .filter((selector) => !selector.startsWith('[data-theme="dark"]'))
    expect(dark.length).toBeGreaterThan(0)
    for (const selector of dark)
      expect(selector).toMatch(
        /^(:root:not\(\[data-theme="light"\]\)|.*:not\(\[data-theme="light"\])/,
      )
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
    await setSystemScheme(null)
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
    // "Follow the system" has no rule, and that is the whole point: three
    // states out of two selectors. If `auto` matches anything, it is one rule
    // too many.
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
     * `light` and `dark` set it in their blocks. "Follow the system" has no
     * rule, and gets what the page has without a choice. It once had a rule
     * of its own, `light dark`, which on paper drew the browser's parts dark
     * under light tokens.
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
     * `auto` has no block, so the server's `data-theme="dark"` stays. When
     * `auto` had a `color-scheme` rule of its own, it won over the attribute,
     * since `:has()` is more specific: dark colours with light scrollbars,
     * exactly the mismatch the theme blocks exist to prevent.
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
     * The dark rules ask about the value, not about whether the attribute
     * exists. Had they asked `:not([data-theme])`, a value without a block,
     * such as `auto` or a typo, would have taken the page off the system.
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
