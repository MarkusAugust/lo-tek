/// <reference path="../../../types/css.d.ts" />

import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { server, userEvent } from "vitest/browser"

import {
  expectNoAccessibilityViolations,
  mount,
  waitForPaint,
} from "../../../testing/a11y"
import { goTo, setAddress } from "../../../testing/address"
import { recipePage } from "../../../testing/recipe-pages"
import { blocks } from "../../../testing/recipes"
import { REPLACEMENTS, replace } from "../../../testing/update"
import { table } from "../../css/table/table"
import { defineLtRows, type LtRows } from "./lt-rows"

import "../../../tokens/tokens.css"
import "../../css/sr-only/sr-only.css"
import "../../css/table/table.css"
import "./rows.css"

const get = <T extends HTMLElement = HTMLElement>(selector: string): T => {
  const found = document.querySelector<T>(selector)
  if (!found) throw new Error(`Missing ${selector}`)
  return found
}

/** One record, as the page writes it. `a` is the id and the heading. */
const record = (
  a: string,
  {
    open = false,
    content = `<p>About ${a}</p><input id="${a}-field" aria-label="Note ${a}">`,
    attributes = "",
  } = {},
) => `
  <tbody id="${a}">
    <tr>
      <th scope="rowgroup"><details class="lt-table__opener" ${attributes} ${open ? "open" : ""}><summary>${a}</summary></details></th>
      <td>4 March</td>
    </tr>
    <tr><td colspan="2"><div class="lt-table__content">${content}</div></td></tr>
  </tbody>`

const list = (...records: string[]) =>
  `<table class="lt-table" id="list"><caption>Recoveries</caption><thead><tr><th scope="col">Reference</th><th scope="col">Recovered</th></tr></thead>${records.join("")}</table>`

const opener = (id: string) =>
  get<HTMLDetailsElement>(`#${id} > tr > * > .lt-table__opener`)
const summary = (id: string) =>
  get(`#${id} > tr > * > .lt-table__opener > summary`)
const content = (id: string) => get(`#${id} > tr > td > .lt-table__content`)
/** Whether the reader sees the content: it has a height. */
const shown = (id: string) => content(id).getBoundingClientRect().height > 10
const rows = () => get<LtRows>("lt-rows")
/** An observer has run, and so has what it asked for in the next frame. */
const settled = async () => {
  await waitForPaint()
  await new Promise((resolve) => setTimeout(resolve, 60))
}

describe("rows that open, without the web component", () => {
  it("shows the rest of the record when the opener is pressed", async () => {
    mount(list(record("A"), record("B")))
    expect([shown("A"), shown("B")]).toEqual([false, false])

    await userEvent.click(summary("A"))
    expect([shown("A"), shown("B")]).toEqual([true, false])

    await userEvent.click(summary("A"))
    expect(shown("A")).toBe(false)
  })

  it("opens with Enter and with Space", async () => {
    mount(list(record("A")))
    summary("A").focus()
    await userEvent.keyboard("{Enter}")
    expect(shown("A")).toBe(true)
    await userEvent.keyboard(" ")
    expect(shown("A")).toBe(false)
  })

  it("can be pressed anywhere in the opener's cell", () => {
    mount(list(record("A")))
    const cell = (
      summary("A").closest("th") as HTMLElement
    ).getBoundingClientRect()
    const box = summary("A").getBoundingClientRect()

    expect(box.width).toBeCloseTo(cell.width, 0)
    // The line under the row is the cell's.
    expect(cell.height - box.height).toBeLessThanOrEqual(1.5)
  })

  it("leaves a closed record no taller than a plain row", () => {
    mount(
      `${list(record("A"))}<table class="lt-table"><tbody><tr id="plain"><th scope="row">A</th><td>4 March</td></tr></tbody></table>`,
    )
    const height = (element: Element) => element.getBoundingClientRect().height
    expect(height(get("#A"))).toBeCloseTo(height(get("#plain")), 0)
  })

  it("keeps a record in a table in the content to itself", () => {
    mount(
      list(
        record("A", {
          open: true,
          content: `<table class="lt-table">${record("inner")}</table>`,
        }),
      ),
    )
    expect([shown("A"), shown("inner")]).toEqual([true, false])
    opener("inner").open = true
    expect([shown("A"), shown("inner")]).toEqual([true, true])
    opener("A").open = false
    expect(opener("inner").open).toBe(true)
  })

  it("stripes by record", () => {
    mount(
      list(record("A"), record("B"), record("C")).replace(
        'class="lt-table"',
        'class="lt-table" data-variant="striped"',
      ),
    )
    const surface = (id: string) =>
      getComputedStyle(get(`#${id} > tr`)).backgroundColor
    expect(surface("B")).not.toBe(surface("A"))
    expect(surface("C")).toBe(surface("A"))
  })

  // Open and chosen look the same on a stripe and off it. Under the mouse
  // a record is grey, and a darker grey on a stripe, so on both it differs
  // from what it was.
  for (const state of ["open", "chosen", "under the mouse"])
    it(`shows over the stripe that a record is ${state}`, async () => {
      const box = (id: string) =>
        record(id).replace(
          "<tr>",
          `<tr><td><label class="lt-table__select"><input type="checkbox" id="${id}-box" aria-label="${id}"></label></td>`,
        )
      mount(
        list(box("A"), box("B")).replace(
          'class="lt-table"',
          'class="lt-table" data-variant="striped" data-hoverable',
        ),
      )
      const surface = (id: string) =>
        getComputedStyle(get(`#${id} > tr`)).backgroundColor
      const colours: string[] = []
      const before: string[] = []
      for (const id of ["A", "B"]) {
        before.push(surface(id))
        if (state === "open") opener(id).open = true
        else if (state === "chosen") get<HTMLInputElement>(`#${id}-box`).click()
        else await userEvent.hover(get(`#${id} > tr > td:last-child`))
        colours.push(surface(id))
      }
      if (state === "under the mouse") {
        expect(colours[0]).not.toBe(before[0])
        expect(colours[1]).not.toBe(before[1])
        expect(colours[1]).not.toBe(colours[0])
      } else expect(colours[1]).toBe(colours[0])
    })

  it("is not gone beside something in a flex row", () => {
    mount(
      `<div style="display: flex; inline-size: 600px"><div class="lt-table-scroll" tabindex="0" role="region" aria-label="Recoveries">${list(record("A"))}</div><p>Beside</p></div>`,
    )
    expect(get(".lt-table-scroll").clientWidth).toBeGreaterThan(200)
  })

  it("does not move the columns when a record opens beside a box", () => {
    const box = record("A")
      .replace(
        "<tr>",
        '<tr><td><label class="lt-table__select"><input type="checkbox" aria-label="A"></label></td>',
      )
      .replace('colspan="2"', 'colspan="3"')
    mount(`<div style="inline-size: 1000px">${list(box)}</div>`)
    const widths = () =>
      [...get<HTMLTableRowElement>("#A > tr").cells].map((c) =>
        Math.round(c.getBoundingClientRect().width),
      )
    const before = widths()
    opener("A").open = true
    expect(widths()).toEqual(before)
  })

  it("does not let wide content stretch the table", () => {
    mount(
      `<div style="inline-size: 300px">${list(record("A", { open: true, content: '<div class="lt-table-scroll" tabindex="0" role="region" aria-label="Items"><div style="inline-size: 2000px">Wide</div></div>' }))}</div>`,
    )
    expect(get("#list").getBoundingClientRect().width).toBe(300)
    expect(get(".lt-table-scroll").scrollWidth).toBe(2000)
  })

  it("has the classes from the builder function", () => {
    expect([table.opener, table.content]).toEqual([
      "lt-table__opener",
      "lt-table__content",
    ])
  })
})

describe("lt-rows", () => {
  beforeAll(() => defineLtRows())

  const page = (...records: string[]) =>
    mount(
      `<button type="button" id="outside">Outside</button><lt-rows>${list(...records)}</lt-rows>`,
    )

  for (const way of REPLACEMENTS)
    describe(`an update by ${way}`, () => {
      it("leaves what the reader opened open, and the rest closed", async () => {
        page(record("A"), record("B"))
        await userEvent.click(summary("A"))

        replace(way, "list", list(record("A"), record("B")))
        await settled()

        expect([shown("A"), shown("B")]).toEqual([true, false])
      })

      it("leaves what the reader closed closed", async () => {
        page(record("A", { open: true }))
        await userEvent.click(summary("A"))
        expect(shown("A")).toBe(false)

        replace(way, "list", list(record("A", { open: true })))
        await settled()

        expect(shown("A")).toBe(false)
      })

      it("finds the record again in another order", async () => {
        page(record("A"), record("B"))
        await userEvent.click(summary("B"))

        replace(way, "list", list(record("C"), record("B"), record("A")))
        await settled()

        expect(["A", "B", "C"].map(shown)).toEqual([false, true, false])
      })

      it("keeps the focus on the opener of a record that is moved", async () => {
        page(record("A"), record("B"))
        summary("A").focus()
        replace(way, "list", list(record("B"), record("A")))
        await settled()
        expect(document.activeElement).toBe(summary("A"))
      })

      it("follows the server when it says something new", async () => {
        page(record("A"), record("B"))
        await userEvent.click(summary("B"))

        replace(way, "list", list(record("A", { open: true }), record("B")))
        await settled()
        expect([shown("A"), shown("B")]).toEqual([true, true])

        // And closes what it opened itself.
        replace(way, "list", list(record("A"), record("B")))
        await settled()
        expect([shown("A"), shown("B")]).toEqual([false, true])
      })

      it("follows a word that first agreed with the reader, and then changed", async () => {
        page(record("A"), record("B", { open: true }))
        await userEvent.click(summary("A"))
        await userEvent.click(summary("B"))
        expect([shown("A"), shown("B")]).toEqual([true, false])

        replace(way, "list", list(record("A", { open: true }), record("B")))
        await settled()
        expect([shown("A"), shown("B")]).toEqual([true, false])

        replace(way, "list", list(record("A"), record("B", { open: true })))
        await settled()
        expect([shown("A"), shown("B")]).toEqual([false, true])
      })

      it("keeps the one the reader opened in a group where the server opens another", async () => {
        const one = { attributes: 'name="one"' }
        const sent = () =>
          list(record("A", { ...one, open: true }), record("B", one))
        page(record("A", { ...one, open: true }), record("B", one))
        await userEvent.click(summary("B"))
        await settled()
        expect([shown("A"), shown("B")]).toEqual([false, true])

        for (let i = 0; i < 2; i++) {
          replace(way, "list", sent())
          await settled()
          expect([shown("A"), shown("B")]).toEqual([false, true])
        }
      })

      it("remembers a record that was away", async () => {
        page(record("A"), record("B"))
        await userEvent.click(summary("A"))

        replace(way, "list", list())
        await settled()
        replace(way, "list", list(record("A"), record("B")))
        await settled()

        expect([shown("A"), shown("B")]).toEqual([true, false])
      })

      it("moves the focus to the opener when the server closes the record around it", async () => {
        page(record("A"))
        replace(way, "list", list(record("A", { open: true })))
        await settled()
        get("#A-field").focus()

        replace(way, "list", list(record("A")))
        await settled()

        expect(document.activeElement).toBe(summary("A"))
      })

      it("follows the server every time with server-controlled", async () => {
        page(record("A"))
        rows().setAttribute("server-controlled", "")
        await userEvent.click(summary("A"))
        expect(shown("A")).toBe(true)

        replace(way, "list", list(record("A")))
        await settled()

        expect(shown("A")).toBe(false)
      })

      it("keeps the focus in a field in the record", async () => {
        page(record("A"), record("B"))
        await userEvent.click(summary("A"))
        get("#A-field").focus()

        replace(way, "list", list(record("A"), record("B")))
        await settled()

        expect(document.activeElement?.id).toBe("A-field")
      })

      it("leaves a reader who is somewhere else alone", async () => {
        page(record("A"))
        await userEvent.click(summary("A"))
        get("#A-field").focus()
        get("#outside").focus()

        replace(way, "list", list(record("A")))
        await settled()

        expect(document.activeElement?.id).toBe("outside")
      })
    })

  it("moves the focus to the opener when what had it is gone", async () => {
    page(record("A"))
    await userEvent.click(summary("A"))
    get("#A-field").focus()

    replace("outerHTML", "list", list(record("A", { content: "<p>Sent</p>" })))
    await settled()

    expect(document.activeElement).toBe(summary("A"))
  })

  it("does not take the focus back when the reader left with a press on the page", async () => {
    page(record("A"))
    await userEvent.click(summary("A"))
    get("#A-field").focus()
    ;(document.activeElement as HTMLElement).blur()
    await settled()

    replace("outerHTML", "list", list(record("A")))
    await settled()

    expect(document.activeElement).toBe(document.body)
  })

  it("lets the app close what the reader opened, and keeps it closed", async () => {
    page(record("A"))
    await userEvent.click(summary("A"))
    await settled()

    opener("A").open = false
    await settled()
    expect(shown("A")).toBe(false)

    replace("Datastar", "list", list(record("A")))
    await settled()
    expect(shown("A")).toBe(false)
  })

  it("does not bring the reader back to what the app replaced in the content", async () => {
    page(record("A"))
    await userEvent.click(summary("A"))
    get("#A-field").focus()
    content("A").innerHTML = "<p>Saved</p>"
    await settled()

    replace("Datastar", "list", list(record("A", { content: "<p>Saved</p>" })))
    await settled()

    expect(document.activeElement).toBe(document.body)
  })

  it("lets a table that is moved out show its content", async () => {
    page(record("A"))
    await settled()
    document.body.append(get("#list"))
    await settled()
    opener("A").open = true
    expect(shown("A")).toBe(true)
    get("#list").remove()
  })

  it("takes a change the app makes for the app's, also right after a press it stopped", async () => {
    page(record("A"))
    summary("A").addEventListener("click", (event) => event.preventDefault(), {
      once: true,
    })
    await userEvent.click(summary("A"))
    expect(shown("A")).toBe(false)
    await settled()

    opener("A").open = true
    await settled()
    // The server's word, so the server takes it back.
    replace("Datastar", "list", list(record("A")))
    await settled()
    expect(shown("A")).toBe(false)
  })

  it("opens and closes every record in its own table", async () => {
    page(
      record("A", {
        content: `<table class="lt-table">${record("inner")}</table>`,
      }),
      record("B"),
    )
    rows().openAll()
    expect(["A", "B"].map(shown)).toEqual([true, true])
    expect(shown("inner")).toBe(false)

    replace(
      "Datastar",
      "list",
      list(
        record("A", {
          content: `<table class="lt-table">${record("inner")}</table>`,
        }),
        record("B"),
      ),
    )
    await settled()
    expect(["A", "B"].map(shown)).toEqual([true, true])

    rows().closeAll()
    expect(["A", "B"].map(shown)).toEqual([false, false])
  })

  it("takes the focus out of a record closeAll() closes", async () => {
    page(record("A"), record("B"))
    rows().openAll()
    get("#B-field").focus()
    rows().closeAll()
    expect(document.activeElement).toBe(summary("B"))
  })

  it("lets the browser have one open at a time", async () => {
    const one = { attributes: 'name="one"' }
    page(record("A", one), record("B", one))
    await userEvent.click(summary("A"))
    await userEvent.click(summary("B"))
    await settled()
    expect(["A", "B"].map(shown)).toEqual([false, true])

    replace("Datastar", "list", list(record("A", one), record("B", one)))
    await settled()
    expect(["A", "B"].map(shown)).toEqual([false, true])
  })

  it("marks closed content for find in page, and keeps its row out of the tree", async () => {
    page(record("A"))
    await settled()
    const row = content("A").closest("tr")
    expect(content("A").getAttribute("hidden")).toBe("until-found")
    expect(row?.getAttribute("aria-hidden")).toBe("true")

    await userEvent.click(summary("A"))
    await settled()
    expect(content("A").hasAttribute("hidden")).toBe(false)
    expect(row?.hasAttribute("aria-hidden")).toBe(false)
  })

  it("opens the record for what find in page found", async () => {
    page(record("A"))
    await settled()
    content("A").dispatchEvent(new Event("beforematch", { bubbles: true }))
    await settled()
    expect(opener("A").open).toBe(true)
    expect(shown("A")).toBe(true)
  })

  /*
   * The browser reveals a match from the inside out: it sends `beforematch` to
   * the record's content, removes `hidden` itself, and goes on to what is
   * around the table, a closed `<details>` or a panel hidden with
   * `until-found`, such as a tab's. Chromium and WebKit stop when `hidden` is
   * already gone when the event is done. The component removed it in the
   * event, so the record opened inside something that stayed closed, and the
   * match was not seen. A real click on a link reveals as find in page does;
   * `hashchange` is stopped, as find in page sends none, so it is
   * `beforematch` that has to open the record.
   */
  for (const [around, before, after] of [
    [
      "a closed <details>",
      '<details class="lt-accordion" id="around"><summary>Recoveries</summary><div class="lt-accordion__content">',
      "</div></details>",
    ],
    [
      'a panel hidden with hidden="until-found"',
      '<section id="around" hidden="until-found">',
      "</section>",
    ],
  ])
    it(`lets find in page open ${around} around the table too`, async () => {
      const stop = (e: Event) => e.stopImmediatePropagation()
      window.addEventListener("hashchange", stop, true)
      try {
        mount(
          `${before}<lt-rows>${list(record("A"), record("B"))}</lt-rows>${after}<a href="#A-field" id="to-field">The note on A</a>`,
        )
        await settled()
        await userEvent.click(get("#to-field"))
        await settled()
      } finally {
        window.removeEventListener("hashchange", stop, true)
        history.replaceState(null, "", location.pathname + location.search)
      }
      expect({
        record: opener("A").open,
        other: opener("B").open,
        seen: get("#A-field").checkVisibility(),
      }).toEqual({ record: true, other: false, seen: true })
    })

  describe("a form that stops on a field in a closed record", () => {
    const field = (id: string, attributes = "") =>
      `<input id="${id}" required aria-label="${id}" ${attributes}>`
    const form = () => {
      mount(
        `<form id="sends"><lt-rows>${list(record("A", { content: field("a1") }), record("B", { content: field("b1") }))}</lt-rows><input id="other" aria-label="Other"><button id="send">Send</button></form><input id="elsewhere" aria-label="Elsewhere">`,
      )
      return get<HTMLFormElement>("form")
    }

    for (const [how, send] of Object.entries({
      "a press on the button": () => userEvent.click(get("#send")),
      // What the page tells an app that sends the form from a script to do
      // in place of `requestSubmit()`, which the component does not follow.
      "click() on the button from a script": () => get("#send").click(),
      "Enter on the button": async () => {
        get("#send").focus()
        await userEvent.keyboard("{Enter}")
      },
      "Enter in another field": async () => {
        get("#other").focus()
        await userEvent.keyboard("{Enter}")
      },
    }))
      it(`opens the first one on ${how}, and goes to it`, async () => {
        form()
        await settled()
        await send()
        await settled()
        expect([shown("A"), shown("B")]).toEqual([true, false])
        expect(document.activeElement?.id).toBe("a1")
      })

    it("finds a field tied to its form with an attribute", async () => {
      mount(
        `<form id="far"><button id="send">Send</button></form><lt-rows>${list(record("A", { content: field("a1", 'form="far"') }), record("B", { content: field("b1", 'form="far"') }))}</lt-rows>`,
      )
      await settled()
      await userEvent.click(get("#send"))
      await settled()
      expect([shown("A"), shown("B")]).toEqual([true, false])
      expect(document.activeElement?.id).toBe("a1")
    })

    it("opens nothing on a press on a button that does not submit, when the app asks in the same task", async () => {
      const sends = form()
      get("#other").insertAdjacentHTML(
        "afterend",
        '<button type="button" id="check">Check</button>',
      )
      await settled()
      get("#check").addEventListener("click", () => sends.checkValidity())
      await userEvent.click(get("#check"))
      await settled()
      expect([shown("A"), shown("B")]).toEqual([false, false])
      expect(document.activeElement?.id).not.toBe("a1")
    })

    it("opens nothing when the app asks while the reader types", async () => {
      const sends = form()
      await settled()
      get("#elsewhere").addEventListener("input", () => sends.checkValidity())
      // Not a click: Firefox still shows the message from the test before, and
      // that takes the first one, with the component or without.
      const typed = get<HTMLInputElement>("#elsewhere")
      typed.focus()
      await userEvent.keyboard("x")
      await settled()
      expect(typed.value).toBe("x")
      expect([shown("A"), shown("B")]).toEqual([false, false])
      expect(document.activeElement?.id).toBe("elsewhere")
    })
  })

  describe("a link", () => {
    afterEach(() =>
      history.replaceState(null, "", location.pathname + location.search),
    )

    for (const [what, hash] of [
      ["to something in a closed record", "#A-field"],
      ["to the record", "#A"],
    ])
      it(`${what} opens it`, async () => {
        page(record("A"), record("B"))
        await settled()
        location.hash = hash
        await settled()
        expect(["A", "B"].map(shown)).toEqual([true, false])
      })
  })

  describe("an address with a record in it", () => {
    afterEach(() =>
      history.replaceState(null, "", location.pathname + location.search),
    )

    it("does not open again what the reader closed, when the region is written anew", async () => {
      page(record("A"))
      location.hash = "#A"
      await settled()
      expect(shown("A")).toBe(true)
      await userEvent.click(summary("A"))

      const region = rows().parentElement as HTMLElement
      const html = `<lt-rows>${list(record("A"))}</lt-rows>`
      region.innerHTML = html
      await settled()

      expect(shown("A")).toBe(false)
    })

    it("opens it again when the same link is pressed again", async () => {
      page(record("A"))
      rows().insertAdjacentHTML("afterend", '<a href="#A" id="link">A</a>')
      await userEvent.click(get("#link"))
      await settled()
      await userEvent.click(summary("A"))
      expect(shown("A")).toBe(false)

      await userEvent.click(get("#link"))
      await settled()
      expect(shown("A")).toBe(true)
    })

    it("opens it in a table that is filled in later", async () => {
      mount("<lt-rows></lt-rows>")
      location.hash = "#later"
      await settled()
      rows().innerHTML = list(record("later"))
      await settled()
      expect(shown("later")).toBe(true)
    })
  })

  it("says so when there is no table, and when a record has no id", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      mount(`<lt-rows><p>Nothing</p></lt-rows>`)
      await vi.waitFor(() =>
        expect(warn.mock.calls.flat().join()).toContain("found no <table>"),
      )
      warn.mockClear()
      mount(`<lt-rows>${list(record("A").replace('id="A"', ""))}</lt-rows>`)
      await vi.waitFor(() =>
        expect(warn.mock.calls.flat().join()).toContain("has no id"),
      )
      warn.mockClear()
      mount("<lt-rows></lt-rows>")
      page(record("A"))
      await settled()
      await settled()
      expect(warn).not.toHaveBeenCalled()
    } finally {
      warn.mockRestore()
    }
  })

  it("is a box to nobody", () => {
    page(record("A"))
    expect(getComputedStyle(rows()).display).toBe("contents")
  })

  it("works as the page's recipe is written", async () => {
    const recipe = blocks(recipePage("rows"), {
      tab: "Plain HTML",
      lang: "html",
    }).find((b) => b.includes("<lt-rows>"))
    if (!recipe) throw new Error("the page has no recipe with <lt-rows>")
    mount(recipe.replace(/<script[\s\S]*<\/script>/, ""))
    await userEvent.click(summary("LR-2079-0112"))
    expect(["LR-2079-0112", "LR-2079-0113"].map(shown)).toEqual([true, false])
    await waitForPaint()
    await expectNoAccessibilityViolations()
  })

  it.skipIf(server.browser === "firefox")(
    "opens four hundred records without being felt",
    async () => {
      page(
        ...Array.from({ length: 400 }, (_, i) =>
          record(`r${i}`, { content: "<p>Text</p>" }),
        ),
      )
      await settled()
      const start = performance.now()
      rows().openAll()
      await waitForPaint()
      expect(performance.now() - start).toBeLessThan(1500)
    },
  )
})

/*
 * The page is opened at a record, or at something in one, and the user goes
 * on to a field further down and types before the record can open: the
 * script comes late, or the table is filled in later. The record opened,
 * and the page was scrolled back up to it, away from the field. It scrolls
 * only when nobody has acted: the focus is on `<body>`, or on a field the
 * page gave it with `autofocus` and the user has not typed in. The record
 * opens either way.
 */
describe("lt-rows and an address read after the user has acted", () => {
  afterEach(() => setAddress(""))

  let count = 0
  const records = (id: string) => `
    <table>
      <tbody id="${id}">
        <tr><th><details class="lt-table__opener"><summary>${id}</summary></details></th></tr>
        <tr><td><div class="lt-table__content"><p id="${id}-kin">Next of kin: not found.</p></div></td></tr>
      </tbody>
    </table>`
  function arrived(field = "", filled = true) {
    const tag = `late-rows-${++count}`
    const id = `R${count}`
    mount(`
      <${tag}>${filled ? records(id) : ""}</${tag}>
      <div style="block-size: 3000px">The rest.</div>
      <label for="note">Note</label> <input id="note"${field}>`)
    return {
      tag,
      id,
      host: () => document.querySelector(tag) as HTMLElement,
      note: document.getElementById("note") as HTMLInputElement,
    }
  }
  const inView = (element: Element) => {
    const box = element.getBoundingClientRect()
    return box.top >= 0 && box.bottom <= innerHeight
  }
  const opened = () =>
    (document.querySelector("details") as HTMLDetailsElement).open
  const later = () => new Promise((resolve) => setTimeout(resolve, 300))

  it("opens the record and shows it when nobody has acted", async () => {
    const { tag, id } = arrived()
    await goTo(`#${id}-kin`)
    scrollTo(0, 2000)
    ;(document.activeElement as HTMLElement | null)?.blur()
    defineLtRows(tag)
    await later()

    expect(opened()).toBe(true)
    expect(inView(document.getElementById(`${id}-kin`) as HTMLElement)).toBe(
      true,
    )
  })

  it("opens the record and shows it when the focus is where the page put it with autofocus", async () => {
    const { tag, id, note } = arrived(" autofocus")
    await goTo(`#${id}-kin`)
    // The browser gives the field the focus at a rendering of its own, as it
    // does on a page that loads.
    await waitForPaint()
    await waitForPaint()
    scrollTo(0, 2000)
    note.focus({ preventScroll: true })
    defineLtRows(tag)
    await later()

    expect(opened()).toBe(true)
    expect(inView(document.getElementById(`${id}-kin`) as HTMLElement)).toBe(
      true,
    )
  })

  for (const how of ["the script comes late", "the table is filled in later"])
    it(`opens the record and leaves the user at the field when ${how}`, async () => {
      const filled = how === "the script comes late"
      const { tag, id, host, note } = arrived("", filled)
      if (!filled) defineLtRows(tag)
      await goTo(`#${id}-kin`)
      note.scrollIntoView({ block: "center" })
      await userEvent.click(note)
      await userEvent.keyboard("ma")
      const before = Math.round(scrollY)

      if (filled) defineLtRows(tag)
      else host().innerHTML = records(id)
      await later()
      // Read before the typing, which scrolls the field into view again.
      const after = Math.round(scrollY)
      await userEvent.keyboard("sk")

      expect(opened()).toBe(true)
      expect(document.activeElement).toBe(note)
      expect(note.value).toBe("mask")
      // WebKit has no scroll anchoring, so a record that opens above can
      // push the field down a little: a margin, and not the field in view.
      expect(after).toBeGreaterThanOrEqual(before - 50)
    })

  // A search field the page gave `autofocus`, and the user typing in it.
  it("opens the record and leaves the user at the autofocus field the user typed in", async () => {
    const { tag, id, note } = arrived(" autofocus")
    await goTo(`#${id}-kin`)
    await waitForPaint()
    await waitForPaint()
    note.scrollIntoView({ block: "center" })
    note.focus({ preventScroll: true })
    await userEvent.keyboard("ma")
    const before = Math.round(scrollY)

    defineLtRows(tag)
    await later()
    const after = Math.round(scrollY)
    await userEvent.keyboard("sk")

    expect(opened()).toBe(true)
    expect(document.activeElement).toBe(note)
    expect(note.value).toBe("mask")
    expect(after).toBeGreaterThanOrEqual(before - 50)
  })
})
