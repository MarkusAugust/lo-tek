import { describe, expect, it } from "vitest"

import { lt } from "./lt"
import { lt as ltReact } from "./react"
import parity from "./to-html.cases.json"

/** What the browser reads back from a tag with the attributes written in it. */
function read(attributes: string): Record<string, string> {
  const template = document.createElement("template")
  template.innerHTML = `<div ${attributes}><i></i>`
  // Nothing of it got out of the tag: the next element is the one after it.
  expect(template.content.querySelectorAll("*")).toHaveLength(2)
  return values(template.content.firstElementChild as Element)
}

const values = (element: Element) =>
  Object.fromEntries([...element.attributes].map((a) => [a.name, a.value]))

describe("lt.toHtml", () => {
  it("writes a builder function and the template's own attributes into a tag", () => {
    expect(
      lt.toHtml(lt.button({ variant: "ghost" }), {
        name: "close",
        disabled: false,
      }),
    ).toBe('class="lt-button" data-variant="ghost" name="close"')
    expect(lt.toHtml(lt.button(), { name: "close", disabled: true })).toBe(
      'class="lt-button" name="close" disabled',
    )
  })

  it.each(parity.cases)("writes $html, as Kotlin does", ({ sets, html }) => {
    expect(lt.toHtml(...(sets as Record<string, string | boolean>[]))).toBe(
      html,
    )
  })

  it("gives the browser the same attributes as lt.setAttributes", () => {
    const { control } = lt.field({
      id: "fixer",
      required: "text",
      help: true,
      error: true,
      invalid: true,
      disabled: true,
    })
    const element = document.createElement("div")
    lt.setAttributes(element, lt.input({ type: "email" }), control)

    expect(Object.keys(values(element)).length).toBeGreaterThan(5)
    expect(read(lt.toHtml(lt.input({ type: "email" }), control))).toEqual(
      values(element),
    )
  })

  it("keeps a value with quotes and tags inside the attribute", () => {
    const set = {
      value: `"><script>alert('1')</script> &quot; &`,
      title: `' onfocus='x`,
    }
    expect(read(lt.toHtml(set))).toEqual(set)
  })

  it("leaves out what has no value, and does not lose an earlier one to it", () => {
    expect(lt.toHtml({ hidden: undefined, title: null, open: false })).toBe("")
    expect(
      lt.toHtml({ name: "a", title: "b" }, { name: undefined, title: null }),
    ).toBe('name="a" title="b"')
  })

  it("lets false in a later set take a flag away", () => {
    const on = lt.switchControl({ disabled: true })
    expect(read(lt.toHtml(on))).toHaveProperty("disabled")
    expect(read(lt.toHtml(on, { disabled: false }))).not.toHaveProperty(
      "disabled",
    )
  })

  it("keeps the component's class when the one beside it is off", () => {
    for (const off of [false, undefined, null])
      expect(lt.toHtml(lt.card(), { class: off })).toBe('class="lt-card"')
  })

  it("leaves out false on an aria attribute that holds ids or text", () => {
    // `aria-describedby="false"` points at an element with the id `false`,
    // and `aria-label="false"` names the element "false". Only the states
    // whose values are true and false take the word.
    expect(lt.toHtml({ "aria-describedby": false })).toBe("")
    expect(lt.toHtml({ "aria-label": false, "aria-hidden": false })).toBe(
      'aria-hidden="false"',
    )
    expect(lt.toHtml({ "aria-pressed": true, "aria-current": false })).toBe(
      'aria-pressed="true" aria-current="false"',
    )
  })

  it("writes true and false where the attribute is a word and not a flag", () => {
    // Without a value, or left out, `aria-expanded` says that the button
    // opens nothing: both states have to be written.
    expect(lt.toHtml({ "aria-expanded": false })).toBe('aria-expanded="false"')
    expect(lt.toHtml({ "aria-expanded": true })).toBe('aria-expanded="true"')
    // React's spelling of it is the same attribute.
    expect(lt.toHtml({ spellCheck: false })).toBe('spellCheck="false"')

    const box = document.createElement("div")
    const image = (set: Record<string, boolean>) => {
      box.innerHTML = `<img ${lt.toHtml(set)}>`
      return box.firstElementChild as HTMLElement
    }
    // An image can be dragged unless it says otherwise, and a <div> cannot.
    expect(image({ draggable: false }).draggable).toBe(false)
    expect(image({ spellcheck: false }).spellcheck).toBe(false)
    expect(image({ contenteditable: false }).contentEditable).toBe("false")
    box.innerHTML = `<div ${lt.toHtml({ draggable: true })}></div>`
    expect((box.firstElementChild as HTMLElement).draggable).toBe(true)
  })

  it("writes numbers, zero included", () => {
    expect(lt.toHtml({ tabindex: 0, value: 12.5 })).toBe(
      'tabindex="0" value="12.5"',
    )
  })

  it("writes the attribute names the libraries use as they are", () => {
    const set = {
      "data-on:click__debounce.500ms": "@post('/jobs')",
      "hx-on::after-request": "x()",
      "@click.prevent": "open = !open",
      ":title": "{ a: b }",
    }
    expect(read(lt.toHtml(set))).toEqual(set)
  })

  it.each([
    "",
    "a b",
    "a\n",
    'x"',
    "x'",
    "x>",
    "x/",
    "x=1 onclick",
    "<b",
    "a\u0000",
  ])("refuses the attribute name %j, which would become something else", (name) => {
    expect(() => lt.toHtml({ [name]: "v" })).toThrow(/not the name/)
    // Also where it would be left out, so it is found the first time.
    expect(() => lt.toHtml({ [name]: undefined })).toThrow(/not the name/)
  })

  it("refuses what cannot be written as text", () => {
    const write = (set: object) => () =>
      lt.toHtml(set as Record<string, string>)
    expect(write({ onclick: () => {} })).toThrow(/onclick is a function/)
    expect(write({ style: { color: "red" } })).toThrow(/style is an object/)
    expect(write({ class: ["a", "b"] })).toThrow(/class is an object/)
  })

  it("refuses the names only React has, and says what to write", () => {
    expect(() => lt.toHtml(ltReact.button())).toThrow(/className.*Write class/)
    expect(() => lt.toHtml({ htmlFor: "a" })).toThrow(/htmlFor.*Write for/)
    expect(() => lt.toHtml({ defaultValue: "a" })).toThrow(
      /defaultValue.*Write value/,
    )
  })

  it("writes the HTML names for the sets from /react", () => {
    expect(
      ltReact.toHtml(ltReact.field({ id: "fixer" }).label, ltReact.srOnly(), {
        tabIndex: 0,
      }),
    ).toBe('class="lt-label lt-sr-only" for="fixer" tabindex="0"')
  })
})
