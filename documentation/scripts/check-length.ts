/**
 * Checks that a page says what it has to, and no more.
 *
 * A page grows by a paragraph for every fault someone finds, and in 0.50.0 the
 * component pages had 37,000 words of prose that hardly anyone read to the
 * end. So the prose has a limit. A new fact goes into a table or a comment in
 * the code, or takes the place of another one.
 *
 * Prose is paragraphs and lists, also those in a tab. Code, tables and
 * headings are not counted: they are what a reader looks for.
 *
 * A page that has to be over a limit stands in `OVER`, with the reason. The
 * list is checked the other way too, so a page that has become short enough
 * has to leave it.
 *
 * Run with: bun run test:docs
 */

import { readdirSync, readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import remarkGfm from "remark-gfm"
import remarkMdx from "remark-mdx"
import remarkParse from "remark-parse"
import { unified } from "unified"

const DOCS = fileURLToPath(new URL("../src/content/docs/", import.meta.url))

/** Words of prose on a component page, by how much there is to say about it. */
const SMALL = 150
const MEDIUM = 350
const LARGE = 600
const SIZES: Record<string, number> = {
  button: MEDIUM,
  menu: MEDIUM,
  navigation: MEDIUM,
  select: MEDIUM,
  switch: MEDIUM,
  table: MEDIUM,
  "connection-status": LARGE,
  dialog: LARGE,
  "error-summary": LARGE,
  field: LARGE,
  popover: LARGE,
  rows: LARGE,
  "session-timeout": LARGE,
  suggestion: LARGE,
  tabs: LARGE,
  term: LARGE,
  toast: LARGE,
}

/** Words on a component page before the first recipe. */
const LEAD = 40
/** Words on any other page before the first code, where it has any. */
const BEFORE_CODE = 150
/** Words in one paragraph, or in one point of a list. */
const PARAGRAPH = 80

const LATER = "not shortened yet"

/** The pages over a limit, and why. */
const OVER: Record<string, string> = {
  accessibility: LATER,
  "brand-surfaces": LATER,
  "coding-agents": LATER,
  "command-line": LATER,
  "components/accordion": LATER,
  "components/alert": LATER,
  "components/avatar": LATER,
  "components/breadcrumbs": LATER,
  "components/button": LATER,
  "components/card": LATER,
  "components/checkbox": LATER,
  "components/connection-status": LATER,
  "components/description-list": LATER,
  "components/divider": LATER,
  "components/error-summary": LATER,
  "components/error-text": LATER,
  "components/field": LATER,
  "components/fieldset": LATER,
  "components/file-upload": LATER,
  "components/heading": LATER,
  "components/help-text": LATER,
  "components/icon": LATER,
  "components/input": LATER,
  "components/label": LATER,
  "components/link": LATER,
  "components/list": LATER,
  "components/menu": LATER,
  "components/navigation": LATER,
  "components/pagination": LATER,
  "components/paragraph": LATER,
  "components/popover": LATER,
  "components/progress": LATER,
  "components/radio": LATER,
  "components/rows": LATER,
  "components/search": LATER,
  "components/select": LATER,
  "components/session-timeout": LATER,
  "components/skeleton": LATER,
  "components/skip-link": LATER,
  "components/spinner": LATER,
  "components/sr-only": LATER,
  "components/steps": LATER,
  "components/suggestion": LATER,
  "components/switch": LATER,
  "components/table": LATER,
  "components/tabs": LATER,
  "components/tag": LATER,
  "components/term": LATER,
  "components/textarea": LATER,
  "components/toast": LATER,
  "components/toggle-group": LATER,
  "components/tooltip": LATER,
  customising: LATER,
  "design-tokens": LATER,
  frameworks: LATER,
  kotlin: LATER,
  tailwind: LATER,
  "the-editor": LATER,
  "type-safe-use": LATER,
  "your-own-theme": LATER,
}

type Node = {
  type: string
  name?: string | null
  value?: string
  children?: Node[]
}

const words = (text: string) => text.split(/\s+/).filter(Boolean).length
const text = (node: Node): string =>
  node.value !== undefined && node.type !== "mdxTextExpression"
    ? node.value
    : (node.children ?? []).map(text).join("")

/** What shows code or a demo. */
const SHOWS = new Set(["Tabs", "Example", "Pattern", "Preview"])

function read(source: string) {
  const tree = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkMdx)
    // The frontmatter is not for the reader of the page.
    .parse(source.replace(/^---\n[\s\S]*?\n---\n/, "")) as Node
  const paragraphs: string[] = []
  /** The prose before the first thing that shows code, or nothing. */
  let before: number | undefined
  const prose = () => paragraphs.reduce((sum, p) => sum + words(p), 0)
  const walk = (node: Node) => {
    if (
      node.type === "code" ||
      (node.type.startsWith("mdxJsx") && SHOWS.has(node.name ?? ""))
    )
      before ??= prose()
    if (node.type === "table" || node.type === "heading") return
    // Plain elements in MDX, such as the summary of a demo, are not prose.
    if (node.type === "paragraph") {
      const said = text(node).trim()
      if (said) paragraphs.push(said)
      return
    }
    for (const child of node.children ?? []) walk(child)
  }
  walk(tree)
  return { paragraphs, prose: prose(), before }
}

const findings: string[] = []
const over = new Set<string>()
let pages = 0
let total = 0
for (const file of readdirSync(DOCS, { recursive: true }) as string[]) {
  if (!file.endsWith(".mdx")) continue
  pages += 1
  const page = file.slice(0, -".mdx".length)
  const { paragraphs, prose, before } = read(readFileSync(DOCS + file, "utf8"))
  total += prose
  const found: string[] = []
  const component = /^components\/(?!index$)(.+)$/.exec(page)?.[1]
  if (component) {
    const limit = SIZES[component] ?? SMALL
    if (prose > limit) found.push(`${prose} words of prose, at most ${limit}`)
    if (before === undefined || before > LEAD)
      found.push(`${before ?? "only"} words before the recipe, at most ${LEAD}`)
  } else if (before !== undefined && before > BEFORE_CODE)
    found.push(`${before} words before the code, at most ${BEFORE_CODE}`)
  for (const paragraph of paragraphs)
    if (words(paragraph) > PARAGRAPH)
      found.push(
        `a paragraph of ${words(paragraph)} words, at most ${PARAGRAPH}: "${paragraph.slice(0, 50)}…"`,
      )
  if (found.length === 0) continue
  over.add(page)
  if (!OVER[page]) findings.push(...found.map((f) => `${file}: ${f}`))
}
for (const page of Object.keys(OVER))
  if (!over.has(page))
    findings.push(`${page} is within the limits, or gone. Take it out of OVER`)
for (const component of Object.keys(SIZES))
  if (!readdirSync(`${DOCS}components`).includes(`${component}.mdx`))
    findings.push(`SIZES has ${component}, which has no page`)

for (const finding of findings) console.error(`  - ${finding}`)
if (findings.length > 0 || pages === 0) {
  console.error("\nSay it shorter, in a table, or in a comment in the code.")
  process.exit(1)
}
console.log(
  `${pages} pages have ${total} words of prose, and ${over.size} of them are over a limit for a reason.`,
)
