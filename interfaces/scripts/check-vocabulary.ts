/**
 * Checks that the vocabulary and the editor files on disk are what
 * `generate-vocabulary.ts` would write now, and that `metadata.ts` covers
 * every element the package registers and every class in the CSS, with parts
 * that match the markup on the component pages.
 *
 * The type check covers the attributes: a file in `metadata/` writes them as a
 * `Record` over the component's `observedAttributes`, so a missing or extra
 * attribute stops `tsc`. What the type check cannot see is a whole element
 * missing from the list. So `exports` in the package is read here, every
 * module is imported, and every class with `observedAttributes` must have its
 * entry. The list of expected elements comes from the package, not from the
 * metadata, otherwise the guard would only be checking itself.
 *
 * Run with: bun scripts/check-vocabulary.ts, or as part of `bun run build`.
 * Requires `interfaces/dist` to be built.
 *
 * In the build, `generate` has just written the files, so part 1 compares
 * against what was written and finds nothing; it is the CI step that checks
 * nothing is ungenerated that fails a change where the files were not
 * committed. Run on its own, part 1 says whether the files on disk are out of
 * date. Part 2 applies in both cases.
 */

import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { splitOutside } from "./css-text.js"
import {
  classesData,
  files,
  kotlinLiveTemplate,
  ROOT,
} from "./generate-vocabulary"
import { elements } from "./metadata"

const findings: string[] = []

// 0. The rules for the ids find what they are there for. Each was written
// after a mistake, and a rule that stopped matching would let the next one
// through in silence, so they are fed the mistakes every time this runs, and
// must say nothing about markup that is right.
const brokenRules: string[] = []
const expect = (rule: string, found: number, wanted: "some" | "none") => {
  if ((wanted === "some") !== found > 0)
    brokenRules.push(
      `${rule}: ${found} findings, expected ${wanted === "some" ? "at least one" : "none"}`,
    )
}
const throws = (run: () => unknown) => {
  try {
    run()
    return 0
  } catch {
    return 1
  }
}
const recipe = (...lines: string[]) =>
  ["fun FlowContent.example() {", ...lines, "}"].join("\n")
const template = (value: string, variables: string[], fill = "") =>
  `<template name="t" value="${value}">${variables.map((v) => `<variable name="${v}" expression="" defaultValue="${fill}" />`).join("")}</template>`
expect(
  "snippet, right",
  snippetIdFindings("lt-x", '<label for="$1">A</label><input id="$1">').length,
  "none",
)
expect(
  "snippet, data-id beside an id",
  snippetIdFindings("lt-x", '<input id="$1" data-id="7">').length,
  "none",
)
expect(
  "snippet, an id left as text",
  snippetIdFindings("lt-x", '<input id="codename">').length,
  "some",
)
expect(
  "snippet, an id filled in",
  snippetIdFindings(
    "lt-x",
    // biome-ignore lint/suspicious/noTemplateCurlyInString: a VS Code tab stop, not a placeholder
    '<label for="${1:codename}">A</label><input id="$1">',
  ).length,
  "some",
)
expect(
  "snippet, a pointer to nothing",
  snippetIdFindings("lt-x", '<label for="$2">A</label><input id="$1">').length,
  "some",
)
expect(
  "live template, right",
  liveTemplateIdFindings(template("id=&quot;$codename$&quot;", ["codename"]))
    .length,
  "none",
)
expect(
  "live template, an id left as text",
  liveTemplateIdFindings(template("id=&quot;codename&quot;", [])).length,
  "some",
)
expect(
  // An attribute whose name ends in "id" is no id.
  "live template, aria-invalid and data-id beside an id",
  liveTemplateIdFindings(
    template(
      "id=&quot;$codename$&quot; aria-invalid=&quot;false&quot; data-id=&quot;7&quot;",
      ["codename"],
    ),
  ).length,
  "none",
)
expect(
  "live template, an id filled in",
  liveTemplateIdFindings(
    template("id=&quot;$codename$&quot;", ["codename"], "codename"),
  ).length,
  "some",
)
expect(
  "Kotlin template, right",
  kotlinTemplateIdFindings(
    template("id = &quot;$codename$&quot;", ["codename"]),
  ).length,
  "none",
)
expect(
  "Kotlin template, the id as text",
  kotlinTemplateIdFindings(
    template("it.field == &quot;codename&quot;", ["codename"]),
  ).length,
  "some",
)
expect(
  "Kotlin template, the id with - as text",
  kotlinTemplateIdFindings(
    template("&quot;session-title&quot;", ["session_title"]),
  ).length,
  "some",
)
expect(
  "Kotlin template, an id filled in",
  kotlinTemplateIdFindings(
    template("&quot;$codename$&quot;", ["codename"], "codename"),
  ).length,
  "some",
)
const made = kotlinLiveTemplate(
  "example",
  recipe(
    'input { id = "codename"; name = "codename" }',
    'p { +"fixer@relay.example given-codename" }',
  ),
)
expect(
  "Kotlin generator, right",
  kotlinTemplateIdFindings(made).length + (made.includes("$codename$") ? 0 : 1),
  "none",
)
expect(
  "Kotlin generator, # and the id in a text",
  throws(() =>
    kotlinLiveTemplate(
      "example",
      recipe('input { id = "codename" }', 'a { href = "#codename" }'),
    ),
  ),
  "some",
)
expect(
  "Kotlin generator, an id made from the id",
  throws(() =>
    kotlinLiveTemplate(
      "example",
      recipe(
        'input { id = "codename" }',
        'input { attributes["aria-describedby"] = "codename-help" }',
      ),
    ),
  ),
  "some",
)
expect(
  "Kotlin generator, an id that is not a name",
  throws(() =>
    kotlinLiveTemplate("example", recipe('input { id = "code.name" }')),
  ),
  "some",
)
if (brokenRules.length) {
  console.error(brokenRules.map((f) => `  - ${f}`).join("\n"))
  process.exit(1)
}

// 1. The files on disk are up to date. The generator stops on a class with
// no content in `classDocs`, and on a row with no class, and then the message
// is printed here.
let generated: Record<string, string>
try {
  generated = files()
} catch (error) {
  console.error(`  - ${error instanceof Error ? error.message : error}`)
  process.exit(1)
}
for (const [path, expected] of Object.entries(generated)) {
  let actual: string | null = null
  try {
    actual = readFileSync(join(ROOT, path), "utf8")
  } catch {
    // Missing: reported below.
  }
  if (actual === null)
    findings.push(
      `${path} does not exist. Run bun --filter @lo-tek/interfaces vocabulary.`,
    )
  else if (actual !== expected)
    findings.push(
      `${path} is out of date. Run bun --filter @lo-tek/interfaces vocabulary.`,
    )
}

// 2. Every element the package registers has an entry in scripts/metadata/.
type Component = { observedAttributes: readonly string[] }
const pkg = JSON.parse(
  readFileSync(join(ROOT, "interfaces/package.json"), "utf8"),
)
/*
 * Only the modules that export exactly one element count. The main entry
 * point and `/react` export all nine, and there "the first tag" and "the
 * first class" could belong to different components. A `Map` also keeps the
 * same element from being counted twice when it is behind two entry points.
 */
const registered = new Map<string, readonly string[]>()
/** The parts the module exports in `LT_…_PARTS`, for the elements that have them. */
const exportedParts = new Map<string, Record<string, string>>()
/** Every tag any module exports, the main entry point included. */
const allTags = new Set<string>()
for (const target of Object.values(
  pkg.exports as Record<string, string | Record<string, string>>,
)) {
  const js = typeof target === "string" ? target : target.import
  if (typeof js !== "string" || !js.endsWith(".js")) continue
  const module: Record<string, unknown> = await import(
    join(ROOT, "interfaces", js)
  )
  const tags = Object.entries(module)
    .filter(
      ([name, value]) => name.endsWith("_TAG") && typeof value === "string",
    )
    .map(([, value]) => value as string)
  const components = Object.values(module).filter(
    (value): value is Component =>
      typeof value === "function" && "observedAttributes" in value,
  )
  for (const tag of tags) allTags.add(tag)
  if (tags.length !== 1 || components.length !== 1) continue
  registered.set(tags[0], components[0].observedAttributes)
  const parts = Object.entries(module).filter(([name]) =>
    name.endsWith("_PARTS"),
  )
  if (parts.length > 1)
    findings.push(`<${tags[0]}> exports more than one set of parts`)
  if (parts.length === 1)
    exportedParts.set(tags[0], parts[0][1] as Record<string, string>)
}

const documented = new Map(elements.map((e) => [e.tag, e]))
for (const [tag, attributes] of registered) {
  const doc = documented.get(tag)
  if (!doc) {
    findings.push(
      `<${tag}> is registered in the package, but is missing in scripts/metadata/`,
    )
    continue
  }
  const missing = attributes.filter((a) => !(a in doc.attributes))
  const extra = Object.keys(doc.attributes).filter(
    (a) => !attributes.includes(a),
  )
  if (missing.length)
    findings.push(
      `<${tag}> is missing attributes in scripts/metadata/: ${missing}`,
    )
  if (extra.length)
    findings.push(
      `<${tag}> has attributes in scripts/metadata/ that do not exist: ${extra}`,
    )
}
// A tag that only exists in a module with several elements, such as the main
// entry point, would otherwise silently skip both this check and the metadata.
for (const tag of allTags)
  if (!registered.has(tag))
    findings.push(
      `<${tag}> is exported, but not from an entry point with one element`,
    )
for (const tag of documented.keys())
  if (!registered.has(tag))
    findings.push(
      `<${tag}> is in scripts/metadata/, but the package does not register it`,
    )

// 2a. Every part the component exports has a description in scripts/metadata/,
// with the same selector. The type in `parts()` requires it for a component
// in the table; this catches the component that is not in it.
for (const [tag, parts] of exportedParts) {
  const doc = documented.get(tag)?.parts ?? {}
  for (const [name, selector] of Object.entries(parts))
    if (!doc[name])
      findings.push(
        `<${tag}> has the part "${name}", which is missing in scripts/metadata/`,
      )
    else if (doc[name].selector !== selector)
      findings.push(
        `<${tag}> has a different selector for "${name}" in dist than in the source. Build the package.`,
      )
  for (const name of Object.keys(doc))
    if (!(name in parts))
      findings.push(
        `<${tag}> has the part "${name}" in scripts/metadata/, but does not export it`,
      )
}

// 2b. The events in scripts/metadata/ are the ones the component dispatches, no
// more and no fewer. The type check does not see this: the name is only in a
// string, in `new CustomEvent("…")` or in the component's own `emit("…")`.
const sourceOf = (tag: string): string | null => {
  const slug = tag.replace(/^lt-/, "")
  for (const category of ["frame", "standalone"]) {
    try {
      return readFileSync(
        join(ROOT, "interfaces/src/components", category, slug, `${tag}.ts`),
        "utf8",
      )
    } catch {
      // Try the next category.
    }
  }
  return null
}
for (const element of elements) {
  const text = sourceOf(element.tag)
  if (text === null) {
    findings.push(`Could not find the source code of <${element.tag}>`)
    continue
  }
  const dispatched = new Set(
    [...text.matchAll(/(?:new CustomEvent|emit)\(\s*"([a-z-]+)"/g)].map(
      (m) => m[1],
    ),
  )
  const described = new Set(Object.keys(element.events))
  for (const name of dispatched)
    if (!described.has(name))
      findings.push(
        `<${element.tag}> dispatches "${name}", which is missing in scripts/metadata/`,
      )
  for (const name of described)
    if (!dispatched.has(name))
      findings.push(
        `<${element.tag}> has "${name}" in scripts/metadata/, but does not dispatch it`,
      )
}

// 2c. Every part a class has matches the markup on the component page, and
// `partOf` points at a class with a part that matches this one. The
// selectors are relative to the element with the class, as for the elements,
// so each is put after `.the-class` before it is tried. The pages are read as
// text, and what is tried is every `code={…}` and every ```html block, that
// is everything the reader sees. When a part matches nothing there, the page
// does not show the part, or the selector was written for something other
// than what the page shows.
const classes = classesData()
const PAGES = join(ROOT, "documentation/src/content/docs")
const markupByPage = new Map<string, string>()
function pageMarkup(component: string): string {
  const path = [
    join(PAGES, "components", `${component}.mdx`),
    join(PAGES, `${component}.mdx`),
  ].find((p) => existsSync(p))
  if (!path) {
    findings.push(`Found no page for the component "${component}"`)
    return ""
  }
  let markup = markupByPage.get(path)
  if (markup === undefined) {
    const page = readFileSync(path, "utf8")
    markup = [
      ...[...page.matchAll(/code=\{`([\s\S]*?)`\}/g)].map((m) => m[1]),
      ...[...page.matchAll(/```html\n([\s\S]*?)```/g)].map((m) => m[1]),
    ].join("\n")
    markupByPage.set(path, markup)
  }
  return markup
}
/** The alternatives in a selector list, split on commas outside brackets. */
const alternatives = (selector: string) => splitOutside(selector, /,/)
/** The number of matches for a selector in the markup, with Bun's built-in parser. */
async function matches(selector: string, markup: string): Promise<number> {
  let count = 0
  await new HTMLRewriter()
    .on(selector, {
      element() {
        count++
      },
    })
    .transform(new Response(markup))
    .text()
  return count
}
let classParts = 0
for (const [name, info] of Object.entries(classes)) {
  if (info.partOf !== undefined) {
    const parent = classes[info.partOf]
    if (!parent)
      findings.push(`${name} has partOf "${info.partOf}", which is not a class`)
    else if (
      !Object.values(parent.parts ?? {}).some((part) =>
        // The whole name: `.lt-dialog` must not count as `.lt-dialog__title`.
        new RegExp(`\\.${name}(?![\\w-])`).test(part.selector),
      )
    )
      findings.push(
        `${name} has partOf "${info.partOf}", but ${info.partOf} has no part that matches .${name}`,
      )
  }
  if (!info.parts) continue
  const markup = pageMarkup(info.component)
  for (const [part, { selector }] of Object.entries(info.parts)) {
    classParts++
    const absolute = alternatives(selector)
      .map((s) => `.${name} ${s}`)
      .join(", ")
    if ((await matches(absolute, markup)) === 0)
      findings.push(
        `${name}: the part "${part}" (${selector}) does not match the markup on the page for ${info.component}`,
      )
  }
}

// 3. Every snippet shows its element. "Has markup" was not enough: the
// dialog's snippet had a `<dialog>` and no `<lt-dialog>`.
const snippets = JSON.parse(generated["interfaces/snippets.json"]) as Record<
  string,
  { body: string[] }
>
for (const element of elements) {
  const body = snippets[element.tag]?.body ?? []
  if (!body.some((line) => line.includes(`<${element.tag}`)))
    findings.push(
      `The snippet for <${element.tag}> does not contain the element`,
    )
  findings.push(...snippetIdFindings(element.tag, body.join("\n")))
}

// The IntelliJ live templates have the same ids as variables.
const liveTemplates = generated["interfaces/live-templates.xml"] ?? ""
for (const element of elements) {
  if (!liveTemplates.includes(`<template name="${element.tag}"`))
    findings.push(`Live templates are missing <${element.tag}>`)
}
findings.push(...liveTemplateIdFindings(liveTemplates))
// The Kotlin live templates: one per web component with a kotlinx.html tab,
// counted in the pages rather than in the file, and the ids empty there too.
// The pages are read more loosely than the generator reads them, in either
// form and any case, as `RecipesTest` does, so a recipe the generator missed
// is a template that is missing here.
const kotlinTemplates = generated["interfaces/live-templates-kotlin.xml"] ?? ""
const pagesWithKotlin = elements.filter((element) =>
  /<TabItem\b[^>]*kotlin[^>]*>|slot\s*=\s*["']kotlin/i.test(
    readFileSync(
      join(
        ROOT,
        `documentation/src/content/docs/components/${element.slug}.mdx`,
      ),
      "utf8",
    ),
  ),
)
const kotlinCount = [...kotlinTemplates.matchAll(/<template name="/g)].length
if (pagesWithKotlin.length === 0 || kotlinCount !== pagesWithKotlin.length)
  findings.push(
    `${pagesWithKotlin.length} pages have a kotlinx.html tab, and there are ${kotlinCount} Kotlin live templates`,
  )
findings.push(...kotlinTemplateIdFindings(kotlinTemplates))

// 4. Count, last. Both equal to the expected number and greater than zero.
const counted = registered.size
console.log(
  `Checked ${counted} elements in the package against ${documented.size} in metadata.ts, ${exportedParts.size} with parts, ${Object.keys(classes).length} classes with ${classParts} parts, ${Object.keys(snippets).length} snippets and ${Object.keys(generated).length} files`,
)
if (counted === 0)
  findings.push("Found no elements in the package. Is dist built?")
if (exportedParts.size === 0)
  findings.push("Found no parts in the package. Is dist built?")
if (classParts === 0)
  findings.push("No class had parts, so no selector was tried.")

if (findings.length) {
  console.error(findings.map((f) => `  - ${f}`).join("\n"))
  process.exit(1)
}

/**
 * Every id in a snippet is an empty tab stop, and every pointer mirrors one
 * of them: the id is typed once, and `for` and `href` follow it. A tab stop
 * with the id from the recipe filled in gave two equal ids when the snippet
 * was pasted twice on a page.
 */
function snippetIdFindings(tag: string, text: string): string[] {
  const out: string[] = []
  const defined = new Set<string>()
  for (const m of text.matchAll(/(?<![\w-])id="([^"]*)"/g)) {
    const stop = m[1].match(/^\$(\d+)$/)
    if (stop) defined.add(stop[1])
    else
      out.push(
        `The snippet for <${tag}> has id="${m[1]}", which is not an empty tab stop`,
      )
  }
  for (const m of text.matchAll(/(?<!\\)\$\{(\d+):/g))
    out.push(
      `The snippet for <${tag}> fills in tab stop ${m[1]}. The ids are left empty.`,
    )
  for (const m of text.matchAll(/(?<!\\)\$(\d+)\b/g))
    if (!defined.has(m[1]))
      out.push(
        `The snippet for <${tag}> mirrors $${m[1]}, which is not defined`,
      )
  return out
}

/** The ids in the HTML live templates are variables, and left empty. */
function liveTemplateIdFindings(xml: string): string[] {
  const out: string[] = []
  for (const m of xml.matchAll(/(?<![\w-])id=&quot;([^&]*)&quot;/g))
    if (!/^\$[A-Za-z0-9_]+\$$/.test(m[1]))
      out.push(`Live templates have id=&quot;${m[1]}&quot; without a variable`)
  for (const m of xml.matchAll(/defaultValue="([^"]*)"/g))
    if (m[1] !== "")
      out.push(
        `A live template fills in ${m[1]}. The ids are left empty, as in the snippets.`,
      )
  return out
}

/**
 * Every place an id stands in a Kotlin live template is the variable, not
 * only `id = "…"`: a literal left behind, such as `it.field == "fixer"`, no
 * longer matches the id the user typed. And the variables are left empty.
 */
function kotlinTemplateIdFindings(xml: string): string[] {
  const out: string[] = []
  for (const t of xml.matchAll(
    /<template name="([^"]+)" value="([^"]*)"[^>]*>([\s\S]*?)<\/template>/g,
  )) {
    const value = t[2].replace(/&quot;/g, '"')
    for (const v of t[3].matchAll(/<variable name="([^"]+)"/g))
      for (const literal of new Set([v[1], v[1].replace(/_/g, "-")]))
        if (value.includes(`"${literal}"`))
          out.push(
            `The Kotlin live template ${t[1]} has the id "${literal}" as text next to the variable $${v[1]}$`,
          )
  }
  for (const m of xml.matchAll(/defaultValue="([^"]*)"/g))
    if (m[1] !== "")
      out.push(
        `A Kotlin live template fills in ${m[1]}. The ids are left empty.`,
      )
  return out
}
