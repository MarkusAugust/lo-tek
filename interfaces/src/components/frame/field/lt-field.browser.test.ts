/// <reference path="../../../types/css.d.ts" />

import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import manifest from "../../../../manifest/manifest.json"
import {
  expectNoAccessibilityViolations,
  mount,
  waitForPaint,
} from "../../../testing/a11y"
import { attr } from "../../../testing/markup"
import { REPLACEMENTS, replace } from "../../../testing/update"
import { computeFieldAttributes } from "./field-core"
import { defineLtField, type LtField } from "./lt-field"
import "../../../tokens/tokens.css"
import "./field.css"

/** The attribute names on an element, sorted. */
function attributeNames(element: Element): string[] {
  return [...element.attributes].map((a) => a.name).sort()
}

describe("lt-field", () => {
  beforeAll(() => {
    defineLtField()
  })

  beforeEach(() => {
    document.body.innerHTML = ""
  })

  it("wires label[for] to the control id", async () => {
    document.body.innerHTML = `
      <lt-field>
        <label id="label">Email</label>
        <input id="email" class="lt-input" type="email" />
      </lt-field>
    `

    await Promise.resolve()

    const label = document.getElementById("label") as HTMLLabelElement
    expect(label.htmlFor).toBe("email")
  })

  it("adds ids and aria-describedby for help and error text", async () => {
    document.body.innerHTML = `
      <lt-field>
        <label for="email">Email</label>
        <input id="email" class="lt-input" type="email" />
        <p class="lt-help-text">Help</p>
        <p class="lt-error-text">Error</p>
      </lt-field>
    `

    await Promise.resolve()

    const field = document.querySelector("lt-field") as HTMLElement
    const input = field.querySelector("input") as HTMLInputElement
    const help = field.querySelector(".lt-help-text") as HTMLElement
    const error = field.querySelector(".lt-error-text") as HTMLElement

    expect(help.id.length).toBeGreaterThan(0)
    expect(error.id.length).toBeGreaterThan(0)
    expect(input.getAttribute("aria-invalid")).toBe("true")

    const describedBy = input.getAttribute("aria-describedby") || ""
    expect(describedBy).toContain(help.id)
    expect(describedBy).toContain(error.id)
  })

  it("treats the field as invalid when the error text is visible, and valid when it is hidden", async () => {
    /*
     * The visibility of the error text is the truth. A template renders it
     * when the field is invalid, and client code toggles `hidden`. The
     * component never touches it: it used to hide an error text the server
     * had rendered visible, because the host had no `invalid`.
     */
    document.body.innerHTML = `
      <lt-field>
        <label for="email">Email</label>
        <input id="email" class="lt-input" type="email" />
        <p class="lt-error-text" hidden>Enter a valid email.</p>
      </lt-field>
    `
    await Promise.resolve()

    const input = document.querySelector("input") as HTMLInputElement
    const error = document.querySelector(".lt-error-text") as HTMLElement
    expect(input.hasAttribute("aria-invalid")).toBe(false)
    expect(input.getAttribute("aria-describedby")).toBeNull()

    error.hidden = false
    await waitForPaint()
    expect(input.getAttribute("aria-invalid")).toBe("true")
    expect(input.getAttribute("data-state")).toBe("invalid")
    expect(input.getAttribute("aria-describedby")).toBe(error.id)

    error.hidden = true
    await waitForPaint()
    expect(input.hasAttribute("aria-invalid")).toBe(false)
    expect(input.hasAttribute("data-state")).toBe(false)
    expect(input.getAttribute("aria-describedby")).toBeNull()
    expect(error.hidden).toBe(true)
  })

  it("does not touch hidden on the error text", async () => {
    document.body.innerHTML = `
      <lt-field>
        <label for="email">Email</label>
        <input id="email" class="lt-input" type="email" />
        <p class="lt-error-text">Enter a valid email.</p>
      </lt-field>
    `
    await waitForPaint()

    const error = document.querySelector(".lt-error-text") as HTMLElement
    expect(error.hidden).toBe(false)
    expect(error.hasAttribute("aria-hidden")).toBe(false)
  })

  it("leaves the server's aria-invalid alone", async () => {
    // If the server wrote the field with `lt.field()`, `aria-invalid` is on
    // the control. The attribute is then the server's, and the component
    // must read it, not remove it.
    document.body.innerHTML = `
      <lt-field>
        <label for="email">Email</label>
        <input id="email" class="lt-input" type="email" aria-invalid="true" />
        <p class="lt-error-text">Enter a valid email.</p>
      </lt-field>
    `

    await Promise.resolve()
    await Promise.resolve()

    const input = document.querySelector("input") as HTMLInputElement
    const error = document.querySelector(".lt-error-text") as HTMLElement
    expect(input.getAttribute("aria-invalid")).toBe("true")
    expect(error.hidden).toBe(false)
  })

  it("leaves the server's aria-invalid alone, also when the error text is hidden and shown again", async () => {
    /*
     * Two sources that say different things, and the server wins. If
     * `aria-invalid` is on the control in the markup the server sent, it is
     * the server's word about the field, and the same markup must give the
     * same answer whatever states the error text has been through.
     */
    document.body.innerHTML = `
      <lt-field>
        <label for="email">Email</label>
        <input id="email" class="lt-input" type="email" aria-invalid="true" />
        <p class="lt-error-text">Enter a valid email.</p>
      </lt-field>
    `
    await Promise.resolve()

    const input = document.querySelector("input") as HTMLInputElement
    const error = document.querySelector(".lt-error-text") as HTMLElement
    error.hidden = true
    await waitForPaint()
    error.hidden = false
    await waitForPaint()
    error.hidden = true
    await waitForPaint()

    expect(input.getAttribute("aria-invalid")).toBe("true")
    expect(input.getAttribute("data-state")).toBe("invalid")
  })

  for (const way of ["Datastar", "idiomorph"] as const) {
    it(`keeps the server's aria-invalid when it is the value the component wrote, by ${way}`, async () => {
      /*
       * The component wrote `aria-invalid="true"` for the shown error text,
       * and the server then sends the same value with the text hidden. A
       * morph leaves an attribute whose value is already right, and the
       * component took the server's word for its own echo and removed it.
       */
      const form = (invalid: string, error: string) => `
        <form id="order"><lt-field>
          <label class="lt-label" for="codename">Codename</label>
          <input class="lt-input" id="codename" type="text"${invalid} />
          <p class="lt-error-text"${error}>Enter a codename.</p>
        </lt-field></form>`
      document.body.innerHTML = form("", "")
      await waitForPaint()
      const input = document.getElementById("codename") as HTMLInputElement
      expect(input.getAttribute("aria-invalid")).toBe("true")

      replace(way, "order", form(' aria-invalid="true"', " hidden"))
      await waitForPaint()

      expect(input.getAttribute("aria-invalid")).toBe("true")
    })
  }

  it("follows the server when a patch replaces the control", async () => {
    /*
     * The server can say the same thing in two ways, and switch between them
     * in a patch: a visible error text in one round, and a fully written
     * control in the next. If the component ties "this attribute is my own
     * echo" to itself rather than to the control, it treats the field as
     * valid the moment the control is replaced.
     */
    document.body.innerHTML = `
      <lt-field>
        <label for="email">Email</label>
        <input id="email" class="lt-input" type="email" />
        <p class="lt-error-text">Enter a valid email.</p>
      </lt-field>
    `

    await Promise.resolve()
    expect(document.querySelector("input")?.getAttribute("aria-invalid")).toBe(
      "true",
    )

    // The patch: a new control that itself says invalid, and the error text hidden.
    const oldControl = document.querySelector("input") as HTMLInputElement
    const newControl = document.createElement("input")
    newControl.id = "email"
    newControl.className = "lt-input"
    newControl.type = "email"
    newControl.setAttribute("aria-invalid", "true")
    oldControl.replaceWith(newControl)
    const error = document.querySelector(".lt-error-text") as HTMLElement
    error.hidden = true

    await new Promise((done) => requestAnimationFrame(done))

    expect(newControl.getAttribute("aria-invalid")).toBe("true")
    expect(newControl.getAttribute("data-state")).toBe("invalid")
    expect(error.hidden).toBe(true)
  })

  it("never writes an id on the control, not even when a patch replaces it", async () => {
    // The markup in the test has no label on purpose, and the warning about
    // it is expected. It must not show up as noise in the run.
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    /*
     * Datastar and idiomorph recognise a node by its id, and a control with
     * an id the server did not send is replaced on the next update, along
     * with focus and what the user has typed. The component used to invent an
     * id when the control had none, and that was exactly what made the field
     * get replaced. If the id is missing, the template has to write it.
     */
    document.body.innerHTML = `
      <div>
        <label class="lt-label" for="email">Email</label>
        <lt-field>
          <input id="email" class="lt-input" type="email" />
        </lt-field>
      </div>
    `
    await Promise.resolve()

    const oldControl = document.querySelector("input") as HTMLInputElement
    const newControl = document.createElement("input")
    newControl.className = "lt-input"
    newControl.type = "email"
    oldControl.replaceWith(newControl)

    await new Promise((done) => requestAnimationFrame(done))

    expect(newControl.hasAttribute("id")).toBe(false)
    warn.mockRestore()
  })

  it("writes neither id nor for when the label wraps the control", async () => {
    document.body.innerHTML = `
      <lt-field>
        <label>Email <input class="lt-input" type="email" /></label>
        <p class="lt-help-text">The board writes to the fixer, never to the crew.</p>
      </lt-field>
    `
    await waitForPaint()

    const label = document.querySelector("label") as HTMLLabelElement
    const input = document.querySelector("input") as HTMLInputElement
    const help = document.querySelector(".lt-help-text") as HTMLElement

    expect(input.hasAttribute("id")).toBe(false)
    expect(label.hasAttribute("for")).toBe(false)
    expect(input.labels?.[0]).toBe(label)
    expect(input.getAttribute("aria-describedby")).toBe(help.id)
  })

  it("leaves the data-required the server wrote, and marks optional fields", async () => {
    document.body.innerHTML = `
      <lt-field>
        <label id="label" for="name" data-required="text">Name</label>
        <input id="name" class="lt-input" required />
      </lt-field>
    `

    await Promise.resolve()

    const label = document.getElementById("label") as HTMLLabelElement
    expect(label.getAttribute("data-required")).toBe("text")

    document.body.innerHTML = `
      <lt-field optional>
        <label id="label-2" for="phone">Phone</label>
        <input id="phone" class="lt-input" />
      </lt-field>
    `

    await Promise.resolve()

    const label2 = document.getElementById("label-2") as HTMLLabelElement
    expect(label2.hasAttribute("data-optional")).toBe(true)
  })
})

describe("lt-field accessibility", () => {
  it("has no violations for a field with help text and error text", async () => {
    mount(`
      <lt-field>
        <label for="email" data-required="symbol">Fixer's address</label>
        <input id="email" class="lt-input" type="email" value="fixer@" required />
        <p class="lt-help-text">The board writes to the fixer, never to the crew.</p>
        <p class="lt-error-text">Enter a valid address.</p>
      </lt-field>

      <lt-field optional>
        <label for="message">Note for the fixer</label>
        <textarea id="message" class="lt-textarea" rows="3"></textarea>
        <p class="lt-help-text">You can write up to 500 characters.</p>
      </lt-field>
    `)

    await waitForPaint()
    await expectNoAccessibilityViolations()
  })

  it("has no violations for a field without help text", async () => {
    mount(`
      <lt-field>
        <label>Codename <input class="lt-input" type="text" /></label>
      </lt-field>
    `)

    await waitForPaint()
    await expectNoAccessibilityViolations()
  })
})

describe("lt-field label", () => {
  it("gives the label lt-label, so the required marker actually shows", async () => {
    mount(`
      <lt-field>
        <label for="email" data-required="text">Fixer's address</label>
        <input id="email" class="lt-input" type="email" />
      </lt-field>
    `)

    await waitForPaint()

    const label = document.querySelector("label") as HTMLLabelElement
    expect(label.classList.contains("lt-label")).toBe(true)
    expect(label.getAttribute("data-required")).toBe("text")

    // The attribute alone does nothing without the class. The marker comes from ::after
    const marker = getComputedStyle(label, "::after").content
    expect(marker).toContain("required")
  })

  it("marks optional fields the same way", async () => {
    mount(`
      <lt-field optional>
        <label for="address">Address</label>
        <input id="address" class="lt-input" type="text" />
      </lt-field>
    `)

    await waitForPaint()

    const label = document.querySelector("label") as HTMLLabelElement
    expect(label.classList.contains("lt-label")).toBe(true)
    expect(getComputedStyle(label, "::after").content).toContain("optional")
  })
})

describe("lt-field does not fight the server", () => {
  /**
   * The demo apps caught this, not the unit tests.
   *
   * If the server wrote the field with `lt.field()`, the component computed
   * its own answer from the attributes on the host, found no `invalid` and
   * no `required-marker`, and removed what the server had just written. In
   * React it became a hydration error, in Datastar an error text that
   * appeared on a valid field on the next patch.
   *
   * The component therefore reads the state from the markup, not from a
   * parallel attribute.
   */
  it("leaves the attributes the server wrote", async () => {
    const field = computeFieldAttributes({
      id: "email",
      help: true,
      error: true,
      invalid: true,
      required: "symbol",
    })

    mount(`
      <lt-field>
        <label ${attr(field.label)}>Fixer's address</label>
        <input class="lt-input" type="email" ${attr(field.control)} />
        <p class="lt-help-text" ${attr(field.help)}>The board writes to the fixer, never to the crew.</p>
        <p class="lt-error-text" ${attr(field.error)}>Enter a valid address.</p>
      </lt-field>
    `)

    await waitForPaint()

    const input = document.getElementById("email") as HTMLInputElement
    const label = document.querySelector("label") as HTMLLabelElement
    const errorText = document.querySelector(".lt-error-text") as HTMLElement

    expect(input.getAttribute("aria-invalid")).toBe("true")
    expect(input.getAttribute("aria-describedby")).toBe(
      "email-help email-error",
    )
    expect(label.getAttribute("data-required")).toBe("symbol")
    expect(errorText.hidden).toBe(false)
  })

  it("does not set aria-hidden on a hidden error text", async () => {
    // `hidden` already takes it out of the accessibility tree, and an
    // attribute the server does not write gives a hydration error in React.
    mount(`
      <lt-field>
        <label for="email">Fixer's address</label>
        <input id="email" class="lt-input" type="email" />
        <p class="lt-error-text" hidden>Enter a valid address.</p>
      </lt-field>
    `)

    await waitForPaint()

    const errorText = document.querySelector(".lt-error-text") as HTMLElement
    expect(errorText.hidden).toBe(true)
    expect(errorText.hasAttribute("aria-hidden")).toBe(false)
  })
})

/**
 * The documentation shows what the server sends and what is on the page
 * afterwards. That list was wrong: `aria-describedby` was missing the error
 * text's id, and nothing said so, because no test read it. Now the claim is
 * here.
 */
describe("lt-field connects markup that has only structure", () => {
  beforeAll(() => {
    defineLtField()
  })

  it("gives the full wiring from for, id and a visible error text", async () => {
    mount(`
      <lt-field>
        <label data-required="symbol">Email</label>
        <input id="email" class="lt-input" type="email">
        <p class="lt-help-text">We never send spam.</p>
        <p class="lt-error-text">Enter a valid address.</p>
      </lt-field>
    `)

    await waitForPaint()

    const label = document.querySelector("label") as HTMLLabelElement
    const input = document.querySelector("input") as HTMLInputElement
    const help = document.querySelector(".lt-help-text") as HTMLElement
    const errorText = document.querySelector(".lt-error-text") as HTMLElement

    expect(label.getAttribute("class")).toBe("lt-label")
    expect(label.getAttribute("for")).toBe("email")
    expect(label.getAttribute("data-required")).toBe("symbol")
    expect(input.id).toBe("email")
    expect(help.id).toMatch(/^lt-field-help-/)
    expect(errorText.id).toMatch(/^lt-field-error-/)
    expect(input.getAttribute("aria-describedby")).toBe(
      `${help.id} ${errorText.id}`,
    )
    expect(input.getAttribute("aria-invalid")).toBe("true")
    expect(input.getAttribute("data-state")).toBe("invalid")
    expect(errorText.hidden).toBe(false)
  })

  /*
   * The component looks for the help text and the error text by the
   * system's classes, and only there. It once also read `[data-role='help']`
   * and `[data-role='error']`, a hook no documentation mentioned.
   * `data-role` is unprefixed, and in practice used by others: an app that
   * used it for something else inside a field had its paragraph adopted as
   * the error text, without anything saying so.
   */
  it("does not adopt a paragraph that only has a role on it", async () => {
    mount(`
      <lt-field>
        <label for="postcode">Postcode</label>
        <input id="postcode" class="lt-input" aria-invalid="true">
        <p class="own-error" data-role="error">The postcode must have four digits.</p>
      </lt-field>
    `)

    await waitForPaint()

    const input = document.querySelector("input") as HTMLInputElement
    const paragraph = document.querySelector(".own-error") as HTMLElement

    // One positive anchor. Without it the test would also pass if `sync()`
    // gave up before getting that far, and then it only claims that nothing
    // happened.
    expect(input.getAttribute("aria-invalid")).toBe("true")

    expect(attributeNames(paragraph)).toEqual(["class", "data-role"])
    expect(input.hasAttribute("aria-describedby")).toBe(false)
  })
})

describe("lt-field is a block element", () => {
  beforeAll(() => {
    defineLtField()
  })

  it("declares itself a block", async () => {
    // Without this the element is `display: inline`, and spacing set on the
    // outside does nothing. The children are blocks, so the bug does not
    // show until someone puts the field in a grid or gives it a margin.
    mount(`
      <lt-field>
        <label class="lt-label">Email</label>
        <input class="lt-input" type="email" />
      </lt-field>
    `)

    await waitForPaint()

    const field = document.querySelector("lt-field") as HTMLElement
    expect(getComputedStyle(field).display).toBe("block")
  })
})

/**
 * The component only controls what it wrote itself.
 *
 * Three attributes are read from the control and written back to it:
 * `aria-invalid`, `aria-describedby` and `disabled`. For each of them the
 * component must know what it wrote last, or it reads its own echo as the
 * server's word. That was fixed for `aria-invalid` alone, and the other two
 * had exactly the same bug: `aria-describedby` never shrank, and `disabled`
 * could not be turned off again.
 */
describe("lt-field only controls what it wrote itself", () => {
  beforeAll(() => {
    defineLtField()
  })

  beforeEach(() => {
    document.body.innerHTML = ""
  })

  it("takes the error text out of aria-describedby when it is hidden", async () => {
    document.body.innerHTML = `
      <lt-field>
        <label for="email">Email</label>
        <input id="email" class="lt-input" type="email" />
        <p class="lt-help-text" id="h">Help</p>
        <p class="lt-error-text" id="x">Error</p>
      </lt-field>
    `
    await Promise.resolve()

    const input = document.querySelector("input") as HTMLInputElement
    expect(input.getAttribute("aria-describedby")).toBe("h x")

    const error = document.getElementById("x") as HTMLElement
    error.hidden = true
    await waitForPaint()

    expect(input.getAttribute("aria-describedby")).toBe("h")
  })

  it("takes the help text out of aria-describedby when a patch removes it", async () => {
    document.body.innerHTML = `
      <lt-field>
        <label for="email">Email</label>
        <input id="email" class="lt-input" type="email" />
        <p class="lt-help-text" id="h">Help</p>
      </lt-field>
    `
    await Promise.resolve()

    const input = document.querySelector("input") as HTMLInputElement
    expect(input.getAttribute("aria-describedby")).toBe("h")

    document.querySelector(".lt-help-text")?.remove()
    await new Promise((done) => requestAnimationFrame(done))

    expect(input.getAttribute("aria-describedby")).toBeNull()
  })

  it("takes the extra ids out again when described-by is removed from the host", async () => {
    document.body.innerHTML = `
      <p id="extra">Read the terms first.</p>
      <lt-field described-by="extra">
        <label for="email">Email</label>
        <input id="email" class="lt-input" type="email" />
      </lt-field>
    `
    await Promise.resolve()

    const input = document.querySelector("input") as HTMLInputElement
    expect(input.getAttribute("aria-describedby")).toBe("extra")

    const field = document.querySelector("lt-field") as LtField
    field.describedBy = undefined
    await Promise.resolve()

    expect(input.getAttribute("aria-describedby")).toBeNull()
  })

  it("keeps ids the server put in aria-describedby", async () => {
    // `lt.field({ describedBy: ["terms"] })` writes the id straight on the
    // control. It is the server's, and must stay, also after the component
    // has rewritten the attribute to remove the error text.
    document.body.innerHTML = `
      <p id="terms">Terms</p>
      <lt-field>
        <label for="email">Email</label>
        <input id="email" class="lt-input" type="email"
               aria-describedby="email-help email-error terms" />
        <p class="lt-help-text" id="email-help">Help</p>
        <p class="lt-error-text" id="email-error">Error</p>
      </lt-field>
    `
    await Promise.resolve()

    const input = document.querySelector("input") as HTMLInputElement
    expect(input.getAttribute("aria-describedby")).toBe(
      "email-help email-error terms",
    )

    const error = document.getElementById("email-error") as HTMLElement
    error.hidden = true
    await waitForPaint()

    expect(input.getAttribute("aria-describedby")).toBe("email-help terms")
  })

  it("turns disabled off again when the host turns it off", async () => {
    document.body.innerHTML = `
      <lt-field disabled>
        <label for="email">Email</label>
        <input id="email" class="lt-input" type="email" />
      </lt-field>
    `
    await Promise.resolve()

    const input = document.querySelector("input") as HTMLInputElement
    const label = document.querySelector("label") as HTMLLabelElement
    expect(input.disabled).toBe(true)
    expect(label.getAttribute("aria-disabled")).toBe("true")
    // A real `disabled` needs no copy, and `lt.field()` writes none.
    expect(input.hasAttribute("aria-disabled")).toBe(false)

    const field = document.querySelector("lt-field") as LtField
    field.disabled = false
    await Promise.resolve()

    expect(input.disabled).toBe(false)
    expect(label.hasAttribute("aria-disabled")).toBe(false)
  })

  it("leaves a disabled the server wrote on the control", async () => {
    document.body.innerHTML = `
      <lt-field>
        <label for="email">Email</label>
        <input id="email" class="lt-input" type="email" disabled="disabled" />
      </lt-field>
    `
    await Promise.resolve()

    const input = document.querySelector("input") as HTMLInputElement
    const label = document.querySelector("label") as HTMLLabelElement
    expect(input.getAttribute("disabled")).toBe("disabled")
    expect(label.getAttribute("aria-disabled")).toBe("true")

    // The host has had `disabled` and lost it again. The server's word on
    // the control still stands.
    const field = document.querySelector("lt-field") as LtField
    field.disabled = true
    await Promise.resolve()
    field.disabled = false
    await Promise.resolve()

    expect(input.getAttribute("disabled")).toBe("disabled")
  })

  it("does not touch an aria-disabled the consumer wrote", async () => {
    document.body.innerHTML = `
      <lt-field>
        <label for="email">Email</label>
        <input id="email" class="lt-input" type="email" aria-disabled="true" />
      </lt-field>
    `
    await Promise.resolve()

    const input = document.querySelector("input") as HTMLInputElement
    expect(input.getAttribute("aria-disabled")).toBe("true")
  })

  it("remembers what it wrote also after being moved", async () => {
    /*
     * React throws away and recreates nodes on a restructure, and moves them
     * on a `key` change. If the component forgot what it had written the
     * moment it was disconnected, it read its own `aria-invalid="true"` as
     * the server's word when it came back, and the field could never become
     * valid.
     */
    document.body.innerHTML = `
      <div id="a"></div>
      <div id="b"></div>
    `
    const a = document.getElementById("a") as HTMLElement
    const b = document.getElementById("b") as HTMLElement
    a.innerHTML = `
      <lt-field>
        <label for="email">Email</label>
        <input id="email" class="lt-input" type="email" />
        <p class="lt-error-text">Error</p>
      </lt-field>
    `
    await Promise.resolve()

    const field = a.querySelector("lt-field") as LtField
    const input = field.querySelector("input") as HTMLInputElement
    expect(input.getAttribute("aria-invalid")).toBe("true")

    b.append(field)
    await Promise.resolve()
    ;(field.querySelector(".lt-error-text") as HTMLElement).hidden = true
    await waitForPaint()

    expect(input.getAttribute("aria-invalid")).toBeNull()
  })

  it("remembers what it wrote on a control that disappears and comes back", async () => {
    document.body.innerHTML = `
      <lt-field>
        <label for="email">Email</label>
        <input id="email" class="lt-input" type="email" />
        <p class="lt-error-text">Error</p>
      </lt-field>
    `
    await Promise.resolve()

    const field = document.querySelector("lt-field") as LtField
    const input = field.querySelector("input") as HTMLInputElement
    expect(input.getAttribute("aria-invalid")).toBe("true")

    input.remove()
    await new Promise((done) => requestAnimationFrame(done))
    field.append(input)
    await new Promise((done) => requestAnimationFrame(done))

    ;(field.querySelector(".lt-error-text") as HTMLElement).hidden = true
    await waitForPaint()

    expect(input.getAttribute("aria-invalid")).toBeNull()
  })

  it("leaves the server's aria-invalid=false alone", async () => {
    // Valid and common in handwritten HTML, which is exactly the markup the
    // component exists for. It was removed, and every patch that sent it had
    // it removed again.
    document.body.innerHTML = `
      <lt-field>
        <label for="email">Email</label>
        <input id="email" class="lt-input" type="email" aria-invalid="false" />
        <p class="lt-error-text" hidden>Error</p>
      </lt-field>
    `
    await Promise.resolve()

    const input = document.querySelector("input") as HTMLInputElement
    const error = document.querySelector(".lt-error-text") as HTMLElement
    expect(input.getAttribute("aria-invalid")).toBe("false")

    // The error text is shown and hidden again. The server's "false" comes back.
    error.hidden = false
    await waitForPaint()
    expect(input.getAttribute("aria-invalid")).toBe("true")
    error.hidden = true
    await waitForPaint()
    expect(input.getAttribute("aria-invalid")).toBe("false")
  })

  it("leaves the server's aria-invalid=spelling alone, and treats the field as invalid", async () => {
    // `grammar` and `spelling` are valid values and mean invalid. They were
    // read as "not true", and removed.
    document.body.innerHTML = `
      <lt-field>
        <label for="text">Text</label>
        <input id="text" class="lt-input" aria-invalid="spelling" />
        <p class="lt-error-text">The word does not exist.</p>
      </lt-field>
    `
    await Promise.resolve()

    const input = document.querySelector("input") as HTMLInputElement
    const error = document.querySelector(".lt-error-text") as HTMLElement
    expect(input.getAttribute("aria-invalid")).toBe("spelling")
    expect(input.getAttribute("data-state")).toBe("invalid")
    expect(error.hidden).toBe(false)
  })

  it("reads aria-invalid with an empty string as valid", async () => {
    // ARIA says the empty string is read as `false`, and assistive
    // technology does so. The component treated it as invalid, and showed a
    // red border and an error text on a field the screen reader called
    // valid.
    document.body.innerHTML = `
      <lt-field>
        <label for="email">Email</label>
        <input id="email" class="lt-input" aria-invalid="" />
        <p class="lt-error-text" hidden>Error</p>
      </lt-field>
    `
    await Promise.resolve()

    const input = document.querySelector("input") as HTMLInputElement
    const error = document.querySelector(".lt-error-text") as HTMLElement
    expect(input.getAttribute("data-state")).toBeNull()

    // The error text is shown and hidden again. The server's empty string
    // comes back.
    error.hidden = false
    await waitForPaint()
    expect(input.getAttribute("aria-invalid")).toBe("true")
    error.hidden = true
    await waitForPaint()
    expect(input.getAttribute("aria-invalid")).toBe("")
    expect(input.getAttribute("data-state")).toBeNull()
  })

  it("leaves an id when the server moves the help text out and keeps it", async () => {
    // The id has been managed by the component. If it still points to an
    // element, it is the server's: the DOM decides that, not what the
    // component has dealt with before.
    document.body.innerHTML = `
      <div id="frame">
        <lt-field>
          <label for="email">Email</label>
          <input id="email" class="lt-input" aria-describedby="email-help" />
          <p class="lt-help-text" id="email-help">Help</p>
        </lt-field>
      </div>
    `
    await Promise.resolve()

    const field = document.querySelector("lt-field") as LtField
    const help = document.querySelector(".lt-help-text") as HTMLElement
    const frame = document.getElementById("frame") as HTMLElement
    frame.append(help)
    await new Promise((done) => requestAnimationFrame(done))

    expect(field.contains(help)).toBe(false)
    const input = document.querySelector("input") as HTMLInputElement
    expect(input.getAttribute("aria-describedby")).toBe("email-help")
  })

  it("does not treat a removed help text as an extra id from the server", async () => {
    // The server wrote `aria-describedby="email-help"`. A script removes the
    // help text without touching the control. The id was managed by the
    // component, and must not stay as if the server had added it.
    document.body.innerHTML = `
      <lt-field>
        <label for="email">Email</label>
        <input id="email" class="lt-input" aria-describedby="email-help" />
        <p class="lt-help-text" id="email-help">Help</p>
      </lt-field>
    `
    await Promise.resolve()

    document.querySelector(".lt-help-text")?.remove()
    await new Promise((done) => requestAnimationFrame(done))

    const input = document.querySelector("input") as HTMLInputElement
    expect(input.getAttribute("aria-describedby")).toBeNull()
  })
})

describe("lt-field does not read its own echo from the label", () => {
  beforeAll(() => {
    defineLtField()
  })

  async function mountField(
    host: string,
    control = '<input id="name" class="lt-input" />',
  ) {
    mount(
      `<lt-field ${host}><label for="name">Name</label>${control}</lt-field>`,
    )
    await customElements.whenDefined("lt-field")
    await waitForPaint()
    return {
      host: document.querySelector("lt-field") as LtField,
      label: document.querySelector("label") as HTMLLabelElement,
      control: document.querySelector("input") as HTMLInputElement,
    }
  }

  it("removes data-optional when optional is removed from the host", async () => {
    const { host, label } = await mountField("optional")
    expect(label.hasAttribute("data-optional")).toBe(true)

    host.removeAttribute("optional")
    await waitForPaint()

    expect(label.hasAttribute("data-optional")).toBe(false)
  })

  it("leaves the markers the server wrote on the label", async () => {
    mount(
      `<lt-field><label for="name" data-required="text">Name</label><input id="name" class="lt-input" /></lt-field>`,
    )
    await customElements.whenDefined("lt-field")
    await waitForPaint()
    const label = document.querySelector("label") as HTMLLabelElement
    const host = document.querySelector("lt-field") as LtField

    // One more round, as a patch would trigger.
    host.setAttribute("described-by", "other")
    await waitForPaint()

    expect(label.getAttribute("data-required")).toBe("text")
  })

  it("removes disabled and optional when the property is set to undefined", async () => {
    // This is how React 19 writes a prop that is gone. `toggleAttribute`
    // with `undefined` toggles, and the attribute came back.
    const { host } = await mountField("")
    const properties = host as unknown as Record<string, boolean | undefined>

    for (const attribute of ["disabled", "optional"]) {
      properties[attribute] = undefined
      expect(
        host.hasAttribute(attribute),
        `${attribute} on a field without`,
      ).toBe(false)

      properties[attribute] = true
      properties[attribute] = undefined
      expect(host.hasAttribute(attribute), `${attribute} on a field with`).toBe(
        false,
      )
    }
  })

  it("leaves a data-state the template wrote by hand", async () => {
    const { control } = await mountField(
      "",
      '<input id="name" class="lt-input" data-state="invalid" />',
    )
    expect(control.getAttribute("data-state")).toBe("invalid")
  })

  it("still removes the data-state it wrote when the field becomes valid", async () => {
    const { control } = await mountField(
      "",
      '<input id="name" class="lt-input" /><p class="lt-error-text">Error</p>',
    )
    expect(control.getAttribute("data-state")).toBe("invalid")

    ;(document.querySelector(".lt-error-text") as HTMLElement).hidden = true
    await waitForPaint()

    expect(control.hasAttribute("data-state")).toBe(false)
  })

  /*
   * Every control whose stylesheet has `data-state="invalid"`, from the
   * manifest, so one that gets the state later is written here too. The
   * checkbox and the file upload had it for months, and stayed grey.
   */
  const controls = Object.entries(manifest.classes).flatMap(([name, entry]) => {
    const { tags = [], attributes = {} } = entry as {
      tags?: { tag: string }[]
      attributes?: Record<string, { values?: string[] }>
    }
    const tag = tags[0]?.tag
    return attributes["data-state"]?.values?.includes("invalid") &&
      tag !== undefined &&
      ["input", "select", "textarea"].includes(tag)
      ? [{ name, tag }]
      : []
  })
  const TYPES: Record<string, string> = {
    "lt-checkbox": "checkbox",
    "lt-file-upload": "file",
    "lt-radio": "radio",
  }
  const controlOf = ({ name, tag }: { name: string; tag: string }) => {
    const classes = name === "lt-search" ? "lt-input lt-search" : name
    const type = tag === "input" ? ` type="${TYPES[name] ?? "text"}"` : ""
    return (more = "") =>
      `<${tag} id="name" class="${classes}"${type}${more}>${tag === "input" ? "" : `</${tag}>`}`
  }

  it("finds the controls in the manifest", () => {
    expect(controls.map((c) => c.name)).toContain("lt-checkbox")
    expect(controls.length).toBeGreaterThan(5)
  })

  for (const found of controls)
    for (const way of REPLACEMENTS)
      it(`marks ${found.name} as invalid while the error text shows, by ${way}`, async () => {
        const control = controlOf(found)
        const field = (hidden: string, more = "") =>
          `<lt-field id="claimant"><label for="name">Name</label>${control(more)}<p class="lt-error-text"${hidden}>Error</p></lt-field>`
        const state = () =>
          document.getElementById("name")?.getAttribute("data-state")
        mount(field(" hidden"))
        await customElements.whenDefined("lt-field")
        await waitForPaint()
        expect(state()).toBeNull()

        replace(way, "claimant", field(""))
        await waitForPaint()
        expect(state()).toBe("invalid")
        replace(way, "claimant", field(""))
        await waitForPaint()
        expect(state()).toBe("invalid")
        replace(way, "claimant", field(" hidden"))
        await waitForPaint()
        expect(state()).toBeNull()

        // What the template wrote itself stays.
        replace(way, "claimant", field("", ' data-state="success"'))
        await waitForPaint()
        expect(state()).toBe("success")
      })

  it("does not mark one radio button of several, or a switch", async () => {
    const radio = (id: string) =>
      `<input type="radio" class="lt-radio" name="n" id="${id}"><label for="${id}">${id}</label>`
    mount(
      `<lt-field>${radio("a")}${radio("b")}<p class="lt-error-text">Error</p></lt-field>` +
        '<lt-field><input type="checkbox" role="switch" class="lt-switch" id="c"><label for="c">C</label><p class="lt-error-text">Error</p></lt-field>',
    )
    await customElements.whenDefined("lt-field")
    await waitForPaint()
    for (const id of ["a", "b", "c"])
      expect(
        document.getElementById(id)?.hasAttribute("data-state"),
        `data-state on ${id}`,
      ).toBe(false)
    expect(document.getElementById("c")?.getAttribute("aria-invalid")).toBe(
      "true",
    )
  })

  for (const way of REPLACEMENTS)
    it(`leaves a data-state="invalid" the server sent itself, by ${way}, when the error text goes`, async () => {
      // The component wrote it first, and then the server sent the same
      // value. The server's word stays, also once the error text is hidden.
      const field = (state: string, hidden: string) =>
        `<lt-field id="claimant"><label for="name">Name</label><input id="name" class="lt-input"${state} /><p class="lt-error-text"${hidden}>Error</p></lt-field>`
      mount(field("", ""))
      await customElements.whenDefined("lt-field")
      await waitForPaint()
      expect(document.querySelector("input")?.getAttribute("data-state")).toBe(
        "invalid",
      )

      replace(way, "claimant", field(' data-state="invalid"', ""))
      await waitForPaint()
      replace(way, "claimant", field(' data-state="invalid"', " hidden"))
      await waitForPaint()

      expect(document.querySelector("input")?.getAttribute("data-state")).toBe(
        "invalid",
      )
    })

  it("connects only its own parts when a field is inside another", async () => {
    /*
     * A search field in a popover inside the field, or a field in a field, is
     * ordinary markup. `querySelector` over the whole subtree found the
     * innermost field's control first, and the outer field wrote `for`,
     * `aria-describedby` and `id` on it. Each field must see only its own
     * parts.
     */
    document.body.innerHTML = `
      <lt-field id="outer">
        <label id="outer-label">City</label>
        <div popover>
          <lt-field id="inner">
            <label id="inner-label">Search the list</label>
            <input id="inner-input" class="lt-input" type="search" />
            <p class="lt-help-text" id="inner-help">Type at least two letters.</p>
            <p class="lt-error-text" id="inner-error">No matches.</p>
          </lt-field>
        </div>
        <input id="outer-input" class="lt-input" type="text" />
        <p class="lt-help-text" id="outer-help">The city you live in.</p>
      </lt-field>
    `
    await waitForPaint()

    const outerLabel = document.getElementById(
      "outer-label",
    ) as HTMLLabelElement
    const outerInput = document.getElementById(
      "outer-input",
    ) as HTMLInputElement
    const innerLabel = document.getElementById(
      "inner-label",
    ) as HTMLLabelElement
    const innerInput = document.getElementById(
      "inner-input",
    ) as HTMLInputElement

    expect(outerLabel.htmlFor).toBe("outer-input")
    expect(outerInput.getAttribute("aria-describedby")).toBe("outer-help")
    expect(outerInput.hasAttribute("aria-invalid")).toBe(false)

    expect(innerLabel.htmlFor).toBe("inner-input")
    expect(innerInput.getAttribute("aria-describedby")).toBe(
      "inner-help inner-error",
    )
    expect(innerInput.getAttribute("aria-invalid")).toBe("true")
  })

  it("treats an error text hidden with a class as hidden", async () => {
    // `display: none` from a class, such as a utility class in the app, is
    // just as hidden as `hidden`. Only the inline style used to be read.
    document.body.innerHTML = `
      <style>.gone { display: none }</style>
      <lt-field>
        <label class="lt-label" for="e">Email</label>
        <input class="lt-input" id="e">
        <p class="lt-error-text gone">Enter a valid address.</p>
      </lt-field>`
    await waitForPaint()
    const input = document.getElementById("e") as HTMLInputElement
    expect(input.hasAttribute("aria-invalid")).toBe(false)

    ;(document.querySelector(".lt-error-text") as HTMLElement).classList.remove(
      "gone",
    )
    await waitForPaint()
    expect(input.getAttribute("aria-invalid")).toBe("true")
  })

  it("says nothing when the label wraps the whole element", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    document.body.innerHTML = `<label>Name <lt-field><input class="lt-input" name="name"></lt-field></label>`
    await waitForPaint()
    await new Promise((r) => setTimeout(r, 300))
    expect(
      (document.querySelector("input") as HTMLInputElement).labels?.length,
    ).toBe(1)
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it("rewrites for, and reports it, when the label pointed to another id", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    document.body.innerHTML = `<lt-field><label class="lt-label" for="wrong">Name</label><input class="lt-input" id="name"></lt-field>`
    await waitForPaint()
    await new Promise((r) => setTimeout(r, 300))
    expect((document.querySelector("label") as HTMLLabelElement).htmlFor).toBe(
      "name",
    )
    expect(warn).toHaveBeenCalledTimes(1)
    expect(String(warn.mock.calls[0][0])).toContain("pointed to a different id")
    warn.mockRestore()
  })

  it("says nothing about a control without an id that is named by aria-labelledby", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    document.body.innerHTML = `<lt-field><label id="l">Name</label><input class="lt-input" name="name" aria-labelledby="l"></lt-field>`
    await waitForPaint()
    await new Promise((r) => setTimeout(r, 300))
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it("does not point aria-describedby to a hidden error text even when the server says invalid", async () => {
    document.body.innerHTML = `<lt-field>
      <label class="lt-label" for="e">Email</label>
      <input class="lt-input" id="e" aria-invalid="true">
      <p class="lt-error-text" hidden>Enter a valid address.</p>
    </lt-field>`
    await waitForPaint()
    const input = document.getElementById("e") as HTMLInputElement
    expect(input.getAttribute("aria-invalid")).toBe("true")
    expect(input.getAttribute("aria-describedby")).toBeNull()
  })

  it("wires a field a patch turns from hidden into a control", async () => {
    // The control is `input:not([type='hidden'])`, so the observer must see
    // `type` change, or the field that became visible stays without wiring.
    mount(`
      <lt-field>
        <label for="code">Code</label>
        <input id="code" name="code" type="hidden">
        <p class="lt-help-text">Six digits</p>
      </lt-field>
    `)
    await waitForPaint()
    const input = document.getElementById("code") as HTMLInputElement
    input.setAttribute("type", "text")
    await waitForPaint()

    const help = document.querySelector(".lt-help-text") as HTMLElement
    expect(help.id).not.toBe("")
    expect(input.getAttribute("aria-describedby")).toBe(help.id)
  })
})

/*
 * A warning is an error text with `data-variant="warning"`. It says
 * something about the value without the field being wrong: the screen
 * reader hears it with the field, as it hears the help text, and the
 * field is not invalid because of it. What makes a field invalid is an
 * error text that is shown, or the server's own word.
 */
describe("lt-field with a warning", () => {
  beforeAll(() => {
    defineLtField()
  })

  beforeEach(() => {
    document.body.innerHTML = ""
  })

  /** A field with a help text, an error text and a warning, each as the case says. */
  function field(parts: {
    error?: string
    warning?: string
    control?: string
    order?: "error first" | "warning first"
  }) {
    const error =
      parts.error === undefined
        ? ""
        : `<p class="lt-error-text" id="budget-error"${parts.error}>Enter the budget in EB.</p>`
    const warning =
      parts.warning === undefined
        ? ""
        : `<p class="lt-error-text" data-variant="warning"${parts.warning}>This is more than the crew has taken before.</p>`
    return `
      <lt-field id="budget-field">
        <label for="budget">Budget</label>
        <input id="budget" class="lt-input"${parts.control ?? ""} />
        <p class="lt-help-text" id="budget-help">In EB, without spaces.</p>
        ${parts.order === "warning first" ? warning + error : error + warning}
      </lt-field>`
  }
  const input = () => document.getElementById("budget") as HTMLInputElement
  const warningText = () =>
    document.querySelector(
      '.lt-error-text[data-variant="warning"]',
    ) as HTMLElement
  /** What the screen reader is told about the field. */
  const told = () => ({
    describedBy: input().getAttribute("aria-describedby"),
    invalid: input().getAttribute("aria-invalid"),
    state: input().getAttribute("data-state"),
  })

  it("gives a visible warning an id and names it in aria-describedby, and the field is not invalid", async () => {
    mount(field({ warning: "" }))
    await waitForPaint()

    const id = warningText().id
    expect(id, "the warning has an id").not.toBe("")
    expect(told()).toEqual({
      describedBy: `budget-help ${id}`,
      invalid: null,
      state: null,
    })
  })

  it("keeps the id the server wrote on the warning", async () => {
    mount(field({ warning: ' id="over-budget"' }))
    await waitForPaint()

    expect(warningText().id).toBe("over-budget")
    expect(told()).toEqual({
      describedBy: "budget-help over-budget",
      invalid: null,
      state: null,
    })
  })

  for (const [how, written] of [
    ["hidden", ' id="over-budget" hidden'],
    ["display: none in its style", ' id="over-budget" style="display: none"'],
    ["a class that hides it", ' id="over-budget" class="gone"'],
  ] as const)
    it(`leaves a warning with ${how} out of aria-describedby`, async () => {
      mount(
        `<style>.gone { display: none }</style>${field({
          warning: written.replace(' class="gone"', ""),
        })}`,
      )
      if (written.includes("gone")) warningText().classList.add("gone")
      await waitForPaint()

      expect(told()).toEqual({
        describedBy: "budget-help",
        invalid: null,
        state: null,
      })
    })

  it("leaves a warning without text out of aria-describedby", async () => {
    mount(field({ warning: ' id="over-budget"' }))
    warningText().textContent = "  "
    await waitForPaint()

    expect(told()).toEqual({
      describedBy: "budget-help",
      invalid: null,
      state: null,
    })
  })

  it("names a warning that comes to be shown, and takes it out when it is hidden again", async () => {
    mount(field({ warning: ' id="over-budget" hidden' }))
    await waitForPaint()
    expect(told().describedBy).toBe("budget-help")

    warningText().hidden = false
    await waitForPaint()
    expect(told()).toEqual({
      describedBy: "budget-help over-budget",
      invalid: null,
      state: null,
    })

    warningText().hidden = true
    await waitForPaint()
    expect(told()).toEqual({
      describedBy: "budget-help",
      invalid: null,
      state: null,
    })
  })

  for (const order of ["error first", "warning first"] as const) {
    it(`is valid with a warning shown and an error text hidden, ${order} in the markup`, async () => {
      mount(field({ error: " hidden", warning: ' id="over-budget"', order }))
      await waitForPaint()

      expect(told()).toEqual({
        describedBy: "budget-help over-budget",
        invalid: null,
        state: null,
      })
    })

    it(`is invalid by the error text alone, and names the help text, the error text and the warning in that order, ${order} in the markup`, async () => {
      mount(field({ error: "", warning: ' id="over-budget"', order }))
      await waitForPaint()

      expect(told()).toEqual({
        describedBy: "budget-help budget-error over-budget",
        invalid: "true",
        state: "invalid",
      })
    })

    it(`is invalid with an error text shown and a warning hidden, ${order} in the markup`, async () => {
      mount(field({ error: "", warning: ' id="over-budget" hidden', order }))
      await waitForPaint()

      expect(told()).toEqual({
        describedBy: "budget-help budget-error",
        invalid: "true",
        state: "invalid",
      })
    })
  }

  it("takes an error text with another variant than warning as an error", async () => {
    mount(field({ error: ' data-variant="strong"' }))
    await waitForPaint()

    expect(told()).toEqual({
      describedBy: "budget-help budget-error",
      invalid: "true",
      state: "invalid",
    })
  })

  it("leaves the field invalid when the server says so, with only a warning shown", async () => {
    mount(
      field({
        warning: ' id="over-budget"',
        control: ' aria-invalid="true"',
      }),
    )
    await waitForPaint()

    expect(told()).toMatchObject({
      describedBy: "budget-help over-budget",
      invalid: "true",
    })
  })

  it("follows data-variant when it is taken off the warning and put back", async () => {
    mount(field({ warning: ' id="over-budget"' }))
    await waitForPaint()
    expect(told().invalid, "a warning to begin with").toBeNull()

    // The same element is an error text now, and it is shown.
    warningText().removeAttribute("data-variant")
    await waitForPaint()
    expect(told(), "as an error text").toEqual({
      describedBy: "budget-help over-budget",
      invalid: "true",
      state: "invalid",
    })

    document
      .getElementById("over-budget")
      ?.setAttribute("data-variant", "warning")
    await waitForPaint()
    expect(told(), "as a warning again").toEqual({
      describedBy: "budget-help over-budget",
      invalid: null,
      state: null,
    })
  })

  for (const way of REPLACEMENTS)
    it(`follows an update by ${way} that writes an error text where the warning was, and a warning again`, async () => {
      const asWarning = field({ warning: ' id="budget-note"' }).trim()
      const asError = asWarning.replace(' data-variant="warning"', "")
      mount(asWarning)
      await waitForPaint()
      expect(told().invalid, "a warning to begin with").toBeNull()

      replace(way, "budget-field", asError)
      await waitForPaint()
      await waitForPaint()
      expect(told(), "after the error text arrived").toEqual({
        describedBy: "budget-help budget-note",
        invalid: "true",
        state: "invalid",
      })

      replace(way, "budget-field", asWarning)
      await waitForPaint()
      await waitForPaint()
      expect(told(), "after the warning came back").toEqual({
        describedBy: "budget-help budget-note",
        invalid: null,
        state: null,
      })
    })

  // The ways that keep the field's own element: one that writes a new
  // element has a new component, which has nothing to remember.
  for (const way of ["Datastar", "idiomorph"] as const)
    it(`gives the warning the same id and names it again after an update by ${way} that has neither`, async () => {
      // The server writes no id on the warning and no aria-describedby:
      // the component gave both, and gives the same again.
      const sent = field({ warning: "" })
        .replace(' id="budget-help"', "")
        .trim()
      mount(sent)
      await waitForPaint()
      const id = warningText().id
      const before = told()
      expect(id).not.toBe("")
      expect(before.describedBy?.split(" ")).toContain(id)

      replace(way, "budget-field", sent)
      await waitForPaint()
      await waitForPaint()

      expect(warningText().id).toBe(id)
      expect(told()).toEqual(before)
    })

  it("keeps an id of the server's own in aria-describedby beside the warning", async () => {
    mount(
      `${field({
        warning: ' id="over-budget"',
        control: ' aria-describedby="terms"',
      })}<p id="terms">The terms of the job.</p>`,
    )
    await waitForPaint()

    expect(told()).toEqual({
      describedBy: "budget-help over-budget terms",
      invalid: null,
      state: null,
    })
  })

  it("has no accessibility violations with a warning shown", async () => {
    mount(
      field({ warning: ' id="over-budget"' }).replace(
        '<label for="budget">',
        '<label class="lt-label" for="budget">',
      ),
    )
    await waitForPaint()
    await expectNoAccessibilityViolations()
  })

  /*
   * A text that changes kind in place, and a new text of the kind it was.
   * The component gave the first one an id when it had none, and the new
   * one needs an id as well: its own. Two elements with one id is a page
   * where `aria-describedby` reaches only the first of them.
   */
  describe("when a text changes kind and a new one of the old kind arrives", () => {
    /** A field with one text, an error text or a warning, without an id. */
    function fieldWith(first: "error" | "warning") {
      return `
        <lt-field id="budget-field">
          <label for="budget">Budget</label>
          <input id="budget" class="lt-input" />
          <p class="lt-error-text" data-first${first === "warning" ? ' data-variant="warning"' : ""}>The first text.</p>
        </lt-field>`
    }
    const first = () => document.querySelector("[data-first]") as HTMLElement
    const second = () => document.querySelector("[data-second]") as HTMLElement
    /** The ids that stand on more than one element in the document. */
    const twice = () => {
      const ids = [...document.querySelectorAll("[id]")].map((e) => e.id)
      return [...new Set(ids.filter((id, at) => ids.indexOf(id) !== at))]
    }
    const named = () =>
      (input().getAttribute("aria-describedby") ?? "")
        .split(/\s+/)
        .filter(Boolean)

    for (const [from, to] of [
      ["error", "warning"],
      ["warning", "error"],
    ] as const)
      it(`gives each text an id of its own when the ${from} becomes a ${to} and a new ${from} is added`, async () => {
        mount(fieldWith(from))
        await waitForPaint()
        const firstId = first().id
        expect(firstId, "the first text got an id").not.toBe("")

        // The same element, as the other kind.
        if (to === "warning") first().setAttribute("data-variant", "warning")
        else first().removeAttribute("data-variant")
        await waitForPaint()

        // And a new text of the kind the first one was, without an id.
        first().insertAdjacentHTML(
          "afterend",
          `<p class="lt-error-text" data-second${from === "warning" ? ' data-variant="warning"' : ""}>The second text.</p>`,
        )
        await waitForPaint()
        await waitForPaint()

        const ids = [first().id, second().id]
        expect(ids[0], "the first text has an id").not.toBe("")
        expect(ids[1], "the second text has an id").not.toBe("")
        expect(ids[1], "the two texts have the same id").not.toBe(ids[0])
        expect(twice(), "ids on more than one element").toEqual([])
        // Both are shown, so both are named, each once.
        expect(
          named()
            .filter((id) => ids.includes(id))
            .sort(),
        ).toEqual([...ids].sort())
        // An error text is shown either way: the first one or the new one.
        expect(input().getAttribute("aria-invalid")).toBe("true")
        expect(input().getAttribute("data-state")).toBe("invalid")

        // With the error text hidden, the field is valid and only the
        // warning is named.
        const [error, warning] =
          to === "warning" ? [second(), first()] : [first(), second()]
        error.hidden = true
        await waitForPaint()
        expect(input().hasAttribute("aria-invalid")).toBe(false)
        expect(named()).toEqual([warning.id])
        expect(twice()).toEqual([])
      })

    for (const way of ["Datastar", "idiomorph"] as const)
      it(`gives the error text and the warning each its own id back after an update by ${way} that has neither`, async () => {
        // Neither text has an id from the server, and no aria-describedby:
        // the component made both, and makes the same two again.
        const sent = `
          <lt-field id="budget-field">
            <label for="budget">Budget</label>
            <input id="budget" class="lt-input" />
            <p class="lt-error-text" data-first>Enter the budget in EB.</p>
            <p class="lt-error-text" data-variant="warning" data-second>This is more than the crew has taken before.</p>
          </lt-field>`.trim()
        mount(sent)
        await waitForPaint()
        const before = { error: first().id, warning: second().id }
        expect(before.error).not.toBe("")
        expect(before.warning).not.toBe("")
        expect(before.warning).not.toBe(before.error)
        const namedBefore = named()
        expect(namedBefore).toEqual([before.error, before.warning])

        replace(way, "budget-field", sent)
        await waitForPaint()
        await waitForPaint()

        expect({ error: first().id, warning: second().id }).toEqual(before)
        expect(named()).toEqual(namedBefore)
        expect(twice()).toEqual([])
      })
  })
})

/*
 * A help text the page hides is not read either. A screen reader reads a
 * text that aria-describedby points to also when it is hidden, so a help
 * text that only applies sometimes, hidden with `hidden`, or with
 * `data-show` in Datastar, which writes `display: none`, was read to the
 * user while nobody could see it. The error text and the warning were
 * already left out while hidden.
 */
describe("lt-field with a hidden help text", () => {
  beforeAll(() => {
    defineLtField()
  })

  beforeEach(() => {
    document.body.innerHTML = ""
  })

  const field = (help: string) => `
    <style>.gone { display: none }</style>
    <lt-field>
      <label for="deposit">Deposit</label>
      <input id="deposit" class="lt-input" />
      <p class="lt-help-text"${help}>In EB, without the code.</p>
      <p class="lt-error-text" id="deposit-error">Enter the deposit.</p>
    </lt-field>`
  const input = () => document.getElementById("deposit") as HTMLInputElement
  const help = () => document.querySelector(".lt-help-text") as HTMLElement
  const describedBy = () => input().getAttribute("aria-describedby")

  for (const [how, written] of [
    ["hidden", ' id="deposit-help" hidden'],
    ["display: none in its style", ' id="deposit-help" style="display: none"'],
    ["a class that hides it", ' id="deposit-help" class="gone"'],
  ] as const)
    it(`leaves a help text with ${how} out of aria-describedby`, async () => {
      // A second class attribute is dropped by the parser, so the class is
      // added to the element.
      mount(field(written.replace(' class="gone"', "")))
      if (written.includes("gone")) help().classList.add("gone")
      await waitForPaint()

      expect(describedBy()).toBe("deposit-error")
    })

  it("names a help text that comes to be shown, with the same id, and takes it out when it is hidden again", async () => {
    mount(field(" hidden"))
    await waitForPaint()
    const id = help().id
    expect(id, "the hidden help text has an id already").not.toBe("")
    expect(describedBy()).toBe("deposit-error")

    help().hidden = false
    await waitForPaint()
    expect(describedBy()).toBe(`${id} deposit-error`)

    help().hidden = true
    await waitForPaint()
    expect(describedBy()).toBe("deposit-error")
    expect(help().id).toBe(id)
  })

  it("follows display: none written in the style while the page is open, as data-show does", async () => {
    mount(field(' id="deposit-help"'))
    await waitForPaint()
    expect(describedBy()).toBe("deposit-help deposit-error")

    help().style.display = "none"
    await waitForPaint()
    expect(describedBy()).toBe("deposit-error")

    help().style.removeProperty("display")
    await waitForPaint()
    expect(describedBy()).toBe("deposit-help deposit-error")
  })
})

/*
 * A control moved from one `<lt-field>` into another, as an app moves a
 * control between fields. What the first field wrote on it is the first
 * field's, not the server's word: the second field writes what it says
 * itself, and says nothing about a copied mark. A word the server writes on
 * the control after the move is the server's, and stays.
 */
describe("lt-field and a control moved from another lt-field", () => {
  beforeAll(() => {
    defineLtField()
  })

  async function settled() {
    for (let frame = 0; frame < 3; frame++) await waitForPaint()
  }
  /** Every warning about the mark, from now on. */
  function listen(): () => string[] {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    return () =>
      warn.mock.calls
        .map((call) => String(call[0]))
        .filter((message) => message.includes("data-lt-written"))
  }
  /** Two fields, the first with the control, and the control moved into the second. */
  async function moved(first: string, second: string) {
    mount(`
      <lt-field id="first"><label for="moved">Fixer</label><input class="lt-input" id="moved">${first}</lt-field>
      <div id="region"><lt-field id="second"><label for="moved">Runner</label>${second}</lt-field></div>`)
    await settled()
    const control = document.getElementById("moved") as HTMLInputElement
    expect(
      control.hasAttribute("data-lt-written"),
      "the first field marked the control",
    ).toBe(true)
    const said = listen()
    ;(document.getElementById("second") as HTMLElement).append(control)
    await settled()
    return { control, said }
  }
  const describedBy = (control: Element) =>
    (control.getAttribute("aria-describedby") ?? "")
      .split(/\s+/)
      .filter(Boolean)

  it("takes nothing of an invalid field's writes into a valid one", async () => {
    try {
      const { control, said } = await moved(
        `<p class="lt-help-text" id="first-help">Who pays.</p><p class="lt-error-text" id="first-error">Enter the fixer.</p>`,
        `<p class="lt-help-text" id="second-help">Who carries it.</p>`,
      )

      expect(control.hasAttribute("aria-invalid"), "aria-invalid").toBe(false)
      expect(describedBy(control)).toEqual(["second-help"])
      expect(said(), "warnings about a copied mark").toEqual([])
    } finally {
      vi.restoreAllMocks()
    }
  })

  it("takes the first field's help text out of aria-describedby when a control moves into an invalid field, and says nothing about a copied mark", async () => {
    try {
      const { control, said } = await moved(
        `<p class="lt-help-text" id="first-help">Who pays.</p>`,
        `<p class="lt-help-text" id="second-help">Who carries it.</p><p class="lt-error-text" id="second-error">Enter the runner.</p>`,
      )

      expect(control.getAttribute("aria-invalid")).toBe("true")
      expect(describedBy(control).sort()).toEqual([
        "second-error",
        "second-help",
      ])
      expect(said(), "warnings about a copied mark").toEqual([])
    } finally {
      vi.restoreAllMocks()
    }
  })

  it("keeps aria-invalid the server writes on the moved control afterwards", async () => {
    try {
      const { control } = await moved(
        `<p class="lt-error-text" id="first-error">Enter the fixer.</p>`,
        `<p class="lt-help-text" id="second-help">Who carries it.</p>`,
      )

      // The server's version of the region has the control in the second
      // field, and says it is invalid.
      replace(
        "idiomorph",
        "region",
        `<div id="region"><lt-field id="second"><label for="moved">Runner</label><p class="lt-help-text" id="second-help">Who carries it.</p><input class="lt-input" id="moved" aria-invalid="true"></lt-field></div>`,
      )
      await settled()

      const now = document.getElementById("moved") as HTMLInputElement
      expect(now, "the control is the element it was").toBe(control)
      expect(now.getAttribute("aria-invalid")).toBe("true")
    } finally {
      vi.restoreAllMocks()
    }
  })

  it("warns about a mark that is on the control from the start", async () => {
    const said = listen()
    try {
      mount(
        `<lt-field><label for="copied">Fixer</label><input class="lt-input" id="copied" aria-describedby="h" data-lt-written="aria-describedby"><p class="lt-help-text" id="h">Who pays.</p></lt-field>`,
      )
      await settled()

      expect(said().length).toBe(1)
      expect(said()[0]).toContain("found data-lt-written")
    } finally {
      vi.restoreAllMocks()
    }
  })
})

/*
 * A control a script moves in from elsewhere on the page, in place of the
 * field's own. The field's own is gone with what the user had typed in it,
 * but no server update replaced it, and the id is not the cause: the
 * warning that says so sent the developer after the wrong thing. Without
 * `name` on either control, the comparison of names did not tell the two
 * apart.
 */
describe("lt-field and a control moved in by a script", () => {
  beforeAll(() => {
    defineLtField()
  })

  async function settled() {
    for (let frame = 0; frame < 3; frame++) await waitForPaint()
  }
  /** Every warning about a replaced control, from now on. */
  function listen(): () => string[] {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    return () =>
      warn.mock.calls
        .map((call) => String(call[0]))
        .filter((message) => message.includes("replaced the control"))
  }

  it("says nothing about a server update when a control the user typed in elsewhere replaces the field's own", async () => {
    mount(`
      <lt-field><label for="own">Fixer</label><input class="lt-input" id="own"></lt-field>
      <p><input class="lt-input" id="other" aria-label="Runner"></p>`)
    await settled()
    const own = document.getElementById("own") as HTMLInputElement
    const other = document.getElementById("other") as HTMLInputElement
    own.value = "Molly"
    other.value = "Case"
    const said = listen()
    try {
      own.replaceWith(other)
      await settled()

      expect(said()).toEqual([])
    } finally {
      vi.restoreAllMocks()
    }
  })

  it("says nothing about a server update when the control of another field replaces the field's own", async () => {
    mount(`
      <lt-field><label for="own">Fixer</label><input class="lt-input" id="own"></lt-field>
      <lt-field><label for="other">Runner</label><input class="lt-input" id="other"></lt-field>`)
    await settled()
    const own = document.getElementById("own") as HTMLInputElement
    own.value = "Molly"
    const said = listen()
    try {
      own.replaceWith(document.getElementById("other") as HTMLInputElement)
      await settled()

      expect(said()).toEqual([])
    } finally {
      vi.restoreAllMocks()
    }
  })
})

/*
 * The other side of the test above: a control a server update made in
 * place of the one the user had changed, for every kind of control. The
 * browser fills or cleans the value of many inputs itself, as `#000000`
 * for a colour and the middle for a range, so a fresh control's `value`
 * is not its `defaultValue`, and the check that tells a control someone
 * wrote in from a fresh one took such a control for one someone had
 * written in, and the warning never came.
 */
describe("lt-field and a control a server update replaced", () => {
  beforeAll(() => {
    defineLtField()
  })

  /** The type, what the markup adds, and what the user enters. */
  const INPUTS: [string, string, string][] = [
    ["text", "", "Molly"],
    ["search", "", "Molly"],
    ["password", "", "hunter2"],
    ["tel", "", "555 0123"],
    ["email", "", "molly@sprawl.example"],
    ["email", ' value=" case@sprawl.example "', "molly@sprawl.example"],
    ["email", ' multiple value="a@b.example , c@d.example"', "e@f.example"],
    ["url", "", "https://sprawl.example"],
    ["url", ' value=" https://sprawl.example "', "https://chiba.example"],
    ["number", "", "7"],
    ["number", ' value="seven"', "7"],
    ["range", "", "10"],
    ["range", ' min="0" max="10" value="50"', "3"],
    ["color", "", "#ff0000"],
    // The browser reads a colour name: "red" is "#ff0000".
    ["color", ' value="red"', "#00ff00"],
    ["date", "", "2079-12-12"],
    ["date", ' value="12.12.2079"', "2079-12-12"],
    ["time", "", "12:30"],
    ["datetime-local", "", "2079-12-12T12:30"],
    ["month", "", "2079-12"],
    ["week", "", "2079-W50"],
  ]

  async function settled() {
    for (let frame = 0; frame < 3; frame++) await waitForPaint()
  }
  function listen(): () => string[] {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    return () =>
      warn.mock.calls
        .map((call) => String(call[0]))
        .filter((message) => message.includes("replaced the control"))
  }
  const region = (control: (id: string) => string, id: string) =>
    `<div id="region"><lt-field><label for="${id}">Fixer</label>${control(id)}</lt-field></div>`

  /**
   * Mounts the control, lets `change` act on it, and sends it with a new
   * id: idiomorph on the region, or `innerHTML` on the field, whose host
   * stays.
   */
  async function swapped(
    control: (id: string) => string,
    change: (element: HTMLElement) => void,
    way: "idiomorph" | "innerHTML",
  ) {
    mount(region(control, "c-1"))
    await settled()
    change(document.getElementById("c-1") as HTMLElement)
    await settled()
    const said = listen()
    try {
      if (way === "idiomorph")
        replace("idiomorph", "region", region(control, "c-2"))
      else
        (document.querySelector("#region lt-field") as HTMLElement).innerHTML =
          `<label for="c-2">Fixer</label>${control("c-2")}`
      await settled()
      return said()
    } finally {
      vi.restoreAllMocks()
    }
  }

  for (const way of ["idiomorph", "innerHTML"] as const) {
    for (const [type, extra, entered] of INPUTS)
      it(`warns when ${way} replaces an input of type ${type}${extra} the user changed`, async () => {
        const said = await swapped(
          (id) =>
            `<input class="lt-input" type="${type}" name="x" id="${id}"${extra}>`,
          (element) => {
            const input = element as HTMLInputElement
            input.value = entered
            expect(input.value, "the browser took the value").toBe(entered)
          },
          way,
        )
        expect(said).toHaveLength(1)
      })

    for (const type of ["checkbox", "radio"])
      it(`warns when ${way} replaces a ${type} the user checked`, async () => {
        const said = await swapped(
          (id) =>
            `<input class="lt-checkbox" type="${type}" name="x" id="${id}">`,
          (element) => {
            ;(element as HTMLInputElement).checked = true
          },
          way,
        )
        expect(said).toHaveLength(1)
      })

    it(`warns when ${way} replaces a textarea the user wrote in`, async () => {
      const said = await swapped(
        (id) =>
          `<textarea class="lt-textarea" name="x" id="${id}">Draft</textarea>`,
        (element) => {
          ;(element as HTMLTextAreaElement).value = "Molly"
        },
        way,
      )
      expect(said).toHaveLength(1)
    })

    it(`warns when ${way} replaces a select the user changed`, async () => {
      const said = await swapped(
        (id) =>
          `<select class="lt-select" name="x" id="${id}"><option>Molly</option><option>Case</option></select>`,
        (element) => {
          ;(element as HTMLSelectElement).value = "Case"
        },
        way,
      )
      expect(said).toHaveLength(1)
    })

    it(`says nothing when ${way} replaces a colour and a range the user left alone`, async () => {
      for (const type of ["color", "range"]) {
        const said = await swapped(
          (id) => `<input class="lt-input" type="${type}" name="x" id="${id}">`,
          () => {},
          way,
        )
        expect(said, type).toEqual([])
      }
    })
  }
})

/*
 * A control that a script puts in a moment after the field has connected,
 * as a client-only island or a lazy date picker does. The field wires it
 * when it comes, so a warning that there is no control was a false alarm.
 * The island's empty element is what says that something is still to come.
 */
describe("lt-field and a control that comes later", () => {
  beforeAll(() => {
    defineLtField()
  })

  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

  for (const ms of [300, 1500])
    it(`wires a control that comes ${ms} ms later, and says nothing`, async () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
      const surface = mount(`
        <lt-field>
          <label class="lt-label" for="deliver-${ms}">Deliver by</label>
          <astro-island></astro-island>
          <p class="lt-help-text">The crew needs a day's warning.</p>
          <p class="lt-error-text" hidden>Enter the date the job is due.</p>
        </lt-field>`)
      await wait(ms)
      const input = document.createElement("input")
      input.className = "lt-input"
      input.id = `deliver-${ms}`
      surface.querySelector("astro-island")?.replaceWith(input)
      await wait(1200)
      ;(surface.querySelector(".lt-error-text") as HTMLElement).hidden = false
      await waitForPaint()
      await waitForPaint()

      expect(input.getAttribute("aria-describedby")).toMatch(/help.*error/)
      expect(input.getAttribute("aria-invalid")).toBe("true")
      expect(warn.mock.calls.map((call) => String(call[0]))).toEqual([])
      warn.mockRestore()
    })
})
