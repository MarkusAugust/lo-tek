/**
 * What the recipe extractor reads from a page with frontmatter.
 *
 * A page starts with its frontmatter between two lines of `---`. Read as
 * Markdown, the second `---` underlines what stands above it, and the
 * frontmatter became a heading: a block before the page's first `##` got
 * "title: …" for its section.
 */

import { expect, test } from "bun:test"
import { extractPage } from "./extract-recipes"

const FRONTMATTER = `---
title: Type-safe use
description: One namespace, one shape.
---
`

const PAGE = `${FRONTMATTER}
Some words first.

\`\`\`html
<button class="lt-button" data-variant="secondary">Save draft</button>
\`\`\`

<Tabs>
  <TabItem label="Plain HTML">
    \`\`\`html
    <p class="lt-paragraph">In a tab</p>
    \`\`\`
  </TabItem>
</Tabs>

<Example code={\`<p class="lt-paragraph">An example</p>\`} />

## The first heading

\`\`\`html
<p class="lt-paragraph">Under the heading</p>
\`\`\`
`

test("a page with frontmatter: what stands before the first heading has no section", () => {
  const page = extractPage(PAGE)
  expect(page.rest.map((block) => block.section)).toEqual([
    null,
    "The first heading",
  ])
  expect(page.tabs.map((tab) => tab.section)).toEqual([null])
  expect(page.examples.map((example) => example.section)).toEqual([null])
})

test("a page with frontmatter: the frontmatter is no tab, example or block", () => {
  const page = extractPage(PAGE)
  const everything = JSON.stringify(page)
  expect(everything).not.toContain("title:")
  expect(everything).not.toContain("description:")
  expect(page.rest.map((block) => block.code)).toEqual([
    '<button class="lt-button" data-variant="secondary">Save draft</button>',
    '<p class="lt-paragraph">Under the heading</p>',
  ])
  expect(page.tabs).toHaveLength(1)
  expect(page.examples).toHaveLength(1)
})

test("a page with frontmatter: the lines the extractor reports are the page's lines", () => {
  // The <Example> without code stands on line 8 of the page as written.
  const page = `${FRONTMATTER}
Some words.

<Example styles={["paragraph"]} />
`
  expect(page.split("\n")[7]).toBe('<Example styles={["paragraph"]} />')
  expect(() => extractPage(page)).toThrow("line 8: an <Example> without code")
})

test("a page without frontmatter reads as before", () => {
  const page = extractPage(PAGE.slice(FRONTMATTER.length))
  expect(page.rest.map((block) => block.section)).toEqual([
    null,
    "The first heading",
  ])
})
