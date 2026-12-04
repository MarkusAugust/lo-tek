/**
 * `data-surface`: a filled area in a brand colour, as `generate-tokens.ts`
 * writes it into `tokens.css` and the vocabulary describes it.
 *
 * Inside the area every colour role has another value and the same job:
 * `--lt-color-neutral-canvas` is the fill of the area, and the text roles are
 * the colour that is readable on it. The components are written as usual,
 * and so is a component of the app's own that reads the roles.
 *
 * A custom property cannot refer to itself, and the value a role had before
 * the area changed it is gone from everything inside. So the ordinary values
 * are kept under names of their own, `--lt-theme-*`, where a theme sets the
 * roles: on the root and on `data-theme`. The area is written from those, and
 * so is what gives a card in the area its ordinary colours back. They are
 * `var()`, so a theme file, and a colour the app has set on `:root`, come
 * along whichever version of the package the file was made with.
 */

import { roleToCss } from "../src/tokens/matrix"
import { FAMILIES, ROLES, type Role } from "../src/tokens/matrix-cells"
import { SURFACES, WITH_OWN_SURFACE } from "../src/tokens/surfaces"
import { cssTokens, darkTokens } from "../src/tokens/tokens"

type Declarations = Record<string, string>

/** What an area is written from: three colours of its family. */
const FILL = "var(--lt-surface-fill)"
const TEXT = "var(--lt-surface-text)"
const CONTENT = "var(--lt-surface-content)"
// The line breaks, here and in the selectors below, are Biome's.
const mix = (a: string, share: number, b: string) =>
  `color-mix(\n        in srgb,\n        ${a} ${share}%,\n        ${b}\n      )`

/**
 * The neutral family and the accent are in the hue of the area.
 *
 * `content` is readable on the fill with little to spare, and nothing fainter
 * is, so all three steps of text are that one. `text` lies on the
 * other side of the fill, so a surface in it makes the text more readable.
 * The fill is a little short of `content`: hover goes to the text role, and
 * could otherwise not be seen.
 */
const IN_THE_HUE_OF_THE_AREA: Declarations = {
  surface: TEXT,
  "border-subtle": mix(CONTENT, 40, FILL),
  border: mix(CONTENT, 75, FILL),
  "border-strong": CONTENT,
  fill: mix(CONTENT, 85, FILL),
  text: CONTENT,
  "text-strong": CONTENT,
  "text-subtle": CONTENT,
  content: TEXT,
}

/** The others keep their hue, so danger is still red: each role is another of its own. */
const IN_ITS_OWN_HUE: Declarations = {
  surface: "text",
  "border-subtle": "border",
  border: "surface",
  "border-strong": "content",
  fill: "surface",
  text: "content",
  "text-strong": "content",
  "text-subtle": "content",
  content: "text",
}

const onTheArea: Declarations = {}
for (const family of FAMILIES) {
  const own = family === "accent" || family === "neutral"
  for (const role of (Object.keys(ROLES) as Role[]).map(roleToCss))
    onTheArea[`--lt-color-${family}-${role}`] = own
      ? IN_THE_HUE_OF_THE_AREA[role]
      : `var(--lt-theme-${family}-${IN_ITS_OWN_HUE[role]})`
}
Object.assign(onTheArea, {
  // Fainter than the accent's surface, which is what is under the mouse.
  "--lt-color-neutral-surface": mix(TEXT, 50, FILL),
  "--lt-color-neutral-canvas": FILL,
  "--lt-color-neutral-raised": TEXT,
  "--lt-color-disabled-surface": "var(--lt-color-neutral-raised)",
  "--lt-color-disabled-text": mix(CONTENT, 55, TEXT),
  "--lt-icon-check": "var(--lt-surface-icon-check)",
  "--lt-icon-dash": "var(--lt-surface-icon-dash)",
})

/** The name a role's ordinary value is kept under. */
const kept = (name: string) => name.replace(/^--lt-(color-)?/, "--lt-theme-")

/**
 * The ring is drawn outside the element, on what is around it, so it is set on
 * the children and not on the element. A field in the area has the ring of the
 * area around its ordinary box, and only what is inside a card has the
 * ordinary one. A card that is an area and a link has the ring of the page it
 * lies on. `--lt-surface-ring` is for a component
 * that gives its ring another colour, such as the red one of an invalid
 * field: it is set only where the area decides the colour.
 */
const RING = "--lt-focus-ring"

/**
 * The tick is painted into an image, and a checked box in the area is light
 * where it is otherwise dark. So the area has the other theme's.
 */
const ICONS = ["check", "dash"] as const
const icons = (from: typeof cssTokens | typeof darkTokens): Declarations =>
  Object.fromEntries(
    ICONS.map((icon) => [
      `--lt-surface-icon-${icon}`,
      from[`--lt-icon-${icon}`],
    ]),
  )
export const surfaceIcons = { light: icons(darkTokens), dark: icons(cssTokens) }

/** Where a theme sets the roles, and where their ordinary values are kept. */
const HOLDERS = [":root", '[data-theme="light"]', '[data-theme="dark"]']

const listed = (selectors: readonly string[], indent: number) =>
  selectors.map((selector) => " ".repeat(indent) + selector).join(",\n")
const areas = SURFACES.map((family) => `[data-surface="${family}"]`)

/**
 * An area that is also the root or a `data-theme` keeps the theme's own
 * values, or the two would refer to each other, and a generated theme, in a
 * later layer, would win anyway. There the children get the area's.
 */
const ROLES_IN_THE_AREA = `:is(
${listed(areas, 8)}
      ):not(:where(${HOLDERS.join(", ")})),
    :where(
        :is(${HOLDERS.join(", ")}):is(
${listed(areas, 12)}
          )
          > *
      )`

/**
 * The attribute fills the element, whatever component it is on. Three
 * attributes of specificity, since `.lt-card[data-variant="filled"]` has two,
 * and a card with `data-theme` on it as well paints itself with the colours of
 * the theme. CSS outside a layer still wins.
 */
const FILLED = `[data-surface][data-surface]:is(
${listed(areas, 8)}
      )`

const CHILDREN = `:where(
        :is(
${listed(areas, 12)}
          )
          > *
      )`

const ownSurface = (after = "") => `:where(
        [data-surface]
          :is(
${listed(WITH_OWN_SURFACE, 12)}
          ):not([data-surface])${after}
      )`

const rule = (selector: string, declarations: Declarations) => [
  `    ${selector} {`,
  ...Object.entries(declarations).map(([n, v]) => `      ${n}: ${v};`),
  "    }",
]

/**
 * The rules, as lines inside `@layer lotek`.
 *
 * The ordinary values are kept everywhere, since a rule of the app's own can
 * read them. The areas are for the screen: a browser leaves the backgrounds out on paper, and the
 * light text of the area would stand on white. And not in forced colours,
 * where the background is the system's and the icons must match it.
 *
 * `:where()` on everything below the area itself, so a `data-theme` and
 * another area inside win over what comes from around them.
 */
export function surfaceLines(): string[] {
  const names = Object.keys(onTheArea)
  return [
    ...rule(HOLDERS.join(",\n  "), {
      ...Object.fromEntries(
        [...names, RING].map((name) => [kept(name), `var(${name})`]),
      ),
      // A theme inside an area is no longer in the area.
      "--lt-surface-ring": "initial",
    }).map((line) => line.slice(2)),
    "",
    "  @media screen and (forced-colors: none) {",
    ...SURFACES.flatMap((family) => [
      ...rule(`[data-surface="${family}"]`, {
        "--lt-surface-fill": `var(--lt-theme-${family}-fill)`,
        "--lt-surface-text": `var(--lt-theme-${family}-text)`,
        "--lt-surface-content": `var(--lt-theme-${family}-content)`,
      }),
      "",
    ]),
    ...rule(FILLED, { "background-color": FILL, color: CONTENT }),
    "",
    ...rule(ownSurface("\n          > *"), {
      [RING]: `var(${kept(RING)})`,
      "--lt-surface-ring": "initial",
    }),
    "",
    ...rule(CHILDREN, {
      [RING]: `2px solid ${CONTENT}`,
      "--lt-surface-ring": CONTENT,
    }),
    "",
    ...rule(ROLES_IN_THE_AREA, onTheArea),
    "",
    ...rule(ownSurface(), {
      // For text in a panel that sets no colour itself, and would otherwise
      // inherit the area's.
      color: "var(--lt-color-neutral-text)",
      ...Object.fromEntries(names.map((name) => [name, `var(${kept(name)})`])),
    }),
    "  }",
  ]
}
