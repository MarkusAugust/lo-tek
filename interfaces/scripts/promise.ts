/**
 * What every side of the promise check shares: the fault lines, the
 * accepted breaks and the gate on them, and the diff of two lists.
 *
 * The top of `CHANGELOG.md` promises what changes only in a new major
 * version from 1.0.0. The check answers one question for every change: would
 * a consumer written against the last release, that keeps to the promise,
 * stop compiling, stop linking, stop parsing or get other markup? A fault is
 * one line, the same on every side and in every job, so that a break can be
 * accepted by its exact text in `released/accepted.json`:
 *
 *   promise › <side> › <where>: <what>
 *
 * Before 1.0.0, and for a candidate of a new major version, a break can be
 * accepted with a "Breaking" entry under "Unreleased" in the changelog. From
 * 1.0.0 the file must be empty, so that a break cannot get out in a minor
 * version.
 */

import { isVersion } from "./version.js"

export type Accepted = { fault: string; reason: string }

/** The sides this package checks itself; an accepted entry for another side is matched by that side. */
export const OWN_SIDES = ["ts", "names", "schemas", "react", "accepted"]

/** A fault of the record itself is a hand edit, and is never accepted. */
export const NEVER_ACCEPTED = ["record"]

/** What to do, printed after each fault. Not part of the fault: `accepted.json` holds the fault alone. */
export const WHAT_TO_DO =
  'put the code back, or before 1.0.0 add the line to released/accepted.json with a reason and a "Breaking" entry in the changelog'
export const SEPARATOR = "  ← "

export const printed = (fault: string) =>
  `${fault}${SEPARATOR}${
    NEVER_ACCEPTED.includes(sideOf(fault) ?? "")
      ? "released/ is written only by prepare-version: put it back as it was released"
      : WHAT_TO_DO
  }`

/** The fault an entry names, with what to do taken off if it was copied along. */
export const faultOf = (entry: Accepted) =>
  entry.fault.split(SEPARATOR)[0]?.trim()

/** The side a fault belongs to: `ts` in `promise › ts › …`. */
export const sideOf = (fault: string) =>
  /^promise › ([a-z]+) ›/.exec(fault)?.[1]

/** Reads and checks the shape of `accepted.json`. */
export function parseAccepted(text: string): Accepted[] {
  const value = JSON.parse(text) as unknown
  if (!Array.isArray(value))
    throw new Error("released/accepted.json is not a list.")
  return value.map((entry, i) => {
    if (
      typeof entry !== "object" ||
      entry === null ||
      typeof (entry as Accepted).fault !== "string" ||
      typeof (entry as Accepted).reason !== "string" ||
      (entry as Accepted).reason.trim() === ""
    )
      throw new Error(
        `released/accepted.json, entry ${i + 1}: each entry is { "fault": "<the line as printed>", "reason": "<why>" }.`,
      )
    return entry as Accepted
  })
}

/**
 * Whether a version may accept a break: before 1.0.0, or a candidate of a
 * new major version (`1.0.0-rc.2`, `2.0.0-rc.1`). Not `1.0.0` itself, and not
 * `1.1.0` or a candidate of it.
 */
export function mayAccept(version: string): boolean {
  if (!isVersion(version)) return false
  const [core, pre] = version.split("-", 2) as [string, string | undefined]
  const [major, minor, patch] = core.split(".").map(Number) as [
    number,
    number,
    number,
  ]
  if (major === 0) return true
  return minor === 0 && patch === 0 && pre !== undefined
}

/** Whether "Unreleased" in the changelog has "### Breaking" with at least one item. */
export function hasBreakingEntry(changelog: string): boolean {
  const start = changelog.indexOf("## Unreleased")
  if (start === -1) return false
  const rest = changelog.slice(start + "## Unreleased".length)
  const end = rest.search(/\n## /)
  const unreleased = end === -1 ? rest : rest.slice(0, end)
  const breaking = unreleased.indexOf("### Breaking")
  if (breaking === -1) return false
  const after = unreleased.slice(breaking + "### Breaking".length)
  const next = after.search(/\n### /)
  return /^\s*[-*] \S/m.test(next === -1 ? after : after.slice(0, next))
}

/**
 * The gate on `accepted.json` for this package's version and changelog:
 * faults of its own, or none.
 */
export function gate(
  accepted: Accepted[],
  version: string,
  changelog: string,
): string[] {
  if (accepted.length === 0) return []
  const faults: string[] = []
  if (!mayAccept(version))
    faults.push(
      `promise › accepted › released/accepted.json: ${version} cannot accept a break, only a version before 1.0.0 or a candidate of a new major version can`,
    )
  if (!hasBreakingEntry(changelog))
    faults.push(
      'promise › accepted › released/accepted.json: "## Unreleased" in interfaces/CHANGELOG.md has no "### Breaking" with an item, and an accepted break needs one',
    )
  return faults
}

/**
 * Takes away the faults that are accepted. An entry for one of this
 * package's own sides that matches nothing is a fault of its own; one for
 * another side (Kotlin, Java, the command line) is left to that side and to
 * `prepare-version`, which runs them all.
 */
export function applyAccepted(
  faults: string[],
  accepted: Accepted[],
): { faults: string[]; matched: string[] } {
  const refused = accepted
    .map(faultOf)
    .filter((f) => NEVER_ACCEPTED.includes(sideOf(f) ?? ""))
    .map(
      (f) =>
        `promise › accepted › ${f}: a fault of the record cannot be accepted; write the record again with prepare-version`,
    )
  const wanted = new Set(
    accepted
      .map(faultOf)
      .filter((f) => !NEVER_ACCEPTED.includes(sideOf(f) ?? "")),
  )
  const left = faults.filter((f) => !wanted.has(f))
  const found = new Set(faults)
  const matched = [...wanted].filter((f) => found.has(f))
  const unmatched = [...wanted]
    .filter((f) => !found.has(f) && OWN_SIDES.includes(sideOf(f) ?? ""))
    .map((f) => `promise › accepted › ${f}: matches nothing`)
  return { faults: [...left, ...unmatched, ...refused], matched }
}

/** Every entry that no side matched, from the matched lists of all sides. */
export function unmatchedAnywhere(
  accepted: Accepted[],
  matched: string[],
): string[] {
  const found = new Set(matched)
  return accepted
    .map(faultOf)
    .filter((f) => !found.has(f))
    .map((f) => `promise › accepted › ${f}: matches nothing`)
}

/** Sorts the keys of an object, deeply, so a record written twice is the same text. */
export function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted)
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((k) => [k, sorted((value as Record<string, unknown>)[k])]),
    )
  return value
}

export const json = (value: unknown) =>
  `${JSON.stringify(sorted(value), null, 2)}\n`
