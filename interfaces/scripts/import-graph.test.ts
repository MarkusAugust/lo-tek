import { describe, expect, test } from "bun:test"
import { join } from "node:path"
import { readers, reads, sourceFiles } from "./import-graph"

const SRC = join(import.meta.dir, "../src")

describe("what a file reads", () => {
  const all = [
    "src/a/one.ts",
    "src/a/two.ts",
    "src/a/two.css",
    "src/a/three/index.ts",
    "src/b/sheet.css",
    "src/b/other.css",
    "src/b/deep/third.css",
    "src/testing/vendor/lib-v1.js",
  ]
  const from = (file: string, text: string) => reads(file, text, all).sort()

  test("an import, with or without the ending, a folder, and an export from", () => {
    expect(
      from(
        "src/a/one.ts",
        `import { two } from "./two"\nimport three from './three'\nexport * from "./two.js"\nimport "./two.css"`,
      ),
    ).toEqual(["src/a/three/index.ts", "src/a/two.css", "src/a/two.ts"])
  })

  test("an import with a query, which vitest's graph drops", () => {
    expect(
      from(
        "src/a/one.ts",
        `import css from "../b/sheet.css?inline"\nimport source from "./two?raw"`,
      ),
    ).toEqual(["src/a/two.ts", "src/b/sheet.css"])
  })

  test("an import that is awaited, and a file named by address", () => {
    expect(
      from(
        "src/a/one.ts",
        `await import("./two")\nconst C = new URL("./three/index.ts", import.meta.url).href\nconst D = "/src/testing/vendor/lib-v1.js"`,
      ),
    ).toEqual([
      "src/a/three/index.ts",
      "src/a/two.ts",
      "src/testing/vendor/lib-v1.js",
    ])
  })

  test("a glob, with a query and with braces", () => {
    expect(
      from(
        "src/a/one.ts",
        `import.meta.glob("../b/**/*.css", { query: "?raw" })`,
      ),
    ).toEqual(["src/b/deep/third.css", "src/b/other.css", "src/b/sheet.css"])
    expect(
      from("src/a/one.ts", `import.meta.glob(["./*.{ts,css}", "!./one.ts"])`),
    ).toEqual(["src/a/one.ts", "src/a/two.css", "src/a/two.ts"])
  })

  test("a path put together from parts is every file it could be", () => {
    expect(
      from("src/a/one.ts", "await import(`../b/$" + "{name}.css`)"),
    ).toEqual(["src/b/deep/third.css", "src/b/other.css", "src/b/sheet.css"])
  })

  test("a stylesheet's @import and url()", () => {
    expect(
      from(
        "src/b/sheet.css",
        `@import "./other.css";\n@import url(./deep/third.css) layer(x);\n.a { background: url("../a/two.css") }`,
      ),
    ).toEqual(["src/a/two.css", "src/b/deep/third.css", "src/b/other.css"])
  })

  test("an import of types only is not read when the file runs", () => {
    expect(
      from(
        "src/a/one.ts",
        `import type { Two } from "./two.js"\nimport type {\n  A,\n  B,\n} from "./three"\nexport type { C } from "../b/sheet.css"\nimport { type D, e } from "./three"`,
      ),
    ).toEqual(["src/a/three/index.ts"])
  })

  test("a type that is declared, or the words in a comment, do not hide the import after them", () => {
    for (const before of [
      "export type Name = string",
      "// we import type information lazily",
      "export type Options = { a: number }\n",
      "type A = import('x').B\nexport type { A }",
    ])
      expect(
        from(
          "src/a/one.ts",
          `${before}\nimport sheet from "../b/sheet.css?inline"\nexport { two } from "./two"`,
        ),
      ).toEqual(["src/a/two.ts", "src/b/sheet.css"])
  })

  test("a path with a part that holds a slash, an ending left out, and a path joined with +", () => {
    const part = "$" + "{name}"
    expect(from("src/a/one.ts", `import(\`../${part}.css\`)`)).toEqual([
      "src/a/two.css",
      "src/b/deep/third.css",
      "src/b/other.css",
      "src/b/sheet.css",
    ])
    expect(from("src/a/one.ts", `import(\`./${part}.js\`)`)).toEqual([
      "src/a/one.ts",
      "src/a/three/index.ts",
      "src/a/two.ts",
    ])
    expect(from("src/a/one.ts", `import("../b/" + name + ".css")`)).toEqual([
      "src/b/deep/third.css",
      "src/b/other.css",
      "src/b/sheet.css",
    ])
  })

  test("a folder by its dots, a path from the package, and a stylesheet named without dots", () => {
    expect(from("src/a/three/index.ts", `import { x } from ".."`)).toEqual([])
    expect(
      from("src/a/three/sub.ts", `import { x } from "."\nimport y from ".."`),
    ).toEqual(["src/a/three/index.ts"])
    expect(
      from("src/a/one.ts", `commands.readFile("src/b/sheet.css")`),
    ).toEqual(["src/b/sheet.css"])
    expect(
      from(
        "src/b/sheet.css",
        `@import "other.css";\n@import url(deep/third.css);`,
      ),
    ).toEqual(["src/b/deep/third.css", "src/b/other.css"])
  })

  test("a part of a template that holds braces or a template of its own", () => {
    const three = ["src/b/deep/third.css", "src/b/other.css", "src/b/sheet.css"]
    expect(from("src/a/one.ts", "`../b/$" + "{f({ a: 1 })}.css`")).toEqual(
      three,
    )
    expect(
      from("src/a/one.ts", "`../b/$" + "{c ? `sheet` : `other`}.css`"),
    ).toEqual(three)
  })

  test("a dot joined to a name is a selector or an ending, and no path", () => {
    expect(
      from("src/a/one.ts", `const s = "." + name\nconst t = ".." + sep`),
    ).toEqual([])
  })

  test("an import type that never closes, in a template, does not take the import after it", () => {
    expect(
      from(
        "src/a/one.ts",
        'const s = `\nimport type {\n`\nimport { b } from "./two"',
      ),
    ).toEqual(["src/a/two.ts"])
  })

  test("a reference to types is not read when the file runs", () => {
    expect(
      from(
        "src/a/one.ts",
        `/// <reference path="./two.ts" />\nimport "./three"`,
      ),
    ).toEqual(["src/a/three/index.ts"])
  })

  test("a stylesheet's @import without a space, and url() without dots or from the package", () => {
    expect(from("src/b/sheet.css", `@import"other.css";`)).toEqual([
      "src/b/other.css",
    ])
    expect(
      from(
        "src/b/sheet.css",
        `@font-face { src: url(deep/third.css) }\n.a { background: url(/src/a/two.css) }\n.b { background: url(data:image/svg+xml;base64,AAAA) url(#x) url(https://example.org/a.css) }`,
      ),
    ).toEqual(["src/a/two.css", "src/b/deep/third.css"])
  })

  test("a glob with ? or [ ], which is no query", () => {
    expect(from("src/a/one.ts", `import.meta.glob("./tw?.ts")`)).toEqual([
      "src/a/two.ts",
    ])
    expect(from("src/a/one.ts", `import.meta.glob("./t[wx]o.ts")`)).toEqual([
      "src/a/two.ts",
    ])
  })

  test("a name that could be several files is all of them that run, and a folder by its slash", () => {
    const more = [
      ...all,
      "src/a/two.js",
      "src/a/three.ts",
      "src/a/v.tsx",
      "src/a/m.mts",
    ]
    const among = (text: string) => reads("src/a/one.ts", text, more).sort()
    expect(among(`import "./two"`)).toEqual(["src/a/two.js", "src/a/two.ts"])
    expect(among(`import "./three/"`)).toEqual(["src/a/three/index.ts"])
    expect(among(`import "./three"`)).toEqual([
      "src/a/three.ts",
      "src/a/three/index.ts",
    ])
    expect(among(`import "./v.js"`)).toEqual(["src/a/v.tsx"])
    expect(among(`import "./m"`)).toEqual(["src/a/m.mts"])
  })

  test("what is not a file here is nothing", () => {
    expect(
      from(
        "src/a/one.ts",
        `import { x } from "vitest"\nimport y from "./missing"\nconst s = "./"\nconst t = "../"`,
      ),
    ).toEqual([])
  })
})

describe("the test files that reach a file", () => {
  const texts: Record<string, string> = {
    "src/x.ts": "",
    "src/y.css": `@import "./z.css";`,
    "src/z.css": "",
    "src/helper.ts": `import "./x"`,
    "src/one.browser.test.ts": `import "./helper"`,
    "src/two.browser.test.ts": `import css from "./y.css?inline"`,
    "src/three.model.browser.test.ts": `import "./y.css"`,
    "src/four.browser.test.ts": `import "vitest"`,
  }
  const reach = (...changed: string[]) =>
    readers(changed, Object.keys(texts), (file) => texts[file] ?? "")

  test("through other files, and through a stylesheet that imports it", () => {
    expect(reach("src/x.ts")).toEqual(["src/one.browser.test.ts"])
    expect(reach("src/z.css")).toEqual([
      "src/three.model.browser.test.ts",
      "src/two.browser.test.ts",
    ])
  })

  test("a test file reaches itself, and a file nobody reads reaches none", () => {
    expect(reach("src/four.browser.test.ts")).toEqual([
      "src/four.browser.test.ts",
    ])
    expect(reach("src/unread.ts")).toEqual([])
  })
})

describe("in this repository", () => {
  const files = sourceFiles(join(import.meta.dir, ".."))
  const text = (file: string) =>
    Bun.file(join(import.meta.dir, "..", file)).text()
  const texts = new Map<string, string>()
  const reach = async (...changed: string[]) => {
    for (const file of files)
      if (!texts.has(file)) texts.set(file, await text(file))
    return readers(changed, files, (file) => texts.get(file) ?? "")
  }

  test("the files were found", () => {
    expect(files.length).toBeGreaterThan(250)
    expect(files).toContain("src/components/css/label/label.css")
    expect(SRC.endsWith("src")).toBe(true)
  })

  // Each of these was missed by vitest's own graph (4.1.12), which drops an
  // import with a query, does not read @import, and cannot see an address.
  test("a stylesheet reaches the tests that load it with a query, through @import, and through a glob", async () => {
    const label = await reach("src/components/css/label/label.css")
    for (const name of [
      "src/components/css/label/label.browser.test.ts",
      "src/components/css/fieldset/fieldset.browser.test.ts",
      "src/components/frame/field/lt-field.browser.test.ts",
      "src/components/frame/field/lt-field.model.browser.test.ts",
      "src/package-css.browser.test.ts",
      "src/hover.browser.test.ts",
      "src/update.browser.test.ts",
    ])
      expect(label.includes(name) ? "reached" : name).toBe("reached")
    expect(await reach("src/components/css/search/search.css")).toContain(
      "src/cascade.browser.test.ts",
    )
    expect(await reach("src/components/css/list/list.css")).toContain(
      "src/customising.browser.test.ts",
    )
  })

  test("a source read as text, a component loaded by address, and a script named by its path", async () => {
    expect(await reach("src/jsx/react.ts")).toContain(
      "src/jsx/react.browser.test.ts",
    )
    expect(await reach("src/components/frame/tabs/lt-tabs.ts")).toContain(
      "src/components/frame/tabs/tabs-registration-address.browser.test.ts",
    )
    expect(await reach("src/components/host-element.ts")).toContain(
      "src/components/frame/tabs/tabs-registration-address.browser.test.ts",
    )
    const datastar = files.find((file) =>
      /testing\/datastar\/.+\.js$/.test(file),
    )
    expect(datastar).toBeDefined()
    const reached = await reach(datastar as string)
    expect(reached).toContain("src/datastar-recipes.browser.test.ts")
    expect(reached).toContain("src/recipe-scripts.browser.test.ts")
  })

  // The reader is loose on purpose, and a regular expression can still miss
  // a way of writing an import. Bun reads the files as a compiler does.
  test("every import Bun's own scanner finds in a file, the reader finds too", async () => {
    const scanner = new Bun.Transpiler({ loader: "ts" })
    const known = new Set(files)
    let compared = 0
    const missed: string[] = []
    for (const file of files) {
      if (!/\.(ts|js|mjs)$/.test(file)) continue
      const own = reads(file, await text(file), files)
      // A script that begins with `#!` is one Bun's scanner refuses whole.
      const code = (await text(file)).replace(/^#!.*/, "")
      for (const { path } of scanner.scanImports(code)) {
        if (!/^\.\.?(\/|$)/.test(path)) continue
        const bare = join(file, "..", path.replace(/[?#].*$/, "")).replace(
          /\.js$/,
          "",
        )
        const targets = ["", ".ts", ".js", ".css", "/index.ts"]
          .map((ending) => bare + ending)
          .filter((candidate) => known.has(candidate))
        if (targets.length === 0) continue
        compared += 1
        if (!targets.some((target) => own.includes(target)))
          missed.push(`${file} imports ${path}`)
      }
    }
    expect(missed).toEqual([])
    expect(compared).toBeGreaterThan(800)
  })

  test("no one line makes a helper read a whole tree", async () => {
    // `"../" + name` counts as every file that begins so, which is safe and
    // wide. In a file many tests read, it would make every change run nearly
    // every test, and nobody would see why.
    const wide: string[] = []
    for (const file of files) {
      if (!/\.(ts|js|mjs|css)$/.test(file)) continue
      for (const line of (await text(file)).split("\n")) {
        // A glob says what it reads, and a test may read every stylesheet.
        if (line.includes("import.meta.glob")) continue
        const named = reads(file, line, files)
        if (named.length > 60) wide.push(`${file}: ${line.trim().slice(0, 80)}`)
      }
    }
    expect(wide).toEqual([])
  })

  test("and one file does not reach every test", async () => {
    const tests = files.filter((file) => file.endsWith(".browser.test.ts"))
    expect(tests.length).toBeGreaterThan(90)
    const tag = await reach("src/components/css/tag/tag.css")
    expect(tag).toContain("src/components/css/tag/tag.browser.test.ts")
    expect(tag.length).toBeLessThan(tests.length / 2)
    expect(
      (await reach("src/components/frame/tabs/lt-tabs.ts")).filter((file) =>
        file.endsWith(".model.browser.test.ts"),
      ),
    ).toEqual(["src/components/frame/tabs/lt-tabs.model.browser.test.ts"])
  })
})
