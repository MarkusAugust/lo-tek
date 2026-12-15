import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { defineLtField } from "./components/frame/field/lt-field"
import { defineLtPopover } from "./components/frame/popover/lt-popover"
import { mount, waitForPaint } from "./testing/a11y"
import { datastarPatch, morph, WAYS } from "./testing/update"

/**
 * Two writers of one attribute. Datastar's `data-attr:<name>` writes the
 * signal's value back whenever anything else changes the attribute, and a
 * component puts its own value back whenever anything else changes it. Bound
 * to an attribute the component writes, the two wrote it back and forth in
 * a chain of observer callbacks that never yields, and the page froze
 * without a word. The component now gives way after a bound in one task, as
 * it does under `server-controlled`, and says so once.
 *
 * A guard counts every attribute write in the test's surface, from before
 * the step that starts a fight, and empties the surface after 500, which
 * ends a loop in the page itself, so the test fails with the count instead
 * of freezing the browser: a frozen page cannot answer a timeout.
 */

/** A test that runs into a loop the guard did not stop fails, and lets go. */
const TIMEOUT = 10_000

/** Datastar applies attributes from an observer, and effects after it. */
const settled = async () => {
  await new Promise((resolve) => setTimeout(resolve, 100))
  await waitForPaint()
  await waitForPaint()
}

function guard(
  element: Element,
  limit = 500,
): {
  writes: () => number
  broke: () => boolean
} {
  const surface = document.getElementById("lt-test-surface") as HTMLElement
  let all = 0
  let writes = 0
  let broke = false
  new MutationObserver((records) => {
    all += records.length
    writes += records.filter((record) => record.target === element).length
    if (all > limit && !broke) {
      broke = true
      surface.replaceChildren()
    }
  }).observe(surface, { attributes: true, subtree: true })
  return { writes: () => writes, broke: () => broke }
}

const get = (id: string) => document.getElementById(id) as HTMLElement

describe("an attribute the component writes, bound with data-attr", () => {
  beforeAll(() => {
    defineLtField()
    defineLtPopover()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const listen = () => vi.spyOn(console, "warn").mockImplementation(() => {})
  const said = (warn: ReturnType<typeof listen>) =>
    warn.mock.calls.map((call) => String(call[0]))

  const POPOVER = (host = "", button = "") => `
    <div data-signals="{open: false}"><lt-popover id="host"${host}>
      <button class="lt-button" type="button" id="button"${button}>Actions</button>
      <ul class="lt-popover lt-menu" id="panel" role="list"><li><button class="lt-button" type="button">One</button></li></ul>
    </lt-popover></div>`

  /** Each case mounts, and gives the element and the step that starts it. */
  const cases: [string, string, () => Promise<[Element, () => void]>][] = [
    [
      "aria-invalid",
      "on a field whose error text is shown",
      async () => {
        mount(`<div data-signals="{bad: false}"><lt-field>
          <label class="lt-label" for="code">Code</label>
          <input class="lt-input" id="code" data-attr:aria-invalid="$bad ? 'true' : 'false'">
          <p class="lt-error-text" id="error" hidden>Enter four digits.</p>
        </lt-field></div>`)
        await settled()
        return [get("code"), () => get("error").removeAttribute("hidden")]
      },
    ],
    [
      "aria-describedby",
      "on a field with a help text",
      async () => {
        mount(`<div data-signals="{bad: false}"><lt-field>
          <label class="lt-label" for="code">Code</label>
          <input class="lt-input" id="code">
          <p class="lt-help-text">Four digits.</p><p id="mine">Mine</p>
        </lt-field></div>`)
        await settled()
        return [
          get("code"),
          () =>
            get("code").setAttribute("data-attr:aria-describedby", "'mine'"),
        ]
      },
    ],
    [
      "aria-expanded",
      "on the button of a popover",
      async () => {
        mount(
          POPOVER("", ` data-attr:aria-expanded="$open ? 'true' : 'false'"`),
        )
        await settled()
        return [get("button"), () => get("button").click()]
      },
    ],
    [
      "open",
      "on a popover without server-controlled",
      async () => {
        mount(POPOVER(` data-attr:open="$open"`))
        await settled()
        return [get("host"), () => get("button").click()]
      },
    ],
  ]

  for (const [name, where, start] of cases)
    it(
      `stops writing ${name} ${where}, and says so once`,
      async () => {
        const warn = listen()
        const [element, act] = await start()
        const count = guard(element)
        act()
        await settled()
        await settled()

        expect(count.broke(), "the guard broke a loop").toBe(false)
        expect(count.writes()).toBeLessThan(300)
        const about = said(warn).filter((text) =>
          text.includes("keeps writing"),
        )
        expect(about).toHaveLength(1)
        expect(about[0]).toContain(name)
      },
      TIMEOUT,
    )

  /*
   * The count of writes starts again in each task, also after a test has
   * faked the timers and gone back. It was reset with `setTimeout()`, which
   * the fake clock took, and `useRealTimers()` threw away: from then on every
   * write counted for as long as the page lived, and a field gave up after a
   * hundred ordinary changes, blaming Datastar.
   */
  it(
    "counts again in each task after the timers were faked",
    async () => {
      const warn = listen()
      mount(`<lt-field>
        <label class="lt-label" for="code">Code</label>
        <input class="lt-input" id="code">
        <p class="lt-error-text" id="error" hidden>Enter four digits.</p>
      </lt-field>`)
      await settled()
      vi.useFakeTimers()
      get("error").removeAttribute("hidden")
      await Promise.resolve()
      await Promise.resolve()
      vi.useRealTimers()
      get("error").setAttribute("hidden", "")
      await settled()
      for (let n = 0; n < 120; n++) {
        get("error").toggleAttribute("hidden")
        await new Promise((resolve) => setTimeout(resolve, 0))
      }
      await settled()

      expect(
        said(warn).filter((text) => text.includes("keeps writing")),
      ).toEqual([])
      expect(get("code").getAttribute("aria-invalid")).toBe(null)
      get("error").removeAttribute("hidden")
      await settled()
      expect(get("code").getAttribute("aria-invalid")).toBe("true")
    },
    TIMEOUT,
  )

  /*
   * Given way on `open`, the popover is still opened and closed by its
   * button: the attribute is the other writer's, and the component keeps
   * its own word about the panel.
   */
  it(
    "still opens and closes the popover with its button after giving way on open",
    async () => {
      const warn = listen()
      mount(POPOVER(` data-attr:open="$open"`))
      await settled()
      const count = guard(get("host"))
      const states: { shown: boolean; expanded: string | null }[] = []
      for (let n = 0; n < 4; n++) {
        get("button").click()
        await settled()
        states.push({
          shown: get("panel").matches(":popover-open"),
          expanded: get("button").getAttribute("aria-expanded"),
        })
      }

      expect(count.broke(), "the guard broke a loop").toBe(false)
      expect(
        said(warn).filter((text) => text.includes("keeps writing")),
      ).toHaveLength(1)
      expect(states).toEqual([
        { shown: true, expanded: "true" },
        { shown: false, expanded: "false" },
        { shown: true, expanded: "true" },
        { shown: false, expanded: "false" },
      ])
    },
    TIMEOUT,
  )

  /*
   * A burst of updates in one task is not a fight. Two hundred in a row are
   * answered once, when they are done; fifty with the component answering
   * each, as when they come in microtasks one after the other, stay under
   * the bound, which is a hundred writes of one attribute in one task.
   */
  for (const way of WAYS)
    for (const [times, answered] of [
      [200, false],
      [50, true],
    ] as const)
      it(
        `says nothing when ${way} sends the field ${times} times in one task${answered ? ", answered each time" : ""}`,
        async () => {
          const warn = listen()
          const field = (n: number) => `<lt-field id="field">
          <label class="lt-label" for="code">Code ${n}</label>
          <input class="lt-input" id="code">
          <p class="lt-error-text" id="error">Enter four digits.</p>
        </lt-field>`
          mount(`<div id="region">${field(0)}</div>`)
          await settled()
          expect(get("code").getAttribute("aria-invalid")).toBe("true")
          // The morphs write attributes of their own, a few each.
          const count = guard(get("code"), 5000)

          for (let n = 1; n <= times; n++) {
            if (way === "Datastar") datastarPatch(field(n))
            else if (way === "idiomorph") morph(get("field"), field(n))
            else get("region").innerHTML = field(n)
            if (answered) {
              await Promise.resolve()
              await Promise.resolve()
            }
          }
          await settled()

          expect(get("code").getAttribute("aria-invalid")).toBe("true")
          expect(
            said(warn).filter((text) => text.includes("keeps writing")),
          ).toEqual([])
          // The morphs keep the control, and the component wrote on it each
          // time it answered: the test reaches what it is about.
          if (answered && way !== "innerHTML")
            expect(count.writes()).toBeGreaterThanOrEqual(times)
        },
        TIMEOUT,
      )
})
