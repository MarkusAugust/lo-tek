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

/** Nothing for `lotek check` to say about the page as it is now. */
async function clean(page: Page, expect: Expect, when: string) {
  const found = await diagnoseRendered(page)
  expect(
    found.length === 0,
    `${when}: lotek check says ${found.map((f) => `${f.rule}: ${f.message}`).join(" | ")}`,
  )
}

/** Expects `seen` to become `wanted`. */
async function becomes<T>(
  expect: Expect,
  when: string,
  seen: () => Promise<T>,
  wanted: T,
) {
  const now = await settled(seen, wanted)
  expect(
    JSON.stringify(now) === JSON.stringify(wanted),
    `${when}: expected ${JSON.stringify(wanted)}, got ${JSON.stringify(now)}`,
  )
}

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
  ) => becomes(expect, when, state, wanted)
  const focusIs = (when: string, wanted: string) =>
    becomes(expect, `${when}, the focus`, () => focused(page), wanted)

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
  await clean(page, expect, "on arrival")

  // Submitted empty.
  await order.click()
  await holds("submitted empty", BOTH)
  await focusIs("submitted empty", "summary")
  await clean(page, expect, "submitted empty")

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
  await clean(page, expect, "ordered")
}

/** List with filters. */
export async function list(page: Page, open: Open, expect: Expect) {
  const search = page.getByRole("searchbox", { name: "Search floors" })
  const filter = (name: string) => page.getByRole("button", { name, exact: true })
  const status = page.getByRole("status")

  const state = async () => ({
    says: (await status.textContent())?.trim(),
    rows: await page.locator("tbody th").evaluateAll((all) =>
      all.filter((e) => e.checkVisibility()).map((e) => e.textContent?.trim()),
    ),
    pressed: await page
      .locator("[aria-pressed='true']")
      .evaluateAll((all) => all.map((e) => e.textContent?.trim())),
    sorted: await page
      .locator("th[aria-sort]")
      .evaluateAll((all) =>
        all.map((e) => `${e.textContent?.trim()} ${e.getAttribute("aria-sort")}`),
      ),
  })
  const focusedText = () =>
    page.evaluate(
      () =>
        document.activeElement?.getAttribute("name") === "q"
          ? "the search"
          : document.activeElement?.textContent?.trim(),
    )
  const all = ["Floor 22", "Floor 14", "Floor 12", "Floor 9"]
  const down = ["Above the water descending"]
  const found = (
    when: string,
    rows: string[],
    { pressed = [] as string[], sorted = down } = {},
  ) =>
    becomes(expect, when, state, {
      says: rows.length === 1 ? "1 floor" : `${rows.length} floors`,
      rows,
      pressed,
      sorted,
    })

  await open()
  await found("on arrival", all)
  await clean(page, expect, "on arrival")

  // Sorting keeps the focus on the button that was pressed.
  await filter("Floor").click()
  const up = ["Floor ascending"]
  await found("sorted by the floor", [...all].sort((a, b) => Number(a.slice(6)) - Number(b.slice(6))), { sorted: up })
  await becomes(expect, "sorted by the floor, the focus", focusedText, "Floor")
  await filter("Floor").click()
  await found("sorted the other way", all, { sorted: ["Floor descending"] })
  await filter("Above the water").click()
  await filter("Above the water").click()
  await found("sorted by the height again", all)

  // The filters add up, and the focus stays on them.
  await filter("Dry").click()
  await found("one filter", ["Floor 22", "Floor 14"], { pressed: ["Dry"] })
  await becomes(expect, "one filter, the focus", focusedText, "Dry")
  await filter("Damp").click()
  await found("two filters", ["Floor 22", "Floor 14", "Floor 12"], {
    pressed: ["Dry", "Damp"],
  })
  await filter("Dry").click()
  await found("the first one off again", ["Floor 12"], { pressed: ["Damp"] })
  await filter("Damp").click()

  // The search runs while the user types, and Enter presses no filter.
  await search.pressSequentially("floor 9")
  await found("typed", ["Floor 9"])
  await page.keyboard.press("Enter")
  await page.waitForTimeout(400)
  await found("Enter", ["Floor 9"])
  expect((await search.inputValue()) === "floor 9", "Enter: the text is gone")

  // Nothing found says what was searched for, and has a way on. What the user
  // typed is text, whatever it looks like.
  await search.fill("<img src=x onerror=alert(1)>")
  const nothing = page.getByText("No floors match “<img src=x onerror=alert(1)>”.")
  await becomes(expect, "no matches", () => nothing.isVisible(), true)
  await becomes(
    expect,
    "no matches, the status",
    async () => (await status.textContent())?.trim(),
    "No matches",
  )
  expect((await page.locator("img").count()) === 0, "the search became markup")
  await clean(page, expect, "no matches")
  await filter("Dry").click()
  await page
    .getByRole("button", { name: "Clear the search" })
    .or(page.getByRole("link", { name: "Clear the search" }))
    .click()
  await found("cleared", all)
  await becomes(expect, "cleared, the focus", focusedText, "the search")
  expect((await search.inputValue()) === "", "cleared: the text is still there")

  // Every third reload fails, and says so instead of showing nothing.
  const reload = filter("Reload the list")
  const alert = page.getByRole("alert")
  for (let i = 1; i <= 3; i++) {
    await reload.click()
    await page.waitForTimeout(1100)
  }
  await becomes(expect, "the third reload", () => alert.isVisible(), true)
  await becomes(
    expect,
    "the third reload, the status",
    async () => (await status.textContent())?.trim(),
    "",
  )
  await clean(page, expect, "the third reload")
  await reload.click()
  await found("the fourth reload", all)
  expect(!(await alert.isVisible()), "the fourth reload: the alert is still there")
}

/** Confirming an action. */
export async function confirmation(page: Page, open: Open, expect: Expect) {
  const dialog = page.getByRole("dialog", { name: "Cancel job 222-0481?" })
  const opener = page.locator("main").getByRole("button", { name: "Cancel the job" }).first()
  const focus = () =>
    page.evaluate(() => document.activeElement?.textContent?.trim())
  const state = async () => ({
    asks: await dialog.isVisible(),
    cancelled: await page.getByText("Cancelled", { exact: true }).isVisible(),
  })
  const is = (when: string, asks: boolean, cancelled: boolean) =>
    becomes(expect, when, state, { asks, cancelled })

  await open()
  await is("on arrival", false, false)
  await clean(page, expect, "on arrival")

  // Escape and the first button leave the job as it was, and give the focus
  // back.
  await opener.click()
  await is("opened", true, false)
  expect(
    await dialog.evaluate((d) => d.contains(document.activeElement)),
    "opened: the focus is not in the dialog",
  )
  await clean(page, expect, "opened")
  await page.keyboard.press("Escape")
  await is("Escape", false, false)
  await becomes(expect, "Escape, the focus", focus, "Cancel the job")
  await opener.click()
  await dialog.getByRole("button", { name: "Keep the job" }).click()
  await page.waitForTimeout(200)
  await is("kept", false, false)

  // The button is gone with the job, so the focus goes to the heading.
  await opener.click()
  await dialog.getByRole("button", { name: "Cancel the job" }).click()
  await is("cancelled", false, true)
  await becomes(expect, "cancelled, the focus", focus, "Job 222-0481")
  await becomes(
    expect,
    "cancelled, the message",
    () => page.locator("lt-toast").getByText("Job 222-0481 has been cancelled").isVisible(),
    true,
  )
  expect((await opener.count()) === 0, "cancelled: it can be cancelled again")
  await clean(page, expect, "cancelled")
}

/** A working table. */
export async function workingTable(page: Page, open: Open, expect: Expect) {
  const table = page.locator("#recoveries")
  const button = (name: string) => page.getByRole("button", { name, exact: true })
  const search = page.getByRole("searchbox", { name: "Search the recoveries" })
  const status = page.locator("#status")
  const all = page.getByLabel("Choose all the recoveries")
  const box = (reference: string) => page.getByLabel(`Choose ${reference}`)
  const ref = (n: number) => `LR-2079-0${100 + n}`

  const state = async () => ({
    rows: await table.locator("tbody").count(),
    first: (await table.locator("tbody summary").first().textContent())?.trim(),
    chosen: await table.locator("tbody .lt-checkbox:checked").count(),
    says: (await page.locator("#chosen").textContent())?.trim(),
    can: await button("Release the chosen").isEnabled(),
  })
  const is = (when: string, rows: number, first: string, chosen: number) =>
    becomes(expect, when, state, {
      rows,
      first,
      chosen,
      says: chosen > 0 ? `${chosen} chosen` : "",
      can: chosen > 0,
    })
  const says = (when: string, text: string) =>
    becomes(expect, `${when}, the status`, async () => (await status.textContent())?.trim(), text)
  const focusIs = (when: string, name: string) =>
    becomes(
      expect,
      `${when}, the focus`,
      () =>
        page.evaluate(() => {
          const e = document.activeElement as HTMLInputElement | null
          return (e?.labels?.[0] ?? e)?.textContent?.trim()
        }),
      name,
    )
  const opened = (reference: string) =>
    page.locator(`#${reference} .lt-table__content`).evaluate((e) =>
      e.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true }),
    )

  await open()
  await is("on arrival", 24, ref(23), 0)
  await says("on arrival", "24 recoveries")
  await clean(page, expect, "on arrival")

  // A range with Shift, from the box and from the label around it.
  const at = (i: number) => table.locator("tbody .lt-table__select").nth(i)
  await at(1).click()
  await at(4).click({ modifiers: ["Shift"] })
  await is("a range with Shift", 24, ref(23), 4)
  expect(
    await all.evaluate((e) => (e as HTMLInputElement).indeterminate),
    "a range with Shift: the box over the column is not partly ticked",
  )

  // What the reader has opened and chosen is there in another order too.
  const record = ref(10)
  await page.locator(`#${record} summary`).click()
  await becomes(expect, "a record opened", () => opened(record), true)
  await button("Offer").click()
  await is("sorted by the offer", 24, ref(3), 4)
  await becomes(expect, "sorted by the offer, the record", () => opened(record), true)
  await focusIs("sorted by the offer", "Offer")
  await button("Offer").click()
  await is("the highest offer first", 24, ref(23), 4)

  // A search leaves out what it does not find, also from what is chosen.
  await search.pressSequentially("okoro")
  await says("searched", "8 recoveries")
  const chosen = await table.locator("tbody .lt-checkbox:checked").count()
  await becomes(
    expect,
    "searched, the chosen",
    async () => (await page.locator("#chosen").textContent())?.trim(),
    chosen > 0 ? `${chosen} chosen` : "",
  )
  await search.fill("nothing like it")
  await becomes(
    expect,
    "no matches",
    () => page.getByText("No recoveries match “nothing like it”.").isVisible(),
    true,
  )
  await clean(page, expect, "no matches")
  await button("Clear the search")
    .or(page.getByRole("link", { name: "Clear the search" }))
    .click()
  await says("cleared", "24 recoveries")
  await focusIs("cleared", "Search the recoveries")
  await becomes(
    expect,
    "cleared, the order",
    () => table.locator("[aria-sort]").innerText(),
    "Offer",
  )

  // All of them, and none of them.
  await page.locator("thead .lt-table__select").click()
  await is("all", 24, ref(23), 24)
  await page.locator("thead .lt-table__select").click()
  await is("none", 24, ref(23), 0)

  // Releasing says so, and the focus has somewhere to be.
  await box(ref(23)).check()
  await button("Release the chosen").click()
  await says("released one", "Released 1 recovery")
  await is("released one", 23, ref(19), 0)
  await focusIs("released one", "Choose all the recoveries")
  await clean(page, expect, "released one")

  // Every third time the fetching fails. The old rows stay, and it says so.
  const alert = page.getByRole("alert")
  for (let i = 1; i <= 3; i++) {
    await button("Fetch again").click()
    await page.waitForTimeout(900)
  }
  await becomes(expect, "the third fetch", () => alert.isVisible(), true)
  await is("the third fetch", 23, ref(19), 0)
  await clean(page, expect, "the third fetch")
  await button("Fetch again").click()
  await becomes(expect, "the fourth fetch", () => alert.isVisible(), false)

  // An empty register is not a search without matches.
  await page.locator("thead .lt-table__select").click()
  await button("Release the chosen").click()
  await says("released the rest", "Released 23 recoveries")
  await becomes(
    expect,
    "released the rest",
    () => page.getByText("Every recovery has been released").isVisible(),
    true,
  )
  await focusIs("released the rest", "Search the recoveries")
}
