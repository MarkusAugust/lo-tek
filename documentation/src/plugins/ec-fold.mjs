/**
 * Folds parts of a code block together: `fold="3-30: the page"` in the meta
 * puts lines 3 to 30 in a `<details>` that says "28 lines: the page". Several
 * are separated by `|`.
 *
 * The patterns show whole files, and what the reader came for is then far down
 * in them. The lines are all in the page, so the copy button, the search in
 * the page and the Markdown version have the whole file.
 */
export function ecFold() {
  return {
    name: "lotek-ec-fold",
    baseStyles: `
      .ec-fold > summary {
        padding-block: 0.15em;
        padding-inline: var(--ec-codePadInl);
        color: var(--sl-color-gray-2);
        background: color-mix(in srgb, currentColor 12%, transparent);
        font-family: var(--ec-uiFontFml);
        font-size: var(--ec-uiFontSize);
        cursor: pointer;
      }
      .ec-fold > summary:hover {
        color: var(--sl-color-white);
      }
      .ec-fold > summary:focus-visible {
        outline: 2px solid var(--sl-color-text-accent);
        outline-offset: -2px;
      }
    `,
    hooks: {
      postprocessRenderedBlock: ({ codeBlock, renderData }) => {
        const meta = codeBlock.metaOptions.getString("fold")
        if (!meta) return
        const code = find(renderData.blockAst, "code")
        const lines = [...code.children]
        const folds = meta.split("|").map((part) => {
          const [, from, to, what] = /^(\d+)-(\d+):\s*(.+)$/.exec(part) ?? []
          if (!what || +to > lines.length || +from > +to)
            throw new Error(`fold="${part}" is not lines of the code block`)
          return { from: +from, to: +to, what }
        })
        // From the last, so the numbers of the ones before it still hold.
        for (const { from, to, what } of folds.reverse()) {
          const folded = code.children.slice(from - 1, to)
          code.children.splice(from - 1, folded.length, {
            type: "element",
            tagName: "details",
            properties: { className: ["ec-fold"] },
            children: [
              {
                type: "element",
                tagName: "summary",
                properties: {},
                children: [
                  {
                    type: "text",
                    value: `${folded.length} ${folded.length === 1 ? "line" : "lines"}: ${what}`,
                  },
                ],
              },
              ...folded,
            ],
          })
        }
      },
    },
  }
}

function find(node, tagName) {
  if (node.tagName === tagName) return node
  for (const child of node.children ?? []) {
    const found = find(child, tagName)
    if (found) return found
  }
}
