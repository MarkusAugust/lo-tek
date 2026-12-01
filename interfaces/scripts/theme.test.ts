/**
 * That the theme says what it did with each brand colour, to the one who
 * calls `buildTheme` from `@lo-tek/interfaces/theme`.
 *
 * The rows are worked out in the core, and `core/scripts/check-core.ts` holds
 * the core to the expected results. What is tested here is the way out: that
 * the rows come through the entry point a consumer imports, with the names
 * the types give them, and that a recipe the core refuses is refused there.
 *
 * Run with: bun test ./scripts/, or as part of `bun run build`.
 */

import { expect, test } from "bun:test"
import {
  buildTheme,
  checkRecipe,
  type RecipeProblem,
  type RecipeValue,
  recipeBrands,
  recipeValues,
  suggestPalettes,
  type ThemeBrand,
  type ThemeBrandFill,
  type ThemePalette,
  type ThemePaletteColor,
  type ThemePalettes,
  type ThemeRecipe,
} from "../src/tokens/theme.js"
import {
  checkTheme,
  inspectTheme,
  type ThemeProblem,
  type ThemeReport,
} from "../src/tokens/theme-check.js"

test("a light brand colour comes back with what became of it", () => {
  const brands: ThemeBrand[] = buildTheme({ brand1: "#F7DF1E" }).brands
  expect(brands.length).toBe(1)
  const [brand] = brands
  expect(Object.keys(brand).sort()).toEqual([
    "dark",
    "family",
    "given",
    "light",
    "reasons",
    "summary",
  ])
  // What became of it, in the core's words: one line, and the reasons under
  // it. The types say text and a list of texts, and `tsc` holds them to it.
  const summary: string = brand.summary
  const reasons: string[] = brand.reasons
  expect(summary).toBe(
    "brand1: #f7df1e gives the fill #7a6d00 in the light theme and #a19100 in the dark theme.",
  )
  expect(reasons.length).toBe(3)
  expect(reasons[0]).toStartWith(
    "In the light theme #f7df1e cannot be the fill as it is: against the page it would have a contrast of 1.35:1, and 3.1:1 is required; ",
  )
  expect(reasons[2]).toBe(
    "In the dark theme the fill is less saturated than #f7df1e, with 74% of its chroma: a screen cannot show more at that lightness.",
  )
  expect(brand.family).toBe("brand1")
  expect(brand.given).toBe("#f7df1e")

  // The yellow is far too light to be the fill on a light page, and sRGB has
  // no room for its chroma at the lightness of the role.
  const light: ThemeBrandFill = brand.light
  expect(Object.keys(light).sort()).toEqual(["breaks", "chromaKept", "fill"])
  expect(light.fill).toBe("#7a6d00")
  expect(light.chromaKept).toBeCloseTo(0.608, 2)
  expect(light.breaks.map((b) => `${b.family}: ${b.promise}`)).toEqual([
    "brand1: fill on canvas",
    "brand1: fill on raised",
    "brand1: content on top of fill",
  ])
  expect(Object.keys(light.breaks[0]).sort()).toEqual([
    "family",
    "promise",
    "ratio",
    "required",
  ])
  expect(light.breaks[0].ratio).toBeCloseTo(1.35, 2)
  expect(light.breaks[0].required).toBe(3.1)

  const dark: ThemeBrandFill = brand.dark
  expect(dark.fill).toBe("#a19100")
  expect(dark.chromaKept).toBeCloseTo(0.745, 2)
  expect(dark.breaks).toEqual([])
})

test("the rows are the given families, in the order of the contract", () => {
  const { brands } = buildTheme({ danger: "#b91c1c", accent: "#7c3aed" })
  expect(brands.map((b) => b.family)).toEqual(["accent", "danger"])
})

test("a theme without colours has no rows, and still has the field", () => {
  expect(buildTheme({ shape: { buttonRadius: "1rem" } }).brands).toEqual([])
})

// The types refuse these, but a recipe read from a file has no types, and a
// typo that is dropped looks like a recipe that worked.
test("a key the recipe does not have is refused, and named", () => {
  expect(() => buildTheme({ acent: "#7c3aed" } as ThemeRecipe)).toThrow(
    new Error("Unknown key in the recipe: acent"),
  )
  expect(() =>
    buildTheme({
      accent: "#7c3aed",
      shape: { radius: "0" },
      typography: { weights: { blod: 700 } },
    } as ThemeRecipe),
  ).toThrow(
    new Error(
      "Unknown key in the recipe: typography.weights.blod, shape.radius",
    ),
  )
})

test("typography and shape without keys are not a theme", () => {
  expect(() => buildTheme({ typography: {}, shape: {} })).toThrow(
    new Error(
      "The theme is empty. Give either brand colours, or typography and shape.",
    ),
  )
})

/*
 * What is wrong with a recipe, problem by problem and all at once: for a
 * form, where `buildTheme` would stop at the first thing and say nothing of
 * the rest. Each problem says which key, as the parts of its path, what
 * kind it is, and the sentence for a person, so nobody reads the sentence
 * to tell an unknown key from a refused value.
 */
test("checkRecipe says what is wrong, problem by problem, in the core's words", () => {
  const problems: RecipeProblem[] = checkRecipe({
    shape: { buttonRadius: "4px;" },
    acent: "#000",
    accent: "purple",
  })
  const alone = (recipe: unknown) => {
    try {
      buildTheme(recipe as ThemeRecipe)
    } catch (error) {
      return (error as Error).message
    }
    return "(the core takes it)"
  }
  // The unknown keys first, then the refused values in the order of the
  // schema: the order is part of the answer.
  expect(problems).toEqual([
    {
      path: ["acent"],
      kind: "unknown",
      message: "Unknown key in the recipe: acent",
    },
    {
      path: ["accent"],
      kind: "refused",
      message: alone({ accent: "purple" }),
    },
    {
      path: ["shape", "buttonRadius"],
      kind: "refused",
      message: alone({ shape: { buttonRadius: "4px;" } }),
    },
  ])
  // The kinds are a closed set, and the type says which.
  const kind: "unknown" | "refused" | "empty" | "notARecipe" = problems[0].kind
  expect(kind).toBe("unknown")
  expect(checkRecipe({ accent: "#7c3aed" })).toEqual([])
})

test("checkRecipe answers for what is no recipe, and for none at all", () => {
  // Never a refusal of its own: a list is answered, as a problem with the
  // whole recipe, which has no path.
  expect(checkRecipe([1]).map((p) => [p.path, p.kind])).toEqual([
    [[], "notARecipe"],
  ])
  expect(checkRecipe({}).map((p) => [p.path, p.kind])).toEqual([[[], "empty"]])
  // What cannot be written as JSON cannot be asked about: that is the one
  // thing the call itself refuses, and it says why.
  expect(() => checkRecipe(undefined)).toThrow(/JSON/)
})

test("a key with a dot in its name is not the key it looks like", () => {
  const paths = checkRecipe({
    "shape.buttonRadius": "4px",
    shape: { buttonRadius: "4px;" },
  }).map((p) => [p.path, p.kind])
  expect(paths).toEqual([
    [["shape.buttonRadius"], "unknown"],
    [["shape", "buttonRadius"], "refused"],
  ])
})

/*
 * What a recipe gives, as the core reads it: for a host that puts a recipe
 * into a form. `0` is not a colour, so it is not given for a family, and a
 * number comes as the text the core writes.
 */
test("recipeValues is what the recipe gives, as the core reads it", () => {
  const values: RecipeValue[] = recipeValues({
    shape: { fieldRadius: 0, buttonRadius: "1rem", surfaceRadius: true },
    typography: { weights: { bold: 700 } },
    acent: "#000",
    visited: 0,
    danger: "purple",
    accent: "#7c3aed",
  })
  expect(values).toEqual([
    { path: ["accent"], text: "#7c3aed" },
    { path: ["danger"], text: "purple" },
    { path: ["typography", "weights", "bold"], text: "700" },
    { path: ["shape", "buttonRadius"], text: "1rem" },
    { path: ["shape", "fieldRadius"], text: "0" },
  ])
  expect(recipeValues([1])).toEqual([])
})

/**
 * What became of each colour the core takes, while something else in the
 * recipe is refused: a host that shows a row per colour asks for the rows,
 * and does not have to put a recipe of its own together to get them.
 */
test("recipeBrands is the rows of the colours the core takes, whatever else is wrong", () => {
  const rows: ThemeBrand[] = recipeBrands({
    acent: "#000",
    shape: { buttonRadius: true },
    danger: "purple",
    brand1: "#F7DF1E",
  })
  expect(rows).toEqual(buildTheme({ brand1: "#F7DF1E" }).brands)
  expect(rows.map((row) => row.summary)).toEqual([
    "brand1: #f7df1e gives the fill #7a6d00 in the light theme and #a19100 in the dark theme.",
  ])
  // For a recipe that builds, they are the rows of the theme.
  const whole = { accent: "#39ff14", neutral: "#00e676", visited: "#ff8800" }
  expect(recipeBrands(whole)).toEqual(buildTheme(whole).brands)
  // The page a fill is measured against is the neutral family's, so the
  // neutral colour is in the reasons of the others, also beside a refused one.
  expect(recipeBrands({ ...whole, visited: "purple" })).toEqual(
    buildTheme({ accent: "#39ff14", neutral: "#00e676" }).brands,
  )
  expect(recipeBrands({ danger: "purple" })).toEqual([])
  expect(recipeBrands({})).toEqual([])
  expect(recipeBrands([1])).toEqual([])
})

/**
 * The two functions keep their shapes from 0.49. A script in plain
 * JavaScript that writes `if (checkTheme(css).length) process.exit(1)`
 * must still stop on a broken theme: given the report, `.length` would be
 * undefined, and the broken theme would pass without a word.
 */
test("checkTheme gives the problems as a list, and inspectTheme the whole report", () => {
  const css = ":root { color-scheme: light; --lt-color-danger-text: #ff9999; }"
  const problems: ThemeProblem[] = checkTheme(css)
  expect(Array.isArray(problems)).toBe(true)
  expect(problems.length).toBe(5)
  const report: ThemeReport = inspectTheme(css)
  expect(Array.isArray(report)).toBe(false)
  expect(report.problems).toEqual(problems)
  expect(report.verdict.kind).toBe("broken")
  expect(checkTheme(":root { color-scheme: light; }")).toEqual(
    inspectTheme(":root { color-scheme: light; }").problems,
  )
})

/**
 * The verdict on a theme is the core's: which of the four it is, and the
 * sentence. A host shows the sentence and acts on the kind.
 */
test("inspectTheme gives the verdict, and the tokens without a contrast promise", () => {
  const weak: ThemeReport = inspectTheme(
    ":root { color-scheme: light; --lt-color-danger-text: #ff9999; }",
  )
  const kind: "kept" | "broken" | "withoutColours" = weak.verdict.kind
  expect(kind).toBe("broken")
  expect(weak.verdict.message).toBe(
    "5 problems. Checked 1 value in 1 block, against 153 promises, in 1 file.",
  )
  const colourless = inspectTheme(":root { --lt-radius-button: 2.75rem; }")
  const others: number = colourless.others
  expect(others).toBe(1)
  expect(colourless.verdict).toEqual({
    kind: "withoutColours",
    message:
      "No contrast to check: 1 file sets only 1 token without a contrast promise, such as font, shape and the system colours.",
  })
})

/**
 * The palettes a recipe is suggested, to the one who calls
 * `suggestPalettes` from `@lo-tek/interfaces/theme`: five, each with a
 * colour for the families the recipe has not set, and the recipe's own
 * where it has. A colour the core suggests is the fill the theme gives it.
 */
test("suggestPalettes gives five palettes around the accent, and keeps what the recipe has set", () => {
  const found: ThemePalettes | null = suggestPalettes({
    accent: "#7C3AED",
    brand1: "#F7DF1E",
    brand3: "purple",
    typography: { fontFamily: "Arial (" },
  })
  if (found === null) throw new Error("no palettes")
  expect(found.from).toBe("#7c3aed")
  const palettes: ThemePalette[] = found.palettes
  expect(palettes.map((palette) => palette.name)).toEqual([
    "Near",
    "Opposite",
    "Three ways",
    "One hue",
    "Quiet",
  ])
  for (const palette of palettes) {
    const description: string = palette.description
    expect(description.trim()).not.toBe("")
    const colors: ThemePaletteColor[] = palette.colors
    // The refused brand3 has no row, and the given brand1 is kept.
    expect(
      colors.map((color) => [color.family, color.kept] as [string, boolean]),
    ).toEqual([
      ["visited", false],
      ["brand1", true],
      ["brand2", false],
      ["neutral", false],
    ])
    expect(colors[1].color).toBe("#f7df1e")
    for (const { family, color, kept } of colors) {
      expect(color).toMatch(/^#[0-9a-f]{6}$/)
      if (kept) continue
      const [brand] = buildTheme({ [family]: color }).brands
      expect(brand.light.fill).toBe(color)
    }
  }
})

test("suggestPalettes builds on LO-TEK's accent without one, and answers nothing to half a colour", () => {
  expect(suggestPalettes({})?.from).toBe("#1362ae")
  expect(suggestPalettes({ accent: false })?.palettes.length).toBe(5)
  expect(suggestPalettes({ accent: "#7c3a" })).toBeNull()
  expect(suggestPalettes({ accent: "purple" })).toBeNull()
  expect(suggestPalettes(["#7c3aed"])).toBeNull()
  expect(suggestPalettes(null)).toBeNull()
  expect(() => suggestPalettes(undefined)).toThrow(/JSON/)
})
