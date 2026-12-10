import { describe, expect, it } from "bun:test"

import { hasHeading, isHigher, isVersion, versionAtStart } from "./version"

describe("the version numbers a release can have", () => {
  it("takes a version and a release candidate of one", () => {
    for (const text of ["0.51.0", "1.0.0", "1.0.0-rc.1", "1.2.3-rc.12"])
      expect(isVersion(text), text).toBe(true)
  })

  it("refuses the forms that sort or read wrongly", () => {
    // `rc2` sorts after `rc10` as text, and npm compares the parts after the
    // hyphen by number only when they are separated by a dot.
    for (const text of [
      "1.0",
      "v1.0.0",
      "01.0.0",
      "1.0.0-rc1",
      "1.0.0-rc.0",
      "1.0.0-beta.1",
      "1.0.0-rc.1+build",
      "1.0.0 ",
    ])
      expect(isVersion(text), text).toBe(false)
  })

  it("puts a release candidate before the version it is a candidate for", () => {
    expect(isHigher("1.0.0-rc.1", "0.51.0")).toBe(true)
    expect(isHigher("1.0.0", "1.0.0-rc.1")).toBe(true)
    expect(isHigher("1.0.0-rc.2", "1.0.0-rc.1")).toBe(true)
    expect(isHigher("1.0.0-rc.10", "1.0.0-rc.2")).toBe(true)
    expect(isHigher("1.0.0-rc.1", "1.0.0")).toBe(false)
    expect(isHigher("1.0.0", "1.0.0")).toBe(false)
    expect(isHigher("0.52.0", "0.51.0")).toBe(true)
    expect(isHigher("0.9.0", "0.10.0")).toBe(false)
  })

  it("reads the version at the start of a heading in the changelog", () => {
    expect(versionAtStart("1.0.0-rc.1 (2026-12-11)")).toBe("1.0.0-rc.1")
    expect(versionAtStart("0.51.0 (2026-12-05)")).toBe("0.51.0")
    expect(versionAtStart("1.0.0")).toBe("1.0.0")
    expect(versionAtStart("Unreleased")).toBeUndefined()
  })

  it("finds the heading of a version, and not of its candidate", () => {
    const changelog =
      "## Unreleased\n\n## 1.0.0-rc.1 (2026-12-11)\n\n## 0.51.0 (2026-12-05)\n"
    expect(hasHeading(changelog, "1.0.0-rc.1")).toBe(true)
    expect(hasHeading(changelog, "0.51.0")).toBe(true)
    // `\b` after the number matched before the hyphen of the candidate.
    expect(hasHeading(changelog, "1.0.0")).toBe(false)
    expect(hasHeading(changelog, "0.51")).toBe(false)
  })
})
