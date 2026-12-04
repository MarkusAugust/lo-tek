/**
 * Writing the attributes as text, for a server that builds HTML as strings.
 *
 * In JSX and Astro you spread the object, and in the browser
 * `lt.setAttributes` puts it on an element. A server that answers Datastar or
 * htmx with strings has neither: it needs the text that goes into the tag.
 */

/** A set to write as text: one from a builder function, or your own. */
export type HtmlAttributes = Record<
  string,
  string | number | boolean | null | undefined
>

/**
 * The attributes where `true` and `false` are values and not on and off:
 * every `aria-*`, and the four in the HTML standard. Without a value, or left
 * out, they mean something else.
 */
const IS_WORD =
  /^(?:aria-.+|contenteditable|draggable|spellcheck|writingsuggestions)$/i

/**
 * The names React has for an attribute HTML calls something else. The browser
 * keeps `className` as an attribute that does nothing. A name that differs
 * only in case, such as `popoverTarget`, is the right one to the browser.
 */
const REACT_NAMES = new Map([
  ["className", "class"],
  ["htmlFor", "for"],
  ["defaultValue", "value"],
  ["defaultChecked", "checked"],
])

/** What the HTML standard does not allow in an attribute name, and `<`. */
const NOT_IN_A_NAME = /[\s\p{Cc}"'<>/=]/u

const escapeText = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")

/** The classes in both, in order and without duplicates. */
const joinClasses = (earlier: string, added: string) =>
  [...new Set(`${earlier} ${added}`.split(/[ \t\n\f\r]+/))]
    .filter(Boolean)
    .join(" ")

/**
 * Writes the attributes from `lt` functions as HTML, with the values escaped.
 *
 * ```ts
 * import { lt } from "@lo-tek/interfaces"
 *
 * `<button ${lt.toHtml(lt.button({ variant: "ghost" }), { name: "close" })}>Close</button>`
 * // <button class="lt-button" data-variant="ghost" name="close">Close</button>
 * ```
 *
 * `true` is written as the name alone, and `false`, `null` and `undefined`
 * are left out. Where `true` and `false` are values of the attribute, as in
 * `aria-expanded`, the word is written. With several sets a later one wins,
 * and the classes are joined. `undefined` and `null` do not override an
 * earlier set, and `false` takes the attribute away, as in
 * `lt.setAttributes`.
 *
 * It throws on what is not an attribute: a name with a space or a quote in
 * it, a name only React has, and a function or an object as the value. No
 * text gets out of its attribute. What the attribute does with it is still
 * yours to judge, as an address from a user in `href`, and the names must be
 * your own, since `onclick` is also a name.
 */
export function toHtml(...sets: HtmlAttributes[]): string {
  const merged = new Map<string, string | boolean>()
  for (const set of sets) {
    for (const [name, value] of Object.entries(set)) {
      if (name === "" || NOT_IN_A_NAME.test(name))
        throw new Error(
          `lt.toHtml: ${JSON.stringify(name)} is not the name of an attribute. A name has no spaces, quotes, =, /, < or >.`,
        )
      const html = REACT_NAMES.get(name)
      if (html)
        throw new Error(
          `lt.toHtml: ${name} is React's name, and does nothing in HTML. Write ${html}. The sets from @lo-tek/interfaces/react have React's names, and lt.toHtml from there writes them.`,
        )
      if (typeof value === "function" || (value && typeof value === "object"))
        throw new Error(
          `lt.toHtml: ${name} is ${typeof value === "function" ? "a function" : "an object"}, and an attribute in HTML is text. Write it as text.`,
        )
      if (value === undefined || value === null) continue
      // `class: wide && "wide"` must not take the component's class away.
      if (name === "class" && typeof value === "boolean") continue
      const text = typeof value === "boolean" ? value : String(value)
      const earlier = merged.get(name)
      merged.set(
        name,
        name === "class" && typeof earlier === "string"
          ? joinClasses(earlier, String(text))
          : text,
      )
    }
  }
  const written: string[] = []
  for (const [name, value] of merged) {
    const text = IS_WORD.test(name) ? String(value) : value
    if (text === false) continue
    written.push(
      text === true || text === "" ? name : `${name}="${escapeText(text)}"`,
    )
  }
  return written.join(" ")
}
