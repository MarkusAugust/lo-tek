/**
 * What the builder functions write, held to the release
 * (`released/cases.json`).
 *
 * Every attribute a builder function writes ends up in the consumer's
 * markup, where it is styled and tested against, so the promise covers it.
 * No compiler sees a value change: `lt.button({ variant: "ghost" })` still
 * compiles when it writes `data-variant="quiet"`. So every case the release
 * wrote (`manifest/build-cases.json`, every builder function called with the
 * combinations of its options) is run through `lt` as it is now, and the
 * attributes must be the same names with the same values, in any order. A
 * case only the new code has is not compared, and neither is one that threw
 * in the release: no consumer relied on it.
 *
 * Kotlin runs the same cases through `Lt`, with the same fault lines.
 */

export type Case = {
  builder: string
  options: Record<string, unknown>
  expected?: unknown
  throws?: string
}

/** A result as one value per attribute: `dialog.aria-labelledby`, `tabs[0].id`. */
export function flattenResult(value: unknown, path = ""): Map<string, string> {
  const out = new Map<string, string>()
  const visit = (v: unknown, at: string) => {
    if (Array.isArray(v))
      v.forEach((x, i) => {
        visit(x, `${at}[${i}]`)
      })
    else if (typeof v === "function") return
    else if (v && typeof v === "object") {
      for (const [k, x] of Object.entries(v))
        visit(x, at === "" ? k : `${at}.${k}`)
    } else if (v !== undefined) out.set(at, JSON.stringify(v))
  }
  visit(value, path)
  return out
}

const call = (c: Case) => `${c.builder}(${JSON.stringify(c.options)})`

/** The faults for the released cases, against the builder functions in `lt` now. */
export function compareCases(
  cases: Case[],
  lt: Record<string, unknown>,
  side = "cases",
): { faults: string[]; compared: number } {
  const faults: string[] = []
  let compared = 0
  const warn = console.warn
  console.warn = () => {}
  try {
    for (const c of cases) {
      if (!("expected" in c)) continue
      const build = lt[c.builder]
      if (typeof build !== "function") {
        faults.push(
          `promise › ${side} › ${call(c)}: the builder function is gone`,
        )
        continue
      }
      let result: unknown
      try {
        result = build(c.options)
      } catch (error) {
        faults.push(
          `promise › ${side} › ${call(c)}: throws ${JSON.stringify(error instanceof Error ? error.message : String(error))}`,
        )
        continue
      }
      const before = flattenResult(c.expected)
      const now = flattenResult(result)
      for (const [attribute, old] of before) {
        const value = now.get(attribute)
        if (value === undefined)
          faults.push(
            `promise › ${side} › ${call(c)}: ${attribute} was ${old}, is missing`,
          )
        else if (value !== old)
          faults.push(
            `promise › ${side} › ${call(c)}: ${attribute} was ${old}, is ${value}`,
          )
      }
      for (const [attribute, value] of now)
        if (!before.has(attribute))
          faults.push(
            `promise › ${side} › ${call(c)}: ${attribute} is new, ${value}`,
          )
      compared++
    }
  } finally {
    console.warn = warn
  }
  return { faults, compared }
}

/**
 * The released option values no case passes: a value of a builder option
 * from the manifest, and `true` and `false` for a flag. A release that
 * leaves one out would not hold what that value writes.
 */
export function uncovered(
  builders: Array<{
    name: string
    options: Array<{ name: string; type: { kind: string; values?: string[] } }>
  }>,
  cases: Case[],
): string[] {
  const missing: string[] = []
  for (const b of builders)
    for (const o of b.options) {
      const wanted =
        o.type.kind === "values"
          ? (o.type.values ?? [])
          : o.type.kind === "flag"
            ? [true, false]
            : []
      for (const value of wanted)
        if (
          !cases.some(
            (c) =>
              c.builder === b.name &&
              "expected" in c &&
              c.options[o.name] === value,
          )
        )
          missing.push(`${b.name}({ ${o.name}: ${JSON.stringify(value)} })`)
    }
  return missing
}
