/// <reference path="./types/css.d.ts" />
/// Without this, Vitest's `CDPSession` is an empty interface. The provider
/// fills it in, and here it is Playwright that gives us `send`.
/// <reference types="@vitest/browser-playwright" />

import { afterEach, describe, expect, it } from "vitest"
import { cdp, server, userEvent } from "vitest/browser"

import { mount, waitForPaint } from "./testing/a11y"
import { pixel } from "./testing/pixel"

import "./tokens/tokens.css"
import "./components/css/badge/badge.css"
import "./components/css/button/button.css"
import "./components/css/checkbox/checkbox.css"
import "./components/css/divider/divider.css"
import "./components/css/file-upload/file-upload.css"
import "./components/css/input/input.css"
import "./components/css/fieldset/fieldset.css"
import "./components/css/label/label.css"
import "./components/css/link/link.css"
import "./components/css/skeleton/skeleton.css"
import "./components/css/radio/radio.css"
import "./components/css/switch/switch.css"
import "./components/css/select/select.css"
import "./components/css/tag/tag.css"
import "./components/css/textarea/textarea.css"
import "./components/css/toggle-group/toggle-group.css"
import "./components/css/navigation/navigation.css"
import "./components/css/pagination/pagination.css"
import "./components/css/progress/progress.css"
import "./components/css/steps/steps.css"
import "./components/css/tooltip/tooltip.css"
import "./components/css/table/table.css"
import "./components/frame/suggestion/suggestion.css"
import "./components/frame/tabs/tabs.css"

/**
 * That the components still show their state in high contrast mode.
 *
 * Windows' high contrast replaces the colours on the page with the user's own
 * set. Tested in the mode: custom colours are overridden, gradients and
 * `box-shadow` are removed, while system colours, borders, masks and data URL
 * images survive.
 *
 * That hits exactly the controls that show their state with a colour or a
 * gradient: the tick in the checkbox, the dot in the radio button, the knob in
 * the switch and the selected option in a group. Without the rules tested
 * here, on and off look exactly the same.
 *
 * The mode can only be turned on in Chromium from here, so the tests skip the
 * other two. The rules are plain CSS and behave the same.
 */

async function setHighContrast(on: boolean, scheme = "light") {
  await cdp().send("Emulation.setEmulatedMedia", {
    features: on
      ? [
          { name: "forced-colors", value: "active" },
          { name: "prefers-color-scheme", value: scheme },
        ]
      : [],
  })
  await waitForPaint()
}

function style(id: string) {
  const element = document.getElementById(id)
  if (!(element instanceof HTMLElement)) throw new Error(`Missing #${id}`)
  return getComputedStyle(element)
}

describe.skipIf(server.browser !== "chromium")("in high contrast mode", () => {
  afterEach(async () => {
    // The mode applies to the whole page, and would otherwise stay on and
    // affect the tests that run afterwards.
    await setHighContrast(false)
  })

  it("keeps the divider and the skeleton visible", async () => {
    // The skeleton is only a background, and backgrounds are forced to the
    // page surface colour. The divider is a border, which must be drawn in
    // a colour that is not the surface's.
    mount(`
      <hr class="lt-divider" id="line" />
      <hr class="lt-divider" data-variant="strong" id="strong" />
      <hr class="lt-divider" data-variant="subtle" id="subtle" />
      <div class="lt-skeleton" id="skeleton"></div>
      <span id="canvas-text" style="color: CanvasText">p</span>
    `)
    await setHighContrast(true)
    const surface = getComputedStyle(document.body).backgroundColor

    for (const id of ["line", "strong", "subtle"]) {
      expect(style(id).borderTopStyle, id).toBe("solid")
      expect(style(id).borderTopWidth, id).toBe("1px")
      expect(style(id).borderTopColor, id).not.toBe(surface)
      expect(style(id).borderTopColor, id).toBe(style("canvas-text").color)
    }
    expect(style("skeleton").borderTopStyle).toBe("solid")
    expect(style("skeleton").borderTopWidth).toBe("1px")
  })

  it("lets the browser draw the checkbox, the radio button and the switch", async () => {
    mount(`
      <input class="lt-checkbox" type="checkbox" id="box" checked />
      <input class="lt-radio" type="radio" id="radio" checked />
      <input class="lt-switch" type="checkbox" role="switch" id="switch" checked />
      <select class="lt-select" id="list"><option>Option</option></select>
      <select class="lt-select" data-picker="styled" id="list-styled"><option>Option</option></select>
    `)

    await setHighContrast(true)

    for (const id of ["box", "radio", "switch", "list", "list-styled"]) {
      // `appearance: auto` gives back the browser's own drawing, which is
      // right in every theme the user can choose.
      expect(style(id).appearance, id).toBe("auto")
      expect(style(id).backgroundImage, id).toBe("none")
    }
  })

  it("keeps the role on the switch even though its shape disappears", async () => {
    mount(
      `<input class="lt-switch" type="checkbox" role="switch" id="switch" checked />`,
    )

    await setHighContrast(true)

    const toggle = document.getElementById("switch") as HTMLInputElement
    expect(toggle.getAttribute("role")).toBe("switch")
    expect(toggle.checked).toBe(true)
  })

  it("distinguishes the selected option with the system colours", async () => {
    mount(`
      <fieldset class="lt-toggle-group">
        <legend>View</legend>
        <label class="lt-toggle-group__option" id="selected">
          <input type="radio" name="view" checked /> List
        </label>
        <label class="lt-toggle-group__option" id="unselected">
          <input type="radio" name="view" /> Map
        </label>
      </fieldset>

      <button class="lt-tag" data-selectable aria-pressed="true" id="tag-on" type="button">Cutter</button>
      <button class="lt-tag" data-selectable aria-pressed="false" id="tag-off" type="button">Worm</button>

      <ul class="lt-pagination">
        <li><a href="#" aria-current="page" id="page-current">2</a></li>
        <li><a href="#" id="page-other">3</a></li>
      </ul>

      <ul class="lt-suggestion__list" role="listbox">
        <li class="lt-suggestion__option" role="option" aria-selected="true" id="suggestion-on">Crowbar</li>
        <li class="lt-suggestion__option" role="option" aria-selected="false" id="suggestion-off">Needle</li>
      </ul>
    `)

    await setHighContrast(true)

    for (const [on, off] of [
      ["selected", "unselected"],
      ["tag-on", "tag-off"],
      ["page-current", "page-other"],
      ["suggestion-on", "suggestion-off"],
    ]) {
      expect(style(on).backgroundColor, on).not.toBe(style(off).backgroundColor)
      expect(style(on).color, on).not.toBe(style(off).color)
    }
  })

  it("greys a disabled option in a toggle group, a selected one too", async () => {
    // A disabled option was the same as one that can be chosen: its colours
    // are custom, and the radio button the browser draws in `GrayText` is
    // hidden. A selected disabled option was `Highlight`, as a selected one.
    mount(`
      <fieldset class="lt-toggle-group">
        <legend>View</legend>
        <label class="lt-toggle-group__option" id="enabled"><input type="radio" name="view" /> List</label>
        <label class="lt-toggle-group__option" id="disabled"><input type="radio" name="view" disabled /> Map</label>
      </fieldset>
      <fieldset class="lt-toggle-group">
        <legend>Density</legend>
        <label class="lt-toggle-group__option" id="chosen"><input type="radio" name="density" checked /> Compact</label>
      </fieldset>
      <fieldset class="lt-toggle-group" disabled>
        <legend>Layout</legend>
        <label class="lt-toggle-group__option" id="chosen-disabled"><input type="radio" name="layout" checked /> Grid</label>
      </fieldset>
      <span id="gray" style="color: GrayText">x</span>
      <span id="highlight" style="color: Highlight">x</span>
      <span id="highlight-text" style="color: HighlightText">x</span>
    `)
    await setHighContrast(true)

    expect(style("disabled").color).toBe(style("gray").color)
    expect(style("disabled").color).not.toBe(style("enabled").color)
    expect(style("chosen").backgroundColor).toBe(style("highlight").color)
    expect(style("chosen").color).toBe(style("highlight-text").color)
    expect(style("chosen-disabled").backgroundColor).toBe(style("gray").color)
    expect(style("chosen-disabled").backgroundColor).not.toBe(
      style("chosen").backgroundColor,
    )
    expect(style("chosen-disabled").color).not.toBe(
      style("chosen-disabled").backgroundColor,
    )
  })

  it("shows which buttons are pressed, under the mouse and disabled too", async () => {
    const variants = ["primary", "secondary", "ghost", "danger"]
    mount(
      variants
        .map(
          (variant) => `
            <button class="lt-button" data-variant="${variant}" aria-pressed="true" id="${variant}-on">Bold</button>
            <button class="lt-button" data-variant="${variant}" aria-pressed="false" id="${variant}-off">Bold</button>
            <button class="lt-button" data-variant="${variant}" aria-pressed="true" disabled id="${variant}-on-disabled">Bold</button>
            <button class="lt-button" data-variant="${variant}" aria-pressed="false" disabled id="${variant}-off-disabled">Bold</button>`,
        )
        .join(""),
    )
    await setHighContrast(true)

    const shown = (id: string) => [style(id).backgroundColor, style(id).color]
    for (const variant of variants) {
      const on = shown(`${variant}-on`)
      expect(on[0], variant).not.toBe(shown(`${variant}-off`)[0])
      expect(on[0], variant).not.toBe(on[1])
      expect(shown(`${variant}-on-disabled`)[0], variant).not.toBe(
        shown(`${variant}-off-disabled`)[0],
      )

      const element = document.getElementById(`${variant}-on`) as HTMLElement
      await userEvent.hover(element)
      await waitForPaint()
      expect(shown(`${variant}-on`), `${variant} under the mouse`).toEqual(on)
      await userEvent.unhover(element)
    }
  })

  it("paints no plate behind the text of what is chosen, under the mouse too", async () => {
    // Chromium paints one in the page's colour behind all text, and the text
    // on `Highlight` is in that colour too. Computed style does not show it,
    // so the pixel between the two letters is read.
    const text = `A${"&nbsp;".repeat(8)}A`
    const chosen: Record<string, string> = {
      button: `<button class="lt-button" aria-pressed="true" id="chosen">${text}</button>`,
      tag: `<button class="lt-tag" data-selectable aria-pressed="true" id="chosen">${text}</button>`,
      "toggle group": `<fieldset class="lt-toggle-group"><legend class="lt-sr-only">View</legend>
        <label class="lt-toggle-group__option" id="chosen"><input type="radio" name="v" checked />${text}</label></fieldset>`,
      pagination: `<ul class="lt-pagination"><li><a href="#" aria-current="page" id="chosen">${text}</a></li></ul>`,
      suggestion: `<ul class="lt-suggestion__list" role="listbox" style="display: block">
        <li class="lt-suggestion__option" role="option" aria-selected="true" id="chosen" style="inline-size: fit-content">${text}</li></ul>`,
    }

    for (const [name, markup] of Object.entries(chosen)) {
      mount(markup)
      await setHighContrast(true)
      const element = document.getElementById("chosen") as HTMLElement
      const [between, beside] = [0.5, 0.05]
      expect(await pixel(element, between), name).toEqual(
        await pixel(element, beside),
      )
      const still = await pixel(element, beside)

      await userEvent.hover(element)
      await waitForPaint()
      expect(await pixel(element, between), `${name}, hovered`).toEqual(still)
      await userEvent.unhover(element)
      await setHighContrast(false)
    }
  })

  it("draws the focus ring on what is chosen in a system colour", async () => {
    mount(`
      <button class="lt-button" aria-pressed="true" id="button">Bold</button>
      <button class="lt-tag" data-selectable aria-pressed="true" id="tag">Cutter</button>
      <ul class="lt-pagination"><li><a href="#" aria-current="page" id="page">2</a></li></ul>
    `)
    await setHighContrast(true)
    const system = getComputedStyle(document.body).color

    for (const id of ["button", "tag", "page"]) {
      await userEvent.tab()
      expect(document.activeElement?.id).toBe(id)
      expect(style(id).outlineColor, id).toBe(system)
    }
  })

  it("tells the done, the current and the coming steps apart", async () => {
    // The mode forces our colours, so every marker had the same border and
    // background, and only the check was left to say which steps were done.
    mount(`
      <ol class="lt-steps" aria-label="Order">
        <li id="step-done"><a href="#">Site</a></li>
        <li id="step-current" aria-current="step">Walls</li>
        <li id="step-coming">Payment</li>
      </ol>
    `)
    await setHighContrast(true)

    const marker = (id: string) =>
      getComputedStyle(
        document.querySelector(`#${id} > a`) ??
          (document.getElementById(id) as Element),
        "::before",
      )
    const line = (id: string) =>
      getComputedStyle(document.getElementById(id) as Element, "::after")
    expect(marker("step-done").backgroundColor).not.toBe(
      marker("step-coming").backgroundColor,
    )
    // The check is a hole in the marker, so it shows the surface behind in
    // the system's colours. An image kept its own stroke, and a white check
    // on a light Highlight could not be seen.
    expect(marker("step-done").maskImage).toContain("url(")
    expect(marker("step-done").maskComposite).toMatch(/^exclude(, exclude)*$/)
    expect(marker("step-current").borderTopColor).not.toBe(
      marker("step-coming").borderTopColor,
    )
    expect(line("step-done").borderTopColor).not.toBe(
      line("step-current").borderTopColor,
    )
  })

  it("marks the current place with a line in the system's colour for what is selected", async () => {
    mount(`
      <nav class="lt-navigation" aria-label="Main menu"><ul class="lt-navigation__list">
        <li><a href="#" aria-current="page" id="place-current">Incidents</a></li>
        <li><a href="#" id="place-other">Relays</a></li>
      </ul></nav>
      <span id="highlight" style="color: Highlight">x</span>
    `)
    await setHighContrast(true)

    const line = getComputedStyle(
      document.getElementById("place-current") as Element,
      "::before",
    )
    expect(line.borderBottomWidth).toBe("3px")
    expect(line.borderBottomColor).toBe(style("highlight").color)
    expect(
      getComputedStyle(
        document.getElementById("place-other") as Element,
        "::before",
      ).content,
    ).toBe("none")

    // And in the column and the open menu, where the line is at the side.
    const nav = document.querySelector(".lt-navigation") as HTMLElement
    const list = nav.querySelector("ul") as HTMLElement
    nav.dataset.orientation = "vertical"
    expect(line.borderLeftWidth).toBe("3px")
    expect(line.borderLeftColor).toBe(style("highlight").color)
    delete nav.dataset.orientation
    list.popover = "auto"
    list.showPopover()
    expect(line.borderLeftWidth).toBe("3px")
    expect(line.borderLeftColor).toBe(style("highlight").color)
  })

  it("keeps the current page readable under the mouse", async () => {
    // The hover rule beat the high contrast rule on specificity, and the
    // background was forced to `Canvas` under `HighlightText`: the same
    // colour on both.
    mount(`
      <ul class="lt-pagination">
        <li><a href="#" aria-current="page" id="page-current">2</a></li>
      </ul>
    `)
    await setHighContrast(true)

    await userEvent.hover(
      document.getElementById("page-current") as HTMLElement,
    )
    await waitForPaint()

    expect(style("page-current").backgroundColor).not.toBe(
      style("page-current").color,
    )
    await userEvent.unhover(
      document.getElementById("page-current") as HTMLElement,
    )
  })

  it("gives the tooltip bubble a border, so it does not float on the content", async () => {
    mount(`
      <span class="lt-tooltip">
        <button type="button" aria-describedby="hint">Archive</button>
        <span class="lt-tooltip__bubble" role="tooltip" id="hint">Moved to the archive</span>
      </span>
    `)

    await setHighContrast(true)

    // Outside the mode the bubble has a dark surface and light text, and
    // needs no border.
    expect(style("hint").borderTopWidth).toBe("1px")
  })

  it("gives the badge an edge, so it is not read as a word in the text", async () => {
    mount(`
      <p>Premium for March <span class="lt-badge" data-color="danger" id="badge">Overdue</span></p>
    `)
    await waitForPaint()
    // Outside the mode the surface is the edge.
    expect(style("badge").borderTopStyle).toBe("none")

    await setHighContrast(true)

    // In the mode the surface is forced to the page's colour, and the badge
    // was only bold text in the sentence.
    expect(style("badge").borderTopStyle).toBe("solid")
    expect(style("badge").borderTopWidth).toBe("1px")
  })

  // In the mode the surfaces are forced to the page's colour, so the line
  // down the start is what shows that a row is chosen or a record open.
  it("draws a line in Highlight at the start of a chosen row and down an open record", async () => {
    mount(`
      <span id="highlight" style="color: Highlight">p</span>
      <table class="lt-table"><tbody>
        <tr><td><label class="lt-table__select" id="select"><input class="lt-checkbox" type="checkbox" checked><span class="lt-sr-only">Choose LR-2079-0112</span></label></td><th scope="row">LR-2079-0112</th></tr>
      </tbody></table>
      <table class="lt-table"><tbody>
        <tr><th scope="rowgroup"><details class="lt-table__opener" open><summary>LR-2079-0113</summary></details></th><td>4 March</td></tr>
        <tr><td colspan="2"><div class="lt-table__content" id="content">Text</div></td></tr>
      </tbody></table>
    `)
    await setHighContrast(true)
    const highlight = style("highlight").color
    const chosen = getComputedStyle(
      document.getElementById("select") as HTMLElement,
      "::after",
    )

    expect(chosen.borderInlineStartWidth).toBe("3px")
    expect(chosen.borderInlineStartColor).toBe(highlight)
    expect(style("content").borderInlineStartWidth).toBe("3px")
    expect(style("content").borderInlineStartColor).toBe(highlight)
  })

  it("draws the arrow in a sortable column in the system text colour", async () => {
    // The arrow is a mask with a background colour, and backgrounds are
    // forced to the page surface colour. Without the rule it became
    // invisible.
    mount(`
      <table class="lt-table">
        <thead><tr>
          <th scope="col" aria-sort="ascending"><button type="button" class="lt-table__sort" id="sorted">Date</button></th>
          <th scope="col"><button type="button" class="lt-table__sort" id="unsorted">Amount</button></th>
        </tr></thead>
      </table>
    `)
    await setHighContrast(true)
    const surface = getComputedStyle(document.body).backgroundColor

    for (const id of ["sorted", "unsorted"]) {
      const arrow = getComputedStyle(
        document.getElementById(id) as HTMLElement,
        "::after",
      )
      expect(arrow.backgroundColor, id).not.toBe(surface)
      expect(arrow.maskImage, id).toContain("svg")
    }
  })

  it("shows that something is in progress in an indeterminate progress bar", async () => {
    // The stripe that sweeps across is a gradient, and gradients are removed
    // in the mode. Without the exception an empty frame was left.
    mount(`
      <progress class="lt-progress" id="indeterminate" aria-label="Uploading"></progress>
      <span id="highlight" style="color: Highlight">x</span>
      <span id="text" style="color: CanvasText">x</span>
    `)
    await setHighContrast(true)

    const indeterminate = style("indeterminate")
    expect(indeterminate.backgroundImage).toContain("gradient")
    // The stripe is in the system highlight colour, so it stands out from
    // the surface.
    expect(indeterminate.backgroundImage).toContain(style("highlight").color)
    expect(indeterminate.outlineStyle).toBe("solid")
    expect(indeterminate.outlineColor).toBe(style("text").color)
  })

  it("shows how far a determinate progress bar has come", async () => {
    // The filled part is a pseudo-element that read `currentColor`, and the
    // mode forced the background to `Canvas`. The style on the host looked
    // right, but the bar was empty, so it is the pixels that must be read.
    mount(`
      <progress class="lt-progress" id="determinate" value="50" max="100"
        aria-label="Uploaded" style="--lt-progress-height: 16px"></progress>
      <progress class="lt-progress" id="coloured" value="50" max="100"
        data-color="danger" aria-label="Uploaded" style="--lt-progress-height: 16px"></progress>
    `)
    await setHighContrast(true)

    for (const id of ["determinate", "coloured"]) {
      const bar = document.getElementById(id) as HTMLElement
      const filled = await pixel(bar, 0.25)
      const empty = await pixel(bar, 0.75)
      expect(filled, id).not.toEqual(empty)
    }
  })

  describe("tells an invalid control from a valid one", () => {
    // The state was a border colour and a surface, and the mode forces both:
    // an invalid field was the same as a valid one, pixel for pixel. The
    // sign that is left must survive the mode, keep the control's size, and
    // stay when the control has the focus ring.
    const controls: Record<string, string> = {
      input: `<input class="lt-input" value="Mask" ID />`,
      textarea: `<textarea class="lt-textarea" ID>Vault 7</textarea>`,
      select: `<select class="lt-select" ID><option>Sector 222</option></select>`,
      "file upload": `<input type="file" class="lt-file-upload" ID />`,
      checkbox: `<input type="checkbox" class="lt-checkbox" ID />`,
      radio: `<input type="radio" class="lt-radio" ID />`,
    }
    const pair = (markup: string) =>
      markup.replaceAll("ID", `id="valid"`) +
      markup.replaceAll(
        "ID",
        `id="invalid" aria-invalid="true" data-state="invalid"`,
      )
    // What survives the mode: border widths and styles, and the outline.
    const sign = (id: string) => {
      const s = style(id)
      return [
        s.borderTopWidth,
        s.borderRightWidth,
        s.borderBottomWidth,
        s.borderLeftWidth,
        s.borderTopStyle,
        s.outlineStyle,
        s.outlineWidth,
        s.outlineOffset,
      ].join(" ")
    }
    const size = (id: string) => {
      const box = (
        document.getElementById(id) as HTMLElement
      ).getBoundingClientRect()
      return [box.width, box.height]
    }

    for (const [name, markup] of Object.entries(controls)) {
      for (const scheme of ["light", "dark"]) {
        it(`${name}, in a ${scheme} theme`, async () => {
          mount(pair(markup))
          await setHighContrast(true, scheme)

          expect(sign("invalid")).not.toBe(sign("valid"))
          expect(size("invalid")).toEqual(size("valid"))
        })
      }

      it(`${name}, with the focus ring`, async () => {
        mount(pair(markup))
        await setHighContrast(true)
        const unfocused = sign("invalid")

        // One real key first, so that `focus()` from code matches
        // `:focus-visible` in every engine.
        await userEvent.keyboard("{Shift}")
        const focused: Record<string, string> = {}
        for (const id of ["valid", "invalid"]) {
          ;(document.getElementById(id) as HTMLElement).focus()
          await waitForPaint()
          // The ring is drawn as everywhere else, outside the control.
          expect(style(id).outlineStyle, id).toBe("solid")
          expect(style(id).outlineOffset, id).toBe("2px")
          focused[id] = sign(id)
        }
        // The sign is not taken for the ring.
        expect(unfocused).not.toBe(focused.valid)
        // A field keeps its sign under the ring. The browser draws the
        // checkbox and the radio button itself in the mode, and their only
        // sign is an outline, which the ring takes the place of.
        if (!["checkbox", "radio"].includes(name)) {
          expect(focused.invalid).not.toBe(focused.valid)
        }
      })

      it(`${name}, unchanged outside the mode`, async () => {
        mount(pair(markup))
        await waitForPaint()
        const outline = (id: string) =>
          `${style(id).outlineStyle} ${style(id).outlineWidth}`
        const widths = (id: string) => sign(id).split(" ").slice(0, 5).join(" ")

        expect(widths("invalid")).toBe(widths("valid"))
        expect(outline("invalid")).toBe(outline("valid"))
        expect(size("invalid")).toEqual(size("valid"))
      })
    }

    it("lets disabled win over the state, as outside the mode", async () => {
      mount(
        Object.values(controls)
          .map((markup) =>
            markup.replaceAll(
              "ID",
              `disabled data-state="invalid" aria-invalid="true"`,
            ),
          )
          .join("") +
          Object.values(controls)
            .map((markup) => markup.replaceAll("ID", "disabled"))
            .join(""),
      )
      await setHighContrast(true)
      const all = [...document.querySelectorAll("#lt-test-surface > *")]
      const half = all.length / 2
      for (let index = 0; index < half; index++) {
        const [invalid, plain] = [all[index], all[index + half]]
        const look = (element: Element) => {
          const s = getComputedStyle(element)
          return `${s.borderLeftWidth} ${s.borderRightWidth} ${s.outlineStyle}`
        }
        expect(look(invalid), invalid.className).toBe(look(plain))
      }
    })
  })

  /*
   * `aria-disabled="true"` looks disabled outside the mode by a colour of
   * ours, which the mode replaces, so the element looked like one that
   * works. The browser gives `GrayText` only to a native `disabled` control.
   * Each element is here with a twin that works, and with a probe in
   * `GrayText`, so the test does not depend on the palette.
   */
  it("draws what is disabled in GrayText, as the browser draws a disabled button", async () => {
    const PAIRS: [string, string][] = [
      [
        "button",
        `<button class="lt-button" type="button" id="on">Send</button>
        <button class="lt-button" type="button" aria-disabled="true" id="off">Send</button>`,
      ],
      [
        "link as a button",
        `<a class="lt-button" href="#" id="on">Next</a>
        <a class="lt-button" role="link" aria-disabled="true" id="off">Next</a>`,
      ],
      [
        "tag",
        `<span class="lt-tag" id="on">Cutter</span>
        <span class="lt-tag" aria-disabled="true" id="off">Retired</span>`,
      ],
      [
        "selectable tag",
        `<button class="lt-tag" data-selectable aria-pressed="false" type="button" id="on">Cutter</button>
        <button class="lt-tag" data-selectable aria-pressed="false" type="button" aria-disabled="true" id="off">Worm</button>`,
      ],
      [
        "label",
        `<label class="lt-label" id="on">Name</label>
        <label class="lt-label" aria-disabled="true" id="off">Reference</label>`,
      ],
      [
        "label of a disabled control before lt-field is registered",
        `<lt-field><label class="lt-label" for="name" id="on">Name</label><input id="name" /></lt-field>
        <lt-field><label class="lt-label" for="reference" id="off">Reference</label><input id="reference" disabled /></lt-field>`,
      ],
      [
        "link",
        `<a class="lt-link" href="#" id="on">Payout statement</a>
        <a class="lt-link" role="link" aria-disabled="true" id="off">Payout statement</a>`,
      ],
      [
        "legend of a disabled fieldset",
        `<fieldset class="lt-fieldset"><legend class="lt-legend" id="on">Delivery</legend></fieldset>
        <fieldset class="lt-fieldset" disabled><legend class="lt-legend" id="off">Delivery</legend></fieldset>`,
      ],
      [
        "legend with aria-disabled",
        `<fieldset class="lt-fieldset"><legend class="lt-legend" id="on">Delivery</legend></fieldset>
        <fieldset class="lt-fieldset"><legend class="lt-legend" aria-disabled="true" id="off">Delivery</legend></fieldset>`,
      ],
      [
        "field",
        `<input class="lt-input" value="Vex" id="on" />
        <input class="lt-input" value="Vex" aria-disabled="true" id="off" />`,
      ],
      [
        "text area",
        `<textarea class="lt-textarea" id="on">Vault 7</textarea>
        <textarea class="lt-textarea" aria-disabled="true" id="off">Vault 7</textarea>`,
      ],
      [
        "select",
        `<select class="lt-select" id="on"><option>Sector 222</option></select>
        <select class="lt-select" aria-disabled="true" id="off"><option>Sector 222</option></select>`,
      ],
      [
        "disabled field",
        `<input class="lt-input" value="Vex" id="on" />
        <input class="lt-input" value="Vex" disabled id="off" />`,
      ],
      // With a state, as on a field that was wrong when its form was
      // disabled during submission.
      [
        "disabled invalid field",
        `<input class="lt-input" value="Vex" data-state="invalid" id="on" />
        <input class="lt-input" value="Vex" data-state="invalid" disabled id="off" />`,
      ],
      [
        "aria-disabled field with success",
        `<input class="lt-input" value="Vex" data-state="success" id="on" />
        <input class="lt-input" value="Vex" data-state="success" aria-disabled="true" id="off" />`,
      ],
      [
        "aria-disabled invalid text area",
        `<textarea class="lt-textarea" data-state="invalid" id="on">Vault 7</textarea>
        <textarea class="lt-textarea" data-state="invalid" aria-disabled="true" id="off">Vault 7</textarea>`,
      ],
      [
        "aria-disabled invalid select",
        `<select class="lt-select" data-state="invalid" id="on"><option>Sector 222</option></select>
        <select class="lt-select" data-state="invalid" aria-disabled="true" id="off"><option>Sector 222</option></select>`,
      ],
      [
        "tab",
        `<ul class="lt-tabs__list" aria-label="Steps">
          <li><a href="#who" id="on">Who</a></li>
          <li><a href="#where" aria-disabled="true" id="off">Where</a></li>
        </ul>`,
      ],
      [
        "suggestion",
        `<ul class="lt-suggestion__list">
          <li class="lt-suggestion__option" id="on">Crowbar</li>
          <li class="lt-suggestion__option" aria-disabled="true" id="off">Lockjaw</li>
        </ul>`,
      ],
      [
        "pagination",
        `<nav class="lt-pagination"><ul>
          <li><a href="#" id="on">Next</a></li>
          <li><span aria-disabled="true" id="off">Next</span></li>
        </ul></nav>`,
      ],
    ]
    await setHighContrast(true)
    let checked = 0
    for (const [name, markup] of PAIRS) {
      // Mounted in the mode, so a transition on `color` is not caught halfway.
      mount(`${markup}<span id="probe" style="color: GrayText">p</span>`)
      await waitForPaint()
      const gray = style("probe").color
      expect(style("off").color, name).toBe(gray)
      expect(style("on").color, name).not.toBe(gray)
      // A field's edge is what shows where it is.
      if (/field|text area|select/.test(name))
        expect(style("off").borderTopColor, name).toBe(gray)
      checked += 1
    }
    expect(checked).toBe(PAIRS.length)
  })

  it("draws a pressed tag that is disabled as a pressed button that is disabled", async () => {
    mount(`
      <button class="lt-tag" data-selectable aria-pressed="true" type="button" id="tag-on">Cutter</button>
      <button class="lt-tag" data-selectable aria-pressed="true" type="button" aria-disabled="true" id="tag-aria">Cutter</button>
      <button class="lt-tag" data-selectable aria-pressed="true" type="button" disabled id="tag-native">Cutter</button>
      <button class="lt-button" aria-pressed="true" type="button" id="button-on">Bold</button>
      <button class="lt-button" aria-pressed="true" type="button" aria-disabled="true" id="button-aria">Bold</button>
      <span id="gray" style="color: GrayText">p</span>
      <span id="canvas" style="color: Canvas">p</span>
      <span id="highlight" style="color: Highlight">p</span>
      <span id="highlight-text" style="color: HighlightText">p</span>
    `)
    await setHighContrast(true)
    const shown = (id: string) => [style(id).backgroundColor, style(id).color]
    const system = (id: string) => style(id).color

    // What can be pressed keeps the colours for what is selected.
    for (const id of ["tag-on", "button-on"])
      expect(shown(id), id).toEqual([
        system("highlight"),
        system("highlight-text"),
      ])
    // Disabled and pressed: Canvas on GrayText, and not GrayText on
    // Highlight, which is hard to read.
    for (const id of ["tag-aria", "tag-native", "button-aria"]) {
      expect(shown(id), id).toEqual([system("gray"), system("canvas")])
      // The ring a pressed tag has outside the mode, when it is disabled.
      expect(style(id).boxShadow, id).toBe("none")
    }
  })

  it("keeps a pressed tag's edge in the colour for what is selected under the mouse", async () => {
    // The hover rule weighed more than the pressed one, and gave the edge
    // our accent colour, which the pressed rule lets through in the mode.
    mount(`
      <button class="lt-tag" data-selectable aria-pressed="true" type="button" id="tag-on">Cutter</button>
      <span id="highlight" style="color: Highlight">p</span>
    `)
    await setHighContrast(true)
    const tag = document.getElementById("tag-on") as HTMLElement
    await userEvent.hover(tag)
    await waitForPaint()
    expect(style("tag-on").borderTopColor).toBe(style("highlight").color)
    await userEvent.unhover(tag)
  })

  it("leaves the state unchanged outside the mode", async () => {
    mount(`<input class="lt-checkbox" type="checkbox" id="box" checked />`)
    await waitForPaint()

    expect(style("box").appearance).toBe("none")
    expect(style("box").backgroundImage).toContain("svg")
  })
})
