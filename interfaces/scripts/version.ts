/**
 * The version numbers a release can have, in one place for the scripts that
 * set and check one.
 *
 * A version is `1.2.3`, or a release candidate for one, `1.2.3-rc.1`: the
 * code that is to become the version, released to be tried first. It sorts
 * before `1.2.3`, and is published as any version, under `latest`, since the
 * documentation describes the version on master. The scripts compared three
 * numbers and read three numbers from the changelog, so `prepare-version`
 * refused a candidate, and `check-version` would have read the heading
 * `1.0.0-rc.1` as `1.0.0`.
 *
 * Only `rc.N` is allowed after the hyphen. `rc2` sorts after `rc10`, and
 * npm compares the parts after the hyphen as numbers only when a dot
 * separates them.
 */

const NUMBER = String.raw`(?:0|[1-9]\d*)`
const FORM = String.raw`${NUMBER}\.${NUMBER}\.${NUMBER}(?:-rc\.[1-9]\d*)?`

/** True for `1.2.3` and `1.2.3-rc.1`, and for nothing else. */
export const isVersion = (text: string): boolean =>
  new RegExp(`^${FORM}$`).test(text)

/** True when `candidate` comes after `previous`, by the order npm uses. */
export const isHigher = (candidate: string, previous: string): boolean =>
  Bun.semver.order(candidate, previous) === 1

/** The version a heading in the changelog begins with, as `1.0.0-rc.1 (…)`. */
export const versionAtStart = (heading: string): string | undefined =>
  heading.match(new RegExp(`^(${FORM})(?= |$)`))?.[1]

/** True when the changelog has a heading for exactly this version. */
export const hasHeading = (changelog: string, version: string): boolean =>
  changelog
    .split("\n")
    .some(
      (line) =>
        line.startsWith("## ") && versionAtStart(line.slice(3)) === version,
    )
