/// <reference path="../../../types/css.d.ts" />
/// <reference path="../../../testing/vite-url.d.ts" />

/**
 * Every sequence of server updates and user actions on a table with rows that
 * open, to a fixed depth, with the screen reader's view checked after each
 * step.
 *
 * The scenario tests in `lt-rows.browser.test.ts` each follow one path. This
 * one does not choose: the server can send any of the versions below, by any
 * of the ways an update arrives, the reader can open, close, type and move
 * the focus, and the app can call the methods, close a record itself or hand
 * the state to the server, in any order.
 *
 * Which records must be open is computed from what the page promises, with two
 * facts per record: what the server said last, and whether it is open. The
 * same word again leaves the record as it is, a new word decides, and under
 * `server-controlled` every word decides. The component has no such table; it
 * reads marks in the page, and this says whether the two agree.
 *
 * The page is the Datastar recipe from the component page, with a field in
 * each record and a button outside the table. The component is the real one,
 * and so are Datastar and idiomorph.
 */

import { beforeAll, describe, expect, it, vi } from "vitest"
import { server, userEvent } from "vitest/browser"
import coreUrl from "../../../../core/lotek-core.wasm?url"
import {
  type AccessibilityCore,
  type AxNode,
  accessibilityCore,
} from "../../../testing/accessibility"
import {
  canonical,
  exploreSequences,
  exploreStates,
  type Model,
  settle,
  unchecked,
} from "../../../testing/model"
import { recipePage } from "../../../testing/recipe-pages"
import { blocks } from "../../../testing/recipes"
import { renderedMarkup } from "../../../testing/rendered"
import { type Replacement, replace } from "../../../testing/update"
import { defineLtRows, type LtRows } from "./lt-rows"

import "../../../tokens/tokens.css"
import "../../css/table/table.css"
import "./rows.css"

/** The recipe's `<lt-rows>`, without the scripts and stylesheets around it. */
const HOST = (() => {
  const block = blocks(recipePage("rows"), {
    tab: "Datastar",
    lang: "html",
  }).find((b) => b.includes("<lt-rows>"))
  const host = block?.match(/<lt-rows>[\s\S]*?<\/lt-rows>/)?.[0]
  if (!host) throw new Error("no <lt-rows> in the recipe")
  return host.replace(/<!--[\s\S]*?-->/g, "")
})()
const TABLE = HOST.match(/<table[\s\S]*<\/table>/)?.[0] ?? ""
const TABLE_ID = TABLE.match(/^<table[^>]*\sid="([^"]+)"/)?.[1] as string
const BODIES = TABLE.match(/<tbody[\s\S]*?<\/tbody>/g) ?? []
const KEYS = BODIES.map((b) => b.match(/\sid="([^"]+)"/)?.[1] as string)
if (!TABLE_ID || BODIES.length !== 2 || KEYS.some((k) => !k))
  throw new Error("the recipe is not a table with an id and two records")
const [A, B] = KEYS

/** The records with a field in each: something to type in, and to lose. */
const field = (key: string) => `note-${key}`
const RECORDS = Object.fromEntries(
  BODIES.map((body, i) => {
    const out = body.replace(
      /(<div class="lt-table__content">)/,
      `$1<input id="${field(KEYS[i])}" aria-label="Note ${KEYS[i]}">`,
    )
    if (out === body) throw new Error("the recipe's record has no content")
    return [KEYS[i], out]
  }),
)

type Version = { order: string[]; open: string[] }
const render = ({ order, open }: Version) => {
  const bodies = order.map((key) => {
    if (!open.includes(key)) return RECORDS[key]
    const out = RECORDS[key].replace(/<details /, "<details open ")
    if (out === RECORDS[key]) throw new Error("the recipe has no <details>")
    return out
  })
  const start = TABLE.indexOf(BODIES[0])
  const end = TABLE.indexOf(BODIES[1]) + BODIES[1].length
  return TABLE.slice(0, start) + bodies.join("") + TABLE.slice(end)
}

/** What the server can send. */
const VERSIONS: Record<string, Version> = {
  closed: { order: [A, B], open: [] },
  first: { order: [A, B], open: [A] },
  both: { order: [A, B], open: [A, B] },
  // Sorted the other way.
  sorted: { order: [B, A], open: [] },
  // A search took the first record away.
  without: { order: [B], open: [] },
}
const MARKUP = Object.fromEntries(
  Object.entries(VERSIONS).map(([name, v]) => [name, render(v)]),
)

const OUTSIDE_ID = "elsewhere"
const RECIPE = `<button id="${OUTSIDE_ID}" type="button">Elsewhere</button>${HOST.replace(TABLE, MARKUP.closed)}`

type Action =
  | "press A"
  | "press B"
  | "Enter"
  | "focus opener A"
  | "focus field A"
  | "focus outside"
  | "openAll()"
  | "closeAll()"
  | "A closed by a script"
  | "server-controlled on"
  | "server-controlled off"
type Step = { send: string; way: Replacement } | { user: Action }

const label = (step: Step) =>
  "send" in step ? `${step.send} by ${step.way}` : step.user

const ACTIONS = (
  [
    "press A",
    "press B",
    "Enter",
    "focus opener A",
    "focus field A",
    "focus outside",
    "openAll()",
    "closeAll()",
    "A closed by a script",
    "server-controlled on",
    "server-controlled off",
  ] as Action[]
).map((user): Step => ({ user }))
const send = (way: Replacement, names = Object.keys(VERSIONS)) =>
  names.map((name): Step => ({ send: name, way }))

/*
 * Every version by Datastar. idiomorph and `outerHTML` carry the ones that
 * differ in what the component has to find again: `closed` takes `open` away,
 * `sorted` moves the records, and `first` is news.
 */
const STEPS: Step[] = [
  ...send("Datastar"),
  ...send("idiomorph", ["closed", "first", "sorted"]),
  ...send("outerHTML", ["closed", "first", "sorted"]),
  ...ACTIONS,
]
/** The paths a merged state can hide: what moves the memory, and no more. */
const SEQUENCE_STEPS: Step[] = [
  ...send("Datastar", ["closed", "first", "sorted", "without"]),
  ...send("outerHTML", ["closed"]),
  ...ACTIONS.filter((s) =>
    [
      "press A",
      "focus field A",
      "closeAll()",
      "A closed by a script",
      "server-controlled on",
    ].includes(label(s)),
  ),
]

/** What the page promises about a record: the server's last word, and now. */
type Record_ = { server: boolean; open: boolean }
type Context = {
  version: string
  controlled: boolean
  records: Record<string, Record_>
  /** Nothing but updates since the version was sent. */
  fresh: boolean
}
const INITIAL: Context = {
  version: "closed",
  controlled: false,
  records: {
    [A]: { server: false, open: false },
    [B]: { server: false, open: false },
  },
  fresh: true,
}
let current = INITIAL
let expected = INITIAL

const host = () => document.querySelector("lt-rows") as LtRows
const bodyOf = (key: string) =>
  document.getElementById(key) as HTMLTableSectionElement | null
const openerOf = (key: string) =>
  bodyOf(key)?.querySelector<HTMLDetailsElement>("details") ?? null
const summaryOf = (key: string) =>
  openerOf(key)?.querySelector<HTMLElement>("summary") ?? null
const contentOf = (key: string) =>
  bodyOf(key)?.querySelector<HTMLElement>(".lt-table__content") ?? null
const outside = () => document.getElementById(OUTSIDE_ID) as HTMLElement

/** The records with one's state changed. Under `server-controlled` there is no memory. */
function to(ctx: Context, key: string, open: boolean): Context {
  const { server: said } = ctx.records[key]
  return {
    ...ctx,
    fresh: false,
    records: {
      ...ctx.records,
      [key]: { server: ctx.controlled ? open : said, open },
    },
  }
}
const present = (ctx: Context) => VERSIONS[ctx.version].order

function expectAction(ctx: Context, action: Action): Context {
  const toggled = (key: string) =>
    present(ctx).includes(key) ? to(ctx, key, !ctx.records[key].open) : ctx
  switch (action) {
    case "press A":
      return toggled(A)
    case "press B":
      return toggled(B)
    case "Enter": {
      const key = KEYS.find((k) => summaryOf(k) === document.activeElement)
      return key ? toggled(key) : ctx
    }
    case "openAll()":
      return present(ctx).reduce((c, key) => to(c, key, true), ctx)
    case "closeAll()":
      return present(ctx).reduce((c, key) => to(c, key, false), ctx)
    case "A closed by a script": {
      if (!present(ctx).includes(A) || !ctx.records[A].open) return ctx
      // Closing what the server itself opened cannot be told from a morph
      // that takes `open`, so it counts as the server's word.
      const { server: said } = ctx.records[A]
      const next = to(ctx, A, false)
      return said
        ? {
            ...next,
            records: { ...next.records, [A]: { server: false, open: false } },
          }
        : next
    }
    case "server-controlled on":
      // What the reader did is forgotten, for the records that are there.
      return {
        ...ctx,
        controlled: true,
        fresh: false,
        records: Object.fromEntries(
          KEYS.map((key) => {
            const r = ctx.records[key]
            return [
              key,
              present(ctx).includes(key) ? { server: r.open, open: r.open } : r,
            ]
          }),
        ),
      }
    case "server-controlled off":
      return { ...ctx, controlled: false, fresh: false }
    default:
      return ctx
  }
}

function expectUpdate(ctx: Context, name: string): Context {
  const { order, open } = VERSIONS[name]
  return {
    ...ctx,
    version: name,
    fresh: true,
    records: Object.fromEntries(
      KEYS.map((key) => {
        const r = ctx.records[key]
        if (!order.includes(key)) return [key, r]
        const word = open.includes(key)
        return [
          key,
          {
            server: word,
            open: ctx.controlled || word !== r.server ? word : r.open,
          },
        ]
      }),
    ),
  }
}

/** Whether the step can take the focus, which a browser does at its next frame. */
let frames = false

async function apply(step: Step): Promise<void> {
  if ("send" in step) {
    frames = true
    expected = expectUpdate(current, step.send)
    replace(step.way, TABLE_ID, MARKUP[step.send])
    return
  }
  expected = expectAction(current, step.user)
  frames = !step.user.startsWith("focus")
  switch (step.user) {
    case "press A":
    case "press B": {
      const summary = summaryOf(step.user === "press A" ? A : B)
      if (summary) await userEvent.click(summary)
      break
    }
    case "Enter":
      // Only on an opener: elsewhere it is not this table's key.
      if (KEYS.some((k) => summaryOf(k) === document.activeElement))
        await userEvent.keyboard("{Enter}")
      break
    case "focus opener A":
      summaryOf(A)?.focus()
      break
    case "focus field A":
      // A reader can only move into a record that is open.
      if (openerOf(A)?.open) document.getElementById(field(A))?.focus()
      break
    case "focus outside":
      outside().focus()
      break
    case "openAll()":
      host().openAll()
      break
    case "closeAll()":
      host().closeAll()
      break
    case "A closed by a script": {
      const opener = openerOf(A)
      if (opener) opener.open = false
      break
    }
    case "server-controlled on":
      host().setAttribute("server-controlled", "")
      break
    case "server-controlled off":
      host().removeAttribute("server-controlled")
      break
  }
}

let core: AccessibilityCore

type Place = { key: string; part: "opener" | "field" } | "outside" | "nowhere"
type Snapshot = {
  tree: AxNode[]
  order: string[]
  open: string[]
  shown: string[]
  place: Place
  active: Element | null
  markup: string
}

function place(): Place {
  const active = document.activeElement
  if (active === outside()) return "outside"
  for (const key of KEYS) {
    if (active === summaryOf(key)) return { key, part: "opener" }
    if (active?.id === field(key)) return { key, part: "field" }
  }
  return "nowhere"
}

function snapshot(): Snapshot {
  const order = [...host().querySelectorAll("tbody")].map((b) => b.id)
  return {
    tree: core.tree(renderedMarkup()),
    order,
    open: order.filter((key) => openerOf(key)?.open),
    shown: order.filter(
      (key) => (contentOf(key)?.getBoundingClientRect().height ?? 0) > 10,
    ),
    place: place(),
    active: document.activeElement,
    markup: canonical(host()),
  }
}

/** How often each invariant actually had something to check. */
const seen = {
  open: 0,
  kept: 0,
  news: 0,
  controlled: 0,
  tree: 0,
  closedFocus: 0,
  updateFocus: 0,
  leftAlone: 0,
  ids: 0,
  stable: 0,
}

const SENT_IDS = new Set([
  ...KEYS,
  ...KEYS.map(field),
  TABLE_ID,
  OUTSIDE_ID,
  "lt-test-surface",
])
const say = (p: Place) =>
  typeof p === "string" ? p : `the ${p.part} of ${p.key}`

function violations(
  before: Snapshot,
  after: Snapshot,
  step: Step,
  was: Context,
  now: Context,
): string[] {
  const problems: string[] = []
  const order = present(now)
  const wanted = order.filter((key) => now.records[key].open)

  seen.open++
  if (after.order.join() !== order.join())
    problems.push(`the records are ${after.order}, not ${order}`)
  if (after.open.join() !== wanted.join())
    problems.push(`open is [${after.open}], not [${wanted}]`)
  if (after.shown.join() !== wanted.join())
    problems.push(`the content is shown for [${after.shown}], not [${wanted}]`)

  if ("send" in step)
    for (const key of order) {
      const word = VERSIONS[step.send].open.includes(key)
      if (was.controlled) seen.controlled++
      else if (word !== was.records[key].server) seen.news++
      else if (word !== was.records[key].open) seen.kept++
    }

  // A closed record is one row to a screen reader, and its field is not there.
  seen.tree++
  for (const key of order) {
    const there = after.tree.some((n) => n.name === `Note ${key}`)
    if (there !== wanted.includes(key))
      problems.push(
        `the screen reader is ${there ? "" : "not "}given the field in ${key}, which is ${wanted.includes(key) ? "open" : "closed"}`,
      )
  }
  const rows = after.tree.filter((n) => n.role === "row").length
  if (rows !== 1 + order.length + wanted.length)
    problems.push(
      `the screen reader counts ${rows} rows, not ${1 + order.length + wanted.length}`,
    )

  /*
   * The focus. A reader in a record that is still there is put back where they
   * were, also when the nodes are new, or on the opener when the record
   * closed around the field. One who is somewhere else is left alone.
   */
  if (after.active && !after.active.checkVisibility())
    problems.push("the focus is on something the reader cannot see")
  const closes =
    "send" in step ||
    step.user === "closeAll()" ||
    step.user === "A closed by a script" ||
    step.user === "openAll()" ||
    step.user.startsWith("server-controlled")
  if (closes) {
    const p = before.place
    if (typeof p === "string") {
      seen.leftAlone++
      if (say(after.place) !== p)
        problems.push(`the focus went from ${p} to ${say(after.place)}`)
    } else if (order.includes(p.key)) {
      const want: Place =
        p.part === "field" && !now.records[p.key].open
          ? { key: p.key, part: "opener" }
          : p
      if (want.part === p.part) seen.updateFocus++
      else seen.closedFocus++
      if (say(after.place) !== say(want))
        problems.push(
          `the focus went from ${say(p)} to ${say(after.place)}, not ${say(want)}`,
        )
    }
  }

  // The component writes no id: a morph replaces an element with one the
  // server did not send.
  seen.ids++
  for (const el of document.querySelectorAll("#lt-test-surface [id]"))
    if (!SENT_IDS.has(el.id))
      problems.push(
        `a <${el.localName}> has the id "${el.id}", which no server sent`,
      )

  // The same version sent again changes nothing.
  if ("send" in step && was.fresh && was.version === step.send) {
    seen.stable++
    if (after.markup !== before.markup)
      problems.push(
        `the same version sent again changed the markup from ${before.markup} to ${after.markup}`,
      )
  }
  return problems
}

const model: Model<Step, Snapshot, Context> = {
  recipe: RECIPE,
  steps: STEPS,
  apply,
  label,
  snapshot,
  initial: INITIAL,
  next: () => {
    current = expected
    return current
  },
  // What the page does not show: the server's last word about each record,
  // and the state of one that is away.
  contextKey: (c) => JSON.stringify([c.records, c.controlled]),
  violations,
  seen,
  // `toggle` is a task of its own, and the focus a browser takes from what
  // was hidden is gone at the next frame: the component looks once more then.
  settle: async () => {
    await settle()
    await settle()
    if (!frames) return
    await new Promise((done) => requestAnimationFrame(() => setTimeout(done)))
    await settle()
  },
  reset: () => {
    current = INITIAL
    frames = false
  },
}

describe("lt-rows, every sequence of updates and user actions", () => {
  beforeAll(async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {})
    defineLtRows()
    core = accessibilityCore(await (await fetch(coreUrl)).arrayBuffer())
  })

  // Each search counts for itself, so neither leans on the other's checks.
  const fresh = () => {
    for (const k of Object.keys(seen)) seen[k as keyof typeof seen] = 0
  }

  it("keeps what is open, what the screen reader is given, the focus and the ids in every state to depth 3", async () => {
    fresh()
    const run = await exploreStates(model, 3)
    expect(run.found.slice(0, 10)).toEqual([])
    expect(run.states).toBeGreaterThan(STEPS.length)
    expect(unchecked(seen)).toEqual([])
  }, 600_000)

  /*
   * Every sequence, without merging states: what the component remembers is
   * in marks the state key sees, and in a map it does not. In Chromium only.
   */
  it.runIf(server.browser === "chromium")(
    "keeps the same invariants on every sequence to depth 3",
    async () => {
      fresh()
      const run = await exploreSequences(model, 3, SEQUENCE_STEPS)
      expect(run.found.slice(0, 10)).toEqual([])
      expect(run.ran).toBe(SEQUENCE_STEPS.length ** 3)
      expect(unchecked(seen)).toEqual([])
    },
    600_000,
  )
})
