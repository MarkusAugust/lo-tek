/**
 * Puts a scroll container around every table in the documentation.
 *
 * A table with three columns and code in the cells gets wider than a phone.
 * The first attempt was to let long words break, but then `<lt-error-summary>`
 * breaks in the middle of the tag, and the row becomes four lines tall with a
 * code background on every piece. It looks broken, and is harder to read than
 * dragging the table sideways.
 *
 * This is what we ask consumers to do with `.lt-table-scroll`, and we follow
 * the same recipe: `tabindex` so the keyboard can reach the columns beyond the
 * edge, and `role="region"` with a text, so the screen reader says which table
 * focus has landed in. The text is taken from the heading the table sits
 * under, since markdown tables have no `<caption>`.
 *
 * MarkdownContent.astro removes all three again for the tables that fit. A
 * table that does not scroll is neither a tab stop nor a region of its own in
 * the screen reader's list.
 *
 * Code in a cell may break between words, after a `/` in a path and after
 * `var(`, and nowhere else. Kept whole, a console message or a list of `var()` set the width of
 * its column, and the other columns were cut off at the edge even on a wide
 * screen. Left to the browser, it also breaks after a hyphen, as in
 * `<lt-error-` and `summary>`. So the code is cut into pieces that do not
 * break, with a space or a `<wbr>` between them. A `<wbr>` inside
 * `white-space: nowrap` gives no break in WebKit, which is why the pieces
 * are elements of their own. What is copied is the same text.
 * `check-table-width.ts` holds every table inside the page at 1280 and
 * 1440 pixels.
 */
export function rehypeTableScroll() {
  return (tree) => {
    visit(tree, { heading: "" })
  }

  function visit(node, state) {
    if (!node.children) return

    node.children = node.children.map((child) => {
      if (child.type === "element" && /^h[1-6]$/.test(child.tagName)) {
        state.heading = textIn(child)
      }

      visit(child, state)

      if (child.type !== "element" || child.tagName !== "table") return child

      breakCodeIn(child, false)

      return {
        type: "element",
        tagName: "div",
        properties: {
          className: ["table-scroll"],
          tabIndex: 0,
          role: "region",
          ariaLabel: state.heading ? `Table: ${state.heading}` : "Table",
        },
        children: [child],
      }
    })
  }
}

/** Cuts the text of every `<code>` in the table into pieces that do not break. */
function breakCodeIn(node, inCode) {
  if (!node.children) return
  const code = inCode || (node.type === "element" && node.tagName === "code")
  node.children = node.children.flatMap((child) => {
    if (code && child.type === "text") return pieces(child.value)
    breakCodeIn(child, code)
    return [child]
  })
}

/**
 * `found data-lt-written` gives two pieces with a space between them, and
 * `@lo-tek/interfaces` two with a `<wbr>` after the `/`. Only a `/` between
 * two parts of a path or an address is a place to break, so `</lt-field>`
 * and `https://` stay whole. `var(--lt-accordion-padding-inline)` breaks
 * after `var(`: the default of a variable must begin its row as it is, and
 * with the name in the column beside it, two such names did not fit.
 */
const BREAKS = /(?<=\s)|(?<=[\w.@-]\/)(?=[\w.@<-])|(?<=\bvar\()(?=--)/

function pieces(text) {
  const all = text.split(BREAKS)
  return all.flatMap((piece, index) => {
    const word = piece.trimEnd()
    const after = piece.slice(word.length)
    const nodes = []
    if (word) {
      nodes.push({
        type: "element",
        tagName: "span",
        properties: { className: ["unbroken"] },
        children: [{ type: "text", value: word }],
      })
    }
    if (after) nodes.push({ type: "text", value: after })
    else if (index < all.length - 1)
      nodes.push({
        type: "element",
        tagName: "wbr",
        properties: {},
        children: [],
      })
    return nodes
  })
}

/** The text in a node, without the links Starlight adds to headings. */
function textIn(node) {
  if (node.type === "text") return node.value
  if (!node.children) return ""

  return node.children
    .map((child) => textIn(child))
    .join("")
    .replace(/\s+/g, " ")
    .trim()
}
