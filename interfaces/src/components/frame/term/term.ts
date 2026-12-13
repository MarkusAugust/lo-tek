import { attributes, checkedIds } from "../../css/shared.js"

export const TERM_CLASS = "lt-term" as const
export const TERM_ENTRY_CLASS = "lt-term__entry" as const

export type TermOptions = {
  /**
   * Id of the entry in the glossary: the `<div>` around the `<dt>` and
   * `<dd>`. The word links to it, and the web component shows the entry
   * itself as the card. Make it from the term, such as `term-signal`, so it
   * is the same on every render.
   */
  id: string
}

export type TermAttributes = {
  word: {
    class: typeof TERM_CLASS
    href: string
    "aria-details": string
    "aria-expanded": "false"
  }
  entry: {
    class: typeof TERM_ENTRY_CLASS
    id: string
  }
}

/**
 * The attributes for a word in the text that is explained in a glossary on
 * the same page.
 *
 * The word is a link to the entry, and `aria-details` says the entry
 * explains it. `<lt-term>` around the link opens the entry as a card by the
 * word, and keeps `aria-expanded` up to date.
 *
 * `aria-expanded="false"` is written from the start. Safari exposes no state
 * for an `aria-expanded` that only a script writes, on a page with a
 * stylesheet linked in the body or with the word in a shadow root, and
 * VoiceOver then said neither collapsed nor expanded (Safari 27.2 on macOS 27.2, 2026-12-13).
 * In the markup, the state is announced.
 *
 * In React it also avoids a mismatch, which React reports for an attribute
 * the web component writes on an element React rendered.
 *
 * ```ts
 * const signal = lt.term({ id: "term-signal" })
 * ```
 * ```html
 * <p>Datastar keeps <lt-term><a {...signal.word}>signals</a></lt-term> in the browser.</p>
 * <dl>
 *   <div {...signal.entry}><dt>Signal</dt><dd>A value Datastar keeps in the browser.</dd></div>
 * </dl>
 * ```
 */
export function term({ id }: TermOptions): TermAttributes {
  // A made-up id would point at nothing: the entry is in the glossary, and
  // only the template knows its id.
  if (typeof id !== "string" || id.trim() === "") {
    throw new Error(
      "lt.term(): id is required. It is the id of the entry in the glossary, " +
        'such as "term-signal".',
    )
  }
  // `aria-details` is a list of ids too.
  checkedIds("lt.term()", { id })
  return {
    word: attributes({
      class: TERM_CLASS,
      href: `#${id}`,
      "aria-details": id,
      "aria-expanded": "false" as const,
    }),
    entry: attributes({
      class: TERM_ENTRY_CLASS,
      id,
    }),
  }
}
