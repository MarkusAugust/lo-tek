import {
  addClass,
  defineElement,
  documentOf,
  HostElement,
  hasWindow,
  hearStyleTaken,
  noteShownFrom,
  ownership,
  ownParts,
  place,
  setAttr,
  shownFrom,
  warnAboutMarkup,
  watcher,
} from "../../host-element.js"
import { TERM_CLASS, TERM_ENTRY_CLASS } from "./term.js"

export const LT_TERM_TAG = "lt-term" as const

/**
 * The parts the web component finds, as selectors relative to the element.
 * The entry is not among them: it is in the glossary, somewhere else on the
 * page, and is found by the id the link points to.
 */
export const LT_TERM_PARTS = {
  word: "a[href^='#']",
} as const

/** How long the mouse rests on the word before the card opens. */
const OPEN_DELAY = 300
/**
 * How long the card waits for the mouse after it leaves the word or the
 * card. The two are separate boxes, one of them in the top layer, so the
 * pointer leaves the one before it reaches the other.
 */
const CLOSE_DELAY = 200

/**
 * Which `<lt-term>` shows an entry right now. Several words can explain
 * themselves with the same entry, and the entry is one element, so only one
 * of them can have it open. The one that opens takes it from the other.
 */
const shownBy = new WeakMap<Element, LtTerm>()

/**
 * An entry is a `<div>` in a `<dl>` with a `<dt>` and a `<dd>`: the form HTML
 * allows for grouping a term with its description. A `<dt>` alone cannot be
 * the card, since the description is a sibling of it, not a child.
 */
function isEntry(element: Element): boolean {
  return (
    element.localName === "div" &&
    element.parentElement?.localName === "dl" &&
    element.querySelector(":scope > dt") !== null &&
    element.querySelector(":scope > dd") !== null
  )
}

/**
 * The ids the link's `href` can mean, as the browser tries them: the
 * fragment as written, then decoded. Empty when there is no fragment.
 */
function fragmentsOf(word: Element): string[] {
  const href = word.getAttribute("href") ?? ""
  if (!href.startsWith("#") || href.length < 2) return []
  const raw = href.slice(1)
  try {
    const decoded = decodeURIComponent(raw)
    return decoded === raw ? [raw] : [raw, decoded]
  } catch {
    return [raw]
  }
}

/**
 * Whether the browser can draw the entry as a card where it is. A popover
 * inside a closed `<details>`, or under `hidden` or `hidden="until-found"`
 * as on a tab panel that is not selected or a closed record, opens in the
 * top layer and is not drawn, and the word then said it was expanded with
 * no card on the screen. The plain link opens such a section and goes to
 * the entry, so the component leaves the link to do that, and the next
 * click shows the card.
 *
 * An entry with `popover` that is not open is not displayed by itself, so
 * its place is asked of the list it is in. An element with `display:
 * contents` has no box, and `checkVisibility()` answers false for it, so
 * the first element around it that has one is asked.
 * Documented: https://drafts.csswg.org/cssom-view/#dom-element-checkvisibility
 */
function canShow(entry: HTMLElement): boolean {
  if (entry.matches(":popover-open")) return true
  let around: Element | null = entry.hasAttribute("popover")
    ? entry.parentElement
    : entry
  while (around && getComputedStyle(around).display === "contents")
    around = around.parentElement
  return around === null || around.checkVisibility()
}

/** Whether `node` is `ancestor` or inside it, also across shadow roots. */
function composedWithin(node: Node, ancestor: Node): boolean {
  for (let at: Node | null = node; at; ) {
    if (at === ancestor) return true
    at = at.parentNode ?? (at instanceof ShadowRoot ? at.host : null)
  }
  return false
}

/**
 * The open modal dialog the word is in, when the entry is outside it. The
 * browser makes everything outside a modal dialog inert, the top layer
 * included, so the card is drawn and cannot be read, focused or clicked.
 * The component cannot move the entry, which is the server's markup. A
 * `<dialog>` opened with `show()` is not modal and leaves the page alone.
 * Documented: https://html.spec.whatwg.org/multipage/interaction.html#modal-dialogs-and-inert-subtrees
 */
function modalLeavingOut(
  word: Element,
  entry: Element,
): HTMLDialogElement | null {
  for (let at: Node | null = word; at; ) {
    if (at instanceof HTMLDialogElement && at.matches(":modal"))
      return composedWithin(entry, at) ? null : at
    at = at.parentNode ?? (at instanceof ShadowRoot ? at.host : null)
  }
  return null
}

type Shown = "no" | "hover" | "pinned"

/**
 * What the component has written inline on an element, and the `style`
 * attribute as it was before, to put back letter for letter. Taking a
 * property off again leaves the browser's own spelling of the rest, which is
 * not what the server sent, and loses a value of the server's that the
 * component wrote over.
 */
const inlined = new WeakMap<
  HTMLElement,
  {
    before: string | null
    /**
     * Per property, the value asked for and what the browser read back. The
     * two differ: a length with many digits comes back shorter.
     */
    own: Map<string, { asked: string; reads: string }>
  }
>()

/** Writes an inline property on the element, and remembers that it did. */
function inline(element: HTMLElement) {
  return {
    setProperty(name: string, value: string): void {
      let record = inlined.get(element)
      // Nothing the component wrote is there any more: a patch wrote the
      // attribute again, and what stands there now is the server's.
      const stands =
        record &&
        [...record.own].some(
          ([own, { reads }]) => element.style.getPropertyValue(own) === reads,
        )
      if (!record || !stands) {
        record = { before: element.getAttribute("style"), own: new Map() }
        inlined.set(element, record)
      }
      const last = record.own.get(name)
      if (
        last?.asked === value &&
        element.style.getPropertyValue(name) === last.reads
      )
        return
      element.style.setProperty(name, value)
      record.own.set(name, {
        asked: value,
        reads: element.style.getPropertyValue(name),
      })
      hearStyleTaken(element)
    },
  }
}

/** Takes off what the component wrote inline on the element. */
function restoreInline(element: HTMLElement): void {
  const record = inlined.get(element)
  if (!record) return
  inlined.delete(element)
  // Back as written, when the component's own writes are the whole
  // difference. Otherwise something else changed the style meanwhile, and
  // only the component's properties go.
  const written = document.createElement("div")
  if (record.before !== null) setAttr(written, "style", record.before)
  for (const [name, { asked }] of record.own)
    written.style.setProperty(name, asked)
  if (written.style.cssText === element.style.cssText) {
    setAttr(element, "style", record.before)
    return
  }
  // A property that no longer reads what the component wrote is the
  // server's, written by a patch meanwhile, and stays.
  for (const [name, { reads }] of record.own)
    if (element.style.getPropertyValue(name) === reads)
      element.style.removeProperty(name)
  if (record.before === null && element.getAttribute("style") === "")
    setAttr(element, "style", null)
}

/**
 * The lists that are kept as tall as they were while an entry of theirs is
 * the card, and how many cards each has open. The entry leaves the flow when
 * it goes into the top layer. Without this the page got shorter, and a page
 * scrolled to its end was scrolled by the browser: the word moved away from
 * the pointer, the card closed, the entry came back, and so on.
 */
type Hold = {
  cards: number
  /** `min-block-size` for a block list, and `padding-block-end` for a grid or a flex list. */
  property: string
  value: string
  /** In a grid or a flex list: its own end padding, and what each open entry took up in it. */
  shared?: { padding: number; took: Map<HTMLElement, number> }
  /**
   * In a block list: the height held, and how far the entries that are left
   * reached then. A patch that takes entries out or puts new ones in moves
   * the hold by as much as it moves their end.
   */
  flow?: { size: number; reach: number }
}
const held = new WeakMap<HTMLElement, Hold>()

/**
 * The element above, in the tree as it is laid out: into the slot the
 * element is given to, and out of a shadow root to its host.
 */
function above(at: Element): Element | null {
  if (at.assignedSlot) return at.assignedSlot
  if (at.parentElement) return at.parentElement
  const root = at.getRootNode()
  return root instanceof ShadowRoot ? root.host : null
}

/**
 * Whether the word stands in an open `auto` popover, such as the panel of
 * an `<lt-popover>`, and the browser can show the card as one opened from
 * there. A card of its own beside the panel was, to the browser, a press
 * outside the panel: a press in the card closed the panel, the word was
 * hidden, and the card closed with it.
 *
 * Shown with `source`, the card joins the chain of `auto` popovers above
 * the one the word is in, as a popover opened from a button in it does: a
 * press in the card is a press in the chain, and a press outside closes
 * them all. A browser without `source` would show an `auto` card as a
 * chain of its own and close the panel at once, so the card is then
 * `manual`, as before.
 * Documented: https://html.spec.whatwg.org/multipage/popover.html#dom-showpopover
 * (`source`, and "topmost popover ancestor", which follows it).
 */
function inOpenPopover(word: Element): boolean {
  if (!showTakesSource()) return false
  for (let at = above(word); at; at = above(at))
    if (
      at instanceof HTMLElement &&
      at.popover === "auto" &&
      at.matches(":popover-open")
    )
      return true
  return false
}

let takesSource: boolean | undefined
/**
 * Whether `showPopover()` knows `source`. The browser reads only the members
 * of the options it knows, before it throws on an element that is not a
 * popover, so a getter tells without showing anything.
 */
function showTakesSource(): boolean {
  if (takesSource === undefined) {
    takesSource = false
    try {
      document.createElement("div").showPopover({
        get source() {
          takesSource = true
          return undefined
        },
      })
    } catch {
      // Not a popover: what was asked is answered already.
    }
  }
  return takesSource
}

/**
 * How a box scrolls along the list's block axis, the way its height goes:
 * down in a horizontal writing mode, and sideways in a vertical one, where
 * the list's height is its width.
 */
function alongBlocks(list: Element) {
  const vertical = getComputedStyle(list).writingMode !== "horizontal-tb"
  return (at: Element) =>
    vertical
      ? {
          overflow: getComputedStyle(at).overflowX,
          scroll: at.scrollWidth,
          client: at.clientWidth,
        }
      : {
          overflow: getComputedStyle(at).overflowY,
          scroll: at.scrollHeight,
          client: at.clientHeight,
        }
}

/**
 * What scrolls when the list gets shorter: the nearest box around it that
 * has something to scroll, and otherwise the page. A box with `overflow:
 * hidden` that fits its content scrolls nothing, and gets shorter with the
 * list.
 */
function scrollerOf(element: Element): Element | null {
  const along = alongBlocks(element)
  for (let at = above(element); at; at = above(at)) {
    if (at === documentOf(element).documentElement) break
    const { overflow, scroll, client } = along(at)
    if (overflow === "visible" || overflow === "clip") continue
    if (scroll > client) return at
  }
  return documentOf(element).scrollingElement
}

/**
 * Keeps the entry's list as tall as it is, and returns what to call when the
 * entry has left the flow, or `null` for a list that has no height to keep.
 * In a list that is a block the entries after it still close up where it
 * was, and the room is left at the end of the list.
 */
function hold(list: HTMLElement, entry: HTMLElement): (() => void) | null {
  const holding = held.get(list)
  if (holding?.shared) return holdShared(list, entry, holding)
  if (holding) {
    holding.cards += 1
    return () => rebase(list, holding)
  }
  const listStyle = getComputedStyle(list)
  if (/grid|flex/.test(listStyle.display))
    return holdShared(list, entry, {
      cards: 0,
      property: "padding-block-end",
      value: "",
      shared: {
        padding: Number.parseFloat(listStyle.paddingBlockEnd) || 0,
        took: new Map(),
      },
    })
  const size = Number.parseFloat(listStyle.blockSize)
  if (Number.isNaN(size)) return null
  // A margin of the entry's that collapsed through the list is outside the
  // list's own height, and goes with the entry too. The list is first held
  // too tall by the margins, which scrolls nothing, and then let down by
  // what the page turned out to have grown.
  const scroller = scrollerOf(list)
  const along = alongBlocks(list)
  const before = scroller ? along(scroller).scroll : 0
  const scrolls = scroller !== null && before > along(scroller).client
  const style = getComputedStyle(entry)
  const margins = scrolls
    ? Math.max(0, Number.parseFloat(style.marginBlockStart) || 0) +
      Math.max(0, Number.parseFloat(style.marginBlockEnd) || 0)
    : 0
  const record: Hold = {
    cards: 1,
    property: "min-block-size",
    value: `${size + margins}px`,
  }
  held.set(list, record)
  keep(list, record)
  return () => {
    const grown =
      margins === 0 || !scroller
        ? 0
        : Math.min(margins, along(scroller).scroll - before)
    const kept = size + margins - Math.max(0, grown)
    record.value = `${kept}px`
    keep(list, record)
    record.flow = { size: kept, reach: reachOf(list) }
  }
}

/**
 * How far the entries of a block list reach along its block axis, from the
 * start of its box: the end of the last one in the flow, with its margin.
 * The list is held taller than that, and a block does not stretch them.
 */
function reachOf(list: HTMLElement): number {
  const mode = getComputedStyle(list).writingMode
  const box = list.getBoundingClientRect()
  for (
    let child = list.lastElementChild;
    child;
    child = child.previousElementSibling
  ) {
    const style = getComputedStyle(child)
    if (
      child.matches(":popover-open") ||
      style.display === "none" ||
      style.position === "absolute" ||
      style.position === "fixed"
    )
      continue
    const at = child.getBoundingClientRect()
    const end =
      mode === "horizontal-tb"
        ? at.bottom - box.top
        : mode.endsWith("rl")
          ? box.right - at.left
          : at.right - box.left
    return end + Math.max(0, Number.parseFloat(style.marginBlockEnd) || 0)
  }
  return 0
}

/**
 * Takes where the entries reach now as the new start, after an entry of the
 * list's own has left the flow or come back: that is not a patch.
 */
function rebase(list: HTMLElement, holding: Hold): void {
  if (!holding.flow) return
  holding.flow = {
    size: Number.parseFloat(holding.value),
    reach: reachOf(list),
  }
}

/** The height the hold has, with what a patch has moved the entries' end by. */
function sizeOf(list: HTMLElement, holding: Hold): number {
  const { flow } = holding
  return flow ? flow.size + reachOf(list) - flow.reach : 0
}

/** The size of the element's border box along its block axis. */
function blockSizeOf(element: Element): number {
  const box = element.getBoundingClientRect()
  return getComputedStyle(element).writingMode === "horizontal-tb"
    ? box.height
    : box.width
}

/**
 * A grid or a flex list is held by the padding at its end, as much as the
 * entry took up in it, and not by its height. Held taller than what was left
 * in it, it shared the room out among the entries that were left: rows of
 * `1fr`, entries that grow and `align-content: stretch` stretched them while
 * the card was open. Padding is no room to share. What the entry took up is
 * not its own size when it shared a row, so it is measured: the list is
 * first given padding as tall as itself, so it is never shorter than it was
 * while the entry leaves, and then the padding a list whose height is set
 * does not grow by, or what the list turned out to have lost. The rest of
 * the list follows a patch that takes entries out or puts new ones in, and
 * a margin does not go through a grid or a flex list.
 */
function holdShared(list: HTMLElement, entry: HTMLElement, record: Hold) {
  const shared = record.shared as NonNullable<Hold["shared"]>
  record.cards += 1
  held.set(list, record)
  const size = blockSizeOf(list)
  const pad = (more: number) => {
    record.value = `${paddingOf(shared) + more}px`
    keep(list, record)
  }
  pad(size)
  return () => {
    const padded = blockSizeOf(list)
    pad(2 * size)
    const set = blockSizeOf(list) - padded < size / 2
    shared.took.set(entry, set ? 0 : Math.max(0, size - (padded - size)))
    pad(0)
  }
}

/** The list's own end padding and the room of every entry open from it. */
function paddingOf(shared: NonNullable<Hold["shared"]>): number {
  let padding = shared.padding
  for (const took of shared.took.values()) padding += took
  return padding
}

/** Writes the hold on the list, again when a patch has taken it. */
function keep(list: HTMLElement, holding: Hold): void {
  // The last height first, and only then what the entries reach: a patch
  // that took the hold with the list's `style` left it short, and reading
  // the layout so let the browser scroll a page at its end.
  const { property } = holding
  inline(list).setProperty(property, holding.value)
  if (!holding.flow) return
  holding.value = `${sizeOf(list, holding)}px`
  inline(list).setProperty(property, holding.value)
}

function letGo(list: HTMLElement, entry: HTMLElement): void {
  const holding = held.get(list)
  if (!holding) return
  holding.cards -= 1
  if (holding.cards > 0) {
    // Back in a grid or a flex list, the entry takes up its room again.
    if (holding.shared?.took.delete(entry)) {
      holding.value = `${paddingOf(holding.shared)}px`
      keep(list, holding)
    }
    rebase(list, holding)
    return
  }
  held.delete(list)
  restoreInline(list)
}

/**
 * A word in the text that shows its explanation from a glossary on the same
 * page, in a card by the word.
 *
 * The markup is a link to the entry, and that is all it is without
 * JavaScript: a click goes to the glossary. The web component makes the
 * entry itself the card. It sets `popover="manual"` on the entry while the
 * card is open, or `auto` when the word is in an open popover's panel, so
 * the entry goes into the top layer by the word, and takes
 * it off again when it closes, so the entry is back in its place in the
 * glossary. Nothing is copied: the text is sent once, the links in it are
 * the real ones, and the component writes no id, since the server wrote the
 * one the link points to. While the card is open the component keeps the
 * `<dl>` as tall as it was, with `min-block-size`, so the page is as long
 * as before and does not scroll.
 *
 * The mouse opens the card after a short rest on the word, and the card stays
 * while the pointer is on the word or in the card. A click, a tap or Enter
 * opens it and pins it, so it stays until Escape, a click outside, another
 * click on the word, or the word scrolling out of view. A link clicked with a
 * modifier key is left to the browser.
 *
 * The component writes `aria-details` on the link when it is missing, and
 * `aria-expanded` from whether the card is open. It puts both back when a
 * patch removes them, and while the card is open it also puts back what it
 * set on the entry.
 *
 * ```html
 * <p>Datastar keeps <lt-term><a class="lt-term" href="#term-signal" aria-expanded="false">signals</a></lt-term> in the browser.</p>
 * <dl>
 *   <div id="term-signal"><dt>Signal</dt><dd>A value Datastar keeps in the browser.</dd></div>
 * </dl>
 * ```
 */
export class LtTerm extends HostElement {
  static observedAttributes = [] as const

  private word?: HTMLAnchorElement
  /** The entry the link points to, from the last round, or `null`. */
  private target: HTMLElement | null = null
  /** The entry this component shows as the card right now. */
  private entry?: HTMLElement
  private shown: Shown = "no"
  /**
   * The `aria-details` the component wrote on the link. A value that is
   * still there is the component's to change when `href` points elsewhere;
   * any other value is the server's word, and stays.
   */
  private readonly detailsOwn = ownership(this)
  /**
   * The link and the entry it points at. `class` too: the component sets
   * `lt-term` on a link without it, and a morph takes it again.
   */
  private readonly observe = watcher(() => this.sync(), {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["href", "class", "aria-details", "aria-expanded"],
  })
  /** Watches the entry while the card is open: a patch can strip what the component set on it. */
  private outside?: MutationObserver
  /** The document the card listens on while it is open. See `documentOf()`. */
  private listeningOn?: Document
  private visibility?: IntersectionObserver
  private openTimer?: ReturnType<typeof setTimeout>
  private closeTimer?: ReturnType<typeof setTimeout>
  /** What the component put on the entry, to take off again when it closes. */
  private addedPopover = false
  private addedClass = false
  /** The list this component keeps as tall as it was while the card is open. */
  private list?: HTMLElement

  /**
   * One observer per document or shadow root, shared by every `<lt-term>`
   * in it. The entry is in the glossary, outside the element, and a patch
   * there can give it its id, take it, or replace it: the word must then
   * say again whether it expands. An observer per word on the whole page
   * would be one per word in the text.
   */
  private static readonly roots = new WeakMap<
    Node,
    { observer: MutationObserver; terms: Set<LtTerm> }
  >()
  /** The root this element was registered with, to leave it again. */
  private watched?: Node

  private static watch(term: LtTerm): void {
    const root = term.getRootNode()
    let entry = LtTerm.roots.get(root)
    if (!entry) {
      const terms = new Set<LtTerm>()
      const observer = new MutationObserver((records) => {
        // Text alone, such as a countdown or a filtered list, cannot make
        // or take an entry: only an element or an id can.
        const elements = (nodes: NodeList) =>
          [...nodes].some((n) => n.nodeType === Node.ELEMENT_NODE)
        const matters = records.some(
          (r) =>
            r.type === "attributes" ||
            elements(r.addedNodes) ||
            elements(r.removedNodes),
        )
        if (matters) for (const t of terms) t.sync()
      })
      // Only nodes and ids: everything the component writes is something
      // else, so its own writes never call it.
      observer.observe(root, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["id"],
      })
      entry = { observer, terms }
      LtTerm.roots.set(root, entry)
    }
    entry.terms.add(term)
    term.watched = root
  }

  private static unwatch(term: LtTerm): void {
    if (!term.watched) return
    const entry = LtTerm.roots.get(term.watched)
    entry?.terms.delete(term)
    if (entry && entry.terms.size === 0) {
      entry.observer.disconnect()
      LtTerm.roots.delete(term.watched)
    }
    term.watched = undefined
  }

  connectedCallback(): void {
    this.observe.start(this)
    LtTerm.watch(this)
    this.sync()
  }

  /**
   * A move with `moveBefore()`, which the browser calls instead of
   * `disconnectedCallback()` and `connectedCallback()`.
   *
   * It keeps state: a popover moved this way stays open. A script that sorts
   * a list, or lets the reader drag it, moves the item with the word, and the
   * card closed as if the word had been removed. The card stays, and is
   * placed by the word again. A move into another shadow root changes which
   * entries the link can mean, so the root is watched anew and the entry
   * looked up again. A removal still closes the card. A card the mouse had
   * started to open does not open: Firefox sends no `pointerleave` when the
   * word is moved from under the pointer, and the card opened after the
   * pointer had gone.
   *
   * Documented: https://dom.spec.whatwg.org/#dom-parentnode-movebefore
   */
  connectedMoveCallback(): void {
    clearTimeout(this.openTimer)
    if (this.getRootNode() !== this.watched) {
      LtTerm.unwatch(this)
      LtTerm.watch(this)
    }
    this.sync()
  }

  disconnectedCallback(): void {
    this.close()
    this.observe.stop()
    LtTerm.unwatch(this)
    this.detachWord()
  }

  /**
   * Whether the card is open, by the mouse or pinned. A method and not a
   * getter: React 19 sets a property with the same name as an attribute,
   * and a getter without a setter throws.
   */
  private isOpen(): boolean {
    return this.shown !== "no"
  }

  private root(): Document | ShadowRoot {
    return this.getRootNode() as Document | ShadowRoot
  }

  /** The link that belongs to this element, not to an `<lt-term>` inside it. */
  private findWord(): HTMLAnchorElement | null {
    return ownParts<HTMLAnchorElement>(this, LT_TERM_PARTS.word)[0] ?? null
  }

  private findTarget(word: Element): HTMLElement | null {
    const root = this.root()
    for (const id of fragmentsOf(word)) {
      const found = root.getElementById?.(id)
      if (found) return found
    }
    return null
  }

  private sync(): void {
    const word = this.findWord()
    if (!word) {
      warnAboutMarkup(
        this,
        'found no link: an <a> with an href to the glossary entry, such as href="#term-signal". Without it there is no word to explain.',
        () => this.findWord() === null,
        { silentWhenEmpty: true },
      )
      this.close()
      this.detachWord()
      return
    }
    if (this.word !== word) {
      this.detachWord()
      word.addEventListener("click", this.handleClick)
      word.addEventListener("pointerenter", this.handlePointerEnter)
      word.addEventListener("pointerleave", this.handlePointerLeave)
      this.word = word
      // An open card follows the new link out of view, not the removed one,
      // which counts as out of view at once.
      if (this.visibility) {
        this.visibility.disconnect()
        this.visibility.observe(word)
      }
    }
    addClass(word, TERM_CLASS)

    const found = this.findTarget(word)
    const entry = found && isEntry(found) ? found : null
    this.target = entry

    if (!found) {
      warnAboutMarkup(
        this,
        "the link points to an id the page does not have. The word stays a plain link; give the glossary entry the id in href.",
        () => {
          const now = this.findWord()
          return now !== null && this.findTarget(now) === null
        },
      )
    } else if (!entry) {
      warnAboutMarkup(
        this,
        "the link points to something that is not a glossary entry: a <div> in a <dl> with a <dt> and a <dd>. The word stays a plain link; put the id on the <div>.",
        () => {
          const now = this.findWord()
          const target = now ? this.findTarget(now) : null
          return target !== null && !isEntry(target)
        },
      )
    }

    // `aria-details` the server wrote is its word, also when it points
    // elsewhere. What the component wrote follows the entry, and goes with it.
    const details = word.getAttribute("aria-details")
    if (
      details === null ||
      details === this.detailsOwn.written(word, "aria-details")
    ) {
      if (entry) this.detailsOwn.write(word, "aria-details", entry.id)
      else this.detailsOwn.release(word, "aria-details")
    }

    if (!entry) {
      // Not an entry, so nothing expands. The link still goes where it points.
      setAttr(word, "aria-expanded", null)
      if (this.entry) this.close()
      return
    }

    setAttr(word, "aria-expanded", String(this.isOpen()))

    if (!this.isOpen()) return
    if (this.entry !== entry) {
      // A patch replaced the entry while it was open. The new one is the
      // card now; the old one is gone, and took the top layer with it.
      if (this.entry) this.release(this.entry)
      this.display(entry)
    } else {
      // The same entry, perhaps stripped of what the component set on it.
      this.display(entry)
    }
  }

  private detachWord(): void {
    this.word?.removeEventListener("click", this.handleClick)
    this.word?.removeEventListener("pointerenter", this.handlePointerEnter)
    this.word?.removeEventListener("pointerleave", this.handlePointerLeave)
    this.word = undefined
  }

  /** Opens the card, by the mouse or pinned. */
  private show(mode: Exclude<Shown, "no">): void {
    this.clearTimers()
    const entry = this.target
    if (!entry || !this.word || !canShow(entry) || !hasWindow(entry)) return
    const other = shownBy.get(entry)
    if (other && other !== this) other.close()
    this.shown = mode
    this.display(entry)
    setAttr(this.word, "aria-expanded", "true")
    // Modality is known only when the card opens, not in `sync()`.
    if (modalLeavingOut(this.word, entry))
      warnAboutMarkup(
        this,
        `the word is in a modal dialog, and its entry #${entry.id} is outside it. The browser makes everything outside a modal dialog inert, so the card cannot be read by a screen reader or used. Put the entry inside the dialog.`,
        () => {
          const now = this.findWord()
          const target = now ? this.findTarget(now) : null
          return (
            now !== null &&
            target !== null &&
            modalLeavingOut(now, target) !== null
          )
        },
      )
  }

  /** Puts the entry in the top layer by the word, and keeps it there. */
  private display(entry: HTMLElement): void {
    if (this.entry !== entry) {
      this.entry = entry
      this.addedPopover = false
      this.addedClass = false
      entry.addEventListener("pointerenter", this.handleCardEnter)
      entry.addEventListener("pointerleave", this.handleCardLeave)
      entry.addEventListener("toggle", this.handleCardToggle)
      entry.addEventListener("pointerdown", this.handleCardPress, true)
    }
    shownBy.set(entry, this)

    // Before `popover` is set: an entry with the attribute that is not open
    // is not displayed, and has left the flow already.
    const list = entry.parentElement
    // A patch moved the open entry to another list: the one it left has
    // nothing to keep room for.
    if (this.list && this.list !== list) {
      letGo(this.list, entry)
      this.list = undefined
    }
    const settle =
      list && !this.list && !entry.hasAttribute("popover")
        ? hold(list, entry)
        : null
    if (settle && list) this.list = list
    // `auto` only for a card the reader pinned, or pressed in: an `auto`
    // card the mouse opened beside the panel closed a second popover the
    // reader had open from the panel, as any popover opened from it does.
    const word = this.word
    const nested =
      word !== undefined && this.shown === "pinned" && inOpenPopover(word)
    if (!entry.hasAttribute("popover")) {
      setAttr(entry, "popover", nested ? "auto" : "manual")
      this.addedPopover = true
    } else if (nested) this.chain(entry)
    if (!entry.classList.contains(TERM_ENTRY_CLASS)) {
      addClass(entry, TERM_ENTRY_CLASS)
      this.addedClass = true
    }
    if (!entry.matches(":popover-open"))
      entry.showPopover(
        entry.popover === "auto" && word ? { source: word } : undefined,
      )
    if (word) noteShownFrom(entry, word)
    settle?.()
    // A patch that rewrote the list's `style` took the height with it.
    const holding = this.list && held.get(this.list)
    if (this.list && holding) keep(this.list, holding)
    this.reposition()

    if (!this.outside) {
      this.outside = new MutationObserver(() => this.sync())
      const page = documentOf(this)
      const view = page.defaultView ?? window
      this.listeningOn = page
      page.addEventListener("click", this.handleOutsideClick, true)
      // In the capture phase: a card in an open popover is closer than the
      // popover, and closes first. The popover leaves a used press alone.
      page.addEventListener("keydown", this.handleKeydown, true)
      view.addEventListener("resize", this.reposition)
      view.addEventListener("scroll", this.reposition, true)
      this.visibility = new IntersectionObserver((records) => {
        // Out of view: the reader has moved on. Scrolling alone does not
        // close the card, so a reader who scrolls a little keeps it.
        if (records.some((record) => !record.isIntersecting)) this.close()
      })
      if (this.word) this.visibility.observe(this.word)
    }
    // Observed again for every entry, which may be a new node. A replaced
    // entry is seen by the observer on the root.
    this.outside.observe(entry, {
      attributes: true,
      attributeFilter: ["popover", "class", "style", "id"],
    })
    if (this.list)
      this.outside.observe(this.list, {
        attributes: true,
        attributeFilter: ["style"],
      })
  }

  /** Takes the entry out of the top layer and back to its place in the glossary. */
  private release(entry: HTMLElement): void {
    entry.removeEventListener("pointerenter", this.handleCardEnter)
    entry.removeEventListener("pointerleave", this.handleCardLeave)
    entry.removeEventListener("toggle", this.handleCardToggle)
    entry.removeEventListener("pointerdown", this.handleCardPress, true)
    if (shownBy.get(entry) === this) shownBy.delete(entry)
    if (this.word && shownFrom(entry) === this.word) noteShownFrom(entry, null)
    // The app removed the iframe the card was open in: the card's timer or
    // its IntersectionObserver closed it after, and the browser would throw.
    if (entry.matches(":popover-open") && hasWindow(entry)) entry.hidePopover()
    if (this.addedPopover) setAttr(entry, "popover", null)
    // After `popover` is off and the entry is back in the flow, so the list
    // is never too short.
    if (this.list) letGo(this.list, entry)
    this.list = undefined
    if (this.addedClass && entry.classList.contains(TERM_ENTRY_CLASS)) {
      const rest = [...entry.classList]
        .filter((name) => name !== TERM_ENTRY_CLASS)
        .join(" ")
      setAttr(entry, "class", rest === "" ? null : rest)
    }
    restoreInline(entry)
    this.addedPopover = false
    this.addedClass = false
  }

  /** Closes the card, and moves focus to the word if it was in the card. */
  private close(): void {
    this.clearTimers()
    const entry = this.entry
    const hadFocus = entry?.contains(this.root().activeElement ?? null) ?? false
    this.shown = "no"
    this.entry = undefined
    this.outside?.disconnect()
    this.outside = undefined
    this.visibility?.disconnect()
    this.visibility = undefined
    const page = this.listeningOn
    const view = page?.defaultView ?? window
    this.listeningOn = undefined
    page?.removeEventListener("click", this.handleOutsideClick, true)
    page?.removeEventListener("keydown", this.handleKeydown, true)
    view.removeEventListener("resize", this.reposition)
    view.removeEventListener("scroll", this.reposition, true)
    if (entry) this.release(entry)
    if (this.word && this.target) setAttr(this.word, "aria-expanded", "false")
    if (hadFocus) this.word?.focus({ preventScroll: true })
  }

  private clearTimers(): void {
    clearTimeout(this.openTimer)
    clearTimeout(this.closeTimer)
    this.openTimer = undefined
    this.closeTimer = undefined
  }

  private closeSoon(): void {
    clearTimeout(this.closeTimer)
    this.closeTimer = setTimeout(() => {
      if (this.shown === "hover") this.close()
    }, CLOSE_DELAY)
  }

  private handleClick = (event: MouseEvent): void => {
    if (event.defaultPrevented || event.button !== 0) return
    // A new tab, a new window, a download: the reader wants the link.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    if (!this.target) return
    // The glossary is in a section the reader has not opened: the link
    // opens it and goes to the entry, as it does without the component.
    if (this.shown !== "pinned" && !canShow(this.target)) return
    // Not a jump to the glossary, and the address stays as it is.
    event.preventDefault()
    if (this.shown === "pinned") this.close()
    else this.show("pinned")
  }

  /*
   * Only the mouse. A tap gives `pointerenter` with `pointerType` "touch"
   * before the click, and opening on it would have the click close the card
   * again, or pin one the reader never saw being opened by hover.
   */
  private handlePointerEnter = (event: PointerEvent): void => {
    if (event.pointerType !== "mouse") return
    clearTimeout(this.closeTimer)
    if (this.shown !== "no" || !this.target || !canShow(this.target)) return
    clearTimeout(this.openTimer)
    this.openTimer = setTimeout(() => {
      if (this.shown === "no") this.show("hover")
    }, OPEN_DELAY)
  }

  private handlePointerLeave = (event: PointerEvent): void => {
    if (event.pointerType !== "mouse") return
    clearTimeout(this.openTimer)
    if (this.shown === "hover") this.closeSoon()
  }

  // The pointer in the card keeps it, so the reader can select text and
  // follow the links in it.
  private handleCardEnter = (event: PointerEvent): void => {
    if (event.pointerType === "mouse") clearTimeout(this.closeTimer)
  }

  private handleCardLeave = (event: PointerEvent): void => {
    if (event.pointerType === "mouse" && this.shown === "hover")
      this.closeSoon()
  }

  /**
   * Makes a `manual` card the component wrote `auto`, so the browser shows
   * it in the chain above the popover its word is in. The attribute is
   * changed on a hidden popover, and the caller shows it again with the word
   * as its `source`.
   */
  private chain(entry: HTMLElement): void {
    if (!this.addedPopover || entry.popover !== "manual") return
    if (entry.matches(":popover-open")) entry.hidePopover()
    setAttr(entry, "popover", "auto")
  }

  /**
   * A press in a card the mouse opened, with the word in an open popover:
   * the card joins the chain before the press is over. The browser decides
   * whether a press closes the popovers when it ends, by where it began and
   * where it ended, so a press that began in a `manual` card and ends in an
   * `auto` one closes nothing.
   * Documented: https://html.spec.whatwg.org/multipage/popover.html#popover-light-dismiss
   */
  private handleCardPress = (): void => {
    const entry = this.entry
    const word = this.word
    if (this.shown !== "hover" || !entry || !word || !inOpenPopover(word))
      return
    if (entry.popover !== "manual" || !this.addedPopover) return
    this.chain(entry)
    entry.showPopover({ source: word })
    this.reposition()
  }

  /**
   * The browser closed an `auto` card itself: the panel the word is in
   * closed, or a press fell outside the chain. The rest of the card is put
   * back as on any close. A press on the word closes the card before its
   * click, which then finds it pinned and closes it, as it would anyway: the
   * event comes in a task of its own, after the click.
   */
  private handleCardToggle = (event: Event): void => {
    const entry = event.currentTarget as HTMLElement
    if (
      (event as ToggleEvent).newState === "closed" &&
      entry === this.entry &&
      !entry.matches(":popover-open")
    )
      this.close()
  }

  private handleOutsideClick = (event: Event): void => {
    // `composedPath()` and not `target`, which is retargeted to the shadow
    // host when the component is in a shadow root.
    const target = event.composedPath()[0]
    if (!(target instanceof Node)) return
    if (this.word?.contains(target) || this.entry?.contains(target)) return
    this.close()
  }

  private handleKeydown = (event: KeyboardEvent): void => {
    if (event.key !== "Escape" || !this.isOpen() || event.defaultPrevented)
      return
    // A modal dialog opened over the card closes on its own press.
    for (const node of event.composedPath()) {
      if (node === this) break
      if (
        node instanceof HTMLDialogElement &&
        node.matches(":modal") &&
        !node.contains(this)
      ) {
        return
      }
    }
    event.preventDefault()
    // From the path and not `activeElement`, which a shadow root answers
    // with null when the focus is outside it. Back to the word when the
    // focus was on it, in the card, or nowhere: on `<body>`, or on a dialog
    // or a `<main>` the word is in. From a field elsewhere it stays.
    const target = event.composedPath()[0]
    const back =
      target instanceof Node &&
      (target === this.word ||
        (this.entry?.contains(target) ?? false) ||
        target.contains(this))
    this.close()
    // Focus goes back to the word, without scrolling the page to it.
    if (back) this.word?.focus({ preventScroll: true })
  }

  /**
   * Under the word, or over it when there is no room. A word that wraps
   * over two lines has two boxes, and the card goes under the last.
   *
   * On a narrow screen the stylesheet makes the card a sheet across the
   * window, and says so with `--lt-term-sheet`, which is the stylesheet's
   * to set and not the page's. The sheet goes at the bottom, unless it
   * would cover the word: then at the top.
   */
  private reposition = (): void => {
    const entry = this.entry
    const word = this.word
    if (!entry || !word) return
    const boxes = word.getClientRects()
    const anchor = boxes[boxes.length - 1] ?? word.getBoundingClientRect()
    const card = entry.getBoundingClientRect()
    const style = getComputedStyle(entry)

    let top: number
    let left: number
    if (style.getPropertyValue("--lt-term-sheet").trim() === "1") {
      // At the bottom when the word is clear of it, otherwise at the top
      // when the word is clear of that. A word in the middle under a tall
      // sheet is covered either way, and the sheet goes on the side away
      // from it.
      const page = documentOf(this).documentElement
      const bottom = page.clientHeight - card.height
      if (anchor.bottom <= bottom) top = bottom
      else if (anchor.top >= card.height) top = 0
      else
        top =
          anchor.top + anchor.height / 2 > page.clientHeight / 2 ? 0 : bottom
      left = 0
    } else {
      // The space under the word is `--lt-term-gap`, which the stylesheet
      // puts in `scroll-margin-block-start`: there the browser has worked
      // it out in pixels, whatever unit the page gave it.
      const gap = Number.parseFloat(style.scrollMarginBlockStart) || 0
      const rtl = word.matches(":dir(rtl)")
      ;({ top, left } = place(anchor, card, true, rtl, gap, documentOf(this)))
    }
    top = Math.round(top)
    inline(entry).setProperty("--lt-term-top", `${top}px`)
    inline(entry).setProperty("--lt-term-left", `${left}px`)
  }
}

export function defineLtTerm(tagName: string = LT_TERM_TAG): void {
  defineElement(tagName, LtTerm)
}
