/// <reference path="./testing/vite-url.d.ts" />

import { createElement as h } from "react"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import coreUrl from "../core/lotek-core.wasm?url"
import manifest from "../manifest/manifest.json"
import { defineLtDialog } from "./components/frame/dialog/lt-dialog"
import { defineLtErrorSummary } from "./components/frame/error-summary/lt-error-summary"
import { defineLtField } from "./components/frame/field/lt-field"
import { defineLtPopover } from "./components/frame/popover/lt-popover"
import { defineLtSessionTimeout } from "./components/frame/session-timeout/lt-session-timeout"
import { defineLtSuggestion } from "./components/frame/suggestion/lt-suggestion"
import { defineLtTabs } from "./components/frame/tabs/lt-tabs"
import { defineLtTerm } from "./components/frame/term/lt-term"
import { loadCore } from "./diagnostics/core"
import { lt as ltReact } from "./react"
import { mount, waitForPaint } from "./testing/a11y"

/**
 * That a component speaks up when the markup it was given does not hold
 * together, and only then.
 *
 * The components attach behaviour to markup someone else wrote, and that
 * markup can come from a Go template, a PHP file or a publishing system where
 * no TypeScript compiler is looking. If the component did not find its
 * parts, it did nothing, without a word. The error only showed when someone
 * read the page with a screen reader.
 *
 * The test that matters most is the last one: that correct markup produces
 * not a single word. A warning that also comes when everything is fine gets
 * switched off, and then it is worthless.
 */

/**
 * The warning only comes once the page has settled, that is after two
 * frames. Here we wait two rounds, so the check is done whichever of them
 * was scheduled first.
 */
async function waitUntilSettled(): Promise<void> {
  await waitForPaint()
  await waitForPaint()
}

function messages(warn: { mock: { calls: unknown[][] } }): string[] {
  return warn.mock.calls.map((call) => String(call[0]))
}

describe("the component reports markup that does not hold together", () => {
  beforeAll(() => {
    defineLtField()
    defineLtSuggestion()
    defineLtPopover()
    defineLtTabs()
    defineLtErrorSummary()
    defineLtDialog()
    defineLtSessionTimeout()
    defineLtTerm()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  function listen() {
    return vi.spyOn(console, "warn").mockImplementation(() => {})
  }

  it("a mark the component writes, copied into the template", async () => {
    const warn = listen()

    mount(`
      <lt-field>
        <label class="lt-label" for="copied">Fixer's address</label>
        <input class="lt-input" id="copied" aria-invalid="true" data-lt-written="aria-invalid" />
      </lt-field>
      <lt-tabs>
        <ul class="lt-tabs__list" aria-label="Parts">
          <li><a href="#copied-a" aria-selected="true" data-lt-written="aria-selected">A</a></li>
        </ul>
        <section class="lt-tabs__panel" id="copied-a">A</section>
      </lt-tabs>
    `)
    await waitUntilSettled()

    const said = messages(warn).filter((m) => m.includes("data-lt-written"))
    expect(said.map((m) => m.split(":")[0]).sort()).toEqual([
      "lt-field",
      "lt-tabs",
    ])
  })

  it("the field without a control", async () => {
    const warn = listen()

    mount(`
      <lt-field>
        <label class="lt-label">Fixer's address</label>
        <p class="lt-help-text">The board writes to the fixer, never to the crew.</p>
      </lt-field>
    `)
    await waitUntilSettled()

    expect(messages(warn).some((m) => m.includes("found no control"))).toBe(
      true,
    )
  })

  it("the field without a label", async () => {
    const warn = listen()

    mount(`
      <lt-field>
        <input class="lt-input" />
      </lt-field>
    `)
    await waitUntilSettled()

    expect(messages(warn).some((m) => m.includes("<label>"))).toBe(true)
  })

  it("but not when the field gets its name from aria-label", async () => {
    // A search field with only an icon has no visible label, and that is a
    // valid solution. A warning there would be wrong.
    const warn = listen()

    mount(`
      <lt-field>
        <input class="lt-input lt-search" type="search" aria-label="Search the catalogue" />
      </lt-field>
    `)
    await waitUntilSettled()

    expect(warn).not.toHaveBeenCalled()
  })

  it("but not when the label is outside the element", async () => {
    // A `<label for>` outside `<lt-field>` names the field just as well, and
    // the component connects it the same way as one inside.
    const warn = listen()

    const surface = mount(`
      <div>
        <label class="lt-label" for="fixer" data-required="symbol">Fixer's address</label>
        <lt-field>
          <input class="lt-input" id="fixer" type="email" />
        </lt-field>
      </div>
    `)
    await waitUntilSettled()

    const label = surface.querySelector("label") as HTMLLabelElement
    expect(warn).not.toHaveBeenCalled()
    expect(label.getAttribute("data-required")).toBe("symbol")
  })

  it("the field with more than one control", async () => {
    // Only the first control gets the wiring. The second has no label, and
    // that must be reported.
    const warn = listen()

    mount(`
      <lt-field>
        <label class="lt-label">Search</label>
        <input class="lt-input" type="search" />
        <select class="lt-select"><option>All</option></select>
      </lt-field>
    `)
    await waitUntilSettled()

    expect(
      messages(warn).filter((m) => m.includes("more than one control")),
    ).toHaveLength(1)
  })

  it("the label that neither has for nor wraps the field", async () => {
    /*
     * Without JavaScript the field then has no label. The component does not
     * create the id itself: an id the server did not send makes a server
     * update replace the field, along with focus and what the user has typed.
     */
    const warn = listen()

    const surface = mount(`
      <lt-field>
        <label class="lt-label">Fixer's address</label>
        <input class="lt-input" type="email" />
      </lt-field>
    `)
    await waitUntilSettled()

    expect(
      messages(warn).filter((m) => m.includes("is not connected to the field")),
    ).toHaveLength(1)
    expect(surface.querySelector("input")?.hasAttribute("id")).toBe(false)
  })

  it("but not when the label wraps the field", async () => {
    const warn = listen()

    mount(`
      <lt-field>
        <label class="lt-label">Fixer's address <input class="lt-input" type="email" /></label>
      </lt-field>
    `)
    await waitUntilSettled()

    expect(warn).not.toHaveBeenCalled()
  })

  it("the field that was replaced because the id from the server changed", async () => {
    /*
     * A template that builds the id from a random number or a counter gives a
     * new id on every render, and a server update then does not recognise the
     * field. What the user typed is lost.
     */
    const warn = listen()

    const surface = mount(`
      <lt-field>
        <label class="lt-label" for="codename-1">Codename</label>
        <input class="lt-input" id="codename-1" name="codename" />
      </lt-field>
    `)
    await waitUntilSettled()

    const old = surface.querySelector("input") as HTMLInputElement
    old.value = "Glass"
    const replacement = document.createElement("input")
    replacement.className = "lt-input"
    replacement.id = "codename-2"
    replacement.name = "codename"
    const label = surface.querySelector("label") as HTMLLabelElement
    label.htmlFor = "codename-2"
    old.replaceWith(replacement)
    await waitUntilSettled()

    expect(
      messages(warn).filter((m) =>
        m.includes("control's id was different from last time"),
      ),
    ).toHaveLength(1)
  })

  it("but not when the server sent a different field on purpose", async () => {
    const warn = listen()

    const surface = mount(`
      <lt-field>
        <label class="lt-label" for="codename">Codename</label>
        <input class="lt-input" id="codename" name="codename" />
      </lt-field>
    `)
    await waitUntilSettled()

    const old = surface.querySelector("input") as HTMLInputElement
    old.value = "Glass"
    const replacement = document.createElement("input")
    replacement.className = "lt-input"
    replacement.id = "fixer"
    replacement.name = "fixer"
    const label = surface.querySelector("label") as HTMLLabelElement
    label.htmlFor = "fixer"
    old.replaceWith(replacement)
    await waitUntilSettled()

    expect(warn).not.toHaveBeenCalled()
  })

  it("but not when the second control is in a field inside", async () => {
    // A field in a field is ordinary markup: a search field in a popover
    // inside the field. Each field then has its own control.
    const warn = listen()

    mount(`
      <lt-field>
        <label class="lt-label" for="target">Target</label>
        <input class="lt-input" id="target" type="text" />
        <div popover>
          <lt-field>
            <label class="lt-label">Search the list <input class="lt-input" type="search" /></label>
          </lt-field>
        </div>
      </lt-field>
    `)
    await waitUntilSettled()

    expect(warn).not.toHaveBeenCalled()
  })

  it("the dialog without a name", async () => {
    // No aria-labelledby, no aria-label, and the only heading is in the
    // body, where it belongs to the content and not to the dialog.
    const warn = listen()

    mount(`
      <lt-dialog>
        <dialog>
          <div class="lt-dialog__body"><h3>Floor plans</h3><p>Two floor plans.</p></div>
        </dialog>
      </lt-dialog>
    `)
    await waitUntilSettled()

    expect(
      messages(warn).filter((m) => m.includes("has no name")),
    ).toHaveLength(1)
  })

  it("but not about an empty dialog the server has not filled yet", async () => {
    const warn = listen()

    mount(`
      <lt-dialog>
        <dialog></dialog>
      </lt-dialog>
    `)
    await waitUntilSettled()

    expect(warn).not.toHaveBeenCalled()
  })

  it("the tabs without links", async () => {
    // The tabs are links to the panels. A row with only buttons, as the tabs
    // used to be, has no tabs the component can connect.
    const warn = listen()

    mount(`
      <lt-tabs>
        <ul class="lt-tabs__list">
          <li><button>Claim</button></li>
          <li><button>Attachments</button></li>
        </ul>
      </lt-tabs>
    `)
    await waitUntilSettled()

    expect(messages(warn).some((m) => m.includes("found no tabs"))).toBe(true)
  })

  it("tabs without a panel", async () => {
    const warn = listen()

    mount(`
      <lt-tabs>
        <ul class="lt-tabs__list">
          <li><a href="#claim">Claim</a></li>
          <li><a href="#attachments">Attachments</a></li>
        </ul>
        <section class="lt-tabs__panel" id="claim"><h2>Claim</h2>Claim AV-2079-0481 was filed on 4 March 2079.</section>
      </lt-tabs>
    `)
    await waitUntilSettled()

    expect(messages(warn).some((m) => m.includes("tabs without a panel"))).toBe(
      true,
    )
  })

  it("the dialog without a <dialog>", async () => {
    const warn = listen()

    mount(`
      <lt-dialog>
        <div class="lt-dialog">
          <h2 class="lt-dialog__title">Cancel job 222-0481?</h2>
        </div>
      </lt-dialog>
    `)
    await waitUntilSettled()

    expect(messages(warn).some((m) => m.includes("<dialog>"))).toBe(true)
  })

  it("the dialog the server opens inside something hidden that cannot be opened", async () => {
    const warn = listen()

    mount(`
      <div hidden>
        <lt-dialog open>
          <dialog class="lt-dialog" open aria-labelledby="placed">
            <h2 id="placed">The order is placed</h2>
          </dialog>
        </lt-dialog>
      </div>
    `)
    await waitUntilSettled()

    expect(
      messages(warn).filter((m) => m.includes("cannot be shown")),
    ).toHaveLength(1)
  })

  it("but not about one inside a closed <details>, which it opens", async () => {
    const warn = listen()

    mount(`
      <details>
        <summary>More</summary>
        <lt-dialog open>
          <dialog class="lt-dialog" open aria-labelledby="placed">
            <h2 id="placed">The order is placed</h2>
          </dialog>
        </lt-dialog>
      </details>
    `)
    await waitUntilSettled()

    expect(messages(warn)).toEqual([])
    document.querySelector("dialog")?.close()
  })

  it("but not about one closed with the dialog it is in", async () => {
    const warn = listen()

    mount(`
      <lt-dialog id="outer">
        <dialog class="lt-dialog" aria-label="Job 222-0481">
          <lt-dialog open>
            <dialog class="lt-dialog" open aria-labelledby="placed">
              <h2 id="placed">The order is placed</h2>
            </dialog>
          </lt-dialog>
        </dialog>
      </lt-dialog>
    `)
    await waitUntilSettled()

    expect(messages(warn)).toEqual([])
  })

  it("the dialog whose <details> is closed again each time it is opened", async () => {
    const warn = listen()

    mount(`
      <details id="around">
        <summary>More</summary>
        <lt-dialog open>
          <dialog class="lt-dialog" open aria-labelledby="placed">
            <h2 id="placed">The order is placed</h2>
          </dialog>
        </lt-dialog>
      </details>
    `)
    await waitForPaint()
    const around = document.getElementById("around") as HTMLDetailsElement
    const fight = () => {
      if (around.open) around.open = false
    }
    around.addEventListener("toggle", fight)
    around.open = false
    await waitUntilSettled()
    around.removeEventListener("toggle", fight)

    const said = messages(warn).filter((m) => m.includes("cannot be shown"))
    expect(said).toHaveLength(1)
    expect(said[0]).toContain("each time it is opened")
  })

  it("the session timeout without a <dialog>", async () => {
    const warn = listen()

    mount(`
      <lt-session-timeout>
        <div class="lt-session-timeout__dialog">
          <h2>Your session is ending</h2>
        </div>
      </lt-session-timeout>
    `)
    await waitUntilSettled()

    expect(messages(warn).some((m) => m.includes("<dialog>"))).toBe(true)
  })

  it("the error summary with data-lt-written copied into the template", async () => {
    const warn = listen()

    mount(`
      <lt-error-summary data-lt-written="aria-labelledby" aria-labelledby="t">
        <h2 id="t">There is a problem</h2>
        <ul><li><a href="#x">Enter a date</a></li></ul>
      </lt-error-summary>
      <input id="x">
    `)
    await waitUntilSettled()

    expect(
      messages(warn).some((m) => m.includes("found data-lt-written")),
    ).toBe(true)
  })

  it("the session timeout's dialog without a name", async () => {
    const warn = listen()

    mount(`
      <lt-session-timeout>
        <dialog>
          <p class="lt-session-timeout__text">Your session ends in
            <span class="lt-session-timeout__count" aria-hidden="true"></span>.</p>
          <span class="lt-sr-only" role="status"></span>
          <form method="dialog"><button value="extend">Stay connected</button></form>
        </dialog>
      </lt-session-timeout>
    `)
    await waitUntilSettled()

    expect(messages(warn).some((m) => m.includes("has no name"))).toBe(true)
  })

  it("the session timeout without a count, announcement, description or buttons", async () => {
    const warn = listen()

    mount(`
      <lt-session-timeout>
        <dialog>
          <h2>Your session is ending</h2>
          <p>Your session on the Lattice ends soon.</p>
        </dialog>
      </lt-session-timeout>
    `)
    await waitUntilSettled()

    const said = messages(warn)
    expect(said.some((m) => m.includes(".lt-session-timeout__count"))).toBe(
      true,
    )
    expect(said.some((m) => m.includes("[role=status]"))).toBe(true)
    expect(
      said.some((m) => m.includes(".lt-session-timeout__description")),
    ).toBe(true)
    expect(said.some((m) => m.includes('<form method="dialog">'))).toBe(true)
  })

  it("the suggestion field without a field", async () => {
    // An `<input>` is enough: the component gives it the role. Without a
    // field at all it finds nothing to listen to.
    const warn = listen()

    mount(`
      <lt-suggestion>
        <label class="lt-label">Breaker</label>
        <ul class="lt-suggestion__list"><li>Crowbar</li></ul>
      </lt-suggestion>
    `)
    await waitUntilSettled()

    expect(messages(warn).some((m) => m.includes("combobox"))).toBe(true)
  })

  it("the suggestion field without a listbox", async () => {
    const warn = listen()

    mount(`
      <lt-suggestion>
        <label class="lt-label" for="breaker">Breaker</label>
        <input class="lt-input" id="breaker" role="combobox"
               aria-expanded="false" aria-autocomplete="list" />
      </lt-suggestion>
    `)
    await waitUntilSettled()

    expect(messages(warn).some((m) => m.includes("listbox"))).toBe(true)
  })

  it("the suggestion field without a status element", async () => {
    // The number of matches is announced in the status element. Without it
    // the component stayed silent, and someone who cannot see the screen
    // never learnt that the list narrowed.
    const warn = listen()

    mount(`
      <lt-suggestion>
        <label class="lt-label" for="breaker">Breaker</label>
        <input class="lt-input" id="breaker" role="combobox"
               aria-expanded="false" aria-controls="breakers" aria-autocomplete="list" />
        <ul class="lt-suggestion__list" id="breakers" role="listbox" hidden>
          <li class="lt-suggestion__option" id="breaker-0" role="option">Crowbar</li>
        </ul>
      </lt-suggestion>
    `)
    await waitUntilSettled()

    expect(messages(warn).some((m) => m.includes('[role="status"]'))).toBe(true)
  })

  /*
   * A row added with `cloneNode(true)` of a suggestion the component had
   * wired kept the ids it wrote on the list, the label and the options. The
   * copy's field pointed to the first list, and its list was named after the
   * first field, without a word. A copied mark in `<lt-field>` warns, and
   * the owner chose the warning over wiring the copy again.
   */
  const ROW = `
    <lt-suggestion id="row-1">
      <label class="lt-label" for="breaker-1">Breaker 1</label>
      <input class="lt-input" id="breaker-1" name="breaker" />
      <ul class="lt-suggestion__list"><li>Crowbar</li><li>Needle</li></ul>
      <span class="lt-sr-only" role="status"></span>
    </lt-suggestion>`
  const SHARED = "has an id that another element on the page has too"

  /** A copy of `from` with the ids the app wrote itself changed, as an "Add another" button does. */
  function addRow(from: Element, n: number): HTMLElement {
    const row = from.cloneNode(true) as HTMLElement
    row.id = `row-${n}`
    const label = row.querySelector("label") as HTMLLabelElement
    label.htmlFor = `breaker-${n}`
    label.textContent = `Breaker ${n}`
    ;(row.querySelector("input") as HTMLInputElement).id = `breaker-${n}`
    return row
  }

  it("the suggestion field copied from the page after it was wired", async () => {
    const warn = listen()
    const surface = mount(ROW)
    await waitUntilSettled()

    const copy = addRow(surface.querySelector("lt-suggestion") as Element, 2)
    surface.append(copy)
    await waitUntilSettled()
    // A later update of the copy does not repeat it.
    copy.querySelector("ul")?.append(document.createElement("li"))
    await waitUntilSettled()

    const said = warn.mock.calls.filter((call) =>
      String(call[0]).includes(SHARED),
    )
    expect(said).toHaveLength(1)
    expect(said[0][1]).toBe(copy)
  })

  it("the suggestion field copied from the page and put before it", async () => {
    // Newest row first. The copy then has the ids first in the document, and
    // the first field, whose references now resolve to the copy, is not
    // wired again, since nothing changed inside it.
    const warn = listen()
    const surface = mount(ROW)
    await waitUntilSettled()

    const copy = addRow(surface.querySelector("lt-suggestion") as Element, 2)
    surface.prepend(copy)
    await waitUntilSettled()

    const said = warn.mock.calls.filter((call) =>
      String(call[0]).includes(SHARED),
    )
    expect(said.map((call) => (call[1] as Element).id)).toEqual(["row-2"])
  })

  it("says nothing about two ids that differ only in case, in quirks mode", async () => {
    // A page without a doctype matches `#breaker` on `id="Breaker"` too, and
    // the count found a shared id where there was none.
    const frame = document.createElement("iframe")
    const warned = new Promise<string[]>((resolve) => {
      window.addEventListener("message", function heard(event) {
        if (event.source !== frame.contentWindow) return
        window.removeEventListener("message", heard)
        resolve(event.data as string[])
      })
    })
    const row = (id: string) => `
      <lt-suggestion>
        <label for="${id}">Breaker</label>
        <input id="${id}" name="${id}">
        <ul class="lt-suggestion__list" id="${id}-list"><li id="${id}-a">Crowbar</li></ul>
        <span role="status"></span>
      </lt-suggestion>`
    // A document of its own, from a blob: one from `srcdoc` is never in
    // quirks mode.
    const page = `<html><body>${row("breaker")}${row("Breaker")}
      <script type="module">
        const said = []
        const warn = console.warn
        console.warn = (...args) => { said.push(String(args[0])); warn(...args) }
        const { defineLtSuggestion } = await import("${location.origin}/src/components/frame/suggestion/lt-suggestion.ts")
        defineLtSuggestion()
        const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
        await frames()
        await frames()
        parent.postMessage([document.compatMode, ...said], "*")
      </script></body></html>`
    const address = URL.createObjectURL(new Blob([page], { type: "text/html" }))
    frame.src = address
    document.body.append(frame)
    const [mode, ...said] = await warned
    frame.remove()
    URL.revokeObjectURL(address)

    expect(mode, "not in quirks mode").toBe("BackCompat")
    expect(said.filter((m) => m.includes(SHARED))).toEqual([])
  })

  it("says nothing when a swap puts the new form in before it takes the old one away", async () => {
    // As htmx can, with every id written by the server.
    const warn = listen()
    const FORM = `<form id="order"><lt-suggestion>
      <label class="lt-label" id="breaker-label" for="breaker">Breaker</label>
      <input class="lt-input" id="breaker" name="breaker" aria-controls="breaker-list" />
      <ul class="lt-suggestion__list" id="breaker-list"><li id="breaker-1">Crowbar</li><li id="breaker-2">Needle</li></ul>
      <p class="lt-suggestion__empty" id="breaker-empty" hidden>No matches</p>
      <span class="lt-sr-only" role="status"></span>
    </lt-suggestion></form>`
    const surface = mount(FORM)
    await waitUntilSettled()
    const old = surface.querySelector("#order") as Element
    const template = document.createElement("template")
    template.innerHTML = FORM
    old.before(template.content)
    await new Promise((resolve) => setTimeout(resolve, 0))
    old.remove()
    await waitUntilSettled()

    expect(messages(warn)).toEqual([])
  })

  it("says nothing about a suggestion copied from a template, moved or rendered by React", async () => {
    const warn = listen()
    const surface = mount(
      `<div id="rows">${ROW}</div><div id="elsewhere"></div><template>${ROW}</template>`,
    )
    await waitUntilSettled()

    const template = surface.querySelector("template") as HTMLTemplateElement
    for (const n of [2, 3]) {
      const fragment = template.content.cloneNode(true) as DocumentFragment
      surface
        .querySelector("#rows")
        ?.append(addRow(fragment.querySelector("lt-suggestion") as Element, n))
    }
    surface
      .querySelector("#elsewhere")
      ?.append(surface.querySelector("#row-1") as Element)
    await waitUntilSettled()

    const built = ltReact.suggestion({
      id: "handler",
      keys: ["vesper", "okoro"],
    })
    const App = () =>
      h("lt-suggestion", null, [
        h("label", { ...built.label, key: "l" }, "Handler"),
        h("input", { ...built.control, key: "c", name: "handler" }),
        h(
          "ul",
          { ...built.list, key: "u" },
          built.options.map((option, i) =>
            h("li", { ...option, key: option.id }, ["Vesper", "Okoro"][i]),
          ),
        ),
        h("p", { ...built.empty, key: "e" }, "No matches"),
        h("span", { ...built.status, key: "s" }),
      ])
    const react = document.createElement("div")
    surface.append(react)
    react.innerHTML = renderToString(h(App))
    await waitUntilSettled()
    const root = hydrateRoot(react, h(App))
    await waitUntilSettled()
    root.render(h(App))
    await waitUntilSettled()

    expect(messages(warn)).toEqual([])
    root.unmount()
  })

  it("the popover without a panel", async () => {
    const warn = listen()

    mount(`
      <lt-popover>
        <button class="lt-button">Actions</button>
      </lt-popover>
    `)
    await waitUntilSettled()

    expect(messages(warn).some((m) => m.includes("found no panel"))).toBe(true)
  })

  it("the popover with a panel without an id", async () => {
    // The component never writes an id on the panel, so the button cannot be connected.
    const warn = listen()

    mount(`
      <lt-popover>
        <button class="lt-button">Actions</button>
        <div class="lt-popover">Mark LDG-117 returned</div>
      </lt-popover>
    `)
    await waitUntilSettled()

    const reported = messages(warn).filter((m) =>
      m.includes("the panel has no id"),
    )
    expect(reported).toHaveLength(1)
  })

  it("the popover without a button", async () => {
    // A button outside the panel is enough: the component connects it.
    // Without a single one, or with only one pointing to something else, it
    // finds none.
    const warn = listen()

    mount(`
      <lt-popover>
        <a href="/actions" class="lt-link">Actions</a>
        <div popover id="actions" class="lt-popover">Mark LDG-117 returned</div>
      </lt-popover>
    `)
    await waitUntilSettled()

    expect(messages(warn).some((m) => m.includes("found no button"))).toBe(true)
  })

  it("the error summary with items that link nowhere", async () => {
    const warn = listen()

    mount(`
      <lt-error-summary class="lt-error-summary" role="alert" tabindex="-1">
        <h2 class="lt-error-summary__title">The form has one error</h2>
        <ul class="lt-list"><li>Enter a valid address</li></ul>
      </lt-error-summary>
    `)
    await waitUntilSettled()

    expect(messages(warn).some((m) => m.includes("found no links"))).toBe(true)
  })

  it("the error summary with a heading without an id", async () => {
    // The box takes focus, and the heading names it only through an id the
    // template writes; the component writes none.
    const warn = listen()

    mount(`
      <lt-error-summary class="lt-error-summary" role="alert" tabindex="-1">
        <h2 class="lt-error-summary__title">The form has one error</h2>
        <ul class="lt-list"><li><a href="#fixer-m">Enter the fixer's address with an @</a></li></ul>
      </lt-error-summary>
      <input id="fixer-m">
    `)
    await waitUntilSettled()

    expect(
      messages(warn).filter((m) => m.includes("heading without an id")),
    ).toHaveLength(1)
  })

  it("the error summary with links that point to nothing", async () => {
    // Without a click. A link that leads nowhere is just as broken if nobody
    // tries it, and whoever reads the summary has just failed with a form.
    // Each link reports itself.
    const warn = listen()

    mount(`
      <lt-error-summary class="lt-error-summary" role="alert" tabindex="-1">
        <h2 class="lt-error-summary__title">The form has two errors</h2>
        <ul class="lt-list">
          <li><a href="#does-not-exist">Enter a valid address</a></li>
          <li><a href="#nor-this">Choose a breaker</a></li>
        </ul>
      </lt-error-summary>
    `)
    await waitUntilSettled()

    const said = messages(warn)
    expect(said.some((m) => m.includes("#does-not-exist"))).toBe(true)
    expect(said.some((m) => m.includes("#nor-this"))).toBe(true)
  })

  it("says it once, not once per sync", async () => {
    const warn = listen()

    const surface = mount(`
      <lt-field>
        <label class="lt-label">Fixer's address</label>
      </lt-field>
    `)
    const field = surface.querySelector("lt-field") as HTMLElement
    await waitUntilSettled()

    // Every change to the children triggers a new sync, as a patch does.
    for (let n = 0; n < 5; n += 1) {
      field.append(document.createElement("span"))
      await waitUntilSettled()
    }

    expect(
      messages(warn).filter((m) => m.includes("found no control")),
    ).toHaveLength(1)
  })

  it("also says it only once when the panels arrive one at a time", async () => {
    /*
     * The message must be the same every round.
     *
     * If the numbers were in the text, as in "has 3 tabs but 1 panels", each
     * round would be a new message, and the deduplication was gone: three
     * panels arriving one at a time gave three warnings.
     */
    const warn = listen()

    const surface = mount(`
      <lt-tabs>
        <ul class="lt-tabs__list" aria-label="Parts of the claim">
          <li><a href="#one">One</a></li>
          <li><a href="#two">Two</a></li>
          <li><a href="#three">Three</a></li>
        </ul>
      </lt-tabs>
    `)
    const tabs = surface.querySelector("lt-tabs") as HTMLElement
    await waitUntilSettled()

    // Two of three panels, one at a time. The third tab has no panel throughout.
    for (const id of ["one", "two"]) {
      const panel = document.createElement("section")
      panel.className = "lt-tabs__panel"
      panel.id = id
      tabs.append(panel)
      await waitUntilSettled()
    }

    expect(
      messages(warn).filter((m) => m.includes("tabs without a panel")),
    ).toHaveLength(1)
  })

  it("says nothing about markup that is completed in the next round", async () => {
    /*
     * HTML streamed from a server arrives in chunks, and a break between the
     * label and the field is entirely normal. The component sees its markup
     * the moment it is connected, and there it is half finished. The warning
     * waits until the page has settled, and checks again.
     */
    const warn = listen()

    const surface = mount(`
      <lt-field>
        <label class="lt-label" for="fixer">Fixer's address</label>
      </lt-field>
    `)
    const control = document.createElement("input")
    control.className = "lt-input"
    control.id = "fixer"
    surface.querySelector("lt-field")?.append(control)

    await waitUntilSettled()

    expect(warn).not.toHaveBeenCalled()
  })

  it("says nothing about a part a script puts in an empty element later", async () => {
    // An Astro `client:only` island renders an empty <astro-island>, and its
    // part comes when the island's chunk has loaded, later than any time
    // the warning waits for. The component wires the part when it comes.
    const warn = listen()
    const island = (id: string) => `<astro-island id="${id}"></astro-island>`
    const surface = mount(`
      <lt-field>
        <label class="lt-label" for="deliver">Deliver by</label>
        ${island("field-island")}
        <p class="lt-help-text">The crew needs a day's warning.</p>
      </lt-field>
      <lt-popover>
        <button class="lt-button" type="button" popovertarget="actions">Actions</button>
        ${island("popover-island")}
      </lt-popover>
      <lt-suggestion>
        <label class="lt-label" for="breaker">Breaker</label>
        ${island("suggestion-island")}
        <ul class="lt-suggestion__list"><li>Crowbar</li></ul>
        <span class="lt-sr-only" role="status"></span>
      </lt-suggestion>
      <lt-tabs>
        ${island("tabs-island")}
        <section class="lt-tabs__panel" id="claim">Claim AV-2079-0481</section>
      </lt-tabs>
      <p>Paid unless the death was an <lt-term>${island("term-island")}</lt-term>.</p>
      <lt-error-summary class="lt-error-summary" role="alert" tabindex="-1"
                        data-autofocus="false" aria-labelledby="summary-title">
        <h2 class="lt-error-summary__title" id="summary-title">The form has one error</h2>
        <ul class="lt-list"><li>${island("summary-island")}</li></ul>
      </lt-error-summary>
    `)
    await waitUntilSettled()
    await new Promise((resolve) => setTimeout(resolve, 300))
    await waitUntilSettled()
    expect(messages(warn)).toEqual([])

    const put = (id: string, html: string) => {
      ;(surface.querySelector(`#${id}`) as Element).outerHTML = html
    }
    put("field-island", '<input class="lt-input" id="deliver">')
    put(
      "popover-island",
      '<div class="lt-popover" id="actions" popover>Mark returned</div>',
    )
    put("suggestion-island", '<input class="lt-input" id="breaker">')
    put(
      "tabs-island",
      '<ul class="lt-tabs__list" aria-label="Parts"><li><a href="#claim">Claim</a></li></ul>',
    )
    put("term-island", '<a href="#term-act-of-god">act of God</a>')
    put("summary-island", '<a href="#deliver">Enter the date</a>')
    await waitUntilSettled()

    expect(
      (surface.querySelector("#deliver") as HTMLElement).getAttribute(
        "aria-describedby",
      ),
      "the field did not wire the control that came",
    ).toBeTruthy()
    expect(messages(warn).filter((m) => m.includes("found no"))).toEqual([])
  })

  it("still says that a part is missing where no empty element waits for it", async () => {
    const warn = listen()
    mount(`
      <lt-field>
        <label class="lt-label">Deliver by</label>
        <p class="lt-help-text">The crew needs a day's warning.</p>
        <p class="lt-error-text"></p>
      </lt-field>
      <lt-suggestion>
        <label class="lt-label">Breaker</label>
        <ul class="lt-suggestion__list"></ul>
        <span class="lt-sr-only" role="status"></span>
        <svg aria-hidden="true"><path d="M0 0h1"></path></svg>
      </lt-suggestion>
    `)
    await waitUntilSettled()

    expect(messages(warn).filter((m) => m.includes("found no")).length).toBe(2)
  })

  it("still says that a part is missing beside an empty element of the page's own", async () => {
    // An icon font's <i> and a spacer are empty by design, and no script
    // fills them: they are not a place where a part is still to come.
    const warn = listen()
    mount(`
      <lt-field>
        <label class="lt-label">Deliver by</label>
        <i class="icon icon-calendar" aria-hidden="true"></i>
        <p class="lt-help-text">The crew needs a day's warning.</p>
      </lt-field>
      <lt-dialog>
        <span class="spacer"></span>
        <h2>Confirm the route</h2>
      </lt-dialog>
    `)
    await waitUntilSettled()

    expect(
      messages(warn)
        .filter((m) => m.includes("found no"))
        .sort(),
    ).toEqual([
      expect.stringContaining("lt-dialog: found no <dialog>"),
      expect.stringContaining("lt-field: found no control to connect"),
    ])
  })

  it("says nothing about a part React streams into a Suspense boundary later", async () => {
    // What `renderToReadableStream` writes for a boundary that has not
    // resolved: its content comes in a later chunk, with a script that
    // moves it in, and React may wait 300 ms more to show it.
    const warn = listen()
    const surface = mount(`
      <lt-field>
        <label class="lt-label" for="deliver">Deliver by</label>
        <!--$?--><template id="B:0"></template><!--/$-->
        <p class="lt-help-text">The crew needs a day's warning.</p>
      </lt-field>
    `)
    await waitUntilSettled()
    await new Promise((resolve) => setTimeout(resolve, 300))
    await waitUntilSettled()
    expect(messages(warn)).toEqual([])

    const placeholder = surface.querySelector("template") as Element
    const opening = placeholder.previousSibling as Comment
    placeholder.outerHTML = '<input class="lt-input" id="deliver">'
    opening.data = "$"
    await waitUntilSettled()

    expect(
      (surface.querySelector("#deliver") as HTMLElement).getAttribute(
        "aria-describedby",
      ),
      "the field did not wire the control that came",
    ).toBeTruthy()
    expect(messages(warn).filter((m) => m.includes("found no"))).toEqual([])
  })

  it("says nothing about an empty region the server has not filled", async () => {
    const warn = listen()

    mount(`
      <div>
        <lt-field></lt-field>
        <lt-tabs></lt-tabs>
        <lt-dialog></lt-dialog>
        <lt-popover></lt-popover>
        <lt-suggestion></lt-suggestion>
        <lt-error-summary hidden></lt-error-summary>
        <lt-session-timeout></lt-session-timeout>
      </div>
    `)
    await waitUntilSettled()

    expect(warn).not.toHaveBeenCalled()
  })

  it("says nothing about markup that holds together", async () => {
    const warn = listen()

    mount(`
      <div>
        <lt-field>
          <label class="lt-label" for="fixer">Fixer's address</label>
          <input class="lt-input" id="fixer" />
          <p class="lt-help-text">The board writes to the fixer, never to the crew.</p>
        </lt-field>

        <lt-field>
          <label class="lt-label">Budget <input class="lt-input" type="number" /></label>
        </lt-field>

        <lt-tabs>
          <ul class="lt-tabs__list" aria-label="Parts of the claim">
            <li><a href="#file-claim">Claim</a></li>
            <li><a href="#file-attachments">Attachments</a></li>
          </ul>
          <section class="lt-tabs__panel" id="file-claim"><h2>Claim</h2>Claim AV-2079-0481 was filed on 4 March 2079.</section>
          <section class="lt-tabs__panel" id="file-attachments"><h2>Attachments</h2>Two attachments.</section>
        </lt-tabs>

        <lt-dialog>
          <dialog class="lt-dialog" aria-labelledby="dialog-title">
            <h2 class="lt-dialog__title" id="dialog-title">The order is placed</h2>
            <div class="lt-dialog__body"><p>Job 222-0481 is open to crews.</p></div>
            <form method="dialog" class="lt-dialog__footer">
              <button class="lt-button" value="close">Close</button>
            </form>
          </dialog>
        </lt-dialog>

        <lt-popover>
          <button class="lt-button" aria-expanded="false"
                  aria-controls="actions">Actions</button>
          <div popover id="actions" class="lt-popover__panel">Mark LDG-117 returned</div>
        </lt-popover>

        <lt-suggestion>
          <label class="lt-label" for="breaker">Breaker</label>
          <input class="lt-input" id="breaker" role="combobox"
                 aria-expanded="false" aria-controls="breakers"
                 aria-autocomplete="list" />
          <ul class="lt-suggestion__list" id="breakers" role="listbox" hidden>
            <li class="lt-suggestion__option" id="breaker-0" role="option"
                aria-selected="false">Crowbar</li>
          </ul>
          <span class="lt-sr-only" role="status"></span>
        </lt-suggestion>

        <lt-error-summary class="lt-error-summary" role="alert" tabindex="-1"
                          data-autofocus="false" aria-labelledby="summary-title">
          <h2 class="lt-error-summary__title" id="summary-title">The form has one error</h2>
          <ul class="lt-list"><li><a href="#breaker">Choose a breaker</a></li></ul>
        </lt-error-summary>

        <lt-session-timeout data-ignore-morph>
          <dialog class="lt-session-timeout__dialog" role="alertdialog"
                  aria-labelledby="session-title" aria-describedby="session-description">
            <h2 class="lt-session-timeout__title" id="session-title">Your session is ending</h2>
            <p class="lt-session-timeout__text">Your session on the Lattice ends in
              <span class="lt-session-timeout__count" aria-hidden="true"></span>.</p>
            <span class="lt-sr-only" role="status"></span>
            <span class="lt-session-timeout__description" id="session-description" hidden></span>
            <form method="dialog" class="lt-session-timeout__actions">
              <button class="lt-button" value="extend">Stay connected</button>
              <button class="lt-button" data-variant="secondary" value="logout">Log out</button>
            </form>
          </dialog>
        </lt-session-timeout>
      </div>
    `)
    await waitUntilSettled()

    expect(warn).not.toHaveBeenCalled()
  })
})

/**
 * `lotek check` reports a missing part only where the component does:
 * `ToCome` in `core/src/parts.rs` is the rule of `awaitsContent` in
 * `host-element.ts` once more, since the component cannot load the core and
 * the core cannot see a live page. Each case is markup the two must agree
 * on: a part still to come, in an Astro island or a React boundary, and an
 * empty element that is no such place. A change to one rule and not the
 * other fails here (r1-1, 2026-12-13: the components learnt the rule in
 * 0.52.0, and `lotek check` went on reporting an Astro page).
 */
describe("the check says what the component says about a part still to come", () => {
  const island = "<astro-island></astro-island>"
  const label = '<label class="lt-label" for="deliver">Deliver by</label>'
  const CASES: Record<string, string> = {
    "a field with an island": `<lt-field>${label}${island}</lt-field>`,
    "a field with an island in a box": `<lt-field>${label}<div>${island}</div></lt-field>`,
    "a field with a boundary still to come": `<lt-field>${label}<!--$?--><template id="B:0"></template><!--/$--></lt-field>`,
    "a field with a boundary to be shown": `<lt-field>${label}<!--$~--><template id="B:1"></template><!--/$--></lt-field>`,
    "a field with a boundary left to the browser": `<lt-field>${label}<!--$!--><template></template><!--/$--></lt-field>`,
    "a field with a boundary already shown": `<lt-field>${label}<!--$--><span>Soon</span><!--/$--></lt-field>`,
    "a field with an empty element of its own": `<lt-field>${label}<fancy-input name="codename"></fancy-input></lt-field>`,
    "a field with an element of its own that has text": `<lt-field>${label}<fancy-input>Codename</fancy-input></lt-field>`,
    "a field with an icon": `<lt-field>${label}<i class="icon" aria-hidden="true"></i></lt-field>`,
    "a field with an empty span": `<lt-field>${label}<span></span></lt-field>`,
    "a field with an island in a template": `<lt-field>${label}<template>${island}</template></lt-field>`,
    // Empty is `textContent.trim()`, with the references decoded.
    "a field with an island holding &nbsp;": `<lt-field>${label}<my-x>&nbsp;</my-x></lt-field>`,
    "a field with an island holding &#32;": `<lt-field>${label}<my-x>&#32;</my-x></lt-field>`,
    "a field with an island holding &ensp;": `<lt-field>${label}<my-x>&ensp;</my-x></lt-field>`,
    "a field with an island holding U+3000": `<lt-field>${label}<my-x>\u3000</my-x></lt-field>`,
    "a field with an island holding U+FEFF": `<lt-field>${label}<my-x>\uFEFF</my-x></lt-field>`,
    "a field with an element holding U+0085": `<lt-field>${label}<my-x>\u0085</my-x></lt-field>`,
    "a field with an element holding &#133;": `<lt-field>${label}<my-x>&#133;</my-x></lt-field>`,
    // What the browser parses: HTML in <foreignObject>, text in <noscript>,
    // and a comment that ends with --!>.
    "a field with an island in foreignObject": `<lt-field>${label}<svg><foreignObject>${island}</foreignObject></svg></lt-field>`,
    "a field with an island in MathML text": `<lt-field>${label}<math><mi>${island}</mi></math></lt-field>`,
    "a field with an island in SVG in foreignObject": `<lt-field>${label}<svg><foreignObject><svg>${island}</svg></foreignObject></svg></lt-field>`,
    "a field with an island in noscript": `<lt-field>${label}<noscript>${island}</noscript></lt-field>`,
    "a field with a boundary in noscript": `<lt-field>${label}<noscript><!--$?--><template></template><!--/$--></noscript></lt-field>`,
    "a field with a boundary ending in --!>": `<lt-field>${label}<!--$?--!><template id="B:2"></template><!--/$--></lt-field>`,
    "a field with a boundary in a value": `<lt-field>${label}<p title="<!--$?-->">Soon</p></lt-field>`,
    "a dialog with an island": `<lt-dialog><h2>Confirm</h2>${island}</lt-dialog>`,
    "a dialog with a spacer": `<lt-dialog><span class="spacer"></span><h2>Confirm</h2></lt-dialog>`,
    "a popover with an island": `<lt-popover><button type="button">Actions</button>${island}</lt-popover>`,
    "a popover with no panel": `<lt-popover><button type="button">Actions</button><ul><li>Archive</li></ul></lt-popover>`,
    "a session timeout with an island": `<lt-session-timeout><p>Soon</p>${island}</lt-session-timeout>`,
    "a session timeout with no dialog": `<lt-session-timeout><p>Soon</p></lt-session-timeout>`,
    "a suggestion with an island": `<lt-suggestion><label class="lt-label">Breaker</label>${island}</lt-suggestion>`,
    "a suggestion with no field": `<lt-suggestion><label class="lt-label">Breaker</label><ul class="lt-suggestion__list"><li>Cutter</li></ul></lt-suggestion>`,
    "a field with a placeholder and no label": `<lt-field><input class="lt-input" name="client" placeholder="Client"></lt-field>`,
    "tabs with no tab list": `<lt-tabs><section class="lt-tabs__panel" id="brief">Brief</section></lt-tabs>`,
    "tabs with an island": `<lt-tabs>${island}<section class="lt-tabs__panel" id="notes">Notes</section></lt-tabs>`,
  }
  /** The core's rules for a part the component reports with "found no". */
  const MISSING = new Set([
    "field-without-control",
    "dialog-without-dialog",
    "popover-without-panel",
    "popover-without-button",
    "timeout-without-dialog",
    "suggestion-without-field",
    "field-without-label",
    "tabs-without-tabs",
  ])

  beforeAll(() => {
    defineLtField()
    defineLtPopover()
    defineLtDialog()
    defineLtSessionTimeout()
    defineLtSuggestion()
    defineLtTabs()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("in every case", async () => {
    const core = loadCore(await (await fetch(coreUrl)).arrayBuffer())
    core.loadManifest(JSON.stringify(manifest))
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    const surface = mount(
      Object.values(CASES)
        .map((html, i) => `<section data-case="${i}">${html}</section>`)
        .join(""),
    )
    await waitUntilSettled()
    await new Promise((resolve) => setTimeout(resolve, 300))
    await waitUntilSettled()

    const warned = new Set(
      warn.mock.calls
        .filter((call) => String(call[0]).includes("found no"))
        .map((call) =>
          (call[1] as Element)
            .closest("[data-case]")
            ?.getAttribute("data-case"),
        ),
    )
    const disagree = Object.entries(CASES).flatMap(([name, html], i) => {
      const component = warned.has(String(i))
      const check = core
        .diagnosePage(html)
        .some((finding) => MISSING.has(finding.rule))
      return component === check
        ? []
        : [
            `${name}: the component ${component ? "warns" : "is silent"}, the check ${check ? "reports" : "is silent"}`,
          ]
    })
    expect(disagree).toEqual([])
    // Both sides of the rule are here, or the cases prove nothing.
    expect(warned.size).toBeGreaterThan(0)
    expect(warned.size).toBeLessThan(Object.keys(CASES).length)
    expect(surface.isConnected).toBe(true)
  })
})
