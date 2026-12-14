import { describe, expect, expectTypeOf, it } from "vitest"
import type { Attributes } from "./dom"
import { lt } from "./lt"
import { lt as ltReact, type ReactSet } from "./react"

describe("lt from /react", () => {
  it("gives className instead of class", () => {
    expect(ltReact.button({ variant: "danger" })).toEqual({
      className: "lt-button",
      "data-variant": "danger",
    })
  })

  it("gives htmlFor instead of for on the label", () => {
    const field = ltReact.field({ id: "email" })

    expect(field.label).toEqual({ className: "lt-label", htmlFor: "email" })
  })

  it("leaves data attributes and aria untouched", () => {
    expect(ltReact.input({ type: "date", state: "invalid" })).toEqual({
      className: "lt-input",
      type: "date",
      "data-state": "invalid",
      "aria-invalid": "true",
    })
  })

  it("keeps the allowed values and the guards from the function", () => {
    expect(ltReact.button.variants).toEqual(lt.button.variants)
    expect(ltReact.button.isVariant("ghost")).toBe(true)
    expect(ltReact.badge.isColor("neutral")).toBe(true)
    expect(ltReact.input.isType("date")).toBe(true)
  })

  it("gives the same wiring as lt.field for everything that need not be renamed", () => {
    const plain = lt.field({
      id: "email",
      help: true,
      error: true,
      invalid: true,
    })
    const forReact = ltReact.field({
      id: "email",
      help: true,
      error: true,
      invalid: true,
    })

    expect(forReact.control).toEqual(plain.control)
    expect(forReact.help).toEqual(plain.help)
    expect(forReact.error).toEqual(plain.error)
    expect(forReact.state).toBe(plain.state)
  })

  /**
   * Attributes React spells differently from HTML.
   *
   * The list is taken from React's own table of DOM properties, and is longer
   * than the five we actually rename. That is the point: a builder function
   * that one day emits `readonly` or `maxlength` must stop here, not in a
   * consumer's console.
   */
  const SPELLED_DIFFERENTLY = [
    "accesskey",
    "autocapitalize",
    "autocomplete",
    "autofocus",
    "class",
    "colspan",
    "contenteditable",
    "crossorigin",
    "datetime",
    "enctype",
    "for",
    "formaction",
    "formnovalidate",
    "inputmode",
    "maxlength",
    "minlength",
    "novalidate",
    "popovertarget",
    "popovertargetaction",
    "readonly",
    "rowspan",
    "spellcheck",
    "srcset",
    "tabindex",
    "usemap",
  ]

  /**
   * Every attribute name in a result, including those in lists and nested
   * levels. `class` on the host of a web component, a set named `host` whose
   * class begins with `lt-`, is what React wants on a custom element, and is
   * left out; on anything else it is counted.
   */
  function allKeys(value: unknown, collected = new Set<string>()): Set<string> {
    if (Array.isArray(value)) {
      for (const part of value) allKeys(part, collected)
    } else if (value && typeof value === "object") {
      for (const [name, child] of Object.entries(value)) {
        const host =
          name === "host" &&
          child &&
          typeof child === "object" &&
          /^lt-/.test(String((child as Record<string, unknown>).class ?? ""))
        if (host) {
          for (const key of Object.keys(child as object))
            if (key !== "class") collected.add(key)
        } else {
          collected.add(name)
          allKeys(child, collected)
        }
      }
    }
    return collected
  }

  /**
   * Every call we can put together from the builder function's own
   * information.
   *
   * The call without arguments alone is not enough: `class` comes from each
   * of them, but `for` only comes when the field has an id, and `tabindex`
   * only when the tabs get a count. The allowed values hang on the function,
   * so they can be read without a hand-written list.
   */
  function optionSets(
    builder: (options?: Record<string, unknown>) => unknown,
  ): Record<string, unknown>[] {
    /*
     * The smallest call is included because most builder functions must work
     * without arguments. `id` is sent anyway, since the builder functions that
     * take an id require it: without it the guard would have tried a call that
     * is not allowed, and got a warning in the console as well.
     */
    // `label` because `lt.tabs()` requires a name for the tab list and throws without one.
    const extra: Record<string, unknown>[] = [
      { id: "job" },
      {
        id: "job",
        count: 2,
        keys: ["a", "b"],
        label: "Parts",
        help: true,
        error: true,
        invalid: true,
      },
    ]
    const holder = builder as unknown as Record<string, unknown>
    for (const [name, values] of Object.entries(holder)) {
      if (!name.endsWith("s") || !Array.isArray(values)) continue
      const option =
        { markers: "required", types: "type" }[name] ?? name.slice(0, -1)
      for (const value of values)
        extra.push({
          [option]: value,
          id: "job",
          count: 2,
          keys: ["a", "b"],
          label: "Parts",
        })
    }

    // Every id given, so no builder function makes a random one, and two
    // calls with the same options give the same result.
    return extra.map((options) => ({ titleId: "job-title", ...options }))
  }

  function calls(
    builder: (options?: Record<string, unknown>) => unknown,
  ): unknown[] {
    const results: unknown[] = []
    for (const options of optionSets(builder)) {
      try {
        results.push(builder(options))
      } catch {
        // A builder function that rejects the combination says nothing about names.
      }
    }
    return results
  }

  /** These take the sets the builder functions give, and build nothing. */
  const NOT_BUILDER_FUNCTIONS = ["setAttributes", "toHtml"]

  /** Their whole set goes on a web component's own element, a host. */
  const WHOLE_HOST = ["connectionStatus"]

  const builders = Object.entries(ltReact).filter(
    ([name, value]) =>
      typeof value === "function" && !NOT_BUILDER_FUNCTIONS.includes(name),
  ) as [string, (options?: Record<string, unknown>) => unknown][]

  it("covers every builder function in /react", () => {
    // Without this the guard below can become empty without a word.
    expect(builders.length).toBeGreaterThan(30)
    for (const [name, builder] of builders) {
      expect(calls(builder).length, `${name}() never answered`).toBeGreaterThan(
        0,
      )
    }
  })

  it("has no keys React would complain about", () => {
    for (const [name, builder] of builders) {
      for (const result of calls(builder)) {
        const set = WHOLE_HOST.includes(name) ? { host: result } : result
        for (const key of allKeys(set)) {
          expect(SPELLED_DIFFERENTLY, `${name}() gives "${key}"`).not.toContain(
            key,
          )
        }
      }
    }
  })

  /**
   * The main entry's result with the React names, all the way down. A set
   * is told here by its shape, and in `react.ts` by what `attributes()`
   * notes on it, so the two can disagree and the test can fail. What
   * `/react` promises for every builder function but the two that give the
   * whole state, so React hydrates without mismatches.
   */
  function renamed(value: unknown, host = false): unknown {
    if (Array.isArray(value)) return value.map((item) => renamed(item))
    if (!value || typeof value !== "object") return value
    const entries = Object.entries(value)
    const flat = entries.every(
      ([, child]) => !child || typeof child !== "object",
    )
    if (!flat)
      return Object.fromEntries(
        entries.map(([k, child]) => [k, renamed(child, k === "host")]),
      )
    return Object.fromEntries(
      entries.map(([k, child]) => [
        {
          // The host of a web component keeps `class`.
          class: host ? "class" : "className",
          for: "htmlFor",
          tabindex: "tabIndex",
          autocomplete: "autoComplete",
          popovertarget: "popoverTarget",
        }[k] ?? k,
        k === "tabindex" ? Number(child) : child,
      ]),
    )
  }
  const WHOLE_STATE = ["tabs"]

  it("gives the main entry's result with React's names, for every builder function", () => {
    const main = lt as unknown as Record<string, (o?: unknown) => unknown>
    let compared = 0
    for (const [name, builder] of builders) {
      if (WHOLE_STATE.includes(name)) continue
      for (const options of optionSets(builder)) {
        let expected: unknown
        try {
          expected = main[name](options)
        } catch {
          // What the main entry refuses, /react refuses too.
          expect(() => builder(options), `${name}()`).toThrow()
          continue
        }
        // The guards answer a boolean and build nothing.
        if (typeof expected !== "object") continue
        expect(builder(options), `${name}()`).toEqual(
          renamed(expected, WHOLE_HOST.includes(name)),
        )
        compared++
      }
    }
    expect(compared).toBeGreaterThan(100)
  })

  it("gives the guards and the lists as the same values as the main entry", () => {
    expect([
      ltReact.isState === lt.isState,
      ltReact.isMarker === lt.isMarker,
      ltReact.states === lt.states,
      ltReact.markers === lt.markers,
    ]).toEqual([true, true, true, true])
  })

  it("keeps what hangs on every builder function", () => {
    const main = lt as unknown as Record<string, Record<string, unknown>>
    const react = ltReact as unknown as Record<string, Record<string, unknown>>
    for (const [name] of builders) {
      expect(Object.keys(react[name]).sort(), name).toEqual(
        Object.keys(main[name]).sort(),
      )
      for (const key of Object.keys(main[name]))
        expect(react[name][key], `${name}.${key}`).toBe(main[name][key])
    }
  })

  it("has exactly the same builder functions as the main entry", () => {
    // `react.ts` goes over `lt`, and adds the two with the whole state.
    // The check goes both ways: a function that only exists in one is just
    // as wrong whichever of them it is.
    expect(Object.keys(ltReact).sort()).toEqual(Object.keys(lt).sort())
  })
})

describe("the types a React app sees", () => {
  // Checked by `typecheck:tests`: the entry is derived from `lt` by a mapped
  // type, and a type that widened to `unknown` would still run.
  it("keeps the option types, the names, the lists and the guards", () => {
    expectTypeOf(
      ltReact.button({ variant: "secondary" }).className,
    ).toEqualTypeOf<"lt-button">()
    expectTypeOf(ltReact.button)
      .parameter(0)
      .toEqualTypeOf<Parameters<typeof lt.button>[0]>()
    expectTypeOf(ltReact.button.variants).toEqualTypeOf(lt.button.variants)
    expectTypeOf(
      ltReact.field({ id: "f" }).label.htmlFor,
    ).toEqualTypeOf<string>()
    expectTypeOf(ltReact.field({ id: "f" }).state).toEqualTypeOf(
      lt.field({ id: "f" }).state,
    )
    expectTypeOf(
      ltReact.tabs({ id: "f", keys: ["a"], label: "L" }).tabs[0].tabIndex,
    ).toEqualTypeOf<number>()
    expectTypeOf(ltReact.dialog.colors).toEqualTypeOf(lt.dialog.colors)
    expectTypeOf(ltReact.dialog({ titleId: "t" }).title.className).toBeString()
    expectTypeOf(ltReact.tableSort.isDirection).toEqualTypeOf(
      lt.tableSort.isDirection,
    )
    expectTypeOf(ltReact.isState).toEqualTypeOf(lt.isState)
    expectTypeOf(ltReact.isMarker).toEqualTypeOf(lt.isMarker)
    expectTypeOf(ltReact.button.isVariant).toEqualTypeOf(lt.button.isVariant)
    expectTypeOf(ltReact.suggestion({ id: "s" }).options).toBeArray()
    expectTypeOf(ltReact.breadcrumbs).parameters.toEqualTypeOf<[]>()
  })
})

/**
 * `tabindex` is not just a different name.
 *
 * In HTML the value is a string, in React `tabIndex` is a number. Had we left
 * the string, `lt.tabs()` came out with `tabIndex: "0"`, and TypeScript
 * rejected it in every React app. It worked in the browser, since React
 * converts the value itself, so the bug only showed as a type error for the
 * consumer. It was found in a real React app, not here.
 */
describe("tabIndex comes out as a number", () => {
  it("on the error summary", () => {
    expect(typeof ltReact.errorSummary({ count: 1 }).host.tabIndex).toBe(
      "number",
    )
  })
})

/**
 * `setAttributes` from here gets sets with the React names, and must
 * translate them back. Passed straight to the main entry's function,
 * `className` became the attribute `classname` and `htmlFor` became
 * `htmlfor`, and the new object from the renaming was not in the map of what
 * the set manages, so `aria-invalid` stayed after the field was fixed. Found
 * with a fake element in a script, not in an app, but a `ref` in React is
 * exactly an element to call it on.
 */
describe("lt.setAttributes from /react", () => {
  it("writes class and for, not className and htmlFor", () => {
    const label = document.createElement("label")

    ltReact.setAttributes(
      label,
      ltReact.label(),
      ltReact.field({ id: "email" }).label,
    )

    expect(label.getAttribute("class")).toBe("lt-label")
    expect(label.getAttribute("for")).toBe("email")
    expect(label.hasAttribute("classname")).toBe(false)
    expect(label.hasAttribute("htmlfor")).toBe(false)
  })

  it("clears what the builder function manages, as the main entry does", () => {
    const field = document.createElement("input")

    ltReact.setAttributes(field, ltReact.input({ state: "invalid" }))
    expect(field.getAttribute("aria-invalid")).toBe("true")
    expect(field.getAttribute("data-state")).toBe("invalid")

    ltReact.setAttributes(field, ltReact.input())
    expect(field.hasAttribute("aria-invalid")).toBe(false)
    expect(field.hasAttribute("data-state")).toBe(false)
    expect(field.className).toBe("lt-input")
  })

  it("writes tabIndex as tabindex", () => {
    const box = document.createElement("div")
    const { host } = ltReact.errorSummary({ count: 1 })

    ltReact.setAttributes(box, host)

    expect(box.getAttribute("tabindex")).toBe(String(host.tabIndex))
  })

  it("gives the same element as the main entry", () => {
    const pairs: [Attributes, ReactSet][] = [
      [lt.button({ variant: "danger" }), ltReact.button({ variant: "danger" })],
      [
        lt.input({ type: "date", state: "invalid" }),
        ltReact.input({ type: "date", state: "invalid" }),
      ],
      [lt.field({ id: "a" }).label, ltReact.field({ id: "a" }).label],
      [
        lt.errorSummary({ count: 1 }).host,
        ltReact.errorSummary({ count: 1 }).host,
      ],
      [lt.suggestion({ id: "s" }).list, ltReact.suggestion({ id: "s" }).list],
    ]
    for (const [plain, forReact] of pairs) {
      const a = document.createElement("div")
      const b = document.createElement("div")
      lt.setAttributes(a, plain)
      ltReact.setAttributes(b, forReact)
      expect(b.outerHTML).toBe(a.outerHTML)
    }
  })
})

/*
 * React 18 writes `className` on a custom element as the attribute
 * `classname`, and its renderToString writes `className="lt-toast"`, so the
 * host had no class until the web component connected. `class` on a custom
 * element is written as `class` by React 18 and 19, without a warning in
 * either. So the host of a web component carries `class`.
 */
describe("the host of a web component from /react", () => {
  const hosts: Record<string, Record<string, unknown>> = {
    "lt.toast().host": ltReact.toast().host,
    "lt.errorSummary().host": ltReact.errorSummary({ count: 1, id: "errors" })
      .host,
    "lt.sessionTimeout().host": ltReact.sessionTimeout({ titleId: "t" }).host,
    // The whole set goes on `<lt-connection-status>`, so all of it is a host.
    "lt.connectionStatus()": ltReact.connectionStatus() as Record<
      string,
      unknown
    >,
  }
  for (const [name, host] of Object.entries(hosts)) {
    it(`${name} gives class, and no className`, () => {
      expect(Object.keys(host)).not.toContain("className")
      expect(host.class).toMatch(/^lt-/)
    })
  }

  it("is written by React 19 on the server as class, without a word in the console", async () => {
    const { createElement } = await import("react")
    const { renderToString } = await import("react-dom/server")
    const said: unknown[] = []
    const error = console.error
    console.error = (...args: unknown[]) => said.push(args)
    try {
      for (const [tag, host] of [
        ["lt-toast", ltReact.toast().host],
        [
          "lt-error-summary",
          ltReact.errorSummary({ count: 1, id: "errors" }).host,
        ],
        ["lt-session-timeout", ltReact.sessionTimeout({ titleId: "t" }).host],
        ["lt-connection-status", ltReact.connectionStatus()],
      ] as const) {
        const html = renderToString(createElement(tag, host as never))
        expect(html).toContain(`class="${host.class}"`)
        expect(html.toLowerCase()).not.toContain("classname")
      }
    } finally {
      console.error = error
    }
    expect(said).toEqual([])
  })

  /*
   * A `className` beside the spread is written by React 19 as a second
   * `class`, and the browser keeps the first. The page on frameworks and the
   * changelog join the class into `class`, which this holds.
   */
  it("takes a class of one's own joined into class, as the page on frameworks shows", async () => {
    const { createElement } = await import("react")
    const { renderToString } = await import("react-dom/server")
    const host = ltReact.toast().host
    const html = renderToString(
      createElement("lt-toast", {
        ...host,
        class: `${host.class} app-toast`,
      } as never),
    )
    expect(html.match(/ class=/g)).toHaveLength(1)
    const template = document.createElement("template")
    template.innerHTML = html
    expect(template.content.firstElementChild?.className).toBe(
      "lt-toast app-toast",
    )
  })
})
