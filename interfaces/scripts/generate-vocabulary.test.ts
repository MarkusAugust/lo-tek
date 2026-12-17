/**
 * How `generate-vocabulary.ts` reads the texts a stylesheet shows, which
 * `lotek check` then reports in a page that is in another language.
 *
 * A text it leaves out is one the check never reports, and nothing says
 * so: the build stays green. So each way a text is left out is held here
 * with a rule of its own, beside one that must stop the generator.
 *
 * Run with: bun test ./scripts/, or as part of `bun run build`.
 */

import { expect, test } from "bun:test"
import { textsInCss } from "./generate-vocabulary"

const read = (css: string) => textsInCss(`@layer lotek { ${css} }`, "x.css")

test("places a text on the class and the attribute of the last compound", () => {
  expect(
    read(
      `.lt-label[data-required="text"]::after { content: var(--lt-label-required-text, " (required)") }`,
    ),
  ).toEqual([
    {
      name: "lt-label",
      text: {
        variable: "--lt-label-required-text",
        text: " (required)",
        attribute: "data-required",
        value: "text",
      },
    },
  ])
})

test("reads an attribute in :not() as unless, and the last content as the one that applies", () => {
  expect(
    read(
      `.lt-label[data-optional]:not([data-required])::after { content: "x"; content: var(--lt-label-optional-text, " (optional)") }`,
    ),
  ).toEqual([
    {
      name: "lt-label",
      text: {
        variable: "--lt-label-optional-text",
        text: " (optional)",
        attribute: "data-optional",
        unless: ["data-required"],
      },
    },
  ])
})

test("places a text on the children before the one with the attribute, as in lt-steps", () => {
  expect(
    read(
      `.lt-steps > li:has(~ [aria-current="step"]) > a::before { content: "" / var(--lt-steps-done-text, "Completed ") }`,
    ),
  ).toEqual([
    {
      name: "lt-steps",
      text: {
        variable: "--lt-steps-done-text",
        text: "Completed ",
        attribute: "aria-current",
        value: "step",
        siblingsBefore: true,
      },
    },
  ])
})

test("leaves out a text without a letter, which is in no language", () => {
  expect(
    read(
      `.lt-label[data-required]::after { content: var(--lt-label-required-symbol, " *") }`,
    ),
  ).toEqual([])
})

test("leaves out a text shown only in a state the browser sets (SHOWN_IN_A_STATE)", () => {
  expect(
    read(
      `.lt-term__entry:popover-open::before { content: var(--lt-term-title, "Glossary") }`,
    ),
  ).toEqual([])
})

test("places a text under :not() of such a state as if the state were not there", () => {
  expect(
    read(
      `.lt-term__entry[data-x]:not(:popover-open)::before { content: var(--lt-term-title, "Glossary") }`,
    ),
  ).toEqual([
    {
      name: "lt-term__entry",
      text: {
        variable: "--lt-term-title",
        text: "Glossary",
        attribute: "data-x",
      },
    },
  ])
})

test("stops on a state it does not know, and says where to put it", () => {
  expect(() =>
    read(
      `.lt-label[data-required]:hover::after { content: var(--lt-label-required-text, " (required)") }`,
    ),
  ).toThrow(/:hover.*SHOWN_IN_A_STATE/)
})

test("leaves out the selector before registration beside the one that places the text (BEFORE_REGISTRATION)", () => {
  expect(
    read(
      `.lt-label[data-optional]::after,
       :where(lt-field:not(:defined):has(input)) > label:first-of-type[data-optional]::after {
         content: var(--lt-label-optional-text, " (optional)")
       }`,
    ),
  ).toEqual([
    {
      name: "lt-label",
      text: {
        variable: "--lt-label-optional-text",
        text: " (optional)",
        attribute: "data-optional",
      },
    },
  ])
})

test("stops on a text only a selector before registration shows, which nothing would place", () => {
  expect(() =>
    read(
      `:where(lt-field:not(:defined):has(input)) > label:first-of-type[data-optional]::after { content: var(--lt-label-optional-text, " (optional)") }`,
    ),
  ).toThrow(/\(optional\)/)
})

test("stops on a text whose attribute is in :has(), which is on another element", () => {
  expect(() =>
    read(
      `.lt-label:has([data-optional])::after { content: var(--lt-label-optional-text, " (optional)") }`,
    ),
  ).toThrow(/an attribute in :has\(\)/)
})

test("leaves no pointer at an id that a snippet or a live template made a place to fill in", async () => {
  const { snippets, liveTemplates } = await import("./generate-vocabulary")
  // An id in the recipe becomes an empty place to fill in. Something that
  // still points at the recipe's id then points at nothing:
  // `aria-describedby="session-description"` beside `id="$2"`.
  const left: string[] = []
  const templates = liveTemplates()
  for (const [tag, snippet] of Object.entries(snippets())) {
    const body = snippet.body.join("\n")
    const recipeIds = [
      ...templates
        .split(`<template name="${tag}" `)[1]
        .split("</template>")[0]
        .matchAll(/<variable name="([^"]+)"/g),
    ].map((m) => m[1])
    // Every attribute in HTML and ARIA that takes ids, and a link to one.
    const pointers =
      /\b(for|form|list|headers|popovertarget|commandfor|aria-activedescendant|aria-controls|aria-describedby|aria-details|aria-errormessage|aria-flowto|aria-labelledby|aria-owns|href)="([^"$]+)"/g
    for (const [, attribute, value] of body.matchAll(pointers))
      for (const token of value.replace(/^#/, "").split(/\s+/))
        if (recipeIds.includes(token.replace(/[^A-Za-z0-9_]/g, "_")))
          left.push(`${tag}: ${attribute}="${value}"`)
  }
  expect(left).toEqual([])
})

/*
 * The ids an HTML recipe gives, which a snippet and a live template make
 * places to fill in. Only `id="…"` was read: an id written another way
 * stayed in the template as text, so the template inserted twice gave two
 * elements one id, and `data-id="…"` became a place to fill in.
 */
test("reads the ids of an HTML recipe, and not data-id", async () => {
  const { htmlRecipeIds } = await import("./generate-vocabulary")
  expect(
    htmlRecipeIds(
      "x",
      '<label for="codename">Codename</label>\n<input id="codename" data-id="row-7" aria-invalid="false">',
    ),
  ).toEqual(["codename"])
})

for (const written of [
  "id='codename'",
  "id=codename",
  'id = "codename"',
  'ID="codename"',
])
  test(`stops on an id written as ${written}, which would stay in the template as text`, async () => {
    const { htmlRecipeIds } = await import("./generate-vocabulary")
    expect(() =>
      htmlRecipeIds("x", `<input class="lt-input" ${written} type="text">`),
    ).toThrow(/x\.mdx: the HTML recipe writes /)
  })

test("stops on a pointer to an id written another way, which would point at nothing", async () => {
  const { htmlRecipeIds } = await import("./generate-vocabulary")
  expect(() =>
    htmlRecipeIds(
      "x",
      "<label for='codename'>Codename</label><input id=\"codename\">",
    ),
  ).toThrow(/x\.mdx: the HTML recipe writes for='codename'/)
})

test("makes no place to fill in of data-id in a snippet or a live template", async () => {
  const { snippets, liveTemplates } = await import("./generate-vocabulary")
  const bodies = [
    ...Object.values(snippets()).map((s) => s.body.join("\n")),
    liveTemplates(),
  ].join("\n")
  expect(bodies).not.toMatch(/data-id="\$/)
})

test("leaves an href that points to no id alone, however it is written", async () => {
  const { htmlRecipeIds } = await import("./generate-vocabulary")
  expect(htmlRecipeIds("x", "<a href='/claims' id=\"c\">Claims</a>")).toEqual([
    "c",
  ])
})

test("reads an id with no space after the attribute before it, as the browser does", async () => {
  const { htmlRecipeIds } = await import("./generate-vocabulary")
  expect(htmlRecipeIds("x", '<a href="#x"id="y">Y</a>')).toEqual(["y"])
})

test("stops on xlink:href to an id written another way", async () => {
  const { htmlRecipeIds } = await import("./generate-vocabulary")
  expect(() =>
    htmlRecipeIds(
      "x",
      "<svg><use xlink:href='#icon'></use></svg><b id=\"icon\"></b>",
    ),
  ).toThrow(/x\.mdx: the HTML recipe writes xlink:href='#icon'/)
})

test("follows an id in a list across lines or after a tab", async () => {
  const { withTabstops } = await import("./generate-vocabulary")
  const body = withTabstops(
    "x",
    '<input id="code" aria-describedby="code-help\n    code-error">\n<p id="code-help"></p><p id="code-error"></p>\n<label for="a\tcode">C</label>',
  )
  expect(body).toContain('aria-describedby="$2\n    $3"')
  expect(body).toContain('for="a\t$1"')
})

test("follows the ids in itemref, anchor and interestfor", async () => {
  const { withTabstops } = await import("./generate-vocabulary")
  const body = withTabstops(
    "x",
    '<p id="tip"></p><div itemref="tip"></div><div anchor="tip"></div><button interestfor="tip"></button>',
  )
  expect(body).not.toMatch(/="tip"/)
})

test("reads no id in a comment, and leaves data-attr:id alone", async () => {
  const { htmlRecipeIds, withTabstops } = await import("./generate-vocabulary")
  expect(
    htmlRecipeIds("x", '<!-- <input id=codename> -->\n<input id="real">'),
  ).toEqual(["real"])
  expect(withTabstops("x", '<input id="real" data-attr:id="real">')).toContain(
    'data-attr:id="real"',
  )
})

test("stops on two ids that make one live-template variable, or one of IntelliJ's own", async () => {
  const { liveTemplate } = await import("./generate-vocabulary")
  expect(liveTemplate("x", '<p id="a"></p>').variables).toEqual(["a"])
  expect(() =>
    liveTemplate("x", '<p id="code-x"></p><p id="code_x"></p>'),
  ).toThrow(/x\.mdx: .*code-x.*code_x/)
  for (const id of ["END", "SELECTION"])
    expect(() => liveTemplate("x", `<p id="${id}"></p>`)).toThrow(/x\.mdx: /)
})
