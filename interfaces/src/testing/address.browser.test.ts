import { afterEach, describe, expect, it } from "vitest"
import { goTo, setAddress } from "./address"

describe("goTo", () => {
  afterEach(() => setAddress(""))

  it("navigates to a fragment the browser writes encoded", async () => {
    await goTo("café plan")
    expect(location.hash).toBe("#caf%C3%A9%20plan")
  })

  it("returns when the address is already at a fragment written encoded", async () => {
    await goTo("café plan")
    await goTo("café plan")
    expect(location.hash).toBe("#caf%C3%A9%20plan")
  }, 3000)
})
