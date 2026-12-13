/**
 * Checks that the parameters of every function in `Lt` keep the places,
 * types and requiredness they had when they were released, so that a new
 * option can only come after them, and optional.
 *
 * `Lt` in Java and Kotlin takes the options by position. `GenerateApi.kt`
 * writes the parameters from the manifest: the required options first, then
 * the manifest's order, each with a Kotlin type from the option's kind. The
 * Kotlin page tells a Java developer to write `null` for the options before
 * the one they need. `descriptionId` was added to `lt.sessionTimeout()` as
 * its second option, and `Lt.sessionTimeout("t", null, 600)`, written for
 * 0.51.0 to set `expiresAt`, then set `warnAt` without an error, since both
 * are numbers. Making a required option optional moves it after the
 * required ones in the same way: `Lt.navigation("menu", "Main menu")` would
 * swap the id and the label, both strings. And an option of another type
 * changes the method's signature, so a class compiled against the release
 * stops with `NoSuchMethodError`. The manifest takes all of it from the
 * source, so nothing but this check stands between the options type in
 * `src/` and every Java caller.
 *
 * The parameters are worked out here as `GenerateApi.kt` writes them
 * (`signature` and `kotlinType` there), and a change to either is a change
 * to this file.
 *
 * The options of `lt` in TypeScript are an object, read by name, so their
 * order means nothing there. The check is for the positional API.
 *
 * What was released is in `released-option-order.json`: each builder
 * function, also one without options, with its parameters in the order
 * Java and Kotlin take them, each with its Kotlin type (`?` left out) and
 * whether it is required. `prepare-version` writes it again at every
 * release, after it has run this check on the source being released, so a
 * new option is frozen once it is out. Change it by hand only for a
 * breaking change in a major version.
 *
 * The parameters worked out here are a copy of `GenerateApi.kt`, and
 * nothing here can see that copy drift. `ReleasedParametersTest` in
 * `kotlin/` therefore reads the same file, and holds the compiled `Lt` to
 * it by reflection. The record is JSON so that both read it as it is.
 *
 * Run with: bun run check:option-order
 */

import { join } from "node:path"
import { fileURLToPath } from "node:url"
import released from "./released-option-order.json"

/** A parameter of a function in `Lt`: its Kotlin type, `?` left out. */
export type Parameter = {
  readonly name: string
  readonly type: string
  readonly required: boolean
}

export type ParameterLists = Readonly<Record<string, readonly Parameter[]>>

export type ManifestOption = {
  name: string
  required: boolean
  type: { kind: string; values?: string[] }
}

export type Manifest = {
  builders: { name: string; options: ManifestOption[] }[]
}

const RECORD = "scripts/released-option-order.json"

/** The parameters of `Lt` as the last release has them. */
export const RELEASED_OPTION_ORDER: ParameterLists = released

/** The enums shared by the name of the option, as `shared` in `GenerateApi.kt`. */
const SHARED_ENUMS: Readonly<Record<string, string>> = {
  state: "FieldState",
  required: "RequiredMarker",
}

/** As `pascal` in `GenerateApi.kt`. */
const pascal = (s: string) =>
  s
    .split(/[-_]/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("")

/** The Kotlin type of an option, as `kotlinType` in `GenerateApi.kt`, without the `?`. */
export function kotlinType(builder: string, option: ManifestOption): string {
  switch (option.type.kind) {
    case "values":
      return SHARED_ENUMS[option.name] ?? pascal(builder) + pascal(option.name)
    case "flag":
      return "Boolean"
    case "text":
      return "String"
    case "number":
      return "Number"
    case "textList":
      return "List<String>"
    default:
      throw new Error(
        `lt.${builder}(): the option ${option.name} is of the kind ${option.type.kind}, which GenerateApi.kt does not know. Give it a Kotlin type there and here.`,
      )
  }
}

/**
 * The parameters of each function in `Lt`, as `signature` in
 * `GenerateApi.kt` writes them: the required options first, then the
 * manifest's order. Both sorts keep the order of equals.
 */
export function kotlinParameters(
  manifest: Manifest,
): Record<string, Parameter[]> {
  return Object.fromEntries(
    manifest.builders.map((b) => [
      b.name,
      [...b.options]
        .sort((a, c) => Number(!a.required) - Number(!c.required))
        .map((o) => ({
          name: o.name,
          type: kotlinType(b.name, o),
          required: o.required,
        })),
    ]),
  )
}

const kotlin = (p: Parameter) => `${p.type}${p.required ? "" : "?"}`
const list = (ps: readonly Parameter[]) =>
  ps.map((p) => `${p.name}: ${kotlin(p)}`).join(", ")

const MAJOR = `Changing a released parameter is breaking: only in a major version, with a "Breaking" entry in CHANGELOG.md, and then its line in ${RECORD} is changed by hand.`

/**
 * What breaks a call to `Lt`, from source or compiled: a released function
 * or option that is gone, a released option in another place, of another
 * type or no longer as required as it was, and a new option that is
 * required. A new optional option after the released ones, and a new
 * builder function, are fine.
 */
export function parameterFaults(
  released: ParameterLists,
  current: ParameterLists,
): string[] {
  const faults: string[] = []
  for (const [name, was] of Object.entries(released)) {
    const now = current[name]
    if (now === undefined) {
      faults.push(
        `Lt.${name}() was released, and is gone or has a new name. That breaks every caller: it can only happen in a major version, with a "Breaking" entry in CHANGELOG.md, and then its line in ${RECORD} is changed by hand.`,
      )
      continue
    }
    const both = `Released: ${list(was)}. Now: ${list(now)}.`
    for (const [i, before] of was.entries()) {
      const after = now[i]
      if (after?.name !== before.name) {
        const j = now.findIndex((p) => p.name === before.name)
        const moved = now[j]
        const what =
          moved === undefined
            ? `\`${before.name}\` is gone or has a new name`
            : `\`${before.name}\` was parameter ${i + 1} and is now parameter ${j + 1}` +
              (moved.required === before.required
                ? ""
                : `, since it is now ${moved.required ? "required" : "optional"}, and the required options come first (GenerateApi.kt)`)
        faults.push(
          `Lt.${name}(): ${what}. ${both} ` +
            `Lt in Java and Kotlin takes the options by position, so a call written for the released order would set another option, without an error where the types match. ` +
            `Declare a new option after ${was[was.length - 1].name} in the options type in src/, keep the released ones in their order, and keep a required one required. ${MAJOR}`,
        )
        break
      }
      if (after.type !== before.type) {
        faults.push(
          `Lt.${name}(): \`${before.name}\` was \`${kotlin(before)}\` and is now \`${kotlin(after)}\`. ${both} ` +
            `A call written for the release passes the old type and no longer compiles, and a class compiled against it stops with NoSuchMethodError. ` +
            `Keep the option's type, and add an option of the new type after ${was[was.length - 1].name}. ${MAJOR}`,
        )
      } else if (after.required !== before.required) {
        faults.push(
          `Lt.${name}(): \`${before.name}\` was ${before.required ? "required" : "optional"} (\`${kotlin(before)}\`) and is now ${after.required ? "required" : "optional"} (\`${kotlin(after)}\`). ${both} ` +
            (after.required
              ? `Every call written for the release may leave it out. Keep it optional in the options type in src/. ${MAJOR}`
              : `In this place a call still compiles, but a flag is \`boolean\` on the JVM when it is required and \`Boolean\` when it is optional, so a class compiled against the release would stop with NoSuchMethodError. Keep it required in the options type in src/, or, for another type than a flag, change its line in ${RECORD} by hand in the same change, with an entry in CHANGELOG.md.`),
        )
      }
    }
    for (const added of now) {
      if (!added.required || was.some((p) => p.name === added.name)) continue
      faults.push(
        `Lt.${name}(): \`${added.name}\` is new and required. ${both} ` +
          `Every call written for the release leaves it out, and the required options come first (GenerateApi.kt). ` +
          `Make it optional, with a default, or add it in a major version, with a "Breaking" entry in CHANGELOG.md.`,
      )
    }
  }
  return faults
}

/**
 * The check on a manifest: the parameters it gives, what breaks against
 * the record, and a line that says what was compared, counted from the
 * manifest, so an empty record or a manifest without builder functions
 * cannot pass in silence.
 */
export function checkOptionOrder(
  released: ParameterLists,
  manifest: Manifest,
): { current: Record<string, Parameter[]>; faults: string[]; summary: string } {
  const current = kotlinParameters(manifest)
  const faults = parameterFaults(released, current)
  const names = Object.keys(released)
  const compared = names.filter((name) => name in current)
  const options = compared.reduce((sum, name) => sum + released[name].length, 0)
  const added = Object.keys(current).filter((name) => !(name in released))
  if (names.length === 0 || options === 0)
    faults.push(
      `${RECORD} lists no options, so nothing was compared. Write it with recordFile() from the manifest of the last release.`,
    )
  return {
    current,
    faults,
    summary:
      `Compared ${compared.length} of ${names.length} released builder functions, ${options} parameters, with the ${Object.keys(current).length} the manifest gives.` +
      (added.length > 0 ? ` New since the release: ${added.join(", ")}.` : ""),
  }
}

/** The faults as the check prints them. */
export function report(faults: readonly string[]): string {
  return `${faults.length === 1 ? "One fault" : `${faults.length} faults`} in the parameters of Lt against the release:\n\n${faults.map((f) => `  ${f}`).join("\n\n")}`
}

/**
 * `released-option-order.json` as `prepare-version` writes it: every
 * builder function, one without options with an empty list, so that
 * a required option on it, or its removal, is a fault and not a new
 * builder function. Biome formats it after.
 */
export function recordFile(current: ParameterLists): string {
  const lines = Object.entries(current).map(
    ([name, parameters]) =>
      `  ${JSON.stringify(name)}: [${parameters.map((p) => `{ "name": ${JSON.stringify(p.name)}, "type": ${JSON.stringify(p.type)}, "required": ${p.required} }`).join(", ")}]`,
  )
  return `{\n${lines.join(",\n")}\n}\n`
}

if (import.meta.main) {
  const ROOT = fileURLToPath(new URL("..", import.meta.url))
  const manifest = await Bun.file(join(ROOT, "manifest/manifest.json")).json()
  const { faults, summary } = checkOptionOrder(RELEASED_OPTION_ORDER, manifest)
  console.log(summary)
  if (faults.length > 0) {
    console.error(`\n✗ ${report(faults)}\n`)
    process.exit(1)
  }
  console.log(
    "✓ Every released parameter of Lt is in its place, with its type.",
  )
}
