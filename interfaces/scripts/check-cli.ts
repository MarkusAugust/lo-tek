/**
 * Checks the command line tool, the way a consumer runs it.
 *
 * `bun run test` runs in the browser, and `tsc` reads only the types. Flags
 * that are not read, a file that is not written, or an error that exits with
 * code zero would therefore go straight through. Here the built file runs in
 * its own process, which is what a consumer actually gets.
 *
 * Run with: bun scripts/check-cli.ts, or as part of `bun run build`.
 */

import {
  cp,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import { lightCells } from "../src/tokens/matrix-cells.js"
import { atOnce, turn } from "./at-once.js"

const packageDir = fileURLToPath(new URL("../", import.meta.url))

// The package for the executable, which has no host to set it. Explicit,
// since `Bun.spawn` does not inherit changes to `process.env`.
const ENVIRONMENT = {
  ...process.env,
  LOTEK_PACKAGE: process.env.LOTEK_PACKAGE ?? packageDir,
}
const cli = join(packageDir, "dist/cli.js")

/*
 * The command under test. The default is the built file, which a consumer
 * gets. `LOTEK_CLI` points to another one, like the executable from
 * `cli`, so the same assertions are tested against it. `LOTEK_COMPARE`
 * runs every run with both and requires the same answer byte for byte:
 * standard output, standard error and the exit code. Both can be a JSON
 * list, a command with arguments, like `["java", "-jar", "lotek.jar"]`.
 */
const command = (value: string): string[] =>
  value.startsWith("[") ? JSON.parse(value) : [value]
const COMMAND = process.env.LOTEK_CLI
  ? command(process.env.LOTEK_CLI)
  : ["node", cli]
const COMPARE = process.env.LOTEK_COMPARE
  ? command(process.env.LOTEK_COMPARE)
  : undefined
const differing: string[][] = []

/**
 * Files what was found under the block that found it, so the report keeps
 * the order the blocks are written in, whichever finished first.
 */
function filed(lists: string[][], line: string): void {
  const number = turn() ?? 0
  lists[number] = [...(lists[number] ?? []), line]
}

const COLOURS = [
  "--accent=#7c3aed",
  "--danger=#b3261e",
  "--success=#2b6940",
  "--warning=#8a5a00",
]

type Run = { code: number; out: string; err: string }

let runCount = 0

async function run(args: string[], folder?: string): Promise<Run> {
  runCount += 1

  const start = (command: string[], withArgs = args) =>
    Bun.spawn([...command, ...withArgs], {
      env: ENVIRONMENT,
      stdout: "pipe",
      stderr: "pipe",
      // `agent` reads package.json in the working directory. Without this
      // every run would see the package's own, and the detection would never
      // be tested.
      cwd: folder,
    })
  const answer = async (child: ReturnType<typeof start>) => {
    const [out, err, code] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ])
    return { code, out, err }
  }

  /*
   * `takeover` writes to the folder in `--out`. The other command gets its
   * own copy of the folder, as it was before the first one ran, and the path
   * is swapped back in the answer before it is compared. A relative folder
   * gets its copy beside it, in the same project: what the command says
   * depends on the package.json above it.
   */
  const out =
    COMPARE && args[0] === "takeover"
      ? args.find((part) => part.startsWith("--out="))?.slice("--out=".length)
      : undefined
  const beside = out && !out.startsWith("/") ? folder : undefined
  const otherOut = out
    ? beside
      ? `${out}-compare`
      : join(await mkdtemp(join(tmpdir(), "lotek-compare-")), "out")
    : undefined
  if (out && otherOut)
    await cp(
      beside ? join(beside, out) : out,
      beside ? join(beside, otherOut) : otherOut,
      { recursive: true },
    ).catch(() => {})

  const result = await answer(start(COMMAND))
  if (COMPARE) {
    const other = await answer(
      start(
        COMPARE,
        args.map((part) =>
          out && otherOut && part === `--out=${out}`
            ? `--out=${otherOut}`
            : part,
        ),
      ),
    )
    if (out && otherOut) {
      other.out = other.out.replaceAll(otherOut, out)
      other.err = other.err.replaceAll(otherOut, out)
      await rm(beside ? join(beside, otherOut) : dirname(otherOut), {
        recursive: true,
        force: true,
      })
    }
    /*
     * Two explanations come from the JavaScript engine itself, and cannot be
     * made equal: what is wrong in a JSON file, and why nobody answered on an
     * address ("fetch failed"). The rest of the message must be the same.
     */
    const same = (text: string) =>
      text
        .replace(/(is not valid JSON: ).*/g, "$1…")
        .replace(/(Could not reach \S+: ).*/g, "$1…")
    for (const part of ["code", "out", "err"] as const)
      if (same(String(result[part])) !== same(String(other[part])))
        filed(
          differing,
          `${args.join(" ")} (${part})\n    ${JSON.stringify(result[part]).slice(0, 400)}\n    ${JSON.stringify(other[part]).slice(0, 400)}`,
        )
  }
  return result
}

const failures: string[][] = []

function expect(claim: boolean, description: string): void {
  if (!claim) filed(failures, description)
}

/*
 * The blocks below share nothing: each makes its own folder, and none
 * changes the working directory or the environment. Nearly all the time goes
 * to waiting on the processes they start, so a few run at the same time.
 */
const AT_ONCE = 4
const blocks: (() => Promise<void>)[] = []

function block(body: () => Promise<void>): void {
  blocks.push(body)
}

// Writes the theme to standard output when no file is given
block(async () => {
  const { code, out } = await run(["theme", ...COLOURS])

  expect(code === 0, `theme with every colour exited with code ${code}`)
  expect(
    out.includes("--lt-color-accent-fill"),
    "the output is missing the colours from the matrix",
  )
  expect(
    out.includes('[data-theme="dark"]'),
    "the output is missing the dark theme",
  )
})

// Writes to a file when --out is given, and leaves standard output empty
block(async () => {
  const folder = await mkdtemp(join(tmpdir(), "lotek-cli-"))
  const path = join(folder, "theme.css")

  const { code, out } = await run(["theme", ...COLOURS, `--out=${path}`])
  const content = await readFile(path, "utf8")

  expect(code === 0, `writing to a file exited with code ${code}`)
  expect(
    out.trim() === "",
    "standard output should be empty when the theme is written to a file",
  )
  expect(content.includes("@layer lotek"), "the file is missing the layer")

  await rm(folder, { recursive: true, force: true })
})

// Reads the colours from a JSON file
block(async () => {
  const folder = await mkdtemp(join(tmpdir(), "lotek-cli-"))
  const path = join(folder, "lotek.theme.json")
  await writeFile(
    path,
    JSON.stringify({
      accent: "#0f766e",
      danger: "#9f1239",
      success: "#15803d",
      warning: "#a16207",
    }),
  )

  const { code, out } = await run(["theme", path])

  expect(code === 0, `reading from a file exited with code ${code}`)
  expect(
    out.includes("--lt-color-accent-fill"),
    "the output is missing the colours from the file",
  )

  await rm(folder, { recursive: true, force: true })
})

// `check-theme` checks a theme, and counts the consumer's own values
block(async () => {
  const folder = await mkdtemp(join(tmpdir(), "lotek-theme-"))
  const good = join(folder, "good.css")

  // The matrix written out as a theme, checked against itself
  await writeFile(
    good,
    ":root {\n  color-scheme: light;\n" +
      Object.entries(lightCells)
        .map(([name, value]) => `  ${name}: ${value};`)
        .join("\n") +
      "\n}\n",
  )

  const clean = await run(["check-theme", good])
  expect(clean.code === 0, `a theme that holds exited with ${clean.code}`)
  expect(
    /\d+ values/.test(clean.out),
    `check-theme does not say how many values it read: ${clean.out.slice(0, 80)}`,
  )

  // A danger text that is too light fails, and says which cell
  const weak = join(folder, "weak.css")
  await writeFile(
    weak,
    ":root { color-scheme: light; --lt-color-danger-text: #ff9999; }",
  )
  const failed = await run(["check-theme", weak])
  expect(
    failed.code !== 0,
    "a danger text that is too light should give an error code",
  )
  expect(
    failed.err.includes("danger"),
    `the message does not name the family: ${failed.err.slice(0, 80)}`,
  )

  // A theme without colours from `theme` has no contrast to check, and that
  // is not a violation. A file without a theme still is.
  const colourless = join(folder, "colourless.css")
  const built = await run([
    "theme",
    "--font-family=Helvetica, Arial, sans-serif",
    "--button-radius=2.75rem",
    `--out=${colourless}`,
  ])
  expect(built.code === 0, `theme without colours exited with ${built.code}`)
  const withoutColours = await run(["check-theme", colourless])
  expect(
    withoutColours.code === 0,
    `a theme without colours exited with ${withoutColours.code}: ${withoutColours.err.slice(0, 120)}`,
  )
  const noTheme = join(folder, "no-theme.css")
  await writeFile(noTheme, "body { color: red }")
  const none = await run(["check-theme", noTheme])
  expect(none.code !== 0, "a file without a theme should give an error code")

  // An unknown flag stops the run instead of disappearing
  const flag = await run(["check-theme", good, "--something"])
  expect(flag.code !== 0, "an unknown flag should give an error code")

  // And without files it says what it wants
  const withoutFiles = await run(["check-theme"])
  expect(
    withoutFiles.code !== 0,
    "check-theme without files should give an error code",
  )

  await rm(folder, { recursive: true, force: true })
})

// The verdict of `check-theme`, to the letter, for one file and for several:
// the themes the core is held to, and what the command said of them while it
// worded the verdict itself. The problems above the verdict are those of the
// expected reports.
block(async () => {
  const themes = join(packageDir, "../core/theme")
  const reports: Record<
    string,
    { problems: { selector: string; message: string }[] }
  > = JSON.parse(await readFile(join(themes, "reports.json"), "utf8"))
  const problems = (file: string) =>
    reports[file.replace(/[.]css$/, "")].problems
      .map(({ selector, message }) => `${file}  ${selector}\n  ${message}\n`)
      .join("")
  const KEPT = "The theme keeps every promise. Checked"
  const CASES: [files: string[], code: number, verdict: string][] = [
    [
      ["own-theme-holds.css"],
      0,
      `${KEPT} 166 values in 2 blocks, against 306 promises, in 1 file.`,
    ],
    [
      ["own-theme-holds.css", "dark-in-media.css"],
      0,
      `${KEPT} 249 values in 3 blocks, against 459 promises, in 2 files.`,
    ],
    [
      ["text-too-light.css"],
      1,
      "8 problems. Checked 2 values in 1 block, against 306 promises, in 1 file.",
    ],
    [
      ["own-theme-holds.css", "text-too-light.css"],
      1,
      "8 problems. Checked 168 values in 3 blocks, against 612 promises, in 2 files.",
    ],
    [
      ["no-tokens.css"],
      1,
      "1 problem. Checked 0 values in 0 blocks, against 0 promises, in 1 file.",
    ],
    [
      ["no-tokens.css", "own-theme-holds.css"],
      1,
      "1 problem. Checked 166 values in 2 blocks, against 306 promises, in 2 files.",
    ],
    [
      ["without-colors.css"],
      0,
      "No contrast to check: 1 file sets only 4 tokens without a contrast promise, such as font, shape and the system colours.",
    ],
    [
      ["without-colors.css", "without-colors.css"],
      0,
      "No contrast to check: 2 files sets only 8 tokens without a contrast promise, such as font, shape and the system colours.",
    ],
    // A theme without colours beside one with colours is nothing to remark
    // on, and beside a file without a theme it is that file's problem.
    [
      ["without-colors.css", "own-theme-holds.css"],
      0,
      `${KEPT} 166 values in 2 blocks, against 306 promises, in 2 files.`,
    ],
    [
      ["without-colors.css", "no-tokens.css"],
      1,
      "1 problem. Checked 0 values in 0 blocks, against 0 promises, in 2 files.",
    ],
  ]
  for (const [files, code, verdict] of CASES) {
    const found = await run(["check-theme", ...files], themes)
    // What holds goes to the output. What is broken goes to the error
    // output, under the problems and a blank line.
    const wanted =
      code === 0
        ? { code, out: `${verdict}\n`, err: "" }
        : {
            code,
            out: "",
            err: `${files.map(problems).join("")}\n${verdict}\n`,
          }
    const said = { ...found, err: found.err.replaceAll("\r\n", "\n") }
    expect(
      JSON.stringify(said) === JSON.stringify(wanted),
      `check-theme ${files.join(" ")}\n  Expected: ${JSON.stringify(wanted).slice(0, 600)}\n  Got:      ${JSON.stringify(said).slice(0, 600)}`,
    )
  }
})

/*
 * A flag without a command in front is not taken as `theme`. It was, and then
 * every flag before a command belonged to the theme, so the command line
 * could never get a flag of its own for every command.
 */
block(async () => {
  const { code, out, err } = await run(["--accent=#7c3aed"])

  expect(code === 1, `a flag without a command exited with code ${code}`)
  expect(out === "", "a flag without a command wrote a theme")
  expect(
    err.includes("lotek theme --accent=#7c3aed"),
    `a flag without a command does not say where it goes: ${err.slice(0, 160)}`,
  )
})

// A family that is left out inherits LO-TEK's own, rather than failing the run
block(async () => {
  const { code, out } = await run(["theme", "--accent=#7c3aed"])

  expect(code === 0, `one brand colour alone exited with code ${code}`)
  expect(
    out.includes("--lt-color-danger-fill"),
    "a theme with only accent is missing the inherited families",
  )
})

/*
 * Says what became of each brand colour, on standard error.
 *
 * The hue and chroma come from the brand colour and the lightness from the
 * role, so a light yellow gives an olive fill. The one who runs the command
 * is told so, with why the yellow cannot be the fill as it is, in words
 * that do not need the contract beside them: "against the page", and not
 * "fill on canvas".
 *
 * The words are the core's. It writes a summary and its reasons for each
 * colour, and the command shows them: the summary on a line, and each
 * reason under it behind two spaces. So what the command writes is held to
 * what the core answers through the package, line for line, and this check
 * puts no sentence together itself. The wording is held where it is made,
 * in the core's own tests and its expected results.
 */
const { buildTheme } = await import("../src/tokens/theme.js")

/** What the core refuses a recipe with, through the package. */
const refusal = (recipe: unknown) => {
  try {
    buildTheme(recipe as never)
  } catch (error) {
    return (error as Error).message
  }
  return "(the core takes it)"
}

/** The lines the command writes about the colours of a recipe: what the core says of each. */
function explained(recipe: Record<string, string>): string[] {
  return buildTheme(recipe).brands.flatMap((brand) => [
    brand.summary,
    ...brand.reasons.map((reason) => `  ${reason}`),
  ])
}

block(async () => {
  const { code, out, err } = await run(["theme", "--brand1=#F7DF1E"])

  expect(code === 0, `a light brand colour exited with code ${code}`)
  const lines = explained({ brand1: "#F7DF1E" })
  // The case is the one the wording is for: three promises broken on a
  // light page, and chroma lost in both.
  expect(
    lines.length === 4 &&
      lines[1].split(";").length === 3 &&
      lines[1].startsWith(
        "  In the light theme #f7df1e cannot be the fill as it is: against the page it would have a contrast of ",
      ),
    `the core no longer reports of a light yellow what this case is written for: ${lines.join(" | ")}`,
  )
  expect(
    err === `${lines.join("\n")}\n`,
    `a light brand colour was not explained on standard error:\n${err}\nexpected:\n${lines.join("\n")}`,
  )
  expect(
    out.startsWith("/* Generated by @lo-tek/interfaces.") &&
      !out.includes("cannot be the fill"),
    "standard output should be the theme and nothing else",
  )
})

/*
 * The page about your own theme shows this output, for the yellow accent
 * it writes about. What it shows is what the command writes.
 */
block(async () => {
  // A checkout on Windows has the page with `\r\n`, and the block is found
  // and compared line by line, so both are read with `\n` alone.
  const lines = (text: string) => text.replace(/\r\n/g, "\n")
  const page = lines(
    await readFile(
      join(packageDir, "../documentation/src/content/docs/your-own-theme.mdx"),
      "utf8",
    ),
  )
  const shown = /```\n(accent: #f7df1e gives the fill [\s\S]*?)\n```/.exec(
    page,
  )?.[1]
  expect(
    shown !== undefined,
    "your-own-theme.mdx no longer shows what the command says about a yellow accent",
  )
  const { err } = await run(["theme", "--accent=#f7df1e"])
  expect(
    shown === lines(err).trimEnd(),
    `your-own-theme.mdx shows another answer than the command gives:\n${shown}\nthe command:\n${err}`,
  )
})

// The same with --out, before the line about the file. A colour in the
// middle fits on a light page, and is only explained for the dark one.
block(async () => {
  const folder = await mkdtemp(join(tmpdir(), "lotek-cli-"))
  const path = join(folder, "theme.css")

  const { code, out, err } = await run([
    "theme",
    "--accent=#7c3aed",
    `--out=${path}`,
  ])

  expect(code === 0, `a brand colour with --out exited with code ${code}`)
  const lines = explained({ accent: "#7c3aed" })
  expect(
    lines.length === 3 &&
      lines.slice(1).every((l) => l.startsWith("  In the dark theme ")),
    `the core no longer reports of a colour in the middle what this case is written for: ${lines.join(" | ")}`,
  )
  expect(
    err.startsWith(`${lines.join("\n")}\nWrote `),
    `a brand colour was not explained before the line about the file:\n${err}\nexpected:\n${lines.join("\n")}`,
  )
  expect(
    err.trimEnd().split("\n").length === 4 &&
      err.endsWith("colours in each theme, every promise holds.\n"),
    `the line about the file is not the last one, or has changed:\n${err}`,
  )
  expect(
    out === "",
    "standard output should be empty when the theme is written to a file",
  )

  await rm(folder, { recursive: true, force: true })
})

// A theme without colours has no brand colour to explain
block(async () => {
  const { code, err } = await run(["theme", "--button-radius=1rem"])

  expect(code === 0, `theme without colours exited with code ${code}`)
  expect(
    err === "",
    `a theme without colours wrote to standard error: ${err.slice(0, 160)}`,
  )
})

/*
 * Font and shape, as flags and from a file.
 *
 * This is the only check that runs the flags the way a consumer does.
 * `buildTheme()` is tested in the browser, but it never sees a flag: if the
 * hyphen in the character class that reads them is reverted,
 * `--button-radius=2rem` is read as a file name again, and everything else
 * passes.
 */
block(async () => {
  const { code, out } = await run([
    "theme",
    "--font-family=Helvetica, Arial, sans-serif",
    "--button-radius=2.75rem",
    "--field-radius=0.25rem",
    "--surface-radius=0.25rem",
    "--button-border-width=3px",
    "--weights-button=700",
  ])

  expect(code === 0, `theme without colours exited with code ${code}`)
  expect(
    out.includes("--lt-font-family-base: Helvetica, Arial, sans-serif;"),
    "the font is missing",
  )
  expect(
    out.includes("font-family: var(--lt-font-family-base);"),
    "the font was not set as a rule, only as a token",
  )
  expect(
    out.includes("--lt-button-radius: 2.75rem;"),
    "the button radius is missing",
  )
  expect(
    out.includes("--lt-textarea-radius: 0.25rem;"),
    "the text area radius is missing",
  )
  expect(
    out.includes("--lt-button-border-width: 3px;"),
    "the button border is missing",
  )
  expect(
    out.includes("--lt-button-font-weight: 700;"),
    "the button weight is missing",
  )
  expect(
    !out.includes("--palette-") && !out.includes("--semantic-"),
    "a theme without colours must not write colours",
  )
})

// Font and shape from a theme file, together with the colours
block(async () => {
  const folder = await mkdtemp(join(tmpdir(), "lotek-theme-"))
  const path = join(folder, "lotek.theme.json")
  await writeFile(
    path,
    JSON.stringify({
      accent: "#7c3aed",
      danger: "#b3261e",
      success: "#2b6940",
      warning: "#8a5a00",
      typography: { fontFamily: "Georgia, serif" },
      shape: { buttonRadius: "1rem" },
    }),
  )

  const { code, out } = await run(["theme", path])

  expect(
    code === 0,
    `theme from a file with font and shape exited with code ${code}`,
  )
  expect(
    out.includes("--lt-font-family-base: Georgia, serif;"),
    "the font from the file is missing",
  )
  expect(
    out.includes("--lt-button-radius: 1rem;"),
    "the radius from the file is missing",
  )
  expect(
    out.includes("--lt-color-accent-fill"),
    "the colours from the file are missing",
  )

  await rm(folder, { recursive: true, force: true })
})

// The Norwegian keys are gone, and an unknown key names the English ones
block(async () => {
  const folder = await mkdtemp(join(tmpdir(), "lotek-theme-"))
  const path = join(folder, "lotek.theme.json")
  await writeFile(
    path,
    JSON.stringify({ aksent: "#7c3aed", typography: { fontFamly: "Georgia" } }),
  )

  const { code, err } = await run(["theme", path])

  expect(code === 1, `a recipe with unknown keys gave code ${code}`)
  expect(
    err.includes("aksent") && err.includes("typography.fontFamly"),
    `the message does not name the unknown keys with their path: ${err.slice(0, 160)}`,
  )

  await rm(folder, { recursive: true, force: true })
})

/*
 * The recipe file reaches the core as it is written, and the answers are the
 * ones the command had while it read the keys itself.
 *
 * A mistake in the file is reported before an unknown flag, and an unknown
 * flag before a colour that is not valid: the one who gets all three is told
 * about the file first, since the rest may follow from it.
 */
block(async () => {
  const folder = await mkdtemp(join(tmpdir(), "lotek-theme-"))
  const path = join(folder, "lotek.theme.json")
  await writeFile(
    path,
    JSON.stringify({ aksent: "#7c3aed", typography: { fontFamly: "Georgia" } }),
  )

  const key = await run([
    "theme",
    path,
    "--button-radii=2rem",
    "--accent=purple",
  ])
  expect(key.code === 1, `a recipe with unknown keys gave code ${key.code}`)
  expect(
    key.err ===
      "Unknown key in the recipe: aksent, typography.fontFamly\n\nFull overview: lotek --help\n\n",
    `the answer to an unknown key has changed: ${JSON.stringify(key.err)}`,
  )
  expect(key.out === "", "a recipe with unknown keys wrote a theme anyway")

  const flag = await run(["theme", "--button-radii=2rem", "--accent=purple"])
  expect(flag.code === 1, `an unknown flag gave code ${flag.code}`)
  expect(
    flag.err.startsWith("Unknown flag: --button-radii\n") &&
      !flag.err.includes("purple"),
    `an unknown flag was not reported before the colour: ${flag.err.slice(0, 160)}`,
  )

  await rm(folder, { recursive: true, force: true })
})

/*
 * A key that has moved is said to have moved, in the file and as a flag,
 * and is not reported as a typo. The key and the sentence are the core's.
 */
block(async () => {
  const folder = await mkdtemp(join(tmpdir(), "lotek-theme-"))
  const path = join(folder, "lotek.theme.json")
  await writeFile(path, JSON.stringify({ shape: { buttonFontWeight: 600 } }))

  const key = await run(["theme", path])
  expect(key.code === 1, `a key that has moved gave code ${key.code}`)
  expect(
    key.err ===
      "Unknown key in the recipe: shape.buttonFontWeight. shape.buttonFontWeight has moved to typography.weights.button.\n\nFull overview: lotek --help\n\n",
    `the answer to a key that has moved has changed: ${JSON.stringify(key.err)}`,
  )

  const flag = await run(["theme", "--button-font-weight=600"])
  expect(flag.code === 1, `a flag that has moved gave code ${flag.code}`)
  expect(
    flag.err.startsWith(
      "shape.buttonFontWeight has moved to typography.weights.button. The flag is --weights-button, not --button-font-weight.\n",
    ),
    `the answer to a flag that has moved has changed: ${JSON.stringify(flag.err)}`,
  )

  const file = await run(["theme", "--weights-button=700"])
  expect(
    file.code === 0 && file.out.includes("--lt-button-font-weight: 700;"),
    "the new flag did not set the weight",
  )

  await writeFile(
    path,
    JSON.stringify({ typography: { weights: { bold: 800, button: 500 } } }),
  )
  const merged = await run(["theme", path, "--weights-button=700"])
  expect(
    merged.code === 0 &&
      merged.out.includes("--lt-button-font-weight: 700;") &&
      merged.out.includes("--lt-font-weight-bold: 800;"),
    "the flag did not win over the file, or lost the other weights",
  )

  await rm(folder, { recursive: true, force: true })
})

// A flag wins over the same key in the file, also over one the core refuses
block(async () => {
  const folder = await mkdtemp(join(tmpdir(), "lotek-theme-"))
  const path = join(folder, "lotek.theme.json")
  await writeFile(
    path,
    JSON.stringify({ accent: 12, shape: { buttonRadius: "1rem" } }),
  )

  const { code, out, err } = await run([
    "theme",
    path,
    "--accent=#7c3aed",
    "--button-radius=2rem",
  ])

  expect(code === 0, `a flag over the file exited with code ${code}: ${err}`)
  expect(
    out.includes("--lt-color-accent-fill: #7935e9;"),
    "the colour in the flag did not win over the one in the file",
  )
  expect(
    out.includes("--lt-button-radius: 2rem;") && !out.includes("1rem"),
    "the radius in the flag did not win over the one in the file",
  )

  await rm(folder, { recursive: true, force: true })
})

/*
 * A flag and the file together: the flag is in the theme whenever the core
 * reads the file's block as not given or as an object, and the run fails
 * with the core's refusal when the file's block is something the core
 * refuses, flag or no flag.
 *
 * The command decided for itself which blocks of a file were broken, and
 * excepted only `null`, where the core also reads `false` and an empty text
 * as a block that is not given. So `"shape": false` in the file made
 * `--button-radius=9px` vanish without a word, and the theme was written
 * without it.
 */
block(async () => {
  const folder = await mkdtemp(join(tmpdir(), "lotek-theme-"))
  const path = join(folder, "lotek.theme.json")
  /** The file with this for `shape`, or without it when it is left out. */
  const file = (shape: unknown[], more: object = {}) =>
    writeFile(
      path,
      JSON.stringify(shape.length > 0 ? { ...more, shape: shape[0] } : more),
    )

  // Not given, or an object: the flag is in the theme, with a colour in the
  // file and without one.
  for (const shape of [
    [],
    [null],
    [false],
    [""],
    [{}],
    [{ surfaceRadius: "2px" }],
    [{ buttonRadius: "1rem" }],
  ])
    for (const more of [{ accent: "#7c3aed" }, {}]) {
      await file(shape, more)
      const { code, out, err } = await run([
        "theme",
        path,
        "--button-radius=9px",
      ])
      const what = `--button-radius with ${JSON.stringify({ ...more, shape: shape[0] })} in the file`
      expect(
        code === 0,
        `${what} exited with code ${code}: ${err.slice(0, 160)}`,
      )
      expect(
        out.includes("--lt-button-radius: 9px;") && !out.includes("1rem"),
        `${what} is not in the theme`,
      )
      if (shape.length > 0 && typeof shape[0] === "object" && shape[0] !== null)
        expect(
          "surfaceRadius" in shape[0] ===
            out.includes("--lt-card-radius: 2px;"),
          `${what}: the other key of the file's block is ${out.includes("--lt-card-radius: 2px;") ? "there and should not be" : "gone"}`,
        )
    }
  // The same for the font, which is in the other block.
  for (const typography of [false, "", null]) {
    await writeFile(path, JSON.stringify({ typography }))
    const { code, out } = await run([
      "theme",
      path,
      "--font-family=Georgia, serif",
    ])
    expect(
      code === 0 && out.includes("--lt-font-family-base: Georgia, serif;"),
      `--font-family with ${JSON.stringify({ typography })} in the file gave code ${code}, or is not in the theme`,
    )
  }

  // Something the core refuses as a block: its refusal, flag or no flag.
  for (const shape of [5, "Inter", [1], true])
    for (const flags of [["--button-radius=9px"], []]) {
      await file([shape], { accent: "#7c3aed" })
      const { code, out, err } = await run(["theme", path, ...flags])
      const said = refusal({ accent: "#7c3aed", shape })
      const what = `${JSON.stringify({ shape })} in the file${flags.length ? " with a flag for a key of it" : ""}`
      expect(code === 1 && out === "", `${what} gave code ${code}`)
      expect(
        said.startsWith("shape is not an object") && err.includes(said),
        `${what} is not answered with the core's refusal of the block: ${JSON.stringify(err.slice(0, 200))}`,
      )
    }

  // A value in the file that the core refuses, and a flag over it: builds.
  await file([{ buttonRadius: "4px; }" }], { accent: "purple" })
  const over = await run([
    "theme",
    path,
    "--button-radius=9px",
    "--accent=#7c3aed",
  ])
  expect(
    over.code === 0 &&
      over.out.includes("--lt-button-radius: 9px;") &&
      over.out.includes("--lt-color-accent-fill: #7935e9;"),
    `flags over values the core refuses gave code ${over.code}: ${over.err.slice(0, 160)}`,
  )
  // And an empty file with flags is the flags.
  await writeFile(path, "{}")
  const empty = await run(["theme", path, "--button-radius=9px"])
  expect(
    empty.code === 0 && empty.out.includes("--lt-button-radius: 9px;"),
    `an empty file with a flag gave code ${empty.code}: ${empty.err.slice(0, 160)}`,
  )

  await rm(folder, { recursive: true, force: true })
})

// A colour in the file that is not text is refused, not dropped. One that
// is empty, `0`, `false` or `null` is a colour that is not given.
block(async () => {
  const folder = await mkdtemp(join(tmpdir(), "lotek-theme-"))
  const path = join(folder, "lotek.theme.json")
  // The sentence is the core's, whole: that the value is no colour, and
  // how a colour is written. The command adds nothing after a refusal.
  const answer = (value: string) =>
    `\n"${value}" is not a valid hexadecimal colour. Colours are written as hexadecimal values, for example #7c3aed.\n\n`

  await writeFile(path, JSON.stringify({ accent: "#7c3aed", danger: 12 }))
  const number = await run(["theme", path])
  expect(number.code === 1, `a colour that is a number gave ${number.code}`)
  expect(
    number.err === answer("12") && number.out === "",
    `a colour that is a number was not refused: ${JSON.stringify(number.err.slice(0, 200))}`,
  )

  await writeFile(path, JSON.stringify({ accent: true }))
  const boolean = await run(["theme", path])
  expect(boolean.code === 1, `a colour that is true gave ${boolean.code}`)
  // `true` is not text, and the core says so.
  expect(
    boolean.err.includes(
      "The value of accent must be text or a number. Got: true",
    ) && boolean.out === "",
    `a colour that is true was not refused: ${JSON.stringify(boolean.err.slice(0, 200))}`,
  )

  await writeFile(
    path,
    JSON.stringify({
      accent: "",
      danger: 0,
      success: false,
      warning: null,
      shape: { buttonRadius: "1rem" },
    }),
  )
  const none = await run(["theme", path])
  expect(none.code === 0, `colours that are not given gave ${none.code}`)
  expect(
    none.out.includes("--lt-button-radius: 1rem;") &&
      !none.out.includes("--lt-color-"),
    "a colour that is empty, 0, false or null was read as a colour",
  )

  await rm(folder, { recursive: true, force: true })
})

// Typography and shape without keys are still a theme with nothing in it
block(async () => {
  const folder = await mkdtemp(join(tmpdir(), "lotek-theme-"))
  const path = join(folder, "lotek.theme.json")

  for (const recipe of [{ typography: null }, { shape: {} }]) {
    await writeFile(path, JSON.stringify(recipe))
    const { code, err } = await run(["theme", path])
    expect(code === 1, `${JSON.stringify(recipe)} alone gave code ${code}`)
    expect(
      err ===
        "\nThe theme is empty. Give either brand colours, or typography and shape.\n\n",
      `${JSON.stringify(recipe)} alone is not the empty theme: ${JSON.stringify(err.slice(0, 200))}`,
    )
  }

  await rm(folder, { recursive: true, force: true })
})

/*
 * The whole answer to an unknown flag, with the known ones in the order the
 * command has always listed them: the colours as `lotek --help` has them,
 * then the font, the shape and the file. The order of the families in the
 * colour contract is another one, and it is not this message's.
 */
block(async () => {
  const { code, err } = await run(["theme", "--button-radii=2rem"])

  expect(code === 1, `an unknown flag gave code ${code}`)
  expect(
    err ===
      "Unknown flag: --button-radii\n\nKnown flags: --accent, --danger, --success, --warning, --neutral, --visited, --brand1, --brand2, --brand3, --font-family, --weights-button, --button-radius, --field-radius, --surface-radius, --button-border-width, --out\n\nFull overview: lotek --help\n\n",
    `the answer to an unknown flag has changed: ${JSON.stringify(err)}`,
  )
})

// A colour in the file that is false, 0 or null, next to one that is a
// colour: the theme is the one the real colour gives alone
block(async () => {
  const folder = await mkdtemp(join(tmpdir(), "lotek-theme-"))
  const path = join(folder, "lotek.theme.json")
  await writeFile(
    path,
    JSON.stringify({
      accent: "#7c3aed",
      danger: false,
      success: 0,
      warning: null,
    }),
  )

  const alone = await run(["theme", "--accent=#7c3aed"])
  const { code, out, err } = await run(["theme", path])

  expect(code === 0, `a colour next to ones not given gave code ${code}`)
  expect(
    alone.code === 0 && out === alone.out && err === alone.err,
    `a colour that is false, 0 or null changed the theme: ${err.slice(0, 200)}`,
  )
  expect(
    out.includes("--lt-color-accent-fill: #7935e9;"),
    "the colour that was given is missing from the theme",
  )

  await rm(folder, { recursive: true, force: true })
})

// Text where the weights or the line heights should be an object is
// refused where it stands, in the core's words, as it is in Kotlin
block(async () => {
  const folder = await mkdtemp(join(tmpdir(), "lotek-theme-"))
  const path = join(folder, "lotek.theme.json")

  for (const block of ["weights", "lineHeights"]) {
    await writeFile(path, JSON.stringify({ typography: { [block]: "ab" } }))
    const { code, out, err } = await run(["theme", path])
    expect(code === 1, `text for ${block} gave code ${code}`)
    expect(
      err.includes(
        `typography.${block} is not an object with its keys in it. Got: "ab"`,
      ) && out === "",
      `text for ${block} was not refused as a block that is not an object: ${JSON.stringify(err.slice(0, 200))}`,
    )
  }
  // And a number.
  await writeFile(path, JSON.stringify({ accent: "#7c3aed", typography: 12 }))
  const number = await run(["theme", path])
  expect(
    number.code === 1 &&
      number.err.includes(
        "typography is not an object with its keys in it. Got: 12",
      ) &&
      number.out === "",
    `a number for typography was not refused: ${JSON.stringify(number.err.slice(0, 200))}`,
  )

  await rm(folder, { recursive: true, force: true })
})

// What the command says of a recipe it will not build is what the core
// says, and nothing after it: the hint about colours belongs to the one
// sentence about a colour, and a file that is no recipe gets the core's.
block(async () => {
  const folder = await mkdtemp(join(tmpdir(), "lotek-theme-"))
  const path = join(folder, "lotek.theme.json")

  const colour = await run(["theme", "--accent=purple"])
  expect(
    colour.code === 1 &&
      colour.err ===
        '\n"purple" is not a valid hexadecimal colour. Colours are written as hexadecimal values, for example #7c3aed.\n\n',
    `a colour that is not one: ${JSON.stringify(colour.err)}`,
  )
  const corner = await run(["theme", "--button-radius=4px;"])
  expect(
    corner.code === 1 &&
      corner.err === `\n${refusal({ shape: { buttonRadius: "4px;" } })}\n\n` &&
      !corner.err.includes("hexadecimal"),
    `a corner the core refuses: ${JSON.stringify(corner.err)}`,
  )
  const nothing = await run(["theme"])
  expect(
    nothing.code === 1 &&
      nothing.err ===
        "\nThe theme is empty. Give either brand colours, or typography and shape.\n\n",
    `an empty theme: ${JSON.stringify(nothing.err)}`,
  )

  // A file that is JSON and no recipe: the core's sentence about it. The
  // command may say which file first; the sentence it had itself is gone.
  for (const text of ["[1]", '"#7c3aed"', "12", "null"]) {
    await writeFile(path, text)
    const { code, out, err } = await run(["theme", path])
    expect(
      code === 1 && out === "",
      `${text} as a recipe file gave code ${code}`,
    )
    expect(
      err.includes(refusal(JSON.parse(text))) &&
        refusal(JSON.parse(text)).startsWith("The recipe is not an object."),
      `${text} as a recipe file is not answered in the core's words: ${JSON.stringify(err.slice(0, 200))}`,
    )
    expect(
      !err.includes("but not a recipe"),
      `${text} as a recipe file is still answered with the command's own sentence`,
    )
  }

  // An unknown key does not hide what else is wrong, as far as the core
  // tells of it in one refusal; the pointer to the overview is the command's.
  await writeFile(path, JSON.stringify({ acent: "#000", dangr: "#111" }))
  const unknown = await run(["theme", path])
  expect(
    unknown.code === 1 &&
      unknown.err ===
        `${refusal({ acent: "#000", dangr: "#111" })}\n\nFull overview: lotek --help\n\n`,
    `unknown keys in a recipe file: ${JSON.stringify(unknown.err)}`,
  )

  await rm(folder, { recursive: true, force: true })
})

// Says so when a flag does not exist, rather than ignoring it
block(async () => {
  // A misspelt flag went quietly through once, and the theme came out
  // without the radius and without a word.
  const { code, err } = await run([
    "theme",
    "--font-family=Helvetica",
    "--button-radii=2rem",
  ])

  expect(code !== 0, "an unknown flag should give an error code")
  expect(
    err.includes("--button-radii"),
    "the error message does not say which flag",
  )
})

// Rejects a value that could break out of the CSS rule it is written into
block(async () => {
  const { code, err } = await run([
    "theme",
    "--button-radius=4px; } html { display: none } :root { --x: 1",
  ])

  expect(code !== 0, "a value that closes the rule should give an error code")
  expect(
    err.includes("buttonRadius"),
    `the error message does not name the value: ${err.slice(0, 120)}`,
  )
  expect(
    !err.includes("Colours are written as hexadecimal"),
    "the error message points to the colours, and the error is not about colours",
  )
})

// Says so when the recipe sets nothing
block(async () => {
  const { code, err } = await run(["theme"])

  expect(code !== 0, "an empty theme should give an error code")
  expect(
    err.includes("empty"),
    `the error message does not say the theme is empty: ${err.slice(0, 120)}`,
  )
})

// Says so in a readable way when a colour is not a colour
block(async () => {
  const { code, err } = await run([
    "theme",
    "--accent=purple",
    "--danger=#b3261e",
    "--success=#2b6940",
    "--warning=#8a5a00",
  ])

  expect(code !== 0, "an invalid colour should give an error code")
  expect(
    err.includes("purple"),
    `the error message does not name the wrong value: ${err.slice(0, 120)}`,
  )
  expect(
    err.includes("Colours are written as hexadecimal"),
    `the error message has no hint about the colours: ${err.slice(0, 160)}`,
  )
  expect(
    !err.includes("at buildTheme"),
    "the error message shows a stack trace rather than saying what is wrong",
  )
})

/**
 * Every component can be taken over, and the copy does not point into thin
 * air.
 *
 * The rewrite swaps a relative path for the entry point in `exports`, but
 * only when the entry point exists. If it does not, the path stays as it is,
 * and the copy points to a folder that does not exist for the consumer. That
 * was written down as a risk for a long time, without anything checking it.
 *
 * Here every component the tool itself lists is taken over, and every
 * reference out of the folder is checked against `exports` in the package.
 * The exceptions are the support files, as `../lotek-shared.js`: a copy
 * has its own next to it, since the package does not export them. At
 * the end every copy is compiled with `tsc` against the package, the way a
 * consumer's build would.
 */
block(async () => {
  const exported = new Set(
    Object.keys(
      (
        JSON.parse(
          await readFile(join(packageDir, "package.json"), "utf8"),
        ) as {
          exports: Record<string, unknown>
        }
      ).exports,
    ),
  )

  const list = await run(["takeover"])
  const names = (list.err + list.out)
    .split("Components:")[1]
    ?.split("\n")[1]
    ?.split(",")
    .map((name) => name.trim())
    .filter(Boolean)

  expect(
    (names?.length ?? 0) > 10,
    `found only ${names?.length ?? 0} components to take over`,
  )

  const folder = await mkdtemp(join(tmpdir(), "lotek-takeover-"))

  for (const name of names ?? []) {
    const { code } = await run([
      "takeover",
      name,
      `--out=${join(folder, name)}`,
    ])
    expect(code === 0, `takeover ${name} exited with code ${code}`)

    const copyFolder = join(folder, name, name)
    const read = await run([
      "check",
      `--manifest=${join(copyFolder, "lotek-manifest.json")}`,
      join(copyFolder, `${(await readdir(copyFolder))[0]}`),
    ])
    expect(
      !read.err.includes("cannot be read as a manifest") &&
        !read.err.includes("Manifest not found"),
      `the fragment for ${name} could not be read: ${read.err.slice(0, 200)}`,
    )
    for (const file of await readdir(copyFolder)) {
      const content = await readFile(join(copyFolder, file), "utf8")

      for (const match of content.matchAll(
        /(?:from|@import)\s+["']([^"']+)["']/g,
      )) {
        const path = match[1] as string

        // The support files a copy gets its own of, next to it.
        const support = [
          "../lotek-host-element.js",
          "../lotek-shared.js",
          "../lotek-default-texts.js",
        ]
        if (support.includes(path)) {
          const own = path.slice("../".length).replace(/\.js$/, ".ts")
          expect(
            await readFile(join(folder, name, own), "utf8").then(
              () => true,
              () => false,
            ),
            `${name}/${file} imports ${path}, and takeover did not write ${own} next to the copy`,
          )
          continue
        }
        expect(
          !path.startsWith("../"),
          `${name}/${file} points out of the folder with "${path}", which does not exist for the consumer`,
        )
        expect(
          !path.includes("host-element"),
          `${name}/${file} imports "${path}", and a copy has its own host-element.ts`,
        )

        if (!path.startsWith("@lo-tek/interfaces")) continue

        const subpath = `.${path.slice("@lo-tek/interfaces".length)}`
        expect(
          exported.has(subpath),
          `${name}/${file} points to "${path}", which is not in exports`,
        )
      }
    }
  }

  // Every copy compiles where it is, against the package as a consumer
  // installs it: `@lo-tek/interfaces` from node_modules, through exports.
  await writeFile(join(folder, "package.json"), '{ "type": "module" }\n')
  await mkdir(join(folder, "node_modules/@lo-tek"), { recursive: true })
  await symlink(
    packageDir,
    join(folder, "node_modules/@lo-tek/interfaces"),
    "dir",
  )
  await writeFile(
    join(folder, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        strict: true,
        noEmit: true,
        module: "nodenext",
        moduleResolution: "nodenext",
        target: "es2022",
        lib: ["es2023", "dom", "dom.iterable"],
        skipLibCheck: true,
        types: [],
      },
      include: ["*/*.ts", "*/*/*.ts"],
    }),
  )
  const tsc = Bun.spawnSync(
    [
      process.execPath,
      join(packageDir, "../node_modules/typescript/bin/tsc"),
      "-p",
      folder,
    ],
    { cwd: folder },
  )
  expect(
    tsc.exitCode === 0,
    `the copies do not compile:\n${tsc.stdout.toString().slice(0, 3000)}`,
  )

  await rm(folder, { recursive: true, force: true })
})

// Takes over a component, and rewrites the references out of the folder
block(async () => {
  const folder = await mkdtemp(join(tmpdir(), "lotek-cli-"))

  const { code, err } = await run([
    "takeover",
    "button",
    `--out=${join(folder, "ui")}`,
  ])

  const files = await readdir(join(folder, "ui/button"))
  const source = await readFile(join(folder, "ui/button/button.ts"), "utf8")

  expect(code === 0, `takeover button exited with code ${code}`)
  expect(
    files.includes("button.ts") && files.includes("button.css"),
    `the copy is missing files: ${files.join(", ")}`,
  )
  expect(
    !files.some((file) => file.includes(".test.")),
    "the tests came along in the copy",
  )
  // What the builder functions share is the copy's own, next to it, and not
  // the package's: `./shared` is not an entry point.
  expect(
    source.includes('from "../lotek-shared.js"') &&
      !source.includes("@lo-tek/interfaces/shared"),
    "the copy of the button does not import its own shared.ts",
  )
  expect(
    (await readFile(join(folder, "ui/lotek-shared.ts"), "utf8").catch(() => ""))
      .length > 0,
    "takeover button did not write ui/shared.ts",
  )
  expect(
    err.includes("is now yours"),
    "the output does not say the copy is the consumer's responsibility",
  )

  // The copy has a new name, and a fragment of the manifest with that name.
  expect(
    source.includes('"app-button"') && !source.includes('"lt-button"'),
    "the copy is still called lt-button",
  )
  const css = await readFile(join(folder, "ui/button/button.css"), "utf8")
  expect(
    css.includes(".app-button") && css.includes("var(--lt-"),
    "the style sheet did not get a new name, or lost the variables from the theme",
  )
  expect(
    files.includes("lotek-manifest.json"),
    "the fragment of the manifest was not written",
  )
  const ownFragment = JSON.parse(
    await readFile(join(folder, "ui/button/lotek-manifest.json"), "utf8"),
  )
  expect(
    ownFragment.schemaVersion === 2,
    `the fragment of the manifest has schemaVersion ${ownFragment.schemaVersion}, and the command writes 2`,
  )
  const fragment = `--manifest=${join(folder, "ui/button/lotek-manifest.json")}`
  const page = join(folder, "page.html")
  await writeFile(
    page,
    '<button class="app-button" data-variant="wrong">x</button>\n',
  )
  const withFragment = await run(["check", fragment, page])
  expect(
    withFragment.code !== 0 && withFragment.out.includes("data-variant"),
    "the check with the fragment did not see the mistake in the markup for the copy",
  )
  // A fragment written by an older command line has schemaVersion 1, and is
  // read as before. One from a newer command line is refused, with the
  // version it has and the ones this command line understands.
  for (const [schemaVersion, taken] of [
    [1, true],
    [2, true],
    [3, false],
  ] as const) {
    const other = join(folder, `version-${schemaVersion}.json`)
    await writeFile(other, JSON.stringify({ ...ownFragment, schemaVersion }))
    const answer = await run(["check", `--manifest=${other}`, page])
    // Without the path, which has digits of its own.
    const said = (answer.out + answer.err).replaceAll(other, "")
    expect(
      taken
        ? answer.out.includes("data-variant")
        : answer.code !== 0 &&
            said.includes("schemaVersion 3") &&
            /\b1\b/.test(said.replace("schemaVersion 3", "")) &&
            /\b2\b/.test(said.replace("schemaVersion 3", "")),
      `check with a fragment of schemaVersion ${schemaVersion}: ${said.slice(0, 300)}`,
    )
  }
  const withoutFragment = await run(["check", page])
  expect(
    withoutFragment.code === 0,
    "the check without the fragment should have left app-button alone",
  )
  const merged = await run(["manifest", fragment])
  expect(
    merged.code === 0 &&
      merged.out.includes('"app-button"') &&
      merged.out.includes('"lt-button"'),
    "manifest with the fragment does not have both the copy and LO-TEK's own classes",
  )
  const manifestFile = join(folder, "build/lotek/manifest.json")
  const written = await run(["manifest", fragment, `--out=${manifestFile}`])
  expect(
    written.code === 0 &&
      (await readFile(manifestFile, "utf8")) === `${merged.out}`,
    "manifest --out wrote something other than what is in standard output",
  )
  const wrongArgument = await run(["manifest", "form.html"])
  expect(
    wrongArgument.code !== 0 && wrongArgument.err.includes("form.html"),
    "manifest with a file instead of a flag was not reported",
  )
  const unknown = await run([
    "check",
    `--manifest=${join(folder, "does-not-exist.json")}`,
    page,
  ])
  expect(
    unknown.code !== 0 && unknown.err.includes("does-not-exist.json"),
    "a manifest that does not exist was not reported",
  )

  // The copy is not overwritten unless asked.
  await writeFile(join(folder, "ui/button/button.ts"), "// my own version\n")
  const again = await run(["takeover", "button", `--out=${join(folder, "ui")}`])
  const after = await readFile(join(folder, "ui/button/button.ts"), "utf8")

  expect(again.code !== 0, "a copy that already existed was overwritten")
  expect(
    after.startsWith("// my own version"),
    "the changes in the copy were lost",
  )

  const forced = await run([
    "takeover",
    "button",
    `--out=${join(folder, "ui")}`,
    "--overwrite",
  ])
  const replaced = await readFile(join(folder, "ui/button/button.ts"), "utf8")

  expect(forced.code === 0, "--overwrite did not work")
  expect(
    replaced.includes("BUTTON_CLASS"),
    "the copy was not replaced with --overwrite",
  )

  // A switch takes no value: `--overwrite=no` must not overwrite.
  const valued = await run([
    "takeover",
    "button",
    `--out=${join(folder, "ui")}`,
    "--overwrite=no",
  ])
  expect(
    valued.code !== 0 && valued.err.includes("--overwrite takes no value"),
    `--overwrite=no gave code ${valued.code}: ${JSON.stringify(valued.err)}`,
  )

  await rm(folder, { recursive: true, force: true })
})

/*
 * A copy of a web component gets its own host-element.ts, next to it in the
 * folder in --out, and imports it from there. The copies in one folder share
 * it: a second copy leaves the one that is there, and one that has been
 * changed is kept unless --overwrite is given.
 */
block(async () => {
  const folder = await mkdtemp(join(tmpdir(), "lotek-host-"))
  const out = `--out=${join(folder, "ui")}`
  const shared = join(folder, "ui/lotek-host-element.ts")
  const read = (path: string) => readFile(path, "utf8").catch(() => "")

  const first = await run(["takeover", "dialog", out])
  const written = await read(shared)
  const dialog = await read(join(folder, "ui/dialog/lt-dialog.ts"))
  expect(
    first.code === 0 && written.includes("export const HostElement"),
    `takeover dialog did not write ui/host-element.ts: ${first.err.slice(0, 300)}`,
  )
  expect(
    dialog.includes('from "../lotek-host-element.js"') &&
      !dialog.includes("@lo-tek/interfaces/host-element"),
    "the copy of the dialog does not import its own host-element.ts",
  )
  expect(
    !written.includes('from "./events.js"'),
    "the copy of host-element.ts points to events.js, which is not in the folder",
  )
  // What the builders share comes along the same way, so the copy imports
  // nothing from the package but its entry points.
  const builder = await read(join(folder, "ui/dialog/dialog.ts"))
  expect(
    builder.includes('from "../lotek-shared.js"') &&
      (await read(join(folder, "ui/lotek-shared.ts"))).includes("attributes"),
    `the copy of the dialog does not import its own shared.ts: ${first.err.slice(0, 300)}`,
  )

  const second = await run(["takeover", "popover", out])
  expect(
    second.code === 0 && (await read(shared)) === written,
    "a second copy in the folder did not leave host-element.ts as it was",
  )

  await writeFile(shared, `${written}// mine\n`)
  const changed = await run(["takeover", "connection-status", out])
  expect(
    changed.code === 0 && (await read(shared)).endsWith("// mine\n"),
    "a host-element.ts that had been changed was overwritten without --overwrite",
  )
  expect(
    changed.err.includes("host-element.ts") &&
      changed.err.includes("--overwrite"),
    `the output does not say that host-element.ts was left as it was: ${changed.err.slice(0, 400)}`,
  )
  const forced = await run([
    "takeover",
    "connection-status",
    out,
    "--overwrite",
  ])
  expect(
    forced.code === 0 && (await read(shared)) === written,
    "--overwrite did not replace a host-element.ts that had been changed",
  )
  // Every copy in the folder is built on it, so the run says so, and keeps
  // what was there.
  expect(
    forced.err.includes("Replaced") &&
      forced.err.includes("host-element.ts") &&
      forced.err.includes("differed") &&
      (await read(join(folder, "ui/lotek-host-element.ts.old"))).endsWith(
        "// mine\n",
      ),
    `--overwrite replaced host-element.ts without saying so, or did not keep the old one: ${forced.err.slice(0, 400)}`,
  )
  // The same text with CRLF, as Git on Windows checks it out, is not a change.
  // On Windows the package is checked out with CRLF already, so the line
  // endings are made LF first; `\r\r\n` would be a real difference.
  await writeFile(
    shared,
    written.replaceAll("\r\n", "\n").replaceAll("\n", "\r\n"),
  )
  const crlf = await run(["takeover", "dialog", out, "--overwrite"])
  expect(
    crlf.code === 0 &&
      !crlf.err.includes("differ") &&
      (await read(shared)).includes("\r\n"),
    `host-element.ts with CRLF was taken for a changed one: ${crlf.err.slice(0, 400)}`,
  )

  // The texts a web component writes into the page come along too.
  const texts = join(folder, "texts")
  const toast = await run(["takeover", "toast", `--out=${texts}`])
  expect(
    toast.code === 0 &&
      (await read(join(texts, "toast/lt-toast.ts"))).includes(
        'from "../lotek-default-texts.js"',
      ) &&
      (await read(join(texts, "lotek-default-texts.ts"))).includes(
        "DEFAULT_TEXTS",
      ),
    `the copy of the toast does not import its own default-texts.ts: ${toast.err.slice(0, 300)}`,
  )

  // A component without a web component needs none.
  const plain = join(folder, "plain")
  await run(["takeover", "button", `--out=${plain}`])
  expect(
    (await read(join(plain, "lotek-host-element.ts"))) === "",
    "takeover button wrote a host-element.ts it does not use",
  )

  await rm(folder, { recursive: true, force: true })
})

// Without npm a browser reads `@import "@lo-tek/interfaces/input.css"` as a
// path next to the stylesheet, which does not exist. The copy's stylesheet
// builds on lotek.css instead, which such a page links. With npm a build step
// resolves the name, and the import stays. A package.json is named as the
// working directory reaches it, not with the whole path.
block(async () => {
  const folder = await mkdtemp(join(tmpdir(), "lotek-takeover-page-"))
  const site = join(folder, "site")
  await mkdir(site, { recursive: true })
  // On Windows the paths are printed with a backslash, as written there.
  const slashed = (text: string) => text.replaceAll("\\", "/")
  const bare = await run(["takeover", "search", "--out=ui"], site)
  const css = await readFile(join(site, "ui/search/search.css"), "utf8")
  expect(
    bare.code === 0 &&
      !css.includes("@import") &&
      css.includes("lotek.css") &&
      css.includes("app-search"),
    `the copy of search.css without npm imports the package by name: ${css.slice(0, 200)}`,
  )
  expect(
    slashed(bare.err).includes(
      "Link lotek.css and the copy's search.css, in ui/search/, from where the server serves them.",
    ) && !bare.err.includes("input.css → "),
    `takeover without npm does not say the stylesheet builds on lotek.css: ${bare.err}`,
  )

  // The builder function's imports of the package by name load with an
  // import map, from the package's dist/, which only a build step resolved.
  const { version } = await Bun.file(join(packageDir, "package.json")).json()
  expect(
    bare.err.includes(
      `"@lo-tek/interfaces/input": "https://cdn.jsdelivr.net/npm/@lo-tek/interfaces@${version}/dist/components/css/input/input.js"`,
    ) && bare.err.includes("Compile the copy's .ts files"),
    `takeover without npm does not say how the copy's script runs: ${bare.err}`,
  )
  // A server on the JVM has lotek.css and dist/ from the WebJar.
  const server = join(folder, "server")
  await mkdir(server, { recursive: true })
  await writeFile(join(server, "build.gradle.kts"), "plugins {}\n")
  const jvm = await run(["takeover", "search", "--out=ui"], server)
  expect(
    jvm.err.includes("Link lotek.css, LotekWebJar.CSS, and") &&
      jvm.err.includes("${LotekWebJar.ROOT}/dist/components/css/input/input.js"),
    `takeover in a Gradle project does not name the WebJar: ${jvm.err}`,
  )

  // An element and a class of the same name are both named, once each.
  const summary = await run(["takeover", "error-summary", "--out=ui"], site)
  expect(
    summary.err.includes(
      "The copy has the element <app-error-summary> and the classes app-error-summary and ",
    ),
    `takeover error-summary does not tell the element from the class: ${summary.err}`,
  )

  const app = join(folder, "app")
  await mkdir(join(app, "web"), { recursive: true })
  await writeFile(
    join(app, "package.json"),
    '{ "dependencies": { "@lo-tek/interfaces": "1" } }\n',
  )
  // Of the imports that load the original, the output names the ones the
  // project's sources have.
  await mkdir(join(app, "web/src"), { recursive: true })
  await writeFile(
    join(app, "web/src/main.ts"),
    'import "@lo-tek/interfaces/search.css"\n',
  )
  const npm = await run(["takeover", "search", "--out=ui"], join(app, "web"))
  expect(
    (await readFile(join(app, "web/ui/search/search.css"), "utf8")).includes(
      '@import "@lo-tek/interfaces/input.css";',
    ),
    "the copy of search.css in an npm project lost its import",
  )
  // On Windows the sources are not read, since Node's WASI listed no folder
  // there, and every import is named.
  expect(
    process.platform === "win32" ||
      (npm.err.includes("uses it:\n  @lo-tek/interfaces/search.css\n") &&
        !npm.err.includes("  @lo-tek/interfaces/search\n")),
    `takeover names imports of the original the project does not have: ${npm.err}`,
  )

  // Installed under another name from a tarball, without `npm:`: the
  // project imports it by that name, and a build step resolves it.
  const tarball = join(folder, "tarball")
  await mkdir(join(tarball, "node_modules/ui"), { recursive: true })
  await writeFile(
    join(tarball, "package.json"),
    '{ "dependencies": { "ui": "file:../lo-tek-interfaces.tgz" } }\n',
  )
  await writeFile(
    join(tarball, "node_modules/ui/package.json"),
    '{ "name": "@lo-tek/interfaces", "version": "1.0.0" }\n',
  )
  const aliased = await run(["takeover", "search", "--out=ui-copy"], tarball)
  expect(
    (
      await readFile(join(tarball, "ui-copy/search/search.css"), "utf8")
    ).includes('@import "@lo-tek/interfaces/input.css";') &&
      aliased.err.includes("under the name ui"),
    `a package installed as ui from a tarball was taken for a project without npm: ${aliased.err}`,
  )

  const broken = join(folder, "broken")
  await mkdir(join(broken, "web"), { recursive: true })
  await writeFile(join(broken, "package.json"), "{ not json\n")
  const unreadable = await run(
    ["takeover", "search", "--out=ui"],
    join(broken, "web"),
  )
  expect(
    slashed(unreadable.err).includes("../package.json could not be read") &&
      !slashed(unreadable.err).includes(slashed(broken)),
    `takeover names the package.json with its whole path: ${unreadable.err}`,
  )

  await rm(folder, { recursive: true, force: true })
})

// With the style sheets, the check also reports what they do not style
block(async () => {
  const folder = await mkdtemp(join(tmpdir(), "lotek-css-"))
  const page = join(folder, "page.html")
  await writeFile(
    page,
    '<button class="lt-button" data-variant="ghost">x</button>\n<div class="lt-card">y</div>\n',
  )
  await writeFile(join(folder, "app.css"), '@import "button.css";\n')
  await writeFile(join(folder, "button.css"), ".lt-button { }\n")

  const whole = await run([
    "check",
    `--css=${join(packageDir, "dist/lotek.css")}`,
    page,
  ])
  expect(
    whole.code === 0,
    `with all of lotek.css the page should have been clean: ${whole.out}${whole.err}`,
  )

  const partial = await run(["check", `--css=${join(folder, "app.css")}`, page])
  expect(
    partial.code !== 0 &&
      partial.out.includes('data-variant="ghost"') &&
      partial.out.includes("lt-card"),
    `a style sheet that styles only the button should have given two findings: ${partial.out}`,
  )

  const gone = await run(["check", `--css=${join(folder, "gone.css")}`, page])
  expect(
    gone.code !== 0 && gone.err.includes("gone.css"),
    "a style sheet that does not exist was not reported",
  )
  await rm(folder, { recursive: true, force: true })
})

// `@import` from a package follows `exports`, as a bundler does
block(async () => {
  /*
   * The path in `@import "@lo-tek/interfaces/lotek.css"` is a name in
   * `exports`, not a file in the package: the file is in `dist/`. The check
   * looked it up as a file, found nothing and reported every class as
   * unstyled. The packages are in a `node_modules` above the style sheet, and
   * the command runs from another folder, so the lookup goes from the style
   * sheet and not from the working directory.
   */
  const folder = await mkdtemp(join(tmpdir(), "lotek-css-"))
  const lotek = join(folder, "node_modules/@lo-tek/interfaces")
  await cp(join(packageDir, "dist/lotek.css"), join(lotek, "dist/lotek.css"))
  await writeFile(
    join(lotek, "package.json"),
    JSON.stringify({
      name: "@lo-tek/interfaces",
      exports: { "./lotek.css": "./dist/lotek.css" },
    }),
  )
  // A conditions object, which packages with both `style` and `default` use.
  // The file is lotek.css again, so the page is clean only if it is found.
  const theme = join(folder, "node_modules/theme")
  await cp(join(packageDir, "dist/lotek.css"), join(theme, "lib/theme.css"))
  await writeFile(
    join(theme, "package.json"),
    JSON.stringify({
      name: "theme",
      exports: { "./theme.css": { style: "./lib/theme.css" } },
    }),
  )
  const styles = join(folder, "src/styles")
  await mkdir(styles, { recursive: true })
  await writeFile(
    join(styles, "app.css"),
    '@import "@lo-tek/interfaces/lotek.css";\n',
  )
  await writeFile(join(styles, "theme.css"), '@import "theme/theme.css";\n')
  // A pattern in `exports`, and a package imported by name alone.
  const star = join(folder, "node_modules/star")
  await cp(join(packageDir, "dist/lotek.css"), join(star, "dist/all.css"))
  await writeFile(
    join(star, "package.json"),
    JSON.stringify({ name: "star", exports: { "./*": "./dist/*" } }),
  )
  await writeFile(join(styles, "star.css"), '@import "star/all.css";\n')
  const bare = join(folder, "node_modules/bare")
  await cp(join(packageDir, "dist/lotek.css"), join(bare, "all.css"))
  await writeFile(
    join(bare, "package.json"),
    JSON.stringify({ name: "bare", exports: { ".": "./all.css" } }),
  )
  await writeFile(join(styles, "bare.css"), '@import "bare";\n')
  const page = join(folder, "page.html")
  await writeFile(
    page,
    '<button class="lt-button" data-variant="ghost">x</button>\n<div class="lt-card">y</div>\n',
  )

  for (const sheet of ["app.css", "theme.css", "star.css", "bare.css"]) {
    for (const from of [folder, styles, tmpdir()]) {
      const answer = await run(
        ["check", `--css=${join(styles, sheet)}`, page],
        from,
      )
      expect(
        answer.code === 0,
        `@import from a package in ${sheet} was not followed, run from ${from}: ${answer.out}${answer.err}`,
      )
    }
  }

  // A relative path is a file, not a package. `../all.css` does not exist
  // next to the style sheet, and must not be found elsewhere in the project.
  await mkdir(join(folder, "src"), { recursive: true })
  await cp(join(packageDir, "dist/lotek.css"), join(folder, "all.css"))
  await writeFile(join(folder, "package.json"), "{}")
  await writeFile(join(styles, "relative.css"), '@import "../all.css";\n')
  const relative = await run([
    "check",
    `--css=${join(styles, "relative.css")}`,
    page,
  ])
  expect(
    relative.code !== 0,
    "a relative @import that does not exist was taken from elsewhere in the project",
  )
  await rm(folder, { recursive: true, force: true })
})

// The brand colours have a digit in the flag name, and were read as file names
block(async () => {
  const without = await run(["theme", "--accent=#7c3aed"])
  const withBrand = await run(["theme", "--accent=#7c3aed", "--brand1=#aa3366"])

  expect(withBrand.code === 0, `--brand1 exited with code ${withBrand.code}`)
  expect(
    withBrand.out.includes("--lt-color-brand1-fill") &&
      withBrand.out !== without.out,
    "--brand1 did not change the theme",
  )
})

// A flag without an equals sign stops, rather than writing to the default folder
block(async () => {
  const folder = await mkdtemp(join(tmpdir(), "lotek-takeover-"))
  const { code, err } = await run([
    "takeover",
    "button",
    "--out",
    join(folder, "ui"),
  ])

  expect(
    code !== 0,
    "takeover with --out without an equals sign should give an error code",
  )
  expect(
    err.includes("--out") && err.includes("="),
    "the error message does not say that --out has no value",
  )
  await rm(folder, { recursive: true, force: true })
})

// The same goes for theme after a recipe file. `--out theme.css` was read as
// two more file names, the theme went to standard output and no file was
// written, and `--accent #f00` quietly disappeared behind the colour in the
// file.
block(async () => {
  const folder = await mkdtemp(join(tmpdir(), "lotek-theme-"))
  const recipe = join(folder, "recipe.json")
  await writeFile(recipe, JSON.stringify({ accent: "#7c3aed" }))
  const theme = join(folder, "theme.css")

  for (const [flag, value] of [
    ["--out", theme],
    ["--accent", "#ff0000"],
  ] as const) {
    const { code, out, err } = await run(["theme", recipe, flag, value])
    expect(
      code === 1,
      `theme with ${flag} without an equals sign should give an error code, gave ${code}`,
    )
    expect(
      out === "",
      `theme with ${flag} without an equals sign wrote a theme anyway`,
    )
    expect(
      err.includes(`"${flag}" has no value`),
      `the error message does not say that ${flag} has no value: ${err}`,
    )
  }
  expect(
    !(await readFile(theme).then(
      () => true,
      () => false,
    )),
    "theme wrote a file even though --out had no equals sign",
  )

  const two = await run(["theme", recipe, recipe])
  expect(two.code === 1, `theme with two recipes should give an error code`)
  expect(
    two.err.includes("one recipe"),
    `theme with two recipes did not say what was wrong: ${two.err}`,
  )
  await rm(folder, { recursive: true, force: true })
})

// An unknown flag with an equals sign also stops takeover and agent.
// `--outt=` put the copy quietly in the default folder, and `--framwork=`
// gave the templates rulebook.
block(async () => {
  const folder = await mkdtemp(join(tmpdir(), "lotek-takeover-"))
  const takeover = await run(["takeover", "button", "--outt=src/ui"], folder)
  expect(takeover.code === 1, `takeover with --outt should give an error code`)
  expect(
    takeover.err.includes("Unknown flag: --outt"),
    `takeover with --outt did not say the flag is unknown: ${takeover.err}`,
  )
  expect(
    (await readdir(folder)).length === 0,
    "takeover with an unknown flag wrote a copy anyway",
  )

  const agent = await run(["agent", "--framwork=react"], folder)
  expect(agent.code === 1, `agent with --framwork should give an error code`)
  expect(
    agent.out === "" && agent.err.includes("Unknown flag: --framwork"),
    `agent with --framwork did not say the flag is unknown: ${agent.err}`,
  )
  await rm(folder, { recursive: true, force: true })
})

// Says which components exist when the name is unknown
block(async () => {
  const { code, err } = await run(["takeover", "buton"])

  expect(code !== 0, "an unknown component name should give an error code")
  expect(
    err.includes("buton") && err.includes("button"),
    "the error message does not list the components that exist",
  )
})

// Prints the help without arguments, and when someone asks for it, also after a
// command. `agent -h` wrote the rulebook, and `lsp --help` waited for an editor.
// After a command it is the help for that command: `takeover --help` printed
// the help for all of them.
block(async () => {
  const commands = [
    ["agent"],
    ["check"],
    ["check", "form.html"],
    ["check-theme"],
    ["lsp"],
    ["manifest"],
    ["takeover"],
    ["takeover", "button"],
    ["theme"],
  ]
  for (const args of [
    [],
    ["--help"],
    ["-h"],
    ["help"],
    ...commands.flatMap((c) => [
      [...c, "--help"],
      [...c, "-h"],
    ]),
  ]) {
    const { code, out, err } = await run(args)
    expect(err === "", `"${args.join(" ")}" wrote an error: ${err}`)

    expect(
      code === 0,
      `"${args[0] ?? "without arguments"}" exited with code ${code}`,
    )
    const command = commands.some((c) => c[0] === args[0])
      ? args[0]
      : undefined
    expect(
      command
        ? out.startsWith(`lotek ${command}\n\n  ${command} `) &&
            !out.includes(command === "theme" ? "\n  takeover " : "\n  theme ")
        : out.includes("\n  takeover ") && out.includes("\n  theme "),
      `"${args.join(" ")}" does not give the help for ${command ?? "every command"}: ${out.slice(0, 80)}`,
    )
  }
})

// The version is the one of the package, and not of the program.
block(async () => {
  const { version } = await Bun.file(join(packageDir, "package.json")).json()
  for (const flag of ["--version", "-V"]) {
    const { code, out } = await run([flag])
    expect(
      code === 0 && out.trim() === `lotek ${version}`,
      `${flag} answers ${code} "${out.trim()}", not "lotek ${version}"`,
    )
  }
})

// A word after `agent` is not taken for nothing.
block(async () => {
  const { code, out, err } = await run(["agent", "react"])
  expect(code === 1 && out === "", `"agent react" answers ${code} and text`)
  expect(
    err.includes("--framework=<name>"),
    `"agent react" does not say how a rulebook is chosen: ${err}`,
  )
})

// The name of the rule is last on the line, and is what keeps the finding.
block(async () => {
  const folder = await mkdtemp(join(tmpdir(), "lotek-rule-"))
  const wrong = '<div class="lt-modal"></div>\n'
  await writeFile(join(folder, "a.html"), wrong)
  const { out } = await run(["check", "a.html"], folder)
  const rule = /^a\.html:1:13: warning: .* \[([a-z-]+)\]$/m.exec(out)?.[1]
  expect(rule === "unknown-class", `the finding does not name its rule: ${out}`)
  await writeFile(
    join(folder, "a.html"),
    `<!-- lotek-ignore-next ${rule} -->\n${wrong}`,
  )
  const kept = await run(["check", "a.html"], folder)
  expect(
    kept.code === 0,
    `the rule on the line does not keep the finding: ${kept.out}`,
  )
})

/*
 * The help names every rulebook `agent --framework=<name>` can write.
 *
 * The names are read from the folder the rulebooks are in, so one that is
 * added is held too: the help listed six while there were seven, and the one
 * who read it could not know the seventh existed.
 */
block(async () => {
  const books = (await readdir(join(packageDir, "agent")))
    .filter((file) => file.endsWith(".md"))
    .map((file) => file.slice(0, -".md".length))
    .sort()
  expect(books.length > 5, `found only ${books.length} rulebooks in agent/`)

  const { out } = await run(["--help"])
  // The list after "Names:", up to the full stop, across the line break.
  const named = (/Names:([^.]*)\./.exec(out)?.[1] ?? "")
    .split(",")
    .map((name) => name.trim())
    .filter((name) => name !== "")
    .sort()
  expect(
    named.join(", ") === books.join(", "),
    `the help names the rulebooks ${named.join(", ")}, and there are ${books.join(", ")}`,
  )
})

/*
 * The help says what each corner flag sets, and that is what the core sets.
 * The lists are read from the core's source, and every name in one must be
 * in the lines of its flag, as words: `skip-link` is "skip link" there, and
 * `textarea` "text area", so both are compared without spaces and hyphens.
 */
block(async () => {
  const core = await readFile(
    join(packageDir, "../core/src/theme/mod.rs"),
    "utf8",
  )
  const list = (name: string) =>
    [
      ...(
        new RegExp(`const ${name}: \\[&str; \\d+\\] = \\[([^\\]]*)\\]`).exec(
          core,
        )?.[1] ?? ""
      ).matchAll(/"([a-z-]+)"/g),
    ].map((m) => m[1])
  const { out } = await run(["--help"])
  const squashed = (text: string) => text.toLowerCase().replace(/[\s-]+/g, "")
  for (const [flag, name] of [
    ["--button-radius", "BUTTONS"],
    ["--field-radius", "FIELDS"],
    ["--surface-radius", "SURFACES"],
  ]) {
    const components = list(name)
    expect(
      components.length >= 3,
      `found only ${components.length} components in ${name} in the core`,
    )
    // The lines of the flag: from it to the next flag.
    const lines = squashed(
      new RegExp(`${flag}=[\\s\\S]*?(?=\\n\\s+--[a-z])`).exec(out)?.[0] ?? "",
    )
    const missing = components.filter((c) => !lines.includes(squashed(c)))
    expect(
      lines !== "" && missing.length === 0,
      `the help for ${flag} does not name ${missing.join(", ") || "anything"}, which the core sets with it`,
    )
  }
})

// The old Norwegian verbs and help flags are gone, not kept as aliases
block(async () => {
  for (const old of [
    "sjekk",
    "sjekk-tema",
    "overta",
    "tema",
    "hjelp",
    "--hjelp",
  ]) {
    const { code } = await run([old])
    expect(
      code === 1,
      `"${old}" should be an unknown command, gave code ${code}`,
    )
  }
})

// Says so about an unknown command instead of reading it as a file name
block(async () => {
  const { code, err } = await run(["build"])

  expect(code !== 0, "an unknown command should give an error code")
  expect(
    err.includes("build") && !err.includes("ENOENT"),
    `the error message is a stack trace instead of an explanation: ${err.slice(0, 80)}`,
  )
})

// Says so about a theme file that does not exist, or is not JSON
block(async () => {
  const gone = await run(["theme", "does-not-exist.json"])

  expect(
    gone.code !== 0,
    "a theme file that does not exist should give an error code",
  )
  expect(
    gone.err.includes("does-not-exist.json") && !gone.err.includes("ENOENT"),
    `the error message is a stack trace: ${gone.err.slice(0, 80)}`,
  )

  const folder = await mkdtemp(join(tmpdir(), "lotek-cli-"))
  const path = join(folder, "invalid.json")
  await writeFile(path, "{not json")

  const invalid = await run(["theme", path])

  expect(invalid.code !== 0, "invalid JSON should give an error code")
  expect(
    invalid.err.includes("JSON"),
    `the error message does not say the file is not JSON: ${invalid.err.slice(0, 80)}`,
  )

  // The file is read as `JSON.parse` reads it, as the TypeScript version did:
  // numbers and strings that are not JSON are rejected, at a lower level too.
  for (const [name, text] of [
    ["a leading zero", '{"typography":{"weights":{"bold":0700}}}'],
    ["a trailing point", '{"typography":{"lineHeights":{"default":1.}}}'],
    ["a control character", '{"accent":"#7c3aed\u0001"}'],
    ["deep nesting", `{"shape":${"[".repeat(100_000)}`],
  ]) {
    await writeFile(path, text)
    const answer = await run(["theme", path])
    expect(
      answer.code === 1 && answer.err.includes("is not valid JSON"),
      `a recipe with ${name} should have been invalid JSON, gave ${answer.code}: ${answer.err.slice(0, 120)}`,
    )
  }

  // When a key appears twice, the last one wins, as in `JSON.parse`.
  await writeFile(path, '{"accent":"#ff0000","accent":"#0000ff"}')
  const twice = await run(["theme", path])
  const blue = await run(["theme", "--accent=#0000ff"])
  expect(
    twice.code === 0 && twice.out === blue.out,
    "a key that appears twice in the recipe did not get the last value",
  )

  await rm(folder, { recursive: true, force: true })
})

// `check`: files that match give 0, one finding gives 1 with file, line and column
block(async () => {
  const folder = await mkdtemp(join(tmpdir(), "lotek-cli-"))
  const right = join(folder, "right.html")
  const wrong = join(folder, "wrong.html")
  await writeFile(
    right,
    `<lt-field id="f"><label for="name">Name</label><input class="lt-input" name="name" id="name"></lt-field>\n`,
  )
  await writeFile(
    wrong,
    `<p>Hello</p>\n<button class="lt-buton">Save</button>\n<lt-dialog-header>Title</lt-dialog-header>\n`,
  )

  const clean = await run(["check", right])
  expect(
    clean.code === 0,
    `check of right markup exited with code ${clean.code}`,
  )
  expect(
    clean.out.includes("The markup matches LO-TEK in 1 file."),
    `check does not say the markup matches: ${clean.out}`,
  )

  const found = await run(["check", wrong, right])
  expect(found.code === 1, `check with findings exited with code ${found.code}`)
  expect(
    found.out.includes(`${wrong}:2:`) && found.out.includes("lt-buton"),
    `the finding is not given with file and line: ${found.out.slice(0, 160)}`,
  )
  expect(
    found.out.includes(`${wrong}:3:`) && found.out.includes("lt-dialog-header"),
    "the element that does not exist was not reported on line 3",
  )
  expect(
    /: (warning|error): /.test(found.out),
    `the findings have no severity label: ${found.out.slice(0, 160)}`,
  )
  expect(
    found.err.includes("2 findings in 2 files."),
    `the summary does not count the findings and files: ${found.err}`,
  )
  expect(!found.out.includes("right.html:"), "the right file got a finding")

  // A note is written, and does not make the run fail. Beside a finding it is
  // counted for itself.
  const noted = join(folder, "noted.html")
  await writeFile(
    noted,
    `<label class="lt-label" data-required="symbol" for="a">Codename</label>\n<input class="lt-input" id="a">\n`,
  )
  const note = await run(["check", "--rendered", noted])
  expect(note.code === 0, `check with only a note exited with ${note.code}`)
  expect(
    note.out.includes(`${noted}:1:`) &&
      note.out.includes(": info: ") &&
      note.out.includes("The markup matches LO-TEK in 1 file, with 1 note."),
    `the note and the summary are not written: ${note.out}`,
  )
  const both = await run(["check", "--rendered", noted, wrong])
  expect(
    both.code === 1 && both.err.includes("2 findings and 1 note in 2 files."),
    `the note is not counted for itself: ${both.code}, ${both.err}`,
  )

  // In a script the HTML in the strings is checked, with the position in the
  // file, and the code around it is not.
  const script = join(folder, "page.ts")
  await writeFile(
    script,
    [
      "type Row = Array<lt-nothing>",
      "// <lt-nothing>",
      // biome-ignore lint/suspicious/noTemplateCurlyInString: the holes are part of the file.
      'export const row = (r) => html`<li class="${r > 1 ? "lt-odd" : ""}">${r}</li>',
      '  <b class="lt-buton">Save</b>`',
      "export const open = '<lt-nothing>' + name",
      "",
    ].join("\n"),
  )
  const strings = await run(["check", script])
  expect(
    strings.code === 1 &&
      strings.out.includes(`${script}:4:13: `) &&
      strings.out.includes(`${script}:5:23: `) &&
      strings.err.includes("2 findings in 1 file."),
    `the strings in a script are not checked as they stand: ${strings.out}${strings.err}`,
  )
  // A glob over code without markup has checked nothing, and says so.
  const code = join(folder, "code.ts")
  await writeFile(code, "export const one: Array<lt-nothing> = 1\n")
  const nothing = await run(["check", code])
  expect(
    nothing.code === 1 && nothing.err.includes("No markup to check"),
    `a script without HTML in it passed: ${nothing.out}${nothing.err}`,
  )
  expect(
    (await run(["check", code, right])).code === 0,
    "a script without HTML beside a page is not an error",
  )
  // An empty file beside it is nothing more to check, also with a file that
  // cannot be read.
  const none = join(folder, "none.html")
  await writeFile(none, "")
  for (const files of [
    [none, code],
    [code, none, join(folder, "not-there.html")],
  ]) {
    const { code: exit, out, err } = await run(["check", ...files])
    expect(
      exit === 1 &&
        err.includes("No markup to check") &&
        !out.includes("matches"),
      `an empty file beside a script without HTML in it passed: ${out}${err}`,
    )
  }
  // JSX is markup outside the strings, and is read as it stands.
  const jsx = join(folder, "app.js")
  await writeFile(jsx, "export const a = <p><lt-nothing></lt-nothing></p>\n")
  expect(
    (await run(["check", jsx])).out.includes(`${jsx}:1:22: `),
    "the JSX in a .js file is not read",
  )

  // From standard input, the way a test in an app sends the HTML the server makes
  const child = Bun.spawn([...COMMAND, "check"], {
    env: ENVIRONMENT,
    stdin: new Blob([`<lt-popover placemnet="top-start"></lt-popover>`]),
    stdout: "pipe",
    stderr: "pipe",
  })
  runCount += 1
  const [stdinOut, stdinCode] = await Promise.all([
    new Response(child.stdout).text(),
    child.exited,
  ])
  expect(
    stdinCode === 1,
    `check from standard input exited with code ${stdinCode}`,
  )
  expect(
    stdinOut.includes("stdin:1:") && stdinOut.includes("placement"),
    `the finding from standard input is missing: ${stdinOut.slice(0, 120)}`,
  )

  const gone = await run([
    "check",
    join(folder, "does-not-exist.html"),
    join(folder, "nor-this.html"),
  ])
  expect(
    gone.code === 1,
    "a file that does not exist should give an error code",
  )
  expect(
    gone.err.includes("File not found") &&
      gone.err.includes("does-not-exist.html") &&
      gone.err.includes("nor-this.html"),
    "both missing files should have been named",
  )
  expect(
    !gone.out.includes("matches"),
    `no file was read, and the markup is said to match: ${gone.out}`,
  )

  // A missing file does not hide what is found in the others, and is an error
  // also when the others are right.
  const missing = join(folder, "does-not-exist.html")
  const beside = await run(["check", missing, wrong])
  expect(
    beside.code === 1 &&
      beside.out.includes("lt-buton") &&
      beside.err.includes("2 findings in 1 file") &&
      beside.err.includes("File not found"),
    `a missing file hid the finding in the other: ${beside.out} ${beside.err}`,
  )
  const alone = await run(["check", missing, right])
  expect(
    alone.code === 1 && alone.err.includes("File not found"),
    `a missing file beside one that is right gave exit code ${alone.code}: ${alone.err}`,
  )

  // The name of the file says how it is read: the same text is right in JSX
  // and wrong in HTML, where the slash does not close the button.
  const markup =
    '<button aria-label="Close" onClick={() => close()} /><a href="/jobs">Jobs</a>'
  for (const [name, findings] of [
    ["a.tsx", 0],
    // A .js file can have JSX in it, and is then read like .jsx.
    ["a.js", 0],
    ["a.html", 1],
  ] as const) {
    const file = join(folder, name)
    await writeFile(file, markup)
    const read = await run(["check", file])
    expect(
      read.code === findings &&
        read.out.includes("inside <button>") === findings > 0,
      `${name} was not read in its own language: ${read.out} ${read.err}`,
    )
  }

  // Empty standard input is not markup that matches: a glob without matches
  // or a test that forgot to send anything must not pass.
  const empty = Bun.spawn([...COMMAND, "check"], {
    env: ENVIRONMENT,
    stdin: new Blob([""]),
    stdout: "pipe",
    stderr: "pipe",
  })
  runCount += 1
  const [emptyErr, emptyCode] = await Promise.all([
    new Response(empty.stderr).text(),
    empty.exited,
  ])
  expect(emptyCode === 1, `empty standard input exited with code ${emptyCode}`)
  expect(
    emptyErr.includes("standard input was empty"),
    "the error message does not say the input was empty",
  )

  // The same goes for files: if every file is empty, there is nothing to
  // check. One empty file among several, like an empty partial in a glob,
  // is not an error.
  const emptyFolder = await mkdtemp(join(tmpdir(), "lotek-empty-"))
  const emptyFile = join(emptyFolder, "empty.html")
  const blankFile = join(emptyFolder, "blank.html")
  const fullFile = join(emptyFolder, "full.html")
  await writeFile(emptyFile, "")
  await writeFile(blankFile, " \n\t\n")
  await writeFile(fullFile, '<button class="lt-button">Save</button>')
  for (const files of [[emptyFile], [blankFile], [emptyFile, blankFile]]) {
    const { code, err } = await run(["check", ...files])
    expect(
      code === 1,
      `check of only empty files exited with code ${code}: ${files.join(" ")}`,
    )
    expect(
      err.includes("No markup to check"),
      `check of only empty files did not say there was nothing to check: ${err}`,
    )
  }
  const mixed = await run(["check", emptyFile, fullFile])
  expect(
    mixed.code === 0,
    `one empty file among several gave code ${mixed.code}: ${mixed.err}`,
  )

  // A leading BOM does not count as a column, as the editor shows the line.
  // That goes for a file, standard input and a page the host has fetched.
  const bomFile = join(emptyFolder, "bom.html")
  const bomPage = '﻿<span class="lt-buton">x</span>\n'
  await writeFile(bomFile, bomPage)
  const bom = await run(["check", bomFile])
  expect(
    bom.out.includes(`${bomFile}:1:14:`),
    `a file with a BOM got the wrong column: ${bom.out}`,
  )
  const bomIn = Bun.spawn([...COMMAND, "check"], {
    env: ENVIRONMENT,
    stdin: new Blob([bomPage]),
    stdout: "pipe",
    stderr: "pipe",
  })
  runCount += 1
  const [bomInOut] = await Promise.all([
    new Response(bomIn.stdout).text(),
    bomIn.exited,
  ])
  expect(
    bomInOut.includes("stdin:1:14:"),
    `standard input with a BOM got the wrong column: ${bomInOut}`,
  )
  const fetchedFile = join(emptyFolder, "fetched.txt")
  await writeFile(
    fetchedFile,
    `http://localhost:1/bom\n200\ntext/html\n${bomPage}`,
  )
  const fetched = await run(["check", `--fetched=${fetchedFile}`])
  expect(
    fetched.out.includes("http://localhost:1/bom:1:14:"),
    `a fetched page with a BOM got the wrong column: ${fetched.out}`,
  )
  await writeFile(fetchedFile, "http://localhost:1/bom\n200\ntext/html\n﻿")
  const onlyBom = await run(["check", `--fetched=${fetchedFile}`])
  expect(
    onlyBom.code === 1 && onlyBom.err.includes("answered with an empty page"),
    `a fetched page with only a BOM was not reported as empty: ${onlyBom.err}`,
  )
  await rm(emptyFolder, { recursive: true, force: true })

  // A pipe where the writer takes its time, like `curl … | lotek check`. A
  // synchronous read of fd 0 threw EAGAIN here after `process.stdin` had been
  // touched, since the stream then puts the pipe in non-blocking mode. The
  // chunks are split in the middle of `ü`: read as a `Buffer`, each half
  // became a replacement character, and the finding quoted "lt-b��tton". The
  // first chunk is written before the pause, so the child must read twice
  // however busy the machine is.
  const bytes = new TextEncoder().encode(
    `<button class="lt-bütton">Save</button>`,
  )
  const cut = bytes.indexOf(0xc3) + 1
  // Without a ü to split, the first chunk is empty, and the case passes
  // silently.
  expect(cut > 0, "the text in the slow pipe has no ü to split")
  const slow = Bun.spawn([...COMMAND, "check"], {
    env: ENVIRONMENT,
    stdin: "pipe",
    stdout: "pipe",
    stderr: "pipe",
  })
  runCount += 1
  slow.stdin.write(bytes.slice(0, cut))
  await Bun.sleep(300)
  slow.stdin.write(bytes.slice(cut))
  slow.stdin.end()
  const [slowOut, slowErr, slowCode] = await Promise.all([
    new Response(slow.stdout).text(),
    new Response(slow.stderr).text(),
    slow.exited,
  ])
  expect(
    slowCode === 1 &&
      slowOut.includes("stdin:1:") &&
      slowOut.includes("lt-bütton"),
    `a slow pipe did not give the finding with the whole text: code ${slowCode}, ${(slowOut + slowErr).slice(0, 120)}`,
  )
  expect(!slowErr.includes("EAGAIN"), "reading standard input threw EAGAIN")

  await rm(folder, { recursive: true, force: true })
})

/*
 * `check` finds the manifest for each file the way the editor does: from the
 * file's folder up to the working directory, the manifest the project built
 * before the package beside it, then the working directory's own, and only
 * then the package the command line was given or finds installed. The cases
 * are the table the language server and the IntelliJ plugin are held to,
 * `cli/manifest-lookup.json`, built here with the project as the working
 * directory.
 *
 * Every manifest knows one class of its own, the page uses them all, and an
 * unknown class is reported: the class nothing is said about is the manifest
 * that was read. The package the command falls back to has one too, so
 * "fell back to the package" and "read the wrong manifest" are told apart.
 */
block(async () => {
  const root = await mkdtemp(join(tmpdir(), "lotek-lookup-"))
  const table: {
    cases: {
      name: string
      manifests: string[]
      folders?: string[]
      document: string
      expect: string | null
    }[]
  } = JSON.parse(
    await readFile(join(packageDir, "../cli/manifest-lookup.json"), "utf8"),
  )
  const base = JSON.parse(
    await readFile(join(packageDir, "manifest/manifest.json"), "utf8"),
  )
  /** The package's manifest, knowing one more class. */
  const knowing = (name: string) =>
    JSON.stringify({
      ...base,
      classes: {
        ...base.classes,
        [name]: { title: "M", link: "", attributes: {} },
      },
    })
  const write = async (file: string, text: string) => {
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, text)
  }

  // The package the command falls back to: a copy that runs, as in the
  // block about `agent` below, whose manifest knows `lt-fallback`.
  /** A package that runs, in this folder, with this text as its manifest. */
  const runnable = async (folder: string, manifest: string) => {
    for (const file of [
      "package.json",
      "dist/cli.js",
      "dist/wasi-host.js",
      "core/lotek.wasm",
    ]) {
      await mkdir(dirname(join(folder, file)), { recursive: true })
      await cp(join(packageDir, file), join(folder, file))
    }
    await write(join(folder, "manifest/manifest.json"), manifest)
    return folder
  }
  const fallback = await runnable(join(root, "package"), knowing("lt-fallback"))

  /** `lotek check` in a folder, and the classes it knew in each file it names. */
  const check = async (
    cwd: string,
    args: string[],
    classes: string[],
    more: { stdin?: string; withoutPackage?: boolean; from?: string } = {},
  ) => {
    // The package the command reads from: the packaged command is the one
    // in that package, and an executable is told where it is.
    const from = more.from ?? fallback
    const command = process.env.LOTEK_CLI
      ? COMMAND
      : ["node", join(from, "dist/cli.js")]
    const { LOTEK_PACKAGE: _, ...bare } = ENVIRONMENT
    const child = Bun.spawn([...command, "check", ...args], {
      env: more.withoutPackage ? bare : { ...ENVIRONMENT, LOTEK_PACKAGE: from },
      cwd,
      stdin: more.stdin === undefined ? "ignore" : new Blob([more.stdin]),
      stdout: "pipe",
      stderr: "pipe",
    })
    runCount += 1
    const [out, err, code] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ])
    const lines = out.split("\n").map((line) => line.replaceAll("\\", "/"))
    /** The classes nothing was said about in the file shown by this name. */
    const known = (shownAs: string) => {
      const about = lines.filter((line) => line.startsWith(`${shownAs}:`))
      return classes.filter(
        (name) => !about.some((line) => line.includes(`"${name}"`)),
      )
    }
    /** The manifests the run says it read, in the order it says so. */
    const against = err
      .split("\n")
      .map((line) => line.trim().replaceAll("\\", "/"))
      .filter((line) => line.startsWith("Checked against "))
    return { code, out, err, known, against }
  }
  const page = (classes: string[]) =>
    classes.map((name) => `<p class="${name}">x</p>\n`).join("")

  let found = 0
  let fellBack = 0
  for (const [number, entry] of table.cases.entries()) {
    const here = join(root, `case-${number}`)
    const project = join(here, "project")
    // `../` is beside the project.
    const placed = (path: string) =>
      path.startsWith("../")
        ? join(here, path.slice("../".length))
        : join(project, path)
    await mkdir(project, { recursive: true })
    const own = entry.manifests.map((_, index) => `lt-m${index}`)
    for (const [index, path] of entry.manifests.entries())
      await write(placed(path), knowing(own[index]))
    for (const path of entry.folders ?? [])
      await mkdir(placed(path), { recursive: true })
    const classes = [...own, "lt-fallback"]
    await write(placed(entry.document), page(classes))

    const answer = await check(project, [entry.document], classes)
    // Exactly one vocabulary is read: the manifest the table names, or the
    // package the command was given when the table names none.
    const wanted =
      entry.expect === null
        ? "lt-fallback"
        : own[entry.manifests.indexOf(entry.expect)]
    const knew = answer.known(entry.document)
    expect(
      knew.length === 1 && knew[0] === wanted,
      `check, ${entry.name}: read the manifest that knows ${knew.join(" and ") || "none of the classes"}, and ${wanted} is the one of ${entry.expect ?? "the package the command falls back to"}\n${(answer.out + answer.err).slice(0, 400)}`,
    )
    // A manifest that is not the package's own is named, on standard error,
    // so a stale or a foreign one can be acted on. The package the command
    // falls back to is not, and every run without a manifest of the
    // project's own says what it always said.
    const named =
      entry.expect === null ? [] : [`Checked against ${entry.expect}.`]
    expect(
      JSON.stringify(answer.against) === JSON.stringify(named) &&
        !answer.out.includes("Checked against"),
      `check, ${entry.name}: standard error names ${JSON.stringify(answer.against)}, expected ${JSON.stringify(named)}${answer.out.includes("Checked against") ? ", and standard output names a manifest" : ""}`,
    )
    if (entry.expect === null) fellBack += 1
    else found += 1
  }
  expect(
    found >= 7 && fellBack >= 3,
    `cli/manifest-lookup.json gave ${found} cases with a manifest and ${fellBack} without: the table has changed, or was not read`,
  )

  // Under another name, `"ui": "npm:@lo-tek/interfaces@1"`, the package is
  // in node_modules/ui. `npx lotek` runs it from there and reads its
  // manifest. The jar is given its own package, and checked against that,
  // and the executable did not find one at all.
  const aliased = join(root, "aliased")
  await write(
    join(aliased, "package.json"),
    '{ "dependencies": { "ui": "npm:@lo-tek/interfaces@1" } }\n',
  )
  await write(
    join(aliased, "node_modules/ui/package.json"),
    '{ "name": "@lo-tek/interfaces", "version": "1.0.0" }\n',
  )
  await write(
    join(aliased, "node_modules/ui/manifest/manifest.json"),
    knowing("lt-alias"),
  )
  await write(join(aliased, "page.html"), page(["lt-alias", "lt-fallback"]))
  const underAlias = await check(
    aliased,
    ["page.html"],
    ["lt-alias", "lt-fallback"],
  )
  expect(
    underAlias.known("page.html").join() === "lt-alias" &&
      underAlias.against.join() ===
        "Checked against node_modules/ui/manifest/manifest.json.",
    `check under an npm alias did not read node_modules/ui: ${underAlias.against.join()}\n${underAlias.out.slice(0, 300)}`,
  )

  // One run, two files, two manifests: each file gets the one nearest to
  // it. A fragment goes on top of both.
  const project = join(root, "two")
  const BUILT = "build/lotek/manifest.json"
  const NEARER =
    "apps/web/node_modules/@lo-tek/interfaces/manifest/manifest.json"
  await write(join(project, BUILT), knowing("lt-m0"))
  await write(join(project, NEARER), knowing("lt-m1"))
  const classes = ["lt-m0", "lt-m1", "lt-fallback", "app-own"]
  for (const file of ["page.html", "apps/web/src/page.html"])
    await write(join(project, file), page(classes))
  const two = await check(
    project,
    ["page.html", "apps/web/src/page.html"],
    classes,
  )
  expect(
    two.known("page.html").join() === "lt-m0,app-own" &&
      two.known("apps/web/src/page.html").join() === "lt-m1,app-own",
    `two files in one run did not each get the manifest nearest to them:\n${two.out.slice(0, 500)}`,
  )
  // `app-own` is nothing LO-TEK has an opinion about until a fragment
  // describes it. Then its attributes are checked, in both files.
  const fragment = join(project, "ui/lotek-manifest.json")
  await write(
    fragment,
    JSON.stringify({
      schemaVersion: 2,
      version: "0",
      classes: {
        "app-own": {
          title: "Own",
          link: "",
          attributes: { "data-size": { type: "values", values: ["small"] } },
        },
      },
    }),
  )
  for (const file of ["page.html", "apps/web/src/page.html"])
    await write(
      join(project, file),
      `${page(classes)}<p class="app-own" data-size="huge">x</p>\n`,
    )
  const without = await check(
    project,
    ["page.html", "apps/web/src/page.html"],
    classes,
  )
  const withFragment = await check(
    project,
    [`--manifest=${fragment}`, "page.html", "apps/web/src/page.html"],
    classes,
  )
  const aboutSize = (out: string) =>
    out.split("\n").filter((line) => line.includes("data-size")).length
  expect(
    aboutSize(without.out) === 0 && aboutSize(withFragment.out) === 2,
    `the fragment was not put on top of the manifest of each file: ${aboutSize(without.out)} findings about data-size without it, ${aboutSize(withFragment.out)} with it\n${withFragment.out.slice(0, 500)}`,
  )
  expect(
    withFragment.known("page.html").join() === "lt-m0,app-own" &&
      withFragment.known("apps/web/src/page.html").join() === "lt-m1,app-own",
    `with a fragment, the files no longer each get the manifest nearest to them:\n${withFragment.out.slice(0, 500)}`,
  )
  // Each manifest is named once, however many files it applies to, in the
  // order of the first file of each.
  await write(join(project, "other.html"), page(classes))
  const three = await check(
    project,
    ["page.html", "apps/web/src/page.html", "other.html"],
    classes,
  )
  expect(
    JSON.stringify(three.against) ===
      JSON.stringify([
        `Checked against ${BUILT}.`,
        `Checked against ${NEARER}.`,
      ]),
    `three files with two manifests between them: standard error names ${JSON.stringify(three.against)}`,
  )
  expect(
    three.known("other.html").join() === "lt-m0,app-own",
    `the second file in a folder did not get the manifest the first one got:\n${three.out.slice(0, 400)}`,
  )

  // A manifest that was found and cannot be read is blamed by its own
  // path, also when a fragment is given: the fragment is not what is wrong.
  const blamed = (err: string) =>
    [
      ...err
        .replaceAll("\\", "/")
        .matchAll(/"([^"]*)" cannot be read as a manifest/g),
    ].map(([, path]) => path)
  for (const [what, text] of [
    [
      "of a schema version the command does not understand",
      JSON.stringify({ ...base, schemaVersion: 3 }),
    ],
    ["that is not JSON", "{ not json"],
  ] as const) {
    const broken = join(root, `broken-${what.length}`)
    await write(join(broken, BUILT), text)
    await write(join(broken, "page.html"), page(classes))
    for (const args of [[], [`--manifest=${fragment}`]]) {
      const answer = await check(broken, [...args, "page.html"], classes)
      expect(
        answer.code !== 0 &&
          answer.out === "" &&
          blamed(answer.err).length === 1 &&
          blamed(answer.err)[0].endsWith(BUILT),
        `a built manifest ${what}${args.length > 0 ? ", with a fragment" : ""}: code ${answer.code}, blames ${JSON.stringify(blamed(answer.err))}, expected "${BUILT}"\n${answer.err.slice(0, 300)}`,
      )
    }
  }
  // A fragment that is itself broken is still the one blamed.
  const brokenFragment = join(project, "ui/broken.json")
  await write(brokenFragment, JSON.stringify({ schemaVersion: 3 }))
  const ownFault = await check(
    project,
    [`--manifest=${brokenFragment}`, "page.html"],
    classes,
  )
  expect(
    ownFault.code !== 0 &&
      blamed(ownFault.err).length === 1 &&
      blamed(ownFault.err)[0].endsWith("ui/broken.json"),
    `a broken fragment on a manifest that reads: code ${ownFault.code}, blames ${JSON.stringify(blamed(ownFault.err))}\n${ownFault.err.slice(0, 300)}`,
  )

  // The package the command reads from, when its own manifest cannot be
  // read: that manifest is what is wrong, with a fragment and without.
  for (const [what, text] of [
    [
      "of a schema version the command does not understand",
      JSON.stringify({ ...base, schemaVersion: 3 }),
    ],
    ["that is not JSON", "{ not json"],
  ] as const) {
    const from = await runnable(join(root, `package-${what.length}`), text)
    const bare = join(root, `bare-${what.length}`)
    await write(join(bare, "page.html"), page(classes))
    for (const args of [[], [`--manifest=${fragment}`]]) {
      const answer = await check(bare, [...args, "page.html"], classes, {
        from,
      })
      const said = answer.err.replaceAll("\\", "/")
      expect(
        answer.code !== 0 &&
          answer.out === "" &&
          said.includes("manifest/manifest.json") &&
          !blamed(answer.err).some((path) =>
            path.endsWith("lotek-manifest.json"),
          ),
        `the manifest of the package itself ${what}${args.length > 0 ? ", with a fragment" : ""}: code ${answer.code}, blames ${JSON.stringify(blamed(answer.err))}\n${answer.err.slice(0, 300)}`,
      )
    }
  }

  /*
   * The package installed in the project is the one the command reads
   * everything else from, as in any ordinary project: the search finds its
   * manifest, and there is nothing to say, since it is the package's own.
   * The same when the package is a link to a folder elsewhere, the way some
   * package managers install it.
   */
  const INSTALLED = "node_modules/@lo-tek/interfaces"
  const ordinary = join(root, "ordinary")
  const installed = await runnable(
    join(ordinary, INSTALLED),
    knowing("lt-installed"),
  )
  const linked = join(root, "linked")
  const store = await runnable(
    join(root, "store/interfaces"),
    knowing("lt-installed"),
  )
  await mkdir(dirname(join(linked, INSTALLED)), { recursive: true })
  await symlink(store, join(linked, INSTALLED), "junction")
  const mine = ["lt-installed", "lt-fallback"]
  for (const [what, folder, from] of [
    ["installed in the project", ordinary, installed],
    ["linked into the project", linked, store],
  ] as const) {
    await write(join(folder, "pages/page.html"), page(mine))
    const answers = [
      [
        "a file",
        await check(folder, ["pages/page.html"], mine, { from }),
        "pages/page.html",
      ],
      [
        "standard input",
        await check(folder, [], mine, { from, stdin: page(mine) }),
        "stdin",
      ],
    ] as const
    for (const [given, answer, shownAs] of answers)
      expect(
        answer.known(shownAs).join() === "lt-installed" &&
          answer.against.length === 0,
        `the package ${what}, which is the one the command reads from, and ${given}: knew ${answer.known(shownAs).join() || "nothing"}, and standard error names ${JSON.stringify(answer.against)}`,
      )
    // A manifest the project built is still named there.
    await write(join(folder, BUILT), knowing("lt-m0"))
    const withBuilt = await check(
      folder,
      ["pages/page.html"],
      [...mine, "lt-m0"],
      { from },
    )
    expect(
      JSON.stringify(withBuilt.against) ===
        JSON.stringify([`Checked against ${BUILT}.`]),
      `the package ${what} and a built manifest: standard error names ${JSON.stringify(withBuilt.against)}`,
    )
  }

  const missing = await check(
    project,
    [`--manifest=${join(project, "ui/none.json")}`, "page.html"],
    classes,
  )
  expect(
    missing.code !== 0 && !missing.out.includes("page.html:"),
    `a fragment that does not exist did not stop the run: code ${missing.code}, ${missing.out.slice(0, 120)}`,
  )

  // Standard input has no folder: the working directory's own manifest,
  // and nothing above or below it.
  const piped = await check(project, [], classes, { stdin: page(classes) })
  expect(
    piped.known("stdin").join() === "lt-m0,app-own",
    `standard input did not get the manifest of the working directory:\n${piped.out.slice(0, 300)}`,
  )
  const fromBelow = await check(join(project, "apps/web/src"), [], classes, {
    stdin: page(classes),
  })
  expect(
    fromBelow.known("stdin").join() === "lt-fallback,app-own",
    `standard input in a folder without a manifest of its own did not get the package the command falls back to:\n${fromBelow.out.slice(0, 300)}`,
  )
  // A file given from a folder below the project's root: the search stops
  // at the working directory, which has no manifest, so the package the
  // command falls back to decides, as it did before the search.
  const below = await check(
    join(project, "apps/web/src"),
    ["page.html"],
    classes,
  )
  expect(
    below.known("page.html").join() === "lt-fallback,app-own",
    `a file in a working directory with no manifest at or below it did not get the package the command falls back to:\n${below.out.slice(0, 300)}`,
  )

  // An executable that is given no package finds the nearest installed
  // one from the working directory upwards, as before: this is where
  // `check` goes on working from a subfolder of a repository with
  // `node_modules` at its root. The packaged command always has its own.
  if (process.env.LOTEK_CLI) {
    const above = join(root, "above")
    await write(
      join(above, "node_modules/@lo-tek/interfaces/manifest/manifest.json"),
      knowing("lt-m0"),
    )
    await write(
      join(above, "node_modules/@lo-tek/interfaces/package.json"),
      await readFile(join(packageDir, "package.json"), "utf8"),
    )
    await write(join(above, "project/page.html"), page(classes))
    const installed = await check(
      join(above, "project"),
      ["page.html"],
      classes,
      {
        withoutPackage: true,
      },
    )
    expect(
      installed.known("page.html").join() === "lt-m0,app-own",
      `without LOTEK_PACKAGE, the package installed above the working directory was not read:\n${(installed.out + installed.err).slice(0, 300)}`,
    )
  }

  await rm(root, { recursive: true, force: true })
})

// `agent` reads which dependency and which other name points to which
// rulebook from the manifest of the package it found, and has no list of
// its own: a package whose manifest says otherwise is followed, and one
// from before the manifest said it has no framework to find.
block(async () => {
  const root = await mkdtemp(join(tmpdir(), "lotek-agent-package-"))
  const rulebook = (name: string) =>
    readFile(join(packageDir, `agent/${name}.md`), "utf8")
  const manifest = JSON.parse(
    await readFile(join(packageDir, "manifest/manifest.json"), "utf8"),
  )
  /*
   * A copy of the package as far as `agent` needs it, with the manifest
   * changed: the rulebooks, the manifest, and the command itself. The
   * packaged command reads the package it sits in, the way an installed one
   * does, and takes no other from the environment, so the copy is run. An
   * executable given in `LOTEK_CLI` has no package around it, and is told
   * where the copy is.
   */
  const packageWith = async (name: string, changed: object) => {
    const copy = join(root, name)
    await mkdir(join(copy, "dist"), { recursive: true })
    await mkdir(join(copy, "core"), { recursive: true })
    for (const part of ["agent", "manifest"])
      await cp(join(packageDir, part), join(copy, part), { recursive: true })
    for (const file of [
      "package.json",
      "dist/cli.js",
      "dist/wasi-host.js",
      "core/lotek.wasm",
    ])
      await cp(join(packageDir, file), join(copy, file))
    await writeFile(
      join(copy, "manifest/manifest.json"),
      JSON.stringify(changed),
    )
    return copy
  }
  /** `lotek agent` in a project with these dependencies and files, reading that package. */
  const agent = async (
    from: string,
    args: string[],
    dependencies: Record<string, string> | null,
    file?: string,
  ): Promise<Run> => {
    const project = await mkdtemp(join(root, "project-"))
    if (dependencies)
      await writeFile(
        join(project, "package.json"),
        JSON.stringify({ dependencies }),
      )
    if (file) await writeFile(join(project, file), "")
    const command = process.env.LOTEK_CLI
      ? COMMAND
      : ["node", join(from, "dist/cli.js")]
    const child = Bun.spawn([...command, "agent", ...args], {
      env: { ...ENVIRONMENT, LOTEK_PACKAGE: from },
      cwd: project,
      stdout: "pipe",
      stderr: "pipe",
    })
    runCount += 1
    const [out, err, code] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ])
    return { code, out, err }
  }
  const gives = async (what: string, answer: Run, name: string) =>
    expect(
      answer.code === 0 && answer.out === (await rulebook(name)),
      `${what} did not give the ${name} rulebook (code ${answer.code}): ${(answer.err || answer.out).slice(0, 160)}`,
    )

  // Another manifest: a made-up dependency first, which points to the
  // datastar rulebook, `react` no longer a row, a made-up other name for
  // the react rulebook, and `vue` no longer another name for anything.
  const other = await packageWith("other", {
    ...manifest,
    schemaVersion: 2,
    rulebooks: {
      dependencies: [
        { dependency: "made-up-framework", rulebook: "datastar" },
        { dependency: "astro", rulebook: "astro" },
      ],
      aliases: { "made-up": "react" },
    },
  })
  await gives(
    "a dependency only the other manifest has",
    await agent(other, [], { "made-up-framework": "1.0.0" }),
    "datastar",
  )
  // The first row found decides, and the rows are the other manifest's.
  await gives(
    "a dependency the other manifest has first, beside astro",
    await agent(other, [], { astro: "6.0.0", "made-up-framework": "1.0.0" }),
    "datastar",
  )
  const noRow = await agent(other, [], { react: "19.0.0" })
  await gives(
    "react, which the other manifest has no row for,",
    noRow,
    "bundles",
  )
  expect(
    noRow.err.includes("package.json names no known framework"),
    `react without a row is not said to be no known framework: ${noRow.err.slice(0, 120)}`,
  )
  const alias = await agent(other, ["--framework=made-up"], null)
  await gives("another name only the other manifest has", alias, "react")
  expect(
    alias.err.includes("react") && alias.err.includes("made-up"),
    `the message does not show that made-up is another name for react: ${alias.err.slice(0, 120)}`,
  )
  const noAlias = await agent(other, ["--framework=vue"], null)
  expect(
    noAlias.code === 1 && noAlias.err.includes('Unknown framework "vue"'),
    `vue, which the other manifest does not have as another name, gave code ${noAlias.code}: ${noAlias.err.slice(0, 120)}`,
  )

  // A package whose manifest cannot be read has no answer to give: the
  // command stops and says which file, rather than guessing a rulebook.
  const unreadable = await packageWith("unreadable", {})
  await writeFile(join(unreadable, "manifest/manifest.json"), "{ not json")
  for (const args of [[], ["--framework=react"]]) {
    const answer = await agent(unreadable, args, { react: "19.0.0" })
    expect(
      answer.code === 1 &&
        answer.out === "" &&
        answer.err.replaceAll("\\", "/").includes("manifest/manifest.json"),
      `agent ${args.join(" ")} with a manifest that is not JSON: code ${answer.code}, ${answer.out.length} characters on standard output, and standard error says: ${answer.err.slice(0, 200)}`,
    )
  }

  // A manifest from before it said any of this: schema version 1, and no
  // `rulebooks`.
  const { rulebooks: _, ...without } = manifest
  const older = await packageWith("older", { ...without, schemaVersion: 1 })
  for (const dependency of ["react", "astro", "vue", "vite"]) {
    const answer = await agent(older, [], { [dependency]: "1.0.0" })
    await gives(
      `${dependency} with a manifest without rulebooks`,
      answer,
      "bundles",
    )
    expect(
      answer.err.includes("package.json names no known framework"),
      `${dependency} with a manifest without rulebooks: ${answer.err.slice(0, 120)}`,
    )
  }
  await gives(
    "no package.json with a manifest without rulebooks",
    await agent(older, [], null),
    "templates",
  )
  for (const dependencies of [null, { react: "19.0.0" }])
    await gives(
      `a JVM build file${dependencies ? " beside react" : ""} with a manifest without rulebooks`,
      await agent(older, [], dependencies, "build.gradle.kts"),
      "kotlin",
    )
  const unknown = await agent(older, ["--framework=vue"], null)
  expect(
    unknown.code === 1 && unknown.err.includes('Unknown framework "vue"'),
    `--framework=vue with a manifest without rulebooks gave code ${unknown.code}: ${unknown.err.slice(0, 120)}`,
  )
  await gives(
    "--framework=bundles with a manifest without rulebooks",
    await agent(older, ["--framework=bundles"], { react: "19.0.0" }),
    "bundles",
  )

  await rm(root, { recursive: true, force: true })
})

// `agent`: the rulebook to standard output, the message to standard error,
// and no file written
block(async () => {
  const folder = await mkdtemp(join(tmpdir(), "lotek-agent-"))
  const rulebook = (name: string) =>
    readFile(join(packageDir, `agent/${name}.md`), "utf8")

  // Without package.json the markup comes from the server, and the
  // templates rulebook is the right one.
  const templates = await run(["agent"], folder)

  expect(
    templates.code === 0,
    `agent without package.json exited with code ${templates.code}`,
  )
  expect(
    templates.out === (await rulebook("templates")),
    `agent without package.json did not give the templates rulebook: ${templates.out.slice(0, 60)}`,
  )
  expect(
    templates.err.includes("templates") &&
      templates.err.includes("no package.json"),
    `the reason for the choice is not in standard error: ${templates.err.slice(0, 80)}`,
  )
  // The whole point of the message going to standard error: standard output
  // can be piped cleanly.
  expect(
    !templates.out.includes("no package.json in this folder"),
    "the message about the choice ended up in standard output, which then cannot be piped cleanly",
  )
  // The command must not have touched the folder it ran in.
  expect(
    (await readdir(folder)).length === 0,
    "agent wrote a file in the working directory; it must never write anything",
  )

  // The dependencies decide, and the outcomes are different rulebooks.
  const detected: [Record<string, string>, string][] = [
    [{ react: "19.0.0" }, "react"],
    [{ vue: "3.5.0" }, "bundles"],
    [{ astro: "6.0.0" }, "astro"],
    // A package.json means a build step, and then the style sheets are
    // imported.
    [{ typescript: "6.0.0" }, "bundles"],
  ]

  for (const [dependencies, name] of detected) {
    await writeFile(
      join(folder, "package.json"),
      JSON.stringify({ dependencies }),
    )
    const answer = await run(["agent"], folder)

    expect(answer.code === 0, `agent with ${name} gave code ${answer.code}`)
    expect(
      answer.out === (await rulebook(name)),
      `${Object.keys(dependencies)[0]} did not give the ${name} rulebook: ${answer.out.slice(0, 50)}`,
    )
  }

  // An Astro app with React islands has both, and Astro decides the style
  // sheets.
  await writeFile(
    join(folder, "package.json"),
    JSON.stringify({ dependencies: { astro: "6.0.0", react: "19.0.0" } }),
  )
  const both = await run(["agent"], folder)

  expect(
    both.out === (await rulebook("astro")),
    "astro lost to react, but it decides how the style sheets come in",
  )

  // A JVM build file means the markup comes from Kotlin or Java. A
  // framework in package.json still decides, since it renders the markup,
  // but `vite` and a package.json that names nothing do not: a Kotlin server
  // often has one for its assets.
  const jvm: [string, Record<string, string> | null, string][] = [
    ["build.gradle.kts", null, "kotlin"],
    ["build.gradle", null, "kotlin"],
    ["pom.xml", null, "kotlin"],
    // A Gradle build with several modules, with only the settings file at
    // its root.
    ["settings.gradle.kts", null, "kotlin"],
    ["settings.gradle", null, "kotlin"],
    ["build.gradle.kts", { vite: "8.0.0" }, "kotlin"],
    ["build.gradle.kts", { typescript: "6.0.0" }, "kotlin"],
    ["build.gradle.kts", { react: "19.0.0" }, "react"],
  ]

  for (const [file, dependencies, name] of jvm) {
    const project = await mkdtemp(join(tmpdir(), "lotek-agent-jvm-"))
    await writeFile(join(project, file), "")
    if (dependencies)
      await writeFile(
        join(project, "package.json"),
        JSON.stringify({ dependencies }),
      )
    const answer = await run(["agent"], project)
    const what = `${file}${dependencies ? ` with ${Object.keys(dependencies)[0]}` : ""}`

    expect(answer.code === 0, `agent with ${what} gave code ${answer.code}`)
    expect(
      answer.out === (await rulebook(name)),
      `${what} did not give the ${name} rulebook: ${answer.out.slice(0, 50)}`,
    )
    if (name === "kotlin")
      expect(
        answer.err.includes(file),
        `the message does not name ${file} as the reason: ${answer.err.slice(0, 80)}`,
      )
    await rm(project, { recursive: true, force: true })
  }

  // Vue, Svelte, Solid and Lit share a rulebook, and whoever writes their
  // framework's name should not have to know. The alias is still visible in
  // the message.
  const svelte = await run(["agent", "--framework=svelte"], folder)

  expect(svelte.code === 0, `--framework=svelte gave code ${svelte.code}`)
  expect(
    svelte.out === (await rulebook("bundles")),
    "svelte did not point to the bundles rulebook",
  )
  expect(
    svelte.err.includes("bundles") && svelte.err.includes("svelte"),
    `the message does not show that svelte became an alias: ${svelte.err.slice(0, 80)}`,
  )

  const unknown = await run(["agent", "--framework=kohana"], folder)

  expect(unknown.code === 1, `an unknown name gave code ${unknown.code}`)
  expect(
    unknown.err.includes("kohana") && unknown.err.includes("bundles"),
    `an unknown name did not get the list of choices: ${unknown.err.slice(0, 80)}`,
  )

  // The flag beats the detection: astro and react are still in package.json
  // here.
  const html = await run(["agent", "--framework=html"], folder)

  expect(html.code === 0, `--framework=html exited with code ${html.code}`)
  expect(
    html.out === (await rulebook("html")),
    "--framework=html did not override the detection",
  )
  // The rulebook must be the rulebook, not an empty file that looks right.
  for (const part of ["lotek.css", "data-variant", "defineLtField"]) {
    expect(html.out.includes(part), `the rulebook does not mention ${part}`)
  }

  // The markup in the rulebooks must pass LO-TEK's own check. An agent
  // instruction with an example the check would reject is worse than no
  // instruction.
  // Every rulebook the package ships, read from the list the command itself
  // reads. A hand-written list here left a new rulebook unchecked.
  const books: string[] = JSON.parse(
    await readFile(join(packageDir, "manifest/files.json"), "utf8"),
  ).agent.map((name: string) => name.replace(/\.md$/, ""))
  expect(books.length > 0, "manifest/files.json lists no rulebooks")
  let examples = 0

  for (const framework of books) {
    const book = await run(["agent", `--framework=${framework}`], folder)
    const fenced = [...book.out.matchAll(/```html\r?\n([\s\S]*?)```/g)]
    // Counted a second way, from the file and line by line. On Windows the
    // rulebooks are checked out with CRLF, and a pattern that asked for a
    // bare line feed found no example at all: 32 went unchecked there, with
    // nothing saying so.
    const fences = (
      await readFile(join(packageDir, "agent", `${framework}.md`), "utf8")
    )
      .split("\n")
      .filter((line) => line.trim().toLowerCase() === "```html").length
    expect(
      fenced.length === fences,
      `the ${framework} rulebook has ${fences} html examples, and ${fenced.length} were read`,
    )
    examples += fenced.length

    for (const [number, example] of fenced.entries()) {
      const attempt = Bun.spawn([...COMMAND, "check"], {
        env: ENVIRONMENT,
        stdin: new Blob([example[1]]),
        stdout: "pipe",
        stderr: "pipe",
      })
      runCount += 1
      const [out, code] = await Promise.all([
        new Response(attempt.stdout).text(),
        attempt.exited,
      ])

      expect(
        code === 0,
        `example ${number + 1} in the ${framework} rulebook does not match LO-TEK: ${out.slice(0, 120)}`,
      )
    }
  }
  expect(examples > 0, "no rulebook has an html example to check")

  await rm(folder, { recursive: true, force: true })
})

// An address is fetched and checked as a whole page
block(async () => {
  const page =
    '<!doctype html><html lang="en"><body><label for="nowhere">Name</label><button class="lt-buton">Save</button></body></html>'
  // Bound to 127.0.0.1, as the page checks are: without a hostname the URL
  // is localhost, which macOS resolves to IPv6 first, where another process
  // may answer on the same port.
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request) {
      const path = new URL(request.url).pathname
      const html = { "content-type": "text/html; charset=utf-8" }
      if (path === "/page") return new Response(page, { headers: html })
      if (path === "/onwards")
        return new Response(null, {
          status: 302,
          headers: { location: "/page" },
        })
      if (path === "/chunks")
        return new Response(
          new ReadableStream({
            start(controller) {
              const encoder = new TextEncoder()
              controller.enqueue(encoder.encode(page.slice(0, 40)))
              controller.enqueue(encoder.encode(page.slice(40)))
              controller.close()
            },
          }),
          { headers: html },
        )
      if (path === "/json") return Response.json({ ok: true })
      if (path === "/empty") return new Response("", { headers: html })
      if (path === "/bom")
        return new Response(
          new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode(page)]),
          { headers: html },
        )
      return new Response("<p>Not found</p>", { status: 404, headers: html })
    },
  })
  const root = `http://127.0.0.1:${server.port}`

  for (const path of ["/page", "/onwards", "/chunks", "/bom"]) {
    const { code, out } = await run(["check", `${root}${path}`])
    expect(
      code === 1,
      `${path} should give an error code for the findings, gave ${code}`,
    )
    expect(
      out.includes(`${root}${path}:1:`) && out.includes("lt-buton"),
      `${path}: the class that does not exist was not reported with the address: ${out.slice(0, 160)}`,
    )
    expect(
      out.includes("nowhere"),
      `${path}: the page was not checked as a whole page, the for wiring is missing: ${out.slice(0, 200)}`,
    )
  }

  // A leading BOM does not add a column: the findings are the same as without.
  const withoutBom = await run(["check", `${root}/page`])
  const withBom = await run(["check", `${root}/bom`])
  expect(
    withBom.out.replaceAll("/bom", "/page") === withoutBom.out,
    `a page with a BOM gave other positions than without: ${withBom.out.slice(0, 200)}`,
  )

  const json = await run(["check", `${root}/json`])
  expect(
    json.code === 1,
    "an address that answers JSON should give an error code",
  )
  expect(json.err.includes("not HTML"), `JSON was not rejected: ${json.err}`)

  // A page that rendered empty must not pass without having checked anything.
  const empty = await run(["check", `${root}/empty`])
  expect(
    empty.code === 1,
    `an empty page should give an error code, gave ${empty.code}`,
  )
  expect(
    empty.err.includes(`${root}/empty answered with an empty page.`),
    `an empty page was not reported: ${empty.err}`,
  )

  const gone = await run(["check", `${root}/gone`])
  expect(gone.code === 1, "a 404 should give an error code")
  expect(gone.err.includes("answered 404"), `404 was not reported: ${gone.err}`)

  // One address that cannot be read does not hide what is wrong on the others.
  const both = await run(["check", `${root}/page`, `${root}/gone`])
  expect(
    both.code === 1 &&
      both.out === withoutBom.out &&
      both.err === withoutBom.err + gone.err,
    `a 404 beside another page gave other answers than the two alone: ${both.out.slice(0, 160)} ${both.err}`,
  )

  server.stop(true)
  const nobody = await run(["check", root])
  expect(
    nobody.code === 1,
    "an address where nobody answers should give an error code",
  )
  expect(
    nobody.err.includes(`Could not reach ${root}`),
    `an address where nobody answers was not reported: ${nobody.err}`,
  )
})

// A block that throws does not take the others' findings with it: they are
// printed first, and the error after them.
const thrown = await atOnce(AT_ONCE, blocks).then(
  () => undefined,
  (error: unknown) => ({ error }),
)

const differences = differing.flat()
const failed = failures.flat()

if (differences.length > 0) {
  console.error(
    `${differences.length} runs answered differently from ${COMPARE}:\n\n${differences.map((d) => `  ${d}`).join("\n\n")}\n`,
  )
}

if (failed.length > 0) {
  console.error(
    `The command line tool does not behave as promised:\n\n${failed
      .map((line) => `  ${line}`)
      .join("\n")}\n`,
  )
}

if (thrown) throw thrown.error
if (differences.length > 0 || failed.length > 0) process.exit(1)

console.log(`The command line tool answers as it should on ${runCount} runs.`)
