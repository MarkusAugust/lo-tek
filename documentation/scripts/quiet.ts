/**
 * Opening a page and waiting until its network is quiet: the `load` event,
 * then 500 ms in which no request of the page or of any frame in it is in
 * flight. That is what Playwright's `networkidle` means, counted here from
 * the page's own request events.
 *
 * Not `waitUntil: "networkidle"`, which Playwright itself discourages, and
 * which never came on the theme builder on a busy x64 Linux runner. In
 * Playwright 1.60 a frame that has been quiet for 500 ms is marked idle; a
 * request it makes after that ends while the mark is still there, so no new
 * idle timer starts, and when another frame navigates the mark is taken
 * away. The frame then has no request, no timer and no mark, and the page
 * never becomes idle, though Chromium has said every frame is. Seen in
 * check-mobile on #389 and in other checks in the Playwright image on x64
 * (2026-12-12, four runs in five); a page without LO-TEK hangs the same way
 * in Chromium and WebKit.
 *
 * A request of a frame that has since been given another document, or been
 * taken out, ends with that document, and is not waited for: the browser
 * reports no end for a page that was still loading when its frame was
 * given another. A page that changes only its own address keeps its
 * requests.
 */
import type { Frame, Page, Request, Response } from "playwright"

/** How long nothing may be in flight, as in `networkidle`. */
export const QUIET_MS = 500

type Tracker = {
  open: Map<Request, string>
  /** When a request last started or ended. */
  changed: number
}

const trackers = new WeakMap<Page, Tracker>()

/**
 * Follows the requests of the page and its frames, from now on. Called once
 * per page, before the first navigation, so no request is missed.
 */
export function track(page: Page): Tracker {
  const known = trackers.get(page)
  if (known) return known
  const tracker: Tracker = { open: new Map(), changed: performance.now() }
  /** The request that brought each frame its document, which stays open across the commit. */
  const document = new Map<Frame, Request>()
  const touch = () => {
    tracker.changed = performance.now()
  }
  const end = (request: Request) => {
    if (tracker.open.delete(request)) touch()
  }
  const dropOf = (frame: Frame, keep?: Request) => {
    for (const request of [...tracker.open.keys()])
      if (request !== keep && request.frame() === frame) end(request)
  }
  page.on("request", (request) => {
    if (request.isNavigationRequest()) document.set(request.frame(), request)
    tracker.open.set(request, `${request.resourceType()} ${request.url()}`)
    touch()
  })
  page.on("requestfinished", end)
  page.on("requestfailed", end)
  /*
   * Only a new document ends the requests of the one before. Playwright
   * also says `framenavigated` when a page changes its own address, with
   * `history.replaceState` or a hash, and its requests go on: a fetch in
   * flight then was dropped, and open() returned 1.4 s before it ended.
   * A new document comes with a navigation request of its own.
   */
  const committed = new Map<Frame, Request>()
  page.on("framenavigated", (frame) => {
    const request = document.get(frame)
    if (!request || committed.get(frame) === request) return
    committed.set(frame, request)
    dropOf(frame, request)
  })
  page.on("framedetached", (frame) => dropOf(frame))
  trackers.set(page, tracker)
  return tracker
}

/**
 * Waits until nothing has been in flight for `QUIET_MS`, and throws with
 * the requests still open when that does not come in time.
 */
export async function untilQuiet(
  page: Page,
  timeout = 30_000,
  quietMs = QUIET_MS,
): Promise<void> {
  const tracker = track(page)
  const deadline = performance.now() + timeout
  for (;;) {
    const now = performance.now()
    if (tracker.open.size === 0 && now - tracker.changed >= quietMs) return
    if (now > deadline) {
      const open = [...tracker.open.values()]
      throw new Error(
        `the network of ${page.url()} was not quiet for ${quietMs} ms in ${timeout} ms: ${open.length > 0 ? `${open.length} requests still open: ${open.slice(0, 10).join(", ")}` : "requests kept starting"}`,
      )
    }
    await new Promise((done) => setTimeout(done, 25))
  }
}

/** `page.goto` to `load`, then until the network is quiet. */
export async function open(
  page: Page,
  url: string,
  timeout = 30_000,
): Promise<Response | null> {
  track(page)
  const started = performance.now()
  const response = await page.goto(url, { waitUntil: "load", timeout })
  await untilQuiet(page, Math.max(0, timeout - (performance.now() - started)))
  return response
}
