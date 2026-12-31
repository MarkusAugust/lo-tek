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
 * It is HTML, Astro, or a template: a template tag inside a tag (`<?= $x ?>`,
 * `<%= x %>`, `{{ .X }}`) does not end it, and a variant a template or
 * Datastar writes (`{{if .Draft}}data-variant="secondary"{{end}}`,
 * `data-attr:data-variant`) counts as written. In Astro, `{...lt.button()}`
 * is a button, with a variant when the call names one, and
 * `{...lt.card()}` a card.
 *
 * A button counts for every form, dialog and dialog footer around it, up to
 * the nearest card, so a dialog's body and its footer are one dialog, and a
 * card in a form has a main action of its own.
 *
 * Not read: the two branches of a template condition, of which only one is
 * written out, count as two buttons. No example has one today.
 *
 * The guards also compare `buttons`, how many the reader found, with
 * `writtenButtons()`, a count of the text, so a reader that stops seeing
 * buttons turns them red.
 */

/** The texts that do not say what a button does. Compared without case. */
export const VAGUE_TEXTS = ["submit", "ok", "send"]

type Open = { tag: string; name: string; container: boolean; filled: number }

/** A template tag, which may hold `>` and quotes of its own. */
const TEMPLATE = String.raw`<\?[\s\S]*?\?>|<%[\s\S]*?%>|\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\}`
/** An Astro or JSX expression in a tag, one level of braces inside. */
const EXPRESSION = String.raw`\{(?:[^{}]|\{[^{}]*\})*\}`
const TAG = new RegExp(
  String.raw`<(\/?)([a-zA-Z][\w-]*)((?:${TEMPLATE}|${EXPRESSION}|"[^"]*"|'[^']*'|[^>"'{<])*)>`,
  "g",
)

const withoutComments = (markup: string) =>
  markup.replace(/<!--[\s\S]*?-->/g, (comment) => " ".repeat(comment.length))

/** The value of an attribute, `""` when it is there without one. */
const attribute = (attributes: string, name: string): string | undefined => {
  const match = new RegExp(
    String.raw`(?:^|[\s}"'%>])(?:[\w-]+:)?${name}(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?(?=[\s/{<]|$)`,
    "i",
  ).exec(attributes)
  if (!match) return undefined
  return match[1] ?? match[2] ?? match[3] ?? ""
}

/** The builder function a spread in the tag calls, as `button`, and its options. */
const spreads = (attributes: string) =>
  [...attributes.matchAll(/\{\.\.\.\s*lt\.(\w+)\s*\(([^)]*)\)\s*\}/g)].map(
    ([, name, options]) => ({ name, options }),
  )

const classes = (attributes: string) => [
  ...(attribute(attributes, "class") ?? "").split(/\s+/),
  ...spreads(attributes).map((s) => `lt-${s.name}`),
]

/** A variant other than `primary`, which is the default and filled. */
const hasVariant = (attributes: string) => {
  const written = attribute(attributes, "data-variant")
  return (
    (written !== undefined && written.toLowerCase() !== "primary") ||
    spreads(attributes).some(
      (s) =>
        s.name === "button" &&
        /\bvariant\b/.test(s.options) &&
        !/\bvariant\s*:\s*["']primary["']/.test(s.options),
    )
  )
}

const text = (html: string) =>
  html
    .replace(new RegExp(TEMPLATE, "g"), " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/\s+/g, " ")
    .trim()

/** What a button says: its text, or the value of an input. */
function said(
  markup: string,
  tag: string,
  attributes: string,
  from: number,
): string {
  if (tag === "input") {
    const value = attribute(attributes, "value")
    if (value !== undefined) return value
    // The browser's own label, in an English page.
    return (attribute(attributes, "type") ?? "").toLowerCase() === "submit"
      ? "Submit"
      : ""
  }
  const end = markup.toLowerCase().indexOf(`</${tag}>`, from)
  return text(end === -1 ? "" : markup.slice(from, end))
}

/** What is wrong with the buttons in a piece of markup, and how many it read. */
export function buttonChoice(input: string): {
  faults: string[]
  buttons: number
} {
  const markup = withoutComments(input)
  const faults: string[] = []
  const open: Open[] = []
  let buttons = 0
  for (const match of markup.matchAll(TAG)) {
    const [whole, closing, rawTag, attributes] = match
    const tag = rawTag.toLowerCase()
    if (closing) {
      const at = open.map((o) => o.tag).lastIndexOf(tag)
      if (at !== -1) open.length = at
      continue
    }
    const list = classes(attributes)
    if (list.includes("lt-button")) {
      buttons += 1
      const words = said(
        markup,
        tag,
        attributes,
        (match.index ?? 0) + whole.length,
      )
      if (VAGUE_TEXTS.includes(words.toLowerCase()))
        faults.push(`a button says "${words}", which does not say what it does`)
      if (!hasVariant(attributes)) {
        for (const container of [...open].reverse()) {
          if (!container.container) continue
          container.filled += 1
          if (container.filled === 2)
            faults.push(
              `a ${container.name} has more than one lt-button without data-variant, so the main action is not clear`,
            )
          if (container.name === "card") break
        }
      }
    }
    const voidTag = /^(input|br|img|hr|meta|link|source|wbr)$/.test(tag)
    if (voidTag || whole.endsWith("/>")) continue
    open.push({
      tag,
      name: list.includes("lt-card")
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
  return { faults, buttons }
}

/** What is wrong with the buttons in a piece of markup, one line each. */
export const buttonChoiceFaults = (markup: string) =>
  buttonChoice(markup).faults

/**
 * How many buttons the text names, counted without reading tags: a class
 * attribute with `lt-button` in it, and a spread of `lt.button()`. What the
 * reader in `buttonChoice` finds must come to the same number.
 */
export const writtenButtons = (markup: string) =>
  [
    ...withoutComments(markup).matchAll(
      /\bclass(?:Name)?\s*=\s*(?:"[^"]*\blt-button(?![\w-])[^"]*"|'[^']*\blt-button(?![\w-])[^']*'|lt-button(?![\w-]))|\{\.\.\.\s*lt\.button\s*\(/gi,
    ),
  ].length
