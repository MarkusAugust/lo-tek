/**
 * The file formats of the promise check: the manifest and the theme recipe
 * (`released/schemas/`).
 *
 * A consumer reads the manifest, so the manifest the package ships now must
 * be valid under the schema that was released. A consumer writes a theme
 * recipe, so every recipe that was valid at the release must still be valid
 * under the current schema, and `buildTheme` must still take it. The recipes
 * are collected from the repository and completed with small ones made for
 * the purpose (`PURPOSE_RECIPES`), until together they use every property,
 * every type a property can have, and every value a property is held to: a
 * property taken out of the schema is then caught, whichever it is.
 */

import { readFileSync } from "node:fs"
import { join } from "node:path"
import Ajv2020 from "ajv/dist/2020.js"

type Schema = {
  type?: string | string[]
  properties?: Record<string, Schema>
  anyOf?: Schema[]
  oneOf?: Schema[]
  enum?: unknown[]
  const?: unknown
  items?: Schema
}

/**
 * Recipes made for the purpose, for what the recipes in the repository do
 * not use: a weight or a line height as a number, a radius as the number 0.
 */
export const PURPOSE_RECIPES: Record<string, unknown> = {
  numbers: {
    typography: {
      weights: {
        regular: 400,
        medium: 500,
        semibold: 600,
        bold: 700,
        button: 500,
      },
      lineHeights: { default: 1.5, heading: 1.2, article: 1.7, compact: 1.25 },
    },
    shape: {
      buttonRadius: 0,
      fieldRadius: 0,
      surfaceRadius: 0,
      buttonBorderWidth: 0,
    },
  },
  texts: {
    $schema: "https://lo-tek.sobernetics.no/theme.schema.json",
    accent: "#7c3aed",
    visited: "#6d28d9",
    brand1: "#0f766e",
    brand2: "#b45309",
    brand3: "#be185d",
    neutral: "#64748b",
    danger: "#b91c1c",
    warning: "#a16207",
    success: "#15803d",
    typography: {
      fontFamily: "Inter, system-ui, sans-serif",
      weights: {
        regular: "400",
        medium: "500",
        semibold: "600",
        bold: "700",
        button: "600",
      },
      lineHeights: {
        default: "1.5",
        heading: "1.2",
        article: "1.7",
        compact: "1.25",
      },
    },
    shape: {
      buttonRadius: "0.5rem",
      fieldRadius: "0.25rem",
      surfaceRadius: "1rem",
      buttonBorderWidth: "2px",
    },
  },
}

/** The recipes in the repository: the core's examples, each by its name. */
export function repositoryRecipes(
  repositoryRoot: string,
): Record<string, unknown> {
  const examples = JSON.parse(
    readFileSync(join(repositoryRoot, "core/theme/recipes.json"), "utf8"),
  ) as Record<string, { recipe: unknown }>
  return Object.fromEntries(
    Object.entries(examples).map(([name, e]) => [`core-${name}`, e.recipe]),
  )
}

const typeOf = (v: unknown) =>
  v === null
    ? "null"
    : Array.isArray(v)
      ? "array"
      : Number.isInteger(v)
        ? "integer"
        : typeof v

/**
 * What a schema lets a recipe use, each as a path: every property, each type
 * a property can have, and each value of an `enum` or a `const`.
 */
export function wanted(schema: Schema, at = ""): string[] {
  const out: string[] = []
  const types = Array.isArray(schema.type)
    ? schema.type
    : schema.type
      ? [schema.type]
      : []
  if (types.length > 1) for (const t of types) out.push(`${at} as ${t}`)
  for (const v of schema.enum ?? []) out.push(`${at} = ${JSON.stringify(v)}`)
  if ("const" in schema) out.push(`${at} = ${JSON.stringify(schema.const)}`)
  for (const alternative of [...(schema.anyOf ?? []), ...(schema.oneOf ?? [])])
    out.push(...wanted(alternative, at))
  for (const [name, p] of Object.entries(schema.properties ?? {})) {
    out.push(`${at}/${name}`)
    out.push(...wanted(p, `${at}/${name}`))
  }
  if (schema.items) out.push(...wanted(schema.items, `${at}[]`))
  return out
}

/** What a recipe uses, in the same paths as `wanted()`. */
export function usedBy(value: unknown, at = ""): string[] {
  const out: string[] = []
  if (at !== "") {
    const t = typeOf(value)
    out.push(`${at} as ${t}`, `${at} = ${JSON.stringify(value)}`)
    if (t === "integer") out.push(`${at} as number`)
  }
  if (Array.isArray(value))
    for (const x of value) out.push(...usedBy(x, `${at}[]`))
  else if (value && typeof value === "object")
    for (const [k, v] of Object.entries(value)) {
      out.push(`${at}/${k}`)
      out.push(...usedBy(v, `${at}/${k}`))
    }
  return out
}

/** What the schema lets a recipe use that no recipe uses. */
export function notUsed(schema: Schema, recipes: unknown[]): string[] {
  const used = new Set(recipes.flatMap((r) => usedBy(r)))
  return [...new Set(wanted(schema))].filter((w) => !used.has(w))
}

const ajv = () =>
  new Ajv2020({
    allErrors: true,
    strict: false,
    formats: { uri: (value: string) => URL.canParse(value) },
  })

/** The faults of the current manifest under the released schema. */
export function checkManifest(
  releasedSchema: object,
  manifest: unknown,
): string[] {
  const validate = ajv().compile(releasedSchema)
  // The anatomies and tables of the builders are outside the promise, and
  // optional in the schema: a design tool's change to them is not a break.
  const promised = structuredClone(manifest) as {
    builders?: Array<Record<string, unknown>>
  }
  for (const b of promised.builders ?? []) {
    delete b.anatomy
    delete b.table
  }
  if (validate(promised)) return []
  return (validate.errors ?? []).map(
    (e) =>
      `promise › schemas › manifest: ${e.instancePath || "/"} ${e.message}${detail(e.params)}`,
  )
}

/** The faults of a released recipe under the current schema and `buildTheme`. */
export function checkRecipe(
  file: string,
  recipe: unknown,
  currentSchema: object,
  buildTheme: (recipe: never) => unknown,
): string[] {
  const validate = ajv().compile(currentSchema)
  const faults = validate(recipe)
    ? []
    : (validate.errors ?? []).map(
        (e) =>
          `promise › schemas › recipes/${file}: ${e.instancePath || "/"} ${e.message}${detail(e.params)}`,
      )
  try {
    buildTheme(recipe as never)
  } catch (error) {
    faults.push(
      `promise › schemas › recipes/${file}: buildTheme refuses it: ${(error instanceof Error ? error.message : String(error)).split("\n")[0]}`,
    )
  }
  return faults
}

function detail(params: Record<string, unknown> | undefined): string {
  if (params && "additionalProperty" in params)
    return `: ${params.additionalProperty}`
  if (params && "missingProperty" in params)
    return `: ${params.missingProperty}`
  return ""
}
