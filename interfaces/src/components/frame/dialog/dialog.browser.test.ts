/// <reference path="../../../types/css.d.ts" />

import { createElement as h } from "react"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"
import { userEvent } from "vitest/browser"
import { lt as ltReact } from "../../../react"
import {
  expectNoAccessibilityViolations,
  mount,
  waitForPaint,
} from "../../../testing/a11y"
import { attr } from "../../../testing/markup"
import { recipePage } from "../../../testing/recipe-pages"
import { REPLACEMENTS, replace } from "../../../testing/update"
import { errorSummary } from "../error-summary/error-summary"
import { defineLtErrorSummary } from "../error-summary/lt-error-summary"
import { defineLtRows } from "../rows/lt-rows"
import { defineLtTabs } from "../tabs/lt-tabs"
import { dialog } from "./dialog"
import { defineLtDialog } from "./lt-dialog"

import "../../../tokens/tokens.css"
import "./dialog.css"
import "../../css/sr-only/sr-only.css"
import "../../css/button/button.css"
import "../../css/table/table.css"
import "../rows/rows.css"

describe(".lt-dialog", () => {
  beforeEach(() => {
    mount(`
      <button class="lt-button" id="open-button" type="button">Cancel the job</button>
      <dialog class="lt-dialog" id="dialog" aria-labelledby="dialog-title">
        <h2 class="lt-dialog__title" id="dialog-title">Cancel job 222-0481?</h2>
        <div class="lt-dialog__body">
          <p>The crew keeps the advance. This cannot be undone.</p>
        </div>
        <div class="lt-dialog__footer">
          <button class="lt-button" data-variant="secondary" id="keep" type="button">Keep the job</button>
          <button class="lt-button" data-variant="danger" id="delete" type="button">Cancel the job</button>
        </div>
      </dialog>
    `)
  })

  afterEach(() => {
    const d = document.getElementById("dialog") as HTMLDialogElement | null
    if (d?.open) d.close()
  })

  it("moves focus into the dialog when it is opened with showModal", () => {
    const d = document.getElementById("dialog") as HTMLDialogElement
    d.showModal()

    expect(d.open).toBe(true)
    // showModal() moves focus itself. A <dialog open> in the markup does not,
    // and is therefore just a box on the page.
    expect(d.contains(document.activeElement)).toBe(true)
  })

  it("closes with Escape without us writing anything for it", async () => {
    const d = document.getElementById("dialog") as HTMLDialogElement
    d.showModal()

    // A `cancel` dispatched by hand does not trigger the browser's own
    // closing, and a test that did that and then called `close()` itself only
    // tested its own code. Here the key is pressed for real.
    await userEvent.keyboard("{Escape}")

    expect(d.open).toBe(false)
  })

  it("reports back what the user chose", () => {
    const d = document.getElementById("dialog") as HTMLDialogElement
    d.showModal()
    d.close("delete")

    expect(d.returnValue).toBe("delete")
  })

  it("sets the attributes from the builder function", () => {
    const box = dialog({ titleId: "dialog-title" })

    expect(box.dialog).toEqual({
      class: "lt-dialog",
      "aria-labelledby": "dialog-title",
    })
    // When the dialog is to be shown, `open` is in both places. On `<dialog>`
    // it is the fallback for those without JavaScript: without it the content
    // is hidden.
    expect(dialog({ titleId: "t", open: true }).dialog).toEqual({
      class: "lt-dialog",
      "aria-labelledby": "t",
      open: true,
    })
    expect(box.title).toEqual({
      class: "lt-dialog__title",
      id: "dialog-title",
    })
    expect(box.body).toEqual({ class: "lt-dialog__body" })
    expect(box.footer).toEqual({ class: "lt-dialog__footer" })
    expect(dialog.title).toBe("lt-dialog__title")
  })

  it("has no accessibility violations when open", async () => {
    const d = document.getElementById("dialog") as HTMLDialogElement
    d.showModal()

    await waitForPaint()
    await expectNoAccessibilityViolations()
  })
})

describe("the width of the dialog", () => {
  it("does not get wider than the box it is in", async () => {
    /*
     * The dialog worked out its width against the viewport. In a narrower
     * box, such as a panel or a preview, it stuck out.
     *
     * A `<dialog open>` is absolutely positioned by the browser, so `100%` is
     * relative to the nearest positioned parent. Hence `position: relative`
     * on the box here; without it the viewport applies, and that is right
     * for a dialog opened with `showModal()`.
     */
    mount(`
      <div id="narrow" style="width: 240px; position: relative">
        <dialog class="lt-dialog" id="in-box" open>
          <p>Content</p>
        </dialog>
      </div>

      <div id="narrow-surface" style="width: 240px">
        <div class="lt-dialog" id="as-box">
          <p>Content</p>
        </div>
      </div>
    `)

    await waitForPaint()

    for (const [boxId, dialogId] of [
      ["narrow", "in-box"],
      ["narrow-surface", "as-box"],
    ]) {
      const box = document.getElementById(boxId) as HTMLElement
      const dialog = document.getElementById(dialogId) as HTMLElement

      expect(
        dialog.getBoundingClientRect().width,
        dialogId,
      ).toBeLessThanOrEqual(box.getBoundingClientRect().width)
    }
  })
})

/**
 * The server can say the dialog is open, and the component makes the call.
 *
 * Without this, an app that only sends HTML could not open a dialog at all:
 * `showModal()` is a call, and `<dialog open>` is just a box on the page. This
 * was found in an app written in Kotlin with Datastar.
 */
/**
 * Closes the dialog and waits for the `close` event, not for a frame.
 *
 * The event is a queued task, and the component's listener runs in it. A
 * frame can come first, and then the test read the host before the component
 * had removed `open`. The listener here is added after the component's, so it
 * runs last.
 */
async function closeAndWait(d: HTMLDialogElement, value?: string) {
  const closed = new Promise((done) =>
    d.addEventListener("close", done, { once: true }),
  )
  d.close(value)
  await closed
  await waitForPaint()
}

/** Long enough for the component to see an update and to act on it. */
async function settled() {
  for (let frame = 0; frame < 3; frame++) await waitForPaint()
}
/** What a visitor has of the dialog. */
const state = (dialog: HTMLDialogElement) => ({
  open: dialog.open,
  modal: dialog.matches(":modal"),
  seen:
    dialog.getBoundingClientRect().width > 0 &&
    dialog.getBoundingClientRect().height > 0,
})
const SHOWN = { open: true, modal: true, seen: true }
/** Neither open nor in the top layer, and not on the screen. */
const CLOSED = { open: false, modal: false, seen: false }

describe("lt-dialog", () => {
  beforeAll(() => {
    defineLtDialog()
  })

  async function mountDialog(open: boolean) {
    const box = dialog({ titleId: "title", open })
    mount(`
      <lt-dialog ${attr(box.host)}>
        <dialog ${attr(box.dialog)}>
          <h2 ${attr(box.title)}>The decision has been registered</h2>
          <div ${attr(box.body)}><p>Job 222-0481 is open to crews.</p></div>
          <form method="dialog" ${attr(box.footer)}>
            <button class="lt-button" id="close" value="close">Close</button>
          </form>
        </dialog>
      </lt-dialog>
    `)
    await customElements.whenDefined("lt-dialog")
    await waitForPaint()
    return {
      host: document.querySelector("lt-dialog") as HTMLElement,
      d: document.querySelector("dialog") as HTMLDialogElement,
    }
  }

  afterEach(() => {
    const d = document.querySelector("dialog") as HTMLDialogElement | null
    if (d?.open) d.close()
  })

  it("opens as a modal when the server says it is open", async () => {
    const { d } = await mountDialog(true)

    expect(d.open).toBe(true)
    // `:modal` is the difference between `showModal()` and `show()`. Only the
    // first makes the rest of the page unreachable and closes on Escape. Both
    // move focus, so that alone does not tell them apart.
    expect(d.matches(":modal")).toBe(true)
    expect(d.contains(document.activeElement)).toBe(true)
  })

  /*
   * The server sends the dialog open, and the script arrives after something
   * inside it has the focus: the error summary of a form answered with 422,
   * which `defineLt()` defines before the dialog and which focuses itself, or
   * a field the user had started typing in. `showModal()` runs the dialog
   * focusing steps whether or not the focus is inside already, and moved it to
   * the first control. With a button before the box that happened in every
   * engine, and in Firefox also with the box first, since the spec's focus
   * delegate must be sequentially focusable and the box has `tabindex="-1"`.
   * Each test has tags of its own, so nothing is defined before the markup is
   * on the page.
   */
  let lateCount = 0

  function sentOpen(content: (tag: string) => string) {
    const tag = `late-${++lateCount}`
    mount(`
      <lt-dialog-${tag} open>
        <dialog class="lt-dialog" aria-labelledby="t" open>
          <h2 id="t">Edit Ash</h2>
          ${content(tag)}
        </dialog>
      </lt-dialog-${tag}>`)
    return { tag, d: document.querySelector("dialog") as HTMLDialogElement }
  }

  const form = (tag: string, before: string, autofocus = "") => `
    ${before}
    <form>
      <lt-error-summary-${tag} ${attr(errorSummary({ count: 1, id: "errors" }).host)}${autofocus}>
        <h3 id="errors-title">The form has one error</h3>
        <ul><li><a href="#name">Enter the name</a></li></ul>
      </lt-error-summary-${tag}>
      <label for="name">Name</label><input id="name" aria-invalid="true">
    </form>`

  const CLOSE = `<button type="button" id="close">Close</button>`

  for (const before of ["", CLOSE])
    it(`keeps the focus on the error summary sent shown in it${before ? ", behind a button" : ""}`, async () => {
      const { tag, d } = sentOpen((tag) => form(tag, before))
      // The order of `defineLt()`.
      defineLtErrorSummary(`lt-error-summary-${tag}`)
      defineLtDialog(`lt-dialog-${tag}`)
      await waitForPaint()

      expect(d.matches(":modal")).toBe(true)
      expect(document.activeElement?.id).toBe("errors")
    })

  const RENAME = `
    <label for="client">Client</label><input id="client" value="Aster">
    <label for="codename">Codename</label><input id="codename">`

  it("moves the focus to the first field when nobody is in the dialog", async () => {
    const { tag, d } = sentOpen(() => RENAME)
    ;(document.activeElement as HTMLElement | null)?.blur()
    defineLtDialog(`lt-dialog-${tag}`)
    await waitForPaint()

    expect(d.matches(":modal")).toBe(true)
    expect(document.activeElement?.id).toBe("client")
  })

  it("leaves the focus, and what the user types, in the field the user went into before the script arrived", async () => {
    const { tag, d } = sentOpen(() => RENAME)
    const codename = document.getElementById("codename") as HTMLInputElement
    await userEvent.click(codename)
    await userEvent.keyboard("ma")
    defineLtDialog(`lt-dialog-${tag}`)
    await waitForPaint()
    await userEvent.keyboard("sk")

    expect({
      modal: d.matches(":modal"),
      focus: document.activeElement?.id,
      codename: codename.value,
      client: (document.getElementById("client") as HTMLInputElement).value,
    }).toEqual({
      modal: true,
      focus: "codename",
      codename: "mask",
      client: "Aster",
    })
  })

  it("moves the focus in as before from a popover in the dialog, which the modal covers", async () => {
    const { tag, d } = sentOpen(
      () =>
        `${CLOSE}<div popover="manual" id="note"><label for="in-note">Note</label><input id="in-note"></div>`,
    )
    ;(document.getElementById("note") as HTMLElement).showPopover()
    ;(document.getElementById("in-note") as HTMLElement).focus()
    defineLtDialog(`lt-dialog-${tag}`)
    await waitForPaint()

    expect(d.matches(":modal")).toBe(true)
    expect(document.activeElement?.id).toBe("close")
    ;(document.getElementById("note") as HTMLElement).hidePopover()
  })

  it("moves the focus in as before when the summary leaves it alone", async () => {
    const { tag, d } = sentOpen((tag) =>
      form(tag, CLOSE, ` data-autofocus="false"`),
    )
    defineLtErrorSummary(`lt-error-summary-${tag}`)
    defineLtDialog(`lt-dialog-${tag}`)
    await waitForPaint()

    expect(d.matches(":modal")).toBe(true)
    expect(document.activeElement?.id).toBe("close")
  })

  it("leaves it closed when the server says nothing", async () => {
    const { d } = await mountDialog(false)

    expect(d.open).toBe(false)
  })

  it("opens and closes when the server flips the attribute", async () => {
    const { host, d } = await mountDialog(false)

    host.setAttribute("open", "")
    await waitForPaint()
    expect(d.open).toBe(true)

    host.removeAttribute("open")
    await waitForPaint()
    expect(d.open).toBe(false)
  })

  it("removes open from the host when the user closes", async () => {
    const { host, d } = await mountDialog(true)

    await closeAndWait(d)

    // The markup should say the same as the screen. Otherwise the next patch
    // would have opened the dialog again, since the host still said `open`.
    expect(host.hasAttribute("open")).toBe(false)
  })

  it("does not throw when the markup is built detached from the page", async () => {
    // A morpher builds the server's version in a detached tree to compare.
    // The element is upgraded there too, and `showModal()` throws on a dialog
    // that is not in the document.
    //
    // The error does not come out of `innerHTML`: an exception in a reaction
    // on a web component is reported to the window instead. That is why the
    // test listens for `error` rather than wrapping the call.
    const errors: string[] = []
    const listener = (event: ErrorEvent) => errors.push(event.message)
    window.addEventListener("error", listener)

    const box = dialog({ titleId: "t", open: true })
    const holder = document.createElement("div")
    holder.innerHTML = `
      <lt-dialog ${attr(box.host)}>
        <dialog ${attr(box.dialog)}>
          <h2 ${attr(box.title)}>Title</h2>
        </dialog>
      </lt-dialog>`

    await waitForPaint()
    window.removeEventListener("error", listener)

    expect(errors).toEqual([])
    // Two things must hold here. The component must not have called
    // `showModal()`, which is what `:modal` answers. And the server's own
    // `open` must stay, because it is the fallback for those without
    // JavaScript: without it the dialog is hidden, and the content is not
    // there.
    expect(holder.querySelector("dialog")?.matches(":modal")).toBe(false)
    expect(holder.querySelector("dialog")?.hasAttribute("open")).toBe(true)
  })

  it("writes open on the host as the server's word", () => {
    // `true` and not `""`: React 19 sets the property, and the empty string
    // is falsy, so the setter in the component removes the attribute again.
    expect(dialog({ titleId: "t", open: true }).host).toEqual({ open: true })
    expect(dialog({ titleId: "t" }).host).toEqual({})
  })

  it("does not ask the template to preserve anything", () => {
    // `showModal()` sets `open` on `<dialog>` itself, and a morph tears it
    // away again. Before, the template had to write
    // `data-preserve-attr="open"` to prevent that. Now the component puts the
    // attribute back, and if the list comes back here, someone has brought
    // back the contract the template had to copy out.
    expect("data-preserve-attr" in dialog({ titleId: "t" }).dialog).toBe(false)
    expect("data-preserve-attr" in dialog({ titleId: "t" }).host).toBe(false)
  })

  it("opens again when the server sends open again", async () => {
    const { host, d } = await mountDialog(true)

    await closeAndWait(d)
    expect(host.hasAttribute("open")).toBe(false)

    // This is what a morph does: the server's node still says `open`.
    host.setAttribute("open", "")
    await waitForPaint()

    expect(d.open, "the server could not open the dialog again").toBe(true)
  })

  it("reports when it opens and closes", async () => {
    const reports: boolean[] = []
    const { host, d } = await mountDialog(false)
    host.addEventListener("dialog-toggle", (event) => {
      reports.push(event.detail.open)
    })

    host.setAttribute("open", "")
    await waitForPaint()
    await closeAndWait(d)

    expect(reports).toEqual([true, false])
  })

  it("also opens when the template forgot open on the dialog itself", async () => {
    // Handwritten markup, and the documentation showed this for a long time:
    // the host says `open`, but `<dialog>` does not. The builder function
    // gives both now, so this case exists only in templates someone wrote by
    // hand.
    mount(`
      <lt-dialog open>
        <dialog class="lt-dialog" aria-labelledby="title">
          <h2 class="lt-dialog__title" id="title">Title</h2>
        </dialog>
      </lt-dialog>
    `)
    await customElements.whenDefined("lt-dialog")
    await waitForPaint()

    expect(document.querySelector("dialog")?.matches(":modal")).toBe(true)
  })

  it("closes even when the attribute on the dialog was removed first", async () => {
    /*
     * React now controls `open` on `<dialog>`, and updates children before
     * the parent. When the app closes the dialog, the attribute on `<dialog>`
     * is removed before the one on the host, and the component gets here
     * with `dialog.open` already false.
     *
     * Without the component looking at `:modal`, the dialog stayed in the top
     * layer, invisible, with the rest of the page inert: a page where nothing
     * could be clicked, and nothing visible explained why.
     */
    const { host, d } = await mountDialog(true)
    expect(d.matches(":modal")).toBe(true)

    d.removeAttribute("open")
    host.removeAttribute("open")
    await waitForPaint()

    expect(d.matches(":modal"), "the dialog is left in the top layer").toBe(
      false,
    )

    // And the page is usable again: a button outside can take focus.
    const button = document.createElement("button")
    document.body.append(button)
    button.focus()
    const gotFocus = document.activeElement === button
    button.remove()
    expect(gotFocus, "the rest of the page is still inert").toBe(true)
  })

  it("does not reopen a dialog the user closed before the script arrived", async () => {
    /*
     * The server writes `open` in both places, so the content is there
     * without JavaScript, and `<form method="dialog">` closes the box without
     * JavaScript too. When that happens before the component has run, there
     * is no listener, and the first `sync()` saw a host that said "open" and
     * a closed dialog. The dialog then popped up again right after the user
     * had closed it. On mobile it happened every time, because the window
     * there is long enough to fit a tap.
     *
     * The markup is built detached and closed there. `sync()` gives up on a
     * dialog that is not in the page, so no listener is attached, and that
     * is exactly the state a page is in before the script has loaded.
     */
    const box = dialog({ titleId: "title", open: true })
    const holder = document.createElement("div")
    holder.innerHTML = `
      <lt-dialog ${attr(box.host)}>
        <dialog ${attr(box.dialog)}>
          <h2 ${attr(box.title)}>Title</h2>
          <form method="dialog" ${attr(box.footer)}>
            <button class="lt-button" value="close">Close</button>
          </form>
        </dialog>
      </lt-dialog>`

    const d = holder.querySelector("dialog") as HTMLDialogElement
    expect(d.open, "the server did not send it open").toBe(true)

    // The user closes the box while it is just a box on the page.
    d.close("close")

    document.body.append(holder)
    await waitForPaint()

    expect(d.open, "the dialog popped up again").toBe(false)
    expect(
      holder.querySelector("lt-dialog")?.hasAttribute("open"),
      "the host still says it is open",
    ).toBe(false)

    holder.remove()
  })

  it("sends no close event when the server sends the dialog open", async () => {
    /*
     * The server writes `open` on `<dialog>`, and the component must remove
     * it before `showModal()`. If it does that with `close()`, the browser
     * sends a real `close` event, and it comes on every single load. An app
     * listening for `close` directly on `<dialog>`, as the complete example
     * in the documentation does, then got a phantom close before the user
     * had seen the dialog. `dialog-toggle` did not see it, because
     * `handleClose` stops on `:modal`.
     */
    const events: string[] = []
    // `close` does not bubble. A listener on the document in the bubbling
    // phase never sees it, and the test would have passed whatever the
    // component did.
    const listener = (e: Event) => {
      if ((e.target as HTMLElement)?.tagName === "DIALOG") events.push("close")
    }
    document.addEventListener("close", listener, true)

    const { d } = await mountDialog(true)
    document.removeEventListener("close", listener, true)

    expect(d.matches(":modal")).toBe(true)
    expect(events).toEqual([])
  })

  it("does not close itself when the server closes and opens in the same turn", async () => {
    const { host, d } = await mountDialog(true)
    const reports: boolean[] = []
    host.addEventListener("dialog-toggle", (event) => {
      reports.push(event.detail.open)
    })

    // The `close` event is queued, not synchronous. Without a guard it
    // arrived after the dialog had been opened again, and closed it again.
    host.removeAttribute("open")
    host.setAttribute("open", "")

    await waitForPaint()
    await waitForPaint()

    expect(d.matches(":modal"), "the dialog closed itself afterwards").toBe(
      true,
    )
    expect(host.hasAttribute("open")).toBe(true)
    expect(reports).toEqual([false, true])
  })

  it("controls only its own dialog, not one further down the tree", async () => {
    // Another component can have its own `<dialog>` inside this one. It comes
    // first in the document here, so a component that only asked for "the
    // first dialog" would have opened the wrong box.
    const box = dialog({ titleId: "title", open: true })
    mount(`
      <lt-dialog ${attr(box.host)}>
        <div class="some-card">
          <dialog id="foreign"><p>Something else entirely</p></dialog>
        </div>
        <dialog ${attr(box.dialog)} id="mine">
          <h2 ${attr(box.title)}>Title</h2>
        </dialog>
      </lt-dialog>
    `)
    await customElements.whenDefined("lt-dialog")
    await waitForPaint()

    expect((document.getElementById("mine") as HTMLDialogElement).open).toBe(
      true,
    )
    expect((document.getElementById("foreign") as HTMLDialogElement).open).toBe(
      false,
    )
  })

  it("says which button closed it", async () => {
    const { host, d } = await mountDialog(true)
    let answer: string | undefined
    host.addEventListener("dialog-toggle", (event) => {
      answer = event.detail.returnValue
    })

    await closeAndWait(d, "delete")

    expect(answer).toBe("delete")
  })

  it("does not report the previous button when the server closes a dialog it reopened", async () => {
    const { host, d } = await mountDialog(true)
    await closeAndWait(d, "delete")
    host.setAttribute("open", "")
    await waitForPaint()
    expect(d.matches(":modal")).toBe(true)

    const answers: Array<{ open: boolean; returnValue: string }> = []
    host.addEventListener("dialog-toggle", (event) => {
      answers.push(event.detail)
    })
    host.removeAttribute("open")
    await waitForPaint()

    // Before, "delete" came from the previous time, and an app that deleted
    // on that value deleted something the user never asked for.
    expect(answers).toEqual([{ open: false, returnValue: "" }])
  })

  it("is opened by the server also after the host has been moved", async () => {
    const { host, d } = await mountDialog(true)
    await closeAndWait(d, "close")

    // A morpher moves the host and sends it open again. Before, the component
    // saw the `returnValue` from the close, believed the user had closed the
    // dialog before the script arrived, and took `open` from the host.
    const other = document.createElement("div")
    document.body.append(other)
    host.remove()
    host.setAttribute("open", "")
    other.append(host)
    await waitForPaint()

    expect(d.matches(":modal")).toBe(true)
    expect(host.hasAttribute("open")).toBe(true)
  })

  it("keeps the button's value when open is written on the host before close has arrived", async () => {
    // A framework that writes the same `open` again right after the click.
    // Before, the component opened the dialog again and cleared the value,
    // and a listener on `close` read an empty value instead of "delete".
    const { host, d } = await mountDialog(true)
    const read: string[] = []
    d.addEventListener("close", () => read.push(d.returnValue))
    const closed = new Promise((done) =>
      d.addEventListener("close", done, { once: true }),
    )

    d.close("delete")
    host.setAttribute("open", "")
    await closed
    await waitForPaint()

    expect(read).toEqual(["delete"])
    expect(d.matches(":modal")).toBe(false)
    expect(host.hasAttribute("open")).toBe(false)
  })

  it("stays closed after Escape when open is written on the host before close has arrived", async () => {
    // The same as above, closed by a way that leaves no value: Escape, or
    // `close()` without one. Before, the component opened the dialog again,
    // and the user's close was lost without a `dialog-toggle`.
    const { host, d } = await mountDialog(true)
    const reported: boolean[] = []
    host.addEventListener("dialog-toggle", (e) =>
      reported.push((e as CustomEvent<{ open: boolean }>).detail.open),
    )
    const closed = new Promise((done) =>
      d.addEventListener("close", done, { once: true }),
    )
    // A listener on the press writes `open` back, as a framework that sets
    // the same value again.
    d.addEventListener("cancel", () => host.setAttribute("open", ""), {
      once: true,
    })

    d.focus()
    await userEvent.keyboard("{Escape}")
    await closed
    await settled()

    expect(state(d)).toEqual({ open: false, modal: false, seen: false })
    expect(host.hasAttribute("open")).toBe(false)
    expect(reported).toEqual([false])
  })

  it("stays closed after close() without a value when open is written on the host before close has arrived", async () => {
    const { host, d } = await mountDialog(true)
    const reported: boolean[] = []
    host.addEventListener("dialog-toggle", (e) =>
      reported.push((e as CustomEvent<{ open: boolean }>).detail.open),
    )
    const closed = new Promise((done) =>
      d.addEventListener("close", done, { once: true }),
    )

    d.close()
    host.setAttribute("open", "")
    await closed
    await settled()

    expect(state(d)).toEqual({ open: false, modal: false, seen: false })
    expect(host.hasAttribute("open")).toBe(false)
    expect(reported).toEqual([false])
  })

  it("opens a dialog the server sends in place of the open one, without open on it", async () => {
    // A new `<dialog>` while the host says open: the component's to open,
    // also with nothing on it, and also right after the old one was open.
    const { host } = await mountDialog(true)
    const fresh = document.createElement("dialog")
    fresh.innerHTML = "<h2>Job 222-0482</h2>"
    host.replaceChildren(fresh)
    await settled()

    expect(state(fresh)).toEqual(SHOWN)
    expect(host.hasAttribute("open")).toBe(true)
  })

  it("opens a dialog that is moved into a new host", async () => {
    // A dialog closed with a button, moved into a new host the server sends
    // open. Before, the new host believed the user had closed it before the
    // script arrived.
    const { d } = await mountDialog(true)
    await closeAndWait(d, "close")

    const fresh = document.createElement("lt-dialog")
    fresh.setAttribute("open", "")
    fresh.append(d)
    document.body.append(fresh)
    await waitForPaint()

    expect(d.matches(":modal")).toBe(true)
    expect(fresh.hasAttribute("open")).toBe(true)
  })

  it("reports nothing when the dialog is moved inside the host", async () => {
    // A patch that reorders the children takes the dialog out of the top
    // layer, and the component opens it again. Before, it reported
    // `open: true` for a dialog that had been open all along.
    const { host, d } = await mountDialog(true)
    const answers: boolean[] = []
    host.addEventListener("dialog-toggle", (event) => {
      answers.push(event.detail.open)
    })

    host.prepend(document.createElement("span"))
    host.append(d)
    await waitForPaint()

    expect(d.matches(":modal")).toBe(true)
    expect(answers).toEqual([])
  })

  it("reports nothing when an open dialog is moved", async () => {
    const { host, d } = await mountDialog(true)
    const answers: boolean[] = []
    host.addEventListener("dialog-toggle", (event) => {
      answers.push(event.detail.open)
    })

    const other = document.createElement("div")
    document.body.append(other)
    other.append(host)
    await waitForPaint()

    expect(d.matches(":modal")).toBe(true)
    expect(answers).toEqual([])
  })

  it("has no accessibility violations when open", async () => {
    await mountDialog(true)

    await expectNoAccessibilityViolations()
  })

  /*
   * The app opens the dialog itself with `showModal()`, in a host without
   * `open`. The host is the server's word, and the server did not open it,
   * so the host gets no `open` and the page is told nothing, as the page
   * promises for a dialog in a region the server morphs. Before, the next
   * change among the host's children, or a move of the host, closed a dialog
   * the app had opened. How it closes is held by "a dialog the app opened
   * itself, in a region the server morphs" below.
   */
  describe("when the app opens the dialog itself", () => {
    type Told = { open: boolean; returnValue: string }
    /** What the host tells the page with `dialog-toggle`. */
    function listen(host: HTMLElement) {
      const told: Told[] = []
      host.addEventListener("dialog-toggle", (event) => {
        const { open, returnValue } = (event as CustomEvent<Told>).detail
        told.push({ open, returnValue })
      })
      return told
    }
    /** A host without `open`, and the dialog opened by the app, with what the page is told. */
    async function appOpened(attributes: string[] = []) {
      const { host, d } = await mountDialog(false)
      for (const name of attributes) host.setAttribute(name, "")
      await settled()
      const told = listen(host)
      d.showModal()
      await settled()
      return { host, d, told }
    }
    const move = (host: HTMLElement) => {
      const other = document.createElement("div")
      document.body.append(other)
      other.append(host)
    }

    it("stays open when the host's children change, as in a patch", async () => {
      const { host, d, told } = await appOpened()

      host.append(document.createElement("span"))
      await settled()

      expect(state(d), "after the change").toEqual(SHOWN)
      expect(host.hasAttribute("open"), "open on the host").toBe(false)
      expect(told).toEqual([])
    })

    it("is modal again after the host has been moved, and tells nothing", async () => {
      const { host, d, told } = await appOpened()

      move(host)
      await settled()

      expect(state(d), "after the move").toEqual(SHOWN)
      expect(host.hasAttribute("open"), "open on the host").toBe(false)
      expect(told).toEqual([])
    })

    /*
     * With `server-controlled` the server's word is the whole truth, and the
     * host does not say `open`: the app's own call does not count.
     */
    for (const [what, change] of [
      [
        "the host's children change",
        (host: HTMLElement) => host.append(document.createElement("span")),
      ],
      ["the host is moved", move],
    ] as const)
      it(`is closed in a server-controlled host when ${what}`, async () => {
        const { host, d } = await appOpened(["server-controlled"])

        change(host)
        await settled()

        expect(state(d)).toEqual(CLOSED)
      })

    /*
     * The app can open the dialog before the component has seen it: in the
     * same task as an update puts it into a host already on the page, or
     * before the element is defined at all.
     */
    for (const way of ["Datastar", "idiomorph"] as const)
      it(`stays open when ${way} puts the dialog into a host on the page, and the app opens it in the same task`, async () => {
        mount(`<div id="jobs"><lt-dialog></lt-dialog></div>`)
        await customElements.whenDefined("lt-dialog")
        await settled()
        const host = document.querySelector("lt-dialog") as HTMLElement
        const told = listen(host)
        // Datastar runs the app's call from the patch, idiomorph leaves it
        // to the script right after.
        const call = way === "Datastar" ? ` data-init="el.showModal()"` : ""
        replace(
          way,
          "jobs",
          `<div id="jobs"><lt-dialog><dialog class="lt-dialog" id="late"${call} aria-label="Late"><p>New</p></dialog></lt-dialog></div>`,
        )
        if (way === "idiomorph")
          (document.getElementById("late") as HTMLDialogElement).showModal()
        await settled()

        expect(
          state(document.getElementById("late") as HTMLDialogElement),
        ).toEqual(SHOWN)
        expect(told).toEqual([])
      })

    it("stays open when the app opens it before the element is defined", async () => {
      mount(
        `<lt-late><dialog class="lt-dialog" id="late" aria-label="Late"><p>New</p></dialog></lt-late>`,
      )
      const host = document.querySelector("lt-late") as HTMLElement
      const d = document.getElementById("late") as HTMLDialogElement
      const told = listen(host)
      const closes: string[] = []
      d.addEventListener("close", () => closes.push(d.returnValue))
      d.showModal()
      // A tag of its own: `lt-dialog` is defined for the whole file.
      defineLtDialog("lt-late")
      await settled()

      expect(state(d)).toEqual(SHOWN)
      expect(told, "dialog-toggle").toEqual([])
      expect(closes, "close").toEqual([])
    })

    /*
     * When `open` or `server-controlled` on the host changes, the host
     * decides again, as the page says: `open` takes the app's dialog over,
     * removing it closes the dialog, and so does `server-controlled`.
     */
    it("is closed when the server opens it on the host and then closes it", async () => {
      const { host, d } = await appOpened()

      host.setAttribute("open", "")
      await settled()
      expect(d.matches(":modal"), "modal with open on the host").toBe(true)
      host.removeAttribute("open")
      await settled()

      expect(state(d)).toEqual(CLOSED)
    })

    it("reports the host's opening and the user's close, once each, after the server opens it on the host", async () => {
      const { host, d, told } = await appOpened()

      host.setAttribute("open", "")
      await settled()
      const closed = new Promise((done) =>
        d.addEventListener("close", done, { once: true }),
      )
      await userEvent.keyboard("{Escape}")
      await closed
      await settled()

      expect(state(d)).toEqual(CLOSED)
      expect(host.hasAttribute("open")).toBe(false)
      expect(told).toEqual([
        { open: true, returnValue: "" },
        { open: false, returnValue: "" },
      ])
    })

    it("is closed when the host is made server-controlled", async () => {
      const { host, d } = await appOpened()

      host.setAttribute("server-controlled", "")
      await settled()

      expect(state(d)).toEqual(CLOSED)
    })

    /*
     * A new dialog from the server is not the one the app opened. It is the
     * host's, and a host without `open` closes it, as when the app never
     * opened one.
     */
    it("closes a new dialog the host's content is swapped for", async () => {
      const { host } = await appOpened()

      host.innerHTML = `<dialog class="lt-dialog" id="fresh" open aria-label="Fresh"><p>New</p></dialog>`
      await settled()

      expect(
        state(document.getElementById("fresh") as HTMLDialogElement),
      ).toEqual(CLOSED)
    })

    it("closes a new dialog added after the app's dialog was removed", async () => {
      const { host, d } = await appOpened()

      d.remove()
      await settled()
      host.insertAdjacentHTML(
        "beforeend",
        `<dialog class="lt-dialog" id="fresh" open aria-label="Fresh"><p>New</p></dialog>`,
      )
      await settled()

      expect(
        state(document.getElementById("fresh") as HTMLDialogElement),
      ).toEqual(CLOSED)
    })
  })
})

/**
 * The dialog must be in the right place also before it has become a real
 * modal.
 *
 * The server sends `<dialog open>` because the content is otherwise not there
 * without JavaScript. The browser then puts it in the normal flow, and only
 * when the component calls `showModal()` is it moved to the top layer and
 * centred. On a slow connection the jump between those two moments is clearly
 * visible, and it was reported from a phone: the dialog sat high up on the
 * page and landed in the middle half a second later.
 */
describe("the dialog before it is modal", () => {
  /*
   * The state is tested in a frame without scripts.
   *
   * The first version created the element in the test page itself, and it
   * could not be trusted: in a full run `<lt-dialog>` is already registered
   * by another test file, so the dialog became modal before the style was
   * read. A frame with only markup and stylesheets is exactly what the server
   * sends, and nothing else.
   */
  async function inFrameWithoutScript(
    markup: string,
    width = 800,
    height = 600,
  ): Promise<{
    dialog: HTMLDialogElement
    win: Window
    cleanUp: () => void
  }> {
    const tokens = (await import("../../../tokens/tokens.css?inline")).default
    const dialogStyles = (await import("./dialog.css?inline")).default

    const frame = document.createElement("iframe")
    frame.width = String(width)
    frame.height = String(height)
    frame.srcdoc = `<!doctype html><html><head><style>${tokens}\n${dialogStyles}</style></head><body>${markup}</body></html>`
    document.body.append(frame)

    await new Promise((ready) => {
      frame.addEventListener("load", ready, { once: true })
    })

    /*
     * Wait for the frame to have a size, not just for `load`.
     *
     * `100vmax` in the stylesheet is relative to the frame's own window, and
     * that is zero until it has been laid out. Locally it got there before
     * the test read the style, in CI it did not, and then the shadow was zero
     * pixels wide with nothing wrong in the rule.
     */
    await vi.waitFor(() => {
      if (!(frame.contentWindow?.innerWidth ?? 0))
        throw new Error("the frame is not laid out")
    })

    const doc = frame.contentDocument as Document
    return {
      dialog: doc.querySelector("dialog") as HTMLDialogElement,
      win: frame.contentWindow as Window,
      cleanUp: () => frame.remove(),
    }
  }

  it("sits in the middle of the window, with the surface behind painted", async () => {
    const {
      dialog: box,
      win,
      cleanUp,
    } = await inFrameWithoutScript(`
      <lt-dialog>
        <dialog class="lt-dialog" open>
          <h2 class="lt-dialog__title">Welcome</h2>
          <p>Content that is there without JavaScript.</p>
        </dialog>
      </lt-dialog>`)

    try {
      // No scripts in the frame, so the dialog is open without being modal.
      // That is exactly the state the server sends.
      expect(box.matches(":modal")).toBe(false)
      expect(box.open).toBe(true)

      const style = win.getComputedStyle(box)
      expect(style.position).toBe("fixed")

      /*
       * The shadow paints the surface behind, since `::backdrop` exists only
       * in the top layer.
       *
       * Two layers: the card's own shadow, and the surface. And the surface
       * must actually cover the frame, not just sit there as a thin edge.
       */
      const layers = style.boxShadow.split(/,(?![^(]*\))/)
      expect(layers).toHaveLength(2)

      const spread = Math.max(
        ...[...style.boxShadow.matchAll(/(\d+(?:\.\d+)?)px/g)].map((t) =>
          Number(t[1]),
        ),
      )
      expect(spread).toBeGreaterThanOrEqual(
        Math.max(win.innerWidth, win.innerHeight),
      )

      // And it sits in the middle of the frame, not at the top of the flow.
      const rect = box.getBoundingClientRect()
      expect(
        Math.abs(rect.top + rect.height / 2 - win.innerHeight / 2),
      ).toBeLessThan(4)
    } finally {
      cleanUp()
    }
  })

  /*
   * The real claim: no jump, neither vertical nor horizontal.
   *
   * The rule that gives the dialog the place of a modal before it is one has
   * been written three times, and each round moved the jump rather than
   * removing it. First it sat at the top of the flow and landed in the
   * middle. Then it was centred, and the browser's own maximum width clipped
   * it as it became modal. Then the maximum height came along, and it won on
   * specificity before the modal and stopped applying afterwards, so a tall
   * dialog jumped instead.
   *
   * The test reads the box in both states and requires it to stay still. It
   * runs with two kinds of content, since short content never reaches the
   * maximum sizes and then checks nothing.
   */
  for (const { name, content } of [
    {
      name: "with short content",
      content: "<p>Content that is there without JavaScript.</p>",
    },
    {
      name: "with content taller than the screen",
      content: `<div class="lt-dialog__body">${"<p>The terms apply from the date a crew takes the job.</p>".repeat(40)}</div>`,
    },
  ]) {
    it(`does not move when it becomes modal, ${name}`, async () => {
      const {
        dialog: box,
        win,
        cleanUp,
      } = await inFrameWithoutScript(
        `
        <lt-dialog>
          <dialog class="lt-dialog" open>
            <h2 class="lt-dialog__title">Welcome</h2>
            ${content}
          </dialog>
        </lt-dialog>`,
        390,
        700,
      )

      try {
        // If the dialog is already modal here, every claim below is true
        // without anything having been checked.
        expect(box.matches(":modal")).toBe(false)

        const before = box.getBoundingClientRect()

        /*
         * A frame so narrow that the browser's own maximum width for a modal
         * is less than the width the dialog would otherwise take. Without
         * that there is nothing to clip, and the test would pass with the bug
         * in place too. The maximum is worked out with the dialog's own font
         * size, since `2em` does that.
         */
        const em = Number.parseFloat(win.getComputedStyle(box).fontSize)
        expect(
          Math.abs(before.width - (win.innerWidth - 6 - 2 * em)),
        ).toBeLessThanOrEqual(1)

        box.close()
        box.showModal()
        expect(box.matches(":modal")).toBe(true)

        const after = box.getBoundingClientRect()

        // One pixel of slack for rounding, no more.
        expect(Math.abs(after.left - before.left)).toBeLessThanOrEqual(1)
        expect(Math.abs(after.top - before.top)).toBeLessThanOrEqual(1)
        expect(Math.abs(after.width - before.width)).toBeLessThanOrEqual(1)
        expect(Math.abs(after.height - before.height)).toBeLessThanOrEqual(1)
      } finally {
        cleanUp()
      }
    })
  }

  it("lets the body scroll, not the dialog, in both states", async () => {
    /*
     * `.lt-dialog__body` had `overflow-y: auto` without being able to scroll:
     * the dialog was a block, so the body's height was set by its content and
     * never clipped. What scrolled was the dialog itself, and only when it
     * was modal, so the heading and the button row went out of view along
     * with the text.
     */
    const { dialog: box, cleanUp } = await inFrameWithoutScript(
      `
      <lt-dialog>
        <dialog class="lt-dialog" open>
          <h2 class="lt-dialog__title">Terms</h2>
          <div class="lt-dialog__body">${"<p>The terms apply from the date a crew takes the job.</p>".repeat(40)}</div>
          <div class="lt-dialog__footer">
            <button class="lt-button" type="button">Close</button>
          </div>
        </dialog>
      </lt-dialog>`,
      390,
      700,
    )

    const body = box.querySelector(".lt-dialog__body") as HTMLElement
    const footer = box.querySelector(".lt-dialog__footer") as HTMLElement

    const asExpected = () => {
      expect(body.scrollHeight).toBeGreaterThan(body.clientHeight + 1)
      // The dialog itself does not scroll, so the title and the buttons stay.
      expect(box.scrollHeight).toBeLessThanOrEqual(box.clientHeight + 1)
      const card = box.getBoundingClientRect()
      const row = footer.getBoundingClientRect()
      expect(row.top).toBeGreaterThanOrEqual(card.top - 1)
      expect(row.bottom).toBeLessThanOrEqual(card.bottom + 1)
    }

    try {
      // If the dialog is already modal here, the claims below are true
      // without anything having been checked.
      expect(box.matches(":modal")).toBe(false)
      asExpected()

      // And in the top layer, where the browser itself gives the dialog
      // `overflow: auto`.
      box.close()
      box.showModal()
      expect(box.matches(":modal")).toBe(true)
      asExpected()
    } finally {
      cleanUp()
    }
  })

  it("keeps a closed dialog hidden, also with a body", async () => {
    /*
     * The column gave the class a `display`, and an author rule beats the
     * browser's own stylesheet whatever the layer and specificity. Without
     * the hidden state being restored, a closed dialog stood as a card on top
     * of the content around it: from page load for everything that sends the
     * dialog closed, and after every close. That is the recommended use with
     * JavaScript.
     */
    const {
      dialog: box,
      win,
      cleanUp,
    } = await inFrameWithoutScript(`
      <lt-dialog>
        <dialog class="lt-dialog">
          <h2 class="lt-dialog__title">Cancel job 222-0481?</h2>
          <div class="lt-dialog__body">
            <p>The crew keeps the advance.</p>
          </div>
        </dialog>
      </lt-dialog>`)

    try {
      expect(box.open).toBe(false)
      expect(win.getComputedStyle(box).display).toBe("none")
      expect(box.getBoundingClientRect().height).toBe(0)

      // And it comes back when opened, as a column.
      box.showModal()
      expect(win.getComputedStyle(box).display).toBe("flex")

      // And disappears again after closing, which is where it got stuck.
      box.close()
      expect(win.getComputedStyle(box).display).toBe("none")
      expect(box.getBoundingClientRect().height).toBe(0)
    } finally {
      cleanUp()
    }
  })

  it("lets the dialog itself scroll when it has no body", async () => {
    /*
     * `overflow: auto` in the rule before the modal mirrors what the browser
     * gives a modal. Without it `overflow` is `visible` until `showModal()`,
     * and tall content that is not in `.lt-dialog__body` spills out of the
     * rounded card rather than scrolling. The box is the same size either
     * way, so the jump tests do not see it.
     */
    const {
      dialog: box,
      win,
      cleanUp,
    } = await inFrameWithoutScript(
      `
      <lt-dialog>
        <dialog class="lt-dialog" open>
          <h2 class="lt-dialog__title">Terms</h2>
          ${"<p>The terms apply from the date a crew takes the job.</p>".repeat(40)}
        </dialog>
      </lt-dialog>`,
      390,
      700,
    )

    try {
      expect(box.matches(":modal")).toBe(false)
      expect(win.getComputedStyle(box).overflow).toBe("auto")
      expect(box.scrollHeight).toBeGreaterThan(box.clientHeight + 1)
    } finally {
      cleanUp()
    }
  })

  it("does not hide a dialog shown as a popover", async () => {
    /*
     * A popover never sets `open`, so the rule that restores the hidden state
     * must have the same exception as the browser's own stylesheet. Without
     * it a `<dialog popover>` disappeared entirely, without a word.
     */
    const {
      dialog: box,
      win,
      cleanUp,
    } = await inFrameWithoutScript(`
      <dialog class="lt-dialog" popover id="help">
        <h2 class="lt-dialog__title">What does this mean?</h2>
        <div class="lt-dialog__body">
          <p>The order is placed, but no crew has taken it.</p>
        </div>
      </dialog>`)

    try {
      expect(win.getComputedStyle(box).display).toBe("none")

      box.showPopover()
      expect(box.matches(":popover-open")).toBe(true)
      expect(win.getComputedStyle(box).display).toBe("flex")
      expect(box.getBoundingClientRect().width).toBeGreaterThan(0)

      box.hidePopover()
      expect(win.getComputedStyle(box).display).toBe("none")
    } finally {
      cleanUp()
    }
  })

  it("leaves the dialog a block when it has no body", async () => {
    /*
     * The column is switched on by `:has(> .lt-dialog__body)`, and that
     * condition is deliberate. A dialog without a body should not change
     * appearance because the column arrived: a button directly in the dialog
     * should keep its width rather than become its own full-width row.
     */
    const {
      dialog: box,
      win,
      cleanUp,
    } = await inFrameWithoutScript(`
      <lt-dialog>
        <dialog class="lt-dialog" open>
          <h2 class="lt-dialog__title">Terms</h2>
          <p>The terms apply from the date a crew takes the job.</p>
          <button class="lt-button" type="button">Close</button>
        </dialog>
      </lt-dialog>`)

    try {
      expect(win.getComputedStyle(box).display).toBe("block")

      const button = box.querySelector(".lt-button") as HTMLElement
      const width = button.getBoundingClientRect().width
      expect(width).toBeGreaterThan(0)
      // Not stretched to full width the way a flex item would have been.
      expect(width).toBeLessThan(box.getBoundingClientRect().width / 2)
    } finally {
      cleanUp()
    }
  })

  it("leaves the dialog a block when the body is wrapped", async () => {
    /*
     * What the documentation promises in the table of classes: the body must
     * be a direct child. If it is wrapped, in a `<form>` for example, the
     * dialog is what scrolls, as before the column arrived. Then the heading
     * goes out of view, and that is why the condition is written out.
     */
    const {
      dialog: box,
      win,
      cleanUp,
    } = await inFrameWithoutScript(
      `
      <lt-dialog>
        <dialog class="lt-dialog" open>
          <form method="dialog">
            <h2 class="lt-dialog__title">Terms</h2>
            <div class="lt-dialog__body">${"<p>The terms apply from the date a crew takes the job.</p>".repeat(40)}</div>
          </form>
        </dialog>
      </lt-dialog>`,
      390,
      700,
    )

    try {
      expect(win.getComputedStyle(box).display).toBe("block")

      const body = box.querySelector(".lt-dialog__body") as HTMLElement
      expect(body.scrollHeight).toBeLessThanOrEqual(body.clientHeight + 1)
      expect(box.scrollHeight).toBeGreaterThan(box.clientHeight + 1)
    } finally {
      cleanUp()
    }
  })

  it("does not touch a dialog used without the component", async () => {
    // A `.lt-dialog` on its own, and deliberately not modal, should stay
    // where it is.
    const {
      dialog: box,
      win,
      cleanUp,
    } = await inFrameWithoutScript(
      `<dialog class="lt-dialog" open>Without a host</dialog>`,
    )

    try {
      expect(win.getComputedStyle(box).position).not.toBe("fixed")
    } finally {
      cleanUp()
    }
  })
})

describe("lt-dialog with server-controlled", () => {
  beforeAll(() => {
    defineLtDialog()
  })

  it("reports once also when React takes open from the child before the host", async () => {
    // React updates children before the parent. Then the host's `open` is
    // already gone when the component closes the dialog, and without a report
    // from here the app never learnt that it was closed.
    const box = dialog({ titleId: "sc2-title", open: true })
    mount(`
      <lt-dialog server-controlled ${attr(box.host)}>
        <dialog ${attr(box.dialog)}>
          <h2 ${attr(box.title)}>The decision has been registered</h2>
        </dialog>
      </lt-dialog>
    `)
    await customElements.whenDefined("lt-dialog")
    await waitForPaint()

    const host = document.querySelector("lt-dialog") as HTMLElement
    const d = document.querySelector("dialog") as HTMLDialogElement
    const reports: boolean[] = []
    host.addEventListener("dialog-toggle", (e) => reports.push(e.detail.open))

    d.removeAttribute("open")
    host.removeAttribute("open")
    await waitForPaint()
    await waitForPaint()

    expect(d.matches(":modal")).toBe(false)
    expect(reports).toEqual([false])
  })

  it("closes a modal dialog when the patch takes open from it", async () => {
    /*
     * The server decides the state, and sends the region again without
     * `open` on `<dialog>`. Repair was switched off, but nobody called
     * `close()`: the dialog was left with `:modal` and `display: none`, and
     * nothing on the page could be clicked. The documentation promises that
     * every patch decides, also when the dialog is in the top layer.
     */
    const box = dialog({ titleId: "sc-title", open: true })
    mount(`
      <lt-dialog server-controlled ${attr(box.host)}>
        <dialog ${attr(box.dialog)}>
          <h2 ${attr(box.title)}>The decision has been registered</h2>
          <form method="dialog" ${attr(box.footer)}>
            <button class="lt-button" value="close">Close</button>
          </form>
        </dialog>
      </lt-dialog>
      <button id="outside">Outside</button>
    `)
    await customElements.whenDefined("lt-dialog")
    await waitForPaint()

    const host = document.querySelector("lt-dialog") as HTMLElement
    const d = document.querySelector("dialog") as HTMLDialogElement
    const reports: boolean[] = []
    host.addEventListener("dialog-toggle", (e) => reports.push(e.detail.open))
    expect(d.matches(":modal")).toBe(true)

    d.removeAttribute("open")
    await waitForPaint()
    await waitForPaint()

    expect(d.matches(":modal"), "the dialog is left in the top layer").toBe(
      false,
    )
    expect(host.hasAttribute("open")).toBe(false)
    expect(reports).toEqual([false])

    const button = document.getElementById("outside") as HTMLElement
    button.focus()
    expect(document.activeElement, "the rest of the page is still inert").toBe(
      button,
    )
  })
})

/**
 * Where the content of a box starts, inside its padding. The body reaches a
 * little outside its content, for the focus ring of a field in it.
 */
function contentTop(element: HTMLElement): number {
  return (
    element.getBoundingClientRect().top +
    Number.parseFloat(getComputedStyle(element).paddingTop)
  )
}

describe("the dialog with a coloured header", () => {
  it("gives the header the colour and moves the spacing out into the parts", async () => {
    // Without this, two dialogs in the game demo overrode padding on three
    // classes to get a coloured band all the way to the edges.
    const box = dialog({ titleId: "colour-title", color: "success" })
    expect(box.dialog["data-color"]).toBe("success")
    expect(dialog({ titleId: "x" }).dialog["data-color"]).toBeUndefined()

    mount(`
      <dialog ${attr(box.dialog)} open>
        <div ${attr(box.header)}>
          <h2 ${attr(box.title)}>Full marks</h2>
          <p ${attr(box.subtitle)}>25 of 25 points</p>
        </div>
        <div ${attr(box.body)}><p>All four hit.</p></div>
        <form method="dialog" ${attr(box.footer)}><button class="lt-button" value="close">Close</button></form>
      </dialog>
    `)
    await waitForPaint()

    const d = document.querySelector("dialog") as HTMLElement
    const header = d.querySelector(".lt-dialog__header") as HTMLElement
    const body = d.querySelector(".lt-dialog__body") as HTMLElement
    const footer = d.querySelector(".lt-dialog__footer") as HTMLElement
    // A reference with the token set directly, so the colour is compared
    // fully resolved.
    const reference = document.createElement("div")
    reference.style.background = "var(--lt-color-success-surface)"
    document.body.append(reference)

    expect(getComputedStyle(d).paddingTop).toBe("0px")
    expect(getComputedStyle(header).paddingTop).not.toBe("0px")
    expect(getComputedStyle(body).paddingTop).not.toBe("0px")
    expect(getComputedStyle(footer).marginTop).toBe("0px")
    expect(getComputedStyle(header).backgroundColor).toBe(
      getComputedStyle(reference).backgroundColor,
    )
    expect(getComputedStyle(header).backgroundColor).not.toBe(
      getComputedStyle(body).backgroundColor,
    )
    reference.remove()
  })

  it("gives no stripe when the header has no colour", async () => {
    const box = dialog({ titleId: "neutral-title" })
    mount(`
      <dialog ${attr(box.dialog)} open>
        <div ${attr(box.header)}><h2 ${attr(box.title)}>Neutral</h2></div>
        <div ${attr(box.body)}><p>Text.</p></div>
      </dialog>
    `)
    await waitForPaint()

    const header = document.querySelector(".lt-dialog__header") as HTMLElement
    const body = document.querySelector(".lt-dialog__body") as HTMLElement
    const reference = document.createElement("div")
    reference.style.paddingTop = "var(--lt-spacing-2)"
    document.body.append(reference)

    // The header's bottom spacing is the heading's usual margin, and the body
    // adds nothing, so the distance down to the text is the same as without
    // a header.
    expect(getComputedStyle(header).paddingBottom).toBe(
      getComputedStyle(reference).paddingTop,
    )
    expect(contentTop(body)).toBeCloseTo(
      header.getBoundingClientRect().bottom,
      1,
    )
    reference.remove()
  })

  it("gives neutral the same spacing as no colour", async () => {
    const box = dialog({ titleId: "plain-title" })
    const neutral = dialog({ titleId: "neutral-value-title" })
    mount(`
      <dialog ${attr(box.dialog)} id="plain" open>
        <div ${attr(box.header)}><h2 ${attr(box.title)}>Plain</h2></div>
        <div ${attr(box.body)}><p>Text.</p></div>
      </dialog>
      <dialog ${attr(neutral.dialog)} id="neutral" data-color="neutral" open>
        <div ${attr(neutral.header)}><h2 ${attr(neutral.title)}>Neutral</h2></div>
        <div ${attr(neutral.body)}><p>Text.</p></div>
      </dialog>
    `)
    await waitForPaint()

    // `neutral` is the default value, and the editor suggests it. Before, it
    // got 20 pixels under the heading instead of 8.
    const style = (id: string, part: string) =>
      getComputedStyle(document.querySelector(`#${id} ${part}`) as Element)
    expect(style("neutral", ".lt-dialog__header").paddingBottom).toBe(
      style("plain", ".lt-dialog__header").paddingBottom,
    )
    const part = (selector: string) =>
      document.querySelector(`#neutral ${selector}`) as HTMLElement
    expect(contentTop(part(".lt-dialog__body"))).toBeCloseTo(
      part(".lt-dialog__header").getBoundingClientRect().bottom,
      1,
    )
  })

  it("keeps the distance to the button row when an uncoloured header sits right above it", async () => {
    // A confirmation dialog with only a heading and buttons. With the bottom
    // spacing set to zero, the buttons sat right up against the heading.
    const withHeader = dialog({ titleId: "short-title" })
    mount(`
      <dialog ${attr(withHeader.dialog)} open id="with">
        <div ${attr(withHeader.header)}><h2 ${attr(withHeader.title)}>Cancel?</h2></div>
        <form method="dialog" ${attr(withHeader.footer)}><button class="lt-button" value="yes">Yes</button></form>
      </dialog>
      <dialog ${attr(dialog({ titleId: "short-title-2" }).dialog)} open id="without">
        <h2 class="lt-dialog__title" id="short-title-2">Cancel?</h2>
        <form method="dialog" class="lt-dialog__footer"><button class="lt-button" value="yes">Yes</button></form>
      </dialog>
    `)
    await waitForPaint()

    // To the button, not to the button row's box: the row's spacing is inside
    // the box with a header, and below the box as a margin without. What the
    // user sees is the button.
    const gap = (id: string) => {
      const d = document.getElementById(id) as HTMLElement
      const title = d.querySelector("h2") as HTMLElement
      const button = d.querySelector("button") as HTMLElement
      return (
        button.getBoundingClientRect().top -
        title.getBoundingClientRect().bottom
      )
    }
    expect(Math.round(gap("with"))).toBe(Math.round(gap("without")))
    expect(gap("with")).toBeGreaterThan(0)
  })

  it("stays as before without a header", async () => {
    const box = dialog({ titleId: "default-title" })
    mount(`
      <dialog ${attr(box.dialog)} open>
        <h2 ${attr(box.title)}>Default</h2>
        <div ${attr(box.body)}><p>Text.</p></div>
      </dialog>
    `)
    await waitForPaint()

    const d = document.querySelector("dialog") as HTMLElement
    expect(getComputedStyle(d).paddingTop).not.toBe("0px")
  })

  it("knows its colours", () => {
    expect(dialog.colors).toEqual([
      "neutral",
      "brand",
      "info",
      "success",
      "warning",
      "danger",
    ])
    expect(dialog.isColor("brand")).toBe(true)
    expect(dialog.isColor("purple")).toBe(false)
    expect(dialog.header).toBe("lt-dialog__header")
  })
})

describe("lt-dialog wires from bare structure", () => {
  beforeAll(() => {
    defineLtDialog()
  })

  afterEach(() => {
    const d = document.querySelector("dialog") as HTMLDialogElement | null
    if (d?.open) d.close()
  })

  const BARE = `
    <lt-dialog>
      <dialog>
        <h2>Cancel job 222-0481?</h2>
        <div class="lt-dialog__body"><p>The crew keeps the advance.</p></div>
        <form method="dialog" class="lt-dialog__footer">
          <button class="lt-button" value="keep">Keep the job</button>
        </form>
      </dialog>
    </lt-dialog>`

  async function mountBare(markup = BARE) {
    mount(markup)
    await customElements.whenDefined("lt-dialog")
    await waitForPaint()
    return {
      d: document.querySelector("dialog") as HTMLDialogElement,
      title: document.querySelector("h2") as HTMLElement,
    }
  }

  it("gives the dialog its class and its name from the heading", async () => {
    const { d, title } = await mountBare()

    expect(d.classList.contains("lt-dialog")).toBe(true)
    expect(title.classList.contains("lt-dialog__title")).toBe(true)
    expect(title.id).not.toBe("")
    expect(d.getAttribute("aria-labelledby")).toBe(title.id)
  })

  it("follows a heading the server replaced with one of another id", async () => {
    // Only the heading is patched; the <dialog> and the name the component
    // wrote on it stay. The name pointed at the id that was gone, and a
    // screen reader announced the dialog without a name.
    const { d } = await mountBare(BARE.replace("<h2>", '<h2 id="cancel-222">'))
    expect(d.getAttribute("aria-labelledby")).toBe("cancel-222")

    d.querySelector("h2")?.replaceWith(
      Object.assign(document.createElement("h2"), {
        id: "cancel-223",
        textContent: "Cancel job 222-0482?",
      }),
    )
    await waitForPaint()

    expect(d.getAttribute("aria-labelledby")).toBe("cancel-223")
  })

  for (const way of ["Datastar", "idiomorph"] as const)
    it(`leaves an aria-labelledby the server sent by ${way} with the same id the component wrote`, async () => {
      // The server's own word, the same value as the component's. A name
      // beside it with aria-label does not take it away.
      const markup = (named: string) =>
        `<lt-dialog id="cancel"><dialog${named}><h2 id="cancel-title">Cancel job 222-0481?</h2><form method="dialog"><button class="lt-button" value="keep">Keep the job</button></form></dialog></lt-dialog>`
      mount(markup(""))
      await customElements.whenDefined("lt-dialog")
      await waitForPaint()
      const d = () => document.querySelector("dialog") as HTMLDialogElement
      expect(d().getAttribute("aria-labelledby")).toBe("cancel-title")

      replace(
        way,
        "cancel",
        markup(' aria-labelledby="cancel-title" aria-label="Cancel"'),
      )
      await waitForPaint()

      expect(d().getAttribute("aria-labelledby")).toBe("cancel-title")
    })

  it("takes a blank aria-label for no name, and names the dialog from the heading", async () => {
    const { d, title } = await mountBare(
      BARE.replace("<dialog>", '<dialog aria-label=" ">'),
    )
    expect(d.getAttribute("aria-labelledby")).toBe(title.id)
  })

  it("lets go of the name it wrote when the server names the dialog with aria-label", async () => {
    const { d } = await mountBare()
    d.setAttribute("aria-label", "Cancel the job")
    await waitForPaint()

    expect(d.hasAttribute("aria-labelledby")).toBe(false)
  })

  it("leaves a name from aria-label, and does not touch the heading", async () => {
    // The heading is then not the title, and should get neither an id nor the
    // class that styles it as one.
    const { d, title } = await mountBare(
      BARE.replace("<dialog>", '<dialog aria-label="Cancel the job">'),
    )

    expect(d.hasAttribute("aria-labelledby")).toBe(false)
    expect(d.getAttribute("aria-label")).toBe("Cancel the job")
    expect(title.id).toBe("")
    expect(title.classList.contains("lt-dialog__title")).toBe(false)
  })

  it("gives the class to the heading the server pointed to", async () => {
    const { d } = await mountBare(
      BARE.replace("<dialog>", '<dialog aria-labelledby="own-title">').replace(
        "<h2>Cancel job 222-0481?</h2>",
        '<p id="own-title">Cancel job 222-0481?</p><h2>Attachments</h2>',
      ),
    )
    const own = document.getElementById("own-title") as HTMLElement
    const h2 = d.querySelector("h2") as HTMLElement

    expect(own.classList.contains("lt-dialog__title")).toBe(true)
    expect(h2.classList.contains("lt-dialog__title")).toBe(false)
    expect(h2.id).toBe("")
  })

  it("does not make a heading in the body the title", async () => {
    // The heading in the body belongs to the content. The title is the first
    // heading outside the body, also when it comes after the body.
    const { d } = await mountBare(
      BARE.replace("<h2>Cancel job 222-0481?</h2>", "")
        .replace(
          "<p>The crew keeps the advance.</p>",
          "<h3>The attachments</h3><p>The crew keeps the advance.</p>",
        )
        .replace(
          '<form method="dialog"',
          '<h2>Cancel job 222-0481?</h2><form method="dialog"',
        ),
    )
    const h3 = d.querySelector("h3") as HTMLElement
    const h2 = d.querySelector("h2") as HTMLElement

    expect(h3.classList.contains("lt-dialog__title")).toBe(false)
    expect(h3.id).toBe("")
    expect(h2.classList.contains("lt-dialog__title")).toBe(true)
    expect(d.getAttribute("aria-labelledby")).toBe(h2.id)
  })

  it("does not touch the heading in a nested dialog", async () => {
    // The nested dialog's heading comes first in document order, and is
    // still not the outer dialog's title. The heading after it is.
    const { d } = await mountBare(
      BARE.replace("<h2>Cancel job 222-0481?</h2>", "").replace(
        '<form method="dialog"',
        '<dialog id="inner"><h2>Are you sure?</h2></dialog>' +
          '<h2 id="outer">Cancel job 222-0481?</h2><form method="dialog"',
      ),
    )
    const inner = d.querySelector("#inner h2") as HTMLElement
    const outer = d.querySelector("#outer") as HTMLElement

    expect(inner.classList.contains("lt-dialog__title")).toBe(false)
    expect(outer.classList.contains("lt-dialog__title")).toBe(true)
    expect(d.getAttribute("aria-labelledby")).toBe("outer")
  })

  it("does not count a body outside its own dialog", async () => {
    // A confirmation in the body of a settings dialog: the inner dialog's
    // heading is in the outer dialog's body, but that body is not the inner
    // one's, so the heading is still its title.
    mount(`
      <dialog id="outer" aria-label="Settings">
        <div class="lt-dialog__body">
          <lt-dialog>
            <dialog id="inner">
              <h2 id="sure">Are you sure?</h2>
              <form method="dialog" class="lt-dialog__footer">
                <button class="lt-button" value="cancel">Cancel</button>
              </form>
            </dialog>
          </lt-dialog>
        </div>
      </dialog>
    `)
    await customElements.whenDefined("lt-dialog")
    await waitForPaint()
    const inner = document.getElementById("inner") as HTMLDialogElement
    const title = document.getElementById("sure") as HTMLElement

    expect(title.classList.contains("lt-dialog__title")).toBe(true)
    expect(inner.getAttribute("aria-labelledby")).toBe("sure")
  })

  it("does not reopen when a class changes in the same task as the close", async () => {
    /*
     * `close()` removes `open` synchronously and queues the `close` event,
     * and the observer runs before it. When the component saw a class record
     * and ran the whole of `sync()`, it found a host with `open` and a dialog
     * that was not modal, and opened it again. The user had to close twice.
     */
    const { d } = await mountBare(
      BARE.replace("<lt-dialog>", "<lt-dialog open>").replace(
        "<dialog>",
        "<dialog open>",
      ),
    )
    const host = document.querySelector("lt-dialog") as HTMLElement
    const button = d.querySelector("button") as HTMLButtonElement
    expect(d.matches(":modal")).toBe(true)

    const reported: boolean[] = []
    host.addEventListener("dialog-toggle", (e) => reported.push(e.detail.open))
    const closed = new Promise((r) =>
      d.addEventListener("close", r, { once: true }),
    )
    d.close("delete")
    button.classList.add("busy")
    await closed
    await waitForPaint()

    expect(d.open).toBe(false)
    expect(host.hasAttribute("open")).toBe(false)
    expect(reported).toEqual([false])
  })

  it("does not reopen when a node changes inside the dialog in the same task", async () => {
    // The same race as above, through another door: a `childList` record
    // inside the dialog, such as `button.textContent = "Deleting…"` or a patch
    // from an event stream, is not a swap of the dialog and must not run the
    // open-and-close logic.
    const { d } = await mountBare(
      BARE.replace("<lt-dialog>", "<lt-dialog open>").replace(
        "<dialog>",
        "<dialog open>",
      ),
    )
    const host = document.querySelector("lt-dialog") as HTMLElement
    const body = d.querySelector(".lt-dialog__body") as HTMLElement
    expect(d.matches(":modal")).toBe(true)

    const reported: boolean[] = []
    host.addEventListener("dialog-toggle", (e) => reported.push(e.detail.open))
    const closed = new Promise((r) =>
      d.addEventListener("close", r, { once: true }),
    )
    d.close("delete")
    body.append(document.createElement("p"))
    await closed
    await waitForPaint()

    expect(d.open).toBe(false)
    expect(host.hasAttribute("open")).toBe(false)
    expect(reported).toEqual([false])
  })

  it("puts the wiring back with the same id after a patch", async () => {
    const { d, title } = await mountBare()
    const id = title.id

    // The way a morph does it: everything not in the server's HTML is removed.
    d.removeAttribute("class")
    d.removeAttribute("aria-labelledby")
    title.removeAttribute("id")
    title.removeAttribute("class")
    await waitForPaint()

    expect(title.id).toBe(id)
    expect(d.getAttribute("aria-labelledby")).toBe(id)
    expect(d.classList.contains("lt-dialog")).toBe(true)
    expect(title.classList.contains("lt-dialog__title")).toBe(true)
  })

  it("writes nothing on markup from lt.dialog()", async () => {
    // The direct claim behind "what the server wrote stays": zero mutation
    // records from the component's first round.
    const box = dialog({ titleId: "title" })
    const wrapper = document.createElement("div")
    wrapper.innerHTML = `
      <lt-dialog ${attr(box.host)}>
        <dialog ${attr(box.dialog)}>
          <h2 ${attr(box.title)}>The decision has been registered</h2>
          <div ${attr(box.body)}><p>Job 222-0481 is open to crews.</p></div>
        </dialog>
      </lt-dialog>`
    const host = wrapper.querySelector("lt-dialog") as HTMLElement
    const records: MutationRecord[] = []
    const observer = new MutationObserver((r) => records.push(...r))
    observer.observe(host, {
      attributes: true,
      childList: true,
      subtree: true,
    })

    document.body.append(wrapper)
    await customElements.whenDefined("lt-dialog")
    await waitForPaint()

    expect(records.map((p) => `${p.type} ${p.attributeName}`)).toEqual([])
    observer.disconnect()
    wrapper.remove()
  })

  it("names the dialog after its heading when an update removes aria-label", async () => {
    // The component did not watch `aria-label`, and the dialog had no name
    // until something else changed.
    const { d, title } = await mountBare(
      BARE.replace("<lt-dialog>", "<lt-dialog open>").replace(
        "<dialog>",
        '<dialog class="lt-dialog" aria-label="Confirm" open>',
      ),
    )

    d.removeAttribute("aria-label")
    await waitForPaint()

    expect(title.id).not.toBe("")
    expect(d.getAttribute("aria-labelledby")).toBe(title.id)
  })

  it("reports no close for a dialog that never opened", async () => {
    // The component closes a `<dialog open>` the host does not hold open,
    // and that close came out as `dialog-toggle` with `open: false`.
    const reported: boolean[] = []
    const listener = new AbortController()
    document.addEventListener(
      "dialog-toggle",
      (e) => reported.push((e as CustomEvent<{ open: boolean }>).detail.open),
      { signal: listener.signal },
    )
    await mountBare(BARE.replace("<dialog>", '<dialog class="lt-dialog" open>'))
    listener.abort()

    expect(reported).toEqual([])
  })

  /*
   * A mark the server's markup carries is a mark copied into the template,
   * also on a dialog the component once named and has let go of since.
   */
  it("warns about a copied mark on a dialog it named once and let go of", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      const { d, title } = await mountBare(
        `<lt-dialog><dialog><h2>Title</h2><div class="lt-dialog__body"><p>x</p></div></dialog></lt-dialog>`,
      )
      expect(d.getAttribute("data-lt-written"), "the component named it").toBe(
        "aria-labelledby",
      )
      title.remove()
      await waitForPaint()
      await waitForPaint()
      expect(d.hasAttribute("aria-labelledby"), "and let the name go").toBe(
        false,
      )
      const said = () =>
        warn.mock.calls
          .map((call) => String(call[0]))
          .filter((message) => message.includes("data-lt-written"))
      expect(said()).toEqual([])

      // The server's next version, from a template with the mark copied in.
      d.insertAdjacentHTML("afterbegin", `<h2 id="srv-t">Title</h2>`)
      d.setAttribute("aria-labelledby", "srv-t")
      d.setAttribute("data-lt-written", "aria-labelledby")
      for (let frame = 0; frame < 3; frame++) await waitForPaint()

      expect(said().length, "warnings about a copied mark").toBe(1)
      expect(said()[0]).toContain("found data-lt-written")
    } finally {
      vi.restoreAllMocks()
    }
  })
})

describe("lt-dialog when React writes the property", () => {
  beforeAll(() => {
    defineLtDialog()
  })

  it("removes open when the property is set to undefined", async () => {
    /*
     * React 19 writes `el.open = undefined` when a prop goes from `true` to
     * absent. `toggleAttribute(name, undefined)` toggles, so a dialog the
     * user had closed got `open` back and opened again.
     */
    const box = dialog({ titleId: "title" })
    mount(
      `<lt-dialog><dialog ${attr(box.dialog)}><h2 ${attr(box.title)}>Cancel?</h2></dialog></lt-dialog>`,
    )
    await customElements.whenDefined("lt-dialog")
    const host = document.querySelector("lt-dialog") as HTMLElement & {
      open: boolean | undefined
    }

    host.open = undefined
    expect(host.hasAttribute("open"), "undefined on a closed one").toBe(false)

    host.open = true
    await waitForPaint()
    expect(host.hasAttribute("open")).toBe(true)

    host.open = undefined
    await waitForPaint()
    expect(host.hasAttribute("open"), "undefined on an open one").toBe(false)
    expect(document.querySelector("dialog")?.matches(":modal")).toBe(false)
  })
})

/*
 * A dialog the app opens itself with `showModal()`, in a region the server
 * morphs. The markup is the recipe's, as a template writes it: the server
 * names nothing and marks nothing as open. It does not know the dialog is
 * open, and a morph makes the page like the server's markup, so each update
 * also takes away what the component wrote on the dialog and its heading.
 *
 * Inside `<lt-dialog>` the dialog stays open, modal and named through the
 * update. Without the host the update takes `open` off the `<dialog>` and
 * nothing puts it back: see the test for that for what a visitor is left
 * with.
 */
describe("a dialog the app opened itself, in a region the server morphs", () => {
  beforeAll(() => {
    defineLtDialog()
  })

  /** The region as the server writes it, never with `open`. */
  const served = (
    text: string,
    options: { host?: boolean; attributes?: string } = {},
  ) => {
    const dialog = `<dialog class="lt-dialog" id="confirm">
      <h2>Cancel job 222-0481?</h2>
      <div class="lt-dialog__body">
        <p>${text}</p>
      </div>
      <form method="dialog" class="lt-dialog__footer">
        <button class="lt-button" data-variant="secondary" value="keep">Keep the job</button>
        <button class="lt-button" data-variant="danger" value="cancel">Cancel the job</button>
      </form>
    </dialog>`
    return `<div id="jobs">
  <button class="lt-button" type="button" id="cancel">Cancel the job</button>
  ${
    options.host === false
      ? dialog
      : `<lt-dialog${options.attributes ?? ""}>
    ${dialog}
  </lt-dialog>`
  }
</div>`
  }
  const FIRST = "The crew keeps the advance."
  const LATER = "The crew keeps the advance, and the fixer her cut."
  const theDialog = () =>
    document.getElementById("confirm") as HTMLDialogElement
  /** The region in the page, and the dialog opened by the app, with what the page is told. */
  async function opened(options: { host?: boolean; attributes?: string } = {}) {
    mount(served(FIRST, options))
    if (options.host !== false) await customElements.whenDefined("lt-dialog")
    await settled()
    const dialog = theDialog()
    const told: string[] = []
    document.addEventListener("dialog-toggle", (event) => {
      const { open, returnValue } = (event as CustomEvent).detail
      told.push(
        `dialog-toggle open=${open} returnValue=${JSON.stringify(returnValue)}`,
      )
    })
    dialog.addEventListener("close", () =>
      told.push(`close returnValue=${JSON.stringify(dialog.returnValue)}`),
    )
    dialog.showModal()
    await settled()
    expect(dialog.open && dialog.matches(":modal"), "the app opened it").toBe(
      true,
    )
    return { dialog, told }
  }
  /** Whether the dialog is named by its heading, as a screen reader hears it. */
  const named = (dialog: HTMLDialogElement) => {
    const heading = dialog.querySelector("h2") as HTMLElement
    return (
      heading.id !== "" && dialog.getAttribute("aria-labelledby") === heading.id
    )
  }

  afterEach(() => {
    // A dialog left modal without `open` cannot be closed with `close()`:
    // it is taken out, and the page is its own again.
    for (const dialog of document.querySelectorAll("dialog")) {
      if (dialog.open) dialog.close()
      dialog.remove()
    }
  })

  for (const way of ["Datastar", "idiomorph"] as const) {
    it(`stays open, modal and named inside <lt-dialog> when ${way} morphs the region`, async () => {
      const { dialog } = await opened()
      expect(named(dialog), "named by its heading before any update").toBe(true)

      replace(way, "jobs", served(FIRST))
      await settled()
      expect(theDialog(), "the dialog is the element it was").toBe(dialog)
      expect(state(dialog), "after the update").toEqual(SHOWN)
      expect(named(dialog), "named by its heading after the update").toBe(true)

      // And again, and with something new to say in it.
      replace(way, "jobs", served(FIRST))
      await settled()
      expect(state(dialog), "after a second update").toEqual(SHOWN)

      replace(way, "jobs", served(LATER))
      await settled()
      expect(theDialog()).toBe(dialog)
      expect(dialog.querySelector(".lt-dialog__body p")?.textContent).toBe(
        LATER,
      )
      expect(state(dialog), "after an update with another text").toEqual(SHOWN)
      expect(named(dialog), "named by its heading after the last update").toBe(
        true,
      )
      expect(document.querySelectorAll("dialog:modal").length).toBe(1)
    })

    for (const [who, close, returns] of [
      [
        "the user closed it with its button",
        () =>
          userEvent.click(
            theDialog().querySelector('button[value="keep"]') as HTMLElement,
          ),
        "keep",
      ],
      [
        "the user closed it with Escape",
        () => userEvent.keyboard("{Escape}"),
        "",
      ],
      ["the app closed it with close()", async () => theDialog().close(), ""],
    ] as const)
      it(`stays closed after ${who}, when ${way} morphs the region again`, async () => {
        const { dialog, told } = await opened()
        replace(way, "jobs", served(FIRST))
        await settled()
        expect(state(dialog)).toEqual(SHOWN)
        // The app opened it, in a host that does not say `open`: the host
        // tells the page nothing of that.
        expect(
          told,
          "what the page was told while it was opened and updated",
        ).toEqual([])

        await close()
        await settled()
        expect(dialog.open, "the dialog closed").toBe(false)
        // The dialog's own `close`, with the value of the button that
        // closed it, and no `dialog-toggle`: that one is for a host that
        // holds `open`.
        expect(told, "what the page was told when it closed").toEqual([
          `close returnValue=${JSON.stringify(returns)}`,
        ])

        replace(way, "jobs", served(LATER))
        await settled()
        replace(way, "jobs", served(FIRST))
        await settled()

        expect(theDialog()).toBe(dialog)
        expect(state(dialog), "after updates that follow the closing").toEqual(
          CLOSED,
        )
        expect(document.querySelectorAll("dialog:modal").length).toBe(0)
        expect(told.length, "nothing more is told by the later updates").toBe(1)
      })

    it(`is closed when the server sends open on the host and then a version without it, when ${way} morphs the region`, async () => {
      // From the server's open on, the host is the dialog's word again.
      const { dialog } = await opened()

      replace(way, "jobs", served(FIRST, { attributes: " open" }))
      await settled()
      expect(state(dialog), "after the version with open").toEqual(SHOWN)

      replace(way, "jobs", served(FIRST))
      await settled()
      expect(theDialog(), "the dialog is the element it was").toBe(dialog)
      expect(state(dialog), "after the version without open").toEqual(CLOSED)
      expect(document.querySelectorAll("dialog:modal").length).toBe(0)
    })

    it(`is closed by the next update when the host says server-controlled, when ${way} morphs the region`, async () => {
      // With `server-controlled` the server's word is the whole truth, and
      // its markup says the dialog is closed.
      const { dialog } = await opened({ attributes: " server-controlled" })

      replace(way, "jobs", served(FIRST, { attributes: " server-controlled" }))
      await settled()

      expect(theDialog(), "the dialog is the element it was").toBe(dialog)
      expect(state(dialog), "after the update").toEqual(CLOSED)
      expect(document.querySelectorAll("dialog:modal").length).toBe(0)
    })

    it(`is left modal and not shown without the host when ${way} morphs the region`, async () => {
      // What the host is for. The update takes `open` away, and the
      // browser keeps the dialog in the top layer as modal: the page is
      // inert under a dialog nobody sees.
      const { dialog } = await opened({ host: false })

      replace(way, "jobs", served(FIRST, { host: false }))
      await settled()

      expect(theDialog(), "the dialog is the element it was").toBe(dialog)
      expect(state(dialog), "after the update").toEqual({
        open: false,
        modal: true,
        seen: false,
      })
    })
  }
})

describe("the page's dialog with a field", () => {
  it("sends what was typed on Enter, and not the other button", async () => {
    const block = recipePage("dialog").rest.find(
      (b) => b.section === "A field in the dialog" && b.lang === "html",
    )
    if (!block) throw new Error("the page has no recipe with a field")
    mount(block.code.replace(/<script[\s\S]*<\/script>/, ""))
    const box = document.querySelector("dialog") as HTMLDialogElement
    const sent: Array<[string, FormDataEntryValue | null]> = []
    box.querySelector("form")?.addEventListener("submit", (event) => {
      event.preventDefault()
      sent.push([
        event.submitter?.textContent ?? "",
        new FormData(event.currentTarget as HTMLFormElement).get("note"),
      ])
    })

    box.showModal()
    expect(document.activeElement).toBe(box.querySelector("input"))
    await userEvent.keyboard("Bring rope{Enter}")

    expect(sent).toEqual([["Add the note", "Bring rope"]])
    expect(box.open).toBe(true)
  })
})

describe("what a body that scrolls clips", () => {
  function open(body: string, { header = "", style = "" } = {}) {
    mount(`
      <dialog class="lt-dialog" aria-labelledby="clip-title" style="${style}">
        ${
          header === ""
            ? '<h2 class="lt-dialog__title" id="clip-title">New implant</h2>'
            : `<div class="lt-dialog__header"><h2 class="lt-dialog__title" id="clip-title">New implant</h2></div>`
        }
        <div class="lt-dialog__body">${body}</div>
        <div class="lt-dialog__footer"><button class="lt-button" type="button">Save</button></div>
      </dialog>
    `)
    const dialog = document.querySelector("dialog") as HTMLDialogElement
    dialog.showModal()
    return {
      dialog,
      body: dialog.querySelector(".lt-dialog__body") as HTMLElement,
    }
  }

  const FIELD =
    '<input id="clipped" aria-label="Name" style="box-sizing: border-box; display: block; inline-size: 100%; block-size: 40px">'

  for (const header of ["", "header"]) {
    it(`has room for the focus ring of a field, with ${header || "no header"}`, () => {
      // The ring is 2 pixels at an offset of 2, outside the field, and the
      // body clips what sticks out of it.
      const { body } = open(FIELD, { header })
      const box = body.getBoundingClientRect()
      const field = (
        document.getElementById("clipped") as HTMLElement
      ).getBoundingClientRect()

      for (const [side, room] of Object.entries({
        left: field.left - box.left,
        right: box.right - field.right,
        top: field.top - box.top,
        bottom: box.bottom - field.bottom,
      }))
        expect(room, side).toBeGreaterThanOrEqual(4)
    })
  }

  it("puts the field where the heading and the button row are", () => {
    // The room for the ring is taken back with a margin, so nothing moves.
    const { dialog } = open(FIELD)
    const rect = (selector: string) =>
      (dialog.querySelector(selector) as HTMLElement).getBoundingClientRect()
    const title = rect(".lt-dialog__title")
    const field = rect("#clipped")
    const footer = rect(".lt-dialog__footer")

    expect(field.left).toBe(title.left)
    expect(field.right).toBe(title.right)
    expect(field.top - title.bottom).toBeCloseTo(8, 1)
    expect(footer.top - field.bottom).toBeCloseTo(20, 1)
  })

  it("does not scroll sideways without padding", () => {
    const { dialog, body } = open(FIELD, { style: "--lt-dialog-padding: 0px" })

    expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth)
    expect(body.scrollWidth).toBeLessThanOrEqual(body.clientWidth)
  })

  it("keeps hidden text in the body, so only the body scrolls", () => {
    // `.lt-sr-only` is `position: absolute`, and with a body that was not
    // positioned it was placed against the dialog. The dialog then scrolled
    // too, down past its own button row.
    const { dialog, body } = open(
      '<p>Relay<span class="lt-sr-only"> 4</span></p>'.repeat(80),
    )

    expect(body.scrollHeight).toBeGreaterThan(body.clientHeight)
    expect(dialog.scrollHeight).toBe(dialog.clientHeight)
  })
})

/*
 * The same with React and server rendering: the server sends the dialog open,
 * the user is in a field before the script has come, and React hydrates and
 * the element is defined after. `lt.dialog()` from `/react`, as the page
 * shows.
 */
describe("lt-dialog in React, sent open by the server", () => {
  it("leaves the focus, and what the user types, in the field the user went into before hydration", async () => {
    const box = ltReact.dialog({ titleId: "rename-title", open: true })
    const App = () =>
      h(
        "lt-dialog-react",
        box.host,
        h(
          "dialog",
          box.dialog,
          h("h2", box.title, "Rename"),
          h("label", { htmlFor: "client" }, "Client"),
          h("input", { id: "client", defaultValue: "Aster" }),
          h("label", { htmlFor: "codename" }, "Codename"),
          h("input", { id: "codename" }),
        ),
      )
    const surface = mount(renderToString(h(App)))
    const codename = document.getElementById("codename") as HTMLInputElement
    await userEvent.click(codename)
    await userEvent.keyboard("ma")

    const root = hydrateRoot(surface, h(App))
    defineLtDialog("lt-dialog-react")
    await waitForPaint()
    await userEvent.keyboard("sk")

    const d = document.querySelector("dialog") as HTMLDialogElement
    expect({
      modal: d.matches(":modal"),
      focus: document.activeElement?.id,
      codename: codename.value,
      client: (document.getElementById("client") as HTMLInputElement).value,
    }).toEqual({
      modal: true,
      focus: "codename",
      codename: "mask",
      client: "Aster",
    })
    d.close()
    root.unmount()
  })
})

/*
 * The server opens a dialog that is inside something the user has not
 * opened: a closed `<details>`, a closed record, the panel of a tab that is
 * not selected. The component made it modal where nobody could see it, and
 * the page behind it was inert. It now opens what hides it first, as a link
 * from the error summary does, and leaves it closed, with one warning, when
 * what hides it cannot be opened, as plain `hidden` or `display: none`, and
 * opens it when that is shown.
 */
describe("lt-dialog sent open inside something closed", () => {
  beforeAll(() => {
    defineLtDialog()
    defineLtTabs()
    defineLtRows()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    for (const d of document.querySelectorAll("dialog")) if (d.open) d.close()
    document.body.innerHTML = ""
    // `<lt-tabs>` writes the tab it selects in the address, and reads it back.
    history.replaceState(null, "", location.pathname + location.search)
  })

  const DIALOG = `<lt-dialog open><dialog class="lt-dialog" id="d" open aria-labelledby="t">
    <h2 id="t">The order is placed</h2>
    <form method="dialog"><button value="close">Close</button></form>
  </dialog></lt-dialog>`
  const d = () => document.getElementById("d") as HTMLDialogElement
  const settled = async () => {
    await waitForPaint()
    await waitForPaint()
  }
  const SAYS = "cannot be shown"
  const warnings = () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    return () =>
      warn.mock.calls.filter((call) => String(call[0]).includes(SAYS)).length
  }
  /** Whether a click on a button outside the dialog reaches it. */
  const clickable = async () => {
    const other = document.getElementById("other") as HTMLButtonElement
    let clicked = false
    other.addEventListener("click", () => {
      clicked = true
    })
    await userEvent.click(other, { timeout: 2000 })
    return clicked
  }

  /** Modal and not drawn: the page behind is inert, and nothing explains it. */
  const dead = () => d().matches(":modal") && !d().checkVisibility()
  const tell = () => {
    const told: boolean[] = []
    const listen = (event: Event) => {
      told.push((event as CustomEvent<{ open: boolean }>).detail.open)
    }
    document.addEventListener("dialog-toggle", listen)
    return () => {
      document.removeEventListener("dialog-toggle", listen)
      return told
    }
  }

  const CLOSED = [
    [
      "a closed <details>",
      `<details id="around"><summary>More</summary>${DIALOG}</details>`,
      () => (document.getElementById("around") as HTMLDetailsElement).open,
    ],
    [
      "something with hidden=until-found",
      `<div id="around" hidden="until-found">${DIALOG}</div>`,
      () => !document.getElementById("around")?.hasAttribute("hidden"),
    ],
    [
      "the panel of a tab that is not selected",
      `<lt-tabs><ul class="lt-tabs__list" aria-label="Parts">
        <li><a href="#first">First</a></li><li><a href="#around">Second</a></li></ul>
        <section class="lt-tabs__panel" id="first">One</section>
        <section class="lt-tabs__panel" id="around">${DIALOG}</section></lt-tabs>`,
      () => !document.getElementById("around")?.hasAttribute("hidden"),
    ],
    [
      "a closed record",
      `<lt-rows><table class="lt-table"><tbody id="R1">
        <tr><th><details class="lt-table__opener" id="opener"><summary>R1</summary></details></th></tr>
        <tr><td><div class="lt-table__content" id="around">${DIALOG}</div></td></tr>
      </tbody></table></lt-rows>`,
      () => (document.getElementById("opener") as HTMLDetailsElement).open,
    ],
  ] as const

  for (const [what, page, shown] of CLOSED) {
    it(`opens ${what} on the page as it loads, and the dialog is modal and drawn`, async () => {
      const said = warnings()
      mount(page)
      await settled()

      expect(shown()).toBe(true)
      expect(d().matches(":modal")).toBe(true)
      expect(d().checkVisibility()).toBe(true)
      expect(said()).toBe(0)
    })

    it(`opens ${what} when an update brings the dialog, and the dialog is modal and drawn`, async () => {
      // Closed, and the dialog put in afterwards, as an update brings it.
      mount(page.replace(DIALOG, ""))
      await settled()
      expect(shown()).toBe(false)
      document.getElementById("around")?.insertAdjacentHTML("beforeend", DIALOG)
      await settled()

      expect(shown()).toBe(true)
      expect(d().matches(":modal")).toBe(true)
      expect(d().checkVisibility()).toBe(true)
    })
  }

  for (const [what, around] of [
    ["plain hidden", "hidden"],
    ["display: none", 'style="display: none"'],
  ] as const)
    it(`leaves a dialog in ${what} closed, says so once, and the page stays usable`, async () => {
      const said = warnings()
      // What the component tried is not told as a change of the dialog.
      const toggles: string[] = []
      const listen = (event: Event) => {
        if (event.target instanceof HTMLDialogElement) toggles.push(event.type)
      }
      for (const type of ["beforetoggle", "toggle", "close"])
        document.addEventListener(type, listen, true)
      mount(
        `<button type="button" id="other">Another</button><div id="place" ${around}>${DIALOG}</div>`,
      )
      await settled()
      for (const type of ["beforetoggle", "toggle", "close"])
        document.removeEventListener(type, listen, true)
      expect(toggles).toEqual([])

      expect(d().matches(":modal")).toBe(false)
      expect(d().open).toBe(false)
      expect(document.querySelectorAll("dialog:modal")).toHaveLength(0)
      expect(said()).toBe(1)
      expect(await clickable()).toBe(true)
      // The server still says open, and nothing the component wrote is left.
      expect(d().parentElement?.hasAttribute("open")).toBe(true)
      expect(d().hasAttribute("data-lt-written")).toBe(false)
    })

  for (const way of REPLACEMENTS)
    it(`opens the dialog when the next round from the server shows it, with ${way}`, async () => {
      const said = warnings()
      mount(
        `<button type="button" id="other">Another</button><div id="place" hidden>${DIALOG}</div>`,
      )
      await settled()
      expect(d().matches(":modal")).toBe(false)

      // A round that still hides it: still closed, and no second warning.
      replace(way, "place", `<div id="place" hidden>${DIALOG}</div>`)
      await settled()
      expect(d().matches(":modal")).toBe(false)
      expect(await clickable()).toBe(true)

      replace(way, "place", `<div id="place">${DIALOG}</div>`)
      await settled()
      expect(d().matches(":modal")).toBe(true)
      expect(d().checkVisibility()).toBe(true)
      // Once for each host: `outerHTML` makes a new one in each round.
      expect(said()).toBe(way === "outerHTML" ? 2 : 1)
    })

  /*
   * What the component opened is not the server's, and the server's next
   * round of the same markup closes it again: a morph removes `open` from
   * the `<details>` and puts `until-found` back. Nothing watched it, and the
   * dialog was modal where nobody could see it, the dead page this was made
   * to prevent. While it is modal, the component watches what is around it,
   * and opens it again.
   */
  const MORPHS = ["Datastar", "idiomorph"] as const
  for (const [what, page, shown] of CLOSED.slice(0, 2))
    for (const way of MORPHS)
      it(`keeps the dialog drawn when the next round, with ${way}, closes ${what} again`, async () => {
        const said = warnings()
        const region = `<div id="region">${page}</div>`
        mount(region)
        await settled()
        expect(d().matches(":modal")).toBe(true)

        replace(way, "region", region)
        await settled()

        expect(shown()).toBe(true)
        expect(d().matches(":modal")).toBe(true)
        expect(d().checkVisibility()).toBe(true)
        expect(said()).toBe(0)
      })

  /*
   * What hides an open dialog and cannot be opened, the server's `hidden` on
   * a wrapper, closes it, as a close from the server does, with the same
   * warning, and the host keeps the server's `open`. When it is shown again,
   * the dialog opens again.
   */
  const HIDINGS = [
    [
      "the server's hidden, with Datastar",
      () =>
        replace("Datastar", "place", `<div id="place" hidden>${DIALOG}</div>`),
      () => replace("Datastar", "place", `<div id="place">${DIALOG}</div>`),
    ],
    [
      "the server's hidden, with idiomorph",
      () =>
        replace("idiomorph", "place", `<div id="place" hidden>${DIALOG}</div>`),
      () => replace("idiomorph", "place", `<div id="place">${DIALOG}</div>`),
    ],
  ] as const

  for (const [what, hide, show] of HIDINGS)
    it(`closes an open dialog hidden by ${what}, says so once, and opens it when it is shown`, async () => {
      const said = warnings()
      const told: boolean[] = []
      const tell = (event: Event) => {
        told.push((event as CustomEvent<{ open: boolean }>).detail.open)
      }
      document.addEventListener("dialog-toggle", tell)
      mount(
        `<button type="button" id="other">Another</button><div id="place">${DIALOG}</div>`,
      )
      await settled()
      expect(d().matches(":modal")).toBe(true)

      hide()
      await settled()
      expect(d().matches(":modal")).toBe(false)
      expect(d().open).toBe(false)
      expect(said()).toBe(1)
      expect(await clickable()).toBe(true)
      expect(d().parentElement?.hasAttribute("open")).toBe(true)

      show()
      await settled()
      expect(d().matches(":modal")).toBe(true)
      expect(d().checkVisibility()).toBe(true)
      document.removeEventListener("dialog-toggle", tell)
      expect(told).toEqual([true, false, true])
    })

  /*
   * `display: none` written on the client, as Datastar's `data-show` writes
   * it, is not watched: a modal dialog it hides is closed when it is no
   * longer drawn, and a dialog left closed opens on the server's next round
   * with `open` on the `<dialog>`, not when the wrapper is shown.
   */
  for (const starts of ["open", "hidden"] as const)
    it(`waits for the server's next round to open a dialog data-show shows again, when it ${starts === "open" ? "was open" : "starts hidden"}`, async () => {
      const said = warnings()
      const told = tell()
      const place = () => document.getElementById("place") as HTMLElement
      mount(
        `<button type="button" id="other">Another</button><div id="place"${starts === "hidden" ? ' style="display: none"' : ""}>${DIALOG}</div>`,
      )
      await settled()
      if (starts === "open") {
        expect(d().matches(":modal")).toBe(true)
        place().style.setProperty("display", "none")
        await settled()
      }
      expect(dead()).toBe(false)
      expect(d().matches(":modal")).toBe(false)
      expect(said()).toBe(1)
      expect(await clickable()).toBe(true)

      place().style.removeProperty("display")
      await settled()
      expect(d().matches(":modal")).toBe(false)

      replace("Datastar", "place", `<div id="place">${DIALOG}</div>`)
      await settled()
      expect(d().matches(":modal")).toBe(true)
      expect(d().checkVisibility()).toBe(true)
      expect(said()).toBe(1)
      expect(told()).toEqual(starts === "open" ? [true, false, true] : [true])
    })

  /*
   * While a dialog is left closed, a change that cannot show it is not a
   * reason to try again. Each try sent `beforematch` to what hides it, and a
   * class changed anywhere above it was enough.
   */
  it("does not try again, nor send beforematch, for a change that cannot show a dialog left closed", async () => {
    warnings()
    mount(
      `<div id="outer"><details id="more" open><summary>More</summary><div id="place" hidden>${DIALOG}</div></details></div>`,
    )
    await settled()
    expect(d().matches(":modal")).toBe(false)
    const place = document.getElementById("place") as HTMLElement
    let matched = 0
    place.addEventListener("beforematch", () => matched++)

    const outer = document.getElementById("outer") as HTMLElement
    for (let i = 0; i < 5; i++) {
      document.body.classList.toggle("busy")
      outer.classList.toggle("busy")
      outer.style.setProperty("color", i % 2 ? "red" : "blue")
      await settled()
    }
    outer.hidden = true
    await settled()
    ;(document.getElementById("more") as HTMLDetailsElement).open = false
    await settled()
    expect(matched).toBe(0)
    expect(d().matches(":modal")).toBe(false)
    document.body.classList.remove("busy")
  })

  /*
   * A dialog inside another that closes is not drawn, and closes with it.
   * That is no fault in the markup, and the console said it "cannot be
   * shown". It opens again with the outer one.
   */
  it("closes a dialog with the dialog it is in, without a warning, and opens it again with it", async () => {
    const said = warnings()
    mount(
      `<button type="button" id="other">Another</button><lt-dialog open id="outer-host"><dialog class="lt-dialog" open aria-label="Job 222-0481">
        <p>The job</p>${DIALOG}</dialog></lt-dialog>`,
    )
    await settled()
    const outer = document.getElementById("outer-host") as HTMLElement
    expect(d().matches(":modal")).toBe(true)

    outer.removeAttribute("open")
    await settled()
    expect(dead()).toBe(false)
    expect(document.querySelectorAll("dialog:modal")).toHaveLength(0)
    expect(await clickable()).toBe(true)

    outer.setAttribute("open", "")
    await settled()
    expect(d().matches(":modal")).toBe(true)
    expect(d().checkVisibility()).toBe(true)
    // The inner one is on top, where it was, and has the focus.
    expect(document.querySelectorAll("dialog:modal")).toHaveLength(2)
    expect(d().contains(document.activeElement)).toBe(true)
    expect(said()).toBe(0)
  })

  /*
   * In a dialog that is closed, the dialog cannot be shown whatever is
   * opened. The component opened the closed `<details>` around them anyway,
   * a write the user had not asked for and could do nothing with. It opens
   * it when the outer dialog opens.
   */
  it("opens nothing around a dialog that is in a closed dialog, until that one opens", async () => {
    const said = warnings()
    mount(
      `<details id="around"><summary>More</summary><dialog id="outer" aria-label="Job 222-0481">
        <p>The job</p>${DIALOG}</dialog></details>`,
    )
    await settled()
    const around = document.getElementById("around") as HTMLDetailsElement
    expect(around.open).toBe(false)
    expect(d().open).toBe(false)
    expect(said()).toBe(0)

    ;(document.getElementById("outer") as HTMLDialogElement).showModal()
    await settled()
    expect(around.open).toBe(true)
    expect(d().matches(":modal")).toBe(true)
    expect(d().checkVisibility()).toBe(true)
    expect(said()).toBe(0)
  })

  /*
   * Something that removes `open` from the `<details>` each time the
   * component writes it, as Datastar's `data-attr:open` bound to a signal
   * does. The component gives way, as it does on any attribute it cannot
   * win, and the dialog closes, rather than the two writing for ever.
   */
  it("closes the dialog, and does not write for ever, when something keeps closing the <details>", async () => {
    const said = warnings()
    mount(`<button type="button" id="other">Another</button>${CLOSED[0][1]}`)
    await settled()
    expect(d().matches(":modal")).toBe(true)

    const around = document.getElementById("around") as HTMLDetailsElement
    const fight = new MutationObserver(() => {
      if (around.open) around.removeAttribute("open")
    })
    fight.observe(around, { attributeFilter: ["open"] })
    around.removeAttribute("open")
    await settled()
    fight.disconnect()

    expect(around.open).toBe(false)
    expect(d().matches(":modal")).toBe(false)
    expect(said()).toBe(1)
    expect(await clickable()).toBe(true)
  })

  /*
   * `open` on the host alone, as a template that writes only the host, in a
   * wrapper the server shows later. Only a change of `open` on the
   * `<dialog>` tried again, and the server never sends that one here.
   */
  const HOST_ONLY = DIALOG.replace(' id="d" open', ' id="d"')
  for (const [what, around, show] of [
    [
      "the server shows the wrapper, with Datastar",
      "hidden",
      () => replace("Datastar", "place", `<div id="place">${HOST_ONLY}</div>`),
    ],
    [
      "the server shows the wrapper, with idiomorph",
      "hidden",
      () => replace("idiomorph", "place", `<div id="place">${HOST_ONLY}</div>`),
    ],
  ] as const)
    it(`opens a dialog with open only on the host when ${what}`, async () => {
      const said = warnings()
      mount(`<div id="place" ${around}>${HOST_ONLY}</div>`)
      await settled()
      expect(d().matches(":modal")).toBe(false)
      expect(said()).toBe(1)

      show()
      await settled()
      expect(d().matches(":modal")).toBe(true)
      expect(d().checkVisibility()).toBe(true)
    })

  /*
   * With the markup on the page first, a dialog defined before `<lt-rows>`
   * upgraded before the closed record was marked `until-found`: the row was
   * hidden by `table.css` alone, and there was nothing to open. `defineLt()`
   * defines the rows first. An app that defines the dialog first has it
   * opened when `<lt-rows>` writes `hidden` on the record. Tags of their own,
   * so nothing is defined before the markup is on the page.
   */
  for (const order of ["the rows", "the dialog"] as const)
    it(`opens a closed record on the page before the components are defined, ${order} first`, async () => {
      const said = warnings()
      const tag = `late-record-${Math.random().toString(36).slice(2)}`
      mount(
        `<lt-rows-${tag}><table class="lt-table"><tbody id="R1">
        <tr><th><details class="lt-table__opener" id="opener"><summary>R1</summary></details></th></tr>
        <tr><td><div class="lt-table__content" id="around">${DIALOG.replace("<lt-dialog ", `<lt-dialog-${tag} `).replace("</lt-dialog>", `</lt-dialog-${tag}>`)}</div></td></tr>
      </tbody></table></lt-rows-${tag}>`,
      )
      if (order === "the rows") defineLtRows(`lt-rows-${tag}`)
      defineLtDialog(`lt-dialog-${tag}`)
      if (order === "the dialog") defineLtRows(`lt-rows-${tag}`)
      await settled()

      expect(
        (document.getElementById("opener") as HTMLDetailsElement).open,
      ).toBe(true)
      expect(d().matches(":modal")).toBe(true)
      expect(d().checkVisibility()).toBe(true)
      expect(said()).toBe(0)
    })

  /*
   * A morph that moves an open dialog into a wrapper that hides it. Datastar
   * and idiomorph move with `moveBefore()` where the browser has it, and the
   * dialog stays modal: the component, connected again, only told it open, and
   * the page behind was inert with nothing drawn and nothing said. In WebKit,
   * without `moveBefore()`, the dialog was left closed and never opened again
   * when the wrapper was shown, nor was its close told.
   */
  for (const hostOnly of [false, true])
    for (const way of MORPHS)
      it(`closes a dialog a morph moves into something hidden, and opens it when that is shown, with ${way}${hostOnly ? ", open only on the host" : ""}`, async () => {
        const said = warnings()
        const told = tell()
        const dialogHere = (hostOnly ? HOST_ONLY : DIALOG).replace(
          "<lt-dialog ",
          '<lt-dialog id="host" ',
        )
        const page = (inA: boolean, hidden: boolean) =>
          `<div id="region"><div id="a">${inA ? dialogHere : ""}</div><div id="b"${hidden ? " hidden" : ""}>${inA ? "" : dialogHere}</div></div>`
        mount(
          `<button type="button" id="other">Another</button>${page(true, true)}`,
        )
        await settled()
        expect(d().matches(":modal")).toBe(true)

        replace(way, "region", page(false, true))
        await settled()
        expect(dead()).toBe(false)
        expect(d().matches(":modal")).toBe(false)
        expect(said()).toBe(1)
        expect(await clickable()).toBe(true)

        replace(way, "region", page(false, false))
        await settled()
        expect(d().matches(":modal")).toBe(true)
        expect(d().checkVisibility()).toBe(true)
        expect(told()).toEqual([true, false, true])
      })

  it("opens a dialog moved into something hidden again when that is shown", async () => {
    const said = warnings()
    const told = tell()
    mount(
      `<button type="button" id="other">Another</button><div id="a">${DIALOG}</div><div id="b" hidden></div>`,
    )
    await settled()
    expect(d().matches(":modal")).toBe(true)

    const b = document.getElementById("b") as HTMLElement
    b.append(d().parentElement as Element)
    await settled()
    expect(d().matches(":modal")).toBe(false)
    expect(said()).toBe(1)
    expect(await clickable()).toBe(true)

    b.hidden = false
    await settled()
    expect(d().matches(":modal")).toBe(true)
    expect(d().checkVisibility()).toBe(true)
    expect(told()).toEqual([true, false, true])
  })

  /*
   * What hides an open dialog without an attribute on an element it is in:
   * a rule in a stylesheet that follows another attribute, a wrapper in the
   * shadow root the dialog is slotted into, a popover that closes. The
   * dialog stayed modal where nobody could see it.
   */
  const shadowTag = `x-wrap-${Math.random().toString(36).slice(2)}`
  customElements.define(
    shadowTag,
    class extends HTMLElement {
      constructor() {
        super()
        this.attachShadow({
          mode: "open",
        }).innerHTML = `<div id="inner"><slot></slot></div>`
      }
    },
  )
  const inner = () =>
    document
      .getElementById("place")
      ?.shadowRoot?.getElementById("inner") as HTMLElement
  for (const [what, page, hide] of [
    [
      "a rule in a stylesheet",
      `<style>[data-state="closed"] { display: none }</style><div id="place" data-state="open">${DIALOG}</div>`,
      () =>
        document.getElementById("place")?.setAttribute("data-state", "closed"),
    ],
    [
      "a class",
      `<style>.folded { display: none }</style><div id="place">${DIALOG}</div>`,
      () => document.getElementById("place")?.classList.add("folded"),
    ],
    [
      "a wrapper in the shadow root it is slotted into",
      `<${shadowTag} id="place">${DIALOG}</${shadowTag}>`,
      () => {
        inner().hidden = true
      },
    ],
    [
      "a popover it is in that closes",
      `<div id="place" popover="manual"></div>`,
      () => document.getElementById("place")?.hidePopover(),
    ],
  ] as const)
    it(`closes an open dialog hidden by ${what}, says so once, and the page stays usable`, async () => {
      const said = warnings()
      mount(`<button type="button" id="other">Another</button>${page}`)
      const place = document.getElementById("place") as HTMLElement
      if (place.popover) {
        place.showPopover()
        place.insertAdjacentHTML("beforeend", DIALOG)
      }
      await settled()
      expect(d().matches(":modal")).toBe(true)

      hide()
      await settled()
      expect(dead()).toBe(false)
      expect(d().matches(":modal")).toBe(false)
      expect(said()).toBe(1)
      expect(await clickable()).toBe(true)
      expect(d().parentElement?.hasAttribute("open")).toBe(true)
    })

  /*
   * Something that closes the `<details>` in its `toggle` listener, a task
   * after the component opened it. The count `setFlag` keeps starts again in
   * each task, so the two wrote for ever, thousands of times a second.
   */
  it("gives up, closes the dialog and says so once, when something closes the <details> a task after each time it is opened", async () => {
    const said = warnings()
    mount(`<button type="button" id="other">Another</button>${CLOSED[0][1]}`)
    await settled()
    expect(d().matches(":modal")).toBe(true)

    const around = document.getElementById("around") as HTMLDetailsElement
    let toggles = 0
    const fight = () => {
      toggles++
      if (around.open) around.open = false
    }
    around.addEventListener("toggle", fight)
    around.open = false
    await new Promise((resolve) => setTimeout(resolve, 1000))
    const first = toggles
    await new Promise((resolve) => setTimeout(resolve, 300))
    around.removeEventListener("toggle", fight)

    expect(toggles - first).toBe(0)
    expect(dead()).toBe(false)
    expect(d().matches(":modal")).toBe(false)
    expect(said()).toBe(1)
    expect(await clickable()).toBe(true)
  })
})
