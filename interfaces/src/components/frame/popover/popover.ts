import { MENU_CLASS } from "../../css/menu/menu.js"
import { attributes, checkedIds, idOrFallback } from "../../css/shared.js"

export const POPOVER_CLASS = "lt-popover" as const

const PANEL_WITH_MENU = `${POPOVER_CLASS} ${MENU_CLASS}` as const

/** Which edge of the button the panel hangs from. `start` and `end` follow the reading direction. */
export const popoverPlacements = [
  "bottom-start",
  "bottom-end",
  "top-start",
  "top-end",
] as const
export type PopoverPlacement = (typeof popoverPlacements)[number]

export function isPopoverPlacement(value: unknown): value is PopoverPlacement {
  return (popoverPlacements as readonly unknown[]).includes(value)
}

export type PopoverOptions = {
  /**
   * Id of the panel. Connects the button to the panel with `aria-controls`
   * and `popovertarget`.
   * Make it from a key in the data, never from the loop index or a counter,
   * so it is unique on the page and the same on every render.
   */
  id: string
  /** The panel is open. Default: closed. */
  open?: boolean
  /** Which edge the panel hangs from. Default: `bottom-start`. */
  placement?: PopoverPlacement
  /**
   * The panel is a list of actions, and gets the class `lt-menu` too. Default:
   * off.
   */
  menu?: boolean
}

export type PopoverAttributes = {
  host: {
    open?: true
    placement?: PopoverPlacement
  }
  trigger: {
    type: "button"
    "aria-expanded": "true" | "false"
    "aria-controls": string
    popovertarget: string
  }
  panel: {
    class: typeof POPOVER_CLASS | typeof PANEL_WITH_MENU
    id: string
    role?: "list"
    popover: "auto"
  }
}

/**
 * The attributes for a popover.
 *
 * The server writes both the button and the panel, with the wiring between
 * them, and the browser opens the panel with that alone. `<lt-popover>` works
 * out the position, and closes the panel when the focus leaves it.
 *
 * ```ts
 * const box = lt.popover({ id: "help" })
 * ```
 * ```html
 * <lt-popover>
 *   <button {...box.trigger}>What is the late fee?</button>
 *   <div {...box.panel}>EB 100 a night past the return date. No exceptions.</div>
 * </lt-popover>
 * ```
 */
export const popover = Object.assign(
  ({
    id: givenId,
    open = false,
    placement = "bottom-start",
    menu = false,
  }: PopoverOptions): PopoverAttributes => {
    // The fallback only matters to someone without a type check.
    const id = idOrFallback("lt.popover()", givenId)
    checkedIds("lt.popover()", { id })

    return {
      host: attributes({
        // `open` must be on the host, not only in the button's aria-expanded.
        // Without it the markup said the panel was open while the component
        // thought it was closed. No preserve list: if a patch removes the
        // attribute, the component puts it back, and `server-controlled` turns
        // off the repair when the server is to decide the state.
        open: open ? (true as const) : undefined,
        placement: placement === "bottom-start" ? undefined : placement,
      }),
      trigger: attributes({
        // A button without `type` submits the form it is in.
        type: "button" as const,
        "aria-expanded": (open ? "true" : "false") as "true" | "false",
        "aria-controls": id,
        // The browser opens the panel with it before the component is there,
        // and without it. With `auto` below it must also be there: it is how
        // the browser knows that a press on the button is not one outside.
        popovertarget: id,
      }),
      panel: attributes({
        // Both classes in one set. Two sets with a class on one element are
        // joined by nothing a template spreads with: React keeps the last, and
        // Astro writes both, and the browser then reads the first.
        class: menu ? PANEL_WITH_MENU : POPOVER_CLASS,
        // As `lt.menu()` writes it.
        role: menu ? ("list" as const) : undefined,
        id,
        // `auto` and not `manual`: the browser closes it on Escape and on a
        // press outside, also when the component is not there.
        popover: "auto" as const,
      }),
    }
  },
  {
    // The guard hangs on the function, as elsewhere in `lt`, and is the way
    // to the placements from outside. The list is not on the function:
    // `placement` controls where JavaScript puts the panel, not CSS, and the
    // guard for the classes requires every list on a builder function to do
    // something in the CSS.
    isPlacement: isPopoverPlacement,
  },
)
