import { describe, expect, it } from "bun:test"
import {
  buttonChoice,
  buttonChoiceFaults,
  writtenButtons,
} from "./button-choice"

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

  it("counts a dialog's body and its footer together", () => {
    expect(
      buttonChoiceFaults(`<dialog class="lt-dialog" aria-labelledby="t">
        <div class="lt-dialog__body"><button class="lt-button" type="button">Call the fixer</button></div>
        <form method="dialog" class="lt-dialog__footer"><button class="lt-button" value="close">Close the job</button></form>
      </dialog>`),
    ).toEqual([
      "a dialog has more than one lt-button without data-variant, so the main action is not clear",
    ])
  })

  it("reads what the browser writes on a submit input without a value", () => {
    expect(
      buttonChoiceFaults(`<input class="lt-button" type="submit">`),
    ).toEqual(['a button says "Submit", which does not say what it does'])
  })

  it("reads tags in capitals", () => {
    expect(
      buttonChoiceFaults(`<BUTTON CLASS="lt-button">Send</BUTTON>`),
    ).toEqual(['a button says "Send", which does not say what it does'])
  })

  it("reads past a template tag inside a tag", () => {
    for (const inside of ["<?= $extra ?>", "<%= extra %>", "{{ .Extra }}"])
      expect(
        buttonChoiceFaults(`<button class="lt-button" ${inside}>Send</button>`),
      ).toEqual(['a button says "Send", which does not say what it does'])
  })

  it("reads the classes from a builder function spread in Astro", () => {
    expect(
      buttonChoiceFaults(`<form>
        <button {...lt.button()}>Save the job</button>
        <button {...lt.button({ variant: "secondary" })}>Save a draft</button>
        <button {...lt.button()}>Send</button>
      </form>`),
    ).toEqual([
      'a button says "Send", which does not say what it does',
      "a form has more than one lt-button without data-variant, so the main action is not clear",
    ])
  })

  it("leaves a button in a comment alone", () => {
    expect(
      buttonChoiceFaults(`<form><button class="lt-button">Save the job</button>
        <!-- <button class="lt-button">Send</button> --></form>`),
    ).toEqual([])
  })

  it("takes a variant written by a template or by Datastar as written", () => {
    expect(
      buttonChoiceFaults(`<form><button class="lt-button">Save the job</button>
        <button class="lt-button" {{if .Draft}}data-variant="secondary"{{end}}>Save a draft</button>
        <button class="lt-button" data-attr:data-variant="$draft ? 'secondary' : 'ghost'">Keep it</button>
      </form>`),
    ).toEqual([])
  })

  it("counts every button it reads, as many as the text names", () => {
    const markup = `<form><button class="lt-button">Save</button>
      <BUTTON CLASS="lt-button" <?= $x ?>>Send</BUTTON>
      <input class='lt-button' type="submit"><a class=lt-button href="/x">Open</a>
      <button {...lt.button()}>Order</button>
      <!-- <button class="lt-button">Gone</button> -->
      <span class="lt-button-row">Not one</span></form>`
    expect(buttonChoice(markup).buttons).toBe(5)
    expect(writtenButtons(markup)).toBe(5)
  })

  it("takes primary, the default, as no variant", () => {
    for (const second of [
      '<button class="lt-button" data-variant="primary">Order the job</button>',
      '<button {...lt.button({ variant: "primary" })}>Order the job</button>',
    ])
      expect(
        buttonChoiceFaults(
          `<form><button class="lt-button">Save the job</button>${second}</form>`,
        ),
      ).toEqual([
        "a form has more than one lt-button without data-variant, so the main action is not clear",
      ])
  })
})
