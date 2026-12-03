/**
 * What the types written from `manifest.schema.json` accept and reject.
 *
 * `tsc` is the judge, in `typecheck:scripts`: every value here must compile,
 * and every line under `@ts-expect-error` must not, or the comment itself is
 * the error. The values are written by hand from what the schema says, so
 * the generator is not asked about its own answer. Nothing runs this file.
 */

import type {
  Manifest,
  ManifestAnatomy,
  ManifestAnatomyNode,
  ManifestAttribute,
  ManifestBuilder,
  ManifestClass,
  ManifestPart,
} from "../src/vocabulary/manifest.js"

// A manifest with only what the schema requires, and with everything it has
// at the top.
const smallest: Manifest = {
  schemaVersion: 1,
  version: "0.0.0",
  elements: {},
  classes: {},
  builders: [],
  tokens: {
    spacing: {},
    breakpoints: {},
    containers: {},
    colors: { families: {}, roles: {}, layers: {}, tokens: [] },
    components: {},
  },
}
const whole: Manifest = {
  ...smallest,
  $schema: "./manifest.schema.json",
  textLanguage: "en",
}

// A consumer may hold a manifest of either version the readers understand.
// Version 2 can say which rulebook a dependency or another name points to.
const newest: Manifest = {
  ...smallest,
  schemaVersion: 2,
  rulebooks: {
    dependencies: [{ dependency: "astro", rulebook: "astro" }],
    aliases: { vue: "bundles" },
  },
}
const pointsNowhere: Manifest = {
  ...smallest,
  // @ts-expect-error a dependency points to a rulebook
  rulebooks: { dependencies: [{ dependency: "astro" }], aliases: {} },
}
// @ts-expect-error schemaVersion is 1 or 2, not any number
const nextVersion: Manifest = { ...smallest, schemaVersion: 3 }
// @ts-expect-error tokens is required
const withoutTokens: Manifest = {
  schemaVersion: 1,
  version: "0.0.0",
  elements: {},
  classes: {},
  builders: [],
}
// @ts-expect-error the manifest has no field by that name
const unknownField: Manifest = { ...smallest, language: "en" }

// A closed list is one of its values.
const part: ManifestPart = {
  selector: "input",
  description: "",
  content: "none",
}
const wrongContent: ManifestPart = {
  selector: "p",
  description: "",
  // @ts-expect-error content is text, free, parts or none
  content: "html",
}
// @ts-expect-error a flag that is there is true, and off is left out
const flagOff: ManifestPart = { ...part, optional: false }

// A oneOf is one of its alternatives.
const flag: ManifestAttribute = { type: "flag" }
const values: ManifestAttribute = { type: "values", values: ["a"] }
// @ts-expect-error a closed list has its values
const valuesWithout: ManifestAttribute = { type: "values" }

// A class attribute is a list of values or a flag.
const box: ManifestClass = {
  component: "box",
  title: "Box",
  description: "",
  link: "",
  content: "free",
  attributes: {
    "data-variant": { values: ["filled"], default: "filled" },
    "data-interactive": { flag: true, description: "Reacts to hover." },
  },
  tags: [{ tag: "div" }, { tag: "input", attributes: { type: ["text"] } }],
}
// @ts-expect-error neither a list of values nor a flag
const neither: ManifestClass = { ...box, attributes: { "data-x": {} } }

// A tag is one, or a list to choose from, and null removes an attribute in a
// table.
const node: ManifestAnatomyNode = {
  tag: ["h2", "h3"],
  from: ["card.title"],
  attributes: { id: { hole: "titleId" }, role: "heading" },
  children: [{ hole: "title" }, { tag: "span" }],
}
// @ts-expect-error a tag is text
const numberedTag: ManifestAnatomyNode = { tag: 2 }
const builder: ManifestBuilder = {
  name: "box",
  options: [{ name: "variant", required: false, type: { kind: "flag" } }],
  returns: { kind: "list", of: { kind: "attributes" } },
  table: {
    kind: "attributes",
    table: {
      base: { class: "lt-box" },
      options: { variant: { cases: { true: { "data-variant": null } } } },
    },
  },
}
// An option that is an id which must be the same on every render says so,
// and one that is not says nothing.
const withStableId: ManifestBuilder = {
  ...builder,
  options: [
    { name: "id", required: true, type: { kind: "text" }, stableId: true },
  ],
}
const notStable: ManifestBuilder = {
  ...builder,
  options: [
    // @ts-expect-error a flag that is there is true, and off is left out
    { name: "id", required: true, type: { kind: "text" }, stableId: false },
  ],
}
const optionWithout: ManifestBuilder = {
  ...builder,
  // @ts-expect-error an option says whether it is required
  options: [{ name: "variant", type: { kind: "flag" } }],
}

// An anatomy has exactly one root.
const anatomy: ManifestAnatomy = { holes: {}, nodes: [node] }
// @ts-expect-error two roots
const twoRoots: ManifestAnatomy = { holes: {}, nodes: [node, node] }
// @ts-expect-error no root
const noRoot: ManifestAnatomy = { holes: {}, nodes: [] }

export const accepted = [
  smallest,
  whole,
  part,
  flag,
  values,
  box,
  node,
  builder,
  anatomy,
  newest,
  withStableId,
]
export const rejected = [
  nextVersion,
  pointsNowhere,
  notStable,
  withoutTokens,
  unknownField,
  wrongContent,
  flagOff,
  valuesWithout,
  neither,
  numberedTag,
  optionWithout,
  twoRoots,
  noRoot,
]
