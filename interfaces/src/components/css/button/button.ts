import { attributes, createGuard } from "../shared.js"

export const BUTTON_CLASS = "lt-button" as const

export const buttonVariants = [
  "primary",
  "secondary",
  "ghost",
  "danger",
] as const

export type ButtonVariant = (typeof buttonVariants)[number]
export type NonPrimaryButtonVariant = Exclude<ButtonVariant, "primary">

export const buttonSizes = ["small", "medium"] as const

export type ButtonSize = (typeof buttonSizes)[number]
export type NonDefaultButtonSize = Exclude<ButtonSize, "medium">

export type ButtonOptions = {
  /** How weighty the action is. Default: `primary`. */
  variant?: ButtonVariant
  /** `small` is for a row in a table or a toolbar. Default: `medium`. */
  size?: ButtonSize
  /**
   * The button holds an icon and no text, and is a square. Give it a name
   * with `aria-label`.
   */
  iconOnly?: boolean
}

export type ButtonAttributes = {
  class: typeof BUTTON_CLASS
  "data-variant"?: NonPrimaryButtonVariant
  "data-size"?: NonDefaultButtonSize
  "data-icon-only"?: ""
}

/**
 * The attributes for a button.
 *
 * A button that can be on or off gets its look from `aria-pressed`, which you
 * set yourself, since only you know whether it is on.
 *
 * ```ts
 * <button {...button({ variant: "secondary" })}>Save draft</button>
 * ```
 */
export const button = Object.assign(
  ({
    variant = "primary",
    size = "medium",
    iconOnly,
  }: ButtonOptions = {}): ButtonAttributes =>
    attributes({
      class: BUTTON_CLASS,
      "data-variant": variant === "primary" ? undefined : variant,
      "data-size": size === "medium" ? undefined : size,
      "data-icon-only": iconOnly ? ("" as const) : undefined,
    }),
  {
    sizes: buttonSizes,
    isSize: createGuard(buttonSizes),
    /** The valid variants, for lookup and branching. */
    variants: buttonVariants,
    /** Checks whether a string from outside is a valid variant. */
    isVariant: createGuard(buttonVariants),
  },
)
