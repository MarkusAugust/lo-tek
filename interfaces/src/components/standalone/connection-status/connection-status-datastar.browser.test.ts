/**
 * That the connection status in the page's Datastar recipe reports what the
 * page says it does, with real Datastar 1.0.4 and the markup taken from the
 * page. The expression in `data-on:datastar-fetch__document` reads the shape
 * of Datastar's event (`type`, and `argsRaw.status` on `error`), so the
 * answers go through Datastar's own fetch, with `fetch` stubbed: a change in
 * that shape fails here rather than leaving the bar silent.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { mount } from "../../../testing/a11y"
import { recipePage } from "../../../testing/recipe-pages"
import { defineLtConnectionStatus } from "./lt-connection-status"

import "../../../testing/datastar/datastar-v1.0.4.js"

/** The HTML in the first Datastar tab, as the reader pastes it. */
function datastarTab(): string {
  const tab = recipePage("connection-status").tabs.find(
    (t) => t.label === "Datastar",
  )
  if (!tab) throw new Error("the connection status page has no Datastar tab")
  return tab.blocks
    .filter((b) => b.lang === "html")
    .map((b) => b.code)
    .join("\n")
}

/** The `<lt-connection-status>` in the Datastar tab. */
function recipe(): string {
  const element = datastarTab().match(
    /<lt-connection-status\b[\s\S]*?<\/lt-connection-status>/,
  )?.[0]
  if (!element?.includes("data-on:datastar-fetch__document"))
    throw new Error(
      "the Datastar tab has no <lt-connection-status> with data-on:datastar-fetch__document",
    )
  return element
}

/** The region that opens the page's stream, in the section about it. */
function stream(): string {
  const block = recipePage("connection-status").rest.find(
    (b) => b.lang === "html" && b.code.includes("data-init="),
  )
  if (!block) throw new Error("the page has no example that opens a stream")
  return block.code
}

function answer(status: number): Response {
  return new Response(status === 200 ? "{}" : "", {
    status,
    headers: { "content-type": "application/json" },
  })
}

/** Mounts the recipe with a button that saves through Datastar. */
async function page(): Promise<() => void> {
  mount(
    `${recipe()}<button data-on:click="@post('/api/routes')">Save route</button>`,
  )
  await customElements.whenDefined("lt-connection-status")
  // Datastar applies `data-on` from a MutationObserver, whose callback runs as
  // a microtask, so it has run once the next task starts. A click before that
  // sends no request, and `save` fails on the count of requests.
  await new Promise((resolve) => setTimeout(resolve))
  return () => (document.querySelector("button") as HTMLButtonElement).click()
}

function bar(): string | null {
  return (
    document
      .querySelector(".lt-connection-status__bar")
      ?.getAttribute("data-state") ?? null
  )
}

/**
 * Clicks, and waits for Datastar's `finished`, which comes after the `error`
 * or the patch the expression reports from.
 */
async function save(click: () => void): Promise<void> {
  const finished = new Promise<void>((resolve) => {
    const done = (event: Event) => {
      const detail = (event as CustomEvent).detail
      // Datastar's `el` is the element that sent the request.
      if (
        detail?.type !== "finished" ||
        detail.el !== document.querySelector("button")
      )
        return
      document.removeEventListener("datastar-fetch", done)
      resolve()
    }
    document.addEventListener("datastar-fetch", done)
  })
  const calls = vi.mocked(window.fetch).mock.calls.length
  click()
  await finished
  // This click sent a request of its own.
  expect(vi.mocked(window.fetch).mock.calls.length).toBe(calls + 1)
}

describe("the connection status in the Datastar recipe", () => {
  beforeAll(() => {
    defineLtConnectionStatus()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  for (const status of [502, 503, 504]) {
    it(`shows the bar when a gateway answers ${status}`, async () => {
      vi.spyOn(window, "fetch").mockResolvedValueOnce(answer(status))
      const click = await page()
      await save(click)
      expect(bar()).toBe("offline")
    })
  }

  it("says nothing when a server that is there refuses with 422", async () => {
    vi.spyOn(window, "fetch").mockResolvedValueOnce(answer(422))
    const click = await page()
    await save(click)
    expect(bar()).toBeNull()
  })

  it("takes a 500 after an outage as the server being back", async () => {
    vi.spyOn(window, "fetch")
      .mockResolvedValueOnce(answer(503))
      .mockResolvedValueOnce(answer(500))
    const click = await page()
    await save(click)
    expect(bar()).toBe("offline")
    await save(click)
    expect(bar()).toBe("online")
  })

  it("registers the web component before it loads Datastar", () => {
    // Module scripts run in the order they stand. With Datastar first, the
    // answer to a request at load reached an element without its methods, in
    // all three engines, and the outage was never shown.
    const tab = datastarTab()
    const registration = tab.indexOf("defineLtConnectionStatus()")
    const datastar = tab.indexOf("datastar.js")
    expect(registration).toBeGreaterThan(0)
    expect(datastar).toBeGreaterThan(registration)
  })

  it("opens the page's stream again when the server closed it in order, and shows the bar meanwhile", async () => {
    // A deploy: the server closes the stream, a gateway answers 503 while it
    // is away, and then it is back. With Datastar's default the closed stream
    // was finished, nothing failed, and the page never updated again.
    const patch = (relays: number) =>
      new Response(
        `event: datastar-patch-elements\ndata: elements <p id="relays">${relays} relays are up.</p>\n\n`,
        { headers: { "content-type": "text/event-stream" } },
      )
    vi.spyOn(window, "fetch")
      .mockResolvedValueOnce(patch(11))
      .mockResolvedValueOnce(answer(503))
      .mockResolvedValueOnce(patch(10))
      // Then it stays open.
      .mockReturnValue(new Promise(() => {}))
    mount(`${recipe()}${stream()}`)
    const relays = () => document.getElementById("relays")?.textContent

    await vi.waitFor(() => expect(relays()).toBe("11 relays are up."))
    await vi.waitFor(() => expect(bar()).toBe("offline"))
    // The retries come after one and two seconds.
    await vi.waitFor(() => expect(relays()).toBe("10 relays are up."), {
      timeout: 8000,
    })
  }, 12_000)

  it("does not take a stream the server refuses for a lost connection", async () => {
    // A session that has ended. Datastar sends `error` with the 401 and then
    // `retrying`, over and over, and the bar came and went with each round.
    vi.spyOn(window, "fetch")
      .mockResolvedValueOnce(answer(401))
      .mockResolvedValueOnce(answer(401))
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockReturnValue(new Promise(() => {}))
    const states: Array<string | null> = []
    const seen = (event: Event) => {
      if ((event as CustomEvent).detail?.type === "retrying")
        // After the listener in the recipe, whichever was added first.
        setTimeout(() => states.push(bar()))
    }
    document.addEventListener("datastar-fetch", seen)
    try {
      mount(`${recipe()}${stream()}`)
      // The third gets no answer, and that one is a lost connection.
      await vi.waitFor(() => expect(states).toEqual([null, null, "offline"]), {
        timeout: 8000,
      })
    } finally {
      document.removeEventListener("datastar-fetch", seen)
    }
  }, 12_000)

  it("goes on trying for as long as the server is away", () => {
    expect(stream()).toContain("retryMaxCount: Infinity")
  })

  it("shows the bar when a request gets no answer, and clears it when the retry is answered", async () => {
    vi.spyOn(window, "fetch")
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(answer(200))
    const click = await page()
    click()
    await vi.waitFor(() => expect(bar()).toBe("offline"))
    // Datastar retries after a second, and the patch from the answer is the sign.
    await vi.waitFor(() => expect(bar()).toBe("online"), { timeout: 4000 })
  })
})
