import {
  defineElement,
  HostElement,
  isServerControlled,
  markWritten,
  SERVER_CONTROLLED,
  setAttr,
  setFlag,
  stillMarked,
  warnAboutMarkup,
  watcher,
} from "../../host-element.js"

export const LT_ROWS_TAG = "lt-rows" as const

/**
 * The parts the component finds, as selectors relative to the element. The
 * component finds the parts with these, and the manifest describes them for
 * whoever assembles the markup by hand, so the two cannot say different things.
 */
export const LT_ROWS_PARTS = {
  table: "table",
  opener: ".lt-table__opener",
  content: ".lt-table__content",
} as const

/**
 * What was last said about a record. `reader` is there only while the reader,
 * or the app, has it otherwise than the server.
 */
type Said = { server: boolean; reader?: boolean }

/** The element that had focus in a record, and how to find it again. */
type Held = { element: HTMLElement; record: string | Element; id: string }

/**
 * The address a record has been opened for. It is the page's and not the
 * element's: a region written again has a new `<lt-rows>` in it, and that one
 * must not open what the reader has closed and scroll the page to it.
 */
let answered = ""

/**
 * Keeps the rows a reader has opened open when the server writes the table
 * again.
 *
 * The rows open without it. The opener is a `<details>`, so the browser has
 * the keys and the state, and the stylesheet shows the rest of the record from
 * that. What a stylesheet cannot do is what this does:
 *
 * - A record the reader opened stays open through a morph, and through
 *   `innerHTML`, found again by the id on its `<tbody>`.
 * - Focus in a record is not lost when its nodes are replaced, or when it
 *   closes around it.
 * - Find in page, a link to something in a closed record, and a form that
 *   stops on a field in one, open the record.
 *
 * The reader decides what is open until the server says something new: the
 * same word as last time, sent again, is not news. With `server-controlled`
 * the server's `open` decides every time, as in the other web components.
 *
 * The server's word is told from the rest by the mark `markWritten()` leaves
 * on the `<details>` while it is otherwise than the server sent it. An update
 * from the server removes the mark, or the element with it. A script that
 * closes a record the reader opened leaves the mark, so that is the app's
 * word, and it counts as the reader's.
 *
 * It creates no nodes and no ids, and answers for its own table alone. A table
 * in the content has an `<lt-rows>` of its own, or none.
 *
 * ```html
 * <lt-rows>
 *   <table class="lt-table">
 *     <tbody id="LR-2079-0112">
 *       <tr>
 *         <th scope="rowgroup">
 *           <details class="lt-table__opener"><summary>LR-2079-0112</summary></details>
 *         </th>
 *         <td>4 March</td>
 *       </tr>
 *       <tr><td colspan="2"><div class="lt-table__content">…</div></td></tr>
 *     </tbody>
 *   </table>
 * </lt-rows>
 * ```
 */
export class LtRows extends HostElement {
  static observedAttributes = [SERVER_CONTROLLED] as const

  private readonly said = new Map<string | Element, Said>()
  private held: Held | null = null
  /** The table the closed content is marked in, to clean up when it leaves. */
  private marked: HTMLTableElement | null = null
  /**
   * The opener a click landed in. The browser toggles the `<details>` after
   * the listeners have run, in a task of its own in WebKit, so the change that
   * follows the click is recognised when it arrives, and is the reader's.
   */
  private pressed: Element | null = null
  private pressedTimer: ReturnType<typeof setTimeout> | undefined
  /**
   * The reader is pressing a button or Enter, which is how a form is sent. The
   * first field the browser stops on is the one that is shown.
   */
  private sending = false
  /** Whether the last round put back an `open` an update had removed. */
  private repaired = false
  /**
   * The content the browser is revealing after `beforematch`.
   *
   * The browser removes `hidden` itself after the event, and then goes on to
   * what is around the table, such as a closed `<details>` or a tab's panel.
   * But only while the content still has `hidden="until-found"` when the
   * event is done, and the listeners and the observer have run by then.
   * Chromium and WebKit stopped when the component had removed it, and the
   * record opened inside something that stayed closed. So the content's
   * `hidden` is left to the browser until the next task, as in `<lt-tabs>`.
   */
  private revealing: Element | undefined

  private readonly watch = watcher(
    (records) => {
      // What happens inside the content is the content's: an update in it, a
      // table with records of its own. With hundreds of records a round for
      // every key typed in a field there was felt.
      const ours = records.some(({ target, type }) => {
        const content =
          target instanceof Element
            ? target.closest(LT_ROWS_PARTS.content)
            : null
        if (!content || !this.contains(content)) return true
        return type === "attributes" && target === content
      })
      if (!ours) {
        // Focus that was in what the app replaced is the app's to place. An
        // update later must not bring the reader back here.
        if (this.held && !this.held.element.isConnected) this.held = null
        return
      }
      this.repaired = false
      this.sync()
      this.restoreFocus(records)
      if (this.repaired && this.held) this.checkFocusLater()
      else this.repaired = false
    },
    {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["open", "name", "hidden", "aria-hidden", "class", "id"],
    },
  )
  /** Where `invalid` is heard: it does not leave a shadow root. */
  private heardIn: Document | ShadowRoot | undefined

  connectedCallback(): void {
    this.addEventListener("click", this.handleClick, true)
    this.addEventListener("focusin", this.handleFocusIn)
    this.addEventListener("focusout", this.handleFocusOut)
    this.addEventListener("beforematch", this.handleMatch)
    window.addEventListener("click", this.handleSend, true)
    window.addEventListener("keydown", this.handleSend, true)
    window.addEventListener("click", this.handleClickDone)
    window.addEventListener("hashchange", this.handleHash)
    this.heardIn = this.root()
    this.heardIn.addEventListener("invalid", this.handleInvalid, true)
    this.watch.start(this)
    this.sync()
  }

  disconnectedCallback(): void {
    this.removeEventListener("click", this.handleClick, true)
    this.removeEventListener("focusin", this.handleFocusIn)
    this.removeEventListener("focusout", this.handleFocusOut)
    this.removeEventListener("beforematch", this.handleMatch)
    window.removeEventListener("click", this.handleSend, true)
    window.removeEventListener("keydown", this.handleSend, true)
    window.removeEventListener("click", this.handleClickDone)
    window.removeEventListener("hashchange", this.handleHash)
    this.heardIn?.removeEventListener("invalid", this.handleInvalid, true)
    this.watch.stop()
    clearTimeout(this.pressedTimer)
    this.revealing = undefined
    this.held = null
    this.pressed = null
    this.sending = false
  }

  attributeChangedCallback(): void {
    if (this.isConnected) this.sync()
  }

  /** Opens every record in the table. */
  openAll(): void {
    this.say(this.records(), true)
  }

  /** Closes every record in the table. Focus in one goes to its opener. */
  closeAll(): void {
    this.say(this.records(), false)
  }

  /* The parts. Each step stays in this element's own table. */

  private table(): HTMLTableElement | null {
    const table = this.querySelector<HTMLTableElement>(LT_ROWS_PARTS.table)
    return table?.closest(this.localName) === this ? table : null
  }

  /** The bodies with an opener in their first row. */
  private records(): HTMLTableSectionElement[] {
    const table = this.table()
    return table ? [...table.tBodies].filter((body) => this.opener(body)) : []
  }

  private opener(body: HTMLTableSectionElement): HTMLDetailsElement | null {
    for (const cell of body.rows[0]?.cells ?? [])
      for (const child of cell.children)
        if (
          child.matches(LT_ROWS_PARTS.opener) &&
          child instanceof HTMLDetailsElement
        )
          return child
    return null
  }

  private content(body: HTMLTableSectionElement): HTMLElement | null {
    for (const row of body.rows)
      for (const cell of row.cells)
        for (const child of cell.children)
          if (
            child.matches(LT_ROWS_PARTS.content) &&
            child instanceof HTMLElement
          )
            return child
    return null
  }

  /**
   * The record a node is in. A node in a table in the content is in this
   * table's record too, so the nearest `<tbody>` is not the answer.
   */
  private recordOf(node: EventTarget | null): HTMLTableSectionElement | null {
    const table = this.table()
    let element = node instanceof Element ? node : null
    while (element && element !== table) {
      if (
        element instanceof HTMLTableSectionElement &&
        element.localName === "tbody" &&
        element.parentElement === table
      )
        return element
      element = element.parentElement
    }
    return null
  }

  /** The document, or the shadow root the element is in. */
  private root(): Document | ShadowRoot {
    const root = this.getRootNode()
    return root instanceof ShadowRoot ? root : document
  }

  private keyOf(body: HTMLTableSectionElement): string | Element {
    return body.id || body
  }

  /** Brings the markup in step. Writes only what differs. */
  private sync(): void {
    const table = this.table()
    if (this.marked && this.marked !== table) this.unmark(this.marked)
    this.marked = table
    if (!table)
      warnAboutMarkup(
        this,
        "found no <table>. It goes around one table, and keeps the rows the " +
          "reader has opened open when the server writes the table again.",
        () => this.table() === null,
        { silentWhenEmpty: true },
      )

    const decides = isServerControlled(this)
    const records = this.records()
    // Read first, all of them: in a group with a `name`, putting one back open
    // makes the browser close another.
    const found = records.flatMap((body) => {
      const opener = this.opener(body)
      return opener
        ? [{ body, opener, open: opener.open, key: this.keyOf(body) }]
        : []
    })
    const wanted = found.map(({ opener, open, key }) => {
      const said = this.said.get(key)
      if (decides || !said) {
        this.said.set(key, { server: open })
        return open
      }
      const theReaders =
        this.pressed === opener && open !== (said.reader ?? said.server)
      if (theReaders) this.pressed = null
      if (said.reader === undefined) {
        // Nobody had it otherwise than the server, so there is no mark to ask.
        // A change is the server's, unless the reader made it, or opened
        // another in the same group, and the browser closed this one.
        if (open !== said.server) {
          if (theReaders || this.closedByAnother(opener, records))
            said.reader = open
          else said.server = open
        }
        return open
      }
      // The mark is still there, so no update has been: the reader or the app
      // has it as the server sent it again.
      if (stillMarked(opener, "open")) {
        if (open !== said.reader) delete said.reader
        return open
      }
      // An update. Its old word again is not news, and what the reader had
      // comes back. A new word is the one the reader had already: from here on
      // the two agree, and the next change is news too.
      if (open === said.server) return said.reader
      this.said.set(key, { server: open })
      return open
    })
    for (const [at, { body, opener, open, key }] of found.entries()) {
      const should = wanted[at]
      if (should !== open) {
        setFlag(opener, "open", should)
        this.repaired = true
      }
      markWritten(opener, "open", this.said.get(key)?.reader !== undefined)
      this.mark(body, should)
    }
    // A record that is away for a while, behind a search or a "Loading", is
    // found again by its id when it comes back.
    for (const key of this.said.keys())
      if (key instanceof Element && !found.some((f) => f.key === key))
        this.said.delete(key)

    if (records.some((body) => !body.id))
      warnAboutMarkup(
        this,
        "a <tbody> that opens has no id, so a record cannot be found again " +
          "after an update: it closes, or another one is open in its place. " +
          "Write an id on it in the template, made from the data, such as " +
          'id="LR-2079-0112".',
        () => this.records().some((body) => !body.id),
      )
    this.followAddress()
  }

  /**
   * Whether the reader opened another record with the same `name`, which is why
   * the browser closed this one. Only one `<details>` in a group is open at a
   * time. When the server opened the other, it is the server that closed this.
   */
  private closedByAnother(
    opener: HTMLDetailsElement,
    records: HTMLTableSectionElement[],
  ): boolean {
    const name = opener.getAttribute("name")
    if (!name || opener.open) return false
    return records.some((body) => {
      const other = this.opener(body)
      return (
        other !== opener &&
        other?.open &&
        other.getAttribute("name") === name &&
        (this.pressed === other || this.said.get(this.keyOf(body))?.reader)
      )
    })
  }

  /**
   * Closed content is marked so find in page reaches it. Its row then has no
   * height, and is kept out of the accessibility tree and the count of rows.
   * In a browser without `until-found` the stylesheet hides the row instead.
   */
  private mark(body: HTMLTableSectionElement, open: boolean): void {
    const content = this.content(body)
    const row = content?.closest("tr")
    if (!content || !row || !("onbeforematch" in document.body)) return
    if (!(open && content === this.revealing))
      setAttr(content, "hidden", open ? null : "until-found")
    setAttr(row, "aria-hidden", open ? null : "true")
  }

  /** A table moved out from here opens by itself again. */
  private unmark(table: HTMLTableElement): void {
    if (this.contains(table)) return
    for (const body of table.tBodies)
      if (this.opener(body)) this.mark(body, true)
  }

  /** The app's or the reader's word about some records, written at once. */
  private say(records: HTMLTableSectionElement[], open: boolean): void {
    const active = this.root().activeElement
    const decides = isServerControlled(this)
    let inside: HTMLTableSectionElement | undefined
    for (const body of records) {
      const opener = this.opener(body)
      if (!opener) continue
      const key = this.keyOf(body)
      const server = this.said.get(key)?.server ?? opener.open
      const otherwise = !decides && open !== server
      this.said.set(key, otherwise ? { server, reader: open } : { server })
      if (!open && this.content(body)?.contains(active)) inside = body
      setFlag(opener, "open", open)
      markWritten(opener, "open", otherwise)
      this.mark(body, open)
    }
    if (inside) this.focusOpener(inside)
  }

  private focusOpener(body: HTMLTableSectionElement): void {
    this.opener(body)
      ?.querySelector<HTMLElement>(":scope > summary")
      ?.focus({ preventScroll: true })
  }

  private handleClick = (event: Event): void => {
    const body = this.recordOf(event.target)
    const opener = body && this.opener(body)
    if (!opener?.contains(event.target as Node)) return
    this.pressed = opener
    // Nothing came of it: the click was on a link in the summary. An update
    // later is then not the reader's word.
    clearTimeout(this.pressedTimer)
    this.pressedTimer = setTimeout(() => {
      this.pressed = null
    }, 1000)
  }

  /** At the window, after everyone who could have stopped the click. */
  private handleClickDone = (event: Event): void => {
    if (event.defaultPrevented) {
      this.pressed = null
      return
    }
    // A link to where the page already is sends no `hashchange`.
    const link = (event.composedPath()[0] as Element | undefined)?.closest?.(
      "a[href]",
    )
    if (
      link instanceof HTMLAnchorElement &&
      link.hash &&
      link.href === location.href
    )
      this.handleHash()
  }

  /** Find in page reached the content of a closed record. */
  private handleMatch = (event: Event): void => {
    const body = this.recordOf(event.target)
    const content = body && this.content(body)
    if (!body || !content?.contains(event.target as Node)) return
    // After an event from a script, the browser reveals nothing.
    if (event.isTrusted) this.revealing = content
    this.say([body], true)
    if (event.isTrusted)
      setTimeout(() => {
        if (this.revealing !== content) return
        this.revealing = undefined
        if (this.isConnected) this.sync()
      })
  }

  /**
   * The reader pressed a button, or Enter: what comes of it in this turn can be
   * a form that stops on a field. `checkValidity()`, which an app calls while
   * the reader types, sends the same `invalid`, and must not open anything.
   */
  private handleSend = (event: Event): void => {
    const target = event.composedPath()[0]
    const sends =
      event instanceof KeyboardEvent
        ? event.key === "Enter"
        : target instanceof Element &&
          target.closest("button, input[type='submit'], input[type='image']")
    if (!sends) return
    this.sending = true
    setTimeout(() => {
      this.sending = false
    })
  }

  private handleInvalid = (event: Event): void => {
    if (!this.sending) return
    // The browser goes to the first field that is wrong, wherever it is. The
    // others wait their turn.
    this.sending = false
    const field = event.target as HTMLElement
    const body = this.recordOf(field)
    if (!body || this.opener(body)?.open !== false) return
    if (!this.content(body)?.contains(field)) return
    this.say([body], true)
    // WebKit has decided by now that the field cannot get focus. Only when the
    // browser was going to say so itself: an app that prevents the event does
    // its own.
    setTimeout(() => {
      if (!event.defaultPrevented && this.root().activeElement !== field)
        field.focus()
    })
  }

  private handleHash = (): void => {
    answered = ""
    this.followAddress()
  }

  /**
   * A link to a record, or to something in one, opens it. Once for each
   * address: the reader can close it again, also when the table is written
   * anew. A table that is filled in after the page has loaded is looked
   * through when it comes.
   */
  private followAddress(): void {
    const { hash } = location
    if (!hash || answered === hash) return
    let id = hash.slice(1)
    try {
      id = decodeURIComponent(id)
    } catch {
      // A `%` that is no escape, as `#100%`. The browser looks for it as is.
    }
    const target = this.root().getElementById(id)
    const body = this.recordOf(target)
    if (!target || !body || !this.opener(body)) return
    if (body !== target && !this.content(body)?.contains(target)) return
    answered = hash
    if (this.opener(body)?.open) return
    this.say([body], true)
    target.scrollIntoView({ block: "nearest" })
  }

  /* Focus through an update. */

  private handleFocusIn = (event: Event): void => {
    const body = this.recordOf(event.target)
    const element = event.target as HTMLElement
    this.held = body && { element, record: this.keyOf(body), id: element.id }
  }

  private handleFocusOut = (event: Event): void => {
    if ((event as FocusEvent).relatedTarget) {
      this.held = null
      return
    }
    // The reader pressed where nothing takes the focus, or an update took the
    // element away, or hid it, or the window lost focus. Chromium says so
    // before the element is gone, so it is looked at afterwards: if it is still
    // there and seen, the reader left it.
    const { held } = this
    setTimeout(() => {
      if (
        held &&
        this.held === held &&
        !this.repaired &&
        document.hasFocus() &&
        this.root().activeElement !== held.element &&
        held.element.isConnected &&
        held.element.checkVisibility()
      )
        this.held = null
    })
  }

  private restoreFocus(records: MutationRecord[]): void {
    const { held } = this
    if (!held) return
    const seen = held.element.isConnected && held.element.checkVisibility()
    if (seen) {
      // A record that moved is taken out and put in again in a browser without
      // `moveBefore()`, and the focus does not follow. A morph gives it back to
      // an element with an id, and the opener has none.
      const moved = records.some(({ addedNodes }) =>
        [...addedNodes].some((node) => node.contains(held.element)),
      )
      if (moved && document.activeElement === document.body)
        held.element.focus({ preventScroll: true })
      return
    }
    // A field that was hidden has the focus for a while yet.
    const active = this.root().activeElement
    const nowhere = document.activeElement === document.body
    if (!nowhere && active && active !== held.element) return
    if (!nowhere && !active) return
    this.held = null
    const same = held.id ? this.root().getElementById(held.id) : null
    if (same && this.contains(same) && same.checkVisibility()) {
      same.focus({ preventScroll: true })
      return
    }
    const body = this.records().find((r) => this.keyOf(r) === held.record)
    if (body) this.focusOpener(body)
  }

  /**
   * WebKit takes the focus from a field that was hidden for the moment an
   * update had removed `open`, and does it after the record is open again. So
   * it is looked at once more. A reader who has pressed somewhere else in the
   * meantime is left alone.
   */
  private checkFocusLater(): void {
    const { held } = this
    if (!held) return
    let elsewhere = false
    const press = () => {
      elsewhere = true
    }
    window.addEventListener("pointerdown", press, true)
    requestAnimationFrame(() =>
      setTimeout(() => {
        window.removeEventListener("pointerdown", press, true)
        this.repaired = false
        if (elsewhere || this.held !== held) return
        if (document.activeElement !== document.body) return
        if (held.element.isConnected)
          held.element.focus({ preventScroll: true })
      }),
    )
  }
}

export function defineLtRows(tagName: string = LT_ROWS_TAG): void {
  defineElement(tagName, LtRows)
}
