/// <reference path="./types/css.d.ts" />
/// <reference types="@vitest/browser-playwright" />

import { afterEach, describe, expect, it } from "vitest"
import { cdp, server } from "vitest/browser"
import { waitForPaint } from "./testing/a11y"
import { contrastRatio, paintedBackground, rgb } from "./testing/color"
import { RECIPE_PAGES } from "./testing/recipe-pages"
import { SURFACES, WITH_OWN_SURFACE } from "./tokens/surfaces"

import "./tokens/tokens.css"

/**
 * `data-surface` fills an area with a brand colour, and everything in it
 * keeps its contrast with the components written as usual.
 *
 * The promise is about what the reader sees, so the colours are read from
 * the components as the browser computes them, on all four areas in both
 * themes. The markup is the one in the documentation: every component has a
 * page there, so a new one is in this test the day its page is.
 *
 * That the same holds in every theme the generator can make is tested in the
 * core, `core/src/theme/surfaces.rs`, on the rules as `tokens.css` has them.
 */
import.meta.glob("./components/**/*.css", { eager: true })

const sources = import.meta.glob("./components/**/*.css", {
  query: "?inline",
  import: "default",
  eager: true,
}) as Record<string, string>

const THEMES = ["light", "dark"] as const
const TEXT = 4.5
const GRAPHIC = 3

const get = (id: string) => {
  const element = document.getElementById(id)
  if (!element) throw new Error(`did not find #${id}`)
  return element
}

const contrast = (a: string, b: string) => contrastRatio(rgb(a), rgb(b))

/** A page as "Getting started" tells the consumer to write it. */
function page(html: string, theme: (typeof THEMES)[number] = "light") {
  document.documentElement.dataset.theme = theme
  document.body.style.background = "var(--lt-color-neutral-canvas)"
  document.body.style.color = "var(--lt-color-neutral-text)"
  // Without transitions, or the colour that is read is on its way somewhere.
  document.body.innerHTML = `<style>* { transition: none !important }</style>${html}`
}

afterEach(() => {
  delete document.documentElement.dataset.theme
  document.body.removeAttribute("style")
  document.body.innerHTML = ""
})

/** The markup of a recipe without what would load something from the network. */
function inert(code: string): string {
  const template = document.createElement("template")
  template.innerHTML = code
  for (const node of template.content.querySelectorAll(
    "script, link, meta, title, style",
  ))
    node.remove()
  return template.innerHTML
}

const RECIPES = RECIPE_PAGES.filter((p) => p.path.startsWith("components/"))
  .map((p) => ({
    name: p.path.slice("components/".length, -".mdx".length),
    html: [
      ...p.examples.map((e) => e.code),
      ...p.tabs.flatMap((t) =>
        t.blocks.filter((b) => b.lang === "html").map((b) => b.code),
      ),
    ]
      .map(inert)
      .join("\n"),
  }))
  .filter((recipe) => recipe.html.trim() !== "")

/**
 * What is not read here: hidden, switched off or for a screen reader only,
 * and the link in a `<lt-term>` no script has given its class, which has the
 * browser's own blue.
 */
const unread = (element: Element) =>
  element.closest(
    ".lt-sr-only, :disabled, [aria-disabled='true'], [disabled], option, lt-term > a:not([class])",
  ) !== null ||
  (element instanceof HTMLElement && element.getClientRects().length === 0)

/** Every text that shows, with its contrast against what is behind it. */
function tooFaint(root: Element): { read: number; faint: string[] } {
  const faint: string[] = []
  let read = 0
  const check = (element: Element, text: string, pseudo?: string) => {
    read++
    const color = getComputedStyle(element, pseudo).color
    const ratio = contrast(color, paintedBackground(element))
    if (ratio < TEXT)
      faint.push(`"${text.trim().slice(0, 30)}": ${ratio.toFixed(2)}`)
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement
    if (!parent || !node.textContent?.trim() || unread(parent)) continue
    check(parent, node.textContent)
  }
  for (const field of root.querySelectorAll(
    "input:not([type='checkbox'], [type='radio']), textarea, select",
  )) {
    if (unread(field)) continue
    check(field, `the field ${field.id}`)
    if (field.matches("[placeholder]"))
      check(field, `the placeholder in ${field.id}`, "::placeholder")
  }
  return { read, faint }
}

for (const theme of THEMES) {
  describe(`an area in the ${theme} theme`, () => {
    for (const { name, html } of RECIPES) {
      it(`keeps the text readable: ${name}`, () => {
        for (const surface of SURFACES) {
          page(`<div data-surface="${surface}" id="area">${html}</div>`, theme)
          expect(tooFaint(get("area")).faint, surface).toEqual([])
        }
      })
    }

    it("reads what it says it reads", () => {
      // The two that hold by themselves would otherwise be all there is.
      page(
        `<div data-surface="brand1" id="area">${RECIPES.map((r) => r.html).join("")}</div>`,
        theme,
      )
      expect(tooFaint(get("area")).read).toBeGreaterThan(300)
    })
  })
}

/**
 * What has to be seen and is not text: the edge or the fill a control is
 * known by, and the mark that says which state it is in. Each is read
 * against what it lies on.
 */
const GRAPHICS: {
  what: string
  markup: string
  /** The element, `#it` when left out. */
  at?: string
  pseudo?: string
  /** One of them holding is enough: a box is known by its edge or its fill. */
  colors: string[]
  /** The fill of the element itself, and not what is around it. */
  on?: "itself"
}[] = [
  {
    what: "the primary button",
    markup: `<button class="lt-button" id="it">Order</button>`,
    colors: ["background-color"],
  },
  {
    what: "the secondary button",
    markup: `<button class="lt-button" data-variant="secondary" id="it">Order</button>`,
    colors: ["border-top-color"],
  },
  {
    what: "the danger button",
    markup: `<button class="lt-button" data-variant="danger" id="it">Order</button>`,
    colors: ["border-top-color"],
  },
  ...["", `data-state="invalid"`, `data-state="success"`].flatMap((state) => [
    {
      what: `the text field ${state}`,
      markup: `<input class="lt-input" id="it" ${state}>`,
      colors: ["background-color", "border-top-color"],
    },
    {
      what: `the text area ${state}`,
      markup: `<textarea class="lt-textarea" id="it" ${state}></textarea>`,
      colors: ["background-color", "border-top-color"],
    },
    {
      what: `the select ${state}`,
      markup: `<select class="lt-select" id="it" ${state}></select>`,
      colors: ["background-color", "border-top-color"],
    },
    {
      what: `the file field ${state}`,
      markup: `<input type="file" class="lt-file-upload" id="it" ${state}>`,
      colors: ["background-color", "border-top-color"],
    },
    {
      what: `the checkbox ${state}`,
      markup: `<input type="checkbox" class="lt-checkbox" id="it" ${state}>`,
      colors: ["border-top-color"],
    },
    {
      what: `the radio button ${state}`,
      markup: `<input type="radio" class="lt-radio" id="it" ${state}>`,
      colors: ["border-top-color"],
    },
  ]),
  {
    what: "the checked checkbox",
    markup: `<input type="checkbox" class="lt-checkbox" id="it" checked>`,
    colors: ["background-color"],
  },
  {
    what: "the checked radio button",
    markup: `<input type="radio" class="lt-radio" id="it" checked>`,
    colors: ["background-color"],
  },
  {
    what: "the switch",
    markup: `<input type="checkbox" role="switch" class="lt-switch" id="it">`,
    colors: ["border-top-color"],
  },
  {
    what: "the switch that is on",
    markup: `<input type="checkbox" role="switch" class="lt-switch" id="it" checked>`,
    colors: ["background-color"],
  },
  {
    what: "the pressed tag",
    markup: `<button class="lt-tag" data-selectable aria-pressed="true" id="it">Cutter</button>`,
    colors: ["background-color"],
  },
  {
    what: "the frame of the toggle group",
    markup: `<fieldset class="lt-toggle-group" id="it"><label class="lt-toggle-group__option"><input type="radio"> Map</label></fieldset>`,
    colors: ["border-top-color"],
  },
  {
    what: "the chosen option",
    markup: `<fieldset class="lt-toggle-group"><label class="lt-toggle-group__option" id="it"><input type="radio" checked> Map</label></fieldset>`,
    colors: ["background-color"],
  },
  {
    what: "the current page in the pagination",
    markup: `<ul class="lt-pagination"><li><a href="#2" aria-current="page" id="it">2</a></li></ul>`,
    colors: ["background-color"],
  },
  {
    what: "the line under the chosen tab",
    markup: `<ul class="lt-tabs__list"><li><a role="tab" aria-selected="true" href="#a" id="it">Overview</a></li></ul>`,
    colors: ["border-bottom-color"],
  },
  ...[
    ["a step to come", "#third"],
    ["the current step", "#second"],
    ["a step that is done", "#first"],
  ].map(([what, at]) => ({
    what: `the marker of ${what}`,
    markup: `<ol class="lt-steps"><li id="first">Site</li><li id="second" aria-current="step">Walls</li><li id="third">Roof</li></ol>`,
    at,
    pseudo: "::before",
    colors: ["border-top-color"],
  })),
  {
    what: "the arrow of an accordion without a surface",
    markup: `<details class="lt-accordion" data-variant="ghost"><summary id="it">Terms</summary></details>`,
    pseudo: "::after",
    colors: ["border-bottom-color"],
  },
  {
    what: "the arrow that says a column can be sorted",
    markup: `<table class="lt-table"><thead><tr><th scope="col"><button class="lt-table__sort" id="it">Date</button></th></tr></thead></table>`,
    pseudo: "::after",
    colors: ["background-color"],
  },
  {
    what: "the line that separates two parts",
    markup: `<hr class="lt-divider" data-variant="strong" id="it">`,
    colors: ["background-color"],
  },
  ...["", `data-color="success"`, `data-color="warning"`, `data-color="danger"`]
    .map(
      (color) =>
        `<progress class="lt-progress" id="it" value="1" max="2" ${color}></progress>`,
    )
    .flatMap((markup) => [
      { what: `the edge of ${markup}`, markup, colors: ["outline-color"] },
      {
        what: `how far it has come in ${markup}`,
        markup,
        colors: ["color"],
        on: "itself" as const,
      },
    ]),
  {
    what: "the moving part of the spinner",
    markup: `<span class="lt-spinner" id="it"></span>`,
    colors: ["border-top-color"],
  },
  {
    what: "an icon in the text",
    markup: `<svg class="lt-icon" id="it" stroke="currentColor"></svg>`,
    colors: ["stroke"],
  },
]

/** The controls a keyboard reaches, with what decides the colour of the ring. */
const FOCUSABLE: [string, string][] = [
  ["a link", `<a class="lt-link" href="#a">Terms</a>`],
  ["a button", `<button class="lt-button">Order</button>`],
  [
    "the danger button",
    `<button class="lt-button" data-variant="danger">x</button>`,
  ],
  ["an avatar", `<button class="lt-avatar">MA</button>`],
  [
    "a breadcrumb",
    `<nav class="lt-breadcrumbs"><ol><li><a href="#a">Home</a></li></ol></nav>`,
  ],
  ["a step", `<ol class="lt-steps"><li><a href="#a">Site</a></li></ol>`],
  [
    "a page number",
    `<ul class="lt-pagination"><li><a href="#a">1</a></li></ul>`,
  ],
  ["a tag", `<button class="lt-tag" data-selectable>Cutter</button>`],
  ["a card", `<a class="lt-card" data-interactive href="#a">Job</a>`],
  [
    "an accordion without a surface",
    `<details class="lt-accordion" data-variant="ghost"><summary>x</summary></details>`,
  ],
  [
    "an accordion",
    `<details class="lt-accordion"><summary>x</summary></details>`,
  ],
  ["a switch", `<input type="checkbox" role="switch" class="lt-switch">`],
  [
    "a sort button",
    `<table class="lt-table"><thead><tr><th><button class="lt-table__sort">x</button></th></tr></thead></table>`,
  ],
  ["the skip link", `<a class="lt-skip-link" href="#a">Skip to content</a>`],
  ["the error summary", `<div class="lt-error-summary" tabindex="0">x</div>`],
  [
    "a link in the error summary",
    `<div class="lt-error-summary"><a href="#a">x</a></div>`,
  ],
  [
    "a button in a card",
    `<div class="lt-card"><button class="lt-button">x</button></div>`,
  ],
  [
    "a field in a card",
    `<div class="lt-card"><div><input class="lt-input"></div></div>`,
  ],
  [
    "an invalid field in a card",
    `<div class="lt-card"><input class="lt-input" data-state="invalid"></div>`,
  ],
  ...THEMES.map((theme): [string, string] => [
    `an invalid field in a ${theme} theme of its own`,
    `<div data-theme="${theme}"><input class="lt-input" data-state="invalid"></div>`,
  ]),
  ...["", `data-state="invalid"`, `data-state="success"`].flatMap(
    (state): [string, string][] => [
      [`a text field ${state}`, `<input class="lt-input" ${state}>`],
      [
        `a date field ${state}`,
        `<input type="date" class="lt-input" ${state}>`,
      ],
      [
        `a text area ${state}`,
        `<textarea class="lt-textarea" ${state}></textarea>`,
      ],
      [`a select ${state}`, `<select class="lt-select" ${state}></select>`],
      [
        `a file field ${state}`,
        `<input type="file" class="lt-file-upload" ${state}>`,
      ],
      [
        `a checkbox ${state}`,
        `<input type="checkbox" class="lt-checkbox" ${state}>`,
      ],
      [
        `a radio button ${state}`,
        `<input type="radio" class="lt-radio" ${state}>`,
      ],
    ],
  ),
]

for (const theme of THEMES)
  for (const surface of SURFACES)
    describe(`${surface} in the ${theme} theme`, () => {
      it("shows what is not text", () => {
        const faint = GRAPHICS.flatMap(
          ({ what, markup, at = "#it", pseudo, colors, on }) => {
            page(
              `<div data-surface="${surface}" id="area">${markup}</div>`,
              theme,
            )
            const element = document.querySelector(at) as Element
            const style = getComputedStyle(element, pseudo)
            const behind = paintedBackground(
              on === "itself" ? element : (element.parentElement as Element),
            )
            const ratio = Math.max(
              ...colors.map((c) => contrast(style.getPropertyValue(c), behind)),
            )
            return ratio < GRAPHIC ? [`${what}: ${ratio.toFixed(2)}`] : []
          },
        )
        expect(faint).toEqual([])
      })

      it("shows where the keyboard is", async () => {
        page(
          `<div data-surface="${surface}">${FOCUSABLE.map(([, markup]) => `<div style="padding: 1rem">${markup}</div>`).join("")}</div>`,
          theme,
        )
        const faint: string[] = []
        for (const [i, [what]] of FOCUSABLE.entries()) {
          const around = document.querySelectorAll("[data-surface] > div")[i]
          const element = around.querySelector(
            "a, button, summary, input, textarea, select, [tabindex]",
          ) as HTMLElement
          element.focus({ focusVisible: true } as FocusOptions)
          const style = getComputedStyle(element)
          expect(`${what}: ${style.outlineStyle} ${style.outlineWidth}`).toBe(
            `${what}: solid 2px`,
          )
          const inwards = Number.parseFloat(style.outlineOffset) < 0
          const ratio = contrast(
            style.outlineColor,
            paintedBackground(
              inwards ? element : (element.parentElement as Element),
            ),
          )
          if (ratio < GRAPHIC) faint.push(`${what}: ${ratio.toFixed(2)}`)
        }
        expect(faint).toEqual([])
      })

      it("shows that a control is off, and what it says", () => {
        page(
          `<div data-surface="${surface}">
            <button class="lt-button" id="on">Order</button>
            <button class="lt-button" id="off" disabled>Order</button>
          </div>`,
          theme,
        )
        const [on, off] = ["on", "off"].map((id) => getComputedStyle(get(id)))
        expect(off.backgroundColor).not.toBe(on.backgroundColor)
        // No requirement in WCAG 1.4.3. Muted, and still possible to read.
        const ratio = contrast(off.color, off.backgroundColor)
        expect(ratio).toBeGreaterThan(GRAPHIC)
        expect(ratio).toBeLessThan(contrast(on.color, on.backgroundColor))
      })

      it("has a tick that shows in a checked box", () => {
        page(
          `<div data-surface="${surface}"><input type="checkbox" class="lt-checkbox" id="box" checked></div>`,
          theme,
        )
        const { backgroundImage, backgroundColor } = getComputedStyle(
          get("box"),
        )
        const stroke = backgroundImage.match(/stroke='%23([0-9a-f]{6})'/)?.[1]
        const [r, g, b] = [0, 2, 4].map((i) =>
          Number.parseInt((stroke as string).slice(i, i + 2), 16),
        )
        expect(
          contrast(`rgb(${r}, ${g}, ${b})`, backgroundColor),
        ).toBeGreaterThanOrEqual(GRAPHIC)
      })
    })

/** The colours of an element and of a button, a link and a heading in it. */
function look(id: string): string[] {
  return [get(id), ...get(id).querySelectorAll("*")].map((element) => {
    const s = getComputedStyle(element)
    return [
      element.className,
      // A box has no text, and its colour is the system's.
      element.matches("[type='checkbox']") ? "" : s.color,
      s.backgroundColor,
      s.borderTopColor,
      s.backgroundImage,
    ].join(" ")
  })
}

/** The selector's class, as an element with something in it. */
function withOwnSurface(selector: string, id: string): string {
  const name = selector.match(/^\.([\w-]+)/)?.[1] as string
  const inside = `<h3 class="lt-heading">Job</h3><a class="lt-link" href="#a">Terms</a><button class="lt-button">Open</button><input class="lt-checkbox" type="checkbox" checked>`
  if (/input|file-upload/.test(name))
    return `<input class="${name}" id="${id}"${name.includes("file") ? ` type="file"` : ""}>`
  if (name === "lt-select")
    return `<select class="${name}" id="${id}"></select>`
  if (name === "lt-textarea")
    return `<textarea class="${name}" id="${id}"></textarea>`
  const popover = selector.includes(":popover-open") ? ` popover="manual"` : ""
  return `<div class="${name}" id="${id}"${popover} style="display: block">${inside}</div>`
}

describe("a component with a surface of its own", () => {
  for (const selector of WITH_OWN_SURFACE)
    for (const theme of THEMES)
      it(`is as usual in an area in the ${theme} theme: ${selector}`, () => {
        page(
          `${withOwnSurface(selector, "usual")}
          <div data-surface="accent">${withOwnSurface(selector, "in-the-area")}</div>`,
          theme,
        )
        for (const id of ["usual", "in-the-area"])
          if (get(id).popover) get(id).showPopover()

        expect(look("in-the-area")).toEqual(look("usual"))
      })

  /*
   * The list is in `tokens/surfaces.ts`, and nothing else would say that a
   * new component is missing from it: a panel with the colour of the area
   * looks like a choice.
   */
  it("is in the list, or follows the area on purpose", () => {
    const FOLLOWS = [
      // A mark or a part of the area's own pattern, with no box of its own.
      ".lt-avatar",
      ".lt-checkbox",
      ".lt-divider",
      ".lt-progress",
      ".lt-radio",
      ".lt-skeleton",
      ".lt-skip-link",
      ".lt-switch",
      ".lt-toggle-group__option",
      // The rows of a table and of a list, on the area.
      ".lt-file-upload-list li",
      ".lt-table__content",
      // The filled button is a button everywhere.
      ".lt-button",
      // The word in the text while its card is open.
    ]
    const painted = new Set<string>()
    for (const css of Object.values(sources))
      for (const [, selectors, body] of css
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .matchAll(/([^{};]+)\{([^{}]*)\}/g))
        if (/\bbackground(-color)?:[^;]*var\(\s*--lt-color-/.test(body))
          // The component at rest, without a state or a variant.
          for (const selector of selectors.split(","))
            if (/^\s*\.[\w-]+( li)?\s*$/.test(selector))
              painted.add(selector.trim())

    const known = new Set([
      ...WITH_OWN_SURFACE.map((s) => s.replace(/:.*$/, "")),
      ...FOLLOWS,
    ])
    expect([...painted].filter((s) => !known.has(s)).sort()).toEqual([])
    expect(FOLLOWS.filter((s) => !painted.has(s))).toEqual([])
  })
})

const LINK = `<a class="lt-link" href="#terms" id="link">Terms</a>`

/** A token's value where a component in `host` reads it, as a colour. */
function roleIn(host: string, name: string): string {
  const probe = document.createElement("span")
  probe.style.color = `var(${name})`
  get(host).append(probe)
  const { color } = getComputedStyle(probe)
  probe.remove()
  return color
}

describe("the area, a theme and a colour of the app's own", () => {
  /** What `[data-surface="brand1"]` is painted with in LO-TEK's themes. */
  const BRAND1 = { light: "rgb(21, 126, 99)", dark: "rgb(69, 163, 134)" }
  let added: HTMLStyleElement | undefined
  const css = (text: string) => {
    added = document.createElement("style")
    added.textContent = text
    document.head.append(added)
  }
  afterEach(() => {
    added?.remove()
    added = undefined
  })

  it("gives a theme boundary in the area its own colours", () => {
    for (const theme of THEMES) {
      page(`
        <div data-theme="${theme}" id="usual">${LINK}</div>
        <div data-surface="brand1"><div data-theme="${theme}" id="inside">${LINK}<hr class="lt-divider"></div></div>`)
      expect(look("inside").slice(0, 2)).toEqual(look("usual"))
      for (const role of [
        "--lt-color-neutral-canvas",
        "--lt-color-brand1-fill",
      ])
        expect(roleIn("inside", role)).toBe(roleIn("usual", role))
    }
  })

  it("fills an area with the colours of the theme around it", () => {
    page(`
      <div data-theme="dark"><div data-surface="brand1" id="dark">${LINK}</div></div>
      <div data-surface="brand1" id="light">${LINK}</div>`)
    expect(getComputedStyle(get("dark")).backgroundColor).toBe(BRAND1.dark)
    expect(getComputedStyle(get("light")).backgroundColor).toBe(BRAND1.light)
  })

  it("takes both attributes on one element", () => {
    // The roles on the element are the theme's, and the area is written from
    // them. In a generated theme they are in a later layer too.
    page(`
      <div data-theme="dark"><div data-surface="brand1" id="two">${LINK}<div class="lt-card"><button class="lt-button">x</button></div></div></div>
      <div data-theme="dark" data-surface="brand1" id="one">${LINK}<div class="lt-card"><button class="lt-button">x</button></div></div>`)
    expect(look("one")).toEqual(look("two"))
    expect(getComputedStyle(get("one")).backgroundColor).toBe(BRAND1.dark)
  })

  it("is the same area inside another, and in a card in another", () => {
    const area = (id: string) =>
      `<div data-surface="accent" id="${id}">${LINK}<button class="lt-button">x</button><div class="lt-card">${LINK}</div></div>`
    page(`
      ${area("alone")}
      <div data-surface="accent">${area("in-the-same")}</div>
      <div data-surface="brand2">${area("in-another")}</div>
      <div data-surface="brand2"><div class="lt-card">${area("in-a-card")}</div></div>`)
    for (const id of ["in-the-same", "in-another", "in-a-card"])
      expect(look(id), id).toEqual(look("alone"))
  })

  it("makes a card an area", () => {
    page(
      `<div class="lt-card" data-surface="brand1" id="card">${LINK}<button class="lt-button" data-variant="secondary" id="button">x</button></div>`,
    )
    expect(getComputedStyle(get("card")).backgroundColor).toBe(BRAND1.light)
    expect(tooFaint(get("card")).faint).toEqual([])
  })

  /*
   * A component with the attribute on itself is filled, whatever its own
   * stylesheet paints it with. `.lt-card` won over a background without
   * specificity, and with `data-theme` on it as well the card kept the page's
   * colour under links in the area's: 1.03:1.
   */
  const INSIDE = `<h3 class="lt-heading">Job</h3>Text ${LINK}<button class="lt-button">x</button>`
  const FILLED: Record<string, (more: string) => string> = {
    "a card": (more) => `<div class="lt-card" ${more}>${INSIDE}</div>`,
    "a filled card": (more) =>
      `<div class="lt-card" data-variant="filled" ${more}>${INSIDE}</div>`,
    "a card that is a link": (more) =>
      `<a class="lt-card" data-interactive href="#a" ${more}><h3 class="lt-card__title">Job</h3><p>Text</p><span class="lt-button">x</span></a>`,
    "an alert": (more) => `<div class="lt-alert" ${more}>${INSIDE}</div>`,
    "an alert in a colour": (more) =>
      `<div class="lt-alert" data-color="danger" ${more}>${INSIDE}</div>`,
    "an accordion": (more) =>
      `<details class="lt-accordion" open ${more}><summary>Terms</summary><div class="lt-accordion__content">${INSIDE}</div></details>`,
    "an accordion without a surface": (more) =>
      `<details class="lt-accordion" data-variant="ghost" open ${more}><summary>Terms</summary><div class="lt-accordion__content">${INSIDE}</div></details>`,
    "a badge": (more) => `<span class="lt-badge" ${more}>New</span>`,
    "a tag": (more) => `<span class="lt-tag" ${more}>New</span>`,
    "an avatar": (more) => `<span class="lt-avatar" ${more}>MA</span>`,
  }
  for (const [what, markup] of Object.entries(FILLED))
    it(`fills ${what} with the attribute on it, also with a theme`, () => {
      for (const theme of THEMES)
        for (const own of ["", ...THEMES])
          for (const surface of SURFACES) {
            const where = `${surface} in ${own || "no theme of its own"} on a ${theme} page`
            const more = own ? `data-theme="${own}"` : ""
            page(
              `<div data-theme="${own || theme}"><div data-surface="${surface}" id="plain"></div></div>
              ${markup(`id="it" data-surface="${surface}" ${more}`)}`,
              theme,
            )
            const { backgroundColor } = getComputedStyle(get("it"))
            expect(backgroundColor, where).toBe(
              getComputedStyle(get("plain")).backgroundColor,
            )
            expect(tooFaint(get("it")).faint, where).toEqual([])
            for (const button of get("it").querySelectorAll(".lt-button"))
              expect(
                contrast(
                  getComputedStyle(button).backgroundColor,
                  backgroundColor,
                ),
                where,
              ).toBeGreaterThanOrEqual(GRAPHIC)
          }
    })

  it("draws the ring of a filled card on what is around the card", () => {
    const card = (id: string) =>
      `<a class="lt-card" data-interactive data-surface="brand1" href="#a" id="${id}">Job</a>`
    for (const theme of THEMES) {
      page(
        `<div>${card("on-the-page")}</div>
        <div data-surface="brand2">${card("in-an-area")}</div>
        <div data-surface="brand2"><div class="lt-card">${card("in-a-card")}</div></div>`,
        theme,
      )
      for (const id of ["on-the-page", "in-an-area", "in-a-card"]) {
        get(id).focus({ focusVisible: true } as FocusOptions)
        expect(
          contrast(
            getComputedStyle(get(id)).outlineColor,
            paintedBackground(get(id).parentElement as Element),
          ),
          `${id}, ${theme}`,
        ).toBeGreaterThanOrEqual(GRAPHIC)
      }
    }
  })

  it("is written from a theme the generator made", () => {
    // As `lotek theme` writes the file, also before there were areas.
    css(`
      @layer lotek, lotek-theme;
      @layer lotek-theme {
        :root { --lt-color-brand1-fill: #7a4a00; --lt-color-accent-fill: #5a0000; }
        [data-theme="light"] { --lt-color-brand1-fill: #7a4a00; --lt-color-accent-fill: #5a0000; }
        [data-theme="dark"] { --lt-color-brand1-fill: #ffb000; --lt-color-accent-fill: #ff8080; }
      }`)
    const inside = `<div class="lt-card"><button class="lt-button">x</button></div>`
    page(`
      <div data-surface="brand1" id="light">${inside}</div>
      <div data-theme="dark" data-surface="brand1" id="dark">${inside}</div>`)
    const button = (id: string) =>
      getComputedStyle(get(id).querySelector("button") as Element)
        .backgroundColor
    expect(getComputedStyle(get("light")).backgroundColor).toBe(
      "rgb(122, 74, 0)",
    )
    expect(button("light")).toBe("rgb(90, 0, 0)")
    expect(getComputedStyle(get("dark")).backgroundColor).toBe(
      "rgb(255, 176, 0)",
    )
    expect(button("dark")).toBe("rgb(255, 128, 128)")
  })

  it("follows one colour the app has set on :root", () => {
    css(":root { --lt-color-accent-fill: #5a0000; }")
    document.body.innerHTML = `
      <div data-surface="accent" id="area"><div class="lt-card"><button class="lt-button" id="button">x</button></div></div>`
    expect(getComputedStyle(get("area")).backgroundColor).toBe("rgb(90, 0, 0)")
    expect(getComputedStyle(get("button")).backgroundColor).toBe(
      "rgb(90, 0, 0)",
    )
  })

  it("lets the app change a colour in its own area", () => {
    css(".my-header { --lt-color-accent-text: #ffe000; }")
    page(`
      <div class="my-header" data-surface="brand1">${LINK}<div class="lt-card"><a class="lt-link" href="#a" id="in-the-card">x</a></div></div>
      <a class="lt-link" href="#a" id="usual">x</a>`)
    expect(getComputedStyle(get("link")).color).toBe("rgb(255, 224, 0)")
    expect(getComputedStyle(get("in-the-card")).color).toBe(
      getComputedStyle(get("usual")).color,
    )
  })

  it("holds for a component of the app's own that reads the roles", () => {
    css(`
      .panel { color: var(--lt-color-neutral-text); background: var(--lt-color-neutral-surface); border: 1px solid var(--lt-color-neutral-border); }
      .note { color: var(--lt-color-brand2-text); background: var(--lt-color-brand2-surface); }
      .note b { color: var(--lt-color-neutral-text-strong); }`)
    for (const theme of THEMES)
      for (const surface of SURFACES) {
        page(
          `<div data-surface="${surface}" id="area"><div class="panel">Text ${LINK}</div><p class="note">Text <b>and more</b></p></div>`,
          theme,
        )
        expect(tooFaint(get("area")).faint).toEqual([])
      }
  })

  it("does nothing with a value it does not have", () => {
    page(`
      <div id="usual">${LINK}</div>
      <div data-surface="danger" id="unknown">${LINK}</div>`)
    expect(look("unknown")).toEqual(look("usual"))
  })
})

/*
 * The system's own choices go through CDP, which only Chromium has from here.
 * The rules are plain media queries.
 */
describe.skipIf(server.browser !== "chromium")(
  "the area and what the machine is set to",
  () => {
    const media = async (type: string, features: Record<string, string>) => {
      await cdp().send("Emulation.setEmulatedMedia", {
        media: type,
        features: Object.entries(features).map(([name, value]) => ({
          name,
          value,
        })),
      })
      await waitForPaint()
    }
    afterEach(() => media("", {}))

    const AREA = `
      <div id="usual">${LINK}<input type="checkbox" class="lt-checkbox" checked></div>
      <div data-surface="brand1" id="area">${LINK}<input type="checkbox" class="lt-checkbox" checked></div>`

    it("has the dark theme's colours when the system is dark", async () => {
      page(AREA)
      delete document.documentElement.dataset.theme
      await media("", { "prefers-color-scheme": "dark" })
      const system = look("area")

      page(AREA, "dark")
      expect(system).toEqual(look("area"))
    })

    it("is ordinary text on white on paper", async () => {
      // The browser leaves the background out, and the light text would be
      // printed on white.
      page(AREA)
      await media("print", {})
      expect(look("area")).toEqual(look("usual"))
    })

    it("has the theme's own values on paper and in high contrast too", async () => {
      // The names are for any rule of the app's, and not only in an area.
      page(
        `<hr id="rule" style="border: 1px solid var(--lt-theme-neutral-border)">`,
      )
      const value = () =>
        getComputedStyle(get("rule"))
          .getPropertyValue("--lt-theme-neutral-border")
          .trim()
      const onScreen = value()
      expect(onScreen).toMatch(/^#/)
      for (const [type, features] of [
        ["print", {}],
        ["", { "forced-colors": "active" }],
      ] as const) {
        await media(type, features)
        expect(value()).toBe(onScreen)
        expect(getComputedStyle(get("rule")).borderTopStyle).toBe("solid")
      }
    })

    it("leaves the colours to the system in high contrast", async () => {
      page(AREA)
      await media("", { "forced-colors": "active" })
      expect(look("area")).toEqual(look("usual"))
    })
  },
)
