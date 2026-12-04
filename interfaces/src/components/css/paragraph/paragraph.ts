import { attributes, createGuard } from "../shared.js"

export const PARAGRAPH_CLASS = "lt-paragraph" as const

export const paragraphSizes = ["small", "medium", "large"] as const
export const paragraphVariants = ["default", "lead", "muted"] as const

export type ParagraphSize = (typeof paragraphSizes)[number]
export type ParagraphVariant = (typeof paragraphVariants)[number]
export type NonDefaultParagraphSize = Exclude<ParagraphSize, "medium">
export type NonDefaultParagraphVariant = Exclude<ParagraphVariant, "default">

export type ParagraphOptions = {
  /** Text size. `lead` has its own, and is the same in all of them. Default: `medium`. */
  size?: ParagraphSize
  /**
   * `lead` is the introduction right below the heading, and `muted` is text
   * beside what it belongs to, such as a date. Default: `default`.
   */
  variant?: ParagraphVariant
}

export type ParagraphAttributes = {
  class: typeof PARAGRAPH_CLASS
  "data-size"?: NonDefaultParagraphSize
  "data-variant"?: NonDefaultParagraphVariant
}

/**
 * The attributes for a paragraph.
 *
 * The width is limited to 70 characters. Longer lines make it hard to find
 * the start of the next one, and that is the most common reason a text is
 * hard to read even when the type is large enough.
 *
 * The class can also go on a `<span>` or a `<time>` in a line of text, which
 * is then as large as the text around it unless `size` says otherwise.
 *
 * ```ts
 * <p {...paragraph({ variant: "lead" })}>A short summary of what the page is about.</p>
 * ```
 */
export const paragraph = Object.assign(
  ({
    size = "medium",
    variant = "default",
  }: ParagraphOptions = {}): ParagraphAttributes =>
    attributes({
      class: PARAGRAPH_CLASS,
      "data-size": size === "medium" ? undefined : size,
      "data-variant": variant === "default" ? undefined : variant,
    }),
  {
    sizes: paragraphSizes,
    isSize: createGuard(paragraphSizes),
    variants: paragraphVariants,
    isVariant: createGuard(paragraphVariants),
  },
)
