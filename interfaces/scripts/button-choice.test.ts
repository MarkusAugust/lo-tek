import { describe, expect, it } from "bun:test"
import { buttonChoiceFaults } from "./button-choice"

describe("buttonChoiceFaults", () => {
  it("lets one filled button in a form through, beside others with a variant", () => {
    expect(
      buttonChoiceFaults(`<form>
        <button class="lt-button" type="submit">Order the job</button>
        <button class="lt-button" data-variant="secondary" type="button">Cancel</button>
      </form>`),
    ).toEqual([])
  })

  it("finds two filled buttons in a form, a dialog footer and a card", () => {
    for (const [open, close, name] of [
      ["<form>", "</form>", "form"],
      [
        '<form method="dialog" class="lt-dialog__footer">',
        "</form>",
        "dialog footer",
      ],
      ['<div class="lt-card">', "</div>", "card"],
    ])
      expect(
        buttonChoiceFaults(
          `${open}<button class="lt-button">Save</button><a class="lt-button" href="/x">Order</a>${close}`,
        ),
      ).toEqual([
        `a ${name} has more than one lt-button without data-variant, so the main action is not clear`,
      ])
  })

  it("counts each form on its own, and nothing outside one", () => {
    expect(
      buttonChoiceFaults(`<button class="lt-button">A</button><button class="lt-button">B</button>
        <form><button class="lt-button">Save</button></form>
        <form><button class="lt-button">Save the job</button></form>`),
    ).toEqual([])
  })

  it("counts a filled button in a card inside a form for the card", () => {
    expect(
      buttonChoiceFaults(`<form><button class="lt-button">Save</button>
        <div class="lt-card"><div><button class="lt-button">Open</button></div></div></form>`),
    ).toEqual([])
  })

  it("takes a variant written by a template as written", () => {
    expect(
      buttonChoiceFaults(`<form><button class="lt-button">Save</button>
        <button class="lt-button" data-variant="{{.Variant}}">Delete</button></form>`),
    ).toEqual([])
  })

  it("finds a button that says Submit, OK or Send, in a value too", () => {
    expect(
      buttonChoiceFaults(`<button class="lt-button" data-variant="secondary">
        <svg class="lt-icon"></svg> OK </button>
        <button class="lt-button {{.Extra}}">Send</button>
        <input class="lt-button" type="submit" value="Submit">
        <button class="lt-button" data-variant="secondary">Send a crew</button>`),
    ).toEqual([
      'a button says "OK", which does not say what it does',
      'a button says "Send", which does not say what it does',
      'a button says "Submit", which does not say what it does',
    ])
  })

  it("leaves a button without the class alone", () => {
    expect(
      buttonChoiceFaults(
        `<form><button>Send</button><button>OK</button></form>`,
      ),
    ).toEqual([])
  })
})
