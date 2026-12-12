/**
 * What `renderAnatomy()` does with the builder functions it is handed, on a
 * manifest small enough to read. The markup of the real anatomies is held
 * to the pages by `check-anatomy.ts` and to the browsers by the browser
 * tests; here are the rules that need neither.
 *
 * Run with: bun test ./scripts/, or as part of `bun run build`.
 */

import { expect, test } from "bun:test"
import { renderAnatomy, variantsOf } from "../src/anatomy/index.js"
import type { Manifest, ManifestAnatomy } from "../src/vocabulary/types.js"

/** A manifest with one builder function, `box`, and its anatomy. */
const manifestWith = (anatomy: ManifestAnatomy): Manifest => ({
  schemaVersion: 1,
  version: "0.0.0",
  elements: {},
  classes: {},
  builders: [
    { name: "box", options: [], returns: { kind: "attributes" }, anatomy },
  ],
  tokens: {
    spacing: {},
    breakpoints: {},
    containers: {},
    colors: { families: {}, roles: {}, layers: {}, tokens: [] },
    components: {},
  },
})
const from = (source: string): ManifestAnatomy => ({
  holes: {},
  nodes: [{ tag: "div", from: [source] }],
})

test("the attributes come from the builder functions handed in", () => {
  expect(
    renderAnatomy(
      manifestWith(from("box")),
      "box",
      { id: "c1" },
      {
        box: () => ({ class: "lt-box" }),
      },
    ),
  ).toBe('<div class="lt-box"></div>')
})

test("a builder function that is missing is said to be missing among the renderer's own", () => {
  expect(() =>
    renderAnatomy(manifestWith(from("box")), "box", { id: "c1" }, {}),
  ).toThrow("renderAnatomy: its builder functions have no box.")
})

test("with no builder functions handed in, the message does not say any were", () => {
  expect(() =>
    renderAnatomy(manifestWith(from("nowhere")), "box", { id: "c1" }),
  ).toThrow("renderAnatomy: its builder functions have no nowhere.")
})

test("a builder function behind a getter of the set's own is one", () => {
  const builders = {
    get box() {
      return () => ({ class: "lt-box" })
    },
  }
  expect(
    renderAnatomy(manifestWith(from("box")), "box", { id: "c1" }, builders),
  ).toBe('<div class="lt-box"></div>')
})

test("a name every object has is not a builder function", () => {
  for (const name of ["toString", "constructor", "hasOwnProperty"])
    expect(() =>
      renderAnatomy(manifestWith(from(name)), "box", { id: "c1" }, {}),
    ).toThrow(`its builder functions have no ${name}.`)
})

test("a value in the set that is no function is not one either", () => {
  expect(() =>
    renderAnatomy(
      manifestWith(from("states")),
      "box",
      { id: "c1" },
      {
        states: ["default", "invalid"],
      },
    ),
  ).toThrow("its builder functions have no states.")
})

/** A dialog-like box: a header that can go, and a subtitle only with it. */
const withHeader: ManifestAnatomy = {
  holes: {},
  nodes: [
    {
      tag: "div",
      children: [
        { tag: "header", name: "header", optional: true },
        {
          tag: "p",
          name: "subtitle",
          optional: true,
          created: true,
          requires: "header",
        },
      ],
    },
  ],
}
const parts = (anatomy: ManifestAnatomy, given?: Record<string, boolean>) =>
  renderAnatomy(manifestWith(anatomy), "box", { id: "c1", parts: given }, {})

test("a node that requires another is there only with it", () => {
  expect(parts(withHeader)).toBe("<div></div>")
  expect(parts(withHeader, { subtitle: true })).toBe("<div></div>")
  expect(parts(withHeader, { header: true })).toBe(
    "<div><header></header><p></p></div>",
  )
  expect(parts(withHeader, { header: true, subtitle: false })).toBe(
    "<div><header></header></div>",
  )
})

test("the required node is found wherever it stands, also as an alternative of a choice below", () => {
  const deep: ManifestAnatomy = {
    holes: {},
    nodes: [
      {
        tag: "div",
        children: [
          { tag: "p", name: "note", optional: true, requires: "mark" },
          {
            tag: "section",
            children: [
              {
                name: "kind",
                description: "Plain or marked.",
                oneOf: {
                  plain: { tag: "span" },
                  marked: { tag: "mark", name: "mark", optional: true },
                },
              },
            ],
          },
        ],
      },
    ],
  }
  expect(parts(deep, { note: true })).toBe(
    "<div><section><span></span></section></div>",
  )
  expect(parts(deep, { note: true, mark: true })).toBe(
    "<div><p></p><section><span></span></section></div>",
  )
})

test("a node that requires a name no node has is never there", () => {
  const alone: ManifestAnatomy = {
    holes: {},
    nodes: [
      {
        tag: "div",
        children: [
          { tag: "p", name: "note", optional: true, requires: "gone" },
        ],
      },
    ],
  }
  expect(parts(alone, { note: true, gone: true })).toBe("<div></div>")
})

test("with a name used twice, the first node by that name is the one required", () => {
  const twice: ManifestAnatomy = {
    holes: {},
    nodes: [
      {
        tag: "div",
        children: [
          { tag: "p", name: "note", optional: true, requires: "part" },
          // Never there: it requires a name no node has.
          { tag: "b", name: "part", optional: true, requires: "gone" },
          { tag: "i", name: "part", optional: true },
        ],
      },
    ],
  }
  expect(parts(twice, { note: true, part: true })).toBe("<div><i></i></div>")
})

/** A box whose `disabled` option is on exactly when the choice takes `off`. */
const bound: ManifestAnatomy = {
  holes: {},
  options: { disabled: { choice: "state", alternative: "off" } },
  nodes: [
    {
      name: "state",
      description: "On or off.",
      oneOf: {
        on: { tag: "a", from: ["box"] },
        off: { tag: "span", from: ["box"] },
      },
    },
  ],
}
const disabledBox = {
  box: ({ disabled }: { disabled?: boolean }) => ({
    "data-disabled": String(disabled),
  }),
}
const choosing = (choices?: Record<string, string>) =>
  renderAnatomy(manifestWith(bound), "box", { id: "c1", choices }, disabledBox)

test("an option bound to a choice is on exactly when the choice takes the alternative", () => {
  expect(choosing({ state: "off" })).toBe('<span data-disabled="true"></span>')
  expect(choosing({ state: "on" })).toBe('<a data-disabled="false"></a>')
})

test("left out, a choice takes its first alternative, and the bound option follows", () => {
  expect(choosing()).toBe('<a data-disabled="false"></a>')
})

test("an option bound to a choice no node has is off", () => {
  const nowhere: ManifestAnatomy = {
    ...bound,
    options: { disabled: { choice: "gone", alternative: "off" } },
  }
  expect(
    renderAnatomy(manifestWith(nowhere), "box", { id: "c1" }, disabledBox),
  ).toBe('<a data-disabled="false"></a>')
})

/*
 * An attribute that follows an option: required on the control of a field
 * marked as required, from the field's own option or from a setting the
 * designer gives the legend of a group.
 */
const marked: ManifestAnatomy = {
  holes: {},
  nodes: [
    {
      tag: "fieldset",
      children: [
        {
          tag: "legend",
          from: ["legend"],
          name: "legend",
          settings: ["required"],
        },
        { tag: "input", attributes: { required: { when: "legend.required" } } },
        { tag: "input", attributes: { required: { when: "required" } } },
      ],
    },
  ],
}
const markedBuilders = {
  box: () => ({}),
  legend: ({ required }: { required?: string }) => ({
    "data-required": required,
  }),
}
const marking = (instance: Record<string, unknown>) =>
  renderAnatomy(
    manifestWith(marked),
    "box",
    { id: "c1", ...instance },
    markedBuilders,
  )

test("an attribute that follows an option of the anatomy's own builder function is there exactly when the option is on", () => {
  expect(marking({})).toBe(
    "<fieldset><legend></legend><input><input></fieldset>",
  )
  expect(marking({ options: { required: "symbol" } })).toBe(
    "<fieldset><legend></legend><input><input required></fieldset>",
  )
  expect(marking({ options: { required: false } })).toBe(
    "<fieldset><legend></legend><input><input></fieldset>",
  )
})

test("an attribute that follows a node's setting is there exactly when the designer set it", () => {
  expect(marking({ settings: { legend: { required: "text" } } })).toBe(
    '<fieldset><legend data-required="text"></legend><input required><input></fieldset>',
  )
})

test("the variants turn on every option and setting an attribute follows, with a value the option takes", () => {
  const manifest = manifestWith(marked)
  const builders = manifest.builders as Manifest["builders"][number][]
  builders.push({
    name: "legend",
    options: [
      {
        name: "required",
        required: false,
        type: { kind: "values", values: ["symbol", "text"] },
      },
    ],
    returns: { kind: "attributes" },
  } as Manifest["builders"][number])
  manifest.builders[0].options = [
    {
      name: "required",
      required: false,
      type: { kind: "values", values: ["symbol", "text"] },
    },
  ] as Manifest["builders"][number]["options"]
  expect(variantsOf(marked, manifest, "box")).toEqual([
    {},
    { settings: { legend: { required: "symbol" } } },
    { options: { required: "symbol" } },
  ])
})

test("an attribute follows only a value the option has, not any value", () => {
  const manifest = manifestWith(marked)
  const values = {
    name: "required",
    required: false,
    type: { kind: "values", values: ["symbol", "text"] },
  }
  manifest.builders[0].options = [
    values,
  ] as Manifest["builders"][number]["options"]
  ;(manifest.builders as Manifest["builders"][number][]).push({
    name: "legend",
    options: [values],
    returns: { kind: "attributes" },
  } as Manifest["builders"][number])
  const render = (instance: Record<string, unknown>) =>
    renderAnatomy(manifest, "box", { id: "c1", ...instance }, markedBuilders)
  expect(render({ options: { required: "none" } })).toBe(
    "<fieldset><legend></legend><input><input></fieldset>",
  )
  expect(render({ settings: { legend: { required: "none" } } })).toBe(
    '<fieldset><legend data-required="none"></legend><input><input></fieldset>',
  )
  expect(render({ options: { required: "text" } })).toBe(
    "<fieldset><legend></legend><input><input required></fieldset>",
  )
})
