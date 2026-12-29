import { afterEach, describe, expect, it } from "vitest"

import { resetSystemScheme, setSystemScheme } from "./color-scheme"

describe("the colour scheme a test leaves behind", () => {
  afterEach(resetSystemScheme)

  it("is light after the emulation is taken away, whatever the machine is set to", async () => {
    await setSystemScheme("dark")
    expect(matchMedia("(prefers-color-scheme: dark)").matches).toBe(true)
    await resetSystemScheme()
    expect(matchMedia("(prefers-color-scheme: dark)").matches).toBe(false)
    expect(matchMedia("print").matches).toBe(false)
  })
})
