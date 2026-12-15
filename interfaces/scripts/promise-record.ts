/**
 * The record of the last release (`released/` at the root of the
 * repository), as the TypeScript side writes and checks it.
 *
 * `released/` describes the last released version and nothing else; older
 * ones are in the git tags. It is written only by `prepare-version`, from the
 * code being released, and committed with the release. This file writes the
 * TypeScript parts: `version`, `README.md`, `accepted.json`, `ts/`,
 * `cases.json`, `names.json` and `schemas/`. Kotlin writes `jvm/` and
 * `gradle/`, the command line `cli.json`.
 *
 * `checkPromise()` holds the code to the record: the consumer in `ts/` must
 * compile, every case must write what it wrote, every name must still be
 * there, and the released formats must still read. Each fault is one line
 * (`promise.ts`). When `released/version` is the version in `package.json`,
 * which is so on the release pull request and the tag, the record is also
 * written again from the code and must be what is committed: a hand edit to
 * the record does not get through.
 */

import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { dirname, join, relative } from "node:path"
import { pathToFileURL } from "node:url"
import ts from "typescript"
import {
  type Accepted,
  applyAccepted,
  gate,
  json,
  parseAccepted,
  printed,
} from "./promise.js"
import { type Case, compareCases, uncovered } from "./promise-cases.js"
import {
  generateConsumer,
  LEFT_OUT,
  specifier,
  typedEntries,
} from "./promise-consumer.js"
import {
  compareNames,
  cssVariables,
  type Names,
  namesToRelease,
  readNames,
} from "./promise-names.js"
import {
  checkManifest,
  checkRecipe,
  notUsed,
  PURPOSE_RECIPES,
  repositoryRecipes,
} from "./promise-schemas.js"

/** The parts of `released/` the TypeScript side writes; the rest belongs to Kotlin and the command line. */
export const TS_PARTS = [
  "version",
  "README.md",
  "accepted.json",
  "ts",
  "cases.json",
  "react-cases.json",
  "names.json",
  "schemas",
]

export type Paths = { root: string; packageDir: string; released: string }

export const pathsFrom = (root: string): Paths => ({
  root,
  packageDir: join(root, "interfaces"),
  released: join(root, "released"),
})

const read = (path: string) => readFileSync(path, "utf8")
const packageVersion = (p: Paths) =>
  (JSON.parse(read(join(p.packageDir, "package.json"))) as { version: string })
    .version

/** Every file under a folder, as paths relative to it, without `node_modules`. */
function filesUnder(dir: string, base = dir): string[] {
  if (!existsSync(dir)) return []
  const out: string[] = []
  for (const name of readdirSync(dir).sort()) {
    if (name === "node_modules") continue
    const path = join(dir, name)
    if (statSync(path).isDirectory()) out.push(...filesUnder(path, base))
    else out.push(relative(base, path).replace(/\\/g, "/"))
  }
  return out
}

// ---- Counting ------------------------------------------------------------

export type Count = {
  entry: string
  values: number
  types: number
  missing: string[]
}

/**
 * The surface from a second source, against what the consumer names: the
 * runtime keys of each entry (`Object.keys(await import(entry))`) and the
 * compiler's type exports of each. A name the consumer never writes stops
 * the release, unless `LEFT_OUT` says why.
 */
export async function countSurface(
  packageDir: string,
  files: Record<string, string>,
): Promise<Count[]> {
  const entries = typedEntries(packageDir)
  const pkg = JSON.parse(read(join(packageDir, "package.json"))) as {
    exports: Record<string, { import?: string; types?: string }>
  }
  const program = ts.createProgram(
    entries.map((e) => join(packageDir, e.types)),
    {
      noEmit: true,
      skipLibCheck: true,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      module: ts.ModuleKind.ESNext,
      types: [],
    },
  )
  const checker = program.getTypeChecker()
  const text = Object.values(files).join("\n")
  const counts: Count[] = []
  for (const entry of entries) {
    const file = pkg.exports[entry.name]?.import
    const runtime = file
      ? Object.keys(await import(pathToFileURL(join(packageDir, file)).href))
      : []
    const source = program.getSourceFile(join(packageDir, entry.types))
    const module = source && checker.getSymbolAtLocation(source)
    const types = module
      ? checker
          .getExportsOfModule(module)
          .filter((s) => {
            const t =
              s.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(s) : s
            return !!(t.flags & ts.SymbolFlags.Type)
          })
          .map((s) => s.name)
      : []
    const named = new Set(
      [
        ...text.matchAll(
          new RegExp(`\\${entry.ns}\\.([A-Za-z_$][A-Za-z0-9_$]*)`, "g"),
        ),
      ].map((m) => m[1] ?? ""),
    )
    const leftOut = (name: string) =>
      LEFT_OUT.names.some((n) => n.entry === entry.name && n.pattern.test(name))
    const missing = [...new Set([...runtime, ...types])]
      .filter((n) => !named.has(n) && !leftOut(n))
      .sort()
    counts.push({
      entry: entry.name,
      values: runtime.length,
      types: types.length,
      missing,
    })
  }
  return counts
}

// ---- Writing -------------------------------------------------------------

export type Written = {
  counts: Count[]
  leftOut: string[]
  files: Record<string, string>
}

/**
 * The TypeScript parts of the record, from the code as it is, as files
 * relative to `released/`. Stops when the generators would leave something
 * out: an export the consumer does not name, an option value no case passes,
 * a part of the theme schema no recipe uses.
 */
export async function recordFiles(p: Paths, version: string): Promise<Written> {
  const problems: string[] = []
  const consumer = generateConsumer(p.packageDir)
  const counts = await countSurface(p.packageDir, consumer.files)
  for (const c of counts)
    for (const name of c.missing)
      problems.push(`The consumer does not use ${c.entry} ${name}.`)

  const manifest = JSON.parse(
    read(join(p.packageDir, "manifest/manifest.json")),
  )
  const cases = JSON.parse(
    read(join(p.packageDir, "manifest/build-cases.json")),
  ) as { cases: Case[] }
  for (const missing of uncovered(manifest.builders, cases.cases))
    problems.push(
      `No case passes ${missing}: extend TRIAL_VALUES or SAMPLE in builder-sample.ts.`,
    )

  const { names, problems: nameProblems } = namesToRelease(p.packageDir, p.root)
  problems.push(...nameProblems)

  const themeSchema = JSON.parse(
    read(join(p.packageDir, "src/tokens/theme.schema.json")),
  )
  // The repository's examples include recipes that must be refused; only
  // the ones the release takes are a promise.
  const { buildTheme } = (await import(
    pathToFileURL(join(p.packageDir, "dist/tokens/theme.js")).href
  )) as {
    buildTheme: (recipe: never) => unknown
  }
  const recipes = Object.fromEntries(
    Object.entries({ ...repositoryRecipes(p.root), ...PURPOSE_RECIPES }).filter(
      ([name, recipe]) =>
        checkRecipe(name, recipe, themeSchema, buildTheme).length === 0,
    ),
  )
  for (const name of Object.keys(PURPOSE_RECIPES))
    if (!(name in recipes))
      problems.push(
        `The recipe ${name} in PURPOSE_RECIPES is not valid, or buildTheme refuses it.`,
      )
  for (const unused of notUsed(themeSchema, Object.values(recipes)))
    problems.push(
      `No recipe uses ${unused} of the theme schema: add one to PURPOSE_RECIPES in promise-schemas.ts.`,
    )

  if (problems.length > 0)
    throw new Error(
      `The record cannot be written:\n${problems.map((x) => `  ${x}`).join("\n")}`,
    )

  // What `./react` writes for the same cases, where it has the builder and
  // takes the options.
  const reactLt = await reactBuilders(p)
  const reactCases: Case[] = []
  const warn = console.warn
  console.warn = () => {}
  for (const c of cases.cases) {
    const build = reactLt[c.builder]
    if (!("expected" in c) || typeof build !== "function") continue
    try {
      reactCases.push({ ...c, expected: build(c.options) })
    } catch {}
  }
  console.warn = warn
  const files: Record<string, string> = {
    version: `${version}\n`,
    "react-cases.json": `${JSON.stringify({ cases: reactCases })}\n`,
    "accepted.json": "[]\n",
    "cases.json": read(join(p.packageDir, "manifest/build-cases.json")),
    "names.json": json(names),
    "schemas/manifest.schema.json": read(
      join(p.packageDir, "manifest/manifest.schema.json"),
    ),
    "schemas/theme.schema.json": read(
      join(p.packageDir, "src/tokens/theme.schema.json"),
    ),
  }
  for (const [name, recipe] of Object.entries(recipes))
    files[`schemas/recipes/${name}.json`] = json(recipe)
  for (const [name, text] of Object.entries(consumer.files))
    files[`ts/${name}`] = text
  files["README.md"] = readme(
    version,
    counts,
    consumer.leftOut,
    Object.keys(recipes).length,
    cases.cases.length,
  )
  return { counts, leftOut: consumer.leftOut, files }
}

/** Writes the TypeScript parts of `released/`, after taking away the ones there. */
export async function writeRecord(
  p: Paths,
  version: string,
  into = p.released,
): Promise<Written> {
  const written = await recordFiles(p, version)
  for (const part of TS_PARTS)
    rmSync(join(into, part), { recursive: true, force: true })
  for (const [name, text] of Object.entries(written.files)) {
    mkdirSync(dirname(join(into, name)), { recursive: true })
    writeFileSync(join(into, name), text)
  }
  return written
}

function readme(
  version: string,
  counts: Count[],
  leftOut: string[],
  recipes: number,
  cases: number,
): string {
  const values = counts.reduce((n, c) => n + c.values, 0)
  const types = counts.reduce((n, c) => n + c.types, 0)
  return `# The record of the last release

What \`@lo-tek/interfaces\` ${version} promises, written by \`prepare-version\`
from the code of that release, so that the next one can be held to it. Older
releases are in the git tags. Do not edit it by hand: the build compares
every file with the tag \`v<version>\`, and before that tag exists it writes
the record again from the code and compares that. A fault of the record
cannot be accepted.

The top of \`interfaces/CHANGELOG.md\` says what the promise covers. The
checks ask one question: would a consumer written against this release, that
keeps to the promise, stop compiling, linking or parsing, or get other
markup? The compilers answer it, against consumers written here:

- \`ts/\`: a TypeScript program that calls every function and reads every
  result, writes and reads every type, every element, event and JSX
  attribute. \`interfaces/scripts/check-promise.ts\` compiles it with tsc.
- \`cases.json\`: what every builder function wrote, run through \`lt\` and
  through \`Lt\` in Kotlin; \`react-cases.json\`: the same cases as the
  builder functions of \`./react\` wrote them.
- \`names.json\`: the tags, attributes, events, classes, values and defaults,
  builders and options, variables, layers and symbols.
- \`schemas/\`: the manifest schema and the theme schema as released, and
  recipes that use every part of the theme schema.
- \`jvm/\`, \`cli.json\`, \`gradle/\`: Kotlin, Java, the command line and the
  Gradle plugin, checked in \`./gradlew test\` and \`cargo test\`.

## Accepting a break

Before 1.0.0, and for a candidate of a new major version, a fault can be
accepted: copy the line as printed into \`accepted.json\`, with the reason,

\`\`\`json
[{ "fault": "promise › names › classes › lt-button › data-variant › ghost: was released, is gone", "reason": "Renamed to quiet." }]
\`\`\`

and say what a consumer must do under "Breaking" in "Unreleased" in the
changelog. From 1.0.0 a break waits for the next major version. The next
release empties the file.

## What was counted

The TypeScript consumer names ${values} runtime exports and ${types} type
exports of ${counts.length} entries, counted from \`Object.keys(await import(entry))\`
and from the compiler's exports of each. ${cases} cases, ${recipes} recipes.

| Entry | Runtime exports | Type exports |
| --- | --- | --- |
${counts.map((c) => `| \`${c.entry}\` | ${c.values} | ${c.types} |`).join("\n")}

## What the TypeScript consumer leaves out

${[
  ...Object.entries(LEFT_OUT.entries).map(([e, why]) => `${e}: ${why}`),
  ...leftOut,
]
  .map((x) => `- ${x}`)
  .join("\n")}
`
}

// ---- Checking ------------------------------------------------------------

/** Links `released/ts/node_modules` to the package as it is now, as a consumer's `node_modules` would. */
export function linkPackage(p: Paths, tsDir: string) {
  const modules = join(tsDir, "node_modules")
  rmSync(modules, { recursive: true, force: true })
  mkdirSync(join(modules, "@lo-tek"), { recursive: true })
  mkdirSync(join(modules, "@types"), { recursive: true })
  const type = process.platform === "win32" ? "junction" : "dir"
  symlinkSync(
    realpathSync(p.packageDir),
    join(modules, "@lo-tek/interfaces"),
    type,
  )
  symlinkSync(
    realpathSync(join(p.packageDir, "node_modules/@types/react")),
    join(modules, "@types/react"),
    type,
  )
}

/**
 * A message of tsc with the package named as a consumer names it. tsc writes
 * `typeof import("/the/checkout/interfaces/dist/…")`, and a fault accepted
 * on one machine must be the same line on the next and in CI.
 */
export function stableMessage(message: string, packageDir: string): string {
  const forward = packageDir.replace(/\\/g, "/").replace(/\/$/, "")
  const back = forward.replace(/\//g, "\\")
  return message
    .split(forward)
    .join("@lo-tek/interfaces")
    .split(back)
    .join("@lo-tek/interfaces")
}

/** The faults of the consumer in `tsDir`, compiled against the package now. */
export function compileConsumer(
  p: Paths,
  tsDir: string,
  shownAs = "released/ts",
): { faults: string[]; files: number } {
  linkPackage(p, tsDir)
  const host: ts.ParseConfigFileHost = {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: () => {},
  }
  const config = ts.getParsedCommandLineOfConfigFile(
    join(tsDir, "tsconfig.json"),
    {},
    host,
  )
  if (!config)
    return {
      faults: [`promise › ts › ${shownAs}/tsconfig.json: cannot be read`],
      files: 0,
    }
  const program = ts.createProgram(config.fileNames, config.options)
  const faults = [...config.errors, ...ts.getPreEmitDiagnostics(program)].map(
    (d) => {
      const message = stableMessage(
        ts.flattenDiagnosticMessageText(d.messageText, "\n").split("\n")[0] ??
          "",
        realpathSync(p.packageDir),
      )
        .split(realpathSync(tsDir))
        .join(shownAs)
      if (!d.file || d.start === undefined)
        return `promise › ts › ${shownAs}/tsconfig.json: ${message}`
      const line = d.file.getLineAndCharacterOfPosition(d.start).line + 1
      return `promise › ts › ${shownAs}/${relative(tsDir, d.file.fileName).replace(/\\/g, "/")}:${line}: ${message}`
    },
  )
  return { faults: [...new Set(faults)], files: config.fileNames.length }
}

export type Result = {
  faults: string[]
  matched: string[]
  summary: string
  recorded: boolean
}

/** Holds the code in the repository at `root` to the record in `released/`. */
export async function checkPromise(p: Paths): Promise<Result> {
  if (!existsSync(join(p.released, "version")))
    return {
      faults: [],
      matched: [],
      recorded: false,
      summary:
        "promise: there is no record of a release yet (released/version), so there is nothing to hold the code to.",
    }
  const releasedVersion = read(join(p.released, "version")).trim()
  const version = packageVersion(p)
  const faults: string[] = []

  const consumer = compileConsumer(p, join(p.released, "ts"))
  faults.push(...consumer.faults)

  const released = JSON.parse(read(join(p.released, "cases.json"))) as {
    cases: Case[]
  }
  const { lt } = (await import(
    pathToFileURL(join(p.packageDir, "dist/index.js")).href
  )) as {
    lt: Record<string, unknown>
  }
  const cases = compareCases(released.cases, lt)
  faults.push(...cases.faults)
  const reactLt = await reactBuilders(p)
  const react = existsSync(join(p.released, "react-cases.json"))
    ? compareCases(
        (
          JSON.parse(read(join(p.released, "react-cases.json"))) as {
            cases: Case[]
          }
        ).cases,
        reactLt,
        "react",
      )
    : { faults: [], compared: 0 }
  faults.push(...react.faults)

  const names = JSON.parse(read(join(p.released, "names.json"))) as Names
  faults.push(
    ...compareNames(
      names,
      readNames(p.packageDir, p.root),
      cssVariables(p.packageDir),
    ),
  )

  const manifest = JSON.parse(
    read(join(p.packageDir, "manifest/manifest.json")),
  )
  faults.push(
    ...checkManifest(
      JSON.parse(read(join(p.released, "schemas/manifest.schema.json"))),
      manifest,
    ),
  )
  const themeSchema = JSON.parse(
    read(join(p.packageDir, "src/tokens/theme.schema.json")),
  )
  const { buildTheme } = (await import(
    pathToFileURL(join(p.packageDir, "dist/tokens/theme.js")).href
  )) as {
    buildTheme: (recipe: never) => unknown
  }
  const recipeDir = join(p.released, "schemas/recipes")
  const recipes = filesUnder(recipeDir)
  for (const file of recipes)
    faults.push(
      ...checkRecipe(
        file,
        JSON.parse(read(join(recipeDir, file))),
        themeSchema,
        buildTheme,
      ),
    )

  // A hand edit to the record: against the tag of the release it describes,
  // or, before that tag exists (the release pull request), against the
  // record the code writes.
  const notes: string[] = []
  const tag = releaseTag(p.root, releasedVersion)
  if (tag === "tagged") faults.push(...differencesFromTag(p, releasedVersion))
  else if (tag === "untagged")
    faults.push(...(await differences(p, releasedVersion)))
  else
    notes.push(
      `promise: could not ask git for the tag v${releasedVersion}, so the record is not compared with it.`,
    )

  let accepted: Accepted[] = []
  try {
    accepted = parseAccepted(read(join(p.released, "accepted.json")))
  } catch (error) {
    faults.push(
      `promise › accepted › released/accepted.json: ${error instanceof Error ? error.message : String(error)}`,
    )
  }
  faults.push(
    ...gate(accepted, version, read(join(p.packageDir, "CHANGELOG.md"))),
  )
  const result = applyAccepted(faults, accepted)

  for (const [what, n] of [
    ["files of the TypeScript consumer", consumer.files],
    ["cases", cases.compared],
    ["recipes", recipes.length],
  ] as const)
    if (n === 0)
      result.faults.push(
        `promise › record › released/: found no ${what} to check`,
      )

  return {
    faults: result.faults,
    matched: result.matched,
    recorded: true,
    summary: `${notes.map((n) => `${n}\n`).join("")}promise: held ${version} to the record of ${releasedVersion}: compiled ${consumer.files} files of the TypeScript consumer, compared ${cases.compared} cases and ${react.compared} through ./react, ${Object.keys(names.classes).length} classes, ${Object.keys(names.elements).length} elements and ${names.variables.length} variables, read ${recipes.length} recipes; ${accepted.length} accepted.`,
  }
}

/**
 * Whether the release a record describes is tagged: the tag is here, or on
 * `origin` and fetched; or it is not on `origin` yet, which is the release
 * pull request; or git cannot say.
 */
export function releaseTag(
  root: string,
  version: string,
): "tagged" | "untagged" | "unknown" {
  const tag = `v${version}`
  const git = (...args: string[]) =>
    Bun.spawnSync(["git", ...args], { cwd: root, stderr: "pipe" }).exitCode
  if (git("rev-parse", "-q", "--verify", `refs/tags/${tag}`) === 0)
    return "tagged"
  const remote = git(
    "ls-remote",
    "--exit-code",
    "--tags",
    "origin",
    `refs/tags/${tag}`,
  )
  // Documented: git-ls-remote(1), --exit-code exits with 2 when no ref matched.
  if (remote === 2) return "untagged"
  if (remote === 0 && git("fetch", "--depth=1", "origin", "tag", tag) === 0)
    return "tagged"
  return "unknown"
}

/**
 * Every file of `released/` that is not byte for byte what the tag has,
 * except `accepted.json`: it is the one file that is meant to change
 * between two releases, when a break is accepted, and the gate on it holds
 * it instead. The other sides compare only their own parts, so they leave
 * it out too.
 */
export function differencesFromTag(p: Paths, version: string): string[] {
  const tag = `v${version}`
  const git = (...args: string[]) =>
    Bun.spawnSync(["git", ...args], { cwd: p.root, stderr: "pipe" })
  const listed = git("ls-tree", "-r", "--name-only", tag, "--", "released/")
  if (listed.exitCode !== 0)
    return [`promise › record › released/: git cannot list it at ${tag}`]
  const changing = "released/accepted.json"
  const atTag = listed.stdout
    .toString()
    .split("\n")
    .filter((f) => f !== "" && f !== changing)
  const here = new Set(filesUnder(p.released).map((f) => `released/${f}`))
  here.delete(changing)
  const faults: string[] = []
  for (const path of atTag) {
    if (!here.has(path)) {
      faults.push(`promise › record › ${path}: is missing, and ${tag} has it`)
      continue
    }
    here.delete(path)
    const before = git("show", `${tag}:${path}`).stdout
    if (!Buffer.from(before).equals(readFileSync(join(p.root, path))))
      faults.push(`promise › record › ${path}: is not what ${tag} has`)
  }
  for (const path of here)
    faults.push(`promise › record › ${path}: is not in ${tag}`)
  return faults
}

/** What the builder functions of `./react` give, by name. */
async function reactBuilders(p: Paths): Promise<Record<string, unknown>> {
  const { lt } = (await import(
    pathToFileURL(join(p.packageDir, "dist/react.js")).href
  )) as { lt: Record<string, unknown> }
  return lt
}

/** The files of the record that are not what the code writes, on the release itself. */
async function differences(p: Paths, version: string): Promise<string[]> {
  {
    const { files } = await recordFiles(p, version)
    const faults: string[] = []
    const committed = new Set(
      TS_PARTS.flatMap((part) => {
        const path = join(p.released, part)
        return existsSync(path) && statSync(path).isDirectory()
          ? filesUnder(path).map((f) => `${part}/${f}`)
          : existsSync(path)
            ? [part]
            : []
      }),
    )
    for (const [name, text] of Object.entries(files)) {
      const path = join(p.released, name)
      if (!existsSync(path))
        faults.push(
          `promise › record › released/${name}: is missing, and the code writes it`,
        )
      else if (read(path) !== text)
        faults.push(
          `promise › record › released/${name}: is not what the code writes`,
        )
      committed.delete(name)
    }
    for (const name of committed)
      faults.push(
        `promise › record › released/${name}: the code does not write it`,
      )
    return faults
  }
}

/** The faults, each with what to do, and the summary. */
export function report(result: Result): string {
  return [...result.faults.map(printed), result.summary].join("\n")
}

export { specifier }
