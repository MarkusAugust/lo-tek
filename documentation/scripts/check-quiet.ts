/**
 * That `open()` in `quiet.ts`, which every check of the site opens its pages
 * with, waits for the network to be quiet, and only for that.
 *
 * The pages here are written for it, without LO-TEK:
 *
 * - a request that starts after `load` and takes a second is waited for;
 * - a page whose requests are all done is not waited for longer than the
 *   quiet time;
 * - the page on which Playwright's own `networkidle` never comes (a frame
 *   makes a request after it has been quiet, and another frame navigates
 *   after that) is opened once the late request is done;
 * - a request in flight when the page changes its own address, with
 *   `history.replaceState` or a hash, is still waited for;
 * - a request that never ends makes `open()` throw, naming it.
 *
 * Run with: bun documentation/scripts/check-quiet.ts
 */
import { chromium } from "playwright"
import { holdTestSlot } from "../../interfaces/scripts/test-slot"
import { open, QUIET_MS } from "./quiet"

const html = (body: string) =>
  new Response(
    `<!doctype html><meta charset="utf-8"><title>quiet</title>${body}`,
    {
      headers: { "content-type": "text/html; charset=utf-8" },
    },
  )
let lateEnded = 0
let sameEnded = 0
const server = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  async fetch(request) {
    const path = new URL(request.url).pathname
    if (path === "/done") return html("<p>Nothing more to load.</p>")
    if (path === "/late")
      return html(
        `<script>addEventListener("load", () => setTimeout(() => fetch("/slow?ms=1000"), ${QUIET_MS - 200}))</script>`,
      )
    if (path === "/frames")
      return html(`<iframe id="a" src="/frame-a"></iframe><iframe id="b"></iframe>
<script>
  fetch("/slow?ms=2000")
  setTimeout(() => { document.getElementById("b").src = "/done" }, 1500)
</script>`)
    if (path === "/frame-a")
      return html(
        `<script>setTimeout(() => fetch("/slow?ms=0&mark=late"), 900)</script>`,
      )
    if (path === "/never") return html(`<script>fetch("/hang")</script>`)
    if (path === "/same-document")
      return html(
        `<p id="x">x</p><script>fetch("/slow?ms=2000&mark=same"); setTimeout(() => history.replaceState(null, "", "#moved"), 100); setTimeout(() => { location.hash = "x" }, 200)</script>`,
      )
    if (path === "/hang") return new Promise<Response>(() => {})
    if (path === "/slow") {
      const url = new URL(request.url)
      await Bun.sleep(Number(url.searchParams.get("ms") ?? 0))
      if (url.searchParams.get("mark") === "late") lateEnded = performance.now()
      if (url.searchParams.get("mark") === "same") sameEnded = performance.now()
      return new Response("slow")
    }
    return new Response("not found", { status: 404 })
  },
})
const origin = `http://127.0.0.1:${server.port}`

const findings: string[] = []
let claims = 0
const claim = (holds: boolean, description: string) => {
  claims++
  if (!holds) findings.push(description)
}

await holdTestSlot("check-quiet")
const browser = await chromium.launch()
try {
  {
    const page = await browser.newPage()
    let ended = 0
    page.on("requestfinished", (request) => {
      if (request.url().includes("/slow")) ended = performance.now()
    })
    await open(page, `${origin}/late`)
    const returned = performance.now()
    claim(
      ended > 0 && returned - ended >= QUIET_MS - 50,
      `a request after load was not waited for: it ended ${ended === 0 ? "never" : `${Math.round(returned - ended)} ms before open() returned`}`,
    )
    await page.close()
  }
  {
    const page = await browser.newPage()
    const started = performance.now()
    await open(page, `${origin}/done`)
    const took = performance.now() - started
    claim(
      took < QUIET_MS + 1000,
      `a page with nothing left to load took ${Math.round(took)} ms to open`,
    )
    await page.close()
  }
  {
    const page = await browser.newPage()
    let error = ""
    await open(page, `${origin}/frames`, 15_000).catch((e) => {
      error = String(e).split("\n")[0]
    })
    claim(
      error === "" && lateEnded > 0,
      `the page on which Playwright's networkidle never comes did not open: ${error || "the late request in the frame never ended"}`,
    )
    await page.close()
  }
  {
    const page = await browser.newPage()
    await open(page, `${origin}/same-document`)
    const returned = performance.now()
    claim(
      sameEnded > 0 && sameEnded < returned,
      `a request in flight when the page changed its own address (replaceState, a hash) was not waited for: ${sameEnded === 0 ? "it had not ended" : "it ended after open() returned"}`,
    )
    await page.close()
  }
  {
    const page = await browser.newPage()
    let error = ""
    await open(page, `${origin}/never`, 3000).catch((e) => {
      error = String(e)
    })
    claim(
      error.includes("/hang"),
      `a request that never ends did not stop open() with its address: ${error || "open() returned"}`,
    )
    await page.close()
  }
} finally {
  await browser.close()
  server.stop(true)
}

for (const finding of findings) console.error(`  - ${finding}`)
if (findings.length > 0 || claims !== 5) {
  console.error(
    `✗ open() in quiet.ts does not wait for the network as it says (${claims} of 5 claims checked).`,
  )
  process.exit(1)
}
console.log(
  `✓ open() in quiet.ts waits for a request after load, not for a page that is done, opens the page Playwright's networkidle never opens, waits across a change of the page's own address, and names a request that never ends (${claims} claims).`,
)
