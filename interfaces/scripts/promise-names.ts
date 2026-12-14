/**
 * The lists of the promise check, where there is nothing to compile: the
 * names in the manifest, the CSS and the pages (`released/names.json`).
 *
 * A consumer's markup and stylesheets name these, and no compiler reads
 * them: a class in a Go template, `data-variant="ghost"` in a Kotlin page, a
 * `--lt-*` variable set in the consumer's own CSS, a layer in its `@layer`
 * statement. What was released and is gone is breaking, and so is a default
 * that changed, since markup that relied on it then looks different. What is
 * new is not.
 *
 * The anatomies (`anatomy` and `table` in the manifest) are left out: they
 * are outside the promise. A variable is the manifest's or a page's to name;
 * a name a page writes as a prefix, as `--lt-color-*`, is not one.
 */

import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"

/** The symbols the promise names. Others in the code are the package's own. */
export const PROMISED_SYMBOLS = ["lotek.managed"]

type ManifestLike = {
  elements: Record<
    string,
    {
      attributes?: Record<string, { type?: string; values?: string[] }>
      parts?: Record<string, unknown>
      texts?: Record<string, unknown>
      events?: Record<string, { detail?: Record<string, unknown> | null }>
    }
  >
  classes: Record<
    string,
    {
      tags?: Array<{ tag: string }>
      attributes?: Record<
        string,
        { values?: string[]; default?: string; flag?: boolean }
      >
      parts?: Record<string, unknown>
    }
  >
  attributes?: Record<string, { values?: string[] }>
  builders: Array<{ name: string; options: Array<{ name: string }> }>
  tokens: unknown
}

export type Names = {
  exports: string[]
  elements: Record<
    string,
    {
      attributes: Record<string, { type: string; values?: string[] }>
      parts: string[]
      texts: string[]
      events: Record<string, string[]>
    }
  >
  classes: Record<
    string,
    {
      tags: string[]
      attributes: Record<string, { values: string[]; default?: string }>
      flags: string[]
      parts: string[]
    }
  >
  attributes: Record<string, string[]>
  builders: Record<string, string[]>
  variables: string[]
  layers: string[]
  symbols: string[]
}

const unique = (xs: Iterable<string>) => [...new Set(xs)].sort()
const VARIABLE = /--lt-[a-zA-Z0-9-]+/g
/** The variables a text names; `--lt-color-` in `--lt-color-*` is a prefix, not a name. */
const variablesIn = (text: string) =>
  (text.match(VARIABLE) ?? []).filter((v) => !v.endsWith("-"))
const withoutComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "")

function files(dir: string, ending: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) out.push(...files(path, ending))
    else if (name.endsWith(ending)) out.push(path)
  }
  return out
}

/** Every stylesheet a consumer can load: `lotek.css` and each `.css` in `exports`. */
export function stylesheets(packageDir: string): string[] {
  const pkg = JSON.parse(
    readFileSync(join(packageDir, "package.json"), "utf8"),
  ) as {
    exports: Record<string, unknown>
  }
  return Object.values(pkg.exports)
    .filter((v): v is string => typeof v === "string" && v.endsWith(".css"))
    .map((v) => join(packageDir, v))
    .sort()
}

/** The layer names an `@layer` statement or block declares. */
export function layersIn(css: string): string[] {
  const out: string[] = []
  for (const m of withoutComments(css).matchAll(/@layer\s+([^{;]+)[{;]/g))
    for (const name of (m[1] ?? "").split(","))
      if (name.trim() !== "") out.push(name.trim())
  return unique(out)
}

/** The lists as the package in `packageDir` has them now. */
export function readNames(packageDir: string, repositoryRoot: string): Names {
  const pkg = JSON.parse(
    readFileSync(join(packageDir, "package.json"), "utf8"),
  ) as {
    exports: Record<string, unknown>
  }
  const manifest = JSON.parse(
    readFileSync(join(packageDir, "manifest/manifest.json"), "utf8"),
  ) as ManifestLike

  const elements: Names["elements"] = {}
  for (const [tag, e] of Object.entries(manifest.elements))
    elements[tag] = {
      attributes: Object.fromEntries(
        Object.entries(e.attributes ?? {}).map(([name, a]) => [
          name,
          a.values
            ? { type: a.type ?? "", values: unique(a.values) }
            : { type: a.type ?? "" },
        ]),
      ),
      parts: unique(Object.keys(e.parts ?? {})),
      texts: unique(Object.keys(e.texts ?? {})),
      events: Object.fromEntries(
        Object.entries(e.events ?? {}).map(([name, ev]) => [
          name,
          unique(Object.keys(ev.detail ?? {})),
        ]),
      ),
    }

  const classes: Names["classes"] = {}
  for (const [name, c] of Object.entries(manifest.classes)) {
    const attributes: Names["classes"][string]["attributes"] = {}
    const flags: string[] = []
    for (const [attribute, a] of Object.entries(c.attributes ?? {})) {
      if (a.flag) flags.push(attribute)
      else {
        // The default is a value too: it can be written, and it is one when
        // another value becomes the default.
        const values = unique([
          ...(a.values ?? []),
          ...(a.default ? [a.default] : []),
        ])
        attributes[attribute] = a.default
          ? { values, default: a.default }
          : { values }
      }
    }
    classes[name] = {
      tags: unique((c.tags ?? []).map((t) => t.tag)),
      attributes,
      flags: unique(flags),
      parts: unique(Object.keys(c.parts ?? {})),
    }
  }

  const pages = join(repositoryRoot, "documentation/src/content/docs")
  const named = [
    ...variablesIn(JSON.stringify(manifest.tokens)),
    ...files(pages, ".mdx").flatMap((f) =>
      variablesIn(readFileSync(f, "utf8")),
    ),
  ]

  const css = [join(packageDir, "dist/lotek.css"), ...stylesheets(packageDir)]
    .map((f) => readFileSync(f, "utf8"))
    .join("\n")

  const javascript = files(join(packageDir, "dist"), ".js")
    .map((f) => readFileSync(f, "utf8"))
    .join("\n")
  const symbols = [
    ...javascript.matchAll(/Symbol\.for\(\s*["']([^"']+)["']\s*\)/g),
  ].map((m) => m[1] ?? "")

  return {
    exports: unique(Object.keys(pkg.exports)),
    elements,
    classes,
    attributes: Object.fromEntries(
      Object.entries(manifest.attributes ?? {}).map(([k, a]) => [
        k,
        unique(a.values ?? []),
      ]),
    ),
    builders: Object.fromEntries(
      manifest.builders.map((b) => [
        b.name,
        unique(b.options.map((o) => o.name)),
      ]),
    ),
    variables: unique(named),
    layers: layersIn(css),
    symbols: unique(symbols),
  }
}

/** The lists as a release records them: the variables each in the built CSS, the promised symbols only. */
export function namesToRelease(
  packageDir: string,
  repositoryRoot: string,
): { names: Names; problems: string[] } {
  const names = readNames(packageDir, repositoryRoot)
  const problems: string[] = []
  const css = cssVariables(packageDir)
  for (const v of names.variables)
    if (!css.has(v))
      problems.push(
        `${v} is named by the manifest or a page, and is not in the built CSS.`,
      )
  for (const s of PROMISED_SYMBOLS)
    if (!names.symbols.includes(s))
      problems.push(
        `Symbol.for("${s}") is promised, and is not in the built code.`,
      )
  return {
    names: {
      ...names,
      symbols: PROMISED_SYMBOLS.filter((s) => names.symbols.includes(s)),
    },
    problems,
  }
}

/** Every `--lt-*` name the built CSS defines or reads. */
export function cssVariables(packageDir: string): Set<string> {
  const css = [join(packageDir, "dist/lotek.css"), ...stylesheets(packageDir)]
    .map((f) => withoutComments(readFileSync(f, "utf8")))
    .join("\n")
  return new Set(variablesIn(css))
}

/** Each released name as a path, `classes › lt-button › data-variant › ghost`, with what it holds. */
export function flatten(names: Names): Map<string, string | undefined> {
  const out = new Map<string, string | undefined>()
  const add = (path: string[], value?: string) =>
    out.set(path.join(" › "), value)
  for (const e of names.exports) add(["exports", e])
  for (const [tag, e] of Object.entries(names.elements)) {
    add(["elements", tag])
    for (const [name, a] of Object.entries(e.attributes)) {
      add(["elements", tag, name], `type ${JSON.stringify(a.type)}`)
      for (const v of a.values ?? []) add(["elements", tag, name, v])
    }
    for (const p of e.parts) add(["elements", tag, "part", p])
    for (const t of e.texts) add(["elements", tag, "text", t])
    for (const [ev, fields] of Object.entries(e.events)) {
      add(["elements", tag, "event", ev])
      for (const f of fields) add(["elements", tag, "event", ev, "detail", f])
    }
  }
  for (const [name, c] of Object.entries(names.classes)) {
    add(["classes", name])
    for (const t of c.tags) add(["classes", name, "tag", t])
    for (const [attribute, a] of Object.entries(c.attributes)) {
      add(
        ["classes", name, attribute],
        a.default === undefined
          ? "no default"
          : `default ${JSON.stringify(a.default)}`,
      )
      for (const v of a.values) add(["classes", name, attribute, v])
    }
    for (const f of c.flags) add(["classes", name, f], "flag")
    for (const p of c.parts) add(["classes", name, "part", p])
  }
  for (const [attribute, values] of Object.entries(names.attributes)) {
    add(["attributes", attribute])
    for (const v of values) add(["attributes", attribute, v])
  }
  for (const [builder, options] of Object.entries(names.builders)) {
    add(["builders", builder])
    for (const o of options) add(["builders", builder, o])
  }
  for (const v of names.variables) add(["variables", v])
  for (const l of names.layers) add(["layers", l])
  for (const s of names.symbols) add(["symbols", s])
  return out
}

/** The faults: what was released and is gone, what holds something else now, and a variable the CSS lost. */
export function compareNames(
  released: Names,
  current: Names,
  css: Set<string>,
): string[] {
  const before = flatten(released)
  const now = flatten(current)
  const faults: string[] = []
  for (const [path, value] of before) {
    if (!now.has(path))
      faults.push(`promise › names › ${path}: was released, is gone`)
    else if (value !== now.get(path))
      faults.push(`promise › names › ${path}: ${changed(value, now.get(path))}`)
  }
  for (const v of released.variables)
    if (now.has(`variables › ${v}`) && !css.has(v))
      faults.push(
        `promise › names › variables › ${v}: was released, is not in the built CSS`,
      )
  return faults
}

/** `default was "primary", is "secondary"`, or `was flag, is no default` when the kind changed. */
function changed(before: string | undefined, now: string | undefined): string {
  const [k1, ...r1] = (before ?? "nothing").split(" ")
  const [k2, ...r2] = (now ?? "nothing").split(" ")
  if (k1 === k2 && r1.length > 0 && r2.length > 0)
    return `${k1} was ${r1.join(" ")}, is ${r2.join(" ")}`
  return `was ${before ?? "nothing"}, is ${now ?? "nothing"}`
}
