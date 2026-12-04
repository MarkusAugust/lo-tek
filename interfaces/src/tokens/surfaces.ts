/**
 * What `data-surface` fills an area with, and what is as usual in one.
 *
 * Not an entry of the package: the rules are in `tokens.css`, written by
 * `scripts/surfaces.ts`, which says how they work.
 */

/** The families an area can be filled with. They are the values of the attribute. */
export const SURFACES = ["accent", "brand1", "brand2", "brand3"] as const

/**
 * The components that paint a surface of their own. They are as usual inside
 * the area, and so is what is in them.
 *
 * The rest follow the area: what is transparent, and the controls that are a
 * mark and not a box with text in it, such as the checkbox. A checked one
 * with its ordinary fill cannot be told from an area of the same lightness.
 * `surface.browser.test.ts` fails on a component that paints a surface and
 * is in neither list.
 */
export const WITH_OWN_SURFACE = [
  '.lt-accordion:not([data-variant="ghost"])',
  ".lt-alert",
  ".lt-badge",
  ".lt-card",
  ".lt-connection-status__bar",
  ".lt-dialog",
  ".lt-error-summary",
  ".lt-file-upload",
  ".lt-input",
  ".lt-navigation__list:popover-open",
  ".lt-popover",
  ".lt-select",
  ".lt-session-timeout__dialog",
  ".lt-suggestion__empty",
  ".lt-suggestion__list",
  ".lt-term__entry:popover-open",
  ".lt-textarea",
  ".lt-toast__message",
  ".lt-tooltip__bubble",
] as const
