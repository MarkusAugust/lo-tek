/**
 * What a user does with each pattern, and what should come of it.
 *
 * A pattern page shows the pattern twice: as a page where the browser does the
 * work, and as an app where the server does. They are two ways to the same
 * thing for the user, so each is taken through the same steps, found by what
 * the user finds them by: the label, the role and the text. `check-patterns.ts`
 * takes the built demo through them, and `check-pattern-apps.ts` the app.
 */
import type { Locator, Page, Route } from "playwright"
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

/**
 * Presses a button from the keyboard, where the focus afterwards matters.
 * Safari gives a button no focus when it is clicked.
 */
const enter = async (button: Locator) => {
  await button.focus()
  await button.press("Enter")
}

/** Nothing for `lotek check` to say about the page as it is now. */
async function clean(page: Page, expect: Expect, when: string) {
  const found = await diagnoseRendered(page)
  expect(
    found.length === 0,
    `${when}: lotek check says ${found.map((f) => `${f.rule}: ${f.message}`).join(" | ")}`,
  )
}

/**
 * Presses every link and button that is in view on arrival, each on a page of
 * its own, and expects something to happen. The steps say what should; this
 * is for the control no step thought of, such as a menu with nowhere to go.
 */
export async function alive(page: Page, open: Open, expect: Expect) {
  const controls = page.locator("a[href]:visible, button:visible")
  await open()
  const count = await controls.count()
  for (let i = 0; i < count; i++) {
    // Away first, or an address with only another # does not load the page.
    await page.goto("about:blank")
    await open()
    const control = controls.nth(i)
    const name = (await control.innerText()).replace(/\s+/g, " ").trim()
    // The skip link moves the focus, which its own step looks at.
    if (
      (await control.isDisabled()) ||
      (await control.getAttribute("aria-current")) ||
      name.startsWith("Skip to")
    )
      continue
    await page.evaluate(() => {
      const root = document.documentElement
      const happened = () => root.setAttribute("data-happened", "")
      new MutationObserver((changes) => {
        if (changes.some((c) => c.attributeName !== "data-happened")) happened()
      }).observe(root, {
        subtree: true,
        childList: true,
        attributes: true,
        characterData: true,
      })
      document.addEventListener("toggle", happened, true)
    })
    await control.click()
    await becomes(
      expect,
      `"${name}" is pressed, and something happens`,
      async () => (await page.locator("html[data-happened]").count()) > 0,
      true,
    )
  }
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

/** What the date fields say about a date the browser cannot read. */
const UNREADABLE_DATE =
  "Type a date that exists, with the day, the month and the year"

/**
 * Types a day, 31, and nothing else. The field then has no value, and
 * `validity.badInput` tells it from an empty one. Only the browser knows,
 * so an app that is not told says "Enter the delivery date" to someone who
 * typed one (h3-12).
 *
 * Not a whole date: the order of the parts is the browser's. Chromium on
 * Linux takes them as month, day and year whatever the locale, and made
 * 03/10/2079 of 31022079 and 03/10/0002 of 3102, where Chromium on macOS
 * found no date in either. Two digits fill at most the first part and the
 * start of the second, so the date is unfinished in every order (Chromium
 * 1.60 on macOS and in the Playwright image, en-US, en-GB, de-DE and ja-JP,
 * 2026-12-13).
 */
async function typeUnreadableDate(page: Page, field: Locator, expect: Expect) {
  await field.fill("")
  await field.focus()
  await page.keyboard.type("31")
  expect(
    await field.evaluate((e) => (e as HTMLInputElement).validity.badInput),
    "31 alone, typed in the date field, is a date to the browser",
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
  // The summary is an alert, and a screen reader reads out every change in
  // it, so it is left as it was until the form is sent again. It was sent
  // again at every check of a field, and the user heard the whole list each
  // time they left one.
  await fixer.click()
  await fixer.pressSequentially("fixer@relay.example")
  await holds("the address is complete, and the field not left", {
    summary: BOTH.summary,
    invalid: ["deliver-by"],
    described: [NO_DATE],
  })
  await page.keyboard.press("Tab")
  await focusIs("the corrected field was left", "deliver-by")
  await date.fill("2079-03-14")
  await page.keyboard.press("Tab")
  await holds("both are corrected", { ...NOTHING, summary: BOTH.summary })

  // A field that goes wrong again says so beside itself. Only a submission
  // writes the summary.
  await fixer.fill("fixer@relay")
  await order.focus()
  await holds("the address lost its end", {
    summary: BOTH.summary,
    invalid: ["fixer"],
    described: [HALF],
  })
  await focusIs(
    "the address lost its end",
    (await order.getAttribute("id")) ?? "",
  )
  await order.click()
  await holds("sent with the address that lost its end", {
    summary: ["The form has one error", HALF],
    invalid: ["fixer"],
    described: [HALF],
  })
  await focusIs("sent with the address that lost its end", "summary")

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

  // A date the browser cannot read is not a date left out.
  await open()
  await fixer.fill("fixer@relay.example")
  await typeUnreadableDate(page, date, expect)
  await order.click()
  await holds("a date the browser cannot read", {
    summary: ["The form has one error", UNREADABLE_DATE],
    invalid: ["deliver-by"],
    described: [UNREADABLE_DATE],
  })
  await clean(page, expect, "a date the browser cannot read")

  // Nothing comes back: an alert above the form says that the job has not
  // been ordered, and what the user typed stays. The page says so, and
  // neither version did it: the app hid the summary and showed nothing, and
  // the demo had no catch (h3-10).
  await open()
  await fixer.fill("fixer@relay.example")
  await date.fill("2079-03-14")
  await offline(page, true)
  await order.click()
  await becomes(
    expect,
    "sent with no network, the alert",
    () => notOrdered(page).isVisible(),
    true,
  )
  await holds("sent with no network", NOTHING)
  await becomes(
    expect,
    "sent with no network, the receipt",
    async () => (await receipt.innerText()).trim(),
    "",
  )
  expect(
    (await fixer.inputValue()) === "fixer@relay.example" &&
      (await date.inputValue()) === "2079-03-14",
    "sent with no network: what was typed is gone",
  )
  await clean(page, expect, "sent with no network")
  await offline(page, false)
  await order.click()
  await becomes(
    expect,
    "sent again with the network back",
    async () =>
      /^Job 222-\d{4} has been ordered\.$/.test(
        (await receipt.innerText()).trim(),
      ),
    true,
  )
  await becomes(
    expect,
    "sent again with the network back, the alert",
    () => notOrdered(page).isVisible(),
    false,
  )
}

/**
 * The pages whose requests a step makes fail on purpose. The browser says so
 * in the console, and that is no fault of the page.
 */
const failing = new WeakSet<Page>()
export const failsOnPurpose = (page: Page) => failing.has(page)

/** The alert above the form that says the job was not ordered. */
const notOrdered = (page: Page) =>
  page.getByRole("alert").filter({ hasText: "has not been ordered" })

/**
 * Form with validation, when its server fails or is slow, which only the app
 * can show: the demo's stand-in is a function and not a server. The summary
 * is left as it was until an answer comes, since only an answer writes it,
 * and the alert says what happened. The app hid the summary before it sent,
 * and when the answer was 500 or never came, the user had a field still
 * marked wrong and nothing else (h3-10).
 */
export async function formServer(page: Page, open: Open, expect: Expect) {
  const order = page.getByRole("button", { name: "Order the job" })
  const summary = page.locator("lt-error-summary")
  const shown = async () =>
    (await summary.isVisible())
      ? [
          await summary.getByRole("heading").innerText(),
          ...(await summary.getByRole("link").allInnerTexts()),
        ]
      : []
  const BOTH = [
    "The form has 2 errors",
    "Enter the fixer's address",
    "Enter the delivery date",
  ]
  const ONE = ["The form has one error", "Enter the delivery date"]

  const failures = {
    "answered 500": (route: Route) =>
      route.fulfill({ status: 500, body: "Internal Server Error" }),
    "not answered": (route: Route) => route.abort("connectionreset"),
  }
  failing.add(page)
  for (const [failure, fail] of Object.entries(failures)) {
    await open()
    await order.click()
    await becomes(expect, `${failure}: sent empty`, shown, BOTH)
    await page.route("**/order", (route) =>
      route.request().method() === "POST" ? fail(route) : route.continue(),
    )
    await page.getByLabel("Fixer's address").fill("fixer@relay.example")
    await order.click()
    await becomes(
      expect,
      `${failure}: the alert`,
      () => notOrdered(page).isVisible(),
      true,
    )
    await becomes(expect, `${failure}: the summary`, shown, BOTH)

    // Every field is right by now, and the summary goes, as in the HTML
    // version, where the browser checks the fields before it sends. It kept
    // listing what the user had corrected.
    await page.getByLabel("Deliver by").fill("2079-03-14")
    await becomes(
      expect,
      `${failure}: both corrected, the fields marked wrong`,
      () => page.locator("[aria-invalid='true']").count(),
      0,
    )
    await order.click()
    await becomes(
      expect,
      `${failure}: sent with both corrected, the alert and the summary`,
      async () => [await notOrdered(page).isVisible(), await shown()],
      [true, []],
    )
    await page.unroute("**/order")
  }
  failing.delete(page)

  // A slow answer: the summary stays until it comes, and is then written.
  await open()
  await order.click()
  await becomes(expect, "slow: sent empty", shown, BOTH)
  let answered = false
  await page.route("**/order", async (route) => {
    if (route.request().method() === "POST")
      await new Promise((resolve) => setTimeout(resolve, 1500))
    await route.continue()
    answered = true
  })
  await page.getByLabel("Fixer's address").fill("fixer@relay.example")
  await order.click()
  await page.waitForTimeout(700)
  const waiting = await shown()
  expect(
    !answered && JSON.stringify(waiting) === JSON.stringify(BOTH),
    `slow: while the answer is on its way, the summary is ${JSON.stringify(waiting)}`,
  )
  await becomes(expect, "slow: answered", shown, ONE)
  await becomes(
    expect,
    "slow: answered, the focus",
    () => focused(page),
    "summary",
  )
  await page.unroute("**/order")
}

/** List with filters. */
export async function list(page: Page, open: Open, expect: Expect) {
  const search = page.getByRole("searchbox", { name: "Search floors" })
  const filter = (name: string) =>
    page.getByRole("button", { name, exact: true })
  const status = page.getByRole("status")

  const state = async () => ({
    says: (await status.textContent())?.trim(),
    rows: await page
      .locator("tbody th")
      .evaluateAll((all) =>
        all
          .filter((e) => e.checkVisibility())
          .map((e) => e.textContent?.trim()),
      ),
    pressed: await page
      .locator("[aria-pressed='true']")
      .evaluateAll((all) => all.map((e) => e.textContent?.trim())),
    sorted: await page
      .locator("th[aria-sort]")
      .evaluateAll((all) =>
        all.map(
          (e) => `${e.textContent?.trim()} ${e.getAttribute("aria-sort")}`,
        ),
      ),
  })
  const focusedText = () =>
    page.evaluate(() =>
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
  await enter(filter("Floor"))
  const up = ["Floor ascending"]
  await found(
    "sorted by the floor",
    [...all].sort((a, b) => Number(a.slice(6)) - Number(b.slice(6))),
    { sorted: up },
  )
  await becomes(expect, "sorted by the floor, the focus", focusedText, "Floor")
  await filter("Floor").click()
  await found("sorted the other way", all, { sorted: ["Floor descending"] })
  await filter("Above the water").click()
  await filter("Above the water").click()
  await found("sorted by the height again", all)

  // The filters add up, and the focus stays on them.
  await enter(filter("Dry"))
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
  const nothing = page.getByText(
    "No floors match “<img src=x onerror=alert(1)>”.",
  )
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
  expect(
    !(await alert.isVisible()),
    "the fourth reload: the alert is still there",
  )

  // No answer at all: the alert says so, and the old list is not taken for
  // the answer to the new search. The app showed the four floors and "4
  // floors" under a search for 14 (h3-11).
  await open()
  await found("before the network is lost", all)
  await offline(page, true)
  await search.fill("14")
  await becomes(
    expect,
    "searched with no network",
    async () => ({
      alert: await alert.isVisible(),
      says: (await state()).says,
      rows: (await state()).rows,
    }),
    { alert: true, says: "", rows: [] },
  )
  await clean(page, expect, "searched with no network")
  await offline(page, false)
  // Typed again, so the request that got no answer is not the one answered.
  await search.fill("floor 14")
  await found("searched with the network back", ["Floor 14"])
  await becomes(
    expect,
    "searched with the network back, the alert",
    () => alert.isVisible(),
    false,
  )
}

/**
 * Takes the network away, or gives it back. The HTML stand-ins fail as
 * fetch() does then, and the apps get no answer.
 */
async function offline(page: Page, off: boolean) {
  if (off) failing.add(page)
  await page.context().setOffline(off)
  if (!off) failing.delete(page)
}

/**
 * The server answers a request that changes the page with 500, which only
 * the apps can show: the stand-ins in the demos are functions. Datastar puts
 * nothing in the page then, so the page must say it from the browser.
 */
async function answered500(
  page: Page,
  expect: Expect,
  url: string,
  act: () => Promise<void>,
  told: Record<string, () => Promise<unknown>>,
  wanted: Record<string, unknown>,
) {
  failing.add(page)
  await page.route(url, (route) =>
    route.request().headers()["datastar-request"]
      ? route.fulfill({ status: 500, body: "Internal Server Error" })
      : route.continue(),
  )
  await act()
  const seen = async () =>
    Object.fromEntries(
      await Promise.all(
        Object.entries(told).map(async ([key, look]) => [key, await look()]),
      ),
    )
  await becomes(expect, "answered 500", seen, wanted)
  await page.unroute(url)
  failing.delete(page)
}

/** List with filters, when its server fails (h3-11). */
export async function listServer(page: Page, open: Open, expect: Expect) {
  await open()
  await answered500(
    page,
    expect,
    "**/floors?**",
    () => page.getByRole("searchbox", { name: "Search floors" }).fill("14"),
    {
      alert: () => page.getByRole("alert").isVisible(),
      says: async () => (await page.locator("#matches").textContent())?.trim(),
      rows: () =>
        page
          .locator("tbody th")
          .evaluateAll((all) => all.filter((e) => e.checkVisibility()).length),
    },
    { alert: true, says: "", rows: 0 },
  )
}

/** Working table, when its server fails (h3-11). */
export async function workingTableServer(
  page: Page,
  open: Open,
  expect: Expect,
) {
  await open()
  await answered500(
    page,
    expect,
    "**/recoveries?**",
    () => page.getByLabel("Search the recoveries").fill("Vesper"),
    {
      alert: () => page.getByRole("alert").isVisible(),
      says: async () => (await page.locator("#status").textContent())?.trim(),
      rows: () => page.locator("#recoveries tbody").count(),
    },
    { alert: true, says: "", rows: 24 },
  )

  // A release is a change, and has its own alert. Nothing said so, and
  // Datastar sent it again when no answer came, so the page said "Released
  // 0 recoveries" after one had been released.
  const release = async () => {
    await page.getByLabel(`Choose LR-2079-0123`).check()
    await page
      .getByRole("button", { name: "Release the chosen recoveries" })
      .click()
  }
  const told = {
    alert: () => notReleased(page).isVisible(),
    rows: () => page.locator("#recoveries tbody").count(),
    chosen: () =>
      page.locator("#recoveries tbody .lt-checkbox:checked").count(),
  }
  await open()
  await answered500(page, expect, "**/recoveries/release", release, told, {
    alert: true,
    rows: 24,
    chosen: 1,
  })
  await open()
  let posts = 0
  failing.add(page)
  await page.route("**/recoveries/release", (route) => {
    posts += 1
    return route.abort("connectionreset")
  })
  await release()
  await becomes(
    expect,
    "released with no answer, the alert",
    () => notReleased(page).isVisible(),
    true,
  )
  // Datastar would have tried again after a second.
  await page.waitForTimeout(2500)
  expect(posts === 1, `released with no answer: it was sent ${posts} times`)
  await page.unroute("**/recoveries/release")
  failing.delete(page)
}

/** The alert that says the chosen recoveries were not released. */
const notReleased = (page: Page) =>
  page.getByRole("alert").filter({ hasText: "were not released" })

/** Confirming an action, when its server fails (h3-11). */
export async function confirmationServer(
  page: Page,
  open: Open,
  expect: Expect,
) {
  await open()
  await answered500(
    page,
    expect,
    "**/cancel",
    async () => {
      await page
        .locator("main")
        .getByRole("button", { name: "Cancel the job" })
        .first()
        .click()
      await page
        .getByRole("dialog", { name: "Cancel job 222-0481?" })
        .getByRole("button", { name: "Cancel the job" })
        .click()
    },
    {
      alert: () => notCancelled(page).isVisible(),
      open: () => page.getByText("Open to crews", { exact: true }).isVisible(),
    },
    { alert: true, open: true },
  )
}

/** The alert that says the job was not cancelled. */
const notCancelled = (page: Page) =>
  page.getByRole("alert").filter({ hasText: "has not been cancelled" })

/** Confirming an action. */
export async function confirmation(page: Page, open: Open, expect: Expect) {
  const dialog = page.getByRole("dialog", { name: "Cancel job 222-0481?" })
  const opener = page
    .locator("main")
    .getByRole("button", { name: "Cancel the job" })
    .first()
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
  await enter(opener)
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

  // No answer: the job stays as it was, and the page says so, since a toast
  // goes away. The app closed the question and said nothing (h3-11).
  await offline(page, true)
  await opener.click()
  await dialog.getByRole("button", { name: "Cancel the job" }).click()
  await becomes(
    expect,
    "cancelled with no network, the alert",
    () => notCancelled(page).isVisible(),
    true,
  )
  await is("cancelled with no network", false, false)
  expect(
    (await opener.count()) === 1,
    "cancelled with no network: the button is gone",
  )
  await clean(page, expect, "cancelled with no network")
  await offline(page, false)

  // The button is gone with the job, so the focus goes to the heading.
  await opener.click()
  await dialog.getByRole("button", { name: "Cancel the job" }).click()
  await is("cancelled", false, true)
  await becomes(expect, "cancelled, the focus", focus, "Job 222-0481")
  await becomes(
    expect,
    "cancelled, the message",
    () =>
      // The message, and not its text in the hidden status element.
      page
        .locator("lt-toast .lt-toast__message")
        .getByText("Job 222-0481 has been cancelled")
        .isVisible(),
    true,
  )
  expect((await opener.count()) === 0, "cancelled: it can be cancelled again")
  expect(
    !(await notCancelled(page).isVisible()),
    "cancelled: the page still says that it was not",
  )
  await clean(page, expect, "cancelled")
}

/** A working table. */
export async function workingTable(page: Page, open: Open, expect: Expect) {
  const table = page.locator("#recoveries")
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true })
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
    can: await button("Release the chosen recoveries").isEnabled(),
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
    becomes(
      expect,
      `${when}, the status`,
      async () => (await status.textContent())?.trim(),
      text,
    )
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
      e.checkVisibility({
        contentVisibilityAuto: true,
        visibilityProperty: true,
      }),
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
  await enter(button("Offer"))
  await is("sorted by the offer", 24, ref(3), 4)
  await becomes(
    expect,
    "sorted by the offer, the record",
    () => opened(record),
    true,
  )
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

  // A range from the keyboard: Space on one box, and Shift and Space on
  // another. Firefox gives the click that Space makes no `shiftKey`.
  await at(10).locator("input").focus()
  await page.keyboard.press("Space")
  await at(13).locator("input").focus()
  await page.keyboard.press("Shift+Space")
  await is("a range with Shift and Space", 24, ref(23), 4)
  await page.locator("thead .lt-table__select").click()
  await page.locator("thead .lt-table__select").click()
  await is("none again", 24, ref(23), 0)

  // With no answer, nothing is released, the choice stays, and it says so.
  await box(ref(23)).check()
  await offline(page, true)
  await button("Release the chosen recoveries").click()
  await becomes(
    expect,
    "released with no network, the alert",
    () => notReleased(page).isVisible(),
    true,
  )
  await is("released with no network", 24, ref(23), 1)
  await clean(page, expect, "released with no network")
  await offline(page, false)

  // Releasing says so, and the focus has somewhere to be.
  await box(ref(23)).check()
  await button("Release the chosen recoveries").click()
  await says("released one", "Released 1 recovery")
  await is("released one", 23, ref(19), 0)
  await focusIs("released one", "Choose all the recoveries")
  expect(
    !(await notReleased(page).isVisible()),
    "released one: the page still says that nothing was released",
  )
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

  // No answer at all: the old rows stay, the alert says that they are old,
  // and the status does not count them as the answer to the new search. The
  // app said "23 recoveries" under a search for Vesper (h3-11).
  await offline(page, true)
  await search.fill("Vesper")
  await becomes(
    expect,
    "searched with no network, the alert",
    () => alert.isVisible(),
    true,
  )
  await says("searched with no network", "")
  await is("searched with no network", 23, ref(19), 0)
  await clean(page, expect, "searched with no network")
  await offline(page, false)
  // Typed again, so the request that got no answer is not the one answered.
  await search.fill("")
  await says("searched again with the network back", "23 recoveries")
  await becomes(
    expect,
    "searched again with the network back, the alert",
    () => alert.isVisible(),
    false,
  )

  // An empty register is not a search without matches.
  await page.locator("thead .lt-table__select").click()
  await button("Release the chosen recoveries").click()
  await says("released the rest", "Released 23 recoveries")
  await becomes(
    expect,
    "released the rest",
    () => page.getByText("Every recovery has been released").isVisible(),
    true,
  )
  await focusIs("released the rest", "Search the recoveries")
}

/** A date in a form. */
export async function date(page: Page, open: Open, expect: Expect) {
  const field = page.getByLabel("Deliver by")
  const set = page.getByRole("button", { name: "Set the date" })
  const state = async () => ({
    error: (await field.getAttribute("aria-invalid"))
      ? await page.locator(".lt-error-text").innerText()
      : "",
    says: await page
      .getByRole("status")
      .allInnerTexts()
      .then((texts) => texts.join("")),
  })
  const is = async (when: string, error: string, says = "") => {
    await becomes(expect, when, state, { error, says })
    await clean(page, expect, when)
  }

  await open()
  await is("on arrival", "")
  // The browser decides the order of the day and the month, and the page
  // cannot know it. An example such as 31/05/2079, typed as written, became
  // 5 December in Safari set to American English, without an error.
  const help = await page.locator(".lt-help-text").innerText()
  expect(
    !/\b\d{1,2}[/.-]\d{1,2}[/.-]\d{4}\b/.test(help),
    `the help text gives the day and the month in an order of its own: "${help}"`,
  )
  await set.click()
  await is("nothing typed", "Enter the delivery date")
  await becomes(
    expect,
    "nothing typed, the focus",
    () => focused(page),
    "deliver-by",
  )
  // A date the browser cannot read is not a date left out.
  await typeUnreadableDate(page, field, expect)
  await set.click()
  await is("a date the browser cannot read", UNREADABLE_DATE)
  // The date picker on an iPhone offers it.
  await field.fill("2081-04-25")
  await set.click()
  await is("another year", "The board only takes jobs for 2079")
  await field.fill("2079-05-31")
  await set.click()
  await is(
    "a date in the year",
    "",
    "The server receives 2079-05-31, whatever the date looks like in the field.",
  )
}

/** Letting the user choose a theme. */
export async function theme(page: Page, open: Open, expect: Expect) {
  const state = () =>
    page.evaluate(() => {
      const root = getComputedStyle(document.documentElement)
      // The scheme the browser draws its own parts in. The computed
      // `color-scheme` is only what was written: "follow the system" has no
      // value of its own.
      const probe = document.createElement("span")
      probe.style.color = "CanvasText"
      document.body.append(probe)
      const text = getComputedStyle(probe).color.match(/\d+/g) ?? []
      probe.remove()
      const bright = text.slice(0, 3).reduce((sum, n) => sum + Number(n), 0)
      return {
        chosen: document.querySelector<HTMLInputElement>(
          ".lt-theme-control:checked",
        )?.value,
        scheme: bright > 382 ? "dark" : "light",
        dark: root.getPropertyValue("--lt-color-neutral-canvas").trim(),
      }
    })
  const choose = (name: string) =>
    page.locator("label", { hasText: name }).click()

  await page.emulateMedia({ colorScheme: "light" })
  await open()
  // The same field in both versions. The app wrote type="text", since
  // Lt.input() writes a type, and the one set last wins (h3-13).
  const type = await page.getByLabel("Deliver by").getAttribute("type")
  expect(type === "date", `"Deliver by" is a field of type="${type}"`)
  const light = (await state()).dark
  await choose("Dark")
  await page.waitForTimeout(300)
  const dark = (await state()).dark
  expect(
    dark !== "" && dark !== light,
    `light and dark have the same canvas, ${light}`,
  )
  await clean(page, expect, "dark")

  const is = (when: string, chosen: string, scheme: string, canvas: string) =>
    becomes(expect, when, state, { chosen, scheme, dark: canvas })
  await is("dark", "dark", "dark", dark)
  // It is there when the page is loaded again, and on the way back to it.
  await page.reload()
  await is("dark, loaded again", "dark", "dark", dark)
  await choose("Light")
  await page.waitForTimeout(300)
  await page.emulateMedia({ colorScheme: "dark" })
  await page.reload()
  await is("light on a dark machine", "light", "light", light)

  // Following the system takes effect at once, the browser's parts too.
  await choose("Follow the system")
  await page.waitForTimeout(300)
  await is("the system, which is dark", "auto", "dark", dark)
  await page.reload()
  await is("the system, loaded again", "auto", "dark", dark)
  await page.emulateMedia({ colorScheme: "light" })
  await is("the system, which is light", "auto", "light", light)

  // The page the user comes back to has the choice made since.
  const first = page.url()
  await page.goto(`${first.split("?")[0]}?another`)
  await choose("Dark")
  await page.waitForTimeout(300)
  await page.goBack()
  await is("dark, chosen on another page, after Back", "dark", "dark", dark)

  await fitsNarrow(page, open, expect)
}

/**
 * Nothing is wider than a window of 320 pixels with the text at 200 %, from
 * the left and from the right. The card on the Theme pattern was as wide as
 * its date field, 435 pixels (h3-14).
 */
async function fitsNarrow(page: Page, open: Open, expect: Expect) {
  const wide = page.viewportSize()
  await page.setViewportSize({ width: 320, height: 700 })
  for (const dir of ["ltr", "rtl"] as const) {
    await open()
    const found = await page.evaluate((dir) => {
      document.documentElement.style.fontSize = "200%"
      document.documentElement.dir = dir
      const width = document.documentElement.clientWidth
      const outside = [...document.querySelectorAll("body *")]
        .filter((e) => e.checkVisibility())
        .map((e) => [e, e.getBoundingClientRect()] as const)
        .filter(
          ([, b]) => b.width > 0 && (b.right > width + 0.5 || b.left < -0.5),
        )
      // The outermost only: what pushes the page, and not what is in it.
      const pushing = outside
        .filter(([e]) => !outside.some(([o]) => o !== e && o.contains(e)))
        .map(
          ([e, b]) =>
            `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ""}${[...e.classList].map((c) => `.${c}`).join("")} ${Math.round(b.left)}..${Math.round(b.right)}`,
        )
      return { scroll: document.documentElement.scrollWidth, width, pushing }
    }, dir)
    expect(
      found.scroll <= found.width,
      `${dir}: the page is ${found.scroll} pixels wide in a window of ${found.width} with the text at 200 %: ${found.pushing.join(", ")}`,
    )
  }
  if (wide) await page.setViewportSize(wide)
}

/** The main menu: in view on a wide window, and behind its button on a phone. */
async function folds(page: Page, expect: Expect) {
  const place = page.locator("#main-menu a").first()
  const button = page.getByRole("button", { name: "Menu", exact: true })
  const wide = page.viewportSize()
  await page.setViewportSize({ width: 1200, height: 800 })
  expect(
    await place.isVisible(),
    "the main menu is not in view on a wide window",
  )
  expect(!(await button.isVisible()), "the menu button is on a wide window")
  await page.setViewportSize({ width: 375, height: 700 })
  expect(!(await place.isVisible()), "the main menu does not fold on a phone")
  await button.click()
  expect(await place.isVisible(), "the button opens no menu")
  await clean(page, expect, "the menu open")
  await page.keyboard.press("Escape")
  expect(!(await place.isVisible()), "Escape does not close the menu")
  if (wide) await page.setViewportSize(wide)
}

/** The skip link is the first stop, and takes the focus to the content. */
async function skips(page: Page, expect: Expect) {
  const skip = page.getByRole("link", { name: "Skip to main content" })
  // WebKit goes past links with Tab, unless the user has asked for them.
  await skip.focus()
  await becomes(
    expect,
    "the skip link, first in the body and in view with the focus",
    () =>
      skip.evaluate((e) => {
        const { top, height } = e.getBoundingClientRect()
        return e === document.body.firstElementChild && top >= 0 && height > 0
      }),
    true,
  )
  await page.keyboard.press("Enter")
  await becomes(
    expect,
    "skipped, the focus",
    () => focused(page),
    "main-content",
  )
}

/**
 * The places in the menu lead somewhere: the heading, the title and the mark
 * in the menu follow, Back goes back, and the menu on a phone does not stay
 * open over the page.
 */
async function leads(
  page: Page,
  expect: Expect,
  from: string,
  places: string[],
) {
  const menu = page.locator("#main-menu")
  const state = async () => ({
    heading: await page.getByRole("heading", { level: 1 }).innerText(),
    title: await page.title(),
    marked: await menu
      .locator("[aria-current='page']")
      .evaluateAll((all) =>
        all.map((e) => e.textContent?.trim().split(/\s/)[0]),
      ),
  })
  const is = (when: string, place: string) =>
    becomes(expect, when, state, {
      heading: place,
      title: `${place} | Meridian Lattice`,
      marked: [place],
    })
  const choose = (place: string) =>
    menu.getByRole("link", { name: place }).click()

  const wide = page.viewportSize()
  await page.setViewportSize({ width: 1200, height: 800 })
  for (const place of places) {
    await choose(place)
    await is(`${place} chosen`, place)
    await clean(page, expect, `${place} chosen`)
    // A page that is loaded starts at the top. One that changes by itself
    // has to take the focus along.
    const { hash } = new URL(page.url())
    await becomes(
      expect,
      `${place} chosen, the focus`,
      () => focused(page),
      hash ? "main-content" : "",
    )
  }
  await page.goBack()
  await is("Back", places[places.length - 2] ?? from)

  await page.setViewportSize({ width: 375, height: 700 })
  await page.getByRole("button", { name: "Menu", exact: true }).click()
  await choose(from)
  await is("chosen on a phone", from)
  await becomes(
    expect,
    "chosen on a phone, the menu is in view",
    () => menu.isVisible(),
    false,
  )
  if (wide) await page.setViewportSize(wide)
}

/** Page skeleton. */
export async function pageSkeleton(page: Page, open: Open, expect: Expect) {
  await open()
  const landmarks = await page.evaluate(() => ({
    header: document.querySelectorAll("body > header").length,
    main: document.querySelectorAll("main").length,
    footer: document.querySelectorAll("body > footer").length,
    navigations: [...document.querySelectorAll("nav")].map((n) => n.ariaLabel),
    levels: [...document.querySelectorAll("h1, h2, h3")]
      .map((h) => h.tagName)
      .join(" "),
    here: [...document.querySelectorAll("[aria-current='page']")].map((e) =>
      e.textContent?.trim(),
    ),
  }))
  const wanted = {
    header: 1,
    main: 1,
    footer: 1,
    navigations: ["Main menu", "You are here"],
    levels: "H1 H2 H3 H3",
    here: ["Incidents", "Incidents"],
  }
  expect(
    JSON.stringify(landmarks) === JSON.stringify(wanted),
    `the page has ${JSON.stringify(landmarks)}, expected ${JSON.stringify(wanted)}`,
  )
  await clean(page, expect, "on arrival")
  await skips(page, expect)
  await folds(page, expect)
  await leads(page, expect, "Incidents", ["Sectors", "Relays"])

  // The front page is above the others, and has no path to itself.
  await page.getByRole("link", { name: "Meridian Lattice" }).click()
  const heading = page.getByRole("heading", { level: 1 })
  await becomes(expect, "the name", () => heading.innerText(), "Console")
  const path = page.getByRole("navigation", { name: "You are here" })
  expect(!(await path.isVisible()), "the front page has a path to itself")
  await page.goBack()
  await path.getByRole("link", { name: "Console" }).click()
  await becomes(expect, "the path", () => heading.innerText(), "Console")
}

/** The navigation at the side. */
export async function appShell(page: Page, open: Open, expect: Expect) {
  await open()
  await clean(page, expect, "on arrival")
  await skips(page, expect)
  await folds(page, expect)
  await leads(page, expect, "Relays", ["Overview", "Incidents", "Crews"])
  await open()

  const wide = page.viewportSize()
  const box = async (selector: string) => {
    const found = await page.locator(selector).first().boundingBox()
    if (!found) throw new Error(`the app shell shows no ${selector}`)
    return found
  }
  await page.setViewportSize({ width: 1200, height: 800 })
  const side = await box("#main-menu")
  const main = await box("main")
  expect(
    side.x + side.width <= main.x && side.y >= main.y,
    "the navigation is not at the side of the content",
  )
  await page.setViewportSize({ width: 375, height: 700 })
  const top = await box(".top")
  const button = await box("[popovertarget=main-menu]")
  expect(
    button.y >= top.y && button.y + button.height <= top.y + top.height,
    "the menu button is not in the bar with the name",
  )

  // With larger text the name and the account go on to lines of their own.
  // They ran under the menu, which then lay over them.
  for (const [width, size] of [
    [320, "125%"],
    [375, "200%"],
    [320, "200%"],
  ] as const) {
    await page.setViewportSize({ width, height: 700 })
    const found = await page.evaluate((size) => {
      document.documentElement.style.fontSize = size
      // What can be seen and pressed: the text of both, and the button.
      const texts = [...document.querySelectorAll(".top > *")].map((el) => {
        const range = document.createRange()
        range.selectNodeContents(el)
        return range.getBoundingClientRect()
      })
      const side = document.querySelector(".side")?.getBoundingClientRect()
      return {
        apart:
          side !== undefined &&
          texts.length === 2 &&
          texts.every(
            (t) =>
              t.right <= side.left ||
              t.bottom <= side.top ||
              t.top >= side.bottom,
          ),
        wide: document.documentElement.scrollWidth,
      }
    }, size)
    const at = `${width} pixels with text at ${size}`
    expect(found.apart, `the menu covers the name or the account at ${at}`)
    expect(found.wide <= width, `the app shell scrolls sideways at ${at}`)
  }
  if (wide) await page.setViewportSize(wide)
}
