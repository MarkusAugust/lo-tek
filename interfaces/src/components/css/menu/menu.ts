import { attributes } from "../shared.js"

export const MENU_CLASS = "lt-menu" as const

/** The `<li>` that starts a new group, with a line above it. */
export const MENU_GROUP_CLASS = "lt-menu__group" as const

export type MenuAttributes = {
  class: typeof MENU_CLASS
  role: "list"
}

/**
 * The attributes for a list of actions in a popover.
 *
 * The class goes on the `<ul>` that is the panel, beside the panel's.
 * `lt.popover({ menu: true })` writes the two together, for a template that
 * spreads the set. Each `<li>` holds a ghost button, a link that looks like
 * one, or a form with one.
 *
 * It is a list of buttons, and not `role="menu"`: Tab goes from one to the
 * next, as the reader expects of buttons. `role="list"` is there since Safari
 * does not count a `<ul>` without bullets as a list.
 *
 * ```ts
 * const box = lt.popover({ id: "actions", menu: true })
 * ```
 * ```html
 * <ul {...box.panel}>
 *   <li><button {...lt.button({ variant: "ghost" })}>Mark it returned</button></li>
 * </ul>
 * ```
 */
export const menu = Object.assign(
  (): MenuAttributes => attributes({ class: MENU_CLASS, role: "list" }),
  {
    /** The class on the `<li>` that starts a new group. */
    group: MENU_GROUP_CLASS,
  },
)
