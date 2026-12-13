import {
  addClass,
  defineElement,
  documentOf,
  HostElement,
  hasName,
  nameFromHeading,
  nobodyActed,
  ownership,
  setAttr,
  setFlag,
  warnAboutMarkup,
  watcher,
} from "../../host-element.js"
import {
  ERROR_SUMMARY_CLASS,
  ERROR_SUMMARY_TITLE_CLASS,
} from "./error-summary.js"
export const LT_ERROR_SUMMARY_TAG = "lt-error-summary" as const

/**
 * The parts the error summary looks for, as selectors relative to the
 * element. The component finds its parts with these, and the manifest
 * describes them for whoever assembles the markup by hand, so the two cannot
 * say different things.
 */
export const LT_ERROR_SUMMARY_PARTS = {
  title: "h1, h2, h3, h4, h5, h6",
  link: "li a[href^='#']",
} as const

/**
 * Takes the user from an error in the summary to the field that failed.
 *
 * The server writes the content: the heading and the list of links. When the
 * markup is written with a builder function, `lt.errorSummary()` also writes
 * the class, `role="alert"` and `tabindex="-1"` on the box, and the component
 * leaves them alone. When the markup comes from a template without one, the
 * component fills in those three and the class on the
 * heading, and sets them back when a patch removes them. Either way, a box
 * without a name gets `aria-labelledby` pointing at its heading. The component
 * creates no nodes: it used to, and then the heading disappeared on the
 * first morph in Datastar and never came back.
 *
 * What is left are two things the browser does not do by itself:
 *
 * 1. Focus moves to the box when it becomes visible, so someone listening to
 *    the page learns that the submission stopped.
 * 2. Focus goes to the control itself when a link is followed. A plain anchor
 *    link only gives focus to a target that can take it; if it points to a
 *    label or a heading, `document.activeElement` becomes `<body>`, and the
 *    screen reader is not told where the user is. Tab continues from the
 *    target either way.
 *
 * ```html
 * <lt-error-summary>
 *   <h2>The form has two errors</h2>
 *   <ul class="lt-list">
 *     <li><a href="#fixer">Enter the fixer's address with an @</a></li>
 *   </ul>
 * </lt-error-summary>
 * ```
 */

/** Decodes a fragment, and returns it untouched if it is not valid. */
function decodeFragment(fragment: string): string {
  try {
    return decodeURIComponent(fragment)
  } catch {
    return fragment
  }
}

export class LtErrorSummary extends HostElement {
  static observedAttributes = ["data-autofocus", "hidden"] as const

  private hasFocused = false
  /**
   * Whether the box was in the page when the component was defined: the
   * page arrived with it, and the script came later. The user may then be in
   * a field already, and the first attempt takes the focus only while nobody
   * has acted, see `nobodyActed()`. Until the box is hidden again.
   *
   * Not `isConnected` in the constructor: a box an update puts in with
   * `innerHTML` or `outerHTML` is also made as it is connected, and is a new
   * message, which takes the focus as before.
   */
  private arrived = defining
  /** The parent the box was put in, to know the box that takes its place. */
  private placedIn: Node | null = null
  /**
   * Whether the component has tried to move focus since the box last became
   * visible.
   *
   * The first attempt happens wherever focus is: a new submission has
   * failed, and that is the message. If it did not land, because the box was
   * in a hidden panel, the component tries again on the next change to the
   * list, but only when nobody is in a field. Without that distinction the
   * retry pulled focus out of the field the user was correcting, as soon as
   * live validation patched the list.
   */
  private focusAttempted = false
  /** Where focus was when `hidden` first changed in this turn, until the deferred round has run. */
  private focusBefore: Element | null | undefined
  /** Whether the deferred round of this turn is waiting to run. */
  private roundPending = false
  /**
   * The `aria-labelledby` the component wrote on the box, through
   * `nameFromHeading()`.
   */
  private readonly own = ownership(this)
  /**
   * An id only matters on the heading, which the name points at, and a name
   * only on the box. The same attributes on a link or a field inside the box
   * are not ours to follow.
   */
  private readonly watch = watcher(
    (records) => {
      const relevant = records.some((r) => {
        if (r.attributeName === "id")
          return (r.target as Element).matches(LT_ERROR_SUMMARY_PARTS.title)
        if (
          r.attributeName === "aria-label" ||
          r.attributeName === "aria-labelledby"
        )
          return r.target === this
        return true
      })
      if (relevant) this.sync()
    },
    {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [
        "class",
        "role",
        "tabindex",
        "aria-labelledby",
        "aria-label",
        "id",
      ],
    },
  )

  connectedCallback(): void {
    // One listener on the host, not one per link. The set of links was only
    // emptied on disconnect, so every link a patch replaced stayed in
    // memory.
    this.addEventListener("click", this.handleLinkClick)
    trackFocus(documentOf(this))
    this.carryOn()
    this.placedIn = this.parentNode
    boxes.add(this)
    // The errors come and go while the user corrects them, and `slotchange`
    // does not fire in plain DOM. The attributes are the ones the component
    // fills in itself, so a patch that removes them gets them back. Every
    // write compares first, or the observer would trigger itself.
    this.watch.start(this)
    this.sync()
  }

  attributeChangedCallback(): void {
    /*
     * The server can send the box hidden and later only remove `hidden` on
     * the same node. Without this, a summary that just became visible never
     * gets focus, and that is the whole reason the component exists.
     *
     * A microtask later, not now. A morph sets `hidden` in its attribute
     * pass, before it updates the children; focus moved then made the box
     * the focused element, and idiomorph with `ignoreActiveValue` leaves the
     * children of the focused element as they were, so the new errors never
     * arrived. Found by the code review of PR 240.
     */
    // Where focus was when the box was shown. React gives it back there
    // after the commit, and the box takes it anyway; a script that moves it
    // somewhere else in the same turn has decided, and the box leaves it.
    this.focusBefore ??= documentOf(this).activeElement
    // Hidden: let go of focus now, in the morph's attribute pass, so the
    // morph still updates the content (see `sync()`).
    //
    //
    // And that submission is over. Without this reset the box only took
    // focus the first time: the pattern in a Datastar app is that the list
    // keeps the same links throughout and only `hidden` is toggled, so "have
    // I moved focus here before" does not answer whether this is a new
    // submission. It is noted now and not in the deferred round: a script
    // that sets `hidden` and removes it again in the same turn, as the
    // recipe for a form that fails again does, and two patches in one
    // response, have shown the box again before that round runs, and it
    // never saw the box hidden. Focus then stayed where the user had put
    // it, or was dropped to the page when it was still in the box.
    if (this.hidden) {
      this.blurInside()
      this.hasFocused = false
      this.focusAttempted = false
      this.arrived = false
    }
    // One round for a turn, however many times `hidden` changed in it. With
    // a round for each change the first one forgot where focus had been,
    // and the next took focus from the field a script had just moved it to.
    if (this.roundPending) return
    this.roundPending = true
    queueMicrotask(() => {
      this.roundPending = false
      if (this.isConnected) this.sync()
      this.focusBefore = undefined
    })
  }

  /** Takes focus off the box, or off a link in it. */
  private blurInside(): void {
    const focused = (this.getRootNode() as Document | ShadowRoot).activeElement
    if (focused instanceof HTMLElement && this.contains(focused)) focused.blur()
  }

  disconnectedCallback(): void {
    this.watch.stop()
    this.removeEventListener("click", this.handleLinkClick)
    boxes.delete(this)
    const { id } = this
    if (this.hidden || !id) return
    departed.set(id, {
      parent: this.placedIn,
      hasFocused: this.hasFocused,
      focusAttempted: this.focusAttempted,
    })
    queueMicrotask(() => departed.delete(id))
  }

  /**
   * A shown box that takes the place of a shown box with the same id, in the
   * same parent and the same turn, carries on where that one was.
   *
   * The server sends the shown box again while the user corrects a field,
   * as live validation does, and the page says a change in the list does
   * not move the focus. A morph keeps the box, but htmx's `outerHTML` and
   * an out-of-band swap make a new one, which took the focus as for a new
   * submission. The new box is connected before the old one is told it has
   * left, also by a plain `outerHTML`, which has taken it out already; a
   * box that left in an earlier step of the same turn is remembered too. A
   * hidden box that is replaced by a shown one is a new message, as before.
   */
  private carryOn(): void {
    const { id } = this
    if (this.hidden || !id) return
    const parent = this.parentNode
    // Where the other box was put, not where it is: a plain `outerHTML`
    // has taken it out before this one is connected, and before it is told.
    const twin = [...boxes].find(
      (box) =>
        box !== this && box.id === id && !box.hidden && box.placedIn === parent,
    )
    const left = departed.get(id)
    const was: Carried | undefined = twin
      ? { hasFocused: twin.hasFocused, focusAttempted: twin.focusAttempted }
      : left?.parent === parent
        ? left
        : undefined
    if (!was) return
    this.hasFocused = was.hasFocused
    this.focusAttempted = was.focusAttempted
    this.arrived = false
  }

  /**
   * Whether the box takes focus when it becomes visible. Default: yes.
   *
   * The attribute is called `data-autofocus` and not `autofocus`, even
   * though the latter reads better. `autofocus` is a boolean property on
   * `HTMLElement`, and React 19 sets properties rather than attributes on web
   * components. `autofocus="false"` then became `el.autofocus = "false"`,
   * which is true, while the attribute never reached the markup, and the
   * opt-out did not work. `data-*` is passed on as an attribute in every
   * React version.
   */
  private get shouldFocus(): boolean {
    return this.dataset.autofocus !== "false"
  }

  /**
   * Fills in what a template without a builder function did not write. Only what is
   * missing: a role the server chose stays, and so does a `tabindex`.
   */
  private wire(): void {
    addClass(this, ERROR_SUMMARY_CLASS)
    if (!this.hasAttribute("role")) setAttr(this, "role", "alert")
    // Without `tabindex`, `focus()` does nothing, and the whole reason for
    // the component silently disappears.
    if (!this.hasAttribute("tabindex")) setAttr(this, "tabindex", "-1")

    const title = this.querySelector(LT_ERROR_SUMMARY_PARTS.title)
    if (title) addClass(title, ERROR_SUMMARY_TITLE_CLASS)

    /*
     * The box takes focus, so it needs a name: without one a screen reader
     * says only "alert" when the focus lands, and the heading is what says
     * how many errors there are. The template writes the heading's id and
     * the box's `aria-labelledby`, as it writes `for` and `id` on a field;
     * `lt.errorSummary({ id })` writes both. The component never writes an
     * id: Datastar and idiomorph replace an element whose id the server did
     * not send, so an id from the component gave the heading a new one on
     * every patch. When the heading has an id and the box no name, the
     * component points `aria-labelledby` at it, and follows a heading a
     * patch has replaced. A blank `aria-label` or `aria-labelledby` names
     * nothing, so it counts as missing.
     * `check-accessibility-tree.ts` checks the name a screen reader gets.
     */
    const name = nameFromHeading(this.own, this, this, () => title?.id || null)
    if (name === "none" && title && !title.id)
      warnAboutMarkup(
        this,
        "has a heading without an id and no name, so it takes focus as an alert a screen reader cannot name. Give the heading an id and the box aria-labelledby pointing at it, as lt.errorSummary({ id }) does.",
        () => {
          const now = this.querySelector(LT_ERROR_SUMMARY_PARTS.title)
          return this.isConnected && now !== null && !now.id && !hasName(this)
        },
      )
  }

  private sync(): void {
    this.wire()

    const links = [
      ...this.querySelectorAll<HTMLAnchorElement>(LT_ERROR_SUMMARY_PARTS.link),
    ]

    // That a hidden box ends the submission is noted as `hidden` is set, in
    // `attributeChangedCallback`, which every way of becoming hidden goes
    // through.
    if (this.hidden) {
      /*
       * A hidden box gives up focus. HTML's focus fixup rule moves focus
       * off an element that is no longer rendered; Chromium does it at
       * once, Firefox and WebKit left it on the hidden box. idiomorph leaves
       * the content of the focused element as it was, so the next errors
       * the server sent never reached the box, which then showed an empty
       * heading and list. Found by the model test.
       */
      this.blurInside()
    }

    if (links.length === 0) {
      // The flags are not reset by an empty list, only by `hidden`. A
      // visible list that is emptied and filled while the user corrects
      // would otherwise pull focus out of the field they were in.
      warnAboutMarkup(
        this,
        "found no links to the fields. Each item needs an <a " +
          'href="#id"> pointing to the control or its label, or the user ' +
          "cannot get from the error to the field.",
        // An empty box is not an error: the pattern is that the server leaves
        // it with `hidden` and fills it when the submission fails. A box with
        // items but no links to the fields is something else.
        () =>
          this.querySelector("li") !== null &&
          this.querySelector(LT_ERROR_SUMMARY_PARTS.link) === null,
        { silentWhenEmpty: true },
      )
      return
    }

    for (const link of links) {
      /*
       * A link that leads nowhere, reported here and not only on a click.
       *
       * The check used to be only in the click handler, and then a box with a
       * link to a field that does not exist was completely silent until
       * someone actually followed it. An error summary is read by someone who
       * just failed with a form, and a link that does not work is exactly
       * what makes the box worthless. The id is in the message, and each link
       * has its own, so a box with two broken links reports both.
       */
      const id = link.getAttribute("href")?.slice(1)
      if (id) {
        warnAboutMarkup(
          this,
          `the link points to #${id}, but no element has that id. The link scrolls nowhere, and focus stays where it is.`,
          () => this.resolveTarget(id) === null,
        )
      }
    }

    if (this.hidden) return

    // If the box is visible now and we have not moved focus here yet, it is
    // this submission that failed. The flag is only set when focus actually
    // landed: if the box is in a hidden panel or a closed dialog, `focus()`
    // does nothing, and the next attempt is then allowed, as long as nobody
    // is in a field.
    if (this.shouldFocus && !this.hasFocused) {
      // `document.activeElement` and not the root's: if the box is in a
      // shadow root and the field in plain DOM, the root's `activeElement` is
      // null, and the user would have counted as "nobody". The document's
      // points to the shadow host when focus is in a shadow tree, and is
      // never null for a field on the page.
      const page = documentOf(this)
      const active = page.activeElement
      const nobodyTyping = !active || active === page.body
      if (this.focusAttempted && !nobodyTyping) return
      if (this.arrived && !nobodyActed(this)) {
        this.focusAttempted = true
        return
      }
      const movedByScript =
        this.focusBefore !== undefined &&
        active !== this.focusBefore &&
        !nobodyTyping
      if (movedByScript) return
      const root = this.getRootNode() as Document | ShadowRoot
      // Where focus was: the focused element, or, with focus on `<body>`, the
      // last focused one if it has left the page. Read before the box takes
      // focus, which makes the box the last focused.
      const before = nobodyTyping
        ? lastFocused?.isConnected === false
          ? lastFocused
          : null
        : active

      this.focusAttempted = true
      this.focus()
      this.hasFocused = root.activeElement === this
      if (this.hasFocused && root === page && before)
        this.reclaimFocusFrom(before)
    }
  }

  /**
   * Takes focus back once, if it went back to where it was.
   *
   * React gives focus back to the element that had it before a commit, right
   * after the DOM has changed. The box moves focus as `hidden` is removed or
   * as it is connected, that is inside the same commit, so focus ended up on
   * the submit button again in Chromium and Firefox, and on the field in all
   * three engines when the form was submitted with Enter. A microtask runs
   * after the commit. If focus is then on the same element as before, the
   * framework took it, and the box takes it again. If a script has moved
   * focus somewhere else, it stays.
   *
   * Only when the box is directly in the document. React does not enter a
   * shadow root when it restores focus, and there `document.activeElement`
   * is the shadow host both before and after, so the comparison would take
   * focus from a field in the same root. The condition is deliberately
   * coarse: a box portalled into a shadow root from a React app in plain DOM
   * does not take focus back.
   *
   * htmx does the same after a swap with `outerHTML` or `innerHTML`, but the
   * field it gives focus to is a new element. It puts the new nodes in
   * before it removes the old ones, so the field that had focus is still
   * there when the box is connected, and is gone a moment later; htmx then
   * gives focus to the element with the same id. That is how it is
   * recognised. When htmx swaps the field out of band before the box, focus
   * is on `<body>` when the box takes it, and `lastFocused` says where it was. A script that moves focus to any other element has decided,
   * as above.
   */
  private reclaimFocusFrom(previous: Element): void {
    queueMicrotask(() => {
      if (!this.isConnected || this.hidden) return
      const now = documentOf(this).activeElement
      if (!now || now === this) return
      const givenBack = now === previous
      const givenToItsReplacement =
        !previous.isConnected && previous.id !== "" && now.id === previous.id
      if (givenBack || givenToItsReplacement) this.focus()
    })
  }

  /**
   * The element a link points to.
   *
   * The lookup goes to the root the component is in, not to `document`. If
   * the form is in a shadow root, as in a preview or inside another
   * component, `document.getElementById` finds nothing, and the link becomes
   * a plain anchor link without moving focus.
   */
  private resolveTarget(raw: string): HTMLElement | null {
    const root = this.getRootNode() as Document | ShadowRoot
    // A link to a field with non-ASCII characters in its id is often
    // percent-encoded, `#f%C3%B8dselsdato`. The browser decodes it when the
    // link is followed, so the lookup must do the same, or a working link is
    // reported.
    for (const id of new Set([raw, decodeFragment(raw)])) {
      const target =
        root.getElementById?.(id) ?? documentOf(this).getElementById(id)
      if (target) return target
    }
    return null
  }

  private handleLinkClick = (event: Event): void => {
    const link = (event.target as Element | null)?.closest?.(
      LT_ERROR_SUMMARY_PARTS.link,
    )
    if (!link || !this.contains(link)) return
    const id = link.getAttribute("href")?.slice(1)
    if (!id) return

    // The guard stays for the race: the target may have disappeared in a
    // patch between the sync and the click. `sync()` has already reported a
    // link that never had a target.
    const target = this.resolveTarget(id)
    if (!target) return

    event.preventDefault()

    // If the link is to a label, focus goes to what the label belongs to,
    // whether it points with `for` or wraps the control. `control` covers
    // both for real controls; if `for` points to something else, such as a
    // group, the id is followed there.
    const focusable =
      target instanceof HTMLLabelElement
        ? (target.control ??
          (target.htmlFor ? this.resolveTarget(target.htmlFor) : null) ??
          target)
        : target

    // What hides the field is opened first, as the browser does when it
    // follows a link: `focus()` does nothing in a closed section.
    reveal(focusable)

    // A target that cannot take focus, such as a heading, gets a `tabindex`
    // for this one jump. It is a write on markup that comes from the server,
    // and a patch may remove it again; by then the jump has happened.
    if (!focusable.hasAttribute("tabindex") && !isFocusable(focusable)) {
      setAttr(focusable, "tabindex", "-1")
    }

    focusable.focus()
    // Without `behavior`: the page's own `scroll-behavior` decides. The
    // browser does not turn off `smooth` by itself under
    // `prefers-reduced-motion`, so that is up to the page, and "Accessibility"
    // in the documentation says so.
    focusable.scrollIntoView({ block: "center" })
  }
}

/**
 * Opens what hides `target`, as the browser does when it follows a link to
 * it: an element with `hidden="until-found"` gets `beforematch` and then
 * loses `hidden`, and a closed `<details>` opens, unless the target is in its
 * first `<summary>`, which shows anyway. `beforematch` is how a tab or a record
 * opens itself. The web component follows the link itself, so without this a
 * link to a field in a closed section, another tab or a closed record did
 * nothing, where the same link without the web component worked.
 *
 * An element with plain `hidden` gets `beforematch` too, which the browser
 * does not send, but keeps its `hidden`. `lt.tabs()` in React writes plain
 * `hidden` on the panels that are not selected, since React cannot write
 * `until-found`, and the browser reaches such a panel through the address
 * instead, which the web component does not change. With the event
 * `<lt-tabs>` selects the tab and shows the panel before `focus()`, and
 * anything else hidden that way, such as a step of a form, stays hidden.
 * Documented: https://html.spec.whatwg.org/multipage/interaction.html#ancestor-revealing-algorithm
 */
function reveal(target: Element): void {
  let child: Element = target
  let node: Element | null = target
  while (node) {
    const hidden = node.getAttribute("hidden")
    if (hidden !== null) {
      node.dispatchEvent(new Event("beforematch", { bubbles: true }))
      // The value is not case-sensitive, as `[hidden="until-found" i]` in
      // tabs.css says.
      if (hidden.toLowerCase() === "until-found") setFlag(node, "hidden", false)
    }
    // Only the first <summary> child is the summary; a second one is
    // content the <details> hides.
    if (
      node instanceof HTMLDetailsElement &&
      !node.open &&
      child !== node.querySelector(":scope > summary")
    ) {
      setFlag(node, "open", true)
    }
    child = node
    const root: Node | null = node.parentNode
    node = node.parentElement ?? (root instanceof ShadowRoot ? root.host : null)
  }
}

function isFocusable(element: Element): boolean {
  return (
    element instanceof HTMLInputElement ||
    element instanceof HTMLSelectElement ||
    element instanceof HTMLTextAreaElement ||
    element instanceof HTMLButtonElement ||
    element instanceof HTMLAnchorElement
  )
}

/**
 * The element that last had focus on the page. htmx can swap the focused
 * field out of band before it swaps in the box: focus is then on `<body>`
 * when the box takes it, and htmx gives it to the field's replacement after.
 * That the field has left the page is how the box knows where focus was.
 */
let lastFocused: Element | null = null

/** Whether the element is being defined: the boxes made now were in the page. */
let defining = false

/** What a box carries on to the one that takes its place. */
type Carried = { hasFocused: boolean; focusAttempted: boolean }
/** The boxes in a page, to find the one a new box takes the place of. */
const boxes = new Set<LtErrorSummary>()
/** Shown boxes that left the page in this turn, by id, with where they were. */
const departed = new Map<string, Carried & { parent: Node | null }>()
/** The documents `lastFocused` is followed in: each the box has been in. */
const tracked = new WeakSet<Document>()

function trackFocus(page: Document): void {
  if (tracked.has(page)) return
  tracked.add(page)
  page.addEventListener(
    "focusin",
    (event) => {
      lastFocused = event.target as Element
    },
    true,
  )
}

export function defineLtErrorSummary(
  tagName: string = LT_ERROR_SUMMARY_TAG,
): void {
  // On a server there is no document, and `defineElement` does nothing.
  if (typeof document !== "undefined") trackFocus(document)
  // The boxes already in the page are made now, as the element is defined.
  defining = true
  try {
    defineElement(tagName, LtErrorSummary)
  } finally {
    defining = false
  }
}
