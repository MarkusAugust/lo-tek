import { DEFAULT_TEXTS } from "../../default-texts.js"
import {
  defineElement,
  HostElement,
  uniqueId,
  warnAboutMarkup,
  whenUpgraded,
} from "../../host-element.js"
import {
  TOAST_CLASS,
  TOAST_CLOSE_CLASS,
  TOAST_MESSAGE_CLASS,
  TOAST_STATUS_CLASS,
} from "./toast.js"

export const LT_TOAST_TAG = "lt-toast" as const

export const toastColors = ["neutral", "success", "warning", "danger"] as const
export type ToastColor = (typeof toastColors)[number]

export function isToastColor(value: unknown): value is ToastColor {
  return (toastColors as readonly unknown[]).includes(value)
}

const DEFAULT_DURATION = 6000
const DEFAULT_CLOSE_LABEL = DEFAULT_TEXTS.toastClose

/**
 * The attributes that made the region itself live, as `lt.toast()` wrote
 * them before 1.0. With them a message is announced twice, the second time
 * with its close button.
 */
const LIVE = ["role", "aria-live", "aria-atomic"] as const

/**
 * How long the text of a message stays in the status element. Long enough
 * for every screen reader to have taken it, and short enough that someone
 * who reads the page line by line meets it only once, in the message.
 */
const ANNOUNCED_FOR = 7000

/**
 * How long the status element stands in the region, empty, before a text is
 * written into it. A live region that is inserted with its text in it is not
 * announced, and Safari also misses a text written into one inserted a
 * moment before: React Aria waits 100 milliseconds for the same reason, as
 * shorter waits were not announced every time.
 */
const SETTLE = 100

/**
 * What makes the status element live. `status` is atomic by default, and
 * then every text still in it is read again for each new one.
 */
const STATUS_ATTRIBUTES = [
  ["role", "status"],
  ["aria-live", "polite"],
  ["aria-atomic", "false"],
] as const

/** The text of a message, without its close button. */
function textOf(message: Element): string {
  const copy = message.cloneNode(true) as Element
  for (const close of copy.querySelectorAll(`.${TOAST_CLOSE_CLASS}`))
    close.remove()
  return (copy.textContent ?? "").replace(/\s+/g, " ").trim()
}

export type ShowOptions = {
  /** What the message means. Default: `neutral`. */
  color?: ToastColor
  /** Milliseconds before the message disappears. `0` keeps it. */
  duration?: number
  /**
   * The screen reader name of the close button. Default: `close-label` on
   * the host, and otherwise "Close message".
   */
  closeLabel?: string
}

/**
 * The queue of short messages in the corner of the screen.
 *
 * This is one of the standalone components, and part of the package you call
 * instead of writing markup. The element is the container, not the message:
 * you put it in the app once and call `show()` when there is something to
 * report. The messages do not exist until an event on the client creates
 * them, so there is nothing for the server to render.
 *
 * The server writes the container with `lt.toast()`, which sets
 * `data-ignore-morph`. Without it the Datastar morph takes the messages out
 * at the next patch, because the server's version of the region is empty.
 * The component puts them back (see `restoreMessages`), but that is a
 * repair: a message put back has lost the focus it had. It is not read
 * again, since `announce` skips a text it has said.
 *
 * Each message is announced through a `role="status"` element of the
 * component's own, hidden from sight, which gets the text of the message
 * and not its close button. The region with the visible messages is not
 * live: as a live region, it had a screen reader read "Close message", or
 * "×", after every message. A status is polite, not `role="alert"`. A
 * message that appears in the corner should not interrupt what the screen
 * reader is doing; if the message is important enough to interrupt, it
 * belongs in an [Alert](../../css/alert/alert.js) in the page itself. The
 * status element has `aria-atomic="false"`, so only the new text is read,
 * and not every message that is still there.
 *
 * The component makes the status element with the first message there is
 * to announce, not when the region connects: a server renderer such as
 * React's sends the region empty, and a child it did not render, there
 * when it hydrates, is a mismatch that has the tree made again. The first
 * message is therefore announced a tenth of a second after it shows.
 *
 * A message the server writes into the region after it connected is
 * announced the same way, and so is a new text the server writes into a
 * message in place, as a live region did. One that was there when the page
 * loaded is not, as a live region does not read what it had from the start.
 *
 * Messages that disappear by themselves are an accessibility trap: someone
 * who reads slowly or uses magnification does not have time to read them. So
 * the close button is always there, and the timer stops while the mouse or
 * focus is in the message.
 *
 * ```ts
 * document.querySelector("lt-toast").show("Relay 14 is back", {
 *   color: "success",
 * })
 * ```
 */
export class LtToast extends HostElement {
  // Both are read when a message is shown, so a change needs no callback.
  // The list is what the manifest documents.
  static observedAttributes = ["duration", "close-label"] as const

  /**
   * The screen reader name of the close button in each message shown.
   * `closeLabel` in `show()` overrides it for one message.
   */
  get closeLabel(): string {
    return this.getAttribute("close-label") || DEFAULT_CLOSE_LABEL
  }

  set closeLabel(value: string) {
    this.setAttribute("close-label", value)
  }

  /** Default lifetime in milliseconds. `0` keeps the messages. */
  get duration(): number {
    // `0` is a valid value and means the messages stay. Without the check
    // against null here they still disappeared after six seconds, and only
    // `show(..., { duration: 0 })` worked. An empty attribute is not null:
    // `Number("")` is 0, and `<lt-toast duration>` kept the messages.
    const raw = this.getAttribute("duration")
    if (raw === null || raw.trim() === "") return DEFAULT_DURATION
    const value = Number(raw)
    return Number.isFinite(value) && value >= 0 ? value : DEFAULT_DURATION
  }

  set duration(value: number) {
    this.setAttribute("duration", String(value))
  }

  /**
   * The element focus came from before it entered a message. If the last
   * message is removed while it has focus, focus goes back there. Before, it
   * fell to `body`, and the next Tab started at the top of the page. If
   * focus came from a screen reader or F6, the origin is not known, and focus
   * still falls.
   */
  private focusOrigin: HTMLElement | null = null

  private rememberOrigin = (event: FocusEvent): void => {
    const from = event.relatedTarget
    if (from instanceof HTMLElement && !this.contains(from)) {
      this.focusOrigin = from
    }
  }

  /**
   * Focus left the region for somewhere else. Then the origin is stale:
   * without this, focus later came back to an element the user left long
   * ago, and the page scrolled there. Not when `relatedTarget` is `null`,
   * because that is also what happens when the message with focus is
   * removed.
   */
  private forgetOrigin = (event: FocusEvent): void => {
    const to = event.relatedTarget
    if (to instanceof Node && !this.contains(to)) this.focusOrigin = null
  }

  /**
   * Whether focus is in the element. Read from the component's root node,
   * not from `document`: when the region is in a shadow root, as in every
   * preview in the documentation, `document.activeElement` points to the
   * shadow host. Then it looked as if no message had focus, and focus fell
   * to `body` instead of to the neighbouring message or where it came from.
   */
  private holdsFocus(element: Element): boolean {
    const root = this.getRootNode() as Document | ShadowRoot
    return element.contains(root.activeElement)
  }

  private restoreFocus(): void {
    const origin = this.focusOrigin
    this.focusOrigin = null
    // A restore, not a navigation: the page must not scroll.
    if (origin?.isConnected) origin.focus({ preventScroll: true })
  }

  /**
   * The messages `show()` made that are still live, in the order they stand
   * in the region: the newest first.
   */
  private own: HTMLElement[] = []

  private childObserver?: MutationObserver

  /**
   * Puts back the messages an update took out of the region.
   *
   * A morph that does not know `data-ignore-morph` removes what the server
   * did not send, and the messages are exactly that: the user lost a
   * message they had not read. Only `dismiss()`, `clear()` and the timer end
   * a message `show()` made, so one that is missing goes back where it
   * stood. A message someone else wrote into the region is theirs to take
   * away, and is left gone.
   */
  private restoreMessages(): void {
    // From the last to the first, so that a message finds the ones that
    // stood after it already back.
    for (let index = this.own.length - 1; index >= 0; index--) {
      const message = this.own[index]
      if (!message || message.parentNode === this) continue
      this.insertBefore(message, this.placeFor(message))
    }
    // The status element too, last, where it is made, once there is one.
    if (this.status && this.status.parentNode !== this) this.statusElement()
    this.stood = [...this.children]
  }

  /**
   * What stood in the region the last time it was at rest, the component's
   * own messages and others alike. It is what says where a message that was
   * taken stood.
   */
  private stood: Element[] = []

  /**
   * The node a message that was taken goes back in front of: the nearest
   * one that stood after it and is still there, otherwise right after the
   * nearest one that stood before it. When nothing it stood among is left,
   * it goes first, where `show()` puts a message.
   */
  private placeFor(message: HTMLElement): Node | null {
    const at = this.stood.indexOf(message)
    if (at !== -1) {
      for (const after of this.stood.slice(at + 1)) {
        if (after.parentNode === this) return after
      }
      for (const before of this.stood.slice(0, at).reverse()) {
        if (before.parentNode === this) return before.nextSibling
      }
    }
    return this.firstChild
  }

  /**
   * One listener for every close button in the region, not one per
   * message. A message the server patched in, or one that came back with
   * the page from the history, was not made by `show()` here, and its close
   * button did nothing.
   */
  private closeFromClick = (event: MouseEvent): void => {
    if (!(event.target instanceof Element)) return
    const close = event.target.closest(`.${TOAST_CLOSE_CLASS}`)
    const message = close?.closest<HTMLElement>(`.${TOAST_MESSAGE_CLASS}`)
    if (message && this.contains(message)) this.dismiss(message)
  }

  disconnectedCallback(): void {
    this.removeEventListener("focusin", this.rememberOrigin)
    this.removeEventListener("focusout", this.forgetOrigin)
    this.removeEventListener("click", this.closeFromClick, true)
    this.childObserver?.disconnect()
    this.childObserver = undefined
    this.focusOrigin = null
  }

  connectedCallback(): void {
    this.addEventListener("focusin", this.rememberOrigin)
    this.addEventListener("focusout", this.forgetOrigin)
    // In the capture phase, so an app that stops the click inside the
    // message does not leave its close button dead.
    this.addEventListener("click", this.closeFromClick, true)
    // First, so a status element in the markup is the one put back.
    this.adoptStatus()
    // The region may have been emptied while it was out of the document.
    this.restoreMessages()
    this.childObserver?.disconnect()
    this.childObserver = new MutationObserver((records) => {
      this.restoreMessages()
      this.followOthers(records)
    })
    // The whole tree, for a text the server changes inside a message.
    this.childObserver.observe(this, {
      childList: true,
      subtree: true,
      characterData: true,
    })
    // The class carries the position. It is set here too, so a region
    // without a builder function, or registered under another name, ends up
    // in the corner.
    this.classList.add(TOAST_CLASS)
    // What the messages there now say is not news.
    for (const message of this.querySelectorAll<HTMLElement>(
      `:scope > .${TOAST_MESSAGE_CLASS}`,
    ))
      if (!this.said.has(message)) this.said.set(message, textOf(message))
    this.warnIfLive()
  }

  /*
   * A warning, never a removal: the attributes are the markup's, and taking
   * them away would fight the framework or morph that wrote them. On
   * connect, and again on each message, for one a framework sets later.
   */
  private warnIfLive(): void {
    const live = LIVE.filter((name) => this.hasAttribute(name))
    if (live.length > 0)
      warnAboutMarkup(
        this,
        `the region has ${live.join(", ")}, as lt.toast() wrote before 1.0. ` +
          "The component announces each message through a status element of " +
          "its own, and with the region live as well, a screen reader reads " +
          "the message twice, the second time with its close button. Take " +
          "the attributes away.",
        () => LIVE.some((name) => this.hasAttribute(name)),
      )
  }

  /**
   * The component's status element, made with the first message to
   * announce and put back last in the region when an update took it. It is
   * made with its role, since Safari does not take in a role set on a node
   * that already exists until something else in the tree changes (Safari
   * 27.2), and a node inserted with it is taken in.
   */
  private status?: HTMLElement

  /** When the status element was last put in the region. */
  private statusSince = 0

  /**
   * Takes over a status element that is in the markup, as in a region
   * copied from the page: htmx keeps a copy for the history, and brings it
   * back with Back. Its lines are from another page and would stay for
   * good, since no timer of this one takes them away, so they go. Without
   * this the region got a second status element.
   */
  private adoptStatus(): void {
    if (this.status?.parentNode === this) return
    const [found, ...copies] = this.querySelectorAll<HTMLElement>(
      `:scope > .${TOAST_STATUS_CLASS}`,
    )
    // More than one copy would leave the others live, with their old text.
    for (const copy of copies) if (copy !== this.status) copy.remove()
    if (!found || found === this.status) return
    for (const line of [...found.childNodes]) line.remove()
    // What is missing, as on one written by hand.
    for (const [name, value] of STATUS_ATTRIBUTES)
      if (!found.hasAttribute(name)) found.setAttribute(name, value)
    this.status = found
    this.statusSince = performance.now()
  }

  private statusElement(): HTMLElement {
    let status = this.status
    // A morph that took the class made the node into something else.
    if (!status?.classList.contains(TOAST_STATUS_CLASS)) {
      status = document.createElement("div")
      // An id the server never sends, as on a message: idiomorph matches a
      // node without one to the server's first node of the same tag, and
      // made the status element into the server's message.
      status.id = uniqueId("lt-toast-status")
      status.className = TOAST_STATUS_CLASS
      for (const [name, value] of STATUS_ATTRIBUTES)
        status.setAttribute(name, value)
      this.status = status
    }
    if (status.parentNode !== this) {
      this.append(status)
      this.statusSince = performance.now()
    }
    return status
  }

  /** The text in the status element for each message, while it is there. */
  private spoken = new Map<HTMLElement, HTMLElement>()

  /**
   * The text each message had when it was last announced, or when the
   * region found it. A change the server makes that leaves the text as it
   * was, as a morph that writes the same text again, is no news.
   */
  private said = new WeakMap<Element, string>()

  /** The lines waiting for the status element to settle, in order. */
  private waiting: Array<[message: HTMLElement, line: HTMLElement]> = []

  private writeTimer?: number

  /** Has a screen reader read the text of `message`, and not its button. */
  private announce(message: HTMLElement): void {
    const text = textOf(message)
    if (text === "" || this.said.get(message) === text) return
    this.said.set(message, text)
    // A new text for the same message takes the place of the old one.
    this.silence(message)
    const line = document.createElement("p")
    line.textContent = text
    this.spoken.set(message, line)
    this.waiting.push([message, line])
    if (this.writeTimer === undefined) this.write()
  }

  /**
   * Writes the waiting lines into the status element, at once when it has
   * stood in the region long enough, otherwise once it has.
   */
  private write = (settled = false): void => {
    this.writeTimer = undefined
    const since = this.statusSince
    const status = this.statusElement()
    // A timer that fired is the wait over, whatever the clock says: with a
    // clock that does not move with the timers, it would wait for ever.
    const wait = this.statusSince + SETTLE - performance.now()
    if ((!settled || this.statusSince !== since) && wait > 0) {
      this.writeTimer = window.setTimeout(() => this.write(true), wait)
      return
    }
    for (const [message, line] of this.waiting.splice(0)) {
      // Silenced while it waited.
      if (this.spoken.get(message) !== line) continue
      status.append(line)
      window.setTimeout(() => {
        if (this.spoken.get(message) === line) this.silence(message)
      }, ANNOUNCED_FOR)
    }
  }

  /** Takes the text of `message` out of the status element. */
  private silence(message: HTMLElement): void {
    this.spoken.get(message)?.remove()
    this.spoken.delete(message)
  }

  /** The message a record inside the region is in, if it is in one. */
  private messageAround(node: Node): HTMLElement | null {
    const element = node instanceof Element ? node : node.parentElement
    const message = element?.closest<HTMLElement>(`.${TOAST_MESSAGE_CLASS}`)
    return message?.parentNode === this ? message : null
  }

  /**
   * A message someone else wrote into the region, as a server does, is
   * announced as it comes, and its text goes with it. The component's own
   * are announced by `show()`, and an update that takes one and the
   * component that puts it back are no news. A new text inside a message
   * is announced, whoever wrote it.
   */
  private followOthers(records: MutationRecord[]): void {
    for (const record of records) {
      if (record.target !== this) {
        // The component's own lines in the status element are not news.
        if (this.status?.contains(record.target)) continue
        const message = this.messageAround(record.target)
        if (message) this.announce(message)
        continue
      }
      for (const node of record.addedNodes)
        if (
          node instanceof HTMLElement &&
          node.classList.contains(TOAST_MESSAGE_CLASS) &&
          !this.own.includes(node) &&
          node.parentNode === this
        )
          this.announce(node)
      for (const node of record.removedNodes)
        if (
          node instanceof HTMLElement &&
          !this.own.includes(node) &&
          node.parentNode !== this
        )
          this.silence(node)
    }
  }

  /** Shows a message, and returns the element it was put in. */
  show(message: string, options: ShowOptions = {}): HTMLElement {
    this.warnIfLive()
    const {
      color = "neutral",
      duration = this.duration,
      closeLabel = this.closeLabel,
    } = options

    const toast = document.createElement("div")
    toast.className = TOAST_MESSAGE_CLASS
    /*
     * An id of its own, which the server never sends. idiomorph matches a
     * node without an id to one of the same tag. Before, a message the
     * server wrote into the region was morphed into this one: its text went
     * out on this message's timer and came back when the server removed it.
     * With an id idiomorph leaves this node alone, and the component puts it
     * back if the morph took it.
     */
    toast.id = uniqueId("lt-toast-message")
    // An unknown colour gives no border, instead of a `data-color` without a rule.
    if (isToastColor(color) && color !== "neutral") toast.dataset.color = color

    const text = document.createElement("span")
    text.textContent = message
    toast.append(text)

    const close = document.createElement("button")
    close.type = "button"
    close.className = TOAST_CLOSE_CLASS
    close.setAttribute("aria-label", closeLabel)
    close.textContent = "×"
    toast.append(close)

    // Anything an update took in this same turn goes back first, so the
    // new message is placed among all of them.
    this.restoreMessages()
    this.own.unshift(toast)
    this.prepend(toast)
    // Now, not when the observer comes round: an update can take the
    // message in the same turn.
    this.stood = [...this.children]
    this.announce(toast)

    // A number written as text, as a Datastar expression or a data
    // attribute gives it, is the number.
    const time = Number(duration)
    if (time > 0 && Number.isFinite(time)) {
      /*
       * The time only runs while neither the mouse nor focus is in the
       * message, so the user can read it and reach the close button, and
       * the message goes when it has been let go for its whole duration.
       * Whether it is held is asked of the browser, and not followed from
       * `mouseenter` and `mouseleave`: WebKit sends none for a message an
       * update took and the component put back, and sends `mouseleave`
       * while `:hover` still holds when a message slides from under a
       * resting pointer. The `:hover` is in `:is()`, because a bare one
       * never matches in a page without a doctype.
       */
      const look = Math.min(250, time / 4)
      // Since when it has been free, from the first look that finds it so.
      let free: number | undefined = performance.now()
      const tick = () => {
        if (!this.own.includes(toast)) return
        if (toast.matches(":is(:hover), :focus-within")) {
          free = undefined
        } else {
          free ??= performance.now()
          if (performance.now() - free >= time) return this.dismiss(toast)
        }
        window.setTimeout(tick, look)
      }
      window.setTimeout(tick, look)
    }

    return toast
  }

  /** Removes a message. */
  dismiss(toast: HTMLElement): void {
    // A message of the component's own is live until this runs, also when
    // an update has just taken it out of the region: the app asked for it
    // to go, and it must not be put back.
    const index = this.own.indexOf(toast)
    if (index === -1 && !this.contains(toast)) return
    if (index !== -1) this.own.splice(index, 1)

    /*
     * If focus was in the message, as on the close button after Enter, it
     * would otherwise fall to `body`, and the next Tab starts at the top of
     * the page. The neighbouring message is the nearest place to continue
     * from: the one below, otherwise the one above.
     */
    const hadFocus = this.holdsFocus(toast)
    // A message, and not the status element after the last one.
    const isMessage = (node: Element | null) =>
      node?.classList.contains(TOAST_MESSAGE_CLASS) ? node : null
    const neighbour =
      isMessage(toast.nextElementSibling) ??
      isMessage(toast.previousElementSibling)
    toast.remove()
    this.silence(toast)
    if (hadFocus) {
      const next = neighbour?.querySelector<HTMLElement>(
        `.${TOAST_CLOSE_CLASS}`,
      )
      if (next) next.focus()
      else this.restoreFocus()
    }

    this.dispatchEvent(
      new CustomEvent("toast-dismiss", { bubbles: true, composed: true }),
    )
  }

  /** Removes all the messages. */
  clear(): void {
    if (this.holdsFocus(this)) this.restoreFocus()
    this.own = []
    for (const toast of this.querySelectorAll<HTMLElement>(
      `.${TOAST_MESSAGE_CLASS}`,
    )) {
      toast.remove()
      this.silence(toast)
    }
  }
}

export function defineLtToast(tagName: string = LT_TOAST_TAG): void {
  defineElement(tagName, LtToast)
}

/**
 * `element.show()`, but waits for `defineLtToast()` to have run first.
 *
 * See `whenUpgraded` for why: a call before the registration hit a plain
 * `HTMLElement` without `show`.
 */
export async function showToast(
  element: Element,
  message: string,
  options: ShowOptions = {},
): Promise<HTMLElement> {
  const toast = await whenUpgraded<LtToast>(element)
  return toast.show(message, options)
}
