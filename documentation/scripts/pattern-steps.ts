/**
 * What a user does with each pattern, and what should come of it.
 *
 * A pattern page shows the pattern twice: as a page where the browser does the
 * work, and as an app where the server does. They are two ways to the same
 * thing for the user, so each is taken through the same steps, found by what
 * the user finds them by: the label, the role and the text. `check-patterns.ts`
 * takes the built demo through them, and `check-pattern-apps.ts` the app.
 */
import type { Page } from "playwright"
import { diagnoseRendered } from "../../interfaces/src/diagnostics/index.js"

export type Expect = (claim: boolean, description: string) => void

/** Opens the pattern as it is for someone who has just arrived. */
type Open = () => Promise<void>

/** Waits until `seen` is `wanted`, and returns what it was in the end. */
async function settled<T>(seen: () => Promise<T>, wanted: T): Promise<T> {
  const same = (value: T) => JSON.stringify(value) === JSON.stringify(wanted)
  let now = await seen()
  for (let i = 0; i < 60 && !same(now); i++) {
    await new Promise((resolve) => setTimeout(resolve, 50))
    now = await seen()
  }
  return now
}

const focused = (page: Page) =>
  page.evaluate(() => {
    const element = document.activeElement
    return element?.closest("lt-error-summary")
      ? "summary"
      : (element?.id ?? "")
  })

/** Form with validation. */
export async function form(page: Page, open: Open, expect: Expect) {
  const fixer = page.getByLabel("Fixer's address")
  const date = page.getByLabel("Deliver by")
  const order = page.getByRole("button", { name: "Order the job" })
  const summary = page.locator("lt-error-summary")

  /** The faults in the summary, the fields marked, and the faults beside them. */
  const state = async () => ({
    summary: (await summary.isVisible())
      ? [
          await summary.getByRole("heading").innerText(),
          ...(await summary.getByRole("link").allInnerTexts()),
        ]
      : [],
    invalid: await page
      .locator("input[aria-invalid='true']")
      .evaluateAll((all) => all.map((e) => e.id)),
    described: await page
      .locator("input[aria-invalid='true']")
      .evaluateAll((all) =>
        all.map((e) =>
          (e.getAttribute("aria-describedby") ?? "")
            .split(" ")
            .map((id) => document.getElementById(id))
            .filter((text) => text?.classList.contains("lt-error-text"))
            .map((text) => text?.textContent ?? "")
            .join(),
        ),
      ),
  })
  const holds = async (
    when: string,
    wanted: { summary: string[]; invalid: string[]; described: string[] },
  ) => {
    const now = await settled(state, wanted)
    expect(
      JSON.stringify(now) === JSON.stringify(wanted),
      `${when}: expected ${JSON.stringify(wanted)}, got ${JSON.stringify(now)}`,
    )
  }
  const focusIs = async (when: string, wanted: string) => {
    const now = await settled(() => focused(page), wanted)
    expect(now === wanted, `${when}: focus is on "${now}", not "${wanted}"`)
  }
  const clean = async (when: string) => {
    const found = await diagnoseRendered(page)
    expect(
      found.length === 0,
      `${when}: lotek check says ${found.map((f) => `${f.rule}: ${f.message}`).join(" | ")}`,
    )
  }

  const NO_FIXER = "Enter the fixer's address"
  const NO_DATE = "Enter the delivery date"
  const HALF = "Enter the full address, for example fixer@relay.example"
  const NOTHING = { summary: [], invalid: [], described: [] }
  const BOTH = {
    summary: ["The form has 2 errors", NO_FIXER, NO_DATE],
    invalid: ["fixer", "deliver-by"],
    described: [NO_FIXER, NO_DATE],
  }

  await open()
  await holds("on arrival", NOTHING)
  await clean("on arrival")

  // Submitted empty.
  await order.click()
  await holds("submitted empty", BOTH)
  await focusIs("submitted empty", "summary")
  await clean("submitted empty")

  // The link goes to the field, and the same submission again says it again.
  await summary.getByRole("link", { name: NO_DATE }).click()
  await focusIs("the link to the date was followed", "deliver-by")
  await order.click()
  await holds("submitted empty again", BOTH)
  await focusIs("submitted empty again", "summary")

  // One fault corrected: the other one stands, and focus stays with the user.
  await fixer.click()
  await fixer.pressSequentially("fixer@relay.example")
  await holds("the address is complete, and the field not left", {
    summary: ["The form has one error", NO_DATE],
    invalid: ["deliver-by"],
    described: [NO_DATE],
  })
  await page.keyboard.press("Tab")
  await focusIs("the corrected field was left", "deliver-by")
  await date.fill("2079-03-14")
  await page.keyboard.press("Tab")
  await holds("both are corrected", NOTHING)

  // A field that goes wrong again says so beside itself. Only a submission
  // shows the summary.
  await fixer.fill("fixer@relay")
  await order.focus()
  await holds("the address lost its end", {
    summary: [],
    invalid: ["fixer"],
    described: [HALF],
  })
  await focusIs(
    "the address lost its end",
    (await order.getAttribute("id")) ?? "",
  )

  // Nothing is said while the user types, and nothing about what they have
  // not touched.
  await open()
  await fixer.click()
  await page.keyboard.press("Tab")
  await fixer.click()
  await fixer.pressSequentially("fixer@")
  await page.waitForTimeout(700)
  await holds("a field was passed, and the next text is half typed", NOTHING)
  await page.keyboard.press("Tab")
  await holds("the half typed address was left", {
    summary: [],
    invalid: ["fixer"],
    described: [HALF],
  })

  // The press that leaves the field also presses the button.
  await open()
  await fixer.click()
  await fixer.pressSequentially("fixer")
  await order.click()
  await holds("pressed from a field with a fault", {
    summary: ["The form has 2 errors", HALF, NO_DATE],
    invalid: ["fixer", "deliver-by"],
    described: [HALF, NO_DATE],
  })

  // What only the server knows ends up in the same place.
  await fixer.fill("nobody@relay.example")
  await date.fill("2079-03-14")
  await order.click()
  const UNKNOWN = "No fixer on file has that address"
  await holds("the server knows no such fixer", {
    summary: ["The form has one error", UNKNOWN],
    invalid: ["fixer"],
    described: [UNKNOWN],
  })
  await focusIs("the server knows no such fixer", "summary")

  // And an order that goes through.
  await fixer.fill("fixer@relay.example")
  await order.click()
  const receipt = page.getByRole("status")
  const said = await settled(
    async () =>
      /^Job 222-\d{4} has been ordered\.$/.test(
        (await receipt.innerText()).trim(),
      ),
    true,
  )
  expect(said, `ordered: the page says "${await receipt.innerText()}"`)
  await holds("ordered", NOTHING)
  await clean("ordered")
}
