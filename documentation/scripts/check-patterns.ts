/**
 * Checks that the demos on the pattern pages do what the pages say, and that
 * the pages say what the code does.
 *
 * A demo is the file the page shows (`src/patterns/pattern.ts`), so the reader
 * copies what is tested here. Each is taken through the steps of a user in
 * `pattern-steps.ts`, on its own address in the built site. The app under
 * "Kotlin" goes through the same steps in `check-pattern-apps.ts`.
 *
 * An excerpt in the text must stand in the code of the pattern, word for word
 * apart from the indentation. One that is about something else has an MDX
 * comment on the line before it, which says "not in the example".
 *
 * Run with: bun run test:docs (build first)
 */

import { readdirSync, readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import * as steps from "./pattern-steps"
import { site } from "./site"

const PAGES = fileURLToPath(
  new URL("../src/content/docs/patterns/", import.meta.url),
)
const HTML = fileURLToPath(new URL("../src/patterns/", import.meta.url))
const KOTLIN = fileURLToPath(
  new URL("../../kotlin/patterns/src/main/kotlin/", import.meta.url),
)

/** The pattern each HTML file is, and the steps it goes through. */
const demos = readdirSync(HTML)
  .filter((file) => file.endsWith(".html"))
  .map((file) => file.slice(0, -".html".length))
const stepsOf = (name: string) =>
  (steps as unknown as Record<string, typeof steps.form | undefined>)[
    name.replace(/-(\w)/g, (_, letter: string) => letter.toUpperCase())
  ]

const flat = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")
    .join("\n")

const findings: string[] = []
let excerpts = 0
const shown = new Set<string>()
for (const file of readdirSync(PAGES)) {
  const text = readFileSync(PAGES + file, "utf8")
  const code: string[] = []
  for (const [, attributes] of text.matchAll(/<Pattern\s([^>]*)\/>/g)) {
    const name = /\bname="([^"]+)"/.exec(attributes)?.[1]
    const kotlin = /\bkotlin="([^"]+)"/.exec(attributes)?.[1]
    if (!name || !kotlin) {
      findings.push(`${file}: a <Pattern> without a name or a Kotlin app`)
      continue
    }
    shown.add(name)
    code.push(flat(readFileSync(`${HTML}${name}.html`, "utf8")))
    code.push(flat(readFileSync(KOTLIN + kotlin, "utf8")))
  }
  if (code.length === 0) findings.push(`${file}: shows no <Pattern>`)
  for (const [, before, excerpt] of text.matchAll(
    /(\{\/\* not in the example \*\/\}\n)?^```(?:html|css|js|kotlin)\n([\s\S]*?)^```/gm,
  )) {
    excerpts += 1
    const stands = code.some((whole) => whole.includes(flat(excerpt)))
    const first = excerpt.trim().split("\n")[0]
    if (!before && !stands)
      findings.push(
        `${file}: "${first}" and on is not in the code of the pattern`,
      )
    if (before && stands)
      findings.push(`${file}: "${first}" is in the example after all`)
  }
}
for (const name of demos) {
  if (!shown.has(name)) findings.push(`no page shows src/patterns/${name}.html`)
  if (!stepsOf(name)) findings.push(`pattern-steps.ts has no steps for ${name}`)
}
if (excerpts === 0) findings.push("found no excerpt on the pattern pages")

// Each demo is opened by its own steps.
const s = await site({ pages: demos.length })
const code = await s.run(async () => {
  for (const finding of findings) s.fail(finding)
  for (const name of demos) {
    let claims = 0
    const open = async () => {
      await s.open(`/demo/${name}/`)
    }
    const expect: steps.Expect = (claim, description) => {
      claims += 1
      if (!claim) s.fail(`${name}: ${description}`)
    }
    await steps.alive(s.page, open, expect)
    await stepsOf(name)?.(s.page, open, expect)
    if (claims === 0) s.fail(`${name}: the steps claimed nothing`)
  }
})

if (code === 0)
  console.log(
    `The ${demos.length} demos on the pattern pages do what they say, and ${excerpts} excerpts stand in their code or say that they do not.`,
  )
else console.error("\nThe pattern demos do not work as they should.")
process.exit(code)
