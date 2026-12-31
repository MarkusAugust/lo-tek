/**
 * The rules the manifest is written by, each with an input small enough to
 * read: a builder function or two, a class, an anatomy. Every test calls
 * `files()`, which is what the generator writes and `check-manifest.ts`
 * compares, and reads the answer from the manifest it gives.
 *
 * Run with: bun test scripts, or as part of `bun run build`.
 */

import { expect, test } from "bun:test"
import type { ClassInfo, ManifestAnatomy } from "../src/vocabulary/types.js"
import { NAMES } from "./generate-agent"
import { files, type Input } from "./generate-manifest"

type Builder = Input["builders"][number]

const builder = (name: string, more: Partial<Builder> = {}): Builder => ({
  name,
  description: "",
  options: [],
  returns: { kind: "attributes" },
  ...more,
})

const classInfo = (more: Partial<ClassInfo> = {}): ClassInfo => ({
  component: "box",
  title: "Box",
  description: "A box.",
  link: "https://example.test/box/",
  content: "free",
  attributes: {},
  ...more,
})

/**
 * An input with one class, `lt-box`, and nothing else. Every component
 * folder handed in is described, unless the test says otherwise.
 */
const input = (more: Partial<Input> = {}): Input => ({
  described: (more.components ?? []).map((folder) => folder.name),
  listed:
    more.described ?? (more.components ?? []).map((folder) => folder.name),
  version: "0.0.0",
  textLanguage: "en",
  elements: {},
  classes: { "lt-box": classInfo() },
  builders: [],
  lt: {},
  parts: {},
  anatomies: {},
  tokens: {
    css: {},
    colors: {},
    breakpoints: {},
    containers: {},
    families: {},
    roles: {},
    layers: {},
  },
  components: [],
  agent: [],
  ...more,
})

const manifestOf = (given: Input) =>
  JSON.parse(files(given)["manifest/manifest.json"])

test("the manifest is written with schemaVersion 2", () => {
  expect(manifestOf(input()).schemaVersion).toBe(2)
})

/** A `box` whose anatomy is one tag around a hole that takes other elements. */
const boxIn = (tag: string): Input => {
  const anatomy: ManifestAnatomy = {
    holes: {
      body: { description: "What it holds.", content: "free", example: "" },
    },
    nodes: [{ tag, from: ["box"], children: [{ hole: "body" }] }],
  }
  return input({
    builders: [builder("box")],
    lt: { box: () => ({ class: "lt-box" }) },
    anatomies: { box: anatomy },
  })
}

test("a hole inside a form forbids another form, and says why", () => {
  const { forbids } = manifestOf(boxIn("form")).builders[0].anatomy.holes.body
  expect(forbids).toEqual([
    {
      tags: ["form"],
      why: "A form cannot be inside another form: the browser drops the inner <form>.",
    },
  ])
})

test("a form further out than the nearest element forbids a form too", () => {
  const given = boxIn("form")
  const [form] = given.anatomies.box.nodes
  if (!("tag" in form)) throw new Error("the box is a node")
  const inner = { tag: "div", children: form.children }
  const { forbids } = manifestOf({
    ...given,
    anatomies: {
      box: { ...given.anatomies.box, nodes: [{ ...form, children: [inner] }] },
    },
  }).builders[0].anatomy.holes.body
  expect(forbids?.map((f: { tags: string[] }) => f.tags)).toEqual([["form"]])
})

test("a hole inside a div forbids nothing", () => {
  const { body } = manifestOf(boxIn("div")).builders[0].anatomy.holes
  expect("forbids" in body).toBe(false)
})

test("a hole for other elements inside a button stops the build", () => {
  expect(() => files(boxIn("button"))).toThrow(
    "box.body takes other elements inside <button>",
  )
})

/** A builder function that writes `data-variant` on `lt-box` from its `variant`. */
const variantBuilder = (name: string, description: string): Builder =>
  builder(name, {
    options: [
      {
        name: "variant",
        required: false,
        type: { kind: "values", values: ["filled"] },
        description,
      },
    ],
  })
const writesVariant = ({ variant }: { variant?: string }) => ({
  class: "lt-box",
  ...(variant ? { "data-variant": variant } : {}),
})
const boxWithVariant = classInfo({
  attributes: { "data-variant": { values: ["filled"] } },
})

test("a class attribute is described by the option that writes it, the first builder function in the list winning", () => {
  const manifest = manifestOf(
    input({
      classes: { "lt-box": boxWithVariant },
      builders: [
        variantBuilder("alpha", "Alpha's words."),
        variantBuilder("beta", "Beta's words."),
      ],
      lt: { alpha: writesVariant, beta: writesVariant },
    }),
  )
  expect(manifest.classes["lt-box"].attributes["data-variant"]).toEqual({
    values: ["filled"],
    description: "Alpha's words.",
  })
})

test("a flag has no list of values in the manifest", () => {
  const manifest = manifestOf(
    input({
      classes: {
        "lt-box": classInfo({
          attributes: { "data-interactive": { values: [], flag: true } },
        }),
      },
    }),
  )
  expect(manifest.classes["lt-box"].attributes["data-interactive"]).toEqual({
    flag: true,
  })
})

test("options that each add fixed attributes give a table another language can build from", () => {
  const [alpha] = manifestOf(
    input({
      classes: { "lt-box": boxWithVariant },
      builders: [variantBuilder("alpha", "")],
      lt: { alpha: writesVariant },
    }),
  ).builders
  expect(alpha.table).toEqual({
    kind: "attributes",
    table: {
      base: { class: "lt-box" },
      options: { variant: { cases: { filled: { "data-variant": "filled" } } } },
    },
  })
})

test("two required texts are told apart in the table", () => {
  const text = (name: string): Builder["options"][number] => ({
    name,
    required: true,
    type: { kind: "text" },
    description: "",
  })
  const [alpha] = manifestOf(
    input({
      builders: [builder("alpha", { options: [text("id"), text("label")] })],
      lt: {
        alpha: ({ id, label }: { id: string; label: string }) => ({
          class: "lt-box",
          id,
          "aria-label": label,
        }),
      },
    }),
  ).builders
  expect(alpha.table?.table.base).toEqual({
    class: "lt-box",
    id: "{id}",
    "aria-label": "{label}",
  })
})

test("a default that the comment on the option does not name stops the build", () => {
  const filledAnyway = () => ({ class: "lt-box", "data-variant": "filled" })
  expect(() =>
    files(
      input({
        builders: [variantBuilder("alpha", "How it looks.")],
        lt: { alpha: filledAnyway },
      }),
    ),
  ).toThrow('End the comment with "Default: `filled`."')
})

test("a builder function with no page stops the build", () => {
  expect(() =>
    files(
      input({
        builders: [builder("orphan")],
        lt: { orphan: () => ({ class: "lt-nowhere" }) },
      }),
    ),
  ).toThrow("lt.orphan has no page")
})

test("a set that BUILDER_PARTS does not list stops the build", () => {
  const pair = builder("pair", {
    returns: {
      kind: "group",
      fields: { host: { kind: "attributes" }, title: { kind: "attributes" } },
    },
  })
  expect(() =>
    files(
      input({
        builders: [pair],
        lt: {
          pair: () => ({ host: { class: "lt-box" }, title: { class: "" } }),
        },
        parts: { pair: { host: null } },
      }),
    ),
  ).toThrow("Missing: title.")
})

/** A component folder with one stylesheet and one source file. */
const folder = (name: string, css: string, source = "") => ({
  category: "css",
  name,
  files: [`${name}.css`, `${name}.ts`],
  sources: { [`${name}.css`]: css, [`${name}.ts`]: source },
})

test("a component variable belongs to the component its name starts with, with the first fallback in its own stylesheet", () => {
  const { components } = manifestOf(
    input({
      components: [
        folder(
          "fieldset",
          ".a { gap: var(--lt-fieldset-gap, calc(1px + var(--x))); content: var(--lt-label-mark, '*'); }",
        ),
        folder(
          "label",
          ".b { content: var(--lt-label-mark, '+'); } .c { content: var(--lt-label-mark, '-'); }",
        ),
      ],
    }),
  ).tokens
  expect(components).toEqual({
    fieldset: { "--lt-fieldset-gap": "calc(1px + var(--x))" },
    label: { "--lt-label-mark": "'+'" },
  })
})

test("a variable the component sets itself is not one the consumer overrides", () => {
  const { components } = manifestOf(
    input({
      components: [
        folder(
          "popover",
          ".p { top: var(--lt-popover-top, 0); gap: var(--lt-popover-gap, 4px); }",
          'panel.style.setProperty("--lt-popover-top", "1px")',
        ),
      ],
    }),
  ).tokens
  expect(components).toEqual({ popover: { "--lt-popover-gap": "4px" } })
})

test("a variable written through a helper of the component's own is not one the consumer overrides", () => {
  const css =
    ".p { top: var(--lt-popover-top, 0); gap: var(--lt-popover-gap, 4px); }"
  // The name reaches `setProperty` through the helper, and is written once
  // more where the helper is called: that is where it is read.
  for (const source of [
    'inline(panel).setProperty("--lt-popover-top", "1px")',
    'const differs = (n) => true; if (differs("--lt-popover-top", v)) panel.style.setProperty("--lt-popover-top", v)',
  ]) {
    const { components } = manifestOf(
      input({ components: [folder("popover", css, source)] }),
    ).tokens
    expect(components).toEqual({ popover: { "--lt-popover-gap": "4px" } })
  }
})

test("a variable named in the source of a component and not written with setProperty stops the build", () => {
  const css =
    ".p { top: var(--lt-popover-top, 0); gap: var(--lt-popover-gap, 4px); }"
  // A helper by another name: the generator cannot tell a write from a read.
  expect(() =>
    files(
      input({
        components: [
          folder(
            "popover",
            css,
            'const put = (e, n, v) => e.style.setProperty(n, v)\nput(panel, "--lt-popover-top", "1px")',
          ),
        ],
      }),
    ),
  ).toThrow(
    'popover.ts names --lt-popover-top in put(panel, "--lt-popover-top", "1px"), but never writes it with setProperty("--lt-popover-top", …) or reads it with getPropertyValue("--lt-popover-top")',
  )
  // A name put together: the generator cannot say which variable it is.
  expect(() =>
    files(
      input({
        components: [
          folder(
            "popover",
            css,
            "panel.style.setProperty('--lt-popover-' + edge, '1px')",
          ),
        ],
      }),
    ),
  ).toThrow("popover.ts puts a variable's name together in '--lt-popover-'")
})

test("a name added together from strings is read as the name it makes", () => {
  const css =
    ".p { top: var(--lt-popover-top, 0); gap: var(--lt-popover-gap, 4px); }"
  for (const source of [
    'panel.style.setProperty("--" + "lt-popover-top", "1px")',
    'const name = "--lt-popover-" + "top"\npanel.style.setProperty(name, "1px")',
    'const edge = "top"\npanel.style.setProperty("--lt-popover-" + edge, "1px")',
  ]) {
    const { components } = manifestOf(
      input({ components: [folder("popover", css, source)] }),
    ).tokens
    expect(components).toEqual({ popover: { "--lt-popover-gap": "4px" } })
  }
  // Added together and handed to a helper by another name: not a write.
  expect(() =>
    files(
      input({
        components: [
          folder(
            "popover",
            css,
            'const put = (n) => panel.style.setProperty(n, "1px")\nput("--" + "lt-popover-top")',
          ),
        ],
      }),
    ),
  ).toThrow("popover.ts names --lt-popover-top in put(")
})

test("a call that writes or reads a variable by a name only known when it runs stops the build", () => {
  for (const call of [
    "panel.style.setProperty(this.edge, '1px')",
    "panel.style.setProperty(edge.toLowerCase(), '1px')",
    "panel.style.removeProperty('--' + edge)",
    "const name = prefix + 'top'\npanel.style.getPropertyValue(name)",
  ])
    expect(() =>
      files(
        input({
          components: [
            folder("popover", ".p { gap: var(--lt-popover-gap, 4px); }", call),
          ],
        }),
      ),
    ).toThrow("popover.ts puts a variable's name together in")
  // The message names the constant that is put together, and not a call
  // that only reads a name by the same text: the helper's own parameter.
  for (const [source, named] of [
    [
      'function put(name, value) { panel.style.setProperty(name, value) }\nconst name = ["--", "lt-popover-top"].join("")\nput(name, "1px")',
      'together in name = ["--", "lt-popover-top"].join("")',
    ],
    [
      'const name = prefix + "top"\npanel.style.getPropertyValue(name)',
      'together in name = prefix + "top"',
    ],
  ])
    expect(() =>
      files(
        input({
          components: [
            folder(
              "popover",
              ".p { gap: var(--lt-popover-gap, 4px); }",
              source,
            ),
          ],
        }),
      ),
    ).toThrow(named)
  // A name passed on, as a helper's parameter, is read where it is written.
  const { components } = manifestOf(
    input({
      components: [
        folder(
          "popover",
          ".p { top: var(--lt-popover-top, 0); }",
          'function setProperty(name, value) { panel.style.setProperty(name, value) }\nsetProperty("--lt-popover-top", "1px")',
        ),
      ],
    }),
  ).tokens
  expect(components).toEqual({})
})

test("a variable the component only reads, or names in a comment, is still the consumer's", () => {
  const { components } = manifestOf(
    input({
      components: [
        folder(
          "popover",
          ".p { gap: var(--lt-popover-gap, 4px); }",
          'const gap = style.getPropertyValue("--lt-popover-gap")\n// setProperty("--lt-popover-gap", x) was tried',
        ),
      ],
    }),
  ).tokens
  expect(components).toEqual({ popover: { "--lt-popover-gap": "4px" } })
})

test("a token read with a fallback is not a component variable", () => {
  const { components } = manifestOf(
    input({
      tokens: { ...input().tokens, css: { "--lt-spacing-2": "8px" } },
      components: [folder("box", ".b { gap: var(--lt-spacing-2, 8px); }")],
    }),
  ).tokens
  expect(components).toEqual({})
})

test("an anatomy is rendered with the builder functions of the input, not the package's own", () => {
  const anatomy: ManifestAnatomy = {
    holes: { body: { description: "What it holds.", content: "text" } },
    nodes: [{ tag: "div", from: ["box"], children: [{ hole: "body" }] }],
  }
  const { cases } = JSON.parse(
    files(
      input({
        builders: [builder("box")],
        lt: { box: () => ({ class: "lt-box", "data-from": "the input" }) },
        anatomies: { box: anatomy },
      }),
    )["manifest/anatomy-cases.json"],
  )
  expect(cases[0].expected).toBe(
    '<div class="lt-box" data-from="the input"></div>',
  )
})

test("a node that can be several tags and requires another part gets its tag cases with that part on", () => {
  const anatomy: ManifestAnatomy = {
    holes: {},
    nodes: [
      {
        tag: "div",
        from: ["box"],
        children: [
          { tag: "header", name: "header", optional: true },
          {
            tag: ["h2", "h3"],
            name: "title",
            optional: true,
            requires: "header",
          },
        ],
      },
    ],
  }
  const { cases } = JSON.parse(
    files(
      input({
        builders: [builder("box")],
        lt: { box: () => ({ class: "lt-box" }) },
        anatomies: { box: anatomy },
      }),
    )["manifest/anatomy-cases.json"],
  )
  const asH3 = cases.find(
    (c: { instance: { tags?: Record<string, string> } }) =>
      c.instance.tags?.title === "h3",
  )
  expect(asH3.instance.parts).toEqual({ title: true, header: true })
  expect(asH3.expected).toBe(
    '<div class="lt-box"><header></header><h3></h3></div>',
  )
})

/** An input with the element `<lt-NAME>` and its folder, with one source file. */
const withSource = (name: string, source: string): Input =>
  input({
    elements: { [`lt-${name}`]: { link: "", attributes: {} } },
    components: [{ ...folder(name, "", source), category: "frame" }],
  })

test("the ids a component creates itself are on its element, by their prefix", () => {
  const { elements } = manifestOf(
    withSource("dialog", 'this.titleId ??= uniqueId("lt-dialog-title")'),
  )
  expect(elements["lt-dialog"].generatedIds).toEqual(["lt-dialog-title"])
})

test("an id the component remembers for a node counts too, each prefix once and in order", () => {
  const { elements } = manifestOf(
    withSource(
      "suggestion",
      `setAttr(
        option,
        "id",
        rememberedId(this.ids, option, "lt-suggestion-option"),
      )
      setAttr(list, "id", rememberedId(this.ids, list, "lt-suggestion-list"))
      this.other = rememberedId(
        this.ids,
        other,
        "lt-suggestion-list",
      )`,
    ),
  )
  expect(elements["lt-suggestion"].generatedIds).toEqual([
    "lt-suggestion-list",
    "lt-suggestion-option",
  ])
})

test("an element that creates no id says nothing about ids", () => {
  const { elements } = manifestOf(withSource("term", "const x = 1"))
  expect("generatedIds" in elements["lt-term"]).toBe(false)
})

test("an id made from something other than a written-out prefix stops the build", () => {
  expect(() =>
    files(withSource("tabs", "const id = uniqueId('lt-tabs-' + kind)")),
  ).toThrow(
    "tabs.ts: uniqueId('lt-tabs-' + kind) does not write its prefix out, so the manifest cannot say which ids <lt-tabs> creates.",
  )
  expect(() =>
    files(withSource("tabs", "rememberedId(this.ids, tab, PREFIX)")),
  ).toThrow("rememberedId(this.ids, tab, PREFIX) does not write its prefix out")
})

test("an id created in a folder that has no element stops the build", () => {
  expect(() =>
    files(
      input({
        components: [
          folder("card", "", 'const id = uniqueId("lt-card-title")'),
        ],
      }),
    ),
  ).toThrow(
    "card.ts creates the id lt-card-title, and there is no <lt-card> to put it on.",
  )
})

test("a call in a comment creates no id, and a comment in a call does not hide its prefix", () => {
  const { elements } = manifestOf(
    withSource(
      "dialog",
      `/** Like uniqueId(), but kept: see rememberedId(memory, node, prefix). */
      // this.old = uniqueId("lt-dialog-old")
      this.titleId ??= uniqueId(
        "lt-dialog-title", // the title
      )
      const url = "https://example.test/uniqueId(x)"`,
    ),
  )
  expect(elements["lt-dialog"].generatedIds).toEqual(["lt-dialog-title"])
})

test("a helper imported under another name stops the build", () => {
  expect(() =>
    files(
      withSource(
        "dialog",
        'import { uniqueId as uid } from "../../host-element.js"\nuid("lt-dialog-body")',
      ),
    ),
  ).toThrow(
    "dialog.ts imports uniqueId under another name, so the manifest cannot find the ids <lt-dialog> creates.",
  )
})

test("a component folder with no file in scripts/metadata/ stops the build", () => {
  expect(() =>
    files(input({ components: [folder("card", "")], described: [] })),
  ).toThrow(
    "src/components/css/card has no file in scripts/metadata/. Write card.ts there, and list it in metadata.ts.",
  )
})

test("a file in scripts/metadata/ with no component folder stops the build", () => {
  expect(() => files(input({ described: ["card"] }))).toThrow(
    "scripts/metadata/card.ts describes a component, and no folder in src/components/ has that name.",
  )
})

test("a helper used as anything but a call by its own name stops the build", () => {
  for (const source of [
    'import * as host from "../../host-element.js"\nhost.uniqueId("lt-dialog-body")',
    'const uid = uniqueId\nuid("lt-dialog-body")',
    '["lt-dialog-body"].map(uniqueId)',
    '(rememberedId as Remember)(ids, node, "lt-dialog-body")',
  ])
    expect(() => files(withSource("dialog", source))).toThrow("dialog.ts uses ")
})

test("an empty prefix stops the build", () => {
  expect(() => files(withSource("dialog", 'uniqueId("")'))).toThrow(
    'dialog.ts: uniqueId("") does not write its prefix out',
  )
})

test("a file in scripts/metadata/ that metadata.ts does not list stops the build", () => {
  expect(() =>
    files(
      input({
        components: [folder("card", "")],
        described: ["card"],
        listed: [],
      }),
    ),
  ).toThrow(
    "scripts/metadata/card.ts is not listed in metadata.ts, so nothing reads it.",
  )
})

/*
 * What schema version 2 added, in the manifest of the package itself: the
 * expected rows are written out here, from what the command line and the
 * editor each held as a list of their own before the manifest had them.
 */
type Option = { name: string; type: { kind: string }; stableId?: unknown }
type Written = {
  rulebooks?: {
    dependencies: { dependency: string; rulebook: string }[]
    aliases: Record<string, string>
  }
  builders: {
    name: string
    options: Option[]
    returns: { kind: string; fields?: Record<string, unknown> }
  }[]
}
const ofThePackage = (): Written =>
  JSON.parse(files()["manifest/manifest.json"])

test("the manifest says which dependency points to which rulebook, in the order they are read", () => {
  const { rulebooks } = ofThePackage()
  // Astro first, since an Astro app with React islands has both, and
  // `vite` last.
  expect(rulebooks?.dependencies).toEqual([
    { dependency: "astro", rulebook: "astro" },
    { dependency: "react", rulebook: "react" },
    { dependency: "vue", rulebook: "bundles" },
    { dependency: "svelte", rulebook: "bundles" },
    { dependency: "solid-js", rulebook: "bundles" },
    { dependency: "lit", rulebook: "bundles" },
    { dependency: "@starfederation/datastar-sdk", rulebook: "datastar" },
    { dependency: "vite", rulebook: "bundles" },
  ])
  // `toEqual` does not see the order of the keys, and the aliases are
  // listed in it when a name is refused.
  expect(Object.entries(rulebooks?.aliases ?? {})).toEqual([
    ["vue", "bundles"],
    ["svelte", "bundles"],
    ["solid", "bundles"],
    ["solid-js", "bundles"],
    ["lit", "bundles"],
    ["vite", "bundles"],
  ])
})

test("every rulebook the manifest points to is one the package has", () => {
  const { rulebooks } = ofThePackage()
  const pointedTo = [
    ...(rulebooks?.dependencies ?? []).map((row) => row.rulebook),
    ...Object.values(rulebooks?.aliases ?? {}),
  ]
  expect(pointedTo.length).toBeGreaterThan(0)
  expect(pointedTo.filter((name) => !NAMES.includes(name))).toEqual([])
  // An alias is another name for a rulebook, never the name of one.
  expect(
    Object.keys(rulebooks?.aliases ?? {}).filter((a) => NAMES.includes(a)),
  ).toEqual([])
})

test("an option that is an id which must be the same on every render says so, and no other option does", () => {
  const marked = ofThePackage()
    .builders.flatMap((builder) =>
      builder.options
        .filter((option) => "stableId" in option)
        .map((option) => `${builder.name}.${option.name}`),
    )
    .sort()
  expect(marked).toEqual(
    [
      "dialog.titleId",
      "errorSummary.id",
      "errorSummary.titleId",
      "field.id",
      "field.helpId",
      "field.errorId",
      "field.warningId",
      "navigation.id",
      "popover.id",
      "sessionTimeout.titleId",
      "sessionTimeout.descriptionId",
      "suggestion.id",
      "suggestion.helpId",
      "suggestion.errorId",
      "suggestion.warningId",
      "suggestion.keys",
      "tabs.id",
      "tabs.keys",
      "term.id",
    ].sort(),
  )
  // Only `true` is written: an option that is no id says nothing.
  for (const builder of ofThePackage().builders)
    for (const option of builder.options)
      if ("stableId" in option) expect(option.stableId).toBe(true)
})

test("the builder functions with a flag for an error and a part for its text are field and suggestion", () => {
  // The editor warns about an error text nothing shows from exactly these.
  // A third one shows up here.
  const withErrorText = ofThePackage()
    .builders.filter(
      (builder) =>
        builder.options.some(
          (option) => option.name === "error" && option.type.kind === "flag",
        ) &&
        builder.returns.kind === "group" &&
        "error" in (builder.returns.fields ?? {}),
    )
    .map((builder) => builder.name)
  expect(withErrorText).toEqual(["field", "suggestion"])
})

test("an id option meets the flag it belongs to in the build cases, also with invalid where there is one", () => {
  /*
   * A builder with a flag `x` and an id `xId` writes that id in
   * `aria-describedby` only when the flag is on, and an error text only
   * when the field is invalid too. Kotlin compares its builders with these
   * cases, so a pair that never meets is a piece of the wiring nobody
   * compares. Drawn at random, they meet by chance.
   */
  const { cases } = JSON.parse(files()["manifest/build-cases.json"]) as {
    cases: { builder: string; options: Record<string, unknown> }[]
  }
  const missing: string[] = []
  let pairs = 0
  for (const builder of ofThePackage().builders) {
    const flags = new Set(
      builder.options
        .filter((option) => option.type.kind === "flag")
        .map((option) => option.name),
    )
    const mine = cases.filter((c) => c.builder === builder.name)
    for (const option of builder.options) {
      const flag = /^(.+)Id$/.exec(option.name)?.[1]
      if (!flag || !flags.has(flag)) continue
      pairs++
      const met = (invalid: boolean) =>
        mine.some(
          (c) =>
            c.options[flag] === true &&
            typeof c.options[option.name] === "string" &&
            (c.options[option.name] as string).trim() !== "" &&
            (!invalid || c.options.invalid === true),
        )
      if (!met(false))
        missing.push(`${builder.name}: ${flag} with ${option.name}`)
      if (flags.has("invalid") && !met(true))
        missing.push(`${builder.name}: ${flag} with ${option.name} and invalid`)
    }
  }
  // The rule had something to hold: help, error and warning in field and suggestion.
  expect(pairs).toBeGreaterThanOrEqual(6)
  expect(missing).toEqual([])
})

test("an anatomy whose when names no option, or no setting of a node it has, stops the build", () => {
  const option = (name: string): Builder["options"][number] => ({
    name,
    required: false,
    type: { kind: "values", values: ["symbol", "text"] },
    description: "",
  })
  const anatomyWith = (when: string, onNode = false): ManifestAnatomy => ({
    holes: {},
    nodes: [
      {
        tag: "fieldset",
        from: ["box"],
        ...(onNode ? { when } : {}),
        children: [
          { tag: "legend", name: "legend", settings: ["required"] },
          onNode
            ? { tag: "input" }
            : { tag: "input", attributes: { required: { when } } },
        ],
      },
    ],
  })
  const run = (anatomy: ManifestAnatomy) =>
    files(
      input({
        builders: [builder("box", { options: [option("required")] })],
        lt: {
          box: ({ required }: { required?: string }) => ({
            class: "lt-box",
            "data-required": required,
          }),
        },
        anatomies: { box: anatomy },
      }),
    )
  expect(() => run(anatomyWith("required"))).not.toThrow()
  expect(() => run(anatomyWith("legend.required"))).not.toThrow()
  expect(() => run(anatomyWith("requird"))).toThrow(
    "lt.box: the attribute required follows requird, and lt.box has no such option.",
  )
  expect(() => run(anatomyWith("legnd.required"))).toThrow(
    "lt.box: the attribute required follows legnd.required, and the anatomy has no node named legnd.",
  )
  expect(() => run(anatomyWith("legend.optional"))).toThrow(
    "lt.box: the attribute required follows legend.optional, and the node legend has no setting optional.",
  )
  expect(() => run(anatomyWith("helpp", true))).toThrow(
    "lt.box: a node is there when helpp, and lt.box has no such option.",
  )
})

/*
 * An id with whitespace throws, so a combination of options that has one
 * tests only the message. When "a b" was among the values drawn for the
 * combinations, the field's combinations that return markup fell from 240 to
 * 77, and those are what hold `Lt.field` in Kotlin to TypeScript. An id with
 * whitespace is tried alone, and the combinations are drawn without it.
 */
test("the combinations of the build cases are drawn without an id that throws", async () => {
  const { readFileSync } = await import("node:fs")
  const read = (file: string) =>
    JSON.parse(
      readFileSync(new URL(`../manifest/${file}`, import.meta.url), "utf8"),
    )
  const cases: {
    builder: string
    options: Record<string, unknown>
    throws?: string
  }[] = read("build-cases.json").cases
  const builders: {
    name: string
    options: {
      name: string
      required: boolean
      stableId?: true
      type: { kind: string }
    }[]
  }[] = read("manifest.json").builders
  const combined: string[] = []
  for (const b of builders) {
    const ids = b.options.filter((o) => o.stableId && o.type.kind === "text")
    const required = b.options.filter((o) => o.required).length
    for (const t of cases.filter((t) => t.builder === b.name)) {
      const spaced = ids.some(
        (o) =>
          typeof t.options[o.name] === "string" &&
          /[ \t\n\f\r]/.test((t.options[o.name] as string).trim()),
      )
      const alone = Object.keys(t.options).length <= required + 1
      if (spaced && !alone)
        combined.push(`${b.name}(${JSON.stringify(t.options)})`)
    }
  }
  expect(combined.slice(0, 5)).toEqual([])
  // What they returned before an id with whitespace threw, at the least.
  const returning = (name: string) =>
    cases.filter((t) => t.builder === name && t.throws === undefined).length
  expect(returning("field")).toBeGreaterThanOrEqual(295)
  expect(returning("suggestion")).toBeGreaterThanOrEqual(162)
})

/*
 * The options of a builder function are in the order of the source. The
 * order came from the checker, which made `Omit<FieldOptions, "id">` give
 * the suggestion `invalid, error, disabled, …`, so `Lt.suggestion("b", true)`
 * set `warning` where `Lt.field("b", true)` sets `help`.
 */
test("the suggestion takes the options it shares with the field in the field's order", async () => {
  const { readFileSync } = await import("node:fs")
  const manifest = JSON.parse(
    readFileSync(new URL("../manifest/manifest.json", import.meta.url), "utf8"),
  )
  // In the order of a call: the required options first, as `GenerateApi.kt`
  // writes the parameters of `Lt`.
  const names = (builder: string): string[] =>
    manifest.builders
      .find((b: { name: string }) => b.name === builder)
      .options.map((o: { name: string; required: boolean }, i: number) => ({
        ...o,
        i,
      }))
      .sort(
        (
          a: { required: boolean; i: number },
          b: { required: boolean; i: number },
        ) => Number(b.required) - Number(a.required) || a.i - b.i,
      )
      .map((o: { name: string }) => o.name)
  const field = names("field")
  const shared = names("suggestion").filter((n: string) => field.includes(n))
  expect(shared).toEqual(field)
})
