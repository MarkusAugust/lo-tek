import {
  addClass,
  defineElement,
  documentOf,
  gaveWay,
  HostElement,
  hearStyleTaken,
  isServerControlled,
  place,
  SERVER_CONTROLLED,
  setAttr,
  setFlag,
  shownFrom,
  warnAboutMarkup,
  watcher,
  watchInView,
  windowOf,
} from "../../host-element.js"
import {
  isPopoverPlacement,
  POPOVER_CLASS,
  type PopoverPlacement,
} from "./popover.js"

/** Types this entry point is written with, so they can be imported from it. */
export type { PopoverPlacement } from "./popover.js"

export const LT_POPOVER_TAG = "lt-popover" as const

/**
 * The parts the popover finds, as selectors relative to the element. The
 * component finds the parts with these, and the manifest describes them for
 * whoever assembles the markup by hand, so the two cannot say different things.
 */
export const LT_POPOVER_PARTS = {
  trigger: "button, [role='button']",
  panel: `[popover], .${POPOVER_CLASS}`,
} as const

/**
 * A panel that hangs below a button, and closes itself.
 *
 * The panel uses the browser's own `popover`, so it goes into the top layer
 * and lies above everything else without `z-index`. `lt.popover()` writes
 * `popover="auto"` on it and `popovertarget` on the button, so the browser
 * opens and closes the panel before the component is there, and without it.
 * With the component the button's press is the component's, and it follows
 * along when the browser closes the panel.
 *
 * `auto` needs `popovertarget`. Without it the browser does not know which
 * button is the panel's: it closes the panel on the press, before the button
 * gets its click, and whether the click then opens it again depends on when
 * the component hears of the closing. A panel the component makes itself is
 * therefore `manual`, and Escape and clicks outside are the component's alone.
 *
 * What the top layer does not do is place the panel. `position-anchor` is not
 * yet in every browser, so the position is worked out here. Until the component
 * is there, the stylesheet places the panel with it where it can.
 *
 * When the markup is made with a builder function, `lt.popover()` writes the
 * wiring: `aria-controls` and `popovertarget` on the button, and the class,
 * the id and `popover` on the panel. When the markup comes from a template
 * without one, the template can write the same, or only a button and a panel
 * with the class `lt-popover` and an id: the component then sets
 * `popover="manual"`, and writes `aria-controls` on the button from the id.
 * Only what is missing, so what the server wrote stays.
 * The component sets `open` on the host, `aria-expanded` on the button and the
 * position on the panel, and puts back everything it has written when a patch
 * removes it. The template needs no `data-preserve-attr`.
 *
 * The component never writes an id on the panel. Datastar and idiomorph
 * recognise an element by its id, and a panel with an id the server did not
 * send was replaced on the next patch, along with focus and what the user had
 * done in it. Without an id the panel is kept, but the button cannot be
 * connected to it with `aria-controls`, and the component says so in the
 * console.
 *
 * The repair works one way: if someone has asked for the popover to be open,
 * it stays open through a patch. If the server sends `open`, it opens, since
 * that is something the server actually said.
 *
 * For the server to decide the state, set `server-controlled` on the host.
 * That is also the answer when the page controls `open` with an attribute from
 * outside, as with Datastar's `data-attr:open`: a removed attribute cannot be
 * told apart from a morph, while `menu.open = false` is a message the
 * component can see.
 *
 * ```html
 * <lt-popover placement="bottom-end">
 *   <button class="lt-button" type="button" popovertarget="menu"
 *           aria-controls="menu" aria-expanded="false">Actions</button>
 *   <ul id="menu" class="lt-popover" popover="auto">…</ul>
 * </lt-popover>
 * ```
 */
export class LtPopover extends HostElement {
  static observedAttributes = ["open", "placement", SERVER_CONTROLLED] as const

  private panel?: HTMLElement
  private triggerElement?: HTMLElement
  private readonly watch = watcher(
    (records) => {
      // `type` concerns only the button. A password field in the panel that
      // switches between `password` and `text` must not run all of `sync()`.
      const onlyOtherTypes = records.every(
        (record) =>
          record.attributeName === "type" &&
          record.target !== this.triggerElement,
      )
      if (!onlyOtherTypes) this.sync()
    },
    {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [
        "aria-expanded",
        "style",
        // The wiring the component fills in when the markup came without it.
        "popover",
        "id",
        "aria-controls",
        "popovertarget",
        "class",
        // A patch from a template without `type` removes it, and then the
        // button submits the form again.
        "type",
        // The trigger is found by `[role='button']` too.
        "role",
      ],
    },
  )
  /**
   * What the component was last asked for, through the `open` property.
   *
   * `open` lives on the host, and a morph removes everything that is not in
   * the server's HTML. Without anything more, every single patch closed a
   * popover the user had just opened.
   *
   * A removed attribute looks the same whoever removed it, so the component
   * cannot tell a morph from an app. The distinction is instead **how** the app
   * says it: if it goes through the property, as in `menu.open = false`,
   * `hide()` or `toggle()`, that is a message, and it is followed. If something
   * sets the attribute directly, as Datastar's `data-attr:open` does, it cannot
   * be told apart from a morph, and then the page should say
   * `server-controlled` and let the server decide the state.
   */
  private wantsOpen = false
  /**
   * Whether the reader is in the open popover: the focus has been in it, or
   * its button was pressed. Focus that goes on to something else then closes
   * it. Focus moving about elsewhere does not, as when the app opened the
   * popover while the reader was writing in a field.
   *
   * Remembered, and not read from where the focus was the moment before: a
   * press on text in the panel, and in Safari on any button, leaves the focus
   * nowhere, and the next Tab starts from there.
   */
  private entered = false
  /** What has had the focus in the open popover and what was opened from it, the last one last. */
  private visited: HTMLElement[] = []
  /** The popovers that were open before this one: what it was opened from. */
  private below = new Set<Element>()
  /** The shadow root the popover is in, when it is in one. */
  private shadow?: ShadowRoot
  /** The document and the window the listeners are on. See `documentOf()`. */
  private listeningOn?: Document
  private view?: Window
  /**
   * Whether `open` is being set through the property right now: a message,
   * which is followed at once. A removed attribute is not, and a close for
   * it waits until the update is done (`closing`, `closeDue`).
   */
  private told = false
  /** A close for a removed `open` waits for the next microtask. */
  private closing = false
  /**
   * Whether any part of the button can be seen, as the browser works it out
   * against every box that scrolls around it and against the window.
   *
   * The panel lies in the top layer and nothing clips it. When the button was
   * scrolled out of a box with `overflow: auto`, the panel stood over what
   * lay above the box, and when the page was scrolled past the button,
   * `place()` held it at the top of the window. The panel is then not shown,
   * and comes back with the button. It is still open: `open` is the server's
   * and the user's, and a scroll is neither of theirs to close it. Closing
   * would also move the focus to the button, and the browser would scroll
   * back what the reader had scrolled. A button half cut off is in view.
   *
   * Not `position-visibility: anchors-visible`, which hides the panel only
   * when the browser places it against an anchor, as the stylesheet does
   * before registration, and not after.
   * Documented: https://drafts.csswg.org/css-anchor-position-1/#position-visibility
   */
  private triggerInView = true
  /**
   * Whether the focus last went into the panel, or into a popover opened
   * from it. The panel is then shown with the button out of view, since a
   * key press acts on what the reader must see, and Tab from the button goes
   * into the panel wherever the button is. It holds until the focus lands
   * somewhere else or the panel closes: a press on text in the panel, and in
   * Safari on any button, leaves the focus nowhere, and a panel hidden then
   * let the release fall on what lay under it. Not `:focus-within`, which in
   * WebKit does not reach a popover opened from the panel.
   */
  private focusIn = false
  private readonly sight = watchInView((inView) => {
    if (inView === this.triggerInView) return
    this.triggerInView = inView
    this.reposition()
  })
  /** The waiting close runs now: `open` is still gone after the update. */
  private closeDue = false

  /** Whether the panel is open. Mirrored, so CSS can match the state. */
  get open(): boolean {
    // Given way on `open` to another writer, as Datastar's `data-attr:open`
    // without `server-controlled`: the attribute is that writer's, and the
    // popover follows its own word, so the button still opens and closes it.
    return gaveWay(this, "open") ? this.wantsOpen : this.hasAttribute("open")
  }

  set open(value: boolean) {
    // The message is noted here, and not in `show()` and `hide()`. Both go
    // through the setter, but so does `menu.open = false` from an app, and
    // without this the component set the attribute straight back again.
    //
    // No memory when the server decides the state. Without that guard the
    // popover popped open by itself the moment `server-controlled` was removed.
    this.wantsOpen = isServerControlled(this) ? false : value
    this.told = true
    try {
      setFlag(this, "open", value)
      // No attribute changes then, so nothing else calls `sync()`.
      if (gaveWay(this, "open") && this.isConnected) this.sync()
    } finally {
      this.told = false
    }
  }

  /** Which edge the panel hangs from. Default: `bottom-start`. */
  get placement(): PopoverPlacement {
    const value = this.getAttribute("placement")
    return isPopoverPlacement(value) ? value : "bottom-start"
  }

  set placement(value: PopoverPlacement) {
    setAttr(this, "placement", value)
  }

  connectedCallback(): void {
    this.view = windowOf(this)
    this.view.addEventListener("resize", this.reposition)
    this.view.addEventListener("scroll", this.reposition, true)
    /*
     * The attributes are included, not only the children. `aria-expanded` on the
     * button and the position on the panel are something the component works
     * out, so if a patch removes them, they must come back. Every write in
     * `sync()` compares first, or the observer would trigger itself.
     */
    this.watch.start(this)
    this.sync()
  }

  disconnectedCallback(): void {
    this.view?.removeEventListener("resize", this.reposition)
    this.view?.removeEventListener("scroll", this.reposition, true)
    this.view = undefined
    this.stopListening()
    this.watch.stop()
    this.triggerElement?.removeEventListener("click", this.handleTriggerClick)
    this.panel?.removeEventListener("toggle", this.handlePanelToggle)
    this.sight.follow(undefined)
    // The browser hides a popover that leaves the page, and the focus in it
    // goes to the page. Moved open into a box where the button is out of
    // view, it stood over the page again.
    this.focusIn = false
    // The reference must be reset, or `sync()` sees that the button is the
    // same when the element is inserted again, and skips attaching the listener
    // again. Then the panel can no longer be opened.
    this.triggerElement = undefined
    this.panel = undefined
  }

  attributeChangedCallback(name: string): void {
    // `server-controlled` turned on midway: the component lets go, and the
    // next patch decides.
    if (name === SERVER_CONTROLLED && isServerControlled(this)) {
      this.wantsOpen = false
    }

    if (this.isConnected) this.sync()
  }

  private sync(): void {
    /*
     * Puts `open` back when a patch took it.
     *
     * One way only: if `open` is there, the popover is open, and then either the
     * user or the server has said so. If it is gone while the user opened it, the
     * morph took it, and then it comes back.
     */
    const repairing = this.wantsOpen && !this.open && !isServerControlled(this)
    if (repairing) {
      /*
       * Wait until the whole patch has landed before opening the popover again.
       *
       * A morph sets one attribute at a time, and `open` comes before
       * `server-controlled` in document order. When the component repaired at
       * once, it put `open` back while the server was in the middle of saying it
       * was taking over the state, and the popover stayed open afterwards.
       * `queueMicrotask` runs after the whole patch is done, and the condition is
       * checked again there.
       *
       * Until then the panel stays as it is: closing it while the repair waits
       * took the focus from a button in it to the trigger on every patch.
       * When the repair is called off, `sync()` closes the panel for real.
       */
      queueMicrotask(() => {
        if (!this.isConnected) return
        if (!isServerControlled(this) && this.wantsOpen && !this.open)
          setFlag(this, "open", true)
        else this.sync()
      })
    }

    // The parts are recognised by the wiring that must be there anyway: the
    // panel is the one with `popover`, and the button is the one pointing to the
    // panel with `aria-controls`. Before, the button had `slot="trigger"`, a
    // leftover from the time the component had shadow DOM. Without a shadow
    // root `slot` does nothing in HTML, so the attribute was a label that looked
    // like something it was not.
    const panel = this.findPanel()
    if (panel) {
      // Only what is missing. A template may have written `popover` without a
      // value, and that is `auto`; then the component follows along when the
      // browser closes it.
      addClass(panel, POPOVER_CLASS)
      if (!panel.hasAttribute("popover")) setAttr(panel, "popover", "manual")
      // Never an id on the panel: see the comment at the top. Without an id there
      // is nothing for `aria-controls` to point to.
      warnAboutMarkup(
        this,
        "the panel has no id, so the button cannot be connected to it " +
          "with aria-controls. Write an id on the panel in the template, " +
          'such as id="menu", and the same value in aria-controls on the ' +
          "button.",
        () => {
          const found = this.findPanel()
          return found !== null && !found.id
        },
      )
    }
    const trigger = panel ? this.findTrigger(panel) : null
    if (panel?.id && trigger && !trigger.hasAttribute("aria-controls")) {
      setAttr(trigger, "aria-controls", panel.id)
    }
    // A `<button>` without `type` is a submit button, and so is one with an
    // empty or unknown `type`, which a template can write. A help popover next
    // to a field sits inside the form, and a click to open it submitted the
    // form, or brought up the error summary, instead of showing the panel. A
    // button that says `submit` itself is left alone.
    if (
      trigger instanceof HTMLButtonElement &&
      trigger.type === "submit" &&
      trigger.getAttribute("type")?.toLowerCase() !== "submit"
    ) {
      setAttr(trigger, "type", "button")
    }

    if (!trigger || !panel) {
      /*
       * Two different faults, and a message for each, so the developer looks in
       * the right place. An empty element is a region the server has not filled
       * yet, and that is not a fault in the markup: `silentWhenEmpty`.
       */
      if (!panel) {
        warnAboutMarkup(
          this,
          "found no panel: an element with popover or the class " +
            "lt-popover. Without one there is nothing to open or position.",
          () => this.findPanel() === null,
          { silentWhenEmpty: true },
        )
      } else {
        warnAboutMarkup(
          this,
          "found no button: neither one with aria-controls pointing to " +
            "the panel nor a <button> outside the panel. Without it the " +
            "component does not know what opens the popover.",
          () => {
            const found = this.findPanel()
            return found !== null && !this.findTrigger(found)
          },
          { silentWhenEmpty: true },
        )
      }

      /*
       * Let go of what we had. When a patch removed the panel, the component
       * otherwise held on to a detached node, and `reposition()` kept working out
       * the position of something that is not on the page.
       *
       * The listeners on `document` must go too. Without that they stayed in the
       * capture phase for as long as the markup was broken, and a click anywhere
       * on the page gave the app a `popover-toggle` it had not asked for.
       */
      this.triggerElement?.removeEventListener("click", this.handleTriggerClick)
      this.triggerElement = undefined
      this.sight.follow(undefined)
      this.panel?.removeEventListener("toggle", this.handlePanelToggle)
      this.panel = undefined
      this.focusIn = false
      this.stopListening()
      return
    }

    if (this.triggerElement !== trigger) {
      this.triggerElement?.removeEventListener("click", this.handleTriggerClick)
      trigger.addEventListener("click", this.handleTriggerClick)
      this.triggerElement = trigger
      this.sight.follow(trigger)
    }
    if (this.panel !== panel) {
      if (this.panel) this.warnAboutReplacedPanel(this.panel, panel)
      /*
       * The state is in the markup as `:popover-open`, and is read from there.
       * When the browser closes a `popover="auto"` itself, because another one
       * opens or the user clicks outside, `toggle` reports it. Without the
       * listener the host kept `open` and the button `aria-expanded="true"` over a
       * closed panel, and the next click did nothing visible.
       */
      this.panel?.removeEventListener("toggle", this.handlePanelToggle)
      panel.addEventListener("toggle", this.handlePanelToggle)
      this.panel = panel
      // Read again for the new panel. Not `false`: a morph can keep the
      // action that has the focus and put it in the new panel. From the
      // panel's own root, since in a shadow root the document's
      // `activeElement` is the shadow host.
      this.focusIn = panel.contains(
        (panel.getRootNode() as Document | ShadowRoot).activeElement,
      )
      // The reader pressed the button before the component was there, and the
      // browser opened the panel. It stays open, and is the component's now.
      // Not a panel waiting to close: a move while it waits connects the
      // component again, and the server's close was undone.
      if (!this.open && !this.closing && panel.matches(":popover-open")) {
        this.entered = true
        this.show()
      }
    }

    /*
     * `open` was taken away as an attribute, not through the property, while
     * the panel is open: a patch, or Datastar's `data-attr:open`. A morph
     * takes `open` from the host, since the server's markup does not have
     * what the signal wrote, and Datastar writes it back in the next
     * microtask. Closing at once moved the focus from an action in the panel
     * to the button on every patch. The close waits until the update is
     * done, and happens then if `open` is still gone.
     */
    const waiting =
      !this.open &&
      !repairing &&
      !this.told &&
      !this.closeDue &&
      panel.matches(":popover-open")
    if (waiting && !this.closing) {
      this.closing = true
      /*
       * Where the focus is is read now, while the update has only begun. By
       * the end of it the browser may have moved the focus to `<body>`: the
       * patch took away the action that had it, or took `popover` from the
       * panel, which hides it.
       */
      const hadFocus = panel.contains(this.focused())
      queueMicrotask(() => {
        this.closing = false
        if (!this.isConnected) return
        this.closeDue = true
        try {
          this.sync()
        } finally {
          this.closeDue = false
        }
        if (this.open) return
        // `sync()` leaves the panel as it is when the patch took the button
        // or the panel away. The panel that waited closes all the same.
        if (this.contains(panel) && panel.matches(":popover-open"))
          panel.hidePopover()
        if (!hadFocus) return
        // Lost, or still in the hidden panel: to the button, as on any close.
        const active = this.focused()
        if (this.focusLost() || (active !== null && panel.contains(active)))
          this.triggerElement?.focus()
      })
    }

    // Shown while a repair or a close waits, so the button says the same as
    // the panel.
    const shown = this.open || repairing || waiting

    // Written by the component, and set again if a patch took it.
    setAttr(trigger, "aria-expanded", String(shown))

    if (shown) {
      if (!panel.matches(":popover-open")) {
        panel.showPopover()
        const root = this.getRootNode() as Document | ShadowRoot
        this.below = new Set(root.querySelectorAll(":popover-open"))
      }
      this.reposition()
      if (this.contains(this.focused())) this.entered = true
      this.startListening()
    } else {
      if (panel.matches(":popover-open")) {
        /*
         * Focus in the panel goes back to the button, whatever closed it:
         * `hide()`, `toggle()`, the server taking `open`. Otherwise it stays
         * on a button that is no longer shown, and the next key press starts
         * at the top of the page. Escape did this alone before. Focus
         * elsewhere, such as a field the user clicked outside, stays.
         */
        const inside = panel.contains(this.focused())
        panel.hidePopover()
        if (inside) trigger.focus()
      }
      if (this.entered) this.returnAfterDialog()
      this.entered = false
      this.focusIn = false
      this.visited = []
      this.stopListening()
    }
  }

  /**
   * The element with the focus, read from the root the popover is in. In a
   * shadow root `document.activeElement` is the shadow host, outside the
   * panel, and a close from `hide()`, `toggle()` or the server left the
   * focus on `<body>` in Chromium.
   */
  private focused(): Element | null {
    return (this.getRootNode() as Document | ShadowRoot).activeElement ?? null
  }

  /** Whether the focus is nowhere: on `<body>`, or on nothing at all. */
  private focusLost(): boolean {
    const page = documentOf(this)
    const active = page.activeElement
    return !active || active === page.body
  }

  private startListening(): void {
    const page = documentOf(this)
    if (this.listeningOn && this.listeningOn !== page) this.stopListening()
    this.listeningOn = page
    page.addEventListener("click", this.handleOutsideClick, true)
    page.addEventListener("keydown", this.handleKeydown)
    page.addEventListener("focusin", this.handleFocusIn, true)
    // Focus that moves within a shadow root is not heard outside it.
    const root = this.getRootNode()
    if (root instanceof ShadowRoot) {
      this.shadow = root
      root.addEventListener("focusin", this.handleFocusIn, true)
    }
  }

  private stopListening(): void {
    const page = this.listeningOn
    this.listeningOn = undefined
    page?.removeEventListener("click", this.handleOutsideClick, true)
    page?.removeEventListener("keydown", this.handleKeydown)
    page?.removeEventListener("focusin", this.handleFocusIn, true)
    this.shadow?.removeEventListener("focusin", this.handleFocusIn, true)
    this.shadow = undefined
  }

  /**
   * The panel closed under a modal dialog opened from it. The browser closes
   * an `auto` panel when the dialog opens, and an app can close the menu
   * itself. When the dialog closes, the browser gives the focus back to the
   * item it was on, which is no longer shown, and the focus was lost to the
   * page. Then the button gets it.
   *
   * Read from the popover's root first: in a shadow root the document
   * answers with the shadow host, and the dialog in there was not found, nor
   * the hidden item the focus went back to. The menu demos on the component
   * pages are in shadow roots, and lost the focus in all three engines.
   */
  private returnAfterDialog(): void {
    const page = documentOf(this)
    const dialog = (this.focused() ?? page.activeElement)?.closest("dialog")
    if (!dialog || !isModalOver(dialog, this)) return
    dialog.addEventListener(
      "close",
      () => {
        const active = this.focused() ?? page.activeElement
        if (
          this.focusLost() ||
          (active !== null &&
            (dialog.contains(active) || !active.checkVisibility()))
        )
          this.triggerElement?.focus()
      },
      { once: true },
    )
  }

  /**
   * Says so when a patch replaced the open panel because the id from the
   * server changed.
   *
   * Datastar and idiomorph recognise an element by its id, and a new id is a
   * new element to them. The component opens the new panel again, but focus,
   * and what the user typed in a field in it, are gone. It happens when the
   * template builds the id from something that changes between renders, such
   * as a random number or a counter.
   *
   * The message comes only when the popover was open and both panels had an id
   * from the server, with different values. A panel without an id is kept by
   * the morph, and a server that deliberately sends another panel while the
   * popover is closed has nothing to fix.
   */
  private warnAboutReplacedPanel(lost: HTMLElement, panel: HTMLElement): void {
    if (lost.isConnected || !this.wantsOpen) return
    if (!lost.id || !panel.id || lost.id === panel.id) return

    warnAboutMarkup(
      this,
      "a server update replaced the panel while it was open, because " +
        "the panel's id was different from last time and the update did " +
        "not recognise it. The panel is opened again, but focus and " +
        "what the user did in it are lost; build the id from something " +
        "that is the same every time, not from a random number or a " +
        "counter.",
      // The replacement has happened and cannot undo itself, unless a new
      // update has already replaced the panel again.
      () => !lost.isConnected && this.findPanel() === panel,
    )
  }

  /** The panel: the one with `popover`, otherwise the one with the class. */
  private findPanel(): HTMLElement | null {
    return this.querySelector<HTMLElement>(LT_POPOVER_PARTS.panel)
  }

  /**
   * The button: the one pointing to the panel with `aria-controls`, or with
   * `popovertarget` from outside the panel, otherwise the first button outside
   * the panel that does not point to anything else. A button pointing
   * elsewhere is not a fallback: then the server has said something else, and
   * that is not to be guessed around. `popovertarget` counts as that only when
   * it points to a popover: a panel without an id has none it could name.
   */
  private findTrigger(panel: HTMLElement): HTMLElement | null {
    const buttons = [
      ...this.querySelectorAll<HTMLElement>(LT_POPOVER_PARTS.trigger),
    ].filter((button) => !panel.contains(button))
    if (panel.id) {
      const pointing =
        this.querySelector<HTMLElement>(
          `[aria-controls="${CSS.escape(panel.id)}"]`,
        ) ??
        buttons.find(
          (button) => button.getAttribute("popovertarget") === panel.id,
        )
      if (pointing) return pointing
    }
    return (
      buttons.find(
        (button) =>
          !button.hasAttribute("aria-controls") &&
          !(button as HTMLButtonElement).popoverTargetElement,
      ) ?? null
    )
  }

  private handleTriggerClick = (event: Event): void => {
    const closing = this.open
    const trigger = event.currentTarget
    /*
     * With `popovertarget` the browser acts on the press too, after the
     * listeners, and would undo what the component does here. It is told not
     * to. A button that sends or clears a form does that and not this, and is
     * left to it.
     */
    if (
      trigger instanceof HTMLButtonElement &&
      trigger.popoverTargetElement === this.panel &&
      (trigger.type === "button" || !trigger.form)
    ) {
      event.preventDefault()
      if (trigger.popoverTargetAction === (closing ? "show" : "hide")) return
    }
    this.toggle()
    this.entered = this.open
    // Safari gives a clicked button no focus: focus in the panel went to
    // `<body>` with the click, before the panel closed, and `sync()` did not
    // see it there. The other browsers have given the button focus already.
    if (closing && this.focusLost()) this.triggerElement?.focus()
  }

  private handlePanelToggle = (event: Event): void => {
    const state = (event as ToggleEvent).newState
    /*
     * The event applies only when it matches the panel. `toggle` is delivered as
     * a separate task, after everything that happened in the same round, and can
     * describe a state that has already changed. A patch that takes `open` on
     * the host and `popover` on the panel in the same morph closes the panel
     * here in `sync()`, reopens it in the microtask afterwards, and only then
     * does "closed" arrive from the close. Before, it was taken as the user's,
     * and the popover the user had open stayed closed after a patch that said
     * nothing about it.
     *
     * The component's own `showPopover()` and `hidePopover()` also fire the
     * event, but then `open` already matches, and nothing happens.
     */
    const showing = (event.currentTarget as Element).matches(":popover-open")
    if (state === "closed" && this.open && !showing) this.hide()
    else if (state === "open" && !this.open && showing) this.show()
  }

  /**
   * Whether `node` is a popover opened from this panel, or from one that was.
   * The browser keeps only one chain of `auto` popovers open, each opened from
   * the one before it, so one that is open at the same time as this panel, and
   * was not when the panel opened, came after it. However it was opened, and
   * wherever on the page it stands. Or a popover a component showed from
   * an element in the panel (`shownFrom()`).
   */
  private isOpenedFromPanel(node: unknown): boolean {
    if (
      !(node instanceof HTMLElement) ||
      node === this.panel ||
      !node.matches(":popover-open") ||
      node.contains(this) ||
      !this.panel?.matches(":popover-open")
    )
      return false
    if (
      node.popover === "auto" &&
      !this.below.has(node) &&
      this.panel.popover === "auto"
    )
      return true
    // Or it was shown from an element in the panel, as the card of an
    // `<lt-term>` is from its word: an entry in a glossary elsewhere on the
    // page, and a `manual` popover beside a panel that is `manual` too. Not
    // a popover a control in the panel only names with `aria-expanded`,
    // which the server can have left there.
    const from = shownFrom(node)
    return from !== undefined && this.panel.contains(from)
  }

  /**
   * The focus has gone on to something else, and the open panel would cover
   * it. Focus that goes nowhere, such as to another window or with an item an
   * update took away, does not come here, and neither the dialog or the
   * `<main tabindex="-1">` the popover is in is something else: it gets the
   * focus when the reader presses text in the panel.
   *
   * Nor does focus that goes into a frame: Firefox tells the page nothing then.
   */
  private handleFocusIn = (event: Event): void => {
    const path = event.composedPath()
    // A modal dialog on top is something the reader comes back from, so the
    // panel stays. But the browser closes an `auto` panel under it, and WebKit
    // does so without a `toggle` event. The dialog can stand in the host too,
    // beside the panel.
    const under = path.some((node) => isModalOver(node, this))
    const focusIn =
      (this.panel !== undefined && path.includes(this.panel)) ||
      path.some((node) => this.isOpenedFromPanel(node))
    if (focusIn !== this.focusIn) {
      this.focusIn = focusIn
      this.reposition()
    }
    if (under && !this.panel?.matches(":popover-open")) this.hide()
    else if (
      path.includes(this) ||
      path.some((node) => this.isOpenedFromPanel(node))
    ) {
      this.entered = true
      const target = path[0] as HTMLElement
      this.visited = this.visited.filter((node) => node !== target)
      this.visited.push(target)
    } else if (this.entered && !under && !(path[0] as Node).contains(this))
      this.hide()
  }

  /**
   * The browser closes a popover opened from the panel and leaves the focus
   * nowhere: it gives it back only from the first in the chain. It goes to the
   * last place the reader was that is still shown, or else to the button.
   */
  private returnAfterOpened = (): void => {
    // The element itself, inside the shadow roots it is in. The document
    // answers with the outermost shadow host, which is shown while the
    // focus is on a button in a hidden panel inside it, and the focus was
    // left there.
    const page = documentOf(this)
    let active = page.activeElement
    while (active?.shadowRoot?.activeElement)
      active = active.shadowRoot.activeElement
    if (active && active !== page.body && active.checkVisibility()) return
    const last = this.visited.filter((node) => node.checkVisibility()).pop()
    if (this.open) (last ?? this.triggerElement)?.focus()
  }

  private handleOutsideClick = (event: Event): void => {
    // `composedPath()` and not `target`: when the component is in a shadow
    // root, `target` is retargeted to the shadow host, and a click in the panel
    // itself looked like a click outside.
    const path = event.composedPath()
    const target = path[0] as Node
    if (this.contains(target) || this.panel?.contains(target)) return
    // The browser would close it with the panel, before the press was used.
    if (path.some((node) => this.isOpenedFromPanel(node))) return
    this.hide()
  }

  private handleKeydown = (event: KeyboardEvent): void => {
    if (event.key !== "Escape" || !this.open) return
    // Something else has already used the key press, such as a suggestion list
    // that closed. Without this one press closed both the list and the popover.
    if (event.defaultPrevented) return

    // `composedPath()` and not `contains`: a field in a shadow root in the
    // panel is not in the tree `contains` sees, and a press there closed nothing.
    const path = event.composedPath()
    // A popover opened from the panel is closer, wherever the focus is. The
    // browser closes it, and this one closes on the next press. Not in a modal
    // dialog: WebKit closes the dialog on the same press, so there this one
    // takes the press, and what was opened from it closes with it.
    const inOpened = path.some((node) => this.isOpenedFromPanel(node))
    const root = this.getRootNode() as Document | ShadowRoot
    const open = [...root.querySelectorAll(":popover-open")]
    if (
      (inOpened || open.some((node) => this.isOpenedFromPanel(node))) &&
      !this.closest("dialog:modal")
    ) {
      // A task of its own: the browser acts after the listeners.
      setTimeout(this.returnAfterOpened)
      return
    }

    for (const node of path) {
      if (node === this) break
      // An open popover inside this one is closer. It takes the press, and this
      // one closes on the next. The listeners are both on `document`, and the
      // outer one came first: before, it closed and left the inner one open.
      if (node instanceof LtPopover && node.open) return
      // A modal dialog opened on top of the popover is closed by its own press.
      if (isModalOver(node, this)) return
    }

    /*
     * Focus is moved back only when it was in the popover, or nowhere else: on
     * `body`, or on a dialog or a `<main tabindex="-1">` the popover is in. A
     * mouse click does not give the button focus in Safari, and inside a modal
     * dialog the dialog gets the focus. If focus was in another field, it stays
     * there. Before, it jumped to the button.
     */
    const target = path[0]
    const fromWindow =
      inOpened ||
      path.includes(this) ||
      (target instanceof Node && target.contains(this))

    // Used here. Without this it also closed a modal dialog the popover was
    // in: one press took both, and the user lost the dialog.
    event.preventDefault()
    this.hide()
    // Without this focus is on a panel that no longer exists, and the next
    // key press starts at the top of the page.
    if (fromWindow) this.triggerElement?.focus()
  }

  /** Works out where the panel goes, against the button's place on screen. */
  private reposition = (): void => {
    if (!this.open || !this.panel || !this.triggerElement) return

    const anchor = this.triggerElement.getBoundingClientRect()
    const panel = this.panel.getBoundingClientRect()

    const below = this.placement.startsWith("bottom")
    // `start` and `end` follow the reading direction: in a right-to-left
    // document `start` is the button's right edge. Without this the panel was on
    // the wrong side of the button in RTL. `:dir(rtl)` and not `direction` from
    // `getComputedStyle`: the stylesheet flips the value with `:dir(rtl)`, so
    // both read the HTML direction from `dir`. A page that sets
    // `direction: rtl` in CSS without `dir` is not flipped, neither here nor in
    // the stylesheet, as with the background icons.
    const rtl = this.panel.matches(":dir(rtl)")
    const alignRight = this.placement.endsWith("end") !== rtl

    const { top, left } = place(
      anchor,
      panel,
      below,
      alignRight,
      undefined,
      documentOf(this),
    )

    this.panel.style.setProperty("--lt-popover-top", `${top}px`)
    this.panel.style.setProperty("--lt-popover-left", `${left}px`)
    // Shrunk to nothing, as `.lt-sr-only` is, while the button is out of
    // view: a screen reader is told what it was told before, and a press
    // there goes to what lies under it. Not while the focus is in the panel
    // (`focusIn`). An empty value removes it, and it is compared first,
    // since the component observes the panel's `style`.
    const clip = this.triggerInView || this.focusIn ? "" : "inset(50%)"
    if (this.panel.style.getPropertyValue("--lt-popover-clip") !== clip)
      this.panel.style.setProperty("--lt-popover-clip", clip)
    hearStyleTaken(this.panel)
  }

  private emit(open: boolean): void {
    this.dispatchEvent(
      new CustomEvent("popover-toggle", {
        detail: { open },
        bubbles: true,
        composed: true,
      }),
    )
  }

  /**
   * Opens the panel. Through the setter also when it is open already, as
   * when the server sent `open`: the call is the app's message, and without
   * it the next patch without `open` closed the panel.
   */
  show(): void {
    const was = this.open
    this.open = true
    if (!was) this.emit(true)
  }

  /** Closes the panel. Through the setter also when it is closed, as `show()`. */
  hide(): void {
    const was = this.open
    this.open = false
    if (was) this.emit(false)
  }

  /** Opens or closes. */
  toggle(): void {
    if (this.open) this.hide()
    else this.show()
  }
}

/** Whether `node` is a modal dialog on top of the popover, and not one it is in. */
function isModalOver(node: unknown, popover: LtPopover): boolean {
  return (
    node instanceof HTMLDialogElement &&
    node.matches(":modal") &&
    !node.contains(popover)
  )
}

export function defineLtPopover(tagName: string = LT_POPOVER_TAG): void {
  defineElement(tagName, LtPopover)
}
