/// <reference path="../../../types/css.d.ts" />

import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import {
  expectNoAccessibilityViolations,
  mount,
  waitForPaint,
} from "../../../testing/a11y"
import { attr, onItsTags } from "../../../testing/markup"
import { datastarPatch, morph } from "../../../testing/update"
import { connectionStatus } from "./connection-status"
import {
  defineLtConnectionStatus,
  type LtConnectionStatus,
  reportFailure,
  reportSuccess,
} from "./lt-connection-status"

import "../../../tokens/tokens.css"
import "./connection-status.css"

function findBar(): HTMLElement | null {
  return document.querySelector(".lt-connection-status__bar")
}

describe("lt-connection-status", () => {
  beforeAll(() => {
    defineLtConnectionStatus()
  })

  beforeEach(async () => {
    mount(
      `<lt-connection-status ${attr(connectionStatus())}></lt-connection-status>`,
    )
    await customElements.whenDefined("lt-connection-status")
    await waitForPaint()
  })

  it("asks the server to leave the content alone", () => {
    // The server cannot tell you it is unreachable, so the component creates
    // everything inside. Without this the next patch tears the bar away.
    const host = document.querySelector("lt-connection-status") as HTMLElement
    expect(host.hasAttribute("data-ignore-morph")).toBe(true)
  })

  it("shows nothing while everything works", () => {
    expect(findBar()).toBeNull()
  })

  it("speaks up when the app reports a failed request", async () => {
    const status = document.querySelector(
      "lt-connection-status",
    ) as LtConnectionStatus

    // navigator.onLine only says the machine has a network, not that the
    // server answers. So the app reports it itself.
    status.reportFailure()
    await waitForPaint()

    const bar = findBar() as HTMLElement
    expect(bar.dataset.state).toBe("offline")
    // The markup made the host the live region, so the region exists before
    // the bar; the bar is not a region of its own. That
    // the text is announced is checked through AT-SPI in
    // check-accessibility-tree.ts.
    expect(status.getAttribute("role")).toBe("status")
    expect(status.getAttribute("aria-live")).toBe("polite")
    expect(bar.hasAttribute("role")).toBe(false)
    expect(bar.textContent).toContain("No connection")
  })

  it("leaves a host without the region alone, and makes the bar the region", async () => {
    // Safari does not reliably take in a role set on a node that already
    // exists, and a host the component marked itself was silent in VoiceOver. The bar gets
    // the role before it is in the document. That the text is announced is
    // checked through AX in check-accessibility-safari.ts.
    const fresh = document.createElement(
      "lt-connection-status",
    ) as LtConnectionStatus
    document.body.append(fresh)
    expect(fresh.hasAttribute("role")).toBe(false)
    expect(fresh.hasAttribute("aria-live")).toBe(false)
    expect(fresh.childElementCount).toBe(0)

    fresh.reportFailure()
    const bar = fresh.firstElementChild as HTMLElement
    expect(bar.getAttribute("role")).toBe("status")
    expect(bar.getAttribute("aria-live")).toBe("polite")
    // The region first, its text afterwards.
    expect(bar.textContent).toBe("")
    await waitForPaint()
    await waitForPaint()
    expect(bar.textContent).toContain("No connection")
    fresh.remove()
  })

  it("writes the bar on a tag the manifest names", async () => {
    const status = document.querySelector(
      "lt-connection-status",
    ) as LtConnectionStatus
    status.reportFailure()
    await waitForPaint()

    // No page shows the bar, since the component writes it, so the component
    // is the witness that `tags` in the manifest is right.
    const bar = findBar() as HTMLElement
    expect(onItsTags(bar, "lt-connection-status__bar")).toBe(true)
  })

  it("keeps a role the server wrote", () => {
    const written = document.createElement("lt-connection-status")
    written.setAttribute("role", "alert")
    written.setAttribute("aria-live", "assertive")
    document.body.append(written)
    expect(written.getAttribute("role")).toBe("alert")
    expect(written.getAttribute("aria-live")).toBe("assertive")
    written.remove()
  })

  it("leaves the politeness of a role the server wrote alone", async () => {
    // role="alert" is assertive by itself; an aria-live="polite" next to it
    // would make "No connection" wait instead of interrupting.
    const alert = document.createElement("lt-connection-status")
    alert.setAttribute("role", "alert")
    document.body.append(alert)
    await waitForPaint()
    expect(alert.hasAttribute("aria-live")).toBe(false)
    alert.remove()
  })

  it("makes the bar anew as the region when a morph takes the region off the host", async () => {
    const status = document.querySelector(
      "lt-connection-status",
    ) as LtConnectionStatus
    status.reportFailure()
    await waitForPaint()
    await waitForPaint()
    const before = findBar() as HTMLElement
    expect(before.hasAttribute("role")).toBe(false)

    // The way a morph that only knows markup without the region does it.
    status.removeAttribute("role")
    status.removeAttribute("aria-live")
    await waitForPaint()
    await waitForPaint()
    await waitForPaint()

    const after = findBar() as HTMLElement
    expect(after).not.toBe(before)
    expect(before.isConnected).toBe(false)
    expect(after.getAttribute("role")).toBe("status")
    expect(after.getAttribute("aria-live")).toBe("polite")
    expect(after.dataset.state).toBe("offline")
    expect(after.textContent).toContain("No connection")
    // The host is left as the morph wrote it: one region, never two.
    expect(status.hasAttribute("role")).toBe(false)
  })

  it("keeps the bar as the region when the host gets a role afterwards", async () => {
    // Safari does not reliably take in a role set on a host that already exists, so
    // a bar without one would leave VoiceOver with no region at all.
    const fresh = document.createElement(
      "lt-connection-status",
    ) as LtConnectionStatus
    document.body.append(fresh)
    fresh.reportFailure()
    const bar = fresh.firstElementChild as HTMLElement
    fresh.setAttribute("role", "status")
    await waitForPaint()
    expect(fresh.firstElementChild).toBe(bar)
    expect(bar.getAttribute("role")).toBe("status")
    fresh.remove()
  })

  it("lt.connectionStatus() writes the region", () => {
    const built = connectionStatus()
    expect(built.role).toBe("status")
    expect(built["aria-live"]).toBe("polite")
  })

  it("confirms when the connection is back", async () => {
    const status = document.querySelector(
      "lt-connection-status",
    ) as LtConnectionStatus

    status.reportFailure()
    await waitForPaint()
    status.reportSuccess()
    await waitForPaint()

    const bar = findBar() as HTMLElement
    expect(bar.dataset.state).toBe("online")
    expect(bar.textContent).toContain("restored")
  })

  it("notifies the app both ways", async () => {
    const status = document.querySelector(
      "lt-connection-status",
    ) as LtConnectionStatus
    const messages: string[] = []
    for (const name of ["connection-lost", "connection-restored"]) {
      status.addEventListener(name, () => messages.push(name))
    }

    status.reportFailure()
    status.reportSuccess()
    await waitForPaint()

    expect(messages).toEqual(["connection-lost", "connection-restored"])
    // The offline text is written in the next frame, and must not land on
    // top of the receipt when both came in the same frame.
    expect(findBar()?.dataset.state).toBe("online")
    expect(findBar()?.textContent).toContain("restored")
  })

  it("reacts to the network going away", async () => {
    window.dispatchEvent(new Event("offline"))
    await waitForPaint()

    expect(findBar()?.dataset.state).toBe("offline")
  })

  it("lets a custom text override", async () => {
    mount(
      `<lt-connection-status ${attr(connectionStatus({ offlineText: "The line is down." }))}></lt-connection-status>`,
    )
    await waitForPaint()
    ;(
      document.querySelector("lt-connection-status") as LtConnectionStatus
    ).reportFailure()
    await waitForPaint()

    expect(findBar()?.textContent).toBe("The line is down.")
  })

  it("has no accessibility violations when the bar is shown", async () => {
    ;(
      document.querySelector("lt-connection-status") as LtConnectionStatus
    ).reportFailure()
    await waitForPaint()

    await expectNoAccessibilityViolations()
  })
})

describe("lt-connection-status speaks up once and comes back", () => {
  beforeAll(() => {
    defineLtConnectionStatus()
  })

  async function mountBar(attributes = attr(connectionStatus())) {
    mount(`<lt-connection-status ${attributes}></lt-connection-status>`)
    await customElements.whenDefined("lt-connection-status")
    await waitForPaint()
    return document.querySelector("lt-connection-status") as LtConnectionStatus
  }

  it("reports connection-lost once even when offline comes several times", async () => {
    // Browsers often fire several `offline` events in a row, and the app can
    // report a failure on top of a network that is already gone. Each one
    // gave a new event and a new announcement of the same bar.
    const status = await mountBar()
    const events: string[] = []
    status.addEventListener("connection-lost", () => events.push("lost"))

    window.dispatchEvent(new Event("offline"))
    window.dispatchEvent(new Event("offline"))
    status.reportFailure()
    await waitForPaint()

    expect(events).toEqual(["lost"])
    expect(findBar()?.textContent).toContain("No connection")
  })

  it("removes the receipt after a while", async () => {
    const status = await mountBar()
    status.reportFailure()
    await waitForPaint()

    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    try {
      status.reportSuccess()
      expect(findBar()?.dataset.state).toBe("online")
      await vi.advanceTimersByTimeAsync(4000)
      expect(findBar()).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it("comes back online when the network does", async () => {
    await mountBar()
    window.dispatchEvent(new Event("offline"))
    await waitForPaint()
    window.dispatchEvent(new Event("online"))
    await waitForPaint()

    expect(findBar()?.dataset.state).toBe("online")
  })

  it("does not let the network override a failure the app reported", async () => {
    const status = await mountBar()
    status.reportFailure()
    await waitForPaint()
    window.dispatchEvent(new Event("online"))
    await waitForPaint()

    expect(findBar()?.dataset.state, "the network overrode the app").toBe(
      "offline",
    )

    status.reportSuccess()
    await waitForPaint()
    expect(findBar()?.dataset.state).toBe("online")
  })

  it("lets online-text override, also as a property", async () => {
    const status = await mountBar(
      attr(connectionStatus({ onlineText: "Back." })),
    )
    status.reportFailure()
    await waitForPaint()
    status.reportSuccess()
    await waitForPaint()
    expect(findBar()?.textContent).toBe("Back.")

    status.offlineText = "Gone."
    status.onlineText = "Here again."
    expect(status.getAttribute("offline-text")).toBe("Gone.")
    expect(status.onlineText).toBe("Here again.")
  })
})

/*
 * A tag name registered late. `lt-connection-status` has already taken the
 * constructor, so `defineLtConnectionStatus("lt-connection-status-late")`
 * registers a subclass of it.
 */
describe("reportFailure() and reportSuccess() wait for the registration", () => {
  it("makes the calls in order once the element is upgraded", async () => {
    mount(
      `<lt-connection-status-late class="lt-connection-status"></lt-connection-status-late>`,
    )
    const element = document.querySelector(
      "lt-connection-status-late",
    ) as Element

    let done = false
    const promise = reportFailure(element).then(() => {
      done = true
    })
    await waitForPaint()
    expect(done).toBe(false)
    expect(findBar()).toBeNull()

    defineLtConnectionStatus("lt-connection-status-late")

    await promise
    expect(findBar()?.dataset.state).toBe("offline")

    await reportSuccess(element)
    expect(findBar()?.dataset.state).toBe("online")
  })
})

describe("lt-connection-status out of the document and back in", () => {
  beforeAll(() => {
    defineLtConnectionStatus()
  })

  async function mountFresh() {
    const surface = mount("<lt-connection-status></lt-connection-status>")
    await customElements.whenDefined("lt-connection-status")
    await waitForPaint()
    return {
      surface,
      status: document.querySelector(
        "lt-connection-status",
      ) as LtConnectionStatus,
    }
  }

  it("removes the receipt even if the element was out when the time ran out", async () => {
    const { surface, status } = await mountFresh()
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    try {
      window.dispatchEvent(new Event("offline"))
      window.dispatchEvent(new Event("online"))
      expect(findBar()?.dataset.state).toBe("online")

      status.remove()
      await vi.advanceTimersByTimeAsync(5000)
      surface.append(status)
      await vi.advanceTimersByTimeAsync(4000)

      expect(findBar()).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it("does not say offline when the network came back while the element was out", async () => {
    const { surface, status } = await mountFresh()
    window.dispatchEvent(new Event("offline"))
    expect(findBar()?.dataset.state).toBe("offline")

    status.remove()
    window.dispatchEvent(new Event("online"))
    surface.append(status)

    expect(navigator.onLine).toBe(true)
    expect(findBar()?.dataset.state).toBe("online")
  })

  it("keeps the failure the app reported through a move", async () => {
    const { surface, status } = await mountFresh()
    status.reportFailure()

    status.remove()
    surface.append(status)

    expect(findBar()?.dataset.state).toBe("offline")
  })
})

describe("lt-connection-status when the text changes while the bar is showing", () => {
  beforeAll(() => {
    defineLtConnectionStatus()
  })

  it("shows the new text", async () => {
    mount("<lt-connection-status></lt-connection-status>")
    await customElements.whenDefined("lt-connection-status")
    const status = document.querySelector(
      "lt-connection-status",
    ) as LtConnectionStatus
    status.reportFailure()
    await waitForPaint()

    status.setAttribute("offline-text", "No contact with the server.")

    expect(findBar()?.textContent).toBe("No contact with the server.")
  })
})

/*
 * An update from the server can take the bar away. The host asks to be left
 * alone with `data-ignore-morph`, and a morph that does not know that word
 * removes every child the server did not send. Going back in history can do
 * the other thing: the page comes back as it was saved, with a bar in the
 * markup that no element on the page made.
 *
 * The bar is the component's own, and the outage is not over because the
 * bar was taken: while it lasts the bar is there, once, and the app is told
 * of each outage once.
 */
describe("lt-connection-status when an update takes its bar away", () => {
  beforeAll(() => {
    defineLtConnectionStatus()
  })

  const bars = (host: Element) => [
    ...host.querySelectorAll<HTMLElement>(".lt-connection-status__bar"),
  ]
  /** The element in the page, written by the builder function or bare, with what it tells the app. */
  async function mounted(inner = "", attributes = attr(connectionStatus())) {
    mount(`<lt-connection-status ${attributes}>${inner}</lt-connection-status>`)
    await customElements.whenDefined("lt-connection-status")
    await waitForPaint()
    const status = document.querySelector(
      "lt-connection-status",
    ) as LtConnectionStatus
    const told: string[] = []
    for (const name of ["connection-lost", "connection-restored"])
      status.addEventListener(name, () => told.push(name))
    return { status, told }
  }
  /** Long enough for the component to see what was done to it, and to write a bar and its text. */
  async function settled() {
    for (let frame = 0; frame < 4; frame++) await waitForPaint()
  }
  /** The ways an update takes the bar: everything in the host, or the bar alone. */
  const TAKEN: Record<string, (host: Element) => void> = {
    "the host is emptied": (host) => host.replaceChildren(),
    "the bar is removed": (host) => bars(host)[0]?.remove(),
  }
  /** The ways an outage begins, each ending with the app or the network saying it is over. */
  const OUTAGES: Record<
    string,
    {
      begin: (status: LtConnectionStatus) => void
      end: (status: LtConnectionStatus) => void
    }
  > = {
    "the app reported a failure": {
      begin: (status) => status.reportFailure(),
      end: (status) => status.reportSuccess(),
    },
    "the network went away": {
      begin: () => window.dispatchEvent(new Event("offline")),
      end: () => window.dispatchEvent(new Event("online")),
    },
  }

  for (const [how, take] of Object.entries(TAKEN))
    for (const [why, outage] of Object.entries(OUTAGES))
      for (const [host, attributes] of [
        ["the host the region", attr(connectionStatus())],
        ["the bar the region", ""],
      ] as const) {
        it(`has its bar back when ${how} while ${why}, with ${host}`, async () => {
          const { status, told } = await mounted("", attributes)
          outage.begin(status)
          await settled()
          expect(bars(status).length, "a bar to take").toBe(1)

          take(status)
          expect(bars(status).length, "the bar was taken").toBe(0)
          await settled()

          const back = bars(status)
          expect(back.length, "bars in the host while the outage lasts").toBe(1)
          expect(back[0].dataset.state).toBe("offline")
          expect(back[0].textContent).toContain("No connection")
          // The region is where it was: the bar when the host is not one.
          expect(back[0].getAttribute("role")).toBe(
            attributes === "" ? "status" : null,
          )
          // The same outage, so the app is not told of it again.
          expect(told).toEqual(["connection-lost"])
        })

        it(`shows the next outage after ${how} while ${why}, with ${host}`, async () => {
          const { status, told } = await mounted("", attributes)
          outage.begin(status)
          await settled()
          take(status)
          await settled()

          // The same word again changes nothing, and draws no second bar.
          outage.begin(status)
          await settled()
          expect(
            bars(status).length,
            "bars after the same outage was said again",
          ).toBe(1)

          outage.end(status)
          await settled()
          outage.begin(status)
          await settled()

          const shown = bars(status)
          expect(shown.length, "bars in the host for the new outage").toBe(1)
          expect(shown[0].dataset.state).toBe("offline")
          expect(shown[0].textContent).toContain("No connection")
          // Each outage once, and the end of the first between them.
          expect(told).toEqual([
            "connection-lost",
            "connection-restored",
            "connection-lost",
          ])
        })
      }

  for (const [how, take] of Object.entries(TAKEN)) {
    it(`gives the receipt up, without a fault, when ${how} while it shows`, async () => {
      // The receipt has been given, and an outage is over: it is not put
      // back. What the taking must not do is leave the component working on
      // a bar that is gone, so whatever goes wrong in the page while the
      // receipt's time runs is collected, from what the component sees
      // happen to it and from its timer.
      const { status, told } = await mounted()
      status.reportFailure()
      await settled()
      const faults: string[] = []
      const fault = (event: ErrorEvent | PromiseRejectionEvent) =>
        faults.push("message" in event ? event.message : String(event.reason))
      window.addEventListener("error", fault)
      window.addEventListener("unhandledrejection", fault)
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
      try {
        status.reportSuccess()
        expect(bars(status)[0]?.dataset.state).toBe("online")

        take(status)
        // Once the component has seen it: what it sees comes as a
        // microtask, and a bar it writes comes at once.
        await Promise.resolve()
        await Promise.resolve()
        await vi.advanceTimersByTimeAsync(0)
        expect(bars(status).length, "bars after the receipt was taken").toBe(0)

        await vi.advanceTimersByTimeAsync(4000)
        expect(bars(status).length, "bars after the receipt's time").toBe(0)
      } finally {
        vi.useRealTimers()
        window.removeEventListener("error", fault)
        window.removeEventListener("unhandledrejection", fault)
      }
      await settled()
      expect(faults, "what went wrong in the page").toEqual([])
      expect(told).toEqual(["connection-lost", "connection-restored"])

      // And the next outage shows, once, and is told of once.
      status.reportFailure()
      await settled()
      expect(bars(status).length, "bars in the host for the new outage").toBe(1)
      expect(bars(status)[0].dataset.state).toBe("offline")
      expect(bars(status)[0].textContent).toContain("No connection")
      expect(told).toEqual([
        "connection-lost",
        "connection-restored",
        "connection-lost",
      ])
    })

    it(`shows an outage that begins right after ${how} while the receipt shows, and keeps it`, async () => {
      const { status } = await mounted()
      status.reportFailure()
      await settled()
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
      try {
        status.reportSuccess()
        take(status)
        status.reportFailure()
        expect(bars(status).length, "bars in the host for the new outage").toBe(
          1,
        )
        expect(bars(status)[0].dataset.state).toBe("offline")

        // The receipt's time runs out: it is not the outage's bar to take.
        await vi.advanceTimersByTimeAsync(5000)
        expect(bars(status).length, "bars after the receipt's time").toBe(1)
        expect(bars(status)[0].dataset.state).toBe("offline")
      } finally {
        vi.useRealTimers()
      }
    })
  }

  // A page restored from history: the bar is in the markup, and the element
  // that made it is long gone.
  const LEFT = {
    "a bar that says offline":
      '<div class="lt-connection-status__bar" data-state="offline">No connection. What you type is not being saved.</div>',
    "a bar that says offline, as the region":
      '<div class="lt-connection-status__bar" role="status" aria-live="polite" data-state="offline">No connection. What you type is not being saved.</div>',
    "the receipt":
      '<div class="lt-connection-status__bar" data-state="online">Connection restored.</div>',
  }
  for (const [what, markup] of Object.entries(LEFT)) {
    it(`takes away ${what} left in the markup, with the network up and nothing failing`, async () => {
      const { status, told } = await mounted(markup)
      expect(navigator.onLine).toBe(true)
      await settled()

      expect(bars(status).length, "bars left in the host").toBe(0)
      // Nothing happened to the connection: the app is told nothing.
      expect(told).toEqual([])
    })

    it(`shows one bar for an outage after ${what} was left in the markup`, async () => {
      const { status, told } = await mounted(markup)
      await settled()

      status.reportFailure()
      await settled()

      const shown = bars(status)
      expect(shown.length, "bars in the host for the outage").toBe(1)
      expect(shown[0].dataset.state).toBe("offline")
      expect(shown[0].textContent).toContain("No connection")
      expect(told).toEqual(["connection-lost"])
    })
  }

  /** A bar from markup, as an update or the parser adds it to the host. */
  const stale = (markup: string) => {
    const holder = document.createElement("div")
    holder.innerHTML = markup
    return holder.firstElementChild as HTMLElement
  }
  // A bar no element made can come after the element is in the page: the
  // element was defined before the parser reached its children, or an
  // update brings an old picture of the page.
  for (const [what, markup] of Object.entries(LEFT))
    for (const when of [
      "right after the element is in the page",
      "into an element that has been showing nothing",
    ] as const) {
      it(`takes away ${what} that arrives ${when}, with the network up and nothing failing`, async () => {
        const host = document.createElement(
          "lt-connection-status",
        ) as LtConnectionStatus
        const told: string[] = []
        for (const name of ["connection-lost", "connection-restored"])
          host.addEventListener(name, () => told.push(name))
        const surface = mount("")
        surface.append(host)
        expect(host.childElementCount, "the element is connected empty").toBe(0)
        if (when !== "right after the element is in the page") await settled()

        host.append(stale(markup))
        expect(bars(host).length, "the bar arrived").toBe(1)
        await settled()

        expect(navigator.onLine).toBe(true)
        expect(bars(host).length, "bars left in the host").toBe(0)
        expect(told).toEqual([])

        // And an outage after it shows one bar, the element's own.
        host.reportFailure()
        await settled()
        const shown = bars(host)
        expect(shown.length, "bars in the host for the outage").toBe(1)
        expect(shown[0].dataset.state).toBe("offline")
        expect(shown[0].textContent).toContain("No connection")
        expect(told).toEqual(["connection-lost"])
      })
    }

  for (const [what, markup] of Object.entries(LEFT))
    it(`keeps its own bar and takes away ${what} that arrives beside it during an outage`, async () => {
      const { status, told } = await mounted()
      status.reportFailure()
      await settled()
      const own = bars(status)[0]
      expect(own?.dataset.state).toBe("offline")

      status.append(stale(markup))
      expect(bars(status).length, "the bar arrived").toBe(2)
      await settled()

      const shown = bars(status)
      expect(shown.length, "bars in the host while the outage lasts").toBe(1)
      expect(shown[0], "the bar that stays is the element's own").toBe(own)
      expect(shown[0].dataset.state).toBe("offline")
      expect(shown[0].textContent).toContain("No connection")
      expect(told).toEqual(["connection-lost"])

      // The same before it, as an update that writes at the start of the host.
      status.prepend(stale(markup))
      await settled()
      expect(
        bars(status),
        "bars after one arrived before the element's own",
      ).toEqual([own])
      expect(told).toEqual(["connection-lost"])
    })

  it("shows one bar when the page comes back with a bar in the markup and no network", async () => {
    const offline = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false)
    try {
      const { status } = await mounted(LEFT["a bar that says offline"])
      await settled()

      const shown = bars(status)
      expect(shown.length, "bars in the host").toBe(1)
      expect(shown[0].dataset.state).toBe("offline")
      expect(shown[0].textContent).toContain("No connection")
    } finally {
      offline.mockRestore()
    }
  })
})

/*
 * During an outage the bar is the component's own `<div>`. An update that
 * sends a `<div>` of the server's own, without an id, inside the element
 * finds the bar by its tag and writes the server's div over it in place:
 * the node stays, with the server's class, state and text. The element
 * must still show its bar, the server's div must be the server's, and the
 * two must not be one node.
 */
describe("lt-connection-status when an update writes a div of its own over the bar", () => {
  beforeAll(() => {
    defineLtConnectionStatus()
  })

  const NOTE = "Saved drafts are kept."
  const UPDATES = {
    // idiomorph does not know `data-ignore-morph`: the builder's host.
    idiomorph: {
      host: `id="status" ${attr(connectionStatus())}`,
      send: (host: string) =>
        morph(
          document.getElementById("status") as HTMLElement,
          `<lt-connection-status ${host}><div class="server-note">${NOTE}</div></lt-connection-status>`,
        ),
    },
    // Datastar does: an element written by hand, without it.
    Datastar: {
      host: 'id="status" role="status" aria-live="polite"',
      send: (host: string) =>
        datastarPatch(
          `<lt-connection-status ${host}><div class="server-note">${NOTE}</div></lt-connection-status>`,
        ),
    },
  }

  for (const [way, update] of Object.entries(UPDATES))
    it(`shows its bar and leaves the server's div the server's after ${way}, during an outage`, async () => {
      mount(`<lt-connection-status ${update.host}></lt-connection-status>`)
      await customElements.whenDefined("lt-connection-status")
      await waitForPaint()
      const status = document.getElementById("status") as LtConnectionStatus
      status.reportFailure()
      for (let frame = 0; frame < 4; frame++) await waitForPaint()
      const bar = status.querySelector<HTMLElement>(
        ".lt-connection-status__bar",
      )
      expect(bar?.dataset.state, "an outage to begin with").toBe("offline")
      const said = bar?.textContent ?? ""
      expect(said, "the bar has its text").not.toBe("")

      update.send(update.host)
      for (let frame = 0; frame < 4; frame++) await waitForPaint()

      const bars = [
        ...status.querySelectorAll<HTMLElement>(".lt-connection-status__bar"),
      ]
      expect(
        bars.map((b) => ({ state: b.dataset.state, text: b.textContent })),
        "the bars in the element",
      ).toEqual([{ state: "offline", text: said }])
      const notes = [...status.querySelectorAll<HTMLElement>(".server-note")]
      expect(notes.length, "the server's div is there").toBe(1)
      expect(notes[0], "the server's div is not the bar").not.toBe(bars[0])
      expect({
        text: notes[0].textContent,
        state: notes[0].dataset.state,
        role: notes[0].getAttribute("role"),
      }).toEqual({ text: NOTE, state: undefined, role: null })
    })
})

describe("where the bar stands", () => {
  it("can be put under the app's own header", () => {
    mount(`
      <div style="--lt-connection-status-top: 56px">
        <div class="lt-connection-status__bar" data-state="offline" id="under">No connection.</div>
      </div>
      <div class="lt-connection-status__bar" data-state="offline" id="plain">No connection.</div>
    `)
    const top = (id: string) =>
      (document.getElementById(id) as HTMLElement).getBoundingClientRect().top

    expect(top("under")).toBe(56)
    expect(top("plain")).toBe(0)
  })
})
