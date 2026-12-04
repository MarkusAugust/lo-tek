import { attributes, createGuard } from "../shared.js"

export const DESCRIPTION_LIST_CLASS = "lt-description-list" as const

export const descriptionListVariants = ["default", "divided"] as const

export type DescriptionListVariant = (typeof descriptionListVariants)[number]
export type NonDefaultDescriptionListVariant = Exclude<
  DescriptionListVariant,
  "default"
>

export type DescriptionListOptions = {
  /** Plain, or with a line between the pairs. Default: `default`. */
  variant?: DescriptionListVariant
}

export type DescriptionListAttributes = {
  class: typeof DESCRIPTION_LIST_CLASS
  "data-variant"?: NonDefaultDescriptionListVariant
}

/**
 * The attributes for a list of labels and values, as the facts about one
 * thing.
 *
 * The class goes on a `<dl>`, with a `<div>` around each `<dt>` and its
 * `<dd>`. A screen reader then says which label a value belongs to, which it
 * cannot for a table without headings.
 *
 * ```ts
 * <dl {...descriptionList()}>
 *   <div><dt>Budget</dt><dd>EB 5,000,000</dd></div>
 * </dl>
 * ```
 */
export const descriptionList = Object.assign(
  ({
    variant = "default",
  }: DescriptionListOptions = {}): DescriptionListAttributes =>
    attributes({
      class: DESCRIPTION_LIST_CLASS,
      "data-variant": variant === "default" ? undefined : variant,
    }),
  {
    variants: descriptionListVariants,
    isVariant: createGuard(descriptionListVariants),
  },
)
