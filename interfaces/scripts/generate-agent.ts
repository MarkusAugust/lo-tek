/**
 * Writes the rulebooks in `agent/`, one per environment.
 *
 * Each file is complete for its environment. An agent that reads about
 * `className` in a project with Go templates is an agent that writes
 * `className` in a Go template, and noise from a framework you do not use is
 * exactly what makes it guess. Duplication between the files costs nothing,
 * since all of them are written from here.
 *
 * The order in each file follows the mistakes agents actually make, most
 * expensive first: a forgotten stylesheet, invented components and variants,
 * hard-coded colours, and botched registration of web components. The check
 * comes last, because it is the loop in which the agent corrects itself.
 *
 * Run with: bun run generate
 * `scripts/check-agent.ts` does the same in memory and fails if the files on
 * disk are out of date.
 */

import { writeFileSync } from "node:fs"
import { join } from "node:path"
import { SURFACES } from "../src/tokens/surfaces.js"
import {
  BUNDLED_SIZE,
  builderFunctions,
  CDN,
  cdnUrl,
  countBuilderFunctions,
  countCssComponents,
  countElements,
  cssTable,
  kotlinEnums,
  PACKAGE,
  reflow,
  spacingAndFont,
  tokenList,
  VERSION,
  webTable,
} from "./agent-parts.js"
import { DATASTAR_SRC } from "./page-setup.js"
import { kotlinTab, recipePage } from "./recipes.js"

/** The package name, which bundlers resolve. */
const PACKAGE_NAME = (component: string) => `@lo-tek/interfaces/${component}`

/** The stylesheet, as it is written where there is a build step. */
const STYLESHEET_PACKAGE = (component: string) =>
  `@lo-tek/interfaces/${component}.css`

/**
 * The stylesheet without a build step: the full URL.
 *
 * The column used to hold only the file name, and the reader had to guess the
 * path. `field.css` is under `frame/`, not under `css/`, so an agent that
 * generalised from the button example got a 404 on nine of the components.
 */
const STYLESHEET_URL = (component: string) => cdnUrl(`${component}.css`)

/** Every web component in one file, for a page without a build step. */
const COMPONENTS_FILE = cdnUrl("lotek.js")

/**
 * The address without a bundler: a URL.
 *
 * A package name in a `<script type="module">` without a bundler or an import
 * map does not resolve in the browser, and the import fails silently. The
 * tracks without a build step therefore need the full URL.
 */
const URL_FOR = (_component: string, modulePath: string) =>
  `${CDN}/${modulePath}`

/**
 * The addresses on a JVM server, where the package is a WebJar the app serves.
 * The path after `LotekWebJar.ROOT` is the one in the npm package, so it is
 * read from `exports` like the CDN address.
 */
const WEBJAR_STYLESHEET = (component: string) =>
  `\${LotekWebJar.ROOT}/${cdnUrl(`${component}.css`).slice(CDN.length + 1)}`

const WEBJAR_MODULE = (_component: string, modulePath: string) =>
  `\${LotekWebJar.ROOT}/${modulePath}`

/*
 * The field in the Kotlin rulebook is the recipe on the field page, and the
 * page template next to it. `RecipesTest` in `kotlin/kotlinx-html` compiles
 * both and compares what they render with the page's HTML recipe, so the
 * rulebook shows code that is known to work.
 */
const FIELD_BLOCKS = kotlinTab(recipePage("field")) ?? []
const FIELD_RECIPE = FIELD_BLOCKS.find((b) => b.includes("fun FlowContent."))
const FIELD_PAGE = FIELD_BLOCKS.find((b) => /^head\s*\{/m.test(b))
if (!FIELD_RECIPE || !FIELD_PAGE)
  throw new Error(
    "field.mdx must have a kotlinx.html tab with the recipe and the page template, which the Kotlin rulebook shows.",
  )
/** The name of the field recipe's function, which the test in the rulebook calls. */
const FIELD_FUNCTION = /fun FlowContent\.(\w+)\(/.exec(FIELD_RECIPE)?.[1]
if (!FIELD_FUNCTION || !/\binvalid: Boolean\b/.test(FIELD_RECIPE))
  throw new Error(
    "The field recipe in field.mdx must be a `fun FlowContent.name(…, invalid: Boolean = …)`: the test in the Kotlin rulebook calls it with `invalid = true`.",
  )

type Recipe = {
  /** The name the command takes, and the file name. */
  name: string
  title: string
  /** Who the file is for, and what is particular about the environment. */
  intro: string
  /** Item 1 of the short version: how the stylesheet gets in. */
  stylesheetRule: string
  /** Item 4 of the short version: registration and boolean attributes. */
  pointFour: string
  /** The first of the three rules, that is, where registration belongs. */
  registrationRule: string
  /** Section 1, with an example. */
  stylesheet: string
  /** The address the import should have in this environment. */
  address: (component: string, modulePath: string) => string
  /** The address the stylesheet should have in this environment. */
  stylesheetAddress: (component: string) => string
  /** Section 5: everything put together, as it is actually written here. */
  markup: string
  /** What only this environment has. Goes between the markup and the pitfalls. */
  extra?: string
  /** The command that checks the markup here. */
  check: string
  /** What the file check cannot see here, said after the command. */
  checkBlindSpot?: string
  /** Where the app answers while it is developed. */
  devUrl?: string
  /** Item 5, when the check is not the main safeguard in this environment. */
  pointFive?: string
  /** The rows of the pitfall table that apply here. */
  pitfalls: [string, string][]
  /** The last section, when the shared one does not apply here. */
  closing?: string
}

const shortVersion = (recipe: Recipe) => `## Short version

1. ${recipe.stylesheetRule}
2. **Use only the classes and elements in the tables below.** \`lt-modal\`,
   \`lt-datepicker\` and \`data-variant="outlined"\` exist in other design
   systems, not in LO-TEK. If you are unsure whether something exists, it is
   listed here or it does not exist.
3. **No hard-coded colours or pixels.** \`var(--lt-color-…)\` and
   \`var(--lt-spacing-…)\`.
4. ${recipe.pointFour}
5. ${
  recipe.pointFive ??
  `**Run the check on what you have written:** \`${recipe.check}\`. It knows
   every class, every element, every attribute and every allowed value, prints
   \`file:line:column: error: message [rule]\`, or \`warning:\`, and exits with an error code if it finds
   anything. A line with \`info:\` does not give an error code: it is valid markup that is probably not what
   was meant, so read it.${recipe.checkBlindSpot ? ` ${recipe.checkBlindSpot}` : ""} With the app running, also check every page you have changed:
   \`npx @lo-tek/interfaces check ${recipe.devUrl ?? "http://localhost:8080"}/page\`. That also
   requires every \`for\` and \`aria-describedby\` to point to an id that
   exists, and every field to have a label. You are done when both answer
   "The markup matches LO-TEK".`
}`

const whatExists = (recipe: Recipe) => `## 2. What exists

${countCssComponents()} CSS components and ${countElements()} web components, and this is
the whole list. The classes are \`lt-\` + kebab-case. Variants are always
\`data-*\` attributes, never classes of their own: \`data-variant="secondary"\`,
not \`lt-button--secondary\`. The default variant has no attribute.

### CSS components (no JavaScript)

${cssTable(recipe.stylesheetAddress)}

There is also \`lt-theme-control\`, a class on a radio button that lets the
user choose a theme. It is in \`tokens.css\`, and is described under Tokens.

### Choosing a variant

- **Button.** No \`data-variant\` is the main action, and a form, a dialog or
  a card has one at most. Another action beside it is \`secondary\`, one that
  should not stand out is \`ghost\`, and one that deletes something or
  cannot be undone is \`danger\`. The text says what the button does: "Order
  the job", not "Submit", "OK" or "Send".
- **Badge.** Without \`data-color\` it is neutral. \`info\` has the accent
  colour, and \`success\`, \`warning\` and \`danger\` mean what they say. A
  badge is for what the user must notice: in a list where every row is as
  expected, those rows need none, so the one that differs stands out.
- **Heading.** The element's level follows the page, and \`data-size\` only
  how it looks. \`xs\` is the smallest size, written in the case you write.
- **Help text.** Write one only for what the label cannot say, such as a
  format or a limit.
- **Spacing and sizes.** Inside a group, such as a label and its field, use
  \`--lt-spacing-1\` or \`--lt-spacing-2\`, and between groups
  \`--lt-spacing-6\` to \`--lt-spacing-8\`. A page needs few text sizes: one
  or two for headings, \`--lt-font-size-m\` for text and one smaller size.
- **Dialog.** Do not open a dialog from a dialog. Put the second question in
  the first, or close the first before the next opens.`

const TOKENS = `## 3. Tokens

One layer. A colour is a cell in a matrix of **family**, that is, what it
means, and **role**, that is, what it does, and the name is
\`--lt-color-<family>-<role>\`. Every family has every role, so
\`--lt-color-danger-border\` and \`--lt-color-success-border\` both exist.
The roles are the same whatever the family: \`surface\` is a tinted surface,
\`fill\` a filled one, \`content\` the text on top of \`fill\`, \`border\` a
border, and \`text\` the family's colour as text. Border and text each have a
weaker and a stronger step next to them.

\`\`\`
${tokenList()}
\`\`\`

${spacingAndFont()}

\`disabled\` and \`neutral\` are not the same. \`disabled\` is for controls
that are turned off, and is exempt from the contrast requirement in WCAG
1.4.3. \`neutral\` is for subdued information the user actually has to read or
press, and holds 4.5:1. Never use the \`disabled\` colours to subdue
something that is meant to be read.`

/*
 * The example is written in the rulebook's own language.
 *
 * One shared HTML block would have taught the React agent to write `class=`,
 * and that is exactly the mistake `/react` exists to prevent.
 */
const themeExample = (recipe: Recipe) =>
  recipe.name === "kotlin"
    ? `\`\`\`kotlin
div {
    attributes["data-theme"] = "light"
    button { lt(Lt.button()); +"Save" }
}
\`\`\``
    : recipe.name === "react"
      ? `\`\`\`tsx
<div data-theme="light">
  <button {...lt.button()}>Save</button>
</div>
\`\`\``
      : `\`\`\`html
<div data-theme="light">
  <button class="lt-button">Save</button>
</div>
\`\`\``

const boundaryExample = (recipe: Recipe) =>
  recipe.name === "kotlin"
    ? `\`\`\`kotlin
div {
    attributes["data-lt-boundary"] = ""
    attributes["data-theme"] = "light"
    button { lt(Lt.button()); +"Save" }
}
\`\`\``
    : recipe.name === "react"
      ? `\`\`\`tsx
<div data-lt-boundary data-theme="light">
  <button {...lt.button()}>Save</button>
</div>
\`\`\``
      : `\`\`\`html
<div data-lt-boundary data-theme="light">
  <button class="lt-button">Save</button>
</div>
\`\`\``

/*
 * The picker is written in the rulebook's own language, for the same reason
 * as themeExample.
 *
 * The class is on each radio button and not on the group: `:has()` looks for
 * the checked one, and it is the button that is checked.
 */
const pickerExample = (recipe: Recipe) => {
  if (recipe.name === "kotlin") {
    const line = (value: string, text: string, checked = false) =>
      `    label {
        lt(Lt.toggleGroup.option)
        radioInput(name = "theme", classes = "lt-theme-control") { value = "${value}"${checked ? "; checked = true" : ""} }
        +" ${text}"
    }`
    return `\`\`\`kotlin
fieldSet {
    lt(Lt.toggleGroup())
    legend { lt(Lt.srOnly()); +"Theme" }
${line("auto", "Follow the system", true)}
${line("light", "Light")}
${line("dark", "Dark")}
}
\`\`\`

\`lt-theme-control\` has no builder function, so it is the one class written
as a string.`
  }
  const react = recipe.name === "react"
  const attr = react ? "className" : "class"
  const option = react
    ? "className={lt.toggleGroup.option}"
    : 'class="lt-toggle-group__option"'
  const line = (value: string, text: string, checked = false) =>
    `  <label ${option}>
    <input ${attr}="lt-theme-control" type="radio" name="theme"
           value="${value}"${checked ? (react ? " defaultChecked" : " checked") : ""} /> ${text}
  </label>`

  return `\`\`\`${react ? "tsx" : "html"}
<fieldset ${react ? "{...lt.toggleGroup()}" : 'class="lt-toggle-group"'}>
  <legend ${react ? "{...lt.srOnly()}" : 'class="lt-sr-only"'}>Theme</legend>
${line("auto", "Follow the system", true)}
${line("light", "Light")}
${line("dark", "Dark")}
</fieldset>
\`\`\`${
    react
      ? `

\`lt-theme-control\` has no builder function, so it is the one class written
as a string.`
      : ""
  }`
}

const SURFACE = `### A surface in a brand colour

\`data-surface\` fills an element, such as a header or a band, with a brand
colour, and gives everything in it colours that hold there. The values are
${SURFACES.map((name) => `\`${name}\``).join(", ")}. Write the components as usual inside,
also in React and kotlinx.html: the attribute has no builder function.

Never paint with \`--lt-color-<family>-fill\` yourself and put components on
it. The links, the buttons and the focus ring are made for the page, and
cannot be read there.

Inside, every colour role keeps its job: \`--lt-color-neutral-canvas\` is the
fill, and the text roles are the text to read on it. A component that paints a
surface of its own, such as a card, a dialog or a text field, is as usual,
and so is what is in it.`

const THEME = (recipe: Recipe) => `### Light and dark

Without you doing anything, the colours follow the device's setting. Write
\`data-theme="auto"\` on \`<html>\` so the browser's own surfaces follow it
too. A page that wants to decide for itself sets \`data-theme="light"\` or
\`data-theme="dark"\` on \`<html>\` instead. On paper the colours are always
light. A dark rule of your own goes in \`@media screen\`, or it is printed too.

The attribute is a **theme boundary** and works on any element, not only on
the root. One theme can sit inside another, both ways:

${themeExample(recipe)}

A theme for the whole page goes on \`<html>\`, not on \`<body>\` or an app's
outer element: the window's scrollbars follow the root.

**When you put LO-TEK into a page you do not control,** set both
\`data-lt-boundary\` and \`data-theme\` on the component's own root element:

${boundaryExample(recipe)}

The component is then light whatever the device is set to, and the host is
left alone. \`data-theme="auto"\` makes it follow the device instead, or the
theme it is inside: a \`data-theme\` \`light\` or \`dark\` around it, or the
choice of a theme picker. It gets its own background and text colour either
way.
\`data-lt-boundary\` stops the host's CSS: the host often has rules without
a layer, such as \`button { background: none; border: none }\` or a
normalize, and they beat \`@layer lotek\`.

Below the root element the browser then ignores the host's CSS without a
layer, unless a rule of the host's wins on specificity as described below,
and LO-TEK's layer applies again. The rule is in \`lotek.css\` and in
\`${recipe.stylesheetAddress("boundary")}\`. Fonts and other
inherited properties still come from the host, and the \`--lt-*\` variables
work. Three things follow from it:

- Your own CSS inside the boundary must be in a layer after \`lotek\`. CSS
  without a layer disappears there in the same way as the host's.
- Elements without a LO-TEK class lose the host's CSS without a layer. A layer
  the host has declared before \`lotek\`, such as Tailwind's Preflight in
  \`base\`, still applies where LO-TEK sets nothing.
- The boundary has the specificity (0,2,0). A rule from the host with the
  same specificity wins if it is loaded after the boundary, and one with more
  always wins. So do \`!important\` and layers the host has declared after
  \`lotek\`.

LO-TEK sets \`color-scheme\` only where a theme is chosen, so the browser's
own surfaces (scrollbars, dropdowns and calendar panels) follow it: on
\`[data-theme="light"]\` and \`[data-theme="dark"]\`, on the options of the
theme picker below, and on \`[data-theme="auto"]\`, where it is the system's.
Bare \`:root\` never gets it: the property is inherited, and the package can
be a guest on a page that is not its own. Do not write \`color-scheme\`
yourself: outside a layer it beats \`@layer lotek\`, and the browser's
surfaces stop following a chosen theme.

### Letting the user choose a theme

\`lt-theme-control\` on a radio button makes \`value\` a theme choice. It is
plain CSS, without a line of JavaScript:

${pickerExample(recipe)}

The choice controls two things. LO-TEK's colours come from the tokens, and
the browser's **own** surfaces from \`color-scheme\`: \`light\` gives \`light\`,
\`dark\` gives \`dark\`, and \`auto\` gives what the system gives.

"Follow the system" has no theme block, and that is on purpose: a value
without a block matches nothing, and then the media query applies again. It
has the same \`color-scheme\` rule as \`data-theme="auto"\`.

\`light\` and \`dark\` win over \`data-theme\` on \`<html>\`, so the server can
send the stored choice while a click still takes effect before the response
is back. \`auto\` does not: it means "no override from me", so if the server
has written \`data-theme="light"\` or \`"dark"\`, the server's value stands.
For "follow the system" to work at once, whatever stores the choice must also
set the attribute to \`auto\`, and the server writes \`auto\` when nothing is
stored, so every page gets the browser's own surfaces right.

Two things it does not do. It **stores nothing**: submit the group in a form
and store the choice in a cookie the server reads, or in \`localStorage\`. And
it must be in the **same tree as \`<html>\`**, since \`:has()\` does not see out
of its own tree; a control inside a shadow root does not set the theme on the
page.`

/*
 * The third rule of the web components. On a JVM server the field is wired
 * by `Lt.field()`, so the rule there says when `<lt-field>` is not needed
 * rather than how to write the markup it wires.
 */
const ruleThree = (recipe: Recipe) =>
  recipe.name === "kotlin"
    ? `**You write the markup, the component adds the behaviour.** \`<lt-field>\`
   does not create your label or your control. With \`Lt.field()\` the server
   writes the whole wiring, and \`<lt-field>\` is not needed; it is for markup
   that cannot call a builder function, such as a JTE template. There you write
   \`for\` on the label and \`id\` on the control, or wrap the control in a
   \`<label>\`, and the component wires the help text and the error text. It
   never writes an id on the control: an id the server did not send makes an
   update from the server replace the field, with the focus and what the user
   has typed. The field is invalid when the error text is there without
   \`hidden\`. A warning, an error text with \`data-variant="warning"\`, is wired
   too, and the field is not invalid because of it.`
    : `**You write the markup, the component adds the behaviour.** \`<lt-field>\`
   does not create your label or your control. You write \`${recipe.name === "react" ? "htmlFor" : "for"}\` on the label
   and \`id\` on the control, or wrap the control in a \`<label>\`, so the field
   has a name without JavaScript too. The component wires the help text and
   the error text with \`aria-describedby\` and \`aria-invalid\`, and never
   writes an id on the control${
     recipe.name === "react"
       ? ", so the id is yours, from `useId()`"
       : ": an id the server did not send makes an update from the server replace the field, with the focus and what the user has typed"
}. The field is invalid when the error text is there without
   \`hidden\`. A warning, an error text with \`data-variant="warning"\`, is wired
   too, and the field is not invalid because of it.`

const webComponents = (recipe: Recipe) => `## 4. Web components

Three rules apply to all of them:

1. ${recipe.registrationRule} The import has no side effect on its own;
   it is the \`define\` call that registers the element.
2. **Boolean attributes are true as long as they are present.**
   \`hidden="false"\`, \`disabled="false"\` and \`open="false"\` turn it *on*.
   To turn any of them off, remove the attribute entirely.
3. ${ruleThree(recipe)}

${webTable(recipe.address, recipe.stylesheetAddress)}

None of them uses shadow DOM. The content is in plain DOM, so
\`querySelector\`, \`FormData\` and ordinary CSS work straight into it.`

const pitfalls = (rows: [string, string][]) => `## Known pitfalls

| Symptom | Cause |
| --- | --- |
${rows.map(([symptom, cause]) => `| ${symptom} | ${cause} |`).join("\n")}`

const CLOSING = `## When CSS is not enough

The components are customised with tokens and \`--lt-\` variables. If that is
not enough, \`npx @lo-tek/interfaces takeover <component>\` copies the source
code of one component into \`src/lotek/<component>/\`, so the code is yours to
change. The copy is TypeScript that imports from the package by name, so it
needs a build step. It is renamed from \`lt-\` to \`app-\`, and a
\`lotek-manifest.json\` next to it teaches the check the new names:
\`npx @lo-tek/interfaces check --manifest=src/lotek/<component>/lotek-manifest.json <files>\`.
A complete colour theme from your brand colours is made with
\`npx @lo-tek/interfaces theme\`, from flags or from a recipe in
\`lotek.theme.json\`. A key the recipe does not have stops the run. The
lightness of every colour is the role's, so a brand colour is moved, and a
light one far: a yellow gives an olive fill. The command says what each colour
became, and why. Do not put the brand colour back by overriding
\`--lt-color-<family>-fill\`: the fill alone carries the state of a checkbox,
a radio button and a switch, and has to stand out from the page. With only
an accent, \`suggestPalettes(recipe)\` from \`@lo-tek/interfaces/theme\`
suggests colours for visited, the three brand families and neutral. The recipe
has the hue and chroma of each family, the font, the weights, the line heights, three
kinds of corners, and the border and the weight of the button. It has no
scale for spacing or type size and no roles of its own. The theme is in a
layer of its own, and CSS outside a layer beats it, so what the recipe does
not have is set there.
\`npx @lo-tek/interfaces check-theme theme.css\` checks a theme written by
hand.

All of this, with live examples: https://lo-tek.sobernetics.no/`

// The pitfalls, collected here because several environments share them.
const STYLES_MISSING: [string, string] = [
  "The styles are missing",
  "`tokens.css` is not loaded. The order between it and the component's stylesheet does not matter",
]
const BUNDLE_MISSING: [string, string] = [
  "The styles are missing",
  "The `<link>` to `lotek.css` is missing, or its address answers 404. With one stylesheet per component instead, `tokens.css` is not loaded",
]
const NO_DEFINE: [string, string] = [
  "An `<lt-toast>` or `<lt-connection-status>` shows nothing, an `<lt-session-timeout>` never warns, or another component does nothing",
  "The `define` function has not run. `<lt-toast>` and `<lt-connection-status>` create their content themselves and are empty without it, and `<lt-session-timeout>` does not count the time. The markup in the others comes from you and is there regardless, with two exceptions until they are registered. `<lt-tabs>` shows one panel: of those the server left without `hidden`, the one the URL points to, otherwise the first, and under `server-controlled` always the first. `<lt-suggestion>` hides the list",
]
const FOREIGN_TEXT: [string, string] = [
  "A component speaks English on a page in another language",
  "The text in the markup comes from you, and is written with the app's own translation setup. The few default texts the package has are replaced with `close-label` on `<lt-toast>`, `offline-text` and `online-text` on `<lt-connection-status>`, `count-none`, `count-one` and `count-other` on `<lt-suggestion>`, and `--lt-label-required-text`, `--lt-label-optional-text`, `--lt-label-required-symbol` and `--lt-steps-done-text` in CSS. Numbers and durations follow the nearest `lang`, usually the one on `<html>`. See https://lo-tek.sobernetics.no/translation/",
]
const NEVER_INVALID: [string, string] = [
  "The error text never shows, and the field counts as valid",
  '`hidden="false"` is set on the error text, and it hides it all the same. The attribute must be removed, not set to `false`',
]
const LIST_WITHOUT_BULLETS: [string, string] = [
  "A list is only a group to VoiceOver in Safari",
  'Safari does not count a list without bullets or numbers as a list. Write `role="list"` on `lt-list` with `data-variant`, on `lt-steps`, on `lt-avatar-stack` and on `lt-file-upload-list`. The builder functions write it on the first two',
]
const SERVER_RENDERING: [string, string] = [
  "The component does nothing, and nothing says so",
  "The registration runs only on the server, where it does nothing. It must also run in the browser",
]
const TYPESCRIPT_IN_SCRIPT: [string, string] = [
  "`SyntaxError` in the browser",
  'TypeScript syntax in a `<script type="module">` without a build step',
]

/** The end of item 1: what a page without the styles looks like, and the only answer to it. */
const unstyled = (what: "it" | "them", remedy: "link" | "import") =>
  `Without ${what}, the components look unstyled. The answer is then to add the
   ${remedy}, never to write your own CSS to make them look right.`

/** What the components say when a patch from the server replaces what the user touches. */
const PATCH_WARNINGS = `\`<lt-field>\` and \`<lt-suggestion>\` warn in the console when a patch
replaces the field with one that has another id, the same \`name\` and another
value, and \`<lt-popover>\` when a patch replaces the open panel with one that
has another id. \`<lt-tabs>\` repairs the selection without a word.`

/** The attributes as text, for a server in TypeScript that writes strings. */
const TO_HTML = `A server that builds its HTML as strings
writes the attributes with \`lt.toHtml()\`, which escapes the values:

\`\`\`ts
const field = lt.field({ id: "fixer", error: true, invalid })

const html = \`
<label \${lt.toHtml(field.label)}>Fixer's address</label>
<input \${lt.toHtml(lt.input({ type: "email" }), field.control, { name: "fixer", value })}>
<p \${lt.toHtml(lt.errorText(), field.error)}>Enter the fixer's address, for example fixer@relay.example.</p>
\`
\`\`\`

Your own attributes are a set of their own, last. The classes are joined,
\`true\` is written as the name alone, and \`false\` and \`undefined\` are left
out, except on \`aria-*\`, where \`false\` is written. The result is already
escaped. Never build this text yourself: \`hidden="undefined"\` hides, and a
value that is not escaped is an injection hole. The names must be your own,
never from a request, and an address from a user in \`href\` is still yours to
check.`

const SERVER_CONTROLLED = `The attribute exists on \`<lt-tabs>\`, \`<lt-popover>\`, \`<lt-dialog>\` and
\`<lt-suggestion>\`. Without it the server and the component would fight over
the same state.`

const SET_BEFORE_REGISTRATION = `A property set before the registration, such as \`open\`, is written
through the setter once the element is upgraded.`

const TOKENS_FIRST = `\`tokens.css\` defines all the variables, and all the other
stylesheets build on it. It must be loaded, and comes first out of habit: the
order between it and the others does not matter.`

const CHECK_IN_TESTS = `When the code produces the HTML as strings, there is no
file to check. Then check the page as the server sends it, as a whole page,
with the wiring included:

\`\`\`bash
npx @lo-tek/interfaces check http://localhost:8080/form
curl -s http://localhost:8080/form | npx @lo-tek/interfaces check --rendered
\`\`\`

In a test written in JavaScript, \`diagnosePage\` does the same:

\`\`\`js
import { diagnosePage } from "@lo-tek/interfaces/diagnostics"

const findings = diagnosePage(html)
// findings is empty when the page is correct
\`\`\``

const RECIPES: Recipe[] = [
  {
    name: "html",
    stylesheetAddress: STYLESHEET_URL,
    title: "LO-TEK in plain HTML",
    intro: `The rulebook for LO-TEK in a project without a build step:
hand-written HTML, where the browser loads the files directly. If you use a
bundler, React, Astro or Datastar, or the server produces the markup, another
file in this folder applies.`,
    stylesheetRule: `**One \`<link>\` to \`lotek.css\`, before everything else.**
   ${unstyled("it", "link")}`,
    pointFour: `**Web components are registered once with \`defineLt*()\`** in a
   \`<script type="module">\`, and a boolean attribute is true as long as it is
   there: \`hidden="false"\` still hides the error text.`,
    registrationRule: `**\`defineLt*()\` runs once** in a
   \`<script type="module">\` on the page, not once per component. The
   elements can come before it in the markup and are upgraded when it runs;
   only a method call such as \`show()\` has to wait for it.
   One \`defineLt()\` from \`${COMPONENTS_FILE}\`
   registers them all from one file, and is the smaller download with several.`,
    address: URL_FOR,
    check: "npx @lo-tek/interfaces check page.html",
    stylesheet: `## 1. The stylesheet

One file with everything, the simplest and fastest option without a bundler:

\`\`\`html
<link rel="stylesheet" href="${cdnUrl("lotek.css")}">
\`\`\`

Or from \`node_modules\`, if you serve the folder:

\`\`\`html
<link rel="stylesheet" href="/node_modules/@lo-tek/interfaces/dist/lotek.css">
\`\`\`

\`lotek.css\` is ${BUNDLED_SIZE}, and has all the components. Choose it.
The alternative is one stylesheet per component, and then ${TOKENS_FIRST}

\`\`\`html
<link rel="stylesheet" href="${cdnUrl("tokens.css")}">
<link rel="stylesheet" href="${cdnUrl("button.css")}">
\`\`\`

Some of them, such as \`field.css\` and \`suggestion.css\`, fetch the
stylesheets they build on with \`@import\`, which the browser only sees once
the file has loaded. \`dist/lotek.css\` has everything
flattened, without \`@import\`, and is therefore faster when you link.`,
    markup: `## 5. A whole form

\`\`\`html
<link rel="stylesheet" href="${cdnUrl("lotek.css")}">

<form id="job-order" novalidate>
  <lt-field>
    <label class="lt-label" for="codename" data-required="symbol">Codename</label>
    <input class="lt-input" id="codename" type="text" name="codename" required />
    <p class="lt-error-text" hidden>Enter a codename.</p>
  </lt-field>

  <button class="lt-button" type="submit">Order the job</button>
</form>

<script type="module">
  import { defineLtField } from
    "${cdnUrl("field")}"

  defineLtField()
</script>
\`\`\`

The field becomes invalid when the error text shows, not by switching a class:

\`\`\`js
const codename = document.getElementById("codename")
const error = codename.closest("lt-field").querySelector(".lt-error-text")

error.hidden = codename.value.trim() !== ""
\`\`\`

TypeScript does not belong in a \`<script type="module">\`. The browser runs
the tag as plain JavaScript, and \`event as CustomEvent<…>\` gives a
\`SyntaxError\` that stops the whole script.`,
    extra: `## 6. Check what you have written

\`\`\`bash
npx @lo-tek/interfaces check page.html
\`\`\`

Several files are given as several arguments, or as a pattern such as
\`pages/*.html\` without quotes: the shell expands it, and the command expands
nothing itself. An error or a warning gives an error code, so it can run in CI. It catches an element that does not exist,
an attribute the element does not have, a value outside the list,
\`lt-buton\`, \`data-variant="secundary"\`, and \`<lt-field>\` without a
control or a label.

${CHECK_IN_TESTS}`,
    pitfalls: [
      BUNDLE_MISSING,
      NO_DEFINE,
      FOREIGN_TEXT,
      NEVER_INVALID,
      LIST_WITHOUT_BULLETS,
      TYPESCRIPT_IN_SCRIPT,
    ],
  },
  {
    name: "templates",
    stylesheetAddress: STYLESHEET_URL,
    title: "LO-TEK in templates and server-written HTML",
    intro: `The rulebook for LO-TEK where the server produces the markup:
Go templates, Razor, PHP, Blade, Twig, Jinja, Django, ERB, Liquid, Handlebars,
Nunjucks and Edge, and HTML built as strings in C# or Python.

This is the environment LO-TEK is made for. The components are CSS classes
and web components, that is, things the browser understands directly, so a
Go template gets the same components as a React app without taking in any
JavaScript framework.

In Kotlin or Java code that writes the HTML, the builder functions are
\`Lt.field()\`, \`Lt.button()\` and the others, with enums for the values,
and \`Lt.field()\` makes \`<lt-field>\` unnecessary. The rulebook for a JVM
server is https://lo-tek.sobernetics.no/agent/kotlin.md. In TypeScript or
JavaScript that builds HTML as strings they are \`lt.field()\` and
\`lt.button()\`, and \`lt.toHtml()\` writes them into the tag. The rest of this
file is for templates that cannot call them.

It is also the environment with the smallest safety net. No compiler looks at
the attributes in a template that cannot call a builder function, and no type
stops \`data-variant="outlined"\`.
That is why item 5 applies more strictly here than anywhere else: the check is
the only thing that reads your markup.`,
    stylesheetRule: `**One \`<link>\` to \`lotek.css\` in the page template,** once
   for the whole app. ${unstyled("it", "link")}`,
    pointFour: `**Web components are registered once with \`defineLt*()\`** in
   the page template, and a boolean attribute is true as long as it is there.
   In a template that means a condition around the whole attribute,
   \`{{if .Locked}}disabled{{end}}\`, not \`disabled="{{.Locked}}"\`. A
   Razor view leaves out an attribute that is false or null, but never one that
   begins with \`data-\`: there it is
   \`@(Model.Required ? Html.Raw("data-required=\\"symbol\\"") : null)\`,
   or an \`@if\` around the element when it has \`asp-for\`.`,
    registrationRule: `**\`defineLt*()\` runs once** in the page template, not
   once per component.`,
    address: URL_FOR,
    check: "npx @lo-tek/interfaces check templates/*.html",
    stylesheet: `## 1. The stylesheet

One link in the page template, with all the components:

\`\`\`html
<link rel="stylesheet" href="${cdnUrl("lotek.css")}">
\`\`\`

Or from your own server, if you copy the file into your static assets.
\`lotek.css\` is ${BUNDLED_SIZE}, has everything flattened without
\`@import\`, and is the fastest option when you link.

If you want only the stylesheets the pages actually use, ${TOKENS_FIRST}
After that, one stylesheet per component, from the tables below. Without a
bundler that means more round trips, and one forgotten link is enough for
something to look unstyled. For a template, one file is nearly always the
right choice.`,
    markup: `## 5. A field in a template

\`\`\`html
<lt-field>
  <label class="lt-label" for="codename" data-required="symbol">Codename</label>
  <input class="lt-input" id="codename" type="text" name="codename" value="{{.Codename}}" required />
  {{if .Error}}<p class="lt-error-text">{{.Error}}</p>{{end}}
</lt-field>
\`\`\`

The error text is rendered only when the field is invalid, and that is
enough: the component counts the field as invalid when the error text is
visible. \`value\` is always written, so what the user typed is still there
when the server sends the form back.

In a loop the id comes from a key in the data, never from the index or a
counter:

\`\`\`html
{{range .Targets}}
<lt-field>
  <label for="note-{{.Code}}">{{.Name}}</label>
  <input class="lt-input" id="note-{{.Code}}" name="note-{{.Code}}" value="{{.Note}}" />
</lt-field>
{{end}}
\`\`\`

The registration, once in the page template, of all the web components in one
file:

\`\`\`html
<script type="module">
  import { defineLt } from "${COMPONENTS_FILE}"

  defineLt()
</script>
\`\`\``,
    extra: `## 6. When the server sends new HTML

If you patch the page as it runs, with htmx, Turbo, Datastar or your own
\`innerHTML\` update, the question is what decides the state. By default the
web component does: \`<lt-tabs>\` remembers the tab the user selected, and puts
it back when a patch tears the selection away. The template needs nothing
for that.

This assumes the patch keeps the elements and only changes the attributes,
as a morph does: Datastar's \`outer\` and \`inner\`, htmx with the idiomorph
extension and Turbo 8 with morphing. The selection is tied to the link
itself. If the patch replaces the nodes, as \`innerHTML\`, htmx's ordinary
\`innerHTML\` and \`outerHTML\` swaps, Datastar's \`replace\` and Turbo without
morphing do, the tab is a different one. The component then selects the tab
the server marked with \`aria-selected="true"\`, otherwise the one the URL
points to, otherwise the one whose panel the server left without \`hidden\`,
otherwise the first. If the server wants to decide, it marks the tab and
writes \`hidden="until-found"\` on the other panels, or decides the state
alone with \`server-controlled\`.

A morph keeps an element only when the id matches: Datastar and idiomorph do
not morph an element with an id into one without, they replace it. The
components therefore never write an id on what the user touches: the field in
\`<lt-field>\` and \`<lt-suggestion>\`, and the tabs in \`<lt-tabs>\`. Write
\`for\` on the label and \`id\` on the field, or wrap the field in the label
when nothing can come before it. Give everything the user can be in an id from
a key in the data when something can be added before it, or focus and text end
up in the new element: the fields, the links in a tab list, the popovers and the
records in a table. The panels have the id the link points to, the same on
every render. The panel in \`<lt-popover>\` needs an id in the
same way, for \`popovertarget\` and \`aria-controls\` on the button; the component creates none. The
list and the options in \`<lt-suggestion>\` can be replaced; the component
wires them again and finds the highlighted option again by its text.
${PATCH_WARNINGS}

If the server should be able to move the state, as in "go on to step 2", say
so with \`server-controlled\`. Then every patch decides, and the component
stops putting the user's choice back:

\`\`\`html
<lt-tabs server-controlled>
  <ul class="lt-tabs__list" aria-label="Parts of the claim">
    <li><a href="#claim">Claim</a></li>
    <li><a href="#attachments">Attachments</a></li>
  </ul>
  <section class="lt-tabs__panel" id="claim">…</section>
  <section class="lt-tabs__panel" id="attachments" hidden="until-found">…</section>
</lt-tabs>
\`\`\`

${SERVER_CONTROLLED} Note that the state is always in the markup the server sent:
\`aria-selected\` on the tab and \`hidden\` on the panel in \`<lt-tabs>\`,
\`open\` on \`<lt-popover>\` and \`<lt-dialog>\`, and \`hidden\` on the list and
\`aria-expanded\` on the field in \`<lt-suggestion>\`.

## 7. The check is the only thing that reads your markup

\`\`\`bash
npx @lo-tek/interfaces check templates/*.html
\`\`\`

An error or a warning gives an error code, so it belongs in CI next to the tests. It
catches \`lt-buton\`, \`data-variant="secundary"\`, \`<lt-modal>\` and
\`<lt-field>\` without a control or a label.

In a \`.ts\` or \`.js\` file it reads the HTML in the strings and nothing
else: a template literal tagged \`html\`, a string with \`/* HTML */\` before
it, and any other that begins with a tag and has an \`<lt-…>\` element or an
\`lt-\` class in it.

It is made for templates. Comments, \`<script>\` and \`<style>\` are skipped,
and \`<?…?>\` and \`<%…%>\` inside a tag do not end it early. These are
tested and give no false findings:

\`\`\`html
<button class="lt-button {{.Extra}}">Save the job</button>
<button class="lt-button" data-variant="{{.Variant}}">Save the job</button>
<span class="lt-badge" data-color="{% if x %}danger{% endif %}">1</span>
<button class="lt-button" data-variant="<?= $variant ?>">Save the job</button>
<button class="lt-button" data-variant="@variant">Save the job</button>
<button class="lt-button" data-variant="<%= variant %>">Save the job</button>
\`\`\`

${CHECK_IN_TESTS}

The check is also in the editor as you type. The VS Code extension
"LO-TEK for VS Code" gives completion, explanations, error messages and quick fixes in sixteen
template languages, and in the HTML in TypeScript and JavaScript strings. WebStorm and
IntelliJ IDEA Ultimate read \`web-types.json\` from the package without any extension, and the plugin
"LO-TEK Interfaces" from JetBrains Marketplace adds the error messages and completion in
HTML in a string marked with \`@Language("HTML")\` or \`// language=HTML\`.

On the JVM without Node, JTE and Thymeleaf templates included, the check is
\`assertLotek(html)\` in a test, the Gradle plugin and \`java -jar lotek.jar
check\`. All of it is in https://lo-tek.sobernetics.no/agent/kotlin.md.`,
    pitfalls: [
      BUNDLE_MISSING,
      NO_DEFINE,
      FOREIGN_TEXT,
      NEVER_INVALID,
      LIST_WITHOUT_BULLETS,
      SERVER_RENDERING,
      TYPESCRIPT_IN_SCRIPT,
    ],
  },
  {
    name: "bundles",
    stylesheetAddress: STYLESHEET_PACKAGE,
    title: "LO-TEK with a bundler",
    intro: `The rulebook for LO-TEK in a project with a build step, where
the markup is ordinary HTML: Vue, Svelte, Solid, Lit, and plain TypeScript
with Vite, Rollup, esbuild or webpack.

What these have in common are the three things that matter here: the
stylesheets are imported in the entry module, the attributes have their HTML
names, and \`defineLt*()\` runs at the top of \`main.ts\`. If you write React,
the attribute names differ and \`react.md\` applies instead. If you write
Astro, the stylesheets are imported in the frontmatter and \`astro.md\`
applies.`,
    stylesheetRule: `**Import the stylesheets in the entry module**, \`tokens.css\`
   first. ${unstyled("them", "import")}`,
    pointFour: `**\`defineLt*()\` runs at the top of \`main.ts\`,** not in a
   lifecycle hook, and a boolean attribute is true as long as it is there.
   Check that what ends up in the DOM is not \`hidden="false"\`: the attribute
   must be removed, not set to \`false\`.`,
    registrationRule: `**\`defineLt*()\` runs once** at the top of the entry
   module, before the app is mounted.`,
    address: PACKAGE_NAME,
    check: "npx @lo-tek/interfaces check src/components/*.vue",
    stylesheet: `## 1. The stylesheets

${TOKENS_FIRST} After that, one per component you use, so a page with only
buttons does not load CSS for a dialog:

\`\`\`ts
// main.ts, at the top
import "@lo-tek/interfaces/tokens.css"
import "@lo-tek/interfaces/button.css"
import "@lo-tek/interfaces/field.css"
\`\`\`

The name of each stylesheet is in the tables below. The package has no
dependencies, and nothing is registered by import alone, so a page that only
uses the CSS components takes no JavaScript from the package.

If you need everything in one file, there is
\`@lo-tek/interfaces/lotek.css\`, but with a bundler it is rarely right: you
then load CSS for components the page does not use.`,
    markup: `## 5. Registration and markup

\`\`\`ts
// main.ts, at the top, not in a lifecycle hook
import "@lo-tek/interfaces/tokens.css"
import "@lo-tek/interfaces/field.css"
import { defineLtField } from "@lo-tek/interfaces/field"

defineLtField()
\`\`\`

The call is in the module, not in \`mounted\`, \`onMount\` or an effect. A hook
runs after the first paint, so the elements in the markup are plain
\`HTMLElement\`s when the framework renders them, and a call to \`show()\` or
\`reportFailure()\` before the hook fails with "is not a function". ${SET_BEFORE_REGISTRATION}

The markup is ordinary HTML, in whatever template your framework uses:

\`\`\`html
<lt-field>
  <label class="lt-label" for="codename" data-required="symbol">Codename</label>
  <input class="lt-input" id="codename" type="text" name="codename" required />
  <p class="lt-error-text" hidden>Enter a codename.</p>
</lt-field>

<button class="lt-button" type="submit">Order the job</button>
\`\`\`

\`class\` and \`for\`, not \`className\` and \`htmlFor\`. It is React that
rewrites the attribute names, and that does not apply here.`,
    extra: `## 6. Typed builder functions

The classes can come from \`lt\` instead of being written as strings. With
TypeScript, a variant that does not exist then becomes a compile error:

\`\`\`ts
import { lt } from "@lo-tek/interfaces"

lt.button({ variant: "secondary" })
// { class: "lt-button", "data-variant": "secondary" }
\`\`\`

The builder functions return an object with HTML attribute names, which is
spread in where the template language supports spreading, or read out field
by field. The ${countBuilderFunctions()} builder functions:

${builderFunctions()}

Where the template language cannot spread an object, \`lt.setAttributes()\`
sets the attributes on an element in plain DOM:

\`\`\`ts
const field = document.querySelector<HTMLInputElement>("#fixer")
const wiring = lt.field({ id: "fixer", error: true, invalid: true })

lt.setAttributes(field, lt.input({ type: "email" }), wiring.control)
\`\`\`

Call it again to change state. Three rules for it:

- **When the builder function has an option for an attribute, a call without
  the option removes the attribute.** So pass the options again every time.
  \`lt.spinner()\` without \`label\` removes \`role\` and \`aria-label\`, and
  writes \`aria-hidden\`.
- **What the builder function has no option for stays.** \`lt.button()\`
  does not touch \`disabled\` or \`type\`. \`id\` and \`for\` are never removed.
- **Two sets on the same element are passed separately**, as above. If they
  are spread together into one object, \`{ ...lt.input(), ...wiring.control }\`,
  the attributes are set, but only \`data-*\` is cleaned up on the next call.

${TO_HTML}

## 7. Check the markup

\`\`\`bash
npx @lo-tek/interfaces check src/components/*.vue
\`\`\`

The check reads files as text, so it works on \`.vue\`, \`.svelte\`, \`.html\`
and whatever your templates happen to live in. An error or a warning gives an error
code, so it belongs in CI. It catches \`lt-buton\`,
\`data-variant="secundary"\`, \`<lt-modal>\` and \`<lt-field>\` without a
control or a label, that is, everything the types do not see, because your
markup is a string to the compiler.

${CHECK_IN_TESTS}`,
    pitfalls: [
      STYLES_MISSING,
      NO_DEFINE,
      FOREIGN_TEXT,
      NEVER_INVALID,
      LIST_WITHOUT_BULLETS,
      SERVER_RENDERING,
    ],
  },
  {
    name: "react",
    stylesheetAddress: STYLESHEET_PACKAGE,
    title: "LO-TEK in React",
    intro: `The rulebook for LO-TEK in a React app.

React differs from all the other environments in one thing, and it matters
enough to have its own file: React rewrites the attribute names. \`class\` is
\`className\` and \`for\` is \`htmlFor\`, and if you use the builder functions
from the main entry, React prints "Invalid DOM property" in the console, once
for each attribute name. That is why the package has a React entry of its own.`,
    stylesheetRule: `**Import the stylesheets in \`main.tsx\`**, \`tokens.css\`
   first. ${unstyled("them", "import")}`,
    pointFour: `**\`defineLt*()\` runs at the top of \`main.tsx\`,** not in a
   \`useEffect\` (\`<lt-rows>\` and \`<lt-dialog>\` on a page rendered on a
   server are the exceptions, see section 5), and a boolean attribute on a web component is set as
   \`open={isOpen || undefined}\`. The two other ways of writing it are each
   wrong in one of the React versions.`,
    registrationRule: `**\`defineLt*()\` runs once** at the top of the module,
   before \`createRoot\`, not in a \`useEffect\`. The exceptions are
   \`<lt-rows>\` and \`<lt-dialog>\` on a page rendered on a server, in
   section 5.`,
    address: PACKAGE_NAME,
    check: "npx @lo-tek/interfaces check src/*.tsx",
    pointFive: `**The types are your check.** \`lt.button({ variant })\` from
   \`@lo-tek/interfaces/react\` turns a variant that does not exist into a
   compile error, and \`@lo-tek/interfaces/react-jsx\`, imported once in a
   \`.d.ts\` file, does the same for attribute names without a hyphen on the
   web components. Run \`tsc\`. TypeScript never flags an unknown attribute
   with a hyphen, such as \`close-labl\`, and most of LO-TEK's attributes have
   one, so also run \`npx @lo-tek/interfaces check src/*.tsx\`: it reads the
   attributes on the web components in the file. A hand-written \`className\`
   or \`data-variant\` is seen by none of them, since the check reads
   \`class\`, not \`className\`, so use the builder functions.`,
    stylesheet: `## 1. The stylesheets

${TOKENS_FIRST} After that, one per component you use:

\`\`\`tsx
// main.tsx, at the top
import "@lo-tek/interfaces/tokens.css"
import "@lo-tek/interfaces/field.css"
import "@lo-tek/interfaces/button.css"
\`\`\`

The name of each stylesheet is in the tables below.`,
    markup: `## 5. Registration, types and use

\`\`\`tsx
// main.tsx, runs once when the app starts
import "@lo-tek/interfaces/tokens.css"
import "@lo-tek/interfaces/field.css"
import "@lo-tek/interfaces/button.css"
import { defineLt } from "@lo-tek/interfaces/register"

defineLt()
\`\`\`

The call is at the top of the module, not in a \`useEffect\`. An effect runs
after the first paint, so the elements are plain \`HTMLElement\`s when React
renders them, and a call to \`show()\` or \`reportFailure()\` before the effect
fails with "is not a function". ${SET_BEFORE_REGISTRATION} The
function does nothing on a server, so it
can sit in a root module that runs in both places. If you use only one
component, it has its own function, such as \`defineLtTabs()\` in
\`@lo-tek/interfaces/tabs\`.

\`\`\`ts
// src/lotek.d.ts, gives the web components types in JSX
import "@lo-tek/interfaces/react-jsx"
\`\`\`

A field is written with \`lt.field()\`. The wiring is then in the markup React
renders itself, on the server as in the browser. \`<lt-field>\` writes the
wiring on the elements before React hydrates, and with server rendering React
reports mismatches on the label, the field and the error text. Without a
server it works, but \`lt.field()\` is the way in both.

\`<lt-rows>\` marks the content of the closed records in the same way, and
\`<lt-dialog>\` opens the closed \`<details>\`, record or tab that a dialog sent
open is in. No builder function writes that for them. On a page rendered on a
server, register these two after React has hydrated, in a \`useEffect\` at the
root, and the other web components one by one at the top of the module, as
\`defineLtTabs()\`, since \`defineLt()\` registers all of them:

\`\`\`tsx
// Root.tsx, around the app, on a page rendered on a server
import { defineLtDialog } from "@lo-tek/interfaces/dialog"
import { defineLtRows } from "@lo-tek/interfaces/rows"
import { type ReactNode, useEffect } from "react"

export function Root({ children }: { children: ReactNode }) {
  useEffect(() => {
    defineLtRows()
    defineLtDialog()
  }, [])
  return children
}
\`\`\`

\`\`\`tsx
// JobOrder.tsx
import { lt } from "@lo-tek/interfaces/react"
import { useId, useState } from "react"

export function JobOrder() {
  const [codename, setCodename] = useState("")
  const [touched, setTouched] = useState(false)

  const invalid = touched && codename.trim() === ""
  const field = lt.field({
    id: useId(),
    required: "symbol",
    error: true,
    invalid,
  })

  return (
    <form onSubmit={(e) => e.preventDefault()}>
      <label {...field.label}>Codename</label>
      <input
        {...lt.input({ type: "text" })}
        {...field.control}
        name="codename"
        required
        value={codename}
        onChange={(e) => setCodename(e.target.value)}
        onBlur={() => setTouched(true)}
      />
      <p {...lt.errorText()} {...field.error}>Enter a codename.</p>

      <button {...lt.button()} type="submit">Order the job</button>
    </form>
  )
}
\`\`\`

The id comes from \`useId()\`, so the server and the browser create the same
one.

\`lt\` is imported from \`@lo-tek/interfaces/react\`, never from the main
entry: the React entry gives \`className\` and \`htmlFor\`, the main entry
gives \`class\` and \`for\`. The ${countBuilderFunctions()} builder functions
are in both:

${builderFunctions()}`,
    extra: `## 6. Only \`open={isOpen || undefined}\` works

This applies to every boolean attribute on a web component, such as \`open\`
on \`<lt-dialog>\` and \`<lt-popover>\`. React treats web components
differently between versions, and only this pattern is right in both:

| How it is written | React 18 (sets attribute) | React 19 (sets property) |
| --- | --- | --- |
| \`open=""\` | works | never open |
| \`open={isOpen}\` | always open | works |
| \`open={isOpen \\|\\| undefined}\` | works | works |

React 18 stringifies \`false\` to the attribute \`open="false"\`. The
attribute is then present, and so it is true. React 19 sets the property to
\`""\`, and the component reads the empty string as false.

If you import \`@lo-tek/interfaces/react-jsx\`, the first two forms become
compile errors.

The builder functions pass \`true\` or nothing, so
\`{...lt.dialog({ titleId, open: isOpen }).host}\` is already right.

## 7. The types

Without \`@lo-tek/interfaces/react-jsx\` TypeScript does not know
\`<lt-field>\` at all, and you get \`Property 'lt-field' does not exist on type
'JSX.IntrinsicElements'\`. With it you get autocompletion and errors on the
attributes:

\`\`\`tsx
<lt-field describedBy="terms" />         // error: the attribute is described-by
<lt-toast closeLabel="Close" />          // error: the attribute is close-label
<lt-connection-status offline="Down" />  // error: unknown attribute
\`\`\`

The types work by the package extending React's \`JSX.IntrinsicElements\`. If
the project has two installations of \`@types/react\`, which easily happens in
a monorepo, the package extends one while your code uses the other, and the
elements stay unknown. Run \`npm ls @types/react\` if something looks odd.`,
    pitfalls: [
      STYLES_MISSING,
      NO_DEFINE,
      FOREIGN_TEXT,
      NEVER_INVALID,
      LIST_WITHOUT_BULLETS,
      SERVER_RENDERING,
      [
        '"Invalid DOM property `class`"',
        "`lt` is imported from the main entry. Use `@lo-tek/interfaces/react`",
      ],
      [
        "`Property 'lt-field' does not exist`",
        "`@lo-tek/interfaces/react-jsx` is not imported in a `.d.ts` file",
      ],
    ],
  },
  {
    name: "astro",
    stylesheetAddress: STYLESHEET_PACKAGE,
    title: "LO-TEK in Astro",
    intro: `The rulebook for LO-TEK in an Astro project.

An \`.astro\` file is HTML with frontmatter above it. The stylesheets are
imported there, and the builder functions are used directly in the template,
since Astro supports spreading like JSX. What is particular is that all of
this runs at build time: out comes plain HTML, and \`lt\` is gone once the
page is built. The only JavaScript the browser gets from the package is the
registration of the web components you use, in a \`<script>\`.`,
    stylesheetRule: `**Import the stylesheets in the frontmatter**, \`tokens.css\`
   first. ${unstyled("them", "import")}`,
    pointFour: `**\`defineLt*()\` belongs in a \`<script>\` in the template, never
   in the frontmatter:** the frontmatter runs at build time, or on the server
   when a page is rendered on demand, and \`customElements\` exists in
   neither. And a boolean attribute is true as long
   as it is there.`,
    registrationRule: `**\`defineLt*()\` runs once** in a \`<script>\` in the
   template. Astro bundles \`<script>\` tags and runs them on the client.`,
    address: PACKAGE_NAME,
    check: "npx @lo-tek/interfaces check src/pages/*.astro",
    checkBlindSpot: `It reads the file as text, so it does not see what a
   spread such as \`{...lt.button()}\` writes; the check on the running page
   below does.`,
    devUrl: "http://localhost:4321",
    stylesheet: `## 1. The stylesheets

${TOKENS_FIRST} The imports go in the frontmatter:

\`\`\`astro
---
import "@lo-tek/interfaces/tokens.css"
import "@lo-tek/interfaces/button.css"
import "@lo-tek/interfaces/badge.css"
---
\`\`\`

The name of each stylesheet is in the tables below. If you have a layout
component, \`tokens.css\` belongs there, once for the whole page.`,
    markup: `## 5. The builder functions in the template

\`\`\`astro
---
import { lt } from "@lo-tek/interfaces"
import "@lo-tek/interfaces/tokens.css"
import "@lo-tek/interfaces/button.css"
import "@lo-tek/interfaces/badge.css"
---

<button {...lt.button({ variant: "secondary" })}>Save draft</button>
<span {...lt.badge({ color: "danger" })}>Overdue</span>
\`\`\`

Runs at build time. Out comes plain HTML:

\`\`\`html
<button class="lt-button" data-variant="secondary">Save draft</button>
<span class="lt-badge" data-color="danger">Overdue</span>
\`\`\`

**Never a class beside a builder function:** \`<ul {...lt.list()}
class="jobs">\` becomes two \`class\` attributes, and the browser drops the
second. Spread one set with both classes in it:

\`\`\`astro
---
import { lt } from "@lo-tek/interfaces"

const list = lt.list()
---

<ul {...{ ...list, class: \`\${list.class} jobs\` }}>
  <li>Job 222-0481</li>
</ul>
\`\`\`

\`lt\` is imported from the main entry, which gives \`class\` and \`for\`. The
${countBuilderFunctions()} builder functions:

${builderFunctions()}`,
    extra: `## 6. Fields without JavaScript

\`lt.field()\` works out the wiring between label, control, help text and
error text in the frontmatter, so that too becomes static HTML:

\`\`\`astro
---
import { lt } from "@lo-tek/interfaces"
import "@lo-tek/interfaces/tokens.css"
import "@lo-tek/interfaces/field.css"

const fixer = lt.field({ id: "fixer", required: "symbol", help: true, error: true })
---

<label {...fixer.label}>Fixer's address</label>
<input {...lt.input({ type: "email" })} {...fixer.control} name="fixer" required />
<p {...lt.helpText()} {...fixer.help}>The board writes here when a crew takes the job.</p>
<p {...lt.errorText()} {...fixer.error}>Enter the fixer's address, for example fixer@relay.example.</p>
\`\`\`

No \`<lt-field>\`, no runtime.

## 7. Web components in Astro

If the field should be able to become invalid while the user is in it, the
component has to be registered. It wires the error text to the field when it
shows:

\`\`\`astro
---
import "@lo-tek/interfaces/tokens.css"
import "@lo-tek/interfaces/field.css"
---

<lt-field>
  <label class="lt-label" for="codename" data-required="symbol">Codename</label>
  <input class="lt-input" id="codename" type="text" name="codename" required />
  <p class="lt-error-text" hidden>Enter a codename.</p>
</lt-field>

<script>
  import { defineLtField } from "@lo-tek/interfaces/field"
  defineLtField()
</script>
\`\`\`

\`customElements\` exists only in the browser, so the registration cannot be
in the frontmatter. A \`<script>\` in the template is all it takes: the
components are ordinary web components, and need neither an Astro
integration nor a \`client:\` directive.

On a web component, Astro writes a boolean attribute with a value.
\`optional\` and \`optional={true}\` both become \`optional="true"\`, which
turns it on. \`optional={false}\` becomes \`optional="false"\`, which turns
it on too. Write \`optional={isOptional || undefined}\`: Astro leaves out an
attribute that is \`undefined\`. On the rendered page, \`lotek check\` accepts
\`="true"\` and warns about \`="false"\`. In the \`.astro\` file it does not
read what an expression gives. A flag on a class is written the same way:
\`data-optional={true}\` on a label becomes \`data-optional="true"\`, and the
check takes it the same. The builder functions write the flag so that it
comes out bare.`,
    pitfalls: [
      STYLES_MISSING,
      NO_DEFINE,
      FOREIGN_TEXT,
      NEVER_INVALID,
      LIST_WITHOUT_BULLETS,
      [
        "The component does nothing, and nothing says so",
        "The registration is in the frontmatter, which never runs in the browser. It belongs in a `<script>` in the template",
      ],
    ],
  },
  {
    name: "datastar",
    stylesheetAddress: STYLESHEET_URL,
    title: "LO-TEK with Datastar",
    intro: `The rulebook for LO-TEK together with
[Datastar](https://data-star.dev), which adds reactivity to ordinary HTML with
\`data-*\` attributes. One script, no build step, the same premise as LO-TEK.

That means two things for this file: the addresses are URLs, since a browser
without a bundler does not resolve a package name, and the state is
controlled with attributes, which is exactly what the \`frame\` components
expect.`,
    stylesheetRule: `**One \`<link>\` to \`lotek.css\`, before everything else.**
   ${unstyled("it", "link")}`,
    pointFour: `**\`defineLt*()\` runs once in a \`<script type="module">\` with
   the full URL,** and the state is set with \`data-attr:\`, which adds and
   removes the attribute. \`hidden="false"\` would hide the error text all
   the same.`,
    registrationRule: `**\`defineLt*()\` runs once** in a
   \`<script type="module">\` in the page template.
   One \`defineLt()\` from \`${COMPONENTS_FILE}\`
   registers them all from one file, and is the smaller download with several.`,
    address: URL_FOR,
    check: "npx @lo-tek/interfaces check page.html",
    stylesheet: `## 1. The stylesheet and Datastar

\`\`\`html
<link rel="stylesheet" href="${cdnUrl("lotek.css")}">
<!-- The registration, defineLt*(), stands here, before Datastar. -->
<script
  type="module"
  src="${DATASTAR_SRC}"
></script>
\`\`\`

**Datastar after the \`defineLt*()\` script.** Module scripts run in the
order they stand. With Datastar first, the answer to a request at load can
reach a web component before it is registered, and a \`data-on\` that calls
one of its methods throws. Never \`async\` on either.

\`lotek.css\` is ${BUNDLED_SIZE}, and has all the components. If you want
only what you use, ${TOKENS_FIRST}`,
    markup: `## 5. A form with Datastar

\`\`\`html
<form
  novalidate
  data-signals="{codename: '', touched: false}"
  data-computed:invalid="$touched && $codename.trim() === ''"
>
  <lt-field>
    <label class="lt-label" for="codename" data-required="symbol">Codename</label>
    <input
      class="lt-input"
      id="codename"
      type="text"
      name="codename"
      required
      data-bind:codename
      data-on:blur="$touched = true"
    />
    <p class="lt-error-text" hidden data-attr:hidden="!$invalid">Enter a codename.</p>
  </lt-field>

  <button class="lt-button" type="submit">Order the job</button>
</form>

<script type="module">
  import { defineLtField } from
    "${cdnUrl("field")}"

  defineLtField()
</script>
\`\`\`

\`data-signals\` creates the state, \`data-computed:invalid\` derives the
validation from it, \`data-bind:codename\` binds the field both ways, and
\`data-on:blur\` records that the user has left it.

\`data-attr:hidden\` on the error text is the link to the component: it sets
\`hidden\` when the field is valid and removes it when it is invalid, and
\`<lt-field>\` counts the field as invalid when the error text is visible.
None of the React pitfalls exist here. Datastar works directly on the
attributes.`,
    extra: `## 6. HTML from the server

A stream that keeps the page up to date is opened so that it comes back
however it ended:

\`\`\`html
<main data-init="@get('/relays', {retry: 'always', retryMaxCount: Infinity})">…</main>
\`\`\`

By default Datastar takes a stream the server closed in order, as on a deploy,
as finished: the page looks right and stops updating, and
\`<lt-connection-status>\` says nothing. Otherwise it gives up after ten
attempts. On every new stream, send what the page shows first: it replaces
what was missed, and it takes the bar away.

Datastar can let the server send HTML as the page runs, over Server-Sent
Events. A web component upgrades itself when it is inserted into the
document, as long as \`defineLtField()\` has run once. The server can
therefore send this as plain HTML:

\`\`\`html
<lt-field>
  <label class="lt-label" for="fixer" data-required="text">Fixer's address</label>
  <input class="lt-input" id="fixer" type="email" name="fixer" value="fixer@" required />
  <p class="lt-help-text">The board writes here when a crew takes the job.</p>
  <p class="lt-error-text">Enter the fixer's address, for example fixer@relay.example.</p>
</lt-field>
\`\`\`

The component then gives the help text and the error text ids, adds \`aria-invalid\` because the error text is visible, and builds
\`aria-describedby\`, without any JavaScript being sent for this particular
field. That is the point of the \`frame\` components living in plain DOM: the
markup is the data, and the accessibility is wired where it lands.

If the server patches a component that holds state, the question is what
decides it. By default the web component does: \`<lt-tabs>\` remembers the
tab the user selected, and puts it back after a patch. \`outer\` and \`inner\`
morph, so the links are kept and the selection with them. \`replace\`
replaces the nodes, and then the component selects the tab the server marked
with \`aria-selected="true"\`, otherwise the one the URL points to, otherwise
the one whose panel the server left without \`hidden\`, otherwise the first.
And a morph keeps an element only when the ids match: an element with an id
the server did not send is replaced. The components therefore never write an id on what the user
touches. The links in a tab list need an id when a tab can come before them, or
focus moves to the wrong one, and the panels have the id the link points to.
Both are made from a key in the data, the same on every render, as \`lt.tabs()\`
writes them. The panel in \`<lt-popover>\` needs an id in the same way; the component creates
none. The control in \`<lt-field>\` and the field in \`<lt-suggestion>\` never
get an id from the component: the template writes \`for\` and \`id\`, which
HTML requires for the field to have a name without JavaScript, or the label
wraps the field and no id is needed. ${PATCH_WARNINGS} If the server
should be able to move the tab, say so with \`server-controlled\`:

\`\`\`html
<lt-tabs server-controlled data-on:tab-select="$tab = evt.detail.index">
  <ul class="lt-tabs__list" aria-label="Parts of the claim">
    <li><a href="#claim">Claim</a></li>
    <li><a href="#attachments">Attachments</a></li>
  </ul>
  <section class="lt-tabs__panel" id="claim">…</section>
  <section class="lt-tabs__panel" id="attachments" hidden="until-found">…</section>
</lt-tabs>
\`\`\`

${SERVER_CONTROLLED}

\`lt\`, or \`Lt\` on a Kotlin or Java server, can be used on the server or in
a build step. Datastar does not need it in the browser. ${TO_HTML}`,
    pitfalls: [
      BUNDLE_MISSING,
      NO_DEFINE,
      FOREIGN_TEXT,
      NEVER_INVALID,
      LIST_WITHOUT_BULLETS,
      [
        "The server still has a dialog as open after the user pressed Escape",
        'Only the buttons post the choice. Escape is a close request, which the browser reports with `cancel` on the `<dialog>`: `data-on:cancel="@post(…)"`. Not `dialog-toggle`, which reports an empty `returnValue` both for Escape and for a close the server makes',
      ],
      TYPESCRIPT_IN_SCRIPT,
    ],
  },
  {
    name: "kotlin",
    stylesheetAddress: WEBJAR_STYLESHEET,
    title: "LO-TEK in Kotlin and Java",
    intro: `The rulebook for LO-TEK on a JVM server: Ktor, Spring, Javalin,
http4k or anything else that writes HTML from Kotlin or Java, with
kotlinx.html, in strings, or with a template engine such as JTE, Thymeleaf,
Freemarker or Pebble.

Nothing here needs Node or npm. The Maven package has the builder functions as
\`Lt\`, with enums for the allowed values, the check as \`assertLotek(html)\`
for your tests, and the CSS and the web components as a WebJar the app serves
itself.

The compiler is the first check: \`ButtonVariant.SECUNDARY\` does not
compile, so code that calls the builder functions cannot invent a variant. It
does not see markup written by hand next to them, or the wiring across a
whole page. That is what \`assertLotek\` reads.`,
    stylesheetRule: `**One \`<link>\` to \`LotekWebJar.CSS\` in the page
   template,** once for the whole app, with the WebJar served under
   \`/webjars\`. ${unstyled("it", "link")}`,
    pointFour: `**Web components are registered once with \`defineLt()\` from
   \`LotekWebJar.REGISTER\`** in the page template, and a boolean attribute is
   true as long as it is there. In kotlinx.html a flag property set to
   \`false\` removes the attribute, while \`attributes["hidden"] = "false"\`
   still hides the element.`,
    registrationRule: `**\`defineLt()\` runs once** in the page template, not
   once per component.`,
    address: WEBJAR_MODULE,
    // Not shown: pointFive says how the check runs here.
    check: "java -jar lotek.jar check http://localhost:8080/page",
    pointFive: `**Check the HTML the server sends, in a test:**
   \`assertLotek(html)\` fails with every finding as
   \`line:column: error: message [rule]\`, or \`warning:\`. It knows every class,
   every element, every attribute and every allowed value, and on a whole page
   it also requires every \`for\` and \`aria-describedby\` to point to an id
   that exists, and every field to have a label. With the app running, also
   check every page you have changed:
   \`java -jar lotek.jar check http://localhost:8080/page\`. You are done when
   the tests are green and the command answers "The markup matches LO-TEK".`,
    stylesheet: `## 1. The package, the stylesheet and the registration

\`\`\`kotlin
// build.gradle.kts
dependencies {
    implementation("no.sobernetics:lo-tek-interfaces:${VERSION}")
    // Only with kotlinx.html: the extension lt(…) and one function per web component.
    implementation("no.sobernetics:lo-tek-kotlinx-html:${VERSION}")
}
\`\`\`

The version is the npm package's, but not every npm version is on Maven
Central. Use the newest one there, and never write a version you have not seen
on https://central.sonatype.com/artifact/no.sobernetics/lo-tek-interfaces.
The package requires Java 21 or newer.

The package is also a WebJar: the files are under
\`META-INF/resources/webjars/lo-tek/<version>/\`, with the same paths as in the
npm package. Spring Boot and servlet containers serve that folder without
setup. Ktor needs one line in \`routing\`:
\`staticResources("/webjars", "META-INF/resources/webjars")\`.

\`LotekWebJar\` has the paths with the version in them, so the page never
points to a version other than the one the package has. The page template,
once for the whole app:

\`\`\`kotlin
head {
    link(rel = "stylesheet", href = LotekWebJar.CSS)
}
body {
    // The page.
    script(type = "module") { unsafe { +"import { defineLt } from \\"\${LotekWebJar.REGISTER}\\"; defineLt()" } }
}
\`\`\`

The same in a string, without kotlinx.html:

\`\`\`kotlin
fun page(content: String) = """
<!DOCTYPE html>
<html lang="en">
<head><link rel="stylesheet" href="\${LotekWebJar.CSS}"></head>
<body>
$content
<script type="module">
  import { defineLt } from "\${LotekWebJar.REGISTER}"
  defineLt()
</script>
</body>
</html>
"""
\`\`\`

\`lotek.css\` is ${BUNDLED_SIZE}, has every component, and is nearly
always the right choice. If you want only the stylesheets the pages use,
${TOKENS_FIRST} After that, one stylesheet per component, from the tables
below, each under \`LotekWebJar.ROOT\`.`,
    markup: `## 5. The builder functions

\`Lt\` has the same builder functions and options as \`lt\` in TypeScript.
Each gives the attributes for one element, as an \`Attributes\`, which is a
\`Map<String, String>\`. In kotlinx.html, \`lt(…)\` puts them on the tag; in a
string, \`toHtml()\` writes them out with the values escaped, and \`+\`
combines two sets:

\`\`\`kotlin
val save = Lt.button(variant = ButtonVariant.SECONDARY)

button { lt(save); +"Save draft" }

val asText = """<button \${save.toHtml()}>Save draft</button>"""
\`\`\`

Both give \`<button class="lt-button" data-variant="secondary">Save draft</button>\`.
In kotlinx.html several sets are applied in order, a later one wins, and the
classes are added to those the tag already has.

The ${countBuilderFunctions()} builder functions:

${builderFunctions("Lt")}

A builder function for several elements gives a data class with one field per
element, such as \`label\`, \`control\`, \`help\` and \`error\` from
\`Lt.field()\`. A part the template writes itself has its class as a set on
the builder function: \`Lt.card.title\`, \`Lt.toggleGroup.option\`.

The allowed values are enums. A value the builder function's default already
gives writes no attribute.

${kotlinEnums()}

Every enum has \`value\`, the text in the HTML, and \`of(text)\`, which gives
the constant, or \`null\` for a text that is not allowed. A value from a
request goes through \`of\` with a fallback:
\`ButtonVariant.of(text) ?: ButtonVariant.SECONDARY\`, never \`!!\`, which throws
without saying what the text was.

kotlinx.html has an \`InputType\` of its own. Import \`no.lotek.InputType\` by
name next to \`kotlinx.html.*\`, as the recipes do, and use kotlinx.html's
shortcuts, such as \`radioInput\`, for its own types.

From Java the builder functions are static methods on \`Lt\`, and options can
be left out from the end:

\`\`\`java
Attributes save = Lt.button(ButtonVariant.SECONDARY);
\`\`\`

## 6. A field

\`Lt.field()\` writes the whole wiring between the label, the control, the help
text and the error text, every time the server renders the form. The field
then needs no \`<lt-field>\` and no script: \`<lt-field>\` is for markup that
cannot call a builder function, such as a JTE template. Never use both on one
field. This is the recipe from the field page, compiled and compared with its
HTML on every build:

\`\`\`kotlin
${FIELD_RECIPE}
\`\`\`

The page template around it:

\`\`\`kotlin
${FIELD_PAGE}
\`\`\`

The handler for \`POST\` renders the form again with what was typed and
\`invalid = true\`, with status 422, and the error text shows. A valid
submission redirects, so a reload does not post it again.

**The id is required, and an empty one throws.** Make it from a key in the
data, never from the loop index, a counter or a random value, so it is unique
on the page and the same on every render:

\`\`\`kotlin
data class JobNote(val code: String, val name: String, val text: String)

fun FlowContent.notes(jobs: List<JobNote>) {
    for (job in jobs) {
        val field = Lt.field(id = "note-\${job.code}")
        label { lt(field.label); +job.name }
        input { lt(Lt.input(), field.control); name = "note-\${job.code}"; value = job.text }
    }
}
\`\`\`

A morph, as in Datastar or htmx with idiomorph, recognises an element by its
id, and replaces one whose id changed, along with the focus and what the user
had typed. With the index the element is kept, but the text ends up in the
wrong row.`,
    extra: `## 7. When the server sends new HTML

If the page is patched as it runs, with Datastar, htmx or Turbo, the web
components put back what the user chose when a patch tears it away: the
selected tab in \`<lt-tabs>\`, an open \`<lt-popover>\`. The server needs
nothing for that. If the server is to move the state, as in "go on to step
2", write \`server-controlled\` on the host. Then every patch decides, and the
component stops putting the user's choice back. The state is always in the
markup the server sends: \`aria-selected\` on the tab and \`hidden\` on the
panel in \`<lt-tabs>\`, and \`open\` on \`<lt-popover>\` and \`<lt-dialog>\`.

A \`$\` that is meant for the page, as in a Datastar expression, is read by
Kotlin as a template. Write \`\${'$'}count\`, or use a \`$$"""…"""\` string,
where only \`$$\` interpolates.

## 8. The check

\`assertLotek\` checks the HTML the server sends, and throws an
\`AssertionError\` with the findings, which JUnit, Kotest and TestNG all
report:

\`\`\`kotlin
import kotlinx.html.div
import kotlinx.html.stream.createHTML
import no.lotek.assertLotek
import org.junit.jupiter.api.Test

class OrderPageTest {
    @Test
    fun \`the order form is correct markup\`() {
        assertLotek(page(createHTML().div { ${FIELD_FUNCTION}(invalid = true) }))
    }

    @Test
    fun \`every note is wired\`() {
        assertLotek(page(createHTML().div { notes(listOf(JobNote("222-0481", "Orison", ""))) }))
    }
}
\`\`\`

By default it checks a whole page: that every id that is pointed to exists,
and that every field is wired. \`assertLotek(html, fragment = true)\` checks
a piece of a page, such as one component, against the vocabulary only.
\`Lotek.diagnosePage(html)\` gives the findings as a list instead.
\`assertLotekRendered { script -> page.evaluate(script) }\` checks the page as
a browser has rendered it, with Playwright for Java, and also fails on a class
no stylesheet styles.

It reads the HTML that comes out, not the code that made it, so it works the
same for strings, kotlinx.html, JTE, Thymeleaf, Freemarker and Pebble: render
the template to a text in a test, and give it to \`assertLotek\`. In the
template files themselves, write the markup as the component pages show it.
The rulebook for template syntax is
https://lo-tek.sobernetics.no/agent/templates.md.

The Gradle plugin checks the template files as part of \`check\`, without a
test that renders them. \`templates\` takes a whole folder, with its
subfolders: \`src/main/jte\` for JTE, \`src/main/resources/templates\` for
Thymeleaf, Freemarker and Pebble.

\`\`\`kotlin
// build.gradle.kts
plugins {
    id("no.sobernetics.lo-tek") version "${VERSION}"
}

lotek {
    templates.from(fileTree("src/main/jte"))
}
\`\`\`

\`lotek.jar\` is the command line, attached to every release on GitHub:
https://github.com/MarkusAugust/lo-tek/releases/latest. It takes an address,
or the template files by name, never a folder:

\`\`\`bash
java -jar lotek.jar check http://localhost:8080/form
java -jar lotek.jar check src/main/jte/order.kte src/main/jte/jobs.kte
\`\`\`

A finding you want to keep is suppressed with a comment above the tag:

\`\`\`html
<!-- lotek-ignore-next unknown-class -->
<div class="lt-experiment">Testing a new layout</div>
\`\`\`

In IntelliJ the plugin "LO-TEK Interfaces" from JetBrains Marketplace runs
the same check while you type, also in HTML in a Kotlin string marked with
\`@Language("HTML")\` or \`// language=HTML\`. In Kotlin it warns about a set
on an element its part cannot be, such as \`label { lt(field.control) }\`,
about \`of(…)!!\`, about an id from the loop index, and about
\`Lt.field(error = true)\` without \`field.error\` and \`warning = true\`
without \`field.warning\`.`,
    closing: `## When CSS is not enough

The components are customised with tokens and \`--lt-\` variables. A complete
colour theme from your brand colours is made with
\`Lotek.buildTheme(recipe)\`, or with the Gradle plugin's \`lotekTheme\` task
from a \`lotek.theme.json\`. A key the recipe does not have throws. The
lightness of every colour is the role's, so a brand colour is moved, and a
light one far: a yellow gives an olive fill. \`Theme.brands\` and the task's
output say what each colour became, and why. Do not put the brand colour back
by overriding \`--lt-color-<family>-fill\`: the fill alone carries the state
of a checkbox, a radio button and a switch, and has to stand out from the page.
With only an accent, \`Lotek.suggestPalettes(recipe)\` suggests colours for
visited, the three brand families and neutral.
The recipe has the hue and chroma of each family, the font, the weights, the line
heights, three kinds of corners, and the border and the weight of the button.
It has no scale for spacing or type size and no roles of its own. The theme is
in a layer of its own, and CSS outside a layer beats it, so what the recipe
does not have is set there.
\`Lotek.inspectTheme(css)\` checks a theme written by hand.

All of this, with live examples: https://lo-tek.sobernetics.no/kotlin/`,
    pitfalls: [
      [
        "The styles are missing",
        "The `<link>` to `LotekWebJar.CSS` is missing, or `/webjars` is not served and it answers 404",
      ],
      NO_DEFINE,
      FOREIGN_TEXT,
      [
        "The error text never shows, and the field counts as valid",
        '`attributes["hidden"] = "false"` on the error text, which hides it all the same. Leave the attribute out, or let `Lt.field(invalid = …)` decide',
      ],
      LIST_WITHOUT_BULLETS,
      [
        "`Type mismatch` on `InputType`",
        "kotlinx.html has an `InputType` too. Import `no.lotek.InputType` by name",
      ],
      [
        "A field loses what the user typed after an update from the server",
        "The id comes from the loop index, a counter or a random value, and changed between two renders",
      ],
      [
        "`Unresolved reference` or the wrong value in a Datastar attribute",
        `Kotlin read the \`$\` as a template. Write \`\${'$'}\``,
      ],
    ],
  },
]

/** The files the generator writes, with the content they should have. */
export function files(): Record<string, string> {
  const out: Record<string, string> = {}

  for (const recipe of RECIPES) {
    out[`agent/${recipe.name}.md`] = assemble(recipe)
  }

  return out
}

function assemble(recipe: Recipe): string {
  return reflow(
    `${[
      `# ${recipe.title}`,
      recipe.intro,
      `This is @lo-tek/interfaces ${VERSION}. The file is generated by the package and follows its version, so it can never say anything other than the code next to it.`,
      shortVersion(recipe),
      recipe.stylesheet,
      whatExists(recipe),
      TOKENS,
      THEME(recipe),
      SURFACE,
      webComponents(recipe),
      recipe.markup,
      ...(recipe.extra ? [recipe.extra] : []),
      pitfalls(recipe.pitfalls),
      recipe.closing ?? CLOSING,
    ].join("\n\n")}\n`,
  )
}

/** The names the command knows, read from the recipes. */
export const NAMES = RECIPES.map((recipe) => recipe.name)

if (import.meta.main) {
  const written = files()
  for (const [path, content] of Object.entries(written)) {
    writeFileSync(join(PACKAGE, path), content)
  }
  console.log(
    `✓ ${Object.keys(written).length} rulebooks: ${NAMES.join(", ")} (${countCssComponents()} CSS components, ${countElements()} elements, ${builderFunctions().split(", ").length} builder functions)`,
  )
}
