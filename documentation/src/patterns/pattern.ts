/**
 * The patterns' code, read from the files the reader copies.
 *
 * Each pattern is one file that works when it is pasted: `<name>.html` here,
 * a whole page, and `<Name>.kt` in `kotlin/patterns`, a whole app. The page
 * shows the file, and the demo on it is the same file (`demoPage`), so what
 * the reader tries and what they copy cannot differ.
 *
 * A part that is not the pattern, such as the page around it, stands between
 * `fold: what it is` and `/fold` in comments. The lines with the comments are
 * taken out, and the part is folded together in the code block by
 * `ec-fold.mjs`.
 */
import pkg from "../../../interfaces/package.json"
import rootBuild from "../../../kotlin/build.gradle.kts?raw"
import build from "../../../kotlin/patterns/build.gradle.kts?raw"

const CDN = "https://cdn.jsdelivr.net/npm/@lo-tek/interfaces@VERSION/dist/"

const html = import.meta.glob<string>("./*.html", {
  query: "?raw",
  import: "default",
  eager: true,
})

const kotlin = import.meta.glob<string>(
  "../../../kotlin/patterns/src/main/kotlin/**/*.kt",
  { query: "?raw", import: "default", eager: true },
)

/** The names of the patterns with a page of their own. */
export const patterns = Object.keys(html).map((path) =>
  path.slice("./".length, -".html".length),
)

const FOLD = /^\s*(?:<!--|\/\/)\s*fold:\s*(.*?)\s*(?:-->)?$/
const END = /^\s*(?:<!--|\/\/)\s*\/fold\s*(?:-->)?$/

/** A part that is folded together: its first and last line, from 1, and what it is. */
export type Fold = { from: number; to: number; what: string }

/** The code as the reader copies it, and the parts to fold together. */
export function unfolded(source: string): { code: string; folds: Fold[] } {
  const lines: string[] = []
  const folds: Fold[] = []
  let open: { from: number; what: string } | undefined
  for (const line of source.trimEnd().split("\n")) {
    const start = FOLD.exec(line)
    if (start) {
      if (open) throw new Error(`"${start[1]}" is folded inside "${open.what}"`)
      open = { from: lines.length + 1, what: start[1] }
    } else if (END.test(line)) {
      if (!open) throw new Error("a /fold with no fold before it")
      folds.push({ ...open, to: lines.length })
      open = undefined
    } else {
      lines.push(line)
    }
  }
  if (open) throw new Error(`"${open.what}" is folded and never ends`)
  return {
    code: lines.join("\n").replaceAll("@VERSION", `@${pkg.version}`),
    folds,
  }
}

function source(files: Record<string, string>, name: string): string {
  const found = Object.entries(files).find(([path]) => path.endsWith(name))
  if (!found) throw new Error(`there is no ${name}`)
  return found[1]
}

export const htmlOf = (pattern: string) =>
  unfolded(source(html, `./${pattern}.html`))

export const kotlinOf = (file: string) => unfolded(source(kotlin, `/${file}`))

/**
 * The build file an app needs, with the versions it is compiled with here. A
 * Ktor plugin is a dependency of its own, and which the app uses is in its
 * imports.
 */
export function dependenciesOf(app: string, file: string): string {
  const one = (text: string, pattern: RegExp) => {
    const found = pattern.exec(text)?.[1]
    if (!found) throw new Error(`no ${pattern} in the Kotlin build`)
    return found
  }
  const kotlinVersion = one(rootBuild, /kotlin\("jvm"\) version "([^"]+)"/)
  const ktorVersion = one(build, /ktorVersion = "([^"]+)"/)
  const plugins = [
    ...build.matchAll(/io\.ktor:ktor-server-([\w-]+):\$ktorVersion/g),
  ]
    .map(([, name]) => name)
    .filter(
      (name) =>
        ["netty", "html-builder"].includes(name) ||
        app.includes(`io.ktor.server.plugins.${name}.`),
    )
  const main = `${one(app, /^package (\S+)/m)}.${file.split("/").pop()?.replace(".kt", "Kt")}`
  return `plugins {
    kotlin("jvm") version "${kotlinVersion}"
    application
}

repositories {
    mavenCentral()
}

dependencies {
    implementation("io.github.markusaugust:lo-tek-kotlinx-html:${pkg.version}")
${plugins.map((name) => `    implementation("io.ktor:ktor-server-${name}:${ktorVersion}")`).join("\n")}
}

application {
    mainClass = "${main}"
}`
}

/*
 * In a frame in the documentation, the page takes the reader's theme before
 * it paints. `FramedPage.astro` hands it over too, but only on `load`, when
 * the page has been drawn once in the system's theme. Opened on its own, the
 * page has no frame and follows the system.
 */
const THEME = `<script>
      try {
        if (window.frameElement?.hasAttribute("data-follow-theme")) {
          const theme = parent.document.documentElement.dataset.theme
          if (theme === "light" || theme === "dark") {
            document.documentElement.dataset.theme = theme
            document.documentElement.style.colorScheme = theme
          }
        }
      } catch {}
    </script>`

/**
 * The same file as the demo. Two things differ: LO-TEK comes from the package
 * this documentation is built with, which is not on the CDN before it is
 * released, and the page takes the theme of the documentation around it.
 */
export function demoPage(pattern: string): string {
  const { code } = unfolded(source(html, `./${pattern}.html`))
  const local = code.replaceAll(
    CDN.replace("@VERSION", `@${pkg.version}`),
    "/demo/",
  )
  if (local === code || local.includes("cdn.jsdelivr.net/npm/@lo-tek"))
    throw new Error(
      `${pattern}.html does not load LO-TEK from dist/ on the CDN`,
    )
  return local.replace("<head>", `<head>\n    ${THEME}`)
}
