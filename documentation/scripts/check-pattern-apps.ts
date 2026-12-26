/**
 * Starts each Ktor app the pattern pages show under "Kotlin", and uses it.
 *
 * The apps are in `kotlin/patterns`, one file each, and the pages show those
 * files. Each goes through the steps its demo goes through
 * (`pattern-steps.ts`), since to the user the two are the same. Then it is
 * used without the script, which the pages promise of the apps that change
 * something, and posted to from another site, which must be refused.
 *
 * Datastar comes from the copy the components are tested against, and not
 * from the network.
 *
 * Run with: bun documentation/scripts/check-pattern-apps.ts, after
 * `./gradlew :patterns:app -Plotek.package=../interfaces` in `kotlin`.
 */

import { existsSync, readdirSync, readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { type Browser, chromium, type Page } from "playwright"
import { holdTestSlot } from "../../interfaces/scripts/test-slot"
import * as steps from "./pattern-steps"
import { failsOnPurpose } from "./pattern-steps"
import { open as openQuietly } from "./quiet"

const path = (from: string) => fileURLToPath(new URL(from, import.meta.url))
const JARS = path("../../kotlin/patterns/build/app/")
const SOURCES = path("../../kotlin/patterns/src/main/kotlin/")
const DATASTAR = readFileSync(
  path("../../interfaces/src/testing/datastar/datastar-v1.0.4.js"),
  "utf8",
)

type App = {
  /** Where the app has its page. */
  at: string
  steps: typeof steps.form
  /** Steps only the app can take, as when its server fails or is slow. */
  server?: typeof steps.form
  /** What a browser without the script does, and expects. */
  plain?: (page: Page, expect: steps.Expect) => Promise<void>
  /** The addresses that change something. */
  posts?: string[]
}

const press = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).first().click()

const APPS: Record<string, App> = {
  "Form.kt": {
    at: "/order",
    steps: steps.form,
    server: steps.formServer,
    posts: ["/order", "/order/check/fixer"],
    async plain(page, expect) {
      await page.getByLabel("Fixer's address").fill("fixer@relay")
      await press(page, "Order the job")
      expect(
        (await page.locator("lt-error-summary a").count()) === 2,
        "a wrong form does not come back with its two errors",
      )
      const fixer = page.getByLabel("Fixer's address")
      expect(
        (await fixer.inputValue()) === "fixer@relay",
        "a wrong form comes back without what was typed",
      )
      await fixer.fill("fixer@relay.example")
      await page.getByLabel("Deliver by").fill("2079-03-14")
      await press(page, "Order the job")
      expect(
        await page.getByText(/^Job 222-\d{4} has been ordered\.$/).isVisible(),
        "a right form gives no receipt",
      )
    },
  },
  "List.kt": {
    at: "/floors",
    steps: steps.list,
    server: steps.listServer,
    async plain(page, expect) {
      await press(page, "Dry")
      await page.getByLabel("Search floors").fill("14")
      await press(page, "Search")
      const rows = page.locator("tbody tr")
      expect(
        (await rows.count()) === 1 &&
          (await rows.innerText()).includes("Floor 14"),
        "the filter and the search do not go together",
      )
      expect(
        (await page.locator("[aria-pressed='true']").innerText()) === "Dry",
        "the filter is not chosen after the search",
      )
    },
  },
  "Confirmation.kt": {
    at: "/jobs/222-0481",
    steps: steps.confirmation,
    server: steps.confirmationServer,
    posts: ["/jobs/222-0481/cancel"],
    async plain(page, expect) {
      await press(page, "Cancel the job")
      expect(
        await page
          .getByRole("heading", { name: "Cancel job 222-0481?" })
          .isVisible(),
        "the button does not lead to the question",
      )
      await press(page, "Cancel the job")
      expect(
        await page.getByText("Cancelled", { exact: true }).isVisible(),
        "the answer does not cancel the job",
      )
    },
  },
  "WorkingTable.kt": {
    at: "/recoveries",
    steps: steps.workingTable,
    server: steps.workingTableServer,
    posts: ["/recoveries/release"],
    async plain(page, expect) {
      await press(page, "Offer")
      await page.getByLabel("Choose LR-2079-0101").check()
      await page.getByLabel("Choose LR-2079-0102").check()
      await press(page, "Release the chosen recoveries")
      expect(
        await page.getByText("Released 2 recoveries").isVisible(),
        "the chosen are not released",
      )
      expect(
        (await page.locator("[aria-sort]").innerText()) === "Offer" &&
          (await page.locator("tbody").count()) === 22,
        "the order or the rows are not what they were",
      )
    },
  },
  "Date.kt": { at: "/delivery", steps: steps.date, posts: ["/delivery"] },
  "Theme.kt": {
    at: "/jobs",
    steps: steps.theme,
    posts: ["/theme"],
    async plain(page, expect) {
      await page.locator("label", { hasText: "Dark" }).click()
      await press(page, "Use this theme")
      expect(
        (await page.locator("html").getAttribute("data-theme")) === "dark",
        "the choice is not kept",
      )
    },
  },
  "PageSkeleton.kt": { at: "/incidents", steps: steps.pageSkeleton },
  "AppShell.kt": { at: "/relays", steps: steps.appShell },
}

const findings: string[] = []

async function start(file: string, at: string) {
  const name = /^package (\S+)/m.exec(readFileSync(SOURCES + file, "utf8"))?.[1]
  // A port the system has free, given back before the app asks for it.
  const probe = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: () => new Response(),
  })
  const port = probe.port
  await probe.stop(true)
  const app = Bun.spawn(
    ["java", "-cp", `${JARS}*`, `${name}.${file.replace(".kt", "Kt")}`],
    {
      env: { ...process.env, PORT: String(port) },
      stdout: "pipe",
      stderr: "pipe",
    },
  )
  const origin = `http://127.0.0.1:${port}`
  for (let i = 0; i < 240; i++) {
    if (app.exitCode !== null) break
    const answer = await fetch(origin + at).catch(() => undefined)
    if (answer) return { app, origin }
    await Bun.sleep(250)
  }
  app.kill()
  throw new Error(
    `${file} did not start: ${await new Response(app.stderr).text()}`,
  )
}

async function check(
  browser: Browser,
  file: string,
  { at, steps, server, plain, posts }: App,
) {
  const say = (description: string) => findings.push(`${file}: ${description}`)
  let claims = 0
  const expect: steps.Expect = (claim, description) => {
    claims += 1
    if (!claim) say(description)
  }

  // Without the script first: the steps with it leave the app with less in it.
  if (plain) {
    const { app, origin } = await start(file, at)
    const context = await browser.newContext({ javaScriptEnabled: false })
    const page = await context.newPage()
    page.setDefaultTimeout(5000)
    await page.goto(origin + at)
    await plain(page, (claim, description) =>
      expect(claim, `without the script, ${description}`),
    ).catch((error) => say(`without the script, it stopped: ${error}`))
    await context.close()
    app.kill()
  }

  const { app, origin } = await start(file, at)
  for (const post of posts ?? []) {
    const { status } = await fetch(origin + post, {
      method: "POST",
      headers: {
        origin: "https://elsewhere.example",
        "content-type": "application/x-www-form-urlencoded",
      },
    })
    expect(status >= 400, `POST ${post} from another site answers ${status}`)
  }

  const context = await browser.newContext()
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  await page.route("https://cdn.jsdelivr.net/**", (route) =>
    route.fulfill({ contentType: "text/javascript", body: DATASTAR }),
  )
  page.on("pageerror", (error) => {
    // Datastar throws when a request got no answer, after it has said so in
    // the event `datastar-fetch`, which the app listens for. WebKit puts
    // "Error: " before the name.
    const failed =
      failsOnPurpose(page) && /^(Error: )?FetchFailed\b/.test(error.message)
    if (!failed) say(`uncaught: ${error.message}`)
  })
  page.on("console", (message) => {
    // A wrong form answers 422, and the browser writes that down.
    const refused = message.text().includes("status of 422")
    const failed =
      failsOnPurpose(page) &&
      message.text().startsWith("Failed to load resource")
    if (["warning", "error"].includes(message.type()) && !refused && !failed)
      say(`the console says ${message.text()}`)
  })
  const open = async () => {
    await openQuietly(page, origin + at)
  }
  await open()
  const links = await page
    .locator("a[href]")
    .evaluateAll((all) => all.map((a) => (a as HTMLAnchorElement).href))
  for (const link of new Set(links)) {
    const { status } = await fetch(link)
    expect(status < 400, `the link to ${link} answers ${status}`)
  }
  // The failing server first: the steps change what the app has, as a job
  // that is cancelled for good.
  await server?.(page, open, expect).catch((error) =>
    say(`the steps with a failing server stopped: ${error}`),
  )
  await steps(page, open, expect).catch((error) =>
    say(`the steps stopped: ${error}`),
  )
  await context.close()
  app.kill()
  return claims
}

const files = readdirSync(SOURCES).filter((file) => file.endsWith(".kt"))
for (const file of files)
  if (!APPS[file]) findings.push(`${file} is checked by nothing here`)
for (const file of Object.keys(APPS))
  if (!files.includes(file)) findings.push(`there is no ${file}`)
if (!existsSync(JARS)) {
  console.error(
    "The apps are not built. Run `./gradlew :patterns:app -Plotek.package=../interfaces` in kotlin.",
  )
  process.exit(2)
}

let claims = 0
await holdTestSlot("the pattern apps")
const browser = await chromium.launch()
try {
  for (const [file, app] of Object.entries(APPS))
    claims += await check(browser, file, app)
} finally {
  await browser.close()
}

for (const finding of findings) console.error(`  - ${finding}`)
if (findings.length > 0 || claims === 0) {
  console.error("\nThe pattern apps do not work as they should.")
  process.exit(1)
}
console.log(
  `The ${files.length} pattern apps do what their demos do, in ${claims} claims.`,
)
process.exit(0)
