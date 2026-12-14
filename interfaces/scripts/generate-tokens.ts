import {
  colorTokens,
  cssTokens,
  darkColorTokens,
  darkTokens,
} from "../src/tokens/tokens"
import { elements } from "../src/vocabulary/elements"
import { surfaceIcons, surfaceLines } from "./surfaces"

const ELEMENTS = Object.keys(elements)

/*
 * Every `lt-` class the component stylesheets style, read from the
 * stylesheets themselves. Exact class selectors and not `[class*="lt-"]`: that
 * also matched an unrelated `lt-1`, and missed a class with a tab or a line
 * break in front.
 */
const CLASSES = new Set<string>()
for await (const file of new Bun.Glob("src/components/**/*.css").scan({
  cwd: `${import.meta.dir}/..`,
  absolute: true,
})) {
  const source = (await Bun.file(file).text()).replace(/\/\*[\s\S]*?\*\//g, "")
  for (const [, name] of source.matchAll(/\.(lt-[a-z0-9_-]+)/g))
    CLASSES.add(name)
}

/*
 * Children without a class of their own that get `display` from a component
 * rule. `hidden.browser.test.ts` looks for such rules in the stylesheets
 * itself, so a new child missing here fails there.
 */
const CHILDREN = [
  ".lt-accordion > summary",
  ".lt-breadcrumbs li",
  ".lt-description-list > div",
  ".lt-file-upload-list li",
  ".lt-navigation__list :is(li, ul, a)",
  ".lt-navigation > [popovertarget]",
  ".lt-pagination *",
  ".lt-select option",
  ".lt-table__opener > summary",
  ".lt-tabs__list a",
  // The label `label.css` styles in a field that is not registered yet.
  "lt-field > label",
]

const sections: Record<string, string[]> = {}

/*
 * The colours come from the matrix, the rest from `tokens.ts`.
 *
 * The system's own colours are the contract applied to the system's own
 * hues, so there is no hand-written copy that can drift from the promises.
 */
const all: Record<string, string> = {
  ...cssTokens,
  ...colorTokens,
  ...surfaceIcons.light,
}

for (const key of Object.keys(all)) {
  // The colours are grouped by family, the rest by kind: `--lt-color-danger-*`
  // becomes "lt-color-danger", `--lt-spacing-4` becomes "lt-spacing".
  const parts = key.replace(/^--/, "").split("-")
  const section = parts
    .slice(0, key.startsWith("--lt-color-") ? 3 : 2)
    .join("-")

  if (!sections[section]) sections[section] = []
  sections[section].push(`  ${key}: ${all[key]};`)
}

/*
 * Everything goes in a cascade layer.
 *
 * Without it, a consumer who wants their own colours would have to beat our
 * specificity. The dark media query uses :root:not([data-theme="light"]),
 * that is, 0,2,0, and a plain :root in the consumer's CSS loses to it. The
 * override then worked in the light theme and with data-theme, but silently
 * broke for everyone with the operating system in dark mode. CSS without a
 * layer always beats CSS in a layer, whatever the specificity, so a plain
 * :root is now enough.
 */
/*
 * `color-scheme` is set only where the page has chosen a theme, never on bare
 * `:root`.
 *
 * The property controls what the browser draws itself: the dropdown of a
 * `<select>`, scrollbars, the calendar panel of a date field and the canvas
 * of a page without a background of its own. It is inherited from `<html>`
 * downwards, and a child can opt out only with a counter-rule the host never
 * asked to write.
 *
 * On `:root`, LO-TEK took over the colour scheme of a document that is not
 * its own. A component that loads `lotek.css` into a host page gave the whole
 * host dark scrollbars and form controls in dark mode, and white text from
 * `CanvasText` on a background the host had set to white. A condition on
 * `data-lt-boundary` does not help: the stylesheet can be on the page before
 * the element is.
 *
 * So the choice is the page's: `data-theme="light"` or `"dark"`, the picker,
 * or `data-theme="auto"` for "follow the system" (below). A page's own
 * `color-scheme` still wins outside a layer, but it is no longer needed, and
 * the advice to write `light dark` on `<html>` beat a stored dark theme.
 */
const lines = [
  "/* Generated. Edit tokens.ts, not this file. */",
  "",
  "@layer lotek {",
  "  :root {",
]
for (const [index, [section, props]] of Object.entries(sections).entries()) {
  // A blank line between the groups, but not before the first: two in a row
  // would be flagged by biome every time the file is regenerated.
  if (index > 0) lines.push("")
  lines.push(`    /* ${section} */`)
  lines.push(...props.map((line) => `  ${line}`))
}
lines.push("  }")

const dark: Record<string, string> = {
  ...darkTokens,
  ...darkColorTokens,
  ...surfaceIcons.dark,
}
const darkNames = Object.keys(dark)

const darkLines = darkNames.map((name) => `      ${name}: ${dark[name]};`)

/*
 * The light values for exactly the tokens the dark theme overrides.
 *
 * Without this list, `[data-theme="light"]` had only `color-scheme`, while
 * `[data-theme="dark"]` had all 90. The two were not the same kind of rule:
 * the dark theme worked on any element, the light theme only on `<html>`,
 * because a child cannot override a variable it inherits without declaring it
 * again. A component with `data-theme="light"` on its own `<div>` therefore
 * got dark colours on a light host page.
 *
 * The list is built from the same keys, not from a hand-written copy, so the
 * two blocks cannot drift apart. A token without a light value would be an
 * error in `tokens.ts`, and stops the generation here.
 */
const lightLines = darkNames.map((name) => {
  const value = all[name]
  if (value === undefined)
    throw new Error(
      `${name} is overridden in the dark theme, but has no light value in tokens.ts.`,
    )
  return `      ${name}: ${value};`
})

/*
 * The tokens built from other tokens, such as the focus ring and the
 * disabled state.
 *
 * A `var()` in a custom property is computed where it is declared, and the
 * children inherit the finished value. With them only on `:root`, a section
 * with `data-theme="dark"` on a light page got the light focus ring, 2.4:1
 * against the dark surface, and a disabled button turned light grey.
 * Declared again in each theme block, the media query included so the blocks
 * stay alike, they are computed against the theme's colours, a generated
 * theme in the `lotek-theme` layer included.
 *
 * The cost is that an override on `:root` does not reach into a
 * `data-theme`: a declaration on the element itself beats a value it
 * inherits. The list is therefore written out, so a new alias like
 * `var(--lt-font-family-base)` does not end up here without someone deciding
 * it.
 */
const DERIVED = [
  "--lt-color-disabled-surface",
  "--lt-color-disabled-text",
  "--lt-focus-ring",
]
const derivedLines = DERIVED.map((name) => {
  if (all[name] === undefined)
    throw new Error(`${name} does not exist in tokens.ts.`)
  return `      ${name}: ${all[name]};`
})

/*
 * The dark theme is written twice, and that is on purpose.
 *
 * The media query makes the system setting apply without the consumer
 * writing anything. `:not([data-theme="light"])` lets an app force the light
 * theme on the whole document from a device set to dark.
 *
 * The attribute rules below are something else: they are theme boundaries,
 * and work on any element. Both declare all 90 tokens, so one theme can sit
 * inside another, both ways, and so an embedded component can lock its own
 * tree without touching the host.
 */
/*
 * `.lt-theme-control` lets the user choose a theme without a line of
 * JavaScript.
 *
 * The class is on a radio button, and `value` says which theme it selects.
 * The selector becomes an extra line on the theme blocks rather than a copy
 * of them, so the 90 tokens are in one place.
 *
 * "Follow the system" needs no token block: a value without a block matches
 * nothing, and then `:root` and the media query apply again. It has one rule
 * for `color-scheme`, the same as `data-theme="auto"`'s (below).
 *
 * The control wins over `data-theme` on the same element, since `:has()`
 * takes the specificity of its argument. That is on purpose: the server
 * sends the choice it has stored, and the click should take effect before
 * the response is back. The order is tested in all three engines in
 * `theme.browser.test.ts`, not worked out here.
 */
/*
 * The dark theme is for the screen, both where the system chooses it and
 * where a person does. A browser leaves the backgrounds out on paper and
 * keeps the text colour, so a page in the dark theme was printed as pale grey
 * on white. On paper nothing here matches, and the values from `:root` apply.
 */
// Biome indents the inside of `:has(` and `:not(` two more inside an `@media`.
const autoRule = (scheme: "light" | "dark", indent: string) => {
  const more = indent.length > 2 ? "  " : ""
  return [
    // The ancestor list is written out, for Biome's line length.
    '[data-theme="auto"]:not(',
    `${more}  :where([data-theme="light"] *, [data-theme="dark"] *)`,
    `${more}),`,
    ':root:not([data-theme="light"]):not([data-theme="dark"]):has(',
    `${more}  .lt-theme-control[value="auto"]:checked`,
    `${more}) {`,
    `  color-scheme: ${scheme};`,
    "}",
  ].map((line) => indent + line)
}

const control = (theme: string) =>
  `:root:has(.lt-theme-control[value="${theme}"]:checked)`

lines.push(
  "",
  "  @media screen and (prefers-color-scheme: dark) {",
  '    :root:not([data-theme="light"]) {',
  ...darkLines,
  ...derivedLines,
  "    }",
  "  }",
  "",
  // When the app forces a theme, the browser's own surfaces must follow.
  // Otherwise an app set to the light theme on a dark device gets a black
  // dropdown under a white field.
  '  [data-theme="light"],',
  `  ${control("light")} {`,
  "    color-scheme: light;",
  "",
  ...lightLines.map((l) => l.slice(2)),
  ...derivedLines.map((l) => l.slice(2)),
  "  }",
  "",
  "  @media screen {",
  '    [data-theme="dark"],',
  `    ${control("dark")} {`,
  "      color-scheme: dark;",
  "",
  ...darkLines,
  ...derivedLines,
  "    }",
  "  }",
  "",
  /*
   * A theme boundary also gives the surface and the text. Without this, a
   * `<div data-theme="dark">` on a light page was transparent: the tokens
   * turned dark, but the background was still the page's white, and the
   * body text was 1.23:1. `auto` too, with the colours it inherits: a guest
   * that followed the system on a white host had near-white text on white
   * on a dark machine. A typo gets nothing. `:where` gives zero specificity,
   * so a component with `data-theme` on it keeps its own surface.
   *
   * The root gets nothing. The package can be a guest on a page that is not
   * its own, and a background on `<html>` stopped the page's own `body`
   * background from filling the window. `lt-toast` is a fixed column above
   * the page, and must not become a dark stripe behind the messages.
   */
  "  :where(",
  '    [data-theme="light"]:not(:root, lt-toast),',
  '    [data-theme="dark"]:not(:root, lt-toast),',
  '    [data-theme="auto"]:not(:root, lt-toast)',
  "  ) {",
  "    background-color: var(--lt-color-neutral-canvas);",
  "    color: var(--lt-color-neutral-text);",
  "  }",
  "",
  ...surfaceLines(),
  "",
  /*
   * "Follow the system", chosen with \`data-theme="auto"\` or with the
   * picker. No tokens: they fall back on \`:root\` and the media query. Only
   * the browser's own parts need to be told, \`dark\` where the tokens are
   * dark and \`light\` elsewhere, on paper too. \`light dark\` would have let
   * the browser choose, and Chromium and WebKit drew it dark on paper under
   * light tokens.
   *
   * \`auto\` is not a token block, so inside a chosen theme it would have
   * said dark over light tokens; there it leaves the theme's scheme alone.
   * Under the picker's choice the rule after the media query does the same.
   * The picker's \`auto\` gives way to the server's \`data-theme\` on the
   * root, as its tokens do: without that, \`:has()\` being more specific,
   * it won on \`color-scheme\` and gave dark colours with light scrollbars.
   * It asks about the value, so a typo behaves like no attribute.
   *
   * The ancestors are in \`:where()\`, so the rule stays (0,1,0) on an
   * \`<html>\` with \`data-theme="auto"\`, below the picker's choices.
   */
  ...autoRule("light", "  "),
  "",
  "  @media screen and (prefers-color-scheme: dark) {",
  ...autoRule("dark", "    "),
  "  }",
  "",
  /*
   * Under the picker's light or dark, an \`auto\` part takes the scheme of
   * what it is in, as its tokens do. Not under its "Follow the system":
   * there the part follows the system as without a picker, also inside an
   * element with a \`color-scheme\` of its own. (0,5,0), above the rule
   * before; it never matches \`<html>\`, where the picker's own (0,4,0)
   * decides.
   *
   * Not as an arm of the \`:not()\` above: a \`:has()\` on \`:root\` that a
   * combinator leads away from, inside \`:not()\`, \`:is()\` or \`:where()\`,
   * made Chromium restyle the whole document on every checkbox, option and
   * \`value\` change, 7 to 15 ms on 10,000 elements (reviews c3d and c3e).
   * Here, outside a logical pseudo-class, it costs nothing measurable.
   * \`theme.browser.test.ts\` forbids the costly form.
   */
  '  :root:has(.lt-theme-control:checked:not([value="auto"])) [data-theme="auto"] {',
  "    color-scheme: inherit;",
  "  }",
  "",
  /*
   * `hidden` must hide, also a component that sets `display` itself.
   *
   * Author styles in any layer beat the browser's
   * `[hidden] { display: none }`, so `<div class="lt-alert" hidden>` stayed
   * visible. `!important` in the layer is what the browser itself does, and
   * beats all ordinary declarations whatever the specificity, variants like
   * `.lt-select[data-picker="styled"] option` included. It also beats the
   * consumer's own `!important` without a layer, so `hidden` cannot be
   * overridden here.
   *
   * The elements are listed separately, since a web component needs no
   * class, and the children in `CHILDREN` have none. `until-found` must not be
   * hidden completely: the browser searches in it.
   */
  "  :is(",
  ...[
    ...[...CLASSES].sort().map((name) => `.${name}`),
    ...ELEMENTS,
    ...CHILDREN,
  ].map(
    (selector, i, list) => `    ${selector}${i < list.length - 1 ? "," : ""}`,
  ),
  '  )[hidden]:not([hidden="until-found" i]) {',
  "    /* biome-ignore lint/complexity/noImportantStyles: `hidden` must win over the component's `display`, as the browser itself does */",
  "    display: none !important;",
  "  }",
  "}",
)

await Bun.write(
  new URL("../src/tokens/tokens.css", import.meta.url),
  `${lines.join("\n")}\n`,
)

console.log(
  `✓ tokens.css generated: ${Object.keys(all).length} values, ${darkLines.length} overridden in the dark theme`,
)
