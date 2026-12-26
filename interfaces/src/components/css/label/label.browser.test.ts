/// <reference path="../../../types/css.d.ts" />

import { beforeEach, describe, expect, it } from "vitest"
import {
  expectNoAccessibilityViolations,
  mount,
  waitForPaint,
} from "../../../testing/a11y"
import { color } from "../../../testing/color"

import "../../../tokens/tokens.css"
import "./label.css"
import "../checkbox/checkbox.css"
import "../error-text/error-text.css"
import "../file-upload/file-upload.css"
import "../help-text/help-text.css"
import "../input/input.css"
import "../radio/radio.css"
import "../search/search.css"
import "../select/select.css"
import "../sr-only/sr-only.css"
import "../switch/switch.css"
import "../textarea/textarea.css"
import "../../frame/field/field.css"
import "../../frame/suggestion/suggestion.css"

function css(id: string, pseudo?: string) {
  const element = document.getElementById(id)
  if (!(element instanceof HTMLElement)) {
    throw new Error(`Missing element #${id}`)
  }

  return getComputedStyle(element, pseudo)
}

describe("lt-label", () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <label id="default" class="lt-label" for="a">Name</label>
      <label id="required-symbol" class="lt-label" data-required="symbol" for="b">Email</label>
      <label id="required-text" class="lt-label" data-required="text" for="e">Phone</label>
      <label id="optional" class="lt-label" data-optional="" for="c">Address</label>
      <label id="disabled" class="lt-label" aria-disabled="true" for="d">Description</label>
    `
  })

  it("default: correct color and weight", () => {
    const label = css("default")
    expect(label.color).toBe(color("--lt-color-neutral-text-strong"))
    expect(label.fontWeight).toBe("600")
  })

  it("disabled: muted color", () => {
    const label = css("disabled")
    expect(label.color).toBe(color("--lt-color-neutral-text-subtle"))
  })

  it("required symbol: ::after has danger color", () => {
    const after = css("required-symbol", "::after")
    expect(after.color).toBe(color("--lt-color-danger-text"))
    expect(after.content).toBe('" *"')
  })

  it("required text: ::after shows (required) in danger color", () => {
    const after = css("required-text", "::after")
    expect(after.color).toBe(color("--lt-color-danger-text"))
    expect(after.content).toBe('" (required)"')
  })

  it("optional: ::after has muted color", () => {
    const after = css("optional", "::after")
    expect(after.color).toBe(color("--lt-color-neutral-text-subtle"))
  })
})

describe("lt-label accessibility", () => {
  it("connects the label to the field in every marker", async () => {
    mount(`
      <label class="lt-label" for="a11y-codename">Codename</label>
      <input class="lt-input" id="a11y-codename" type="text" />

      <label class="lt-label" data-required="symbol" for="a11y-fixer">Fixer's address</label>
      <input class="lt-input" id="a11y-fixer" type="email" required />

      <label class="lt-label" data-required="text" for="a11y-contact">Contact number</label>
      <input class="lt-input" id="a11y-contact" type="tel" required />

      <label class="lt-label" data-optional="" for="a11y-entry">Entry point</label>
      <input class="lt-input" id="a11y-entry" type="text" />
    `)

    await waitForPaint()
    await expectNoAccessibilityViolations()
  })
})

describe("the text in the marker can be replaced", () => {
  it("is English when the variables are not set", () => {
    mount(`
      <label id="req" class="lt-label" data-required="text">Name</label>
      <label id="opt" class="lt-label" data-optional>Middle name</label>
    `)

    expect(css("req", "::after").content).toBe('" (required)"')
    expect(css("opt", "::after").content).toBe('" (optional)"')
  })

  it("reads the text from the variables, so it can be translated", () => {
    // A package cannot ship every language, so the text belongs to the app.
    // `:lang(nb)` is one way, a variable set from i18next another. The
    // values differ from the defaults, so the test fails if the variables
    // are not read. The Norwegian texts are deliberate: they are the
    // translation.
    mount(`
      <div style="--lt-label-required-text: ' (påkrevd)'; --lt-label-optional-text: ' (valgfri)'; --lt-label-required-symbol: ' †'">
        <label id="req" class="lt-label" data-required="text">Name</label>
        <label id="opt" class="lt-label" data-optional>Middle name</label>
        <label id="sym" class="lt-label" data-required>Email</label>
      </div>
    `)

    expect(css("req", "::after").content).toBe('" (påkrevd)"')
    expect(css("opt", "::after").content).toBe('" (valgfri)"')
    expect(css("sym", "::after").content).toBe('" †"')
  })
})

const box = (id: string) =>
  (document.getElementById(id) as HTMLElement).getBoundingClientRect()

/**
 * The focus ring is drawn up to 4 pixels outside the control, so with less
 * room it lies over the letters of the label.
 */
describe("the room between the label and what it names", () => {
  const input = `<input class="lt-input" id="control" type="text" />`
  const label = `<label class="lt-label" id="over" for="control">Fixer's agency</label>`
  const help = `<p class="lt-help-text" id="help">The board writes to it.</p>`
  const error = `<p class="lt-error-text" id="error">Enter the agency.</p>`

  for (const [name, html] of Object.entries({
    "an input": label + input,
    "a date": `${label}<input class="lt-input" id="control" type="date" />`,
    "a select": `${label}<select class="lt-select" id="control"><option>Tidewall</option></select>`,
    "a textarea": `${label}<textarea class="lt-textarea" id="control"></textarea>`,
    "a search field": `${label}<input class="lt-input lt-search" id="control" type="search" />`,
    "a file upload": `${label}<input class="lt-file-upload" id="control" type="file" />`,
    "a search field with a button beside it": `${label}<div class="lt-search-row">
      <input class="lt-input lt-search" id="control" type="search" /><button>Search</button></div>`,
    "a control in an element of the page's own": `${label}<div style="display: flex"><span>EB</span>${input}</div>`,
    "a label in an element of the page's own": `<div>${label}</div>${input}`,
    "a field in <lt-field>": `<lt-field>${label}${input}</lt-field>`,
    "a label without the class in <lt-field>": `<lt-field><label id="over" for="control">Fixer's agency</label>${input}</lt-field>`,
    "a suggestion": `<lt-suggestion>${label}${input}<ul class="lt-suggestion__list"><li>Coldmere</li></ul></lt-suggestion>`,
    "a checkbox without a row after the field": `<div>${label}${input}</div><input type="checkbox" aria-label="Send a copy" />`,
    "a checkbox without a row before the field": `<input type="checkbox" aria-label="Send a copy" /><div>${label}${input}</div>`,
    "a hidden error text between": `${label}<p class="lt-error-text" hidden>Enter the agency.</p>${input}`,
  })) {
    it(`is 4 pixels, with ${name}`, () => {
      mount(html)
      expect(box("control").top - box("over").bottom).toBeCloseTo(4, 1)
    })
  }

  for (const [name, html] of Object.entries({
    "a help text": label + help + input,
    "an error text": label + error + input,
    "a control in an element of the page's own": `${label}${help}<div style="display: flex">${input}</div>`,
    "a label without the class in <lt-field>": `<lt-field><label id="over" for="control">Fixer's agency</label>${help}${input}</lt-field>`,
  })) {
    it(`is 4 pixels on both sides of a text between them, with ${name}`, () => {
      mount(html)
      const text = document.querySelector("p") as HTMLElement
      expect(text.getBoundingClientRect().top - box("over").bottom).toBeCloseTo(
        4,
        1,
      )
      expect(
        box("control").top - text.getBoundingClientRect().bottom,
      ).toBeCloseTo(4, 1)
    })
  }

  it("is 4 pixels around each of two texts between them", () => {
    mount(label + help + error + input)
    expect([
      box("help").top - box("over").bottom,
      box("error").top - box("help").bottom,
      box("control").top - box("error").bottom,
    ]).toEqual([4, 4, 4])
  })

  for (const [name, control] of Object.entries({
    "an input": `<input class="lt-input" id="control" />`,
    "a select": `<select class="lt-select" id="control"><option>Tidewall</option></select>`,
    "a textarea": `<textarea class="lt-textarea" id="control"></textarea>`,
    "a file upload": `<input class="lt-file-upload" id="control" type="file" />`,
    "an input in an element of the page's own": `<span style="display: block"><input class="lt-input" id="control" /></span>`,
  })) {
    it(`is 4 pixels when the label is around ${name}, and adds nothing under it`, () => {
      mount(`<label class="lt-label" id="line">Fixer's agency</label>
        <div id="field"><label class="lt-label" id="over">Fixer's agency ${control}</label>${help}</div>
        <div id="alone"><label class="lt-label">Fixer's agency ${control.replace('id="control"', 'id="second"')}</label></div>
        <p id="next" style="margin: 0">Next</p>`)
      expect(box("control").top - box("over").top).toBeCloseTo(
        box("line").height + 4,
        1,
      )
      expect(box("help").top - box("control").bottom).toBeCloseTo(4, 1)
      expect(box("field").bottom).toBeCloseTo(box("help").bottom, 1)
      expect(box("next").top).toBeCloseTo(box("second").bottom, 1)
    })
  }

  for (const [name, control] of Object.entries({
    "an input": `<input class="lt-input" id="control" />`,
    "a select": `<select class="lt-select" id="control"><option>10</option></select>`,
    "a textarea": `<textarea class="lt-textarea" id="control"></textarea>`,
    "a file upload": `<input class="lt-file-upload" id="control" type="file" />`,
  })) {
    it(`is nothing over ${name} when the label's text is hidden`, () => {
      mount(`<div id="row" style="display: flex">
        <label class="lt-label"><span class="lt-sr-only">Search</span>${control}</label><button>Search</button></div>`)
      expect(box("control").top).toBeCloseTo(box("row").top, 1)
      expect(box("row").height).toBeCloseTo(box("control").height, 1)
    })
  }

  it("adds nothing under a help text below the control", () => {
    mount(`<div id="field">${label}${input}${help}</div>`)
    expect(box("field").bottom).toBeCloseTo(box("help").bottom, 1)
  })
})

/*
 * A label beside its control has nothing under it to stay clear of. The
 * row would be taller, and in the switch's row, which centres its content,
 * the text would be 2 pixels too high.
 */
describe("a label beside a checkbox, a radio button or a switch", () => {
  const label = `<label class="lt-label" id="beside" for="control">Tell me when a dry floor comes free</label>`
  const help = `<p class="lt-help-text" id="help">By text message.</p>`

  for (const [name, row, control] of [
    [
      "a checkbox",
      "lt-checkbox-row",
      `<input class="lt-checkbox" id="control" type="checkbox" />`,
    ],
    [
      "a radio button",
      "lt-radio-row",
      `<input class="lt-radio" id="control" type="radio" />`,
    ],
    [
      "a switch",
      "lt-switch-row",
      `<input class="lt-switch" id="control" type="checkbox" role="switch" />`,
    ],
  ]) {
    it(`has no room under it, beside ${name}`, () => {
      mount(`<div class="${row}" id="row">${control}${label}</div>`)
      expect(box("beside").bottom).toBeLessThanOrEqual(box("row").bottom)
      expect(box("row").height).toBeCloseTo(
        Math.max(box("beside").height, box("control").height),
        1,
      )
      if (name === "a switch")
        expect(box("beside").top - box("row").top).toBeCloseTo(
          box("row").bottom - box("beside").bottom,
          1,
        )
    })

    it(`has no room under it before ${name}, either`, () => {
      mount(`<div class="${row}" id="row">${label}${control}</div>`)
      expect(box("row").height).toBeCloseTo(
        Math.max(box("beside").height, box("control").height),
        1,
      )
    })

    it(`adds nothing under its help text, beside ${name}`, () => {
      mount(
        `<div class="${row}" id="row">${control}<div id="texts">${label}${help}</div></div>`,
      )
      expect(box("help").top - box("beside").bottom).toBeCloseTo(4, 1)
      expect(box("texts").bottom).toBeCloseTo(box("help").bottom, 1)
    })
  }

  // Server frameworks write a hidden field beside the box, for the value
  // the form sends when it is not checked.
  for (const [name, html] of Object.entries({
    "after the box": `<input class="lt-checkbox" id="control" type="checkbox" /><input type="hidden" name="a" value="0" />${label}`,
    "after the box, and the label with its help text": `<input class="lt-checkbox" id="control" type="checkbox" /><input type="hidden" name="a" value="0" /><div id="texts">${label}${help}</div>`,
    "before the box": `${label}<input type="hidden" name="a" value="0" /><input class="lt-checkbox" id="control" type="checkbox" />`,
  })) {
    it(`has no room under it with a hidden field ${name}`, () => {
      mount(`<div class="lt-checkbox-row" id="row">${html}</div>`)
      expect(box("row").height).toBeCloseTo(
        Math.max(
          box(document.getElementById("texts") ? "help" : "beside").bottom -
            box("beside").top,
          box("control").height,
        ),
        1,
      )
    })
  }

  // The label of an option is the option's text, and a page of them in
  // semibold had nothing left to set the label of the field apart. The
  // label over a field keeps its weight.
  for (const [name, html] of Object.entries({
    "after a checkbox": `<input class="lt-checkbox" id="control" type="checkbox" />${label}`,
    "after a radio button": `<input class="lt-radio" id="control" type="radio" />${label}`,
    "after a switch": `<input class="lt-switch" id="control" type="checkbox" role="switch" />${label}`,
    "before a checkbox": `${label}<input class="lt-checkbox" id="control" type="checkbox" />`,
    "with its help text after a checkbox": `<input class="lt-checkbox" id="control" type="checkbox" /><div>${label}${help}</div>`,
    "after a hidden field after a checkbox": `<input class="lt-checkbox" id="control" type="checkbox" /><input type="hidden" name="a" value="0" />${label}`,
    "around a checkbox": `<label class="lt-label" id="beside"><input class="lt-checkbox" type="checkbox" /> The deposit is paid</label>`,
    "without the class in <lt-field>, after a checkbox": `<lt-field><input class="lt-checkbox" id="control" type="checkbox" /><label id="beside" for="control">Tell me</label></lt-field>`,
  })) {
    it(`is in the regular weight ${name}`, () => {
      mount(`<div class="lt-checkbox-row">${html}</div>`)
      expect(css("beside").fontWeight).toBe("400")
    })
  }

  for (const [name, html] of Object.entries({
    "over an input": `<label class="lt-label" id="over" for="control">Fixer's agency</label><input class="lt-input" id="control" />`,
    "around an input": `<label class="lt-label" id="over">Fixer's agency <input class="lt-input" /></label>`,
    "without the class in <lt-field>": `<lt-field><label id="over" for="control">Fixer's agency</label><input class="lt-input" id="control" /></lt-field>`,
  })) {
    it(`keeps its weight ${name}`, () => {
      mount(html)
      expect(css("over").fontWeight).toBe("600")
    })
  }

  it("has no room under it when the box is in the label", () => {
    mount(`<div id="row"><label class="lt-label" id="beside">
      <input class="lt-checkbox" type="checkbox" /> The deposit is paid</label></div>`)
    expect(box("row").height).toBeCloseTo(box("beside").height, 1)
  })
})
