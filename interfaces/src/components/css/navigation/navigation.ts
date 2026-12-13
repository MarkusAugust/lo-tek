import { attributes, checkedIds, createGuard, idOrFallback } from "../shared.js"

export const NAVIGATION_CLASS = "lt-navigation" as const
export const NAVIGATION_LIST_CLASS = "lt-navigation__list" as const
/** The heading over a group of places. */
export const NAVIGATION_HEADING_CLASS = "lt-navigation__heading" as const

export const navigationOrientations = ["horizontal", "vertical"] as const

export type NavigationOrientation = (typeof navigationOrientations)[number]
export type NonDefaultNavigationOrientation = Exclude<
  NavigationOrientation,
  "horizontal"
>

/** The breakpoints, by the names they have in the tokens. */
export const navigationFolds = ["md", "lg"] as const

export type NavigationFold = (typeof navigationFolds)[number]
export type NonDefaultNavigationFold = Exclude<NavigationFold, "md">

export type NavigationOptions = {
  /**
   * Id of the list. Connects the button to the list with `popovertarget`.
   * Make it from a key in the data, never from the loop index or a counter,
   * so it is unique on the page and the same on every render.
   */
  id: string
  /** What the navigation is, for screen readers, such as "Main menu". */
  label: string
  /**
   * How the places stand on a wide window: in a row, or in a column at the
   * side. Default: `horizontal`.
   */
  orientation?: NavigationOrientation
  /**
   * The window the places need. In a narrower one they are behind the
   * button. `md` is 48rem and `lg` is 64rem. Default: `md`.
   */
  fold?: NavigationFold
}

export type NavigationAttributes = {
  /** The `<nav>`. */
  nav: {
    class: typeof NAVIGATION_CLASS
    "aria-label": string
    "data-orientation"?: NonDefaultNavigationOrientation
    "data-fold"?: NonDefaultNavigationFold
  }
  /** The button that opens the menu on a narrow window. It has its look from `lt.button()`. */
  button: {
    type: "button"
    popovertarget: string
  }
  /** The `<ul>` with the places. */
  list: {
    class: typeof NAVIGATION_LIST_CLASS
    id: string
    popover: "auto"
  }
}

/**
 * The attributes for the main navigation of an app.
 *
 * The places are written once, as links in a list. On a wide window they are
 * a row, or a column with `orientation: "vertical"`. On a narrow one they are
 * behind the button. The list is the browser's own popover, so it opens and
 * closes without JavaScript.
 *
 * The place the user is at is marked with `aria-current="page"` on its link,
 * and with `aria-current="true"` when the page is somewhere under it.
 *
 * ```ts
 * const menu = lt.navigation({ id: "main-menu", label: "Main menu" })
 * ```
 * ```html
 * <nav {...menu.nav}>
 *   <button {...lt.button({ variant: "secondary" })} {...menu.button}>Menu</button>
 *   <ul {...menu.list}>
 *     <li><a href="/" aria-current="page">Overview</a></li>
 *     <li><a href="/incidents">Incidents</a></li>
 *   </ul>
 * </nav>
 * ```
 */
export const navigation = Object.assign(
  ({
    id: givenId,
    label,
    orientation = "horizontal",
    fold = "md",
  }: NavigationOptions): NavigationAttributes => {
    // The fallback only matters to someone without a type check.
    const id = idOrFallback("lt.navigation()", givenId)
    checkedIds("lt.navigation()", { id })

    return {
      nav: attributes({
        class: NAVIGATION_CLASS,
        "aria-label": label,
        "data-orientation":
          orientation === "horizontal" ? undefined : orientation,
        "data-fold": fold === "md" ? undefined : fold,
      }),
      button: attributes({
        // A button without `type` submits the form it is in.
        type: "button" as const,
        // No `aria-expanded`: the browser gives the button that state itself,
        // and one written here would stay as it was when the menu opens.
        popovertarget: id,
      }),
      list: attributes({
        class: NAVIGATION_LIST_CLASS,
        id,
        popover: "auto" as const,
      }),
    }
  },
  {
    /** The class on the heading over a group of places. */
    heading: NAVIGATION_HEADING_CLASS,
    orientations: navigationOrientations,
    isOrientation: createGuard(navigationOrientations),
    folds: navigationFolds,
    isFold: createGuard(navigationFolds),
  },
)
