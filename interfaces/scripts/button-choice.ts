/**
 * Two faults in how our own examples choose buttons, which a reader copies.
 *
 *   - More than one `lt-button` without `data-variant` in one form, dialog,
 *     dialog footer or card. The filled button is the main action, and two
 *     of them side by side leave the user to guess which one it is.
 *   - A button that says "Submit", "OK" or "Send". A button says what it
 *     does: "Order the job", "Upload the firmware".
 *
 * These are LO-TEK's taste and not faults in HTML, so they are held only in
 * the examples, by `check-agent.ts` for the rulebooks and `check-recipes.ts`
 * for the pages and the patterns, and never in `lotek check`.
 *
 * The markup is read tag by tag, without a DOM, since the guards run in Bun.
 * A template expression in an attribute counts as written: `data-variant=
 * "{{.Variant}}"` has a variant.
 */

/** The texts that do not say what a button does. Compared without case. */
export const VAGUE_TEXTS = ["submit", "ok", "send"]

type Open = { tag: string; name: string; container: boolean; filled: number }

const TAG = /<(\/?)([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g

const attribute = (attributes: string, name: string): string | undefined => {
  const match = new RegExp(
    `(?:^|\\s)${name}(?:\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+)))?(?=\\s|/|$)`,
    "i",
  ).exec(attributes)
  if (!match) return undefined
  return match[1] ?? match[2] ?? match[3] ?? ""
}

const classes = (attributes: string) =>
  (attribute(attributes, "class") ?? "").split(/\s+/)

const text = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim()

/** What is wrong with the buttons in a piece of markup, one line each. */
export function buttonChoiceFaults(markup: string): string[] {
  const faults: string[] = []
  const open: Open[] = []
  for (const match of markup.matchAll(TAG)) {
    const [whole, closing, rawTag, attributes] = match
    const tag = rawTag.toLowerCase()
    if (closing) {
      const at = open.map((o) => o.tag).lastIndexOf(tag)
      if (at !== -1) open.length = at
      continue
    }
    const list = classes(attributes)
    const isButton = list.includes("lt-button")
    if (isButton) {
      const start = (match.index ?? 0) + whole.length
      const end = markup.indexOf(`</${tag}>`, start)
      const said =
        tag === "input"
          ? (attribute(attributes, "value") ?? "")
          : text(end === -1 ? "" : markup.slice(start, end))
      if (VAGUE_TEXTS.includes(said.toLowerCase()))
        faults.push(
          `a button says "${said}", which does not say what it does`,
        )
      if (attribute(attributes, "data-variant") === undefined) {
        const container = [...open].reverse().find((o) => o.container)
        if (container) {
          container.filled += 1
          if (container.filled === 2)
            faults.push(
              `a ${container.name} has more than one lt-button without data-variant, so the main action is not clear`,
            )
        }
      }
    }
    const voidTag = /^(input|br|img|hr|meta|link|source|wbr)$/.test(tag)
    if (voidTag || whole.endsWith("/>")) continue
    open.push({
      tag,
      name:
        list.includes("lt-card")
          ? "card"
          : list.includes("lt-dialog__footer")
            ? "dialog footer"
            : tag,
      container:
        tag === "form" ||
        tag === "dialog" ||
        list.includes("lt-card") ||
        list.includes("lt-dialog__footer"),
      filled: 0,
    })
  }
  return faults
}
