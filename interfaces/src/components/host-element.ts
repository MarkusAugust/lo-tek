/**
 * The base the web components inherit from, and their registration.
 *
 * `HTMLElement` and `customElements` only exist in the browser. A
 * `class X extends HTMLElement` is evaluated when the module loads, so a
 * server that only wanted `lt.button()` from the package stopped with
 * "HTMLElement is not defined" before it got that far. That hit nine of the
 * entry points, the main entry included, and made the package useless in
 * exactly the situation it is built for: the server writing the markup.
 *
 * The fallback is an empty class. It is never used for anything, because
 * without `customElements` nothing is registered, and without registration
 * the browser never creates an instance. It only exists so the module can
 * load.
 *
 * In the browser the base does one thing: it adopts the properties a script
 * set before the registration, see `adoptPropertiesSetBeforeUpgrade()`.
 */

export const HostElement =
  typeof HTMLElement === "undefined"
    ? (class {} as unknown as typeof HTMLElement)
    : (class extends HTMLElement {
        constructor() {
          super()
          // Here the own properties are exactly what a script set before the
          // upgrade: the component's own fields are assigned after `super()`
          // returns. An element created after the registration has none, and
          // costs nothing.
          const names = Object.getOwnPropertyNames(this)
          if (names.length === 0) return
          const pending = holdPropertiesSetBeforeUpgrade(this, names)
          if (pending.size === 0) return
          // Written in a microtask, not here: the field initialisers run
          // after `super()`, and a setter that notes something on the
          // instance, as `<lt-popover>` does with `open`, would have been
          // overwritten by them. By the microtask the whole constructor and
          // the upgrade's `connectedCallback` are done.
          queueMicrotask(() => {
            for (const [name, value] of pending) {
              Reflect.deleteProperty(this, name)
              ;(this as unknown as Record<string, unknown>)[name] = value
            }
          })
        }
      } as unknown as typeof HTMLElement)

/**
 * Takes the properties a script set on the element before it was upgraded out
 * of the way, so they can be written through the component's setters.
 *
 * `dialog.open = true` from a script that runs before `defineLt()` lands on a
 * plain `HTMLElement`, and becomes an own data property. When the element is
 * upgraded, that property shadows the accessor on the prototype: the
 * attribute is never set, and every later write, `dialog.open = false`
 * included, goes to the shadow and never reaches the setter. Tested against
 * `dist` on 2026-11-01: the setters were dead for the rest of the element's
 * life.
 *
 * Each such property is replaced by a stand-in for the time until the
 * microtask that writes the value. A read goes to the getter, so the
 * component's first `sync()` sees the attribute and not the script's value:
 * when it saw the value, it opened a dialog the script closed again right
 * after the registration, and the write of `false` then removed an attribute
 * that was never there, so nothing closed the dialog (found by GitHub's
 * review). A write goes to the setter and cancels the adoption, so the last
 * write wins. The values returned are what the microtask writes.
 *
 * Only a property with a setter somewhere on the prototype chain is taken;
 * anything else a script put on the element stays as it is. A property set
 * after the upgrade is never an own property, so there is nothing to do for
 * an element created once the registration is there. A property someone made
 * non-configurable cannot be moved out of the way, and is left shadowing the
 * setter, as before. (Documented: the "lazy properties" pattern in Google's
 * custom elements best practices.)
 */
function holdPropertiesSetBeforeUpgrade(
  element: HTMLElement,
  names: readonly string[],
): Map<string, unknown> {
  const pending = new Map<string, unknown>()
  for (const name of names) {
    const own = Object.getOwnPropertyDescriptor(element, name)
    if (!own || !("value" in own) || !own.configurable) continue
    const accessor = accessorOnPrototype(element, name)
    if (!accessor?.set) continue
    const { get, set } = accessor
    pending.set(name, own.value)
    Object.defineProperty(element, name, {
      configurable: true,
      enumerable: true,
      get: () => get?.call(element),
      set: (value: unknown) => {
        pending.delete(name)
        Reflect.deleteProperty(element, name)
        set.call(element, value)
      },
    })
  }
  return pending
}

function accessorOnPrototype(
  element: object,
  name: string,
): PropertyDescriptor | undefined {
  for (
    let proto = Object.getPrototypeOf(element);
    proto !== null;
    proto = Object.getPrototypeOf(proto)
  ) {
    const descriptor = Object.getOwnPropertyDescriptor(proto, name)
    if (descriptor) return descriptor
  }
  return undefined
}

/*
 * The types of the events, such as `dialog-toggle` with `detail.open`. Every
 * web component inherits from here, so the types come with all their entry
 * points, and `addEventListener` on an element is typed without a separate
 * import.
 */
export type { LtEventMap } from "./events.js"

/**
 * Registers a web component, once, and only in the browser.
 *
 * When `defineLt*` is called from a module that also runs on the server, as
 * in TanStack Start or a server-rendered React app, nothing happens. There is
 * no `customElements` there to register in.
 *
 * A constructor can only be in the registry once. If the class is already
 * there under another name, a subclass is registered:
 * `defineLtToast("app-toast")` followed by `defineLt()` otherwise threw
 * NotSupportedError on `lt-toast`, and the components after it in the list
 * were never registered. With the subclass both names work, and `instanceof`
 * holds for both.
 */
export function defineElement(
  tagName: string,
  element: CustomElementConstructor,
): void {
  if (typeof customElements === "undefined") return
  if (customElements.get(tagName)) return
  if (isRegistered(element)) {
    customElements.define(tagName, class extends element {})
    return
  }
  try {
    customElements.define(tagName, element)
  } catch (error) {
    // The fallback for browsers without `getName`: the name is free, so a
    // NotSupportedError here means the constructor is already in use.
    if (!(error instanceof DOMException && error.name === "NotSupportedError"))
      throw error
    customElements.define(tagName, class extends element {})
  }
}

/**
 * Whether the constructor is already in the registry, under any name.
 * `getName` arrived in Chrome 117, Firefox 116 and Safari 17; without it the
 * answer is `false`, and `define` reports the problem itself.
 */
function isRegistered(element: CustomElementConstructor): boolean {
  if (typeof customElements.getName !== "function") return false
  return customElements.getName(element) !== null
}

/** The `style` attribute as it stood after a component last wrote inline. */
const styleRead = new WeakMap<Element, string | null>()

/**
 * Makes sure the component hears it when the `style` it just wrote inline is
 * taken off the element. Called after the writes.
 *
 * WebKit does not report the removal of a `style` attribute that only exists
 * through the style object: one nothing has read as an attribute. Reading it
 * makes it one, but WebKit stops making a read whose answer nobody uses, so
 * the answer is kept here. A morph reads the attributes before it takes one
 * off and is heard either way; this is for a bare `removeAttribute("style")`.
 * Chromium reports both.
 */
export function hearStyleTaken(element: Element): void {
  styleRead.set(element, element.getAttribute("style"))
}

/**
 * Sets an attribute, but only when the value actually differs.
 *
 * The components observe the attributes they set themselves, so they can set
 * them back after a patch. Writing a value that is already there counts as a
 * change, so the observer calls itself, writes again, and the microtask queue
 * never empties. The page freezes, and a test run hangs without an error: no
 * stack trace, no assertion, just silence. That is why no test can catch it,
 * and why writes go through one function all the components use.
 *
 * `null` removes the attribute.
 */
export function setAttr(
  element: Element,
  name: string,
  value: string | null | undefined,
): void {
  if (value === null || value === undefined) {
    if (element.hasAttribute(name) && mayWrite(element, name))
      element.removeAttribute(name)
  } else if (element.getAttribute(name) !== value && mayWrite(element, name)) {
    element.setAttribute(name, value)
  }
}

/**
 * How many times a component may write one attribute on one element in one
 * task before it takes it for a fight with another writer.
 *
 * Datastar's `data-attr:<name>` writes the signal's value back whenever
 * anything else changes the attribute, and a component puts its own value
 * back whenever anything else changes it. Bound to an attribute a component
 * writes, as `data-attr:aria-invalid` on a field's control or
 * `data-attr:open` on `<lt-popover>` without `server-controlled`, the two
 * wrote it back and forth in a chain of observer callbacks that never
 * yields, and the page froze without a word. Past the bound the component
 * gives way for good on that element, as it does under `server-controlled`,
 * since it cannot win, and says so once.
 *
 * A component answers an update once per round. Updates written one after
 * the other in one task are answered once, when they are done; updates that
 * come in microtasks, as from a stream whose chunks are all there already,
 * are answered once each, and a hundred of them in one task is where the
 * bound lies. A count that is reset in the next task cannot tell a fight from
 * such a burst any other way.
 *
 * The next task is a message on a `MessageChannel`, not `setTimeout()`: a
 * test that fakes the timers took the reset, and once the fake clock was
 * thrown away the count was never reset again, and a field gave up after a
 * hundred ordinary changes.
 */
const FIGHT = 100
let writes: Map<Element, Map<string, number>> | undefined
let nextTask: MessagePort | undefined
const givenWay = new WeakMap<Element, Set<string>>()

/**
 * Whether the component has given way on `name` on `element`: the attribute
 * is the other writer's now, and a component that reads its state from it
 * keeps its own word instead.
 */
export function gaveWay(element: Element, name: string): boolean {
  return givenWay.get(element)?.has(name) ?? false
}

function mayWrite(element: Element, name: string): boolean {
  // The mark follows the attributes it names, and is written once for each
  // of them in a round: it stops when they do.
  if (name === WRITTEN) return true
  const given = givenWay.get(element)
  if (given?.has(name)) return false
  if (!writes) {
    writes = new Map()
    if (!nextTask) {
      const channel = new MessageChannel()
      channel.port1.onmessage = () => {
        writes = undefined
      }
      nextTask = channel.port2
    }
    nextTask.postMessage(null)
  }
  let counts = writes.get(element)
  if (!counts) {
    counts = new Map()
    writes.set(element, counts)
  }
  const count = (counts.get(name) ?? 0) + 1
  counts.set(name, count)
  if (count <= FIGHT) return true
  givenWay.set(element, (given ?? new Set()).add(name))
  warnAboutMarkup(
    element,
    `something else keeps writing ${name} back each time the web ` +
      "component writes it, as Datastar's data-attr does on an attribute " +
      `the component writes. The component has stopped writing ${name} ` +
      "on this element, and the other value stands. Bind what the " +
      "component reads instead, such as hidden on an error text, or open " +
      "on <lt-popover> with server-controlled.",
    () => true,
  )
  return false
}

/**
 * The attribute a component marks what it wrote with: the names of the
 * attributes on the element whose value is the component's, separated by
 * spaces.
 *
 * Some attributes are both the server's and the component's: `aria-invalid`
 * on a field, `aria-selected` on a tab. To tell the server's word from its
 * own echo, a component remembered the value it wrote, and read anything
 * else as the server's. A server that sent the same value was never seen: a
 * morph does not touch an attribute whose value is already right, and the
 * component took the server's `aria-invalid="true"` for its own and removed
 * it. The mark is what a morph does touch. The server never sends it, so a
 * morph from the server removes it, and an attribute without the mark is the
 * server's, whatever its value. A script that changes the element without a
 * morph leaves the mark, and is seen as before, by the value.
 *
 * Only what differs from the server's word is marked. A value that is the
 * server's has nothing to tell apart, and markup that is already right, as
 * React renders `lt.tabs()` with the state, must not be touched: hydration
 * reports every attribute it did not render.
 */
export const WRITTEN = "data-lt-written"

/**
 * Marks `name` on `element` as the component's when `mine`, that is, when
 * what the component wrote differs from the server's word, and removes the
 * mark otherwise.
 */
export function markWritten(
  element: Element,
  name: string,
  mine: boolean,
): void {
  const marked = new Set(
    (element.getAttribute(WRITTEN) ?? "").split(/\s+/).filter(Boolean),
  )
  if (mine) marked.add(name)
  else marked.delete(name)
  setAttr(
    element,
    WRITTEN,
    marked.size > 0 ? [...marked].sort().join(" ") : null,
  )
}

/**
 * Warns when `element` carries a mark no component on the page wrote: the
 * mark is in the markup it was given, copied into a template from
 * the browser's developer tools. A morph then never removes it, and the
 * component takes the server's word for its own echo again. Called where the
 * component meets the element for the first time; the check cannot wait, so
 * the warning is not checked again when the page has settled.
 */
export function warnAboutCopiedMark(host: Element, element: Element): void {
  const mark = element.getAttribute(WRITTEN)
  if (mark === null) return
  // A component on this page wrote every attribute the mark names, so the
  // mark is not copied from a template. A component never writes it empty.
  const marked = mark.split(/\s+/).filter(Boolean)
  if (
    marked.length > 0 &&
    marked.every((name) => notes.get(element)?.has(name))
  )
    return
  warnAboutMarkup(
    host,
    `found ${WRITTEN} in the markup it was given. The browser writes the ` +
      "attribute to tell the component's own values from the server's; " +
      "copied into a template, it makes the component take what the " +
      "server sends for its own. Remove it from the template.",
    () => true,
  )
}

/**
 * Whether the component's mark for `name` is still on `element`: no morph
 * from the server has been there since the component wrote it.
 */
export function stillMarked(element: Element, name: string): boolean {
  return (element.getAttribute(WRITTEN) ?? "").split(/\s+/).includes(name)
}

/**
 * What a web component wrote on a node, and what the server had said there.
 *
 * Some attributes are both the server's and the component's, and the
 * component must read the server's word back without taking its own echo
 * for it. The question was answered in seven ways across the components,
 * and the model tests found bugs in five classes there. This is the rule
 * for them to share, and field uses it: per node and attribute, the value
 * the component wrote and the server's word it wrote it against.
 *
 * The memory is the page's: one note per node and attribute, in a
 * `WeakMap`, so a node that is gone for good takes its notes with it. Each
 * note says which host wrote it, and a host reads another host's note as its
 * own, since what stands on a node moved to it is the first host's echo, and
 * only the note holds the server's word under it. Before, each host had a
 * memory of its own and took that echo for the server's word: a control
 * moved out of an invalid field stayed invalid. A memory that replaces an
 * earlier one of the same host, as tabs does when the server answers, does
 * not read the earlier one's notes. Two hosts that write the same attribute
 * on the same node share its note, and the last write stands.
 */
export interface Ownership {
  /** Whether the component, or another host, has written `name` on `element` before. */
  knows(element: Element, name: string): boolean
  /**
   * The server's word for `name` on `element`: what stands there when the
   * component has never written it, or when it differs from what the
   * component wrote, or when a morph has removed the mark since; otherwise
   * the server's word the component wrote against. With `presence` the
   * attribute is compared by whether it is there, so `data-optional="true"`
   * and `data-optional` are the same; a `flag` is compared so too.
   */
  serverWord(
    element: Element,
    name: string,
    options?: { flag?: boolean; presence?: boolean },
  ): string | null
  /**
   * Writes `value` for `name` on `element`, through `setAttr` or, for a
   * `flag`, `setFlag`, and notes it against the server's word, compared by
   * presence for a `flag` or with `presence`. With `mark`,
   * the attribute is marked as the component's when the value differs from
   * the server's, so a morph that removes the mark is seen as the server
   * speaking.
   */
  write(
    element: Element,
    name: string,
    value: string | null,
    options?: {
      /**
       * The server's word the value was written against. Left out for an
       * attribute the component never reads back as the server's, such as
       * `for` written from the control's id: then nothing is remembered as
       * the server's, and a later read sees what stands there.
       */
      server?: string | null
      mark?: boolean
      flag?: boolean
      presence?: boolean
    },
  ): void
  /**
   * What the component, or another host, last wrote for `name` on
   * `element`, or `undefined`.
   */
  written(element: Element, name: string): string | null | undefined
  /**
   * Forgets what the component wrote for `name` on `element`: the server has
   * taken the attribute over, and the same value later is the server's. The
   * mark goes too, so the markup does not say a value the server owns is
   * the component's.
   */
  forget(element: Element, name: string): void
  /**
   * Removes `name` from `element` and forgets it in the same step, for an
   * attribute the component wrote and no longer wants. Removing without
   * forgetting left the component believing the attribute was its own, and
   * it could later remove one the server had written.
   */
  release(element: Element, name: string, options?: { flag?: boolean }): void
  /**
   * Whether a morph from the server has been there since the component
   * wrote `name` on `element`: it marked a value that differed from the
   * server's word, and the mark is gone. A value that did not differ had no
   * mark to lose, and its absence says nothing.
   */
  lost(element: Element, name: string): boolean
}

interface Note {
  written: string | null
  /** `undefined` when the write gave no server's word. */
  server: string | null | undefined
  marked: boolean
  /** Compared by whether it is there, as the write said. */
  presence: boolean
  /** The memory that wrote the note, and the host it belongs to. */
  by: { host: object }
}

/** What every component on the page wrote, per node and attribute. */
const notes = new WeakMap<Element, Map<string, Note>>()

/**
 * A key per host, so a note does not keep a host alive that the page has
 * let go of.
 */
const hostKeys = new WeakMap<object, object>()

/** `host` is the web component the memory belongs to. */
export function ownership(host: object): Ownership {
  let key = hostKeys.get(host)
  if (!key) {
    key = {}
    hostKeys.set(host, key)
  }
  const self = { host: key }
  /** The note for `name` on `element`, if this memory wrote it or another host did. */
  const note = (element: Element, name: string) => {
    const found = notes.get(element)?.get(name)
    return found && (found.by === self || found.by.host !== key)
      ? found
      : undefined
  }
  /** Forgets the note, and the mark with it. */
  const forget = (element: Element, name: string) => {
    const found = note(element, name)
    if (!found) return
    if (found.marked) markWritten(element, name, false)
    const attributes = notes.get(element)
    attributes?.delete(name)
    if (attributes?.size === 0) notes.delete(element)
  }
  // By presence, a value is "" when the attribute is there and null when not.
  const byPresence = (value: string | null) => (value === null ? null : "")
  const read = (element: Element, name: string, presence: boolean) =>
    presence
      ? byPresence(element.getAttribute(name))
      : element.getAttribute(name)
  return {
    knows: (element, name) => Boolean(note(element, name)),
    serverWord(element, name, { flag, presence } = {}) {
      const known = note(element, name)
      // The comparison the write used, so a read that forgets the option
      // still knows the component's own echo.
      const now = read(
        element,
        name,
        known?.presence ?? Boolean(flag || presence),
      )
      if (!known || known.server === undefined) return now
      // The server's when the value is another, or, for an attribute written
      // with the mark, when a morph from the server has been there since
      // (`WRITTEN`). Without the mark, only a value that differs from the
      // component's own says the server spoke.
      return now !== known.written ||
        (known.marked && !stillMarked(element, name))
        ? now
        : known.server
    },
    write(element, name, value, { server, mark, flag, presence } = {}) {
      if (flag) setFlag(element, name, value !== null)
      else setAttr(element, name, value)
      const compared = Boolean(flag || presence)
      // Both sides in the same form, so `disabled="disabled"` from the
      // server and the component's `disabled` are the same word.
      const written = compared ? byPresence(value) : value
      const said =
        server === undefined
          ? undefined
          : compared
            ? byPresence(server)
            : server
      // The mark says the value differs from the server's word, so without
      // one there is nothing to mark against.
      if (mark && said !== undefined)
        markWritten(element, name, written !== said)
      let attributes = notes.get(element)
      if (!attributes) {
        attributes = new Map()
        notes.set(element, attributes)
      }
      attributes.set(name, {
        written,
        server: said,
        marked: Boolean(mark),
        presence: compared,
        by: self,
      })
    },
    written: (element, name) => note(element, name)?.written,
    forget,
    release(element, name, { flag } = {}) {
      if (flag) setFlag(element, name, false)
      else setAttr(element, name, null)
      forget(element, name)
    },
    lost(element, name) {
      const known = note(element, name)
      return Boolean(
        known?.marked &&
          known.server !== undefined &&
          known.written !== known.server &&
          !stillMarked(element, name),
      )
    },
  }
}

/**
 * Whether `element` has a name from `aria-labelledby` or `aria-label`. A
 * blank one names nothing. The rule `nameFromHeading()` reads by, for the
 * warnings about an element without a name.
 */
export function hasName(element: Element): boolean {
  return Boolean(
    element.getAttribute("aria-labelledby")?.trim() ||
      element.getAttribute("aria-label")?.trim(),
  )
}

/**
 * Names `element` from a heading with `aria-labelledby`, unless the server
 * named it, and says how it is named.
 *
 * - `"server"`: an `aria-labelledby` the component did not write, or wrote
 *   and the server has sent since. It stays, and the component forgets its
 *   own.
 * - `"label"`: the server gave an `aria-label`, which `aria-labelledby` would
 *   otherwise win over. The component lets go of its own.
 * - `"heading"`: `heading()` gave an id, and `aria-labelledby` points at it,
 *   written with the mark, so a morph that sends the same id makes it the
 *   server's. It follows a heading a patch replaced.
 * - `"none"`: no name and no heading. The component lets go of its own, and
 *   the caller says so with `warnAboutMarkup`.
 *
 * A blank `aria-labelledby` or `aria-label` names nothing, so it counts as
 * missing. `heading()` is only called when the server has not named the
 * element, so a caller that gives the heading an id does so only then.
 * dialog, session-timeout and error-summary name themselves through it,
 * and `host` is the web component that says so when the markup came with
 * the mark copied in.
 */
export function nameFromHeading(
  own: Ownership,
  host: Element,
  element: Element,
  heading: () => string | null,
): "server" | "label" | "heading" | "none" {
  const NAME = "aria-labelledby"
  if (!own.knows(element, NAME)) warnAboutCopiedMark(host, element)
  const labelledBy = element.getAttribute(NAME)?.trim() || null
  const label = element.getAttribute("aria-label")?.trim() || null
  const ours =
    labelledBy !== null &&
    own.knows(element, NAME) &&
    own.serverWord(element, NAME) === null
  if (labelledBy !== null && !ours) {
    own.forget(element, NAME)
    return "server"
  }
  if (label !== null) {
    if (ours) own.release(element, NAME)
    return "label"
  }
  const id = heading()
  if (!id) {
    if (ours) own.release(element, NAME)
    return "none"
  }
  own.write(element, NAME, id, { server: null, mark: true })
  return "heading"
}

/**
 * A `MutationObserver` a web component starts on a node and stops again.
 *
 * Started again on another node, it stops watching the old one first, so a
 * node the server has replaced does not go on calling the component. field
 * watches through it.
 *
 * A filter always includes the mark `ownership()` writes: a morph removes it,
 * and the component must put it back, or the same markup gives another page.
 * Field and tabs each listed it by hand.
 */
export function watcher(
  callback: (records: MutationRecord[]) => void,
  options: MutationObserverInit,
): {
  start(target: Node): void
  stop(): void
  /** Whether it was started and not stopped since. */
  readonly watching: boolean
} {
  const filter = options.attributeFilter
  const init =
    filter && !filter.includes(WRITTEN)
      ? { ...options, attributeFilter: [...filter, WRITTEN] }
      : options
  let observer: MutationObserver | undefined
  return {
    get watching() {
      return observer !== undefined
    },
    start(target) {
      observer?.disconnect()
      observer = new MutationObserver(callback)
      observer.observe(target, init)
    },
    stop() {
      observer?.disconnect()
      observer = undefined
    },
  }
}

/**
 * The form a press or a key sends and the browser checks: a press on a button
 * that submits it, or Enter in a field that submits it implicitly through its
 * first submit button. Enter on a button comes as a press, and in a text area
 * it is a new line. A form with `novalidate`, or sent by a button with
 * `formnovalidate`, is sent without stopping on a field, and an app's own
 * `checkValidity()` while it is sent must not move anything.
 */
function sentForm(event: Event): HTMLFormElement | null {
  const target = event.composedPath()[0]
  let form: HTMLFormElement | null = null
  let submitter: HTMLButtonElement | HTMLInputElement | undefined
  if (event instanceof KeyboardEvent) {
    if (
      event.key !== "Enter" ||
      !(target instanceof HTMLInputElement) ||
      NO_IMPLICIT_SUBMISSION.has(target.type)
    )
      return null
    form = target.form
    submitter = form ? defaultButton(form) : undefined
    // Enter sends nothing when the default button is disabled, nor in a
    // form without one that has more than one field of the kind that
    // blocks it.
    if (submitter?.disabled) return null
    if (form && !submitter && blocksEnter(form)) return null
  } else {
    const pressed =
      target instanceof Element ? target.closest("button, input") : null
    if (pressed && submits(pressed)) {
      form = pressed.form
      submitter = pressed
    }
  }
  return form?.noValidate || submitter?.formNoValidate ? null : form
}

/**
 * The form's default button, the first button in the document that submits
 * it, which Enter in a field presses. Not from `form.elements`, which leaves
 * out `<input type="image">`.
 */
function defaultButton(
  form: HTMLFormElement,
): HTMLButtonElement | HTMLInputElement | undefined {
  const root = form.getRootNode() as Document | ShadowRoot
  for (const element of root.querySelectorAll("button, input"))
    if (submits(element) && element.form === form) return element
  return undefined
}

/** Whether an element is a button that submits its form. */
function submits(
  element: Element,
): element is HTMLButtonElement | HTMLInputElement {
  if (element instanceof HTMLButtonElement) return element.type === "submit"
  if (element instanceof HTMLInputElement)
    return element.type === "submit" || element.type === "image"
  return false
}

/** The inputs where Enter does not send the form: buttons and files. */
/**
 * Whether Enter in a form without a submit button sends nothing: it has
 * more than one field of the types that block implicit submission.
 *
 * Documented: https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#field-that-blocks-implicit-submission
 */
function blocksEnter(form: HTMLFormElement): boolean {
  let fields = 0
  for (const element of form.elements)
    if (
      element instanceof HTMLInputElement &&
      BLOCKS_IMPLICIT_SUBMISSION.has(element.type)
    )
      fields += 1
  return fields > 1
}

const BLOCKS_IMPLICIT_SUBMISSION = new Set([
  "text",
  "search",
  "email",
  "url",
  "tel",
  "password",
  "date",
  "month",
  "week",
  "time",
  "datetime-local",
  "number",
])

const NO_IMPLICIT_SUBMISSION = new Set([
  "button",
  "reset",
  "submit",
  "image",
  "file",
])

/**
 * Shows the field a form the reader sent stops on, when a component has hidden
 * what the field is in: a closed record in `<lt-rows>`, the panel of a tab
 * that is not selected in `<lt-tabs>`.
 *
 * The browser cannot focus a hidden field, and does not reveal
 * `hidden="until-found"` for its own validation, so the send stopped with
 * nothing on the screen and a line in the console. Without JavaScript nothing
 * is hidden, and the browser goes to the field. `reveal` shows it and says
 * whether it did. The field then gets the focus in the next task, by which
 * time WebKit has decided that it cannot, unless the app prevented the event
 * to show the message itself.
 *
 * Only the first `invalid` of a form the reader is sending: the browser
 * goes to the first field that is wrong, and the others wait their turn.
 * `checkValidity()`, which an app calls while the reader types or presses
 * another button, sends the same event and must not move anything. A send is
 * a press on a button that submits that form, or Enter in a field of it that
 * submits it. A press on any button and any Enter counted before, and an app
 * that checked the form on a `type="button"`, or on input from Enter in a
 * text area, moved the reader to another panel. `requestSubmit()` from a
 * script is not seen, and is the app's to follow. `invalid` does not leave a
 * shadow root, so it is heard on the host's.
 */
export function formStops(reveal: (field: HTMLElement) => boolean): {
  start(host: Element): void
  stop(): void
} {
  let sending: HTMLFormElement | null = null
  let root: Document | ShadowRoot | undefined
  let view: Window | undefined
  const send = (event: Event): void => {
    const form = sentForm(event)
    if (!form) return
    sending = form
    setTimeout(() => {
      sending = null
    })
  }
  const invalid = (event: Event): void => {
    // The form's own list, which has its form-associated custom elements and
    // the fields tied to it with `form`, as the browser's validation does.
    if (
      !sending ||
      !Array.prototype.includes.call(sending.elements, event.target)
    )
      return
    sending = null
    const field = event.target
    const heardIn = event.currentTarget as Document | ShadowRoot
    if (!(field instanceof HTMLElement) || !reveal(field)) return
    setTimeout(() => {
      if (!event.defaultPrevented && heardIn.activeElement !== field)
        field.focus()
    })
  }
  return {
    start(host) {
      this.stop()
      const at = host.getRootNode()
      root = at instanceof ShadowRoot ? at : documentOf(host)
      view = windowOf(host)
      view.addEventListener("click", send, true)
      view.addEventListener("keydown", send, true)
      root.addEventListener("invalid", invalid, true)
    },
    stop() {
      view?.removeEventListener("click", send, true)
      view?.removeEventListener("keydown", send, true)
      view = undefined
      root?.removeEventListener("invalid", invalid, true)
      root = undefined
      sending = null
    },
  }
}

/**
 * The document a node is in, and the window of that document.
 *
 * Not the global `document` and `window`: those belong to the page whose
 * script defined the element. An app can move a component into another
 * document of the same origin, an `<iframe>` or a Document Picture-in-Picture
 * window, and the focus, the clicks, the keys, the scrolling and the address
 * are then that document's. A popover listened on the page it came from, and
 * stopped closing when the focus went past it. A component keeps the target
 * it put a listener on, and takes the listener off that one.
 */
export function documentOf(node: Node): Document {
  return node.ownerDocument ?? (node as Document)
}

/**
 * Opens what hides `target`, as the browser does when it follows a link to
 * it: an element with `hidden="until-found"` gets `beforematch` and then
 * loses `hidden`, and a closed `<details>` opens, unless the target is in its
 * first `<summary>`, which shows anyway. `beforematch` is how a tab or a record
 * opens itself. The error summary follows its links itself, so without this a
 * link to a field in a closed section, another tab or a closed record did
 * nothing, where the same link without the web component worked. A dialog
 * the server opens there is revealed the same way, or it was modal where
 * nobody could see it.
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
export function reveal(target: Element): void {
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
    node = parentAcross(node)
  }
}

/**
 * The element `node` is in, and the host of the shadow root it is in, so
 * `reveal()` and what watches the same elements walk the same way. Not the
 * slot it is assigned to: what hides a slotted element in the shadow root is
 * not something a component can open.
 */
export function parentAcross(node: Element): Element | null {
  const root: Node | null = node.parentNode
  return node.parentElement ?? (root instanceof ShadowRoot ? root.host : null)
}

/**
 * Whether nobody has acted on the page yet: the focus is on `<body>`, or on
 * an element the page gave it with `autofocus` and the user has not typed
 * in.
 *
 * A component that meets what the page arrived with later, when its script
 * comes after the page or the content after the script, may move the focus
 * or the view only then. Before, an error summary took the focus from the
 * field the user was typing in, and a record a link pointed to scrolled the
 * page away from it. A focus the page gave with `autofocus` is the page's: a
 * failed sign-in with `autofocus` on its e-mail field must still move the
 * focus to the message, and a shared link still show its record. Until the
 * user types there: the rest of what they typed went to the message.
 */
export function nobodyActed(node: Node): boolean {
  const page = documentOf(node)
  const active = page.activeElement
  if (!active || active === page.body) return true
  return active.hasAttribute("autofocus") && !typedIn(active)
}

/**
 * Whether the user has typed in a field: its value is not the one the page
 * arrived with, and the page has had a gesture, a key or a click.
 *
 * Both, because neither is enough. A screen reader user who moves in the
 * field with the arrow keys before the message comes has made a gesture and
 * changed nothing, and must still hear it. A password manager that fills the
 * user name changes the value without a gesture, and must not keep the
 * message from the user. A late script has no other way to know: the events
 * came before it, and nothing listens from import.
 *
 * Chromium, Firefox and WebKit have `navigator.userActivation`, and the
 * tests of `nobodyActed` ask each of them. Where it is missing, the value
 * alone decides, and a fill counts as typing.
 *
 * A field the browser has filled matches `:autofill` until the user edits
 * it, and is not typed in either: Chromium can keep a filled value from
 * script until the first key or click, which would then look like typing.
 *
 * A server that writes the `value` attribute of a field nobody has typed in
 * changes the value too, so the field is still the page's. What this cannot
 * see, the focus is taken as before: typing that leaves the value as it was
 * (written and deleted again, or a number not finished, which reads as
 * empty), and content that can be edited (`contenteditable`), which has no
 * value the page arrived with. Nor a React input whose `value` comes from
 * state, since React writes the same in the `value` attribute, but only when
 * the user typed after hydration and the component was defined after it.
 * Typing before hydration leaves the server's attribute, and the components
 * `frameworks.mdx` defines at the top of the module see it.
 *
 * The other way, and narrow, after any gesture of the user the field counts
 * as typed in and the focus stays there: a field a script filled when the
 * page loaded, as Datastar's `data-bind` does from another signal, and in
 * WebKit a list without `selected` whose first option is in a disabled
 * `<optgroup>`. WebKit's parser chooses that option, and its reset the
 * first that can be chosen (WebKit 26.4, 2026-12-13).
 */
function typedIn(field: Element): boolean {
  const activation: UserActivation | undefined =
    windowOf(field).navigator.userActivation
  if (activation && !activation.hasBeenActive) return false
  try {
    if (field.matches(":autofill")) return false
  } catch {
    // A browser that does not know the selector says so with an error.
  }
  return changedFromMarkup(field)
}

/**
 * Whether a field's value, choice or tick is not what its markup gives. A
 * copy of the field is made from what its markup says, in a `<form>` that is
 * not in the page, and the form is reset, so the browser's own rules decide:
 * the first option of a list without `selected`, black in a colour field and
 * the middle of a range without `value`.
 *
 * Not the markup read again from `outerHTML`: a page that requires Trusted
 * Types throws on that string. Not `cloneNode()` either: a clone of a list
 * makes again what its options contain, and runs the constructor of a
 * component there. Not a document without a window, where Chromium and
 * WebKit do not reset a form.
 */
function changedFromMarkup(field: Element): boolean {
  const kind = field.localName
  if (kind !== "input" && kind !== "textarea" && kind !== "select") return false
  const page = documentOf(field)
  const form = page.createElement("form")
  const fresh = form.appendChild(page.createElement(kind))
  if (kind === "select") {
    copyAttributes(field, fresh, ["multiple", "size"])
    // A group is copied as a group, so its `disabled` is the browser's.
    const groups = new Map<Element, Element>()
    for (const option of (field as HTMLSelectElement).options) {
      const group = option.parentElement
      let into: Element = fresh
      if (group?.localName === "optgroup") {
        into =
          groups.get(group) ?? fresh.appendChild(page.createElement("optgroup"))
        copyAttributes(group, into, ["disabled"])
        groups.set(group, into)
      }
      copyAttributes(option, into.appendChild(page.createElement("option")), [
        "selected",
        "disabled",
      ])
    }
  } else if (kind === "textarea") {
    fresh.textContent = (field as HTMLTextAreaElement).defaultValue
  } else {
    // What the value of a fresh input is made from: its type, the limits a
    // range or a date is held to, the list of an e-mail field, and the
    // alpha and colour space of a colour field.
    copyAttributes(field, fresh, [
      "type",
      "min",
      "max",
      "step",
      "multiple",
      "alpha",
      "colorspace",
      "value",
      "checked",
    ])
  }
  form.reset()
  if (kind === "select") {
    const chosen = (list: Element) =>
      Array.from((list as HTMLSelectElement).options, (o) => o.selected).join()
    return chosen(fresh) !== chosen(field)
  }
  const [live, markup] = [field, fresh] as HTMLInputElement[]
  return markup.value !== live.value || markup.checked !== live.checked
}

/** Copies those of `names` that `from` has to `to`. */
function copyAttributes(from: Element, to: Element, names: string[]): void {
  for (const name of names) {
    const value = from.getAttribute(name)
    if (value !== null) to.setAttribute(name, value)
  }
}

/** The window of the document a node is in. See `documentOf()`. */
export function windowOf(node: Node): Window {
  return documentOf(node).defaultView ?? window
}

/**
 * Whether the document a node is in still has its window. It loses it when
 * the app removes the `<iframe>` it was in, and the node stays connected
 * there, so a component gets no `disconnectedCallback()`, and its timers and
 * observers run on. `showPopover()` and `hidePopover()` then throw.
 *
 * Documented: https://html.spec.whatwg.org/multipage/popover.html#check-popover-validity
 * (a document that is not fully active) and
 * https://html.spec.whatwg.org/multipage/nav-history-apis.html#dom-document-defaultview
 */
export function hasWindow(node: Node): boolean {
  return documentOf(node).defaultView !== null
}

/**
 * Puts `open` back on a `<dialog>` that is still in the top layer, when a
 * morph took the attribute the server never sent, and says whether it did.
 *
 * The condition is `:modal` and not `open`: a dialog the user has closed
 * leaves the top layer, and one a morph took `open` from stays there,
 * invisible, with the rest of the page inert, and `close()` does nothing on
 * it until the attribute is back.
 */
export function restoreModalOpen(
  dialog: HTMLDialogElement | null | undefined,
): boolean {
  if (!dialog?.matches(":modal") || dialog.open) return false
  setAttr(dialog, "open", "")
  return true
}

/**
 * Turns a boolean attribute on or off, without writing when it is already so.
 *
 * `el.hidden = true` on something already hidden writes the attribute again,
 * and that counts as a change. `toggleAttribute` does not: if the attribute
 * is already as it should be, nothing happens. So it is the only permitted
 * way to `hidden`, `disabled` and the other boolean attributes in a component
 * that observes the attributes it writes.
 *
 * `Boolean(on)` and not `on` alone: with `undefined` as the second argument
 * `toggleAttribute` toggles instead of removing. React 19 writes
 * `el.open = undefined` when a prop goes from `true` to absent, and the
 * setter then put the attribute back: a dialog the user had closed opened
 * again as the app followed along.
 */
export function setFlag(element: Element, name: string, on: boolean): void {
  if (element.hasAttribute(name) !== Boolean(on) && mayWrite(element, name))
    element.toggleAttribute(name, Boolean(on))
}

/**
 * The language nearest the element, or `undefined` when the page does not
 * say.
 *
 * `undefined` gives `Intl` the browser's language. A `lang` that is not a
 * valid language tag makes `Intl` throw, and then the browser's language is
 * better than no text.
 */
export function languageOf(element: Element): string | undefined {
  /*
   * `closest()` stops at a shadow root. If the element is in one, as in
   * every preview in the documentation, the search continues from the host;
   * otherwise it never found `lang` on `<html>`.
   */
  let node: Element | null = element
  while (node) {
    const owner = node.closest("[lang]")
    // `lang=""` means "unknown language" and stops inheritance from the ancestors.
    if (owner) {
      const lang = owner.getAttribute("lang")?.trim()
      if (!lang) return undefined
      try {
        Intl.getCanonicalLocales(lang)
        return lang
      } catch {
        return undefined
      }
    }
    const root = node.getRootNode()
    node = root instanceof ShadowRoot ? root.host : null
  }
  return undefined
}

/**
 * Writes text in an element, but only when the text differs.
 *
 * `textContent` is a `childList` change, and the components observe their
 * children. Writing the same text again counts as a change, and then the
 * observer calls itself.
 *
 * `textContent` is all the text in the subtree joined, so the comparison does
 * not tell `<b>3</b> matches` from `3 matches`. The function is meant for
 * elements the component fills with plain text, such as the match count in
 * the suggestion field.
 */
export function setText(element: Element, text: string): void {
  if (element.textContent !== text) element.textContent = text
}

/** Adds a class, but only when it is not already there. */
export function addClass(element: Element, name: string): void {
  if (!element.classList.contains(name)) element.classList.add(name)
}

/** An id the component creates itself, where the markup had none or on what it makes. */
export function uniqueId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`
}

/**
 * The id an element should have: the one it has, otherwise the one the
 * component created for that node before. A morph keeps the node and tears
 * the id off, and it gets the same one back, so a screen reader does not
 * follow a reference that changes under it.
 */
export function rememberedId(
  memory: WeakMap<Element, string>,
  element: Element,
  prefix: string,
): string {
  if (element.id) return element.id
  let id = memory.get(element)
  if (!id) {
    id = uniqueId(prefix)
    memory.set(element, id)
  }
  return id
}

/**
 * The elements matching `selector` that belong to `host`: those whose nearest
 * element of the host's kind is the host itself. A field inside a field, like
 * a search field in a popover, belongs to the inner one. The tag is the host's
 * own, since `defineLt*` takes an optional name. `within` narrows the search
 * to a node inside the host, such as the tab list, so the panels are not
 * walked on every round.
 */
export function ownParts<T extends Element = Element>(
  host: Element,
  selector: string,
  within: ParentNode = host,
): T[] {
  return [...within.querySelectorAll<T>(selector)].filter(
    (part) => part.closest(host.localName) === host,
  )
}

/**
 * The parts with a role, and those without only when the component set the
 * roles itself.
 *
 * The components fill in roles where the markup came without them: a button
 * in the row becomes a tab, an `<li>` in the list becomes an option. But if
 * the server wrote the roles, an element without a role is something else,
 * such as a "close" button in the row, and must not get a role, an id and
 * `tabindex="-1"` from the component. `roledByHost` holds the roles the
 * component set itself: if every role present was set by the component, the
 * markup is bare, and an element without a role that the server sends later
 * is a new part. The parts are limited to the host, since components inside
 * components are ordinary markup.
 */
export function derivedParts<T extends Element>(
  host: Element,
  selector: string,
  role: string,
  /** The `ownership()` the component wrote the roles through. */
  roledByHost: Pick<Ownership, "written">,
): T[] {
  const mine = (part: Element) => roledByHost.written(part, "role") === role
  const own = ownParts<T>(host, selector)
  const bare = own
    .filter((part) => part.getAttribute("role") === role)
    .every(mine)
  return bare ? own : own.filter((part) => part.getAttribute("role") === role)
}

/**
 * The attribute that gives the state back to the server.
 *
 * By default the components repair what the user has done: the selected tab,
 * the open popover, the expanded suggestion list. A morph tears it away,
 * since none of it was in the HTML the server sent, and the component sets it
 * back. Then no template needs to know the attributes.
 *
 * Sometimes the server should decide: "go on to step 2" is a real thing a
 * server wants to be able to do. With `server-controlled` on the host, the
 * component does not set back what the user did, and each patch decides. It
 * still does the wiring and the keyboard, and what the attribute means for
 * each component is documented in the component.
 *
 * This replaces `data-preserve-attr`, which required the template to copy the
 * name of every attribute the component would touch. One attribute to
 * remember instead of nine, and the default is the right choice almost
 * always.
 *
 * Preserving is also a mechanism of one particular morpher:
 * `data-preserve-attr` is a `data-*` attribute, and such an attribute only
 * means something to the code that reads it. Repair reads the markup, and
 * works whoever does the morphing.
 */
export const SERVER_CONTROLLED = "server-controlled" as const

/** Whether the server decides the state in this element. */
export function isServerControlled(element: Element): boolean {
  return element.hasAttribute(SERVER_CONTROLLED)
}

/**
 * The attributes each helper reads or writes on the elements it is given.
 * A component that calls one must observe them, or a patch that changes
 * them goes unseen: `check-writes.ts` holds every component's observer to
 * this table, and a test holds the table to what the helpers do.
 */
export const READS = {
  hasName: ["aria-labelledby", "aria-label"],
  nameFromHeading: [WRITTEN, "aria-labelledby", "aria-label"],
  isServerControlled: [SERVER_CONTROLLED],
  restoreModalOpen: ["open"],
  derivedParts: ["role"],
  rememberedId: ["id"],
  stillMarked: [WRITTEN],
  reveal: ["hidden", "open"],
} as const satisfies Record<string, readonly string[]>

/**
 * Warns when the markup a component received does not fit together.
 *
 * A component that cannot find its parts cannot do its job, and the only
 * alternative to a message is silence. It was silent for a long time: a
 * template without a control in `<lt-field>` gave a field without wiring,
 * and nothing said so until someone read the page with a screen reader.
 *
 * The message comes once per element and message. A component syncs on every
 * patch, and a warning per patch would fill the console so fast it became
 * useless. So the message must be the same every time: interpolate a number
 * into it and every round is a new message, and the deduplication is gone.
 *
 * `stillBroken` is why the warning can be trusted. It is called again when
 * the page has settled, and only then is anything written. A component sees
 * its markup as it connects, and the markup is often unfinished then: HTML
 * streamed from a Go or Kotlin server arrives in chunks, and a break between
 * the label and the field is perfectly normal. Without the final check the
 * component warned about markup that was fine a moment later, and a warning
 * that also fires on correct markup gets switched off.
 *
 * It comes in every environment, not only during development. The package
 * has no build step that could remove it, and a warning that only fires on
 * markup that really is wrong belongs where it happens.
 */
const reported = new WeakMap<Element, Set<string>>()
const queued = new WeakMap<Element, Set<string>>()

/**
 * The comments React's streaming writes before a Suspense boundary whose
 * content is still to come: pending (`$?`), waiting to be shown (`$~`), and
 * left for the browser to render (`$!`). Once shown, the comment is `$`.
 */
const REACT_BOUNDARY_TO_COME = new Set(["$?", "$~", "$!"])

/**
 * Whether `host` holds a place where a script puts a part a moment later.
 * The part was then reported missing although it came and was connected,
 * and no time to wait for is late enough on a slow network. Two places are
 * known by what the framework writes, and nothing else counts, since an
 * empty `<i>` for an icon font or a spacer is never filled:
 *
 * - an empty custom element that is not LO-TEK's and has no open shadow
 *   root, as the `<astro-island>` of a `client:only` island. A widget that
 *   draws its control in its own shadow root gives the component nothing
 *   to connect, and is reported.
 * - a React Suspense boundary that has not been shown, in
 *   `REACT_BOUNDARY_TO_COME`.
 *
 * Datastar and htmx leave no such place: they replace an element the server
 * sent, which looks like any other. The cost is that a component that keeps
 * such a place and never gets the part says nothing.
 */
function awaitsContent(host: Element): boolean {
  for (const element of host.querySelectorAll("*")) {
    const name = element.localName
    if (
      name.includes("-") &&
      !name.startsWith("lt-") &&
      element.namespaceURI === "http://www.w3.org/1999/xhtml" &&
      element.shadowRoot === null &&
      element.childElementCount === 0 &&
      (element.textContent ?? "").trim() === ""
    )
      return true
  }
  const comments = host.ownerDocument.createTreeWalker(
    host,
    NodeFilter.SHOW_COMMENT,
  )
  while (comments.nextNode())
    if (REACT_BOUNDARY_TO_COME.has((comments.currentNode as Comment).data))
      return true
  return false
}

export function warnAboutMarkup(
  element: Element,
  message: string,
  stillBroken: () => boolean,
  {
    silentWhenEmpty = false,
  }: {
    /**
     * An element with no children is a region the server has not filled
     * yet, which is not an error in the markup. field uses it, in place of
     * `childElementCount > 0` in its `stillBroken`. So is one that holds a
     * place where a framework puts a part later, see `awaitsContent`.
     */
    silentWhenEmpty?: boolean
  } = {},
): void {
  if (typeof console === "undefined") return
  if (reported.get(element)?.has(message)) return

  let pending = queued.get(element)
  if (!pending) {
    pending = new Set()
    queued.set(element, pending)
  }
  if (pending.has(message)) return
  pending.add(message)

  whenSettled(() => {
    pending.delete(message)
    if (!element.isConnected) return
    if (
      silentWhenEmpty &&
      (element.childElementCount === 0 || awaitsContent(element))
    )
      return
    if (!stillBroken()) return

    let said = reported.get(element)
    if (!said) {
      said = new Set()
      reported.set(element, said)
    }
    if (said.has(message)) return
    said.add(message)

    console.warn(`${element.tagName.toLowerCase()}: ${message}`, element)
  })
}

/**
 * Runs once the page has settled.
 *
 * First the parser must be done, or we only see the part of the markup that
 * has arrived so far. Then two frames, so a morph, a React hydration or a
 * script that fills the element in the next task has time to finish first.
 */
function whenSettled(run: () => void): void {
  let done = false
  const once = () => {
    if (done) return
    done = true
    run()
  }

  const afterTwoFrames = () => {
    if (typeof requestAnimationFrame === "undefined") {
      once()
      return
    }
    /*
     * A fallback, because `requestAnimationFrame` does not always fire in a
     * frame that is not painted. Tested in an `<iframe>` with
     * `display: none`: Chromium and WebKit fire anyway, Firefox does not.
     * Without the fallback the message stayed in the queue there for ever,
     * and blocked a later, real warning about the same thing.
     *
     * It is not cancelled. An attempt to cancel it in the first frame was
     * worse than the problem: if the first frame fires and the tab is hidden
     * before the second, both the fallback and the second frame are gone,
     * and the check never runs. `once` runs only once, so it does no harm
     * that both paths are running, and whichever comes first wins.
     *
     * One second is chosen so two frames win in anything but a page that is
     * completely stalled. If that happens, a warning about markup that is
     * still unfinished is a small problem next to a frozen page.
     */
    setTimeout(once, 1000)
    requestAnimationFrame(() => requestAnimationFrame(once))
  }

  if (typeof document !== "undefined" && document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", afterTwoFrames, {
      once: true,
    })
    return
  }

  afterTwoFrames()
}

/**
 * Waits until the element has been upgraded to its component, and returns it
 * with the right type.
 *
 * The components with an imperative API have `show()`, `reportFailure()` and
 * `extend()`. If one of them is called before `defineLt*` has run, the
 * element is still a plain `HTMLElement`, and the call fails with
 * "reportSuccess is not a function". In production it happened in the gap
 * between the server's HTML being there and the registration being loaded:
 * the first message from the event stream arrived in that gap, and the app
 * put a `typeof` guard around every call to get around it.
 *
 * The helpers around the methods instead wait for `whenDefined` on the
 * element's actual tag name, so a call that comes too early is made as soon
 * as the registration is there. `upgrade()` covers an element not yet in the
 * document; one that is in it is already upgraded when `whenDefined`
 * resolves.
 *
 * An element nobody registers would otherwise wait silently for ever. After
 * three seconds the helper says so in the console, once per tag name, and
 * keeps waiting: if the registration comes late, the call should still be
 * made.
 */
const UPGRADE_WARNING_MS = 3000
const warnedTags = new Set<string>()

export async function whenUpgraded<T extends HTMLElement>(
  element: Element,
): Promise<T> {
  const tag = element.localName
  if (!customElements.get(tag)) {
    const timer = setTimeout(() => {
      if (customElements.get(tag) || warnedTags.has(tag)) return
      warnedTags.add(tag)
      console.warn(
        `<${tag}> is not registered after ${UPGRADE_WARNING_MS / 1000} seconds. ` +
          `Call defineLt() from @lo-tek/interfaces/register at startup, not in an effect.`,
        element,
      )
    }, UPGRADE_WARNING_MS)
    // `finally`: `whenDefined` rejects a name without a hyphen, and without
    // the cleanup the timer would have warned "not registered" three seconds
    // after the call had already failed with the right error.
    try {
      await customElements.whenDefined(tag)
    } finally {
      clearTimeout(timer)
    }
  }
  customElements.upgrade(element)
  return element as T
}

/** The space between a panel and the window's edge. */
const PLACE_EDGE = 4

/**
 * Where a panel in the top layer goes next to the element that opened it,
 * as distances from the window's top and left edge.
 *
 * `below` asks for the panel under the anchor, otherwise over it, and
 * `alignRight` lines the panel's right edge up with the anchor's. `gap` is
 * the space between the anchor and the panel. The panel must not end up off
 * screen. If it goes out at the side, it is moved in. If there is no room on
 * the side of the anchor that was asked for, it goes on the other side, and
 * is then clamped into the viewport either way.
 *
 * `<lt-popover>` and `<lt-term>` place their panels with it, and write the
 * answer as two variables the stylesheet reads. It lives here so a copy from
 * `lotek takeover` has it in its own `host-element.ts`.
 */
export function place(
  anchor: DOMRect,
  panel: DOMRect,
  below: boolean,
  alignRight: boolean,
  gap = 4,
  page: Document = document,
): { top: number; left: number } {
  // The viewport a fixed box lives in, without a classic scrollbar:
  // `innerWidth` counts it, and a panel pushed in from the right edge sat
  // under the scrollbar on Windows and Linux.
  const width =
    page.documentElement.clientWidth || (page.defaultView ?? window).innerWidth
  const height =
    page.documentElement.clientHeight ||
    (page.defaultView ?? window).innerHeight
  let top = below ? anchor.bottom + gap : anchor.top - panel.height - gap
  let left = alignRight ? anchor.right - panel.width : anchor.left

  // `top-*` lacked the vertical clamp once, and a panel at the top of the
  // page lay entirely off screen, with no way to scroll it into view.
  left = Math.max(PLACE_EDGE, Math.min(left, width - panel.width - PLACE_EDGE))
  if (below && top + panel.height > height) {
    top = anchor.top - panel.height - gap
  } else if (!below && top < PLACE_EDGE) {
    top = anchor.bottom + gap
  }
  top = Math.max(PLACE_EDGE, Math.min(top, height - panel.height - PLACE_EDGE))

  return { top: Math.round(top), left: Math.round(left) }
}

/**
 * The element each popover was shown from, when a component shows one from
 * an element elsewhere on the page: `<lt-term>` shows its card, an entry in
 * the glossary, from the word. The browser keeps it as the popover's
 * `source` only when the popover is `auto`, and has no way to ask for it.
 * `<lt-popover>` reads it, so a card shown from a word in its panel is part
 * of the panel, and a popover a stale `aria-expanded` in the panel names is
 * not. It lives here so a copy from `lotek takeover` has it in its own
 * `host-element.ts`.
 */
const sources = new WeakMap<Element, Element>()

/** Notes that `popover` is shown from `source`, or, with `null`, no longer. */
export function noteShownFrom(popover: Element, source: Element | null): void {
  if (source) sources.set(popover, source)
  else sources.delete(popover)
}

/** The element `popover` was shown from, as `noteShownFrom` noted it. */
export function shownFrom(popover: Element): Element | undefined {
  return sources.get(popover)
}

/**
 * Follows whether any part of one element can be seen, and says so when it
 * changes. The observer is made the first time there is something to follow.
 * A replaced element keeps the last answer until the browser has given one
 * for the new element, so a panel out of view does not flash up for a frame.
 *
 * `<lt-suggestion>` follows its field and `<lt-popover>` its button: the
 * panel lies in the top layer, nothing clips it, and it stayed on screen when
 * what it is placed against was scrolled out of view. It lives here so a copy
 * from `lotek takeover` has it in its own `host-element.ts`.
 */
export function watchInView(changed: (inView: boolean) => void) {
  let observer: IntersectionObserver | undefined
  let followed: Element | undefined
  return {
    follow(element: Element | undefined): void {
      if (element === followed) return
      if (followed) observer?.unobserve(followed)
      followed = element
      if (!element) return
      observer ??= new IntersectionObserver((entries) => {
        // The last word on the element followed now: entries for one that
        // was replaced can still be in the same batch.
        let inView: boolean | undefined
        for (const entry of entries)
          if (entry.target === followed)
            // An element without a box of its own, as with
            // `display: contents`, never intersects. What is placed against
            // it was shown before, against an empty rectangle, and still is.
            inView =
              entry.isIntersecting || entry.target.getClientRects().length === 0
        if (inView !== undefined) changed(inView)
      })
      observer.observe(element)
    },
  }
}
