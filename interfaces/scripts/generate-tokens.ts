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
 * `color-scheme` follows the tokens, so the browser's own parts follow them.
 *
 * The property controls what the browser draws itself: the dropdown of a
 * `<select>`, scrollbars, the calendar panel of a date field and the canvas
 * of a page without a background of its own. Wherever the tokens are dark,
 * it is `dark`, and that is written in the same places as the dark tokens:
 * beside the media query (with one condition, below), in the theme blocks and
 * in the picker's options. Where the tokens are light, it is `light` in a
 * light theme block, and otherwise the browser's own light default.
 *
 * Before, a page without a picker and without `data-theme` got none, and its
 * scrollbars and calendar stayed light on a dark machine while the tokens
 * were dark. The advice was to write `color-scheme: light dark` on `<html>`,
 * but outside a layer that beat `@layer lotek`, and a stored dark theme got
 * light scrollbars on a light machine. A page's own `color-scheme` still
 * wins, since the rules here are in the layer.
 *
 * It is not `color-scheme: light dark` on `:root`. On paper the tokens are
 * light, and Chromium and WebKit drew `light dark` dark when the machine was,
 * so `CanvasText` came out white.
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
 * "Follow the system" needs no rule at all: a value without a block matches
 * nothing, and then `:root` and the media query apply again, `color-scheme`
 * included. It once had a rule of its own for `color-scheme`, from when bare
 * `:root` got none; on paper it drew the browser's parts dark under light
 * tokens.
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
const control = (theme: string) =>
  `:root:has(.lt-theme-control[value="${theme}"]:checked)`

lines.push(
  "",
  "  @media screen and (prefers-color-scheme: dark) {",
  '    :root:not([data-theme="light"]) {',
  ...darkLines,
  ...derivedLines,
  "    }",
  "",
  /*
   * The browser's parts follow the dark tokens, except on a page where
   * LO-TEK is a guest. `color-scheme` is inherited, so on the root it is the
   * whole host's: dark scrollbars and form controls, and white text from
   * `CanvasText` on a background the host set to white. A guest marks its
   * part with `data-lt-boundary`, and with that anywhere on the page, the
   * root is left to the page. Unless the page has a theme picker: then the
   * page is LO-TEK's, and "follow the system" must follow it here too.
   * `:where` keeps the rule at (0,2,0), below the picker's own options.
   */
  '    :root:not([data-theme="light"]):where(',
  "        :not(:has([data-lt-boundary])),",
  "        :has(.lt-theme-control)",
  "      ) {",
  "      color-scheme: dark;",
  "    }",
  "",
  /*
   * The guest's own part, when it follows the system. The root is left to
   * the host, so without this the guest's date fields, lists and scrollbars
   * were light under dark tokens. Not where a light theme is chosen above
   * it or on it, since the tokens are light there, and not on a page with a
   * picker, whose root already carries the choice down. A guest with a
   * \`data-theme\` of its own gets the scheme from its theme block.
   */
  '    :root:not([data-theme="light"]):not(:has(.lt-theme-control))',
  "      [data-lt-boundary]:not(",
  "        [data-theme],",
  '        [data-theme="light"] *,',
  '        [data-theme="dark"] *',
  "      ) {",
  "      color-scheme: dark;",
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
   * body text was 1.23:1. Only `light` and `dark`: other values have no theme
   * block. `:where` gives zero specificity, so a component with `data-theme`
   * on it keeps its own surface.
   *
   * The root gets nothing. The package can be a guest on a page that is not
   * its own, and a background on `<html>` stopped the page's own `body`
   * background from filling the window. `lt-toast` is a fixed column above
   * the page, and must not become a dark stripe behind the messages.
   */
  "  :where(",
  '    [data-theme="light"]:not(:root, lt-toast),',
  '    [data-theme="dark"]:not(:root, lt-toast)',
  "  ) {",
  "    background-color: var(--lt-color-neutral-canvas);",
  "    color: var(--lt-color-neutral-text);",
  "  }",
  "",
  ...surfaceLines(),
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
