/**
 * Which test files read a source file, worked out from the text of the files
 * under `src`. For `affected.ts`.
 *
 * Vitest has a graph of its own, and `vitest related` uses it, but it drops
 * what these tests rely on (read in vitest 4.1.12, `getTestDependencies`):
 * an import with a query such as `tag.css?inline` or `react?raw`, also from
 * `import.meta.glob`; a stylesheet another stylesheet has in `@import`; and a
 * file named by address, as `new URL("./lt-tabs.ts", import.meta.url)` or
 * `"/src/testing/…"`. A change to `label.css` then left out the model test
 * of the field, which reads it both ways.
 *
 * So every quoted path in a file counts as something the file reads, if it
 * leads to a file under `src`: more than is imported. A path with `${…}` in
 * it counts as every file it could be, and a path joined with `+` as every
 * file that begins so. What this cannot see is a path that begins with a
 * variable, or is put together somewhere else: such a test needs a row in
 * `RULES` in `affected.ts`.
 */

import { readdirSync } from "node:fs"
import { join, posix } from "node:path"

/** Files whose text is read for paths. */
const READ = /\.(ts|tsx|mts|js|mjs|css)$/
const TEST = /\.browser\.test\.ts$/

/**
 * A quoted text that begins as a path does: `./`, `../`, `/src/` or `src/`,
 * or is `.` or `..` alone. The last group is a `+` after it: a path joined
 * from parts.
 */
const QUOTED =
  /(["'`])((?:\.\.?(?:\/|(?=\1))|\/?src\/)(?:(?!\1)[^\n\\])*)\1(\s*\+)?/g
/** What a stylesheet imports, quoted or not, with or without `./`. */
const CSS_IMPORT = /@import\s*(?:url\(\s*)?["']?([^"')\s;]+)/g
/** `url(x.woff2)` in a stylesheet, quoted or not. */
const CSS_URL = /url\(\s*["']?([^"')\s]+)/g
/**
 * `import type {…} from "…"` and `export type {…} from "…"` are gone when
 * the file runs, and the type check has its own job. With them counted,
 * `events.ts`, which names the type of every component, tied each component
 * to every model test.
 *
 * The whole statement and nothing looser: the code here has no semicolons,
 * and a pattern that ran from `export type Name = …` to the next `from`
 * took the import after it along. The braces hold no backtick and no
 * `import`, so one left open in a text does not reach into the next
 * statement either.
 */
const TYPE_ONLY =
  /^[ \t]*(?:import|export)\s+type\s+(?:\{(?:(?!\b(?:import|export)\b)[^}`])*\}|\*(?:\s+as\s+\w+)?|\w+)\s+from\s*(["'])[^"'\n]+\1/gm
/** `/// <reference path="…" />` names types, as `import type` does. */
const REFERENCE = /^[ \t]*\/\/\/\s*<reference\b.*$/gm
/** Stands for `${…}` in a template: any text, also with a slash in it. */
const PART = "\u0000"
/** What a name without an ending can be, when the file runs. */
const SCRIPT_ENDINGS = [
  ".ts",
  ".tsx",
  ".mts",
  ".js",
  ".mjs",
  "/index.ts",
  "/index.js",
]

/**
 * The text with each `${…}` of a template made one sign. Counted, since
 * the part can hold braces and a template of its own, and a pattern that
 * stopped at the first `}` left the rest of it in the path.
 */
function withoutParts(text: string): string {
  let result = ""
  for (let at = 0; at < text.length; at++) {
    if (text[at] !== "$" || text[at + 1] !== "{") {
      result += text[at]
      continue
    }
    let depth = 0
    let end = at + 1
    for (; end < text.length; end++) {
      if (text[end] === "{") depth++
      else if (text[end] === "}" && --depth === 0) break
    }
    // One that never closes is left as it is written.
    if (end === text.length) return result + text.slice(at)
    result += PART
    at = end
  }
  return result
}

/** Every file under `src` of the package, as paths from the package. */
export function sourceFiles(packageDir: string): string[] {
  return (readdirSync(join(packageDir, "src"), { recursive: true }) as string[])
    .map((name) => `src/${name.split("\\").join("/")}`)
    .filter((name) => /\.[a-z0-9]+$/i.test(name))
    .sort()
}

/** The files among `all` that `file`, with this text, names. */
export function reads(file: string, text: string, all: string[]): string[] {
  const known = new Set(all)
  const found = new Set<string>()
  const css = file.endsWith(".css")
  const runs = withoutParts(text.replace(TYPE_ONLY, "").replace(REFERENCE, ""))
  const named: { written: string; joined: boolean }[] = [
    ...[...runs.matchAll(QUOTED)].map((match) => ({
      written: match[2] as string,
      joined: match[3] !== undefined,
    })),
    // A stylesheet's path is from its own folder, with or without `./`.
    // What has a scheme, or is a fragment, is no file here.
    ...(css ? [...runs.matchAll(CSS_IMPORT), ...runs.matchAll(CSS_URL)] : [])
      .map((match) => match[1] as string)
      .filter((written) => !/^[a-z][a-z0-9+.-]*:|^#/i.test(written))
      .map((written) => ({
        written: /^[./]/.test(written) ? written : `./${written}`,
        joined: false,
      })),
  ]
  for (const { written, joined } of named) {
    // `"." + name` is a selector or an ending. `"../" + name` is a path.
    if (joined && (written === "." || written === "..")) continue
    // A query is cut, but `?` in the middle of a glob is not one.
    const spec = written.replace(/#.*$/, "").replace(/\?[\w&=%-]*$/, "")
    const path = spec.startsWith("/src/")
      ? spec.slice(1)
      : spec.startsWith("src/") && !css
        ? spec
        : posix.normalize(posix.join(posix.dirname(file), spec))
    if (path.startsWith("..")) continue
    if (joined) {
      // `"../b/" + name`: every file that begins so.
      for (const one of all) if (one.startsWith(path)) found.add(one)
      continue
    }
    const folder = path.endsWith("/")
    const bare = path.replace(/\/$/, "")
    // Every file the name could be when it runs: which of `two.js` and
    // `two.ts` the resolver takes is its own business, and TypeScript lets
    // an import name the `.js` its file will become.
    const scripts = folder
      ? [`${bare}/index.ts`, `${bare}/index.js`]
      : [
          bare,
          ...SCRIPT_ENDINGS.map((ending) => bare + ending),
          ...[".ts", ".tsx"].map((ending) => bare.replace(/\.js$/, ending)),
          bare.replace(/\.mjs$/, ".mts"),
        ]
    if (bare.includes(PART)) {
      const patterns = [...scripts, `${bare}.css`].map(
        (form) =>
          new RegExp(
            `^${form
              .split(PART)
              .map((piece) => piece.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
              .join(".*")}$`,
          ),
      )
      for (const one of all)
        if (patterns.some((each) => each.test(one))) found.add(one)
    } else if (/[*?{[]/.test(bare)) {
      const glob = new Bun.Glob(bare)
      for (const one of all) if (glob.match(one)) found.add(one)
    } else {
      const hits = scripts.filter((candidate) => known.has(candidate))
      // A stylesheet only when the name is no script: `./tabs` beside
      // `tabs.ts` and `tabs.css` is the script.
      if (hits.length === 0 && !folder && known.has(`${bare}.css`))
        hits.push(`${bare}.css`)
      for (const hit of hits) found.add(hit)
    }
  }
  return [...found]
}

/**
 * The test files that reach one of `changed`, directly or through other
 * files. A test file reaches itself.
 */
export function readers(
  changed: string[],
  all: string[],
  text: (file: string) => string,
): string[] {
  const readBy = new Map<string, string[]>()
  for (const file of all) {
    if (!READ.test(file)) continue
    for (const read of reads(file, text(file), all)) {
      const list = readBy.get(read)
      if (list) list.push(file)
      else readBy.set(read, [file])
    }
  }
  const reached = new Set(changed)
  const queue = [...changed]
  for (let next = queue.pop(); next !== undefined; next = queue.pop())
    for (const reader of readBy.get(next) ?? [])
      if (!reached.has(reader)) {
        reached.add(reader)
        queue.push(reader)
      }
  return [...reached].filter((file) => TEST.test(file)).sort()
}
