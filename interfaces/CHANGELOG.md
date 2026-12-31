# Changes in @lo-tek/interfaces

Version numbers follow [semantic versioning](https://semver.org/). This is
the one place that says what a version promises.

From 1.0.0, these change only in a new major version:

- the markup and the CSS: the `lt-*` elements with their attributes and
  events, the classes, the `data-*` attributes and their values, the names
  of the parts in the manifest, the tokens and the other `--lt-*` variables
  the manifest and the pages name, and the cascade layers,
- what a builder function writes, `aria-*` included,
- every entry in `exports` in `package.json`, and everything it exports,
- in Kotlin, the public declarations in `no.lotek` and `no.lotek.html`,
- the manifest and the theme recipe, as their schemas describe them,
- the key `Symbol.for("lotek.managed")`, so a copy made with `lotek
  takeover` works with the next version,
- the commands and flags of the command line, and the id, tasks and
  extension of the Gradle plugin.

Taking one of these away, renaming it or changing what it means is
breaking. Adding is not, and comes in a minor version: a component, an
attribute, a value, an option, a flag, an operation on `Core` or a field in
a result. Code that goes through every value of a union or an enum must
therefore expect one more. A new option of a builder function comes last,
so a call that passes the options by position means what it did. Kotlin
code is compiled again after an upgrade, while a class compiled from Java
keeps running.

Not covered: the rule ids of `lotek check` and what each rule reports, the
wording of a message, and what a web component writes for its own use, as
`data-lt-written`. Nor the anatomies, which are made for design tools and
can change in a minor version: `@lo-tek/interfaces/anatomy`, `Anatomies` in
Kotlin, and `anatomy` and `table` in the manifest.

Before 1.0 a minor version can also break something. It is then listed
under "Breaking", with what to do, or "Brytende" up to 0.36.0, which was
written in Norwegian. A release candidate, as `1.0.0-rc.1`, can still break
something until the version itself is out, and says so the same way.

## Unreleased

## 1.0.0-rc.2 (2026-12-31)

### Breaking

These change how a page looks, so that a page built with LO-TEK does not
look generated. What to do is said in each.

- **A badge without `data-color` is neutral, and `info` is a value of its
  own.** A badge used to take the accent colour when it had none. A badge
  is for what the user must notice, and in a list where every row is as
  expected, the colour then marked every row. `lt.badge()` and
  `Lt.badge()` write nothing for `neutral` and `data-color="info"` for
  `info`, and the type `NonInfoBadgeColor` is now `NonNeutralBadgeColor`.
  `data-color="neutral"` is still valid. A neutral badge has an edge of
  1px drawn inside it, so it shows on a grey surface such as a table's
  stripe, and is as high as before. What to do: write
  `data-color="info"`, or `color: "info"`, where a badge should keep the
  accent colour.
- **Alerts, toasts and the error summary have a border of 1px all round,
  and no stripe at the start.** The border has the colour of the family,
  and a toast with a colour has that family's surface, as an alert has.
  `--lt-alert-accent`, `--lt-toast-accent` and `--lt-error-summary-accent`
  set the width of the start edge, which is 1px. What to do: nothing. For
  the stripe as it was, set one of them to `var(--lt-spacing-1)` and
  `border-inline-start-color` to the colour it had: the family's `-text`
  colour, as `--lt-color-success-text`, and `--lt-color-accent-border` for
  an info alert.
- **A heading with `data-size="xs"` is written in the case it is written
  in,** without capitals and spacing between the letters. What to do: write
  the text in capitals where that is what you want.
- **The glossary card of a term has one border of 1px all round, and its
  label is quiet,** in `--lt-color-neutral-text-subtle`, without capitals.
  `--lt-term-accent-color` is gone, since the edge it coloured is. What to
  do: remove the variable from your CSS.
- **A chosen row and an open record in a table have no line at the start,
  and a row under the mouse is grey.** The surface, the ticked box and the
  arrow say it. In high contrast, where the surfaces are gone, the line is
  drawn in `Highlight`. A row under the mouse in a table with
  `data-hoverable` is `--lt-color-neutral-surface`, and in a striped table
  that grey with a tenth of `--lt-color-neutral-text` in it, so it differs
  from the stripes; a chosen or open row keeps
  the accent's surface. What to do:
  nothing.
- **`--lt-font-size-xxs` and the Tailwind class `text-lt-xxs` are gone.**
  No component used it, and text under 12 pixels is hard to read. What to
  do: use `--lt-font-size-xs`, or a size of your own.

### Added

- **`--lt-toast-accent` and `--lt-error-summary-accent` set the width of
  the start edge,** as `--lt-alert-accent` does for an alert.
- **`--lt-avatar-text` and `--lt-avatar-surface` set an avatar's colours,
  and `--lt-navigation-current-color` the line under the current place in a
  navigation.**
- **`--lt-skeleton-animation` stops the shimmer of a skeleton,** with
  `none`.
- **The Tailwind theme has the font weights and the line heights,** as
  `font-lt-semibold` and `leading-lt-default`.

### Changed

- **A label beside a checkbox or a radio button is in the regular weight,**
  so a list of choices does not read as a list of headings. A label over a
  field keeps its weight.
- **A checked option in a toggle group keeps the weight of the others,** so
  the row does not move when another is chosen. A checked option that is
  also disabled has a ring of `currentColor`, so it can be told from one
  that is not checked.
- **A skeleton line with `data-variant="text"` is as high as a line of
  text at `--lt-line-height-default`,** with a bar `1em` high, so a table
  or a field does not jump when the content comes. With the shimmer
  stopped, the bar is even, with no highlight standing in it.
- **The title of a card with `data-interactive` has the colour of a link.**
- **The examples and the rulebooks for coding agents choose as the pages
  advise.** One button without a variant in a form, a dialog or a card,
  buttons that say what they do, and a badge only on what differs. The
  rulebooks have a section, "Choosing a variant", on the button, the badge
  and the heading, and advice on help text, spacing, text sizes and
  dialogs.

### Fixed

- **A badge with an empty or misspelt `data-color` keeps its edge.** It
  has the neutral surface, as a badge without a colour, and lost the 1px
  edge round it, so on a table's stripe or a filled card it was bold text
  with nothing round it. `lotek check` still reports the value.
- **In high contrast mode only the selected tab is underlined.** The mode
  drew the transparent line under every tab in the link's colour, so every
  tab looked underlined like the selected one. Under the others the line
  now has the colour of the tab list's own line, and only the selected
  tab's is the highlight colour.
- **Scrolling past the end of a dialog, a popover's panel or a
  suggestion's list no longer scrolls the page behind it.** `.lt-dialog`,
  `.lt-dialog__body` where it is a direct child of the dialog,
  `.lt-popover` and `.lt-suggestion__list` have
  `overscroll-behavior: contain`, as the term's card already had. With the
  popover and the suggestion, the page could scroll the button or the field
  out of sight while the panel stayed open. In Chromium the wheel over one
  of them that is too short to scroll no longer scrolls the page either.
- **`inspectTheme` answers when the colour contract is broken, where it
  crashed.** A contract given to `loadContract` without a neutral family,
  with a brand colour that is not a colour, or with a promise about a role
  that does not exist was taken, and `inspectTheme` then stopped the
  module with "unreachable". It now answers with one problem and checks
  nothing, as it does when no contract was given.
- **The tabs after the selected one no longer move when another is
  selected.** The selected tab was semibold, and where the font's
  semibold face is wider it grew and pushed the tabs after it. Its colour
  and the line under it mark it, and its weight is that of the others.
  The row no longer moves at registration either, when the address points
  into a panel and no tab is marked until then.
- **`lotek check` reads what a condition or a loop holds in a template.**
  A condition, a loop or a Thymeleaf attribute anywhere in a component,
  `th:text` and `th:if` too, turned off every finding for it, and an
  include of one part, as `th:replace`, hid the faults in the parts written
  out beside it. Now a condition or a loop only decides whether its markup
  is there: a label with the wrong `for` is found inside it and beside it,
  and two error texts are two unless they are in different branches, in
  every language, JSX with `className` too. Razor's `@{ … }` silences only
  what it can write. A label round its field with `for` at another id is
  found, and so is a label whose `for` is not the id `asp-for` or
  `th:field` writes, as `Address_Street` for `Address.Street`, or
  `newsletter1` on a checkbox, also where `asp-for` on the label writes it.
  The else of a loop, a mock-up `th:remove` takes away, an
  `<ng-template>`, a macro, a snippet and `content_for` are not read as on
  the page beside the rest, and the tags with a prefix, as
  `<th:block th:if>`, `<c:when>` and `<form:label>`, are read as what they
  do. `field-without-label` and
  `tabs-without-tabs` report an `<lt-field>` with no label and an
  `<lt-tabs>` with no tabs, as the components warn, in a template only
  where nothing can give the part, and `duplicate-id` an id written as it
  is in the body of a loop.
- **`lotek check` no longer reports some valid HTML.**
  - A page ends a `<caption>`, a `<colgroup>` and the parts of a `<ruby>`
    where the browser ends them.
  - A quote in a tag opens a value only after `=`, so `<input "id"=a id=b>`
    and `for=a"b` are read as HTML reads them.
  - A `<script>`, a `<style>` or a `<title>` ends at its end tag also when
    the tag has attributes.
  - `for="a&lt;b"` names the field with `id="a<b"`.
  - An error text that `aria-errormessage` on an invalid field names is
    wired.
  - An empty `.lt-help-text` that nothing points at is not reported, as an
    empty error text was not. A help text or an error text holding only an
    image is not empty.
- **`lotek check` finds more faults on a whole page.**
  - A text hidden by its `style` or in a closed popover is hidden, one
    that its `style` shows is shown, and a text in a live region needs no
    `aria-describedby`, since it is announced.
  - `popovertarget` is read only on a `<button>` or an `<input>`, and
    `commandfor` only on a `<button>`, where it is now checked.
  - `for=""` labels nothing, and `for` at an `<lt-field>` is reported.
  - A link in the error summary finds an `<a name>`.
  - An unknown `data-*` attribute no longer gives a button its name unless
    the button is empty. An empty `<textarea>` or `<select>` needs its
    label, and a link with only an `<embed>` or an `<object>` is named as
    Chromium names it.
  - A field in a `<foreignObject>` in a button is reported as inside the
    button.
  - A field whose label is empty, also a self-closed `<label for/>` in Vue
    or JSX, is told that the label is empty. A marked field that only
    ASP.NET's validation requires is told to add `required` or
    `aria-required` beside `asp-for`.
  - On a whole page a `<script>` or a `<style>` in SVG or MathML holds
    markup, as the browser reads it, and its classes are checked. A NUL in a
    `<textarea>` is its value, as U+FFFD.
- **`lotek check` reads a custom element whose name begins with
  `script` or `style`, as `<style-guide>`, as markup.** It hid the rest
  of a template up to the next `</style>` or `</script>`.
- **`lotek check` judges an empty error text as `trim()` does.** An
  `.lt-error-text` holding only U+FEFF was taken as text, and one holding
  only U+0085 as empty, the other way round from the browser.
- **`lotek takeover` tells a project on Yarn's Plug'n'Play which imports
  to remove.** Without `node_modules` it said that the copy needed a build
  step, as it says to an app that does not import the package. A
  `package.json` that depends on `@lo-tek/interfaces` now counts too.
- **`lotek takeover` says what to do with a copy without npm, and less in
  a project with it.** Without npm it says to link the copy's stylesheet,
  and to compile the copy's TypeScript, a builder function's where code
  calls it, and prints an import map that
  loads its imports of `@lo-tek/interfaces` from the package's `dist/` on
  jsDelivr. In a Gradle or Maven project the map points to
  `LotekWebJar.ROOT`, and `lotek.css` is named as `LotekWebJar.CSS`. With
  npm, of the imports that load the original it names those the project's
  sources have, where it named them all. It still names them all on
  Windows. It also says which names keep `lt-` inside the copy: the file
  of the web component, its variables, its events and the ids it
  generates.
- **`--help` after a command shows the help for that command.**
  `lotek takeover --help` showed the help for every command.
- **The executable finds a package installed under an npm alias,** as
  `"ui": "npm:@lo-tek/interfaces@1"` installs it in `node_modules/ui`. It
  said the package was not found, while `npx lotek` ran it from there, and
  `lotek lsp` from `cargo install` checked nothing.
- **`lotek takeover --out` with `..` is read as `cd` reads it, in every
  program.** The executable wrote `--out=link/../x` through the link, where
  `npx` and the jar wrote beside it, and its advice was for another folder.
  Through a folder that did not exist, as `--out=new/../ui`, it found no copy
  there, wrote over one you had changed without `--overwrite`, and left the
  empty folder behind.
- **`lotek takeover` says when the project has another version installed**
  than the package it copies from, as the jar's and the editors' own, so
  the copy and the imports it is built on can come from two versions. The
  project is the `package.json` nearest the copy that names the package.
- **`lotek check --css` asks for a copy's own style sheet.** A class of a
  taken-over component that no style sheet styled was answered with "Is
  lotek.css loaded?", and `lotek.css` has only the original.
- **`lotek check` reads more character references as HTML does.**
  `&emsp13;` and `&emsp14;` stayed text, since a name with a digit was not
  read, and `&ThickSpace;` was missing, so an error text of those spaces
  counted as text. A name is now read as it is written, so `&NBSP;` is text
  as in the browser. A number from 128 to 159 is the character
  windows-1252 has there, `&#133;` is "…", and a number that is no
  character, such as `&#0;`, is U+FFFD. An id written with one of them is
  found.
- **`lotek check` reads ids and texts on a whole page as the browser
  does.** On valid HTML it reported ids that are there, and it missed some
  that are not:
  - It knows every named reference in HTML, 2,125 names, where it knew
    25. `for="c&copy;"` found no `id="c©"`, and `id="a&copy;"` beside
    `id="a©"` was not reported as the same id twice.
  - A reference without a semicolon is read as HTML reads it. `&#65` is
    "A", and `&amp` and `&nbsp` are read too, except in an attribute
    before a letter, a digit or `=`, as in `href="?a=1&not=2"`.
  - A `<` in an attribute value is part of it. `id="a<b"` and `id="c<d"`
    were reported as the same id, `for="a<x"` found `id="a<b"`, and in
    `<lt-field>` a label with `for="a<b"` was reported as not wired to
    `<input id="a<b">`.
  - An id list is split after its references are read, so
    `aria-describedby="h&#9;"` points at `h`, as `&#9;` is a tab.
  - A NUL in an attribute is U+FFFD, and nothing in a text.
  - `<?x?>`, `<!x>` and `<![CDATA[x]]>` in a text are comments, as HTML
    reads them, and an error text holding only one is empty. In SVG and
    MathML `<![CDATA[x]]>` is the text "x", apart from where they let HTML
    in, such as `<title>` and `<foreignObject>`. The text of a
    `<script>` or a `<style>` in an error text counts, as it does in
    `textContent`.
  - A `<template>` in a `<template>` is not on the page. The content of
    the outer one ended at the first `</template>`, and an id after it was
    reported as a second one.
- **`lotek check` builds a whole page as the browser does.** It read the
  tags as they were written, and disagreed with Chromium on valid HTML:
  - A tag closes what the browser closes. A `<div>`, a `<p>` or a `<table>`
    closes an open `<p>`, an `<li>` an `<li>`, a `<td>` a `<td>`, and an
    error text closed that way no longer gets the text after it, so
    `<p class="lt-error-text"><div>x</div>` is not reported. `</span>`
    closes nothing while a `<div>` in it is open, and `</body>` closes
    nothing.
  - A `<b>`, an `<i>` or an `<a>` closed in the wrong place is copied, as
    the browser copies it, so `<p><b id="x">a<p>b`, and
    `<div><b id="x">a</div>` before a line break, have the id twice, and
    `duplicate-id` says why. A field after `<p><a href="/terms">Terms</p>`
    is in a copy of the link, and `invalid-nesting` says so.
  - A `<form>` in a `<form>` and a `<select>` in a `<select>` are left out,
    and their ids with them. `invalid-nesting` still reports the form.
  - `<title>`, `<xmp>`, `<iframe>`, `<noembed>`, `<noframes>` and
    `<plaintext>` hold text, also in the body. A `<script>` ends where the
    browser ends it after `<!--`. In SVG a `<script>`, a `<style>` and a
    `<title>` hold elements, and a `<p>` or a `<div>` ends the SVG.
  - A class is read with its references, and split on HTML's whitespace:
    `class="lt-error&#45;text"` is an error text, where `unknown-class` was
    reported, and a vertical tab does not split two classes.
  - `for="   "` and `popovertarget="  "` point at an id that does not exist,
    and are reported.
  - `for` at an `<input type="hidden">`, or at an `<input>` in SVG, gets
    `for-points-nowhere`.
  - `commandfor` is checked as `popovertarget` is.
  - An id reaches the first element that has it, so an error text that is
    the second with its id is reported as not wired.
  - A NUL in a `<textarea>` is U+FFFD, as in the browser.
  - A text is a live region as the browser reads one: `role="Alert"`,
    `role="status note"`, `role="log"` and an `<output>` are, and
    `aria-live="off"` is not, also on an alert.
  - A text in the `<summary>` of a closed `<details>` shows, and is
    reported when it is not wired.
  - An `<a>` in SVG is not a link in HTML, and gives no `invalid-nesting`
    in a button. An `<a>` in an `<a>` is told that the browser closes the
    first, and what comes after an `<a name="top" />` the browser has
    closed is no longer reported as in a link.
- **A form sent without validation no longer moves the reader to a tab or
  a record.** With `formnovalidate` on the button that sent it, or
  `novalidate` on the form, an app's own `checkValidity()` in its `submit`
  handler made `<lt-tabs>` select the panel of the first field that was
  wrong, and `<lt-rows>` open its record, though the browser sent the
  form without stopping there. The same holds for Enter in a form that
  Enter does not send, one without a submit button and with more than one
  text field.
- **`<lt-suggestion>` moved into an `<iframe>` places its list by that
  window.** It listened for scrolling and measured the room below the
  field in the window whose script defined it, so in a short frame the
  list went below the field and out of view, and it stayed where it was
  when the frame scrolled. The other components in `frame/` already did
  this.
- **A disabled field, select and tab look disabled in high contrast
  mode.** `.lt-input`, `.lt-textarea` and `.lt-select` with
  `aria-disabled="true"`, `.lt-input` with `disabled` in Chromium, and a
  tab with `aria-disabled="true"` kept the colours of one that works, with
  a state such as `data-state="invalid"` too. They are now `GrayText`, as
  a disabled button is.
- **A selectable tag under the mouse keeps its edge when it is disabled,
  and in high contrast mode when it is pressed.** The hover rule weighed
  more than both, so a disabled tag got the edge of one that can be
  pressed, and a pressed tag in high contrast mode got our accent edge in
  place of `Highlight`.
- **A selectable tag that is pressed and disabled can be told from one
  that is not pressed.** Both had the disabled surface, edge and text. The
  pressed one has the ring inside its edge that a pressed button has when
  it is disabled.
- **A suggestion with `aria-disabled="true"` looks disabled.** It had the
  colour of the others and their surface under the mouse, though the arrow
  keys skip it and a press chooses nothing. It has the disabled colour,
  `GrayText` in high contrast mode, and no surface under the mouse.
- **A tab, and a link or a button in `.lt-pagination`, with
  `aria-disabled="true"` gets no surface under the mouse.** They got the
  surface of one that works.
- **`<lt-term>` and `<lt-session-timeout>` no longer throw when the app
  removes the `<iframe>` they were moved into.** The term's open card was
  closed by its timer, or by the check that it is still in view, after the
  frame was gone, and the session timeout's clock went on and opened its
  dialog there, and the browser threw `InvalidStateError`. The clock now
  stops.
- **`<lt-tabs>` warns about a panel, or the heading that names it, with an
  id another element has too.** A tab then led to the other panel, or a
  panel was named after the other heading. Tabs copied with
  `cloneNode(true)` after the component had wired them also kept the ids
  it wrote on the headings. The console now says "has an id that another
  element on the page has too", as `<lt-suggestion>` does about a copied
  field.
- **`lotek takeover` says why, when it cannot read a `package.json`, and
  gives the imports under an npm alias.** It gave the text for a project
  without the package in both cases. With `"ui": "npm:@lo-tek/interfaces@1"`
  alone it lists the imports of the original as `ui/…`, and says that the
  copy of a web component imports the package by its own name. A
  `package.json` that begins with a byte order mark is read, as Node reads
  it. The project is read from the folder the copy goes to, so in a
  monorepo `--out=apps/web/src/ui` run from the root finds the app's
  `package.json`.
- **`lotek takeover` gives a project without npm a stylesheet a browser can
  load.** The copy of `suggestion`, `field`, `search`, `menu`, `fieldset`,
  `error-summary` and `session-timeout` began with
  `@import "@lo-tek/interfaces/input.css"` and the like, which a browser
  reads as a file next to the copy, and the command said that the stylesheet
  worked beside LO-TEK's own. Without npm the imports are now a comment that
  names what the copy builds on, all of it in `lotek.css`, and the command
  says to link that file and the copy's own stylesheet from where the
  server serves them. With npm they stay,
  and under an npm alias the command now names them as it names the imports
  of a web component. A package installed under another name from a
  tarball, a folder or Git, without `npm:` in the version, counts as such an
  alias, and was taken for a project without npm. A `package.json` is named
  from the working directory, as `../package.json`, and no longer with its
  whole path, and the copy's names are listed with the element apart from
  the classes, each once, and with the parts, as `app-menu__group`.
- **The snippets and live templates make every id in a recipe a place to
  fill in.** The generator now stops on an id, or an attribute that points
  to one, written in another way than `id="codename"`, which stayed in the
  template as text, and on two ids that make one live-template variable
  (`code-x` and `code_x`) or one IntelliJ keeps for itself (`END`). It
  follows an id in a list across lines or after a tab, and in `itemref`,
  `anchor` and `interestfor`, finds an id written right after the quote of
  the attribute before it, and no longer takes `data-id`,
  `data-attr:id` or a tag in a comment for an id. No recipe had any of
  these.
- **`lotek check` judges what is written out in a template, beside
  template syntax that cannot change it.** Template syntax in one value or
  text silenced every rule for the component it was in: `<div
  th:text="${name}">` in `<lt-field>` hid that the field had no control,
  and `value="{{.Email}}"` on the field, or a label written as
  `{{.Label}}`, hid a label with the wrong `for`. Now only a condition or a
  loop decides what is written out, as Go's `{{ if }}`, Jinja's `{% for %}`,
  Razor's `@if` and Thymeleaf's `th:if`, `th:unless`, `th:each` and
  `th:case` do. An include or an expression, as `th:replace`, `th:utext`,
  Go's `{{ template }}` and `{{ .Input }}`, Jinja's `{% include %}` and
  Razor's `<partial>` and `@Html.PartialAsync`, can give a part where it
  stands, but not in a paragraph, a button or a help text, and not a name
  for the tab list beside a tab panel it is in, or on. A value with
  template syntax gives only that value, and template syntax in a tag only
  the attributes it writes: `{{if .Required}} required{{end}}`,
  `{{ 'hidden' if not error }}`, `@(Model.Required ? "required" : "")` and
  `th:attr="data-required=…"` no longer hide a label with the wrong `for`,
  and `{{if .Open}} open{{end}}` or `th:classappend` on a `<dialog>` no
  longer hide that it has no name. Razor's `<component type=… />` can give
  the control. `th:field` and `asp-for` give the field its id unless one
  is written, and `asp-for` its type unless one is written, so
  `.lt-checkbox` on `<input asp-for="Newsletter">` is no longer reported,
  nor `.lt-link` on an `<a>` whose `href` the anchor tag helper writes from
  `asp-action`, `asp-page` and the like.
  A label whose `for` the template writes, as `for="{{ .ID }}"`, points at
  what only the server knows.
- **`lotek check` reports `<lt-suggestion>` without a field
  (`suggestion-without-field`), as the component does with "found no
  field".** It said nothing of a suggestion with no `<input>` and no
  `[role="combobox"]`. It is silent when the host is empty, or a script
  puts a part in later, as for a field without a control.

## 1.0.0-rc.1 (2026-12-15)

### Breaking

- **`lt.term()` and `Lt.term()` write `aria-expanded="false"` on the word
  from the start,** as `lt.term()` from `/react` already did. Safari exposes
  no state for an `aria-expanded` that only a script writes, on a page with
  a stylesheet linked in the body or with the word in a shadow root, and
  VoiceOver then said neither collapsed nor expanded on the word. The
  recipes write it too. What to do: nothing where the word comes from the
  builder function; a link written by hand gets `aria-expanded="false"`, as
  on the page.
- **`lt.toast().host`, `lt.errorSummary().host`, `lt.sessionTimeout().host`
  and `lt.connectionStatus()` from `@lo-tek/interfaces/react` give `class`,
  not `className`.** React 18 writes `className` on a custom element as the
  attribute `classname`, so `<lt-toast>` had no class until the web
  component started, and its server rendering wrote `className="lt-toast"`.
  React 18 and 19 both write `class` on a custom element as `class`. The JSX
  types of the web components take `class`. What to do: read `host.class`
  where you read `host.className`, and `class` where you read `className`
  from `lt.connectionStatus()`. A class of your own written as `className`
  beside `{...host}` must now be joined into `class`, as in
  ``class={`${host.class} app-toast`}``: on a page rendered on the server,
  React 19 writes `class` and `className` as two `class` attributes, the
  browser keeps the first, and hydration reports a mismatch. The other sets
  from `/react` keep `className`.
- **`lt.table.scroll` and `Lt.table.scroll` are gone.** The constant gave
  the class `lt-table-scroll` alone, and the box around a wide table needs
  `tabindex="0"`, a role and a name as well: without them WebKit's Tab skips
  the box, so a keyboard cannot scroll the table, and a screen reader hears
  no name. What to do: write `lt.tableScroll({ label })` or
  `Lt.tableScroll(label = …)` on the box instead. `TABLE_SCROLL_CLASS` is still
  exported from `@lo-tek/interfaces/table`, for a selector.
- **`Lt.suggestion` takes the options it shares with `Lt.field` in the
  same places,** `id`, then `help`, `error`, `warning`, `helpId`, `errorId`,
  `warningId`, `required`, `optional`, `invalid`, `disabled` and
  `describedBy`, and then its own. The order came from the TypeScript
  checker, so `Lt.suggestion("breaker", true)` set `warning` where
  `Lt.field("breaker", true)` sets `help`. The options of every builder
  function now come in the order the source declares them. What to do: a
  call with named arguments, as in Kotlin, keeps its meaning; a call from
  Java that passes the suggestion's options by position must put them in
  the new order. Compile both again: a Java class compiled against 0.51.0
  can call a method that is still there, as `Lt.suggestion(String,
  Boolean)`, and set another option without an error.
- **Every builder function that writes an id throws on an id with
  whitespace,** as `lt.tabs()` already did. `lt.field({ id: "a b",
  help: true })` gave `aria-describedby="a b-help"`, which names "a" and
  "b-help", so the help text was never read, and `lt.suggestion()`,
  `lt.popover()`, `lt.navigation()`, `lt.dialog({ titleId })`,
  `lt.sessionTimeout({ titleId })`, `lt.term()` and `lt.errorSummary()` did
  the same in `aria-controls`, `aria-labelledby` and `aria-details`. The
  field's `helpId`, `errorId` and `warningId` are checked too. They throw
  `Error`, and `Lt` in Kotlin `IllegalArgumentException`, with the same
  message for all. Whitespace is what JavaScript counts as whitespace, the
  no-break space too: HTML splits an id list only on spaces, tabs and line
  breaks, but Chromium splits on U+3000 and most of the others and gave no
  description for such an id, and the field's own list splits on all of
  it. What to do: make the id from a key without spaces, such as
  `customer-4711` rather than the customer's name, or replace the spaces
  before the call. `computeFieldAttributes`, which `<lt-field>` applies to the
  server's markup, does not throw.
- **The main entry point names each of its exports.** It passed on
  everything the web components' modules exported, and 1.0 would have
  promised all of it. Gone from `@lo-tek/interfaces`, and where they are
  now:
  - the tag constants and the selectors of the parts, as `LT_DIALOG_TAG`
    and `LT_DIALOG_PARTS`, and `toastColors` and `isToastColor`: in the
    component's own entry point, as `@lo-tek/interfaces/dialog`,
  - `selectPickers` and `isSelectPicker`: in `@lo-tek/interfaces/select`,
    and `tableSortDirections` in `@lo-tek/interfaces/table`,
  - `computeFieldAttributes` and `joinDescribedBy`: in
    `@lo-tek/interfaces/field-core`,
  - `isPopoverPlacement`: `lt.popover.isPlacement`,
  - `tabsWithState` and `termWithState`: `lt.tabs()` and `lt.term()` in
    `@lo-tek/interfaces/react` give the same, and `TabsWithStateOptions` is
    exported there.

  No longer exported at all: the class constants of the web components, as
  `POPOVER_CLASS`, `TABS_PANEL_CLASS` and `TOAST_MESSAGE_CLASS`, and
  `popoverPlacements`, `SESSION_EXTEND`, `SESSION_LOGOUT` and
  `TabsWithStateAttributes`. Write the class or the value itself, or take
  it from what the builder function returns.
- **`@lo-tek/interfaces/matrix` and `@lo-tek/interfaces/contract` are
  gone.** They were what the package's own generators read. The lightness
  and the contrast of each role are in `@lo-tek/interfaces/color-contract.json`,
  and LO-TEK's own colours in `colorTokens` and `darkColorTokens` from
  `@lo-tek/interfaces/tokens`.
- **`lt.setAttributes()` writes `"true"` and `"false"` where they are
  values,** as in `aria-expanded`, `aria-pressed` and the other ARIA states
  that take the word: `{ "aria-expanded": true }` gave `aria-expanded=""`,
  which a screen reader takes as missing, and `false` took the attribute
  away. `lt.toHtml()` already wrote the word. On an ARIA attribute that holds
  ids or text, as `aria-describedby` or `aria-label`, `false` now takes the
  attribute away in `lt.toHtml()` too, where it wrote `"false"`. A boolean
  attribute such as `disabled` is set and removed as before.
- **`lotek` with a flag first and no command is an error.** It built a
  theme. Write `lotek theme --accent=…`.
- **`shape.buttonFontWeight` in a theme recipe is now
  `typography.weights.button`,** beside the other weights, and the flag
  `--button-font-weight` of `lotek theme` is `--weights-button`. A recipe
  or a command with the old name is refused, with a message that says where
  it went. The variable `--lt-button-font-weight` keeps its name.
- **The Kotlin enums for allowed values are named after their builder
  function.** An enum had a shared name when several builder functions
  happened to allow the same values, so a value added to one of them later
  would have renamed it for all. `Size` is now `AvatarSize`, `ParagraphSize`
  and `SpinnerSize`, and `SurfaceVariant` is `CardVariant` and `TagVariant`.
  `FieldState` and `RequiredMarker` keep their names. `Lt.avatar()`,
  `Lt.paragraph()`, `Lt.spinner()`, `Lt.card()` and `Lt.tag()` take the
  new types. What to do: write the new name where your code names the
  enum, and compile the code that calls them again.
- **The Maven group is `no.sobernetics`, and the Gradle plugin id is
  `no.sobernetics.lo-tek`.** Change `io.github.markusaugust:lo-tek-…` to
  `no.sobernetics:lo-tek-…` in your build files, and
  `id("io.github.markusaugust.lo-tek")` to `id("no.sobernetics.lo-tek")`.
  Versions up to 0.51.0 stay on Maven Central under the old group. The
  Kotlin packages `no.lotek` and `no.lotek.html` are unchanged.
- **`<lt-toast>` is no longer a live region, and a screen reader reads
  each message without its close button.** The message was added to the
  region with its button in it, so VoiceOver said "Close message" after
  every message. The web component now announces the text
  of each message, from `show()` or written by the server, through a
  hidden status element of its own, `.lt-toast__status`, made with the
  first message so that React hydrates the region without a mismatch; that
  message is read a tenth of a second after it shows. A new text written
  into a message is announced too. With Datastar, send the whole message
  with `mode replace`, since `outer` and `inner` skip what is inside
  `data-ignore-morph`. `lt.toast()` and
  `Lt.toast()` no longer write `role`, `aria-live` and `aria-atomic` on
  `<lt-toast>`. Markup written by hand or kept from before must take the
  three away: a live `<lt-toast>` has each message read twice, the second
  time with the button. The component warns in the console, and `lotek
  check` reports the attributes. The messages themselves are written as
  before. A message put back after an update is no longer read again in
  Firefox. For seven seconds the text of a message is in the page twice,
  so a test that looks for a message by its text alone finds two: look for
  it in `.lt-toast__message`.
- **The session timeout's warning says the time left as it opens, from a
  description the dialog points at.** The status was filled before
  `showModal()`, and a live region that appears full has not changed:
  Firefox and VoiceOver said the warning's name and not how much time was
  left. `lt.sessionTimeout()` now gives `description`, a hidden
  `lt-session-timeout__description`, and `aria-describedby` on `dialog`
  pointing at it, with the id from the new option `descriptionId`, the
  last one, or `<titleId>-description`. `<lt-session-timeout>` fills it
  with the paragraph and the time in words when the warning opens and at
  each announcement, and an alertdialog is read with its description as the
  focus moves into it. The status is then left empty as the warning opens,
  so Chromium does not say the sentence twice, and says it from 2 minutes
  as before. It is not the status, since Firefox gives no description from
  an element with `role="status"`. A description written by hand gets an
  id and the dialog's `aria-describedby` from the web component when they
  are missing, the id `<heading id>-description` as the builder function
  derives it, so a morph does not change it. It is written again after a
  morph sent it empty. What to
  do: write `<span {...session.description}></span>` in the dialog, beside
  the status. In the browser, markup without it works as before, with the
  status said as the warning opens, and the web component says in the
  console that the part is missing. Markup from `lt.sessionTimeout()` or
  `Lt.sessionTimeout()` without it has an `aria-describedby` that points
  at an id nobody writes, and `lotek check` on the rendered page reports
  it as `id-not-found`, an error.

### Added

- **`data-theme="auto"` makes the browser's own parts follow the system.**
  On `<html>` or on an element, it sets `color-scheme` to `dark` where the
  system is dark and to `light` elsewhere, on paper too, so the scrollbars,
  the calendar of a date field and the list of a `<select>` match LO-TEK's
  colours. Before, a page that followed the system got no `color-scheme`,
  and the advice to write `color-scheme: light dark` on `<html>` beat a
  stored `data-theme` outside a layer. Inside a part with `data-theme`
  `light` or `dark`, or under the theme picker's `light` or `dark`, `auto`
  keeps that theme's scheme. Bare `:root` still
  gets nothing, since the stylesheet may be a guest on a page that is not
  its own. "Follow the system" in the theme picker sets the same, `light`
  or `dark`, where it set `light dark`, which on paper drew the browser's
  parts dark under light colours. A frame from another site that is drawn
  see-through, such as a payment field, gets a white background when its
  scheme differs from the page's; give it the scheme of its own page, such
  as `iframe.payment { color-scheme: light }`. On an element, `auto` gives
  it its own background and text colour, as `light` and `dark` do. If you
  wrote `color-scheme: light dark` on `<html>`, take it away and write
  `data-theme="auto"` instead.
- **`lotek check` reports a tag that begins inside another tag**, with the
  rule `tag-in-tag`, as when the `>` of the tag before is missing: in
  `<input class="lt-input"` followed by `<p>` on the next line, the browser
  reads `<p` as the name of an attribute of the `<input>`, and there is no
  `<p>`. HTML calls it a parse error. A tag in an attribute, as
  `render={() => <b />}` in JSX, in a template block or in a quoted value is
  not reported.
- **`lotek check` reports five faults a component cannot work with,** which
  the component only said in the console: `<lt-suggestion>` without its list
  (`suggestion-without-list`), `<lt-dialog>` without a `<dialog>` as a
  direct child (`dialog-without-dialog`), `<lt-popover>` without a panel or
  without a button (`popover-without-panel`, `popover-without-button`), and
  `<lt-session-timeout>` whose `warn-at` is not less than `expires-at`
  (`warning-after-expiry`). They are warnings, and say nothing about an
  empty host, or one whose content the template or another file decides. A
  run that passed can now fail on them.
- **`lotek check` reports the word in `<lt-term>` without
  `aria-expanded`,** with the rule `term-without-expanded`, a warning, and a
  fix that writes `aria-expanded="false"`. Safari exposes no state for an
  `aria-expanded` that only the web component writes, so VoiceOver says
  neither collapsed nor expanded on a link written by hand from before this
  version; `lt.term()`, `Lt.term()` and the recipes write it. It applies in a
  template and on a whole page, and not where the attribute is bound, as
  `th:aria-expanded` or `aria-expanded={open}`, comes from a spread such as
  `{...term.word}`, or where the link points at something that is not an
  entry, which `term-without-entry` reports. A run that passed can now fail
  on it.
- **`diagnoseMarkup`, `diagnosePage` and `diagnoseRendered` take the
  project's own manifest,** as text in the option `manifest`, as `Lotek` does
  in Kotlin. A test in a project that has taken over components was told
  that every class of its own does not exist. Without the option, the
  manifest in the package applies, as before.
- **`--lt-tooltip-pointer-events` lets the pointer through a tooltip's
  bubble.** By default the bubble and the bridge to it take the pointer, so
  the bubble can be moved into and stays, as WCAG 1.4.13 asks. With `none`,
  set on the tooltip or an element around it, a bubble that lies over what
  the pointer moves on to, and only repeats what can be seen, no longer
  catches it.

### Changed

- **A new option of a builder function comes after the ones it had,** and
  the build stops on one declared anywhere else, on a new one that is
  required, and on a released one with another type or made optional or
  required. `Lt` in Java and Kotlin takes the options by position, with the
  required ones first, so one in the middle moves those after it:
  `Lt.sessionTimeout("session-title", null, 600)`, written for 0.51.0 to set
  `expiresAt`, set `warnAt` once `descriptionId` was declared second. It is
  now the last option, and the call means what it meant, in Java and in
  Kotlin. A class compiled from Java against 0.51.0 also runs, and Kotlin
  code is compiled again, since a call that leaves out an option goes
  through a method that now takes `descriptionId` too. The top of this
  changelog says so for 1.0. The options of `lt` in TypeScript are named,
  so their order means nothing there.
- **The top of this changelog says more exactly what 1.0 promises.** The
  `--lt-*` variables it covers are those the manifest and the pages name,
  what a web component writes for its own use is left out, a closed type
  of values can get a new value in a minor version, and the anatomies are
  not covered yet.

### Fixed

- **`lotek check` and `lotek lsp` refuse a flag they do not know.**
  `lotek check --renderd` read `--renderd` as a file and said it was not
  found, and `lotek lsp` ignored every argument. Both now name the flag
  they do not know, as the other commands do. `--stdio`, which editors pass
  to a language server, is still accepted.

- **Every jar on Maven Central has the licence text, in
  `META-INF/LICENSE`:** the jar, the sources and the javadoc of
  `lo-tek-interfaces`, `lo-tek-kotlinx-html`, `lo-tek-cli` and
  `lo-tek-gradle-plugin`, and `lotek.jar` on GitHub. Until now only the POM
  named MIT, so a project that passed the jars on had to add the text
  itself. `lotek.jar` also has the licence texts and notices of the
  libraries it bundles, Chicory and the Kotlin standard library with
  JetBrains' annotations, under `META-INF/licenses/<group>/<artifact>/`.

- **`lotek check` no longer says a muted paragraph looks the same as a
  help text.** For a help text without a variant that no field points to,
  it suggests `class="lt-paragraph"` with `data-variant="muted"` and
  `data-size="small"`, and says it has the same colour and is one size
  larger: the help text is `xs`, the small paragraph `s`. A help text with
  a variant has another colour, and gets no such advice.

- **The page for the suggestion field says how a server sends text and
  code.** The web component takes a code it did not write as the code of
  the text in the field at that moment. While the user types, a server
  updates only the list. An update of the whole field writes the code,
  except an empty one while the chosen text is in the field: the web
  component then writes the choice's code again. Datastar keeps the text
  when its `value` is the one the server sent before, and idiomorph with
  `ignoreActiveValue` keeps the text of the field with focus, so the form
  can send the user's text with an old code. A server sends back the text
  and the code the request carried. With Datastar and with
  `ignoreActiveValue`, the pair can still be wrong if the user typed while
  the answer was on its way, which is not solved yet. To take a choice
  back, a server sends the field with an empty text and code through
  idiomorph, or patches it with Datastar's `mode replace`. React keeps the
  text and the code in state, sets the code from `suggestion-select` and
  empties it when the text changes, rather than writing an old
  `defaultValue` on every render.
- **The frame components do not report a missing part that a script puts in
  an empty element later.** An Astro `client:only` island, or a widget that
  loads late, leaves an empty element where its part comes, and the part
  came after the components had checked: `<lt-field>` said "found no control
  to connect", and then connected the control. An empty custom element that
  is not LO-TEK's, as `<astro-island>`, and a React Suspense boundary that
  has not been shown on a page rendered on the server now count as a place
  still to be filled, as an empty component already did. A boundary React
  renders in the browser leaves nothing in the page, so its part is still
  reported once and then connected. Any other empty element, as an icon
  font's `<i>`, does not. This holds for the message about the part a
  component cannot work without: the control in the field and the suggestion
  field, the `<dialog>` in the dialog and the session timeout, the panel and
  its button in the popover, the table in the rows, the tabs, the link in
  the term and the links in the error summary. The other messages still
  come, as those of the session timeout about the parts in its dialog.
- **`lotek check` counts a part still to come as the components do.** A
  field whose control is in an empty `<astro-island>`, or in a React
  Suspense boundary not yet shown, gave `field-without-control`, and a
  dialog, a popover and a session timeout the same, on a page and in a
  template, so a built Astro site failed the check. The check now leaves
  them alone, on the same rule as the components: an empty custom element
  whose name does not begin with `lt-`, and the comments `$?`, `$~` and
  `$!` React writes before such a boundary. An empty `<fancy-input>` in a
  field is therefore no longer reported; an icon font's empty `<i>` is.
- **`lotek check` names the session timeout's description when it is
  missing.** A page from `lt.sessionTimeout()` or `Lt.sessionTimeout()`
  without `session.description` has `aria-describedby` on the dialog
  pointing at an id that is not there, which is `id-not-found`, an error,
  as before. The message said only to write the id on some text. It now
  says to write the hidden `<span class="lt-session-timeout__description">`
  with that id in the dialog, as `session.description` gives it, and links
  to the session timeout's page.
- **`lotek check` reads `for` on a `<label>` and `popovertarget` as one
  id.** It split them on whitespace, as the lists in `aria-describedby`,
  and said that `for="a b"` points at the ids "a" and "b", which do not
  exist, while the browser labels the field with `id="a b"`. Only `for` on
  an `<output>` is a list.
- **`lotek check` says what happens to a suggestion's
  `.lt-suggestion__value` when no option has `data-value`.** It said the
  field stays empty, while the component writes the text of the chosen
  option in it, so the form gets no code. The rule,
  `value-without-field`, is still a warning.
- **A theme recipe with a corner, a border width, a weight or a line height
  that is not that CSS value is refused,** as a colour that is not a colour
  is. `"2.75 rem"`, `"heavy"`, `"tall"` and the number `4` for a corner were
  written into the theme with "every promise holds", and the button got
  square corners and a weight of 400. `lotek theme`, `lotekTheme` in
  Gradle, `buildTheme` and `checkRecipe` now name the key and say what it
  takes. Any unit, any function such as `calc()` or `var()`, and the
  keywords CSS has for a weight or a line height are taken, so a recipe the
  schema describes still builds. A corner or the border width of 0 is
  written as `0px`, since the stylesheets compute with them, and the border
  width takes no keyword such as `thin`, which is not a length there.
- **`lotek takeover` and the page about it say what the copy of a web
  component is: TypeScript, which runs once a build step has compiled it and
  resolved its imports of the package.** Without the package in
  `node_modules`, as in a Kotlin app, the command no longer lists imports
  of the original to remove, since there are none. It says that the
  stylesheet works beside LO-TEK's own and the fragment as it is.
- **The Kotlin source of `Lt` in the sources jar has no empty branches.**
  The generator wrote an `if` for every option in every part, also where
  the option adds nothing, so `Lt.sessionTimeout` had 24 empty ones and
  `Lt.toast` an `if` around an empty `if`/`else`. What the builder
  functions return is unchanged.
- **`.lt-search-row` puts the button under the field where the two do not
  fit side by side.** It never wrapped, and at 320 pixels with 200 % text
  the field stopped at its padding and the page grew wider than the
  window. A button of one word looks as before where the row fits. A
  button of several words keeps them on one line, where it used to wrap
  them even at 1280 pixels, and the field beside it is narrower.
- **Registering many `<lt-field>` elements takes time in proportion to
  their number in Chromium.** Each field read its help text's computed
  style after the field before had written an id, or `disabled`, which
  Chromium answers with a restyle of the whole page when the attribute is
  named in a `:has()`. 4000 fields took two seconds, and now take 80 ms,
  and a server update of one field in a form of 4000, which takes away the
  ids every field wrote, took three and a half and now takes a quarter.
  The fields that connect or change together now read first and write
  after, so their wiring lands a microtask later.
- **The list of a select with `data-picker="styled"` stays inside the
  window sideways.** It was as wide as its longest option, and on a phone a
  long option ran out of the window, most of it with large text. The list
  is now no wider than the window less `--lt-select-viewport-margin` on
  each side, and its options wrap. Where it fits, it looks as before.
- **In high contrast mode a disabled option in a toggle group looks
  disabled.** It looked exactly like one that can be chosen, and a
  selected disabled option like a selected one. They are now drawn in
  `GrayText`, and `Canvas` on `GrayText`, as a pressed button that is
  disabled.
- **`<lt-suggestion prefiltered>` announces no count over a closed
  list.** When the server sent the field again with other options, as a
  failed form is answered, a screen reader heard "3 matches" for a search
  nobody had made. A count is announced only over an open list, as 0.38.0
  promised. A count that changed while the list was closed takes the old
  one away, and is said when the list opens.
- **`<lt-suggestion>` warns when one of its parts has an id another
  element on the page has too.** A field copied with `cloneNode(true)`
  after the component had wired it kept the ids it wrote on the list, the
  label and the options. The copy's field pointed to the first list, and a
  screen reader named its list after the first field, without a word. The
  copy is not wired again, as a copied mark in `<lt-field>` is not.
- **The pages for the skip link and the page skeleton name Option-Tab for
  Safari.** They told the reader to press Tab to reach the skip link, and
  in Safari's default setting Tab skips links, so the check failed there.
- **The Astro tab on the page for the toast keeps the messages across
  `<ClientRouter />`.** The tab puts `<lt-toast>` in the layout, and the
  router puts the next page's body in place of the old one, so a message
  shown just before a navigation was gone. The tab now has
  `transition:persist` on it, which does nothing without the router.
- **The Datastar tab on the page for the suggestion field shows "No
  matches".** It had no `.lt-suggestion__empty`, so when the server
  answered with no options the open list was a line two pixels high, and
  nothing on the screen said why. The tab now has the message, and says
  that the server sends it with the list, with `hidden` when there are
  matches.
- **In high contrast mode an invalid field no longer looks like a valid
  one.** The state was a border colour and a surface, and the mode forces
  both to the user's colours. An invalid input, textarea, select or file
  upload now gets a thick edge at the start in the mode, and a checkbox or a
  radio button a heavier edge around it, which is not the focus ring. A
  field keeps its size, except one with its width set to `auto`, which is
  3px wider. Outside the mode nothing changes.
- **A field, a suggestion or a radio group that an anatomy marks as required
  gets `required` on its control.** The label or the legend showed the
  marker, and the control did not say it, which `lotek check` notes. An
  attribute in an anatomy can now follow an option or a setting,
  `{ "when": "required" }` for an option of the anatomy's own builder
  function and `{ "when": "legend.required" }` for a setting on a named
  node, and `renderAnatomy()`, `Anatomies.render` in Kotlin and
  `variantsOf()` read it. The anatomies are outside the 1.0 promise.
- **`lt-tabs` selects the tab of the first panel when the tabs are in
  another order than the panels,** as the page says. It selected the first
  tab, whose panel is another, so the panel shown before registration was
  swapped for another when the component was registered. Now the panel
  stays, and only the line under the tab moves from the first tab, which
  `tabs.css` marks before registration, to the selected one.
- **`lt-tabs` does not start on a disabled tab.** When the markup said
  nothing about which tab is selected, it took the tab of the first panel
  even when that tab had `aria-disabled="true"`, which the page says cannot
  be selected. It now starts on the first panel whose tab can be selected.
- **Before `lt-tabs` is registered, the first tab does not look selected
  when the server has hidden a panel that lacks the class.** `tabs.css`
  looked for `hidden` only on `.lt-tabs__panel`, so the first tab turned
  semibold and the component then selected another one. It now looks for
  `hidden` on any element with an id directly in `<lt-tabs>`, as a panel
  has, which WebKit checks as fast.
- **`<lt-field>` no longer blames a server update when a script puts
  another control in place of its own.** A control moved in from elsewhere
  on the page, after the user had typed in the field's own, gave the
  warning that a server update had replaced the control because its id
  changed. Without `name` on the two controls, nothing told the cases
  apart. The warning is no longer given for a control a field had already
  wired, or one someone has written in.
- **An open `lt-suggestion` list is not shown while its field is out of
  sight.** The list lies on top of the page and follows the field, so when
  the field was scrolled out of a box with `overflow: auto`, or the page was
  scrolled past it, the list stayed on screen over what was above the box or
  at the top of the window. It now stays open, with `aria-expanded` and what
  a screen reader is told unchanged, but is not shown until part of the field
  can be seen again. A field that is only partly cut off keeps its list.
- **An open `lt-popover` panel is not shown while its button is out of
  sight.** It had the same fault as the suggestion list: the panel stayed
  over what was above a box that scrolls, or at the top of the window when
  the page was scrolled past the button. It now stays open, with `open`,
  `aria-expanded`, the focus and what a screen reader is told unchanged and
  no `popover-toggle`, but is not shown until part of the button can be seen
  again. While the focus is in the panel, it is shown as before, so a key
  press never acts on something nobody sees.
- **A press in the card of an `lt-term` whose word is in an `lt-popover`
  panel leaves the panel and the card open.** The card was a popover of its
  own beside the panel, so the browser, or the component for a `manual`
  panel, took the press for one outside the panel and closed it, the word
  was hidden, and the card closed with it. The reader could not select the
  text of the card. When the word is in an open `auto` popover, a card the
  reader pinned or pressed in is now shown as `popover="auto"` with the word
  as its `source`, and `lt-popover` takes a card shown from a word in its
  panel as part of the panel. A card the mouse opened stays `manual`, so it
  does not close a second popover opened from the panel. In a browser whose
  `showPopover()` does not take `source`, the card is `manual` as before.
- **An `lt-dialog` closed with `close()` without a value stays closed when
  `open` is written on the host before the close is reported.** The browser
  sends `close` a task later, and a framework that wrote the same `open`
  again in between had the component open the dialog again, with no
  `dialog-toggle`. A close with a button that has a `value` was already
  kept; now any close of the dialog the component reported open is.
- **Escape in a popover opened from an `lt-popover` panel in a shadow root
  gives the focus back to the button it was opened from.** The component
  read where the focus was from the document, which answers with the shadow
  host, so the focus was left on a button in the hidden popover.
- **`lt-term` keeps the page still in a vertical writing mode.** It looked
  for what scrolls, and measured it, along the height of the page. Where the
  lines run downwards the glossary's height is its width, and a box at the
  end of what it scrolls sideways moved by the margin of an entry that went
  through the glossary when a card opened.
- **The entries left in a grid or flex glossary are not stretched while an
  `lt-term` card is open.** The list was held as tall as it was with
  `min-block-size`, and rows of `1fr`, entries that grow and
  `align-content: stretch` shared the room out among the entries that were
  left. A grid or flex list is now held with padding at its end, as much as
  the open entry took up in it, which is no room to share.
- **A glossary with an open `lt-term` card follows a patch that takes
  entries out or puts new ones in.** Its height was held as it was when the
  card opened, so the list stayed too tall when entries went, and too short
  by the open entry when entries came, until the card closed. A block list
  now moves the height it holds by as much as the patch moves the end of
  its entries.
- **`lt-tabs` registers many tabs in a time that grows with them, and not
  with their square.** It read each tab's name, which reads the style, right
  after writing the wiring for the tab before it, so the browser worked out
  the style of the page once per tab: a thousand tabs took twelve seconds in
  Chromium. It now reads every name before it writes, and they take less
  than a tenth of a second. In WebKit a thousand tabs still take about
  eighteen seconds, for another reason: the rules in `tabs.css` that show
  one panel before registration.
- **`tabs.css` no longer makes WebKit slow at every `role` written on the
  page.** The look of the first tab before registration checked for roles
  from the server with `:has()`, and WebKit checked that rule again for
  every `role` anywhere, also on a page without tabs: a thousand
  suggestions took eight seconds to register, and now take less than one.
  The roles are now read on the first tab itself.
- **The rulebook for React says to register `lt-rows` after hydration on a
  page rendered on a server,** as the pages for rows and frameworks do. It
  said that every `defineLt*()` runs at the top of the module, and
  `defineLt()` there makes React report the attributes `lt-rows` writes on
  the closed records.
- **A link to a row or a record in an `lt-table` with `data-sticky`, or to
  an element with an id deeper in a cell, brings it out from under the
  headings.** Only a link or a field that got focus was kept clear of them.
  A link to the page, such as `#LR-2079-0112`, scrolled the record to the
  top, behind the heading row.
- **The demos on the page for a form leave the error summary alone while
  the user corrects the fields,** as the page says. The HTML and the Kotlin
  app wrote it again at every check of a field, and the summary is an alert,
  so a screen reader read the whole list out each time the user left a
  field. It is now written when the form is sent, and the page no longer
  says the opposite about Datastar.
- **The script on the page for a working table chooses a range with Shift
  and Space in Firefox too.** It took Shift from the click that Space gives
  a checkbox, and Firefox gives that click no `shiftKey`, so only the one box
  was chosen. It now reads Shift from the key, in the HTML and in the Kotlin
  app.
- **Find in page opens what is around a table with `lt-rows` too.** A
  match in a closed record inside a hidden tab panel or a closed
  `<details>` opened the record, but not the panel or the `<details>`, so it
  was not seen. `lt-rows` removed the content's `hidden` during
  `beforematch`, and Chromium and WebKit then stop revealing. It now leaves
  that to the browser, as `lt-tabs` does.
- **The page of `tabs` says that `lt.tabs()` from
  `@lo-tek/interfaces/react` hides the other panels without JavaScript.**
  It said that every panel is shown then, which holds for the plain HTML and
  for `lt.tabs()` from `@lo-tek/interfaces`, but not for the React one,
  which writes `hidden` on them so that React hydrates without mismatches.
- **The line down an open record in `lt-table` stays in its first row while
  the mouse is over the opener.** An opener in the first cell fills it, and
  its surface under the mouse covered the line.
- **A long address in an error text, a help text or an error summary breaks
  onto the next line.** An error that repeated what the user typed, as
  `fixer.on.call@relaystation.example`, ran out of its box and let a page on
  a phone, or with large text, scroll sideways.
- **`<lt-field>` connects a help text only while it is shown,** as it does
  the error text and the warning. A help text hidden with `hidden`,
  `display: none` or `data-show` stayed in `aria-describedby`, and a screen
  reader read it while nobody could see it.
- **A link in `<lt-error-summary>` opens what hides the field,** as the
  browser does for a link: a closed `<details>`, a closed record in
  `lt-rows`, and anything with `hidden="until-found"`, such as a tab panel
  `<lt-tabs>` has hidden. The focus then goes to the field. Before, nothing
  happened, and the focus stayed on the link. A panel with plain `hidden`, as
  `lt.tabs()` writes it in React, gets `beforematch` too, and `lt-tabs`
  selects its tab and shows it before the focus moves. Anything else with
  plain `hidden` stays hidden, as it does for the browser.
- **Every line of a toggle-group option that wraps is in the middle,** as
  the options on one line are. At large text on a phone the lines of
  "When it changes" stood at the start.
- **The date pattern no longer tells the user to type the date as
  31/05/2079.** The browser decides the order of the day and the month, and
  Safari set to American English took that example as 5 December, without an
  error. The help text now says to type them in the order the field shows.
- **`lt-badge` has an edge in high contrast mode.** Its surface was its only
  edge, and the mode forces it to the colour of the page, so a badge was
  bold text in the sentence around it.
- **A menu opened by a Datastar signal keeps the focus through a patch.**
  With `server-controlled` and `data-attr:open`, as in the Datastar tabs of
  the popover and menu pages, a patch takes `open` from `lt-popover` and
  Datastar writes it back in the next microtask. The component closed the
  panel on the first half, and the focus went from the action to the
  button. A close for a removed `open` now waits until the update is done.
- **A long word in a heading, a card title or an alert title breaks onto the
  next line.** A compound with no space to break at, as German has, ran out
  of its box and let a page on a phone scroll sideways. It breaks only when
  it does not fit on a line of its own, so other headings look as before.
- **`lotek check`: a component of a server template in `<lt-field>` can be
  its control,** such as `<x-input />` in a `.blade.php` file, and in any
  template a tag with a colon, as `<livewire:email />` or Razor's
  `<vc:email>`. The field was told it had no control, though the server
  renders one. Any other custom element is sent as it is, and on a whole
  page an element is what it is.
- **`lotek check --css` takes a value on a cell that a style sheet reads,**
  as `.jobs td[data-align="center"]` does. `data-align="center"` in
  `<table class="lt-table jobs">` was reported as a value the table does not
  have, also when the page's own style sheet has a rule for it. Without the
  style sheets it is still reported, since a class on the table, as
  `w-full`, does not say that anything reads the cell.
- **`lotek check` and the editors read a text with many tags that never end
  in a time that grows with the text.** Each tag looked for its end through
  the rest of the text, and at each `{` that never closes for the brace that
  closes it, so 400 kB of `<div {`, `<input value={` or `<div ` took more
  than twenty seconds, and of `<div {>` eleven. Each now takes a few
  hundredths of a second.
- **`lotek check` reads a `<` in a tag as a tag only in an attribute,** as
  `render={() => <b />}` in JSX. Elsewhere in a tag the browser reads `<div`
  as the name of an attribute, and the check took it for a tag with all the
  text up to the next `>` in it: a class in it was reported twice, and
  `<div <div <div … >>>` took time with the square of the text. A tag with
  many values took the same.
- **`lotek check` leaves out a `//` comment after code in a `.jsx`, `.tsx`,
  `.astro` or `.svelte` file,** as in `const a = 1 // the <form> below`. A
  tag in it was read as markup, and gave a form inside a form. A `//` after
  a tag, a slash, an open quote or a colon on its line is still read, since
  it can be text, a regular expression or an address, and so is a `/*`
  after code.
- **`lotek check` reads the text of each `<lt-field>` and
  `<lt-session-timeout>` up to the closing tag that closes it, without what
  is in another one inside it,** as the components take their parts. A
  field whose only control is in a field inside it now gets
  `field-without-control`, as the component warns in the console; before,
  its text ran to the first `</lt-field>`, and the inner field's control
  counted for it. Thousands of fields that never close, each in the one
  before, took the square of their number, and now take a time that grows
  with them.
- **`lt-dialog` leaves the focus where it is when it makes a dialog the
  server sent open modal, and the focus is already inside it.** The error
  summary of a form answered with 422 focuses itself first, and
  `showModal()` then moved the focus to the first control in the dialog: in
  every engine when a button stood before the summary, and in Firefox also
  when the summary came first. A field the user had started typing in
  before the script arrived lost the focus the same way.
- **`lt-tabs` selects the tab of the field a form the user sent stops on.**
  The browser does not reveal a panel hidden with `hidden="until-found"` for
  its own validation, so a form with an empty `required` field in a panel
  that was not selected stopped with nothing on the screen, and only the
  console said why. The tab is now selected and the field gets the focus, as
  `lt-rows` does for a closed record. A form sent one step at a time needs
  `formnovalidate` on the button that sends a step, as the tabs page says.
- **A pinned `lt-term` card stays open when a script moves the word with
  `moveBefore()`,** as the browser keeps a popover moved that way. A list
  that was sorted or dragged closed the card as if the word had been
  removed. A removal still closes it.
- **When the server selects another tab under `server-controlled`, a focus
  in the panel it hid goes to the selected tab.** The browser dropped it on
  `<body>`, which left a keyboard or screen reader user at the top of the
  page, and in WebKit the next keys went into the hidden field. A focus
  elsewhere on the page stays where it is.
- **`lt-popover` in a shadow root gives the focus in its panel back to the
  button when `hide()`, `toggle()` or the server closes it.** It read the
  focus from the document, which answers with the shadow host, and Chromium
  left the focus on `<body>`. Escape did it already. The same when a
  dialog opened from the panel closes, which lost the focus in all three
  engines on the menu demos of the component pages.
- **`lt-tabs` selects the tab an update marks when it removes the tab the
  user chose,** also when the first markup came with `aria-selected`, as
  `lt.tabs()` from `/react` writes it, and the update is written as
  attributes, as React's commit does. It selected the first tab.
- **A component gives way, and says so, when something else keeps writing
  an attribute it writes.** Datastar's `data-attr` on `aria-invalid` or
  `aria-describedby` on a field's control, on `aria-expanded` on a
  popover's button, or `data-attr:open` on `<lt-popover>` without
  `server-controlled`, made the two write it back and forth until the page
  froze, without a word in the console. After a hundred writes of one
  attribute on one element in one task, the component stops writing it on
  that element, the other value stands, and the console says which
  attribute it was.
- **A popover or a term moved into another document of the same origin,
  an `<iframe>` or a Document Picture-in-Picture window, closes again when
  the focus leaves it, on a click outside and on Escape.** The components
  listened on the `document` and `window` of the page whose script defined
  them. The components in `frame/` now listen on, and read the focus and
  the address from, the document they are in.
- **`lt-term` leaves the click to the link when the glossary is in a
  closed section,** as an accordion, a tab that is not selected or a closed
  record. It cancelled the link, opened a card the browser could not draw,
  and said the word was expanded. Now the link opens the section and goes
  to the entry, as it does without JavaScript, and the next click shows the
  card. A rest of the mouse on the word opens nothing there.
- **A long word in a toast no longer pushes its close button out of the
  window, and a long word in an alert's message breaks.** The text of a
  toast kept the width of its longest word, such as an address at 200 %
  text on a phone, and the button went past the edge of a window the toast
  is fixed in. The alert broke a long word only in its title, and the page
  could be dragged sideways. The text beside the button, also the bare
  `<span>` a server writes, can now shrink, and breaks a word that does not
  fit.
- **Buttons, tags, labels, links, legends and the pagination look
  disabled in high contrast mode.** A button, a link styled as a button, a
  tag, a label, a link and the "Next" of the pagination with
  `aria-disabled="true"`, the legend of a disabled fieldset or with
  `aria-disabled="true"`, and the label of a disabled control before
  `<lt-field>` is registered were drawn as if they worked, since the mode
  replaces the colour that dims them. They are now in `GrayText`, as the
  browser draws a disabled button. A pressed tag that is disabled is
  `Canvas` on `GrayText`, as a pressed button, and no longer looks pressed
  and enabled.
- **The Steps page says what `aria-current="step"` gives, and the check
  holds it.** It promised what the screen reader says, which nothing
  checked. The accessibility contract now checks that the current step has
  the state current.
- **The Alert page shows both ways of showing a message later, and the
  check holds the second.** It said the element with the role had to be
  empty from the start, while the patterns take `hidden` away from a box
  that has `role="alert"` and its text. The accessibility contract now
  checks that way too: the box is read whole in Chromium and Safari, and
  nothing is read without the role.
- **VoiceOver reads the divider.** It went from the paragraph before an
  `lt-divider` to the one after without the break, since the line was a
  box 1px tall painted by its background, which VoiceOver leaves out. The
  line is now the border at the start of the block, in a box as tall as
  before, and looks the same in Chromium. Firefox on a screen above 1x and
  Safari at 1.25x or 1.5x draw it a little differently, as any 1px border,
  and nothing after it moves. A page that coloured the line with
  `background` sets `border-block-start-color` instead.
- **"When the server updates the page" says what htmx's history does.**
  Back with htmx shows a copy of the page that htmx saved, with what the
  components had written in it: a record stays open until the next update,
  and a field warns about `data-lt-written`. The page, and a row on the
  Field page, say to write `hx-history="false"` on such a page.
- **`lt-term` says when its word is in a modal dialog and the entry is
  not.** The browser makes everything outside a modal dialog inert, so the
  card opened and could not be read by a screen reader, focused or
  clicked, without a word. The component warns once in the console, and
  the Term and Dialog pages say to put the entry inside the dialog.
- **What the page arrived with no longer takes the user away from a field
  when the script comes late.** An error summary in the page took the
  focus from the field the user was typing in, and `lt-rows` scrolled the
  page back up to the record the address pointed to. Both now act only
  while nobody has acted: the focus is on `<body>`, or on a field the page
  gave it with `autofocus` and the user has not typed in, so a failed
  sign-in still moves the focus to its message. Typing is a value other
  than the page's after a key or a click: moving in the field with the
  arrow keys, and a password manager's fill, are not. The record opens
  either way, and a link the user follows still scrolls to it.
- **An error summary shown again in place of a shown one carries on where
  it was,** as with a morph. An `outerHTML` or out-of-band swap of the
  shown box, as live validation with htmx does, took the focus from the
  field the user was correcting. A hidden box replaced by a shown one is a
  new message, and takes the focus as before.
- **`<lt-dialog open>` inside something closed opens it first.** In a
  closed `<details>`, a closed record or the panel of a tab that was not
  selected, the dialog was made modal where nobody could see it, and the
  page behind it was inert. What hides it is now opened first, as a link in
  the error summary does, and opened again when the server's next round
  closes it. In something that cannot be opened, as plain `hidden`, the
  dialog stays closed and the console says so once. An open dialog hidden
  in any way closes, as a close from the server does: by an attribute, a
  rule in a stylesheet, a popover that closes, or a morph that moves it
  into a hidden wrapper. A dialog left closed opens when an element it is
  in changes `open` or `hidden`, or when the server sends `open` on the
  `<dialog>` again. Shown in another way, as by a class or by Datastar's
  `data-show`, it waits for the server's next round with `open` on the
  `<dialog>`. A dialog in a closed outer dialog closes with it, without a
  warning, and opens with it. Something that closes the `<details>` again
  each time it is opened gets one warning, and the dialog stays closed,
  rather than the two writing for ever.

## 0.51.0 (2026-12-05)

### Breaking

- **`Lotek.hover` in Kotlin takes `html` before `manifest`,** in the order
  `Lotek.complete` has. Name the argument, `manifest = text`, if you gave it
  by its place.
- **A label has 4 pixels under it, to the control.** The label touched the
  field, and the focus ring lay over its letters. Every field with a visible
  label is 4 pixels higher. Take away room you have added yourself, as a `gap`
  in an element around label and control: it now adds up. In a flex row with
  `align-items: center`, a label beside a text field or a select stands 2
  pixels higher: write `align-items: baseline`. A row that is itself the
  label, around its text and its control, is 4 pixels higher, with the text 2
  pixels above the middle: write `margin: 0` on the control. A label directly
  beside a checkbox, a radio button or a switch stays where it was, and so
  does a field in a label that starts with `lt-sr-only` text.
- **`lt-list` with `data-variant="plain"` is a grid with one column, and the
  space between its items is its `row-gap`.** It was a margin on every item
  but the first, which put the first item of a list in a grid or a row 4
  pixels above the others. `--lt-list-gap` means what it did, and
  `--lt-list-gap: 0` or `li + li { margin: 0 }` written for a grid or a row
  can go. Four things differ. Items with `display: inline-block` or `float`,
  and `columns` on the list, now give one item below the other: use `display:
  flex` or a grid on the list. A margin you set on the items, as `li + li {
  margin-block-start: 16px }` or Tailwind's `space-y-4`, is added to the space
  and gives 20 pixels where it gave 16: use `--lt-list-gap`. `li { margin: 0
  }` no longer closes the space: use `--lt-list-gap: 0`. A grid of your own
  that has a height fills it only with `grid-auto-rows: auto`. A list with
  bullets, numbers or lines is laid out as before.
- **`lt-list` styles its own items only.** A list inside an item had the
  space, the lines and the padding of the outer one. It now has the look of
  its own variant, and the browser's without a class. Put `lt-list` on an
  inner list that should have LO-TEK's.
- **`lt.list()` with `plain` or `divided`, and `lt.steps()`, write
  `role="list"`,** and so do `Lt.list()` and `Lt.steps()`. Safari gives
  VoiceOver a group and not a list when there are no visible bullets or
  numbers. Update snapshots. In markup written by hand, add it to those lists,
  and to `lt-avatar-stack` and `lt-file-upload-list`.
- **`lt.popover()` writes `popovertarget` on the button, and `popover="auto"`
  on the panel instead of `popover="manual"`.** `Lt.popover()` writes the
  same, and `/react` calls it `popoverTarget`. A test or a template that
  compares the markup must be updated. Copy both attributes if you write the
  markup by hand. Because the panel is `auto`, the browser closes it when a
  modal dialog opens, or a popover that was not opened from a button in it.
  When that dialog closes, the focus goes to the button. Put the dialog
  outside the panel: in WebKit, Escape in a dialog inside it closes both.
  Before, the panel stayed open behind the dialog, and markup with neither
  attribute still does that.
- **`lt.tabs()` and `Lt.tabs()` write an id on each link,** `file-claim-tab`,
  as `lt.tabs()` from `/react` already did. When the server put a tab before
  the one the user was on, in a page that was open, the selection stayed and
  the focus moved to the wrong tab. Update snapshots. In markup written by
  hand, give the links an id when tabs can come and go.
- **`LotekWebJar.REGISTER` in Kotlin is `dist/lotek.js`,** one file with every
  web component, and no longer `dist/register.js`, which is still in the
  WebJar. Only a test or a rule for the cache with the address in it is
  affected.

### Added

- **`dist/lotek.js`, every web component in one minified file,** as
  `dist/lotek.css` is for the stylesheets, and `@lo-tek/interfaces/lotek.js`.
  It exports `defineLt()`. A page without a build step fetched 28 files and 126
  kB compressed from `dist/register.js`, and this is one file and 28 kB. With
  one component alone, its own module is about as large. It has the functions
  you call on them too, and so has `/register`: `showToast`, `reportFailure`,
  `reportSuccess`, `extendSession` and `resetSession`.
- **`lotek check` has notes: the severity `info`,** for valid markup that is
  probably not what was meant. A note is written and does not change the exit
  code, `assertLotek` does not fail on it, and the editors show it more
  quietly. In TypeScript the type `Severity` has a third value, and a test with
  `expect(diagnosePage(html)).toEqual([])` fails on one: filter on `severity`
  to let it pass.
- **Two notes on a whole page:** an error text that shows on a field without
  `aria-invalid` (`error-without-invalid`), where a screen reader reads the
  text and does not say that the field is wrong, and a label marked required on
  a field that is not, or a legend over radio buttons that are not
  (`marker-without-required`).
- **`lotek check` writes the name of the rule at the end of each line,** as in
  `[unknown-class]`. `lotek-ignore-next` takes it, and it was only in the editor
  and in tests.
- **`lotek --version`** writes the version of the package, and `--help` and `-h`
  show the help after any command. `lotek check --help` looked for a file with
  that name, `lotek agent -h` wrote the rulebook, and `lotek lsp --help` waited
  for an editor. `lotek agent react` says that a rulebook is chosen with
  `--framework=react`, and no longer ignores the word.

- **`lt.toHtml()` writes the attributes as text**, for a server in Node, Bun
  or Deno that builds its HTML as strings: `<button ${lt.toHtml(lt.button({
  variant: "ghost" }), { name: "close", disabled })}>`. It escapes the values,
  writes `true` as the name alone, leaves out `false` and `undefined`, joins
  the classes of several sets, and gives the same text as `toHtml()` in
  Kotlin. `aria-expanded: false` is written, since it means something else
  than nothing. It throws on a name that is not an attribute, and on a
  function or an object. Also in `/react`, where the names are written as HTML
  has them.
- **`lotek check` finds an attribute that does nothing:** `data-variant` left
  on `.lt-input` from before 0.50.0, one only another class takes, such as
  `data-size="small"` on `lt-badge` (`unread-attribute`), and a value
  `data-align` does not have on a cell. Not on an element with a class of your
  own, which can be what reads it, also one from `:class`, `class:list`,
  `data-class` or a spread.
- **`lotek check` finds an attribute written twice with different values**
  (`duplicate-attribute`), since the browser drops the second. In an `.astro`
  file also a class beside `{...lt.list()}`, which Astro writes as two `class`
  attributes.
  [Frameworks](https://lo-tek.sobernetics.no/frameworks/#a-class-of-your-own-in-astro)
  says what to write.
- The manifest has `removed` on a class, `attributes` on a part of a class,
  and the part `cell` on `lt-table`. Kotlin's `ManifestClass.removed` and
  `ManifestPart.attributes` read them.
- **`lotek check` reads the HTML in TypeScript and JavaScript strings,** and
  nothing else in the file: a template literal tagged `html`, a string with
  `/* HTML */` or `// language=HTML` before it, and any other that begins with
  a tag and has an `<lt-…>` element or an `lt-` class in it. What is in `${…}`
  gives no finding. Before, a `.ts` file was read as if all of it was markup.
  A run over nothing but scripts without HTML in them fails, as one over empty
  files does.
- **`lotek lsp` does the same in a document in `typescript` or `javascript`,**
  with quick fixes, completion and hover in the strings.
- **`assertLotek` and `assertLotekRendered` take the project's own
  `manifest`,** and so does `Lotek.diagnoseRendered`. A test in a project with
  taken-over components is checked against them.
- **`hover` says what an `<lt-…>` element and its attributes are,** in `Core`,
  `Lotek` and the language server outside HTML and Handlebars. It takes
  `html`, as `complete` does, for an editor that says it itself. The
  suggestions of elements and attributes have the description too.
- **The theme builder shows a theme with reduced colour vision.** A list over
  the preview draws both frames as they look without the cones for red, green
  or blue, or with no colour at all. It is a simulation, and it changes neither
  the theme nor the recipe.
- **A toggle group with a heading that shows.** Write an `lt-fieldset` with
  its `lt-legend`, and put `lt-toggle-group` on a `<div>` around the options.
  The frame is around the options and not the heading, and help text and error
  text go in the fieldset. A group with its legend hidden is as before. In the
  manifest the anatomy of `toggleGroup` has the choice `heading`.
- **A popover opens without JavaScript.** With `popovertarget` on the button
  and `popover="auto"` on the panel, the button opens and closes it before the
  script has loaded and without it, and Escape and a press outside close it.
  The stylesheet places the panel by the button, in browsers with anchor
  positioning, and in the middle of the window in others. A panel that is open
  when the component arrives stays open.
- **`lotek check` finds a `popovertarget` that points at no element** on a
  whole page. The browser opens nothing then, without a word.
- **`lt-description-list`, the facts about one thing.** On a `<dl>`, with a
  `<div>` around each `<dt>` and its `<dd>`: a muted label and its value, in
  one column beside the labels where the list has room for it, and under them
  where it has not. `data-variant="divided"` has a line between the pairs, and
  `data-align="end"` on a `<dd>` puts the amounts of a sum under each other.
  `lt.descriptionList()` and `Lt.descriptionList()` write it, and
  `ltDescriptionListPair` in `lo-tek-kotlinx-html` writes the `<div>`.
- **`lt-menu`, the list of actions in a popover.** On the `<ul>` with
  `lt-popover`. Each action fills its row, with its text at the start.
  `lt-menu__group` on an `<li>` starts a new group with a line above it.
  `lt.popover({ menu: true })` writes the class with the panel's wiring, and
  `lt.menu()` gives it alone. Both write `role="list"`, for Safari.
  `--lt-menu-item-padding` is the room in an item, and `--lt-button-padding`
  on a table around the menu does not shrink it.
- **A small button, and one with only an icon.** `data-size="small"` is 32
  pixels high with smaller text, for a row or a toolbar. `data-icon-only` is a
  square for an icon alone, as high as a button with text in the same size,
  and on line with it. `lt.button({ size: "small", iconOnly: true })`.
- **Muted text outside a field.** `data-variant="muted"` on `lt-paragraph`,
  small with `data-size="small"`. The class can now be on a `<span>` and a
  `<time>` too, where the text is as large as what is around it. `lotek check`
  says so to a help text no field points to.
- **The main navigation of an app, `lt-navigation`.** The places are links in
  a list, written once. They are a row on a wide window, or a column at the
  side with `data-orientation="vertical"`, and behind a button on a narrow
  one. The list is the browser's own popover, so the menu opens without
  JavaScript and closes on Escape and on a click outside.
  `aria-current="page"` marks the place the user is at, and
  `aria-current="true"` the place the page is under. It folds below `48rem`,
  or below `64rem` with `data-fold="lg"`. The menu opens where there is the
  most room, so the navigation can also stand in a bar at the bottom of a
  phone. A link with `lt-button` in the list is the button it says.
  `lt.navigation({ id, label, orientation, fold })` gives the attributes of
  the `<nav>`, the button and the list, also in Kotlin.
- **A layout with the navigation at the side,** on the page skeleton pattern,
  with a demo. The links are the same on a phone, behind a button in the bar.
- **`data-surface` fills an element with a brand colour, and what is in it
  keeps its contrast.** Set it on a header, a band or a card, `<header
  data-surface="brand1">`, and write the components as usual. The values are
  `accent`, `brand1`, `brand2` and `brand3`. The links, the buttons and the
  focus ring had a contrast down to 1.05:1 on `--lt-color-brand1-fill`. Every
  colour role keeps its job inside, so a component of your own that reads the
  roles holds as well. A card, an alert, a badge, a dialog, a popover, a
  tooltip and the text fields are as usual, and so is what is in them. It
  follows the theme, yours too, also one made with an earlier version. The
  attribute can be on any component, also together with `data-theme`. See
  Brand surfaces in the documentation.
- `--lt-theme-<family>-<role>` is the value the theme gives a role, also
  inside a brand surface, where `--lt-color-<family>-<role>` has another.
- The editors complete `data-surface` and its values and say what it does, and
  `lotek check` warns about a value it does not have, with `invalid-value`.
  The manifest has a new field, `attributes`, with the attributes any element
  can have, and `Manifest.attributes` in Kotlin reads it.

### Changed

- **`lotek check` takes a class that only draws a box or a text on any
  element**, as `lt-card` on `<aside>`, `<li>`, `<form>`, `<fieldset>` and
  `<label>`, `lt-popover` on `<nav>`, and `lt-heading` on a `<legend>`. A
  class that needs what the element does, such as `lt-button`, `lt-label` and
  `lt-list`, is held to it as before. `lt-button` can be on a `<summary>`, and
  the classes of the lists on `<ul>`, `<ol>` and `<menu>`. In the manifest,
  the tag `*` is every tag not named beside it.
- **In Kotlin, `+` joins the classes of two sets.** `Lt.label() + Lt.srOnly()`
  had only `lt-sr-only`. A set whose `class` was meant to replace the first
  one's now has both.
- **A popover closes when the focus leaves it.** With Tab past the last action
  the panel stayed open over what came next. It now closes when the focus goes
  on to something outside the panel and its button, sends `popover-toggle`,
  and leaves the focus where the reader went. A popover opened from a button
  in the panel is not outside it. Focus that goes nowhere, as to another
  window or when an update replaces the action, closes nothing.
- **A button with `aria-pressed="true"` looks pressed.** It looked like one
  that is not. Secondary and ghost are filled, as a pressed tag is, danger is
  filled in its own colour, and primary gets a ring inside its edge. The size
  is the same. If you have a look of your own for it, yours still wins; look
  at whether you still need it.
- **`lt-paragraph` on a `<span>` or a `<time>` takes the size and the line
  height of the text around it.** `lotek check` refused the class there
  before.
- **`shape.buttonRadius` in a theme also sets the corners of the places in the
  navigation, and `shape.surfaceRadius` those of its open menu.** Generate
  your own theme again to get them.
- `tokens.css` is 2.1 kB larger with gzip, for the rules of the brand
  surfaces.

### Fixed

- **`<lt-field>` makes a checkbox, a file upload and a radio button red** while
  the error text shows, as `lt.field()` does. It wrote `aria-invalid` on them and
  not `data-state="invalid"`. Of several radio buttons in one field none is
  marked, since they belong in a fieldset.
- **`lotek takeover field` and `lotek takeover dialog` said that the copy needs
  a package** whose name was a piece of text from a comment.
- **`lotek check`: `for=""` and `id=""` gave a field a name.** An empty id is no
  id, and the field is now reported without one.
- **`lotek check` in a `.cshtml` file: a flag such as
  `data-optional="@Model.Optional"` is always on,** since a Razor view writes an
  attribute that begins with `data-` also when it is `false` or `null`. Nothing
  said so. A `.razor` component leaves it out, and is not reported.
- **`lotek check`: an expression in a tag is one attribute,** such as
  `@Html.Raw("data-required=\"symbol\"")` in Razor, which was a value that does
  not exist. In Blade, the `>` in `@if($errors->has('a'))` ended the tag, and
  what came after it in the tag was not checked.
- **`lotek check` and the language server read `.jsx`, `.tsx`, `.astro`,
  `.vue` and `.svelte` in their own language.** `useState<Form>()` or a
  component `<Form>` beside a `<form>` was "a form inside another form",
  `<button />` held what came after it, `ref` and `key` were unknown
  attributes, `htmlFor` was not seen, and a component, `{children}` or a
  `<slot>` in `<lt-field>` could not be its control. A correct React app never
  got exit code 0. In a `.vue` file the markup is what stands in its
  `<template>`, where a button without a name was never found. Astro's
  frontmatter is not markup, and neither is a comment in a script that begins
  its line.
- **`lotek check`: a `<dialog>` with a heading can have its `<lt-dialog>` in
  another file,** and is only told that it has no name on a whole page, or
  when it has no heading either.
- **`lotek check`: a text named in `described-by` on `<lt-field>` is wired**,
  and was reported as not.
- **`lotek check`: options with `data-value` need no hidden field when the
  field has no `name`.** Then the form sends nothing, and the app takes the
  code from `suggestion-select`.
- **One address that answers 404, or one missing file, no longer hides what
  `lotek check` found in the others.** The exit code is 1 as before.
- **Template syntax where an attribute would be can give any attribute.** `<a
  class="lt-link" ${attributes}>` was told to write `href`, and an `<input>`
  to write `type`, also with `{{ .Attributes }}` and an attribute inside a
  condition.
- **An `<lt-error-summary>` with only template syntax in it** is no longer
  told that it has no heading with an id.
- **Showing and hiding many elements is quicker in WebKit,** also on a page
  without tabs. A rule for tabs that are not registered yet made it go
  through the document for each element whose `hidden` changed. Forty rows
  hidden in a table of 400 take 17 ms where they took 33.
- **Date and time fields are as high as the others.** They were 44 pixels in
  Chromium and 46 in WebKit, where a text field and a select are 42. `month`
  and `week` in Chromium too. `--lt-input-padding` now also makes a date lower
  than 40 pixels.
- **A button with `popovertarget` in `<lt-popover>` does something.** The
  component and the browser both acted on the press, and the panel was closed
  after one press and after two.
- **The focus is not lost after a dialog opened from a menu that was closed
  under it.** The browser gave it back to the action in the closed panel,
  which is not shown. The button gets it.
- **The component hears it when WebKit closes a `popover="auto"` panel under a
  modal dialog.** WebKit sends no `toggle` event then, and the button still
  said that the panel was open.
- **What is chosen can be read in high contrast.** A pressed tag, the current
  page, the chosen option in a toggle group and the highlighted suggestion
  were the page's colour on the page's colour in Chromium and Edge, since the
  browser paints a plate behind all text.
- **The text in a popover or a tooltip in an amount's cell wraps.** It
  inherited the cell's `white-space: nowrap`, and ran out of the panel.

## 0.50.0 (2026-12-03)

### Breaking

- **The types of the theme have one set of names, the same in TypeScript
  and Kotlin.** Each is declared once, and exported from
  `@lo-tek/interfaces/diagnostics`, where `Core` answers with them, as well
  as from `@lo-tek/interfaces/theme` or `@lo-tek/interfaces/theme-check`.
  Rename them in TypeScript; the fields are the same. Kotlin had these
  names already.

  | Before | Now |
  | --- | --- |
  | `CoreTheme` (`./diagnostics`), `Theme` (`./theme`) | `Theme` |
  | `Brand` | `ThemeBrand` |
  | `BrandFill` | `ThemeBrandFill` |
  | `Palettes` | `ThemePalettes` |
  | `Palette` | `ThemePalette` |
  | `PaletteColor` | `ThemePaletteColor` |
  | `Violation` | `ThemeViolation` |
  | `CoreThemeReport` (`./diagnostics`), `ThemeReport` (`./theme-check`) | `ThemeReport` |
  | `CoreThemeReport["verdict"]` | `ThemeVerdict` |

  `RecipeProblem`, `RecipeValue`, `ThemeProblem` and `Edit` are now
  exported from `./diagnostics` too.
- **A flag of `lotek theme` is its key in the recipe, written with
  hyphens.** Three flags change name:

  | Before | Now | The key |
  | --- | --- | --- |
  | `--font` | `--font-family` | `typography.fontFamily` |
  | `--button-border` | `--button-border-width` | `shape.buttonBorderWidth` |
  | `--button-weight` | `--button-font-weight` | `shape.buttonFontWeight` |

  The old names stop the run as unknown flags. The command takes its flags
  from the keys the core knows, so a key that holds one value gets its flag
  by the same rule. The weights and the line heights are still set only
  from a file.
- **`lotek takeover --overwrite` takes no value.** Write `--overwrite`
  where you wrote `--overwrite=yes`. A flag that is on or off is written
  without a value, like `--rendered` on `lotek check`, and one with a value
  is refused, so `--overwrite=no` cannot overwrite.
- **`@lo-tek/interfaces/host-element`, `/shared` and `/default-texts` are
  gone from `exports`, and a copy from `lotek takeover` has its own
  support files.** What the web components are built on, what the builder
  functions share and the texts the web components write into the page are
  internal. The command writes `lotek-host-element.ts`, `lotek-shared.ts`
  and `lotek-default-texts.ts`, those the copy uses, once into the folder in
  `--out`, next to the copies, which import them as
  `../lotek-host-element.js` and so on. The prefix keeps them apart from
  the project's own files in that folder. The copies in one folder share
  them, and one that differs is replaced only with `--overwrite`, which
  keeps the old one as `lotek-shared.ts.old`. A copy taken over earlier
  imports `@lo-tek/interfaces/shared` or `/host-element`, which no longer
  resolve: take it over again with `--overwrite`. A fix in a support file
  reaches a copy only when it is taken over again. The copy has its own
  `lotek-host-element.ts`, so it does not share with the package's
  components the memory of who wrote an attribute: a node moved between a
  copy and a component from the package does not bring it along. What a
  set of attributes manages is read across them, so `lt.setAttributes` and
  `/react` clean up after a copy's sets as after the package's.
- **The main entry no longer gives the helpers in `shared.ts`,** such as
  `attributes`, `createGuard`, `idOrFallback`, `managedNames` and
  `warnOnce`. It gives what the documentation names: the types
  `FieldState`, `NonDefaultFieldState` and `RequiredMarker`, and
  `createFieldId`. To translate a text, use the element's attribute, as
  `close-label` on `lt-toast`, not `DEFAULT_TEXTS`.
- **`lt.switch` is `lt.switchControl`, the name the function already had
  as an import.** One function had two names, since `switch` is a reserved
  word in JavaScript and cannot be imported by its name. Write
  `lt.switchControl()` and `lt.switchControl.row`, and in Kotlin
  `Lt.switchControl()` and `Lt.switchControl.row` for `` Lt.`switch`() ``
  and `Lt.switch.row`, and `Lt.SwitchControlClasses` for the type
  `Lt.SwitchClasses`. The builder is `switchControl` in the manifest too,
  in `builders` and in the anatomy. The classes are the same, `lt-switch`
  and `lt-switch-row`, and so is the entry point, `@lo-tek/interfaces/switch`.
- **`ThemeInput` is `ThemeRecipe`,** the word the documentation, the schema
  and `checkRecipe` use for what `buildTheme` takes. Rename the type where
  you name it; the keys are the same.
- **`CoreStyles` is `StylesReport`,** named after what it is, as
  `ThemeReport` is: what `inspectStyles` found in a style sheet. Each of its
  `attributes` has a type of its own, `StylesAttribute`. Both are exported
  from `@lo-tek/interfaces/diagnostics`. Rename the type where you name it;
  the fields are the same.
- **Every type of the manifest is named with `Manifest` in front, and is
  exported from `@lo-tek/interfaces/diagnostics`** next to `Manifest`.
  None of them was exported before, so only code that reached into the
  package's files names them; rename there: `Element` is `ManifestElement`,
  `Attribute` is `ManifestAttribute`, `Builder` is `ManifestBuilder`,
  `Anatomy` is `ManifestAnatomy`, and so on for `Part`, `Name`, `Tag`,
  `Table`, `Tables`, `TableAttributes`, `CssText`, `DefaultText`,
  `ElementEvent`, `BuilderOptionType`, `BuilderReturns` and the
  `Anatomy…` types. `ManifestClass`, `ManifestClassAttribute` and
  `ManifestTokens` keep their names. The schema and its `$defs` are
  unchanged.
- **Kotlin's manifest model has the names TypeScript has, with `Manifest`
  in front.** Rename where you name a type from `Lotek.manifest`:

  | Before | Now |
  | --- | --- |
  | `Name`, `DefaultText`, `CssText`, `Part`, `ElementEvent`, `Builder` | `ManifestName`, `ManifestDefaultText`, `ManifestCssText`, `ManifestPart`, `ManifestElementEvent`, `ManifestBuilder` |
  | `ElementAttribute`, `ClassTag`, `ClassAttribute` | `ManifestAttribute`, `ManifestTag`, `ManifestClassAttribute` |
  | `OptionType`, `Returns` | `ManifestBuilderOptionType`, `ManifestBuilderReturns` |
  | `Anatomy`, `AnatomyNode`, `AnatomyHole`, `AnatomyChoice`, `AnatomyChild`, `AnatomyOption`, `AnatomyHoleDeclaration`, `AnatomyForbidden` | the same with `Manifest` in front |
  | the types Kotlin alone has: `AttributeType`, `PartContent`, `BuilderPart`, `BuilderOption`, `Rulebooks`, `RulebookDependency`, `AnatomyRepeat`, `AnatomyOnly`, `AnatomyAttribute`, `HoleContent`, `HoleKind` | the same with `Manifest` in front |

  The types nested in them, such as `ManifestBuilderReturns.Group`, keep
  their names. `Manifest`, `ManifestElement`, `ManifestClass`,
  `ManifestTokens` and `ManifestColors` are unchanged.
- **The types of `@lo-tek/interfaces/react-jsx` are exported, with `Lt` in
  front:** `LtFlag`, `LtHostAttributes` and `LtServerControlled`. They had
  no export, so nothing to rename for code that only writes JSX.

- **A date or time field gets its icon from `type`, and `data-variant` on
  `.lt-input` is gone.** `<input class="lt-input" type="date">` written by
  hand now has the calendar icon without anything else, and a field that
  looks like a date field always opens the browser's picker. Two fields
  change look:
  - A `type="date"`, `"time"` or `"datetime-local"` field written without
    `data-variant`, which kept the browser's own button, now has LO-TEK's
    icon like the others.
  - A field with `data-variant="date"` and another `type`, such as a
    `type="text"` field for a date picker of your own, loses the icon. The
    icon opened nothing there; give such a field an icon of your own.

  `data-variant` is no longer read on `.lt-input` and can be removed.
  `lt.input()` no longer returns it, and the type `TypeWithIcon` is gone.

- **The table draws the lines between its cells.** `lt-table` is
  `border-collapse: separate` instead of `collapse`, so a line stays with a
  heading that stays in view. No row moves more than a pixel. Vertical borders
  you have drawn on the cells yourself become double: draw them on one side.
  A border on a `<tr>` or a `<tbody>` is no longer drawn, since only cells have
  borders in this model: put it on the cells of the row.
- **The table's styles do not reach a table in one of its cells.** They go by
  child combinators. A plain `<table>` in a cell lost its own look before, and
  now keeps it. If you relied on the styles coming along, put `lt-table` on
  the inner table.
- **`.lt-table-scroll` scrolls sideways only.** If you have given it a height
  of its own, add `data-axis="both"`, or the rows below the edge are cut off.
  The height is then `--lt-table-scroll-height`, 80 % of the window.
- **A table looks slightly different.** The row heading has the weight of the
  column heading, 600, where it had the browser's 700. There is a line over
  the sums in `<tfoot>`, which are 600 too, and between groups of rows in
  several `<tbody>`, and one strong line under two rows of headings. A heading
  with `scope="rowgroup"` alone in its row has a surface. The column headings stand at the
  bottom of their row. In `.lt-table-scroll` a `td` with `data-align="end"`
  keeps its amount on one line; set `white-space: normal` on a cell with prose
  in it.

### Added

- **Every type an entry point is written with can be imported from that
  entry point.** `FieldState`, `NonDefaultFieldState` and `RequiredMarker`
  from the entries of the field components and `./field-core`,
  `PopoverPlacement` from `./popover`, `Family`, `MatrixToken` and `Role`
  from `./tokens`, `Role` from `./matrix`, `RoleSpec`, the lightness and
  chroma of a role, from `./contract`, and the manifest's types from
  `./anatomy` as from `./diagnostics`. The package's build holds every
  entry point to this.
- **`Lotek.checkTheme(css)` in Kotlin**, which TypeScript had: only the
  problems of `Lotek.inspectTheme(css)`, a list that is empty when every
  promise holds.
- **`Lotek.inspectStyles(css)` in Kotlin**, which TypeScript had: the
  classes, the attributes and their values, and the imports a style sheet
  has, read with the core's CSS reader. The answer is a `StylesReport`, with
  the same name and fields as in TypeScript, except that the class of a
  `StylesAttribute` is `className`, since `class` is a word Kotlin keeps
  for itself.
- **A table can keep its headings in view.** `data-sticky`, or
  `lt.table({ sticky: true })`, holds the heading row and the row headings
  while the rest scrolls. A long and wide table goes in a container with
  `data-axis="both"`. A link that gets focus is scrolled out from behind the
  headings, and in a small window they let go.
- **Rows in a table can open,** with anything in them, another table included.
  One `<tbody>` is one record. The opener is a `<details>` with
  `lt-table__opener` in a cell of its first row, and what opens is in
  `lt-table__content` in the next. It works without JavaScript.
- **`<lt-rows>`**, optional, around such a table. The records the reader has
  opened stay open, with the focus, when the server writes the table again.
  Find in page, a link, and a form that stops on a field open the record they
  need, and there are `openAll()` and `closeAll()`. It is registered with
  `defineLtRows()` from `@lo-tek/interfaces/rows`, and with `defineLt()`. In
  Kotlin it is `ltRows`, and `ltTableOpener` writes the opener in a cell.
- **Rows can be chosen.** `lt-table__select` is a label that fills a cell with
  the checkbox in it. The row takes a colour when the box is ticked, with no
  script.
- **`data-density="compact"` on the table**, or
  `lt.table({ density: "compact" })`, for more rows on the screen. It applies
  to one table, where `--lt-table-cell-padding` also reaches the tables in
  its cells.
- **`lt.tableScroll({ label, axis })`** writes the container around a wide
  table: the class, the region, its name and `tabindex`. `axis: "both"` gives
  it a height of its own, `--lt-table-scroll-height`.
- **`--lt-connection-status-top`**, the distance from the top of the window
  to the bar of `<lt-connection-status>`. An app with a header that stays in
  view can put the bar under it. The default is `0`, as before.
- **A recipe for a dialog with a field,** on the dialog page. With the
  footer of the other recipes, Enter in the field pressed "Keep", and what
  was typed was lost.

### Fixed

- **A page in the dark theme is printed in the light one.** A browser leaves
  the backgrounds out on paper and keeps the colour of the text, so the page
  came out pale grey on white. The dark values now apply on the screen only,
  in `tokens.css` and in what `lotek theme` writes. Generate your own theme
  again to get it, and put `screen` in the media query of dark rules you have
  written yourself.
- **Hidden text in a table that scrolls no longer widens the page.** The
  header of a column of buttons is often `.lt-sr-only`, which is placed
  against the nearest positioned box. `.lt-table-scroll` was not one, so the
  whole page could be dragged sideways. The same goes for hidden text in a
  long `.lt-dialog__body`, which made the dialog scroll past its own button
  row. Both are now `position: relative`, and something of your own that is
  `position: absolute` in them is placed against them.
- **A long table on paper has its headings on every sheet,** also over the
  columns that can be sorted, which Chromium left out of all but the first. A
  row is not split between two sheets, and what was outside the container that
  scrolls is printed.
- **The focus ring of a field in a dialog is whole.** The body clips what
  sticks out of it, and the ring lost its sides. The body now reaches a
  little further out with a margin and a padding of 6 pixels, and nothing in
  it moves. If you have set a `padding` of your own on `.lt-dialog__body`,
  set `margin: 0` with it.
- **A popover with more than the window holds scrolls in itself.** What was
  below the edge of the window could not be reached.
- **A closed accordion inside an open one shows the closed arrow,** and one
  inside a `ghost` keeps its own spacing. The rules now reach only a panel's
  own summary and content, so a plain `<details>` inside an accordion gets
  the browser's look rather than half of ours.
- **An avatar beside a long text keeps its shape.** It was squeezed to an
  oval in a flex row.
- **A toggle group that wraps has lines between its rows, and every row
  reaches the frame.** A group stretched wider than its options, as in a
  card, now fills it with the options, where the rest of the frame stood
  empty. A group with room on one row looks as before.
- **A label stands at the middle of a checkbox or a radio button larger than
  the line.** Set `--lt-checkbox-size` or `--lt-radio-size` on the row or
  further out, and remove an `align-items: center` you have set on the row
  for this: the two add up. At the default size an `lt-label` does not move.
- **A long option in `lt-select` no longer widens the page in WebKit** when
  the field is inside a flex or grid item.
- **The page for `<lt-connection-status>` says how to open a Datastar
  stream so that it comes back.** Datastar takes a stream the server closed
  in order, as on a deploy, as finished. The page stopped updating, and the
  bar said nothing. If you followed the recipe, add
  `{retry: 'always', retryMaxCount: Infinity}` to the `@get()` that opens
  your stream, and copy the new `data-on:datastar-fetch__document` with it.
  With the old one a stream the server refuses, as with a 401, was shown as
  a lost connection.
- **`lotek check` reports `lt-progress` without a name,** which the page has
  always asked for.
- **The form pattern does not lose a press on the submit button.** The press
  leaves the last field, and the error message it brought moved the button
  away before the release. A press on a button in the form no longer takes
  focus from the field. If you have copied the pattern, add the three lines
  from "When to validate" on the page.

## 0.49.0 (2026-12-01)

### Breaking

- **`ownership()` in `@lo-tek/interfaces/host-element` takes the host it
  belongs to**, as `ownership(this)`. What the components wrote is
  remembered per node for the page, and a memory reads another host's notes
  as its own. A copy from `lotek takeover` that calls `ownership()` passes
  `this`.
- **Each row of `brands` has two more fields, `summary` and `reasons`.**
  They are required in `Brand` in TypeScript and in `ThemeBrand` in Kotlin,
  where they come after `dark`. Code that only reads a theme is unaffected.
  Code that builds a row by hand must add them.
- **`Core` has four new operations for a recipe, `checkRecipe`,
  `recipeValues`, `recipeBrands` and `suggestPalettes`.** Code that
  implements `Core` itself must add them.
- **`Core` has two more operations, `complete` and `hover`.** Code that
  implements `Core` itself must add them.
- **The report of `inspectTheme` has two more fields, `others` and
  `verdict`.** They are required in `ThemeReport` in TypeScript and Kotlin.
  Code that only reads a report is unaffected.
- **The manifest is `schemaVersion` 2.** It has two things version 1 did
  not: `rulebooks`, and `stableId` on the options of a builder function.
  Nothing was taken away, and the core, `lotek check`, the language server
  and the Kotlin reader of this version read both 1 and 2, so a fragment
  `lotek takeover` wrote earlier still works. A reader from 0.48.0 or
  earlier refuses version 2: update LO-TEK for VS Code and LO-TEK for
  IntelliJ together with the package, or the editor stops checking with
  "The manifest has schemaVersion 2". `schemaVersion` in the type
  `Manifest` is `1 | 2`, and `Manifest.SCHEMA_VERSION` in Kotlin is 2.
- **`@lo-tek/interfaces/color` is gone.** It was a second implementation of
  the colour arithmetic the core does, and the two could drift apart.
  `parseHex`, `toHex`, `rgbToOklch`, `oklchToRgb` and `contrastRatio` have
  no replacement in the package. The core computes the colours in
  `buildTheme`, and `checkTheme` from `@lo-tek/interfaces/theme-check`
  takes a style sheet and says where it breaks the contract.

### Added

- **`data-variant="ghost"` on the accordion**, for one panel inside
  something else, such as a card or a form: no border and no surface of its
  own, and less room at the sides, the same for the summary and the
  content, so they line up. `accordion({ variant: "ghost" })` writes it.
- **`lotek check` reports a field's label outside `<lt-field>` or further
  in without `lt-label`**, as `label-without-class`. `label.css` gives the
  look before registration only to the first `<label>` directly in the
  field, so such a label grows when the script arrives.
- **`lotek check` reports `<lt-field disabled>` whose control is not
  disabled in the markup**, as `disabled-not-on-control`. The component
  writes `disabled` on the control when it is registered, so until the
  script has run the field can be used. A control whose `disabled` the
  template binds or spreads, or that is in a disabled `<fieldset>`, is not
  reported, and neither is a field whose `disabled` the template binds,
  spreads or writes with template syntax in the tag.
- **A warning in a field.** `lt.field({ id, warning: true })` gives a new
  part, `field.warning`, with the id `<id>-warning`, and names that id in
  `aria-describedby` after the help text and the error text. It writes no
  `aria-invalid`. `warningId` gives the warning another id. `Lt.field()`
  in Kotlin has the same two options, and `lt.suggestion()` and
  `Lt.suggestion()` take them too, since they take what a field takes.
  `<lt-field>` has the part `warning`, and the manifest lists it.
- **`hearStyleTaken()` in `@lo-tek/interfaces/host-element`**, which a
  component calls after it has written inline style on an element it
  watches, so that WebKit reports it when the attribute is taken off.
- **The generator suggests colours to go with an accent.**
  `suggestPalettes(recipe)` from `@lo-tek/interfaces/theme`, and
  `Lotek.suggestPalettes` in Kotlin, give five palettes, Near, Opposite,
  Three ways, One hue and Quiet, each with a colour for `visited`, `brand1` to
  `brand3` and `neutral`. A colour is the fill the theme gets in the light
  theme, the status families are never suggested, and a family the recipe
  has set stands as it is. The theme builder has a button for each palette
  under the accent, which fills the families that are not set, and "Start
  again" stands by the preview and can be undone. See
  [Colours to go with the accent](https://lo-tek.sobernetics.no/your-own-theme/#colours-to-go-with-the-accent).
- **An editor can ask the core what to suggest.** `complete(text, offset,
  html)` on the core from `loadCore()`, and `Lotek.complete` in Kotlin, give
  the classes inside a class attribute, the values of an attribute, and the
  `<lt-…>` elements with their attributes. `hover(text, offset)` gives what
  there is to say about a class, as Markdown. They are what the language
  server answers with, and the types `Suggestion`, `SuggestionKind` and
  `Hover` are exported from `@lo-tek/interfaces/diagnostics`.
- **The theme says in words what became of a brand colour.** `summary` is
  the first line `lotek theme` writes about the colour, and `reasons` the
  sentences under it. They are written by the core, so the command line, the
  theme builder, TypeScript and Kotlin give the same text, and a host shows
  it rather than composing its own from the numbers.
- **`checkRecipe` says everything that is wrong with a recipe at once.**
  `buildTheme` refuses with one sentence. `checkRecipe` answers with a list
  of problems, each with the `path` of its key as segments, a `kind`
  (`unknown`, `refused`, `empty` or `notARecipe`) and the `message`, and with
  an empty list exactly when `buildTheme` takes the recipe. It is
  `checkRecipe` from `@lo-tek/interfaces/theme`, `Lotek.checkRecipe` in
  Kotlin, and on the `Core` that `loadCore` gives.

- **`recipeValues` says what a recipe gives, as the core reads it.** Each
  key that has a value, with its `path` as segments and the value as `text`.
  A form over the recipe is filled from it, and so cannot disagree with the
  generator about what counts as given. `recipeValues` from
  `@lo-tek/interfaces/theme`, `Lotek.recipeValues` in Kotlin, and on `Core`.

- **`recipeBrands` says what became of each colour the core takes,**
  whatever else in the recipe is wrong: the rows `buildTheme` gives as
  `brands`, as they would be without the values the core refuses.
  `recipeBrands` from `@lo-tek/interfaces/theme`, `Lotek.recipeBrands` in
  Kotlin, and on `Core`.
- **`inspectTheme` gives the verdict `lotek check-theme` gives.** `verdict`
  has a `kind`, `kept`, `broken` or `withoutColours`, and the sentence the
  command writes for one file. `others` counts the tokens the file sets that
  have no contrast promise, which is what tells a theme of only font and
  shape from a file with no theme in it.
- **The schema of a theme recipe says what a key is when it is left out.**
  Each key with one value in LO-TEK has it as `default`, which an editor
  writes when the key is completed: the weights, the line heights, the
  corner of a button and of a field, and the border of the button. Every
  description ends with what holds when the key is left out, `Left out, it
  is 700.`, and the three keys without one value say what holds instead.
  The schema is now generated from one description of the keys, which the
  theme builder reads too.

- **The manifest says which rulebook a project gets.** `rulebooks` has the
  dependencies in `package.json` that decide the environment, in the order
  they are read, and the other names `--framework` takes. `lotek agent`
  reads them from the manifest of the package it found and has no list of
  its own. `Manifest.rulebooks` in Kotlin.
- **The manifest says which options are ids.** An option of a builder
  function that names an element, such as `id`, `titleId` and `keys`, has
  `stableId: true`: its value must be the same on every render.
  `BuilderOption.stableId` in Kotlin. LO-TEK for IntelliJ warns about a
  random id from it rather than from a list of its own.
- **Every type the builder functions are written with can be imported.**
  `DialogColor` was the type of `color` in `DialogOptions`, and the package
  did not export it. It does now, and so does every other named type that
  an export of the main entry point or of `@lo-tek/interfaces/react` is
  written with: the types of the values a `data-*` attribute can carry,
  such as `NonDefaultCardVariant` and `TypeWithIcon`, `Family`, `Role` and
  `MatrixToken` behind the token names, and `Lt`, `TabsOptions` and the
  types `ReactLt` is built from in `/react`. A check in the build follows
  the types from the two entry points and holds the rule from here on.

### Changed

- **A warning in `<lt-field>` no longer makes the field invalid.** An
  error text with `data-variant="warning"` counted as the field's error
  text: when it showed, the control got `aria-invalid="true"` and the
  colour of an invalid field. The component now tells the two apart by
  the variant. A visible warning is given an id and named in
  `aria-describedby`, and only an error text of another variant, or the
  server's own `aria-invalid`, makes the field invalid. A field can have
  one of each. `lotek check` follows: a field with an error text and a
  warning is no longer reported as having the part "error" twice, and a
  warning that nothing points at is told to use `<lt-field>` or
  `warning: true`.
- **`lotek check` accepts `="true"` on a boolean attribute of a
  web component and on a flag of a class,** and so do the editors, which
  run the same check. Astro writes `optional` and `optional={true}` on
  `<lt-field>` as `optional="true"`, and `data-optional={true}` on a
  label as `data-optional="true"`. Both turn it on, as meant, and the
  check warned about them. Only `true` in lowercase is accepted.
  `="false"` still gives the warning, since it turns it on too, and so
  does `="True"`, which is how a template in Python prints a boolean it
  writes as text. The Astro section of the frameworks page and the
  rulebook for Astro say how to write an attribute that can be off.
- **A message in `<lt-toast>` ends with `dismiss()`, `clear()` or its
  timer, not with `remove()` on the element.** The component puts back a
  message of its own that is taken out of the region, so that an update
  from the server does not lose it, and it cannot tell an update from the
  app's own `remove()`.

- **`lotek check` finds the manifest the way the editor does.** Each file
  is checked against the nearest manifest from its folder upwards to the
  working directory, `build/lotek/manifest.json` before the installed
  package, so a page in `apps/web` of a monorepo is checked against what
  `apps/web` has, and a manifest the Gradle plugin built is read without a
  flag. Before, one run read one manifest, the package of the command
  itself, which is still what applies when the search finds nothing.
  `--manifest` fragments are added to whichever one was found. When that
  is another manifest than the package's own, the command names it on
  standard error,
  `Checked against build/lotek/manifest.json.`
- **In `:class` the classes come once a name is begun.** A bound class
  attribute holds an expression, so `complete` and the language server
  suggest only the classes that begin with what is written, as `:class="['lt-b` gives
  `lt-button`, and nothing before that. In `class="…"` every class is
  suggested as before.
- **`lotekCheck` in the Gradle plugin runs `lotekManifest` first,** so the
  manifest the check reads is the one the project has now, and not one an
  earlier build left.
- **`lotek agent` lists the other names from the manifest** when it refuses
  a framework: `Or vue, svelte, solid, solid-js, lit, vite for "bundles".`

- **A colour that is not valid says what a colour is.** The refusal ends
  with `Colours are written as hexadecimal values, for example #7c3aed.`
  from every host. `lotek theme` added that line itself, after any refusal
  that did not begin with "The value of", so an empty recipe got it too.
- **`lotek theme` says of a recipe file what the core says.** A file that
  is valid JSON and not an object is refused with the core's sentence, after
  the name of the file, where the command line had one of its own. The
  output for a key the recipe does not have is unchanged.
- **A recipe whose blocks give nothing, and that has no colour, is empty.**
  `{"typography": {"fontFamily": ""}}` and `{"shape": {}}` beside nothing
  else built a file with an empty layer. They are refused as an empty theme,
  as `{}` is. With a colour beside them the theme is as before.
- **A recipe that is not an object is refused as that.** A text was refused
  for unknown keys `0, 1, 2, 3`, and `null` as an empty theme. Both are now
  `The recipe is not an object. …`, from every host: Kotlin no longer has a
  sentence of its own for it.
- **A block that is not an object is refused at the block.**
  `"typography": "Inter"` was refused for the unknown key `typography.0`,
  and `"shape": 5` was passed over in silence.
- **A value that is `true`, a list or an object is refused.** `true` was
  written into the CSS as `true`. In a block, `null` and `false` are now not
  given, as they are for a colour, where `null` was written as `null`.

### Fixed

- **A radio button and a toggle-group option show their focus ring in
  Safari after an arrow key.** Safari stopped matching `:focus-visible` when
  an arrow key moved the selection, so the button that had focus had no
  ring (confirmed in Safari on macOS). In WebKit only, the ring is now also
  drawn on `:focus`: Safari gives a radio button no focus on a mouse click.
  Chromium and Firefox are unchanged.
- **The tooltip's bubble stands centred over its trigger also when the
  wrapper is wider than the trigger,** as in a flex column that stretches
  its items. It was centred over the wrapper, beside the trigger and out of
  reach of the pointer. Where the browser has anchor positioning, the bubble
  and its bridge are now placed against the trigger.
- **The tooltip's bubble keeps inside the window.** At a side edge it is
  moved in, and where there is no room above, as at the top of the window
  or in its top corners, it goes below the trigger, with the bridge over the
  gap on that side. It is no longer cut off by `overflow: hidden` or a
  scrolling box around the trigger. This is in left-to-right text: in
  right-to-left text, and in a browser without anchor positioning (older
  than Chromium 131, Safari 26 or Firefox 147), it stays centred above the
  trigger, as Firefox placed a right-to-left bubble on the wrong side.
- **A tab or a field's control moved into another `<lt-tabs>` or
  `<lt-field>` takes none of the first one's writes along as the server's
  word.** A control moved out of an invalid field stayed `aria-invalid` and
  described by the old field's texts, and a tab the user had selected in one
  set was taken by the other for the server's choice. Such a move no longer
  gives the copied-mark warning; markup that arrives with `data-lt-written`
  still does.
- **`lotek check` reads Svelte's `{name}` as that attribute.** `<lt-field
  {invalid}>` now gets `removed-attribute`, as `invalid` would, and a
  `{disabled}` on a control counts as `disabled`. Only a name in braces is
  read so: `{required-marker}` is not.
- **A glossary keeps the style the server writes while a card is open.**
  When a patch wrote a new `style` on the `<dl>` and removed the
  `<lt-term>` in the same task, the component took off the server's new
  `min-block-size` along with its own hold. It now takes off only what still
  reads as its own.
- **`text-not-wired` gives a help text beside a button the advice for the
  button.** When the text's parent holds one control and it is a
  `<button>`, or an `<input>` of type `submit`, `button`, `reset` or
  `image`, the message says to write the id in `aria-describedby` on it, not
  to use `<lt-field>` or `lt.field()`, which wire fields.
- **A date or time field has LO-TEK's focus ring in Safari.** WebKit never
  matches `:focus-visible` on such a field, so only the segment with focus
  was marked. The field now takes the ring on `:focus`, also after a click,
  as Chromium already gives it, by its `type` with or without
  `data-variant`.
- **`lotek check` takes a spread on a field's label or control as the
  wiring.** `<label {...field.label}>` and `<input {...field.control}>`, as
  `lt.field()` is spread in Astro, JSX and Svelte, got `control-without-wiring`
  inside `<lt-field>`, though the spread writes `for` and `id`. An `id` or
  `for` written after the spread still counts, as it wins there, and so does
  Svelte's `{id}`. A spread may have blanks inside its braces (`{ ...props }`),
  and Datastar's `data-attr` and Alpine's `x-bind` give the `id` or `for`
  wherever they stand.
- **A toast message keeps its own text when the server writes a message
  into the same region.** idiomorph matched the server's message to the
  message `show()` had made, since neither had an id, so the server's text
  went out on that message's timer and came back when the server took it
  away. `show()` now gives its message an id of its own.
- **The error summary keeps focus when htmx swaps the field out of band
  first.** The field left the page before the box came in, so focus was on
  `<body>` when the box took it, and htmx then gave it to the new field. The
  box now knows the field that left, and takes focus back from its
  replacement once, as after any other htmx swap.
- **A dialog the app opened itself stays open in `<lt-dialog>`.** When
  the app called `showModal()` on the `<dialog>`, with no `open` on the host,
  a change among the host's children closed it, and so did a move of the
  host. The component now leaves the app's dialog to the app, opens it again
  as modal after a move, and sends no `dialog-toggle` for it, as the dialog
  page says, also when the app opened it before the component saw it. A
  change of `open` or `server-controlled` on the host hands it back to the
  host. When the host takes it over with `open`, `dialog-toggle` reports it
  open, so its close is reported too.
- **The label of a disabled field is dimmed before `<lt-field>` is
  registered.** When the control has `disabled` in the markup, `label.css`
  dims the field's first `<label>` as the component does with
  `aria-disabled`, so its colour does not change when the script arrives.
  The control must be the field's first, a child of it or inside its first
  label.
- **A toast message goes when the user has let it go, also after an
  update or a shift.** The pause was kept from `mouseenter`, `mouseleave`,
  `focusin` and `focusout`, and WebKit sends none of them for a message an
  update took and the component put back, and a `mouseleave` while
  `:hover` still holds for a message that slides from under a resting
  pointer. In those cases the message never went, or went from under the
  pointer. The component now asks the browser at least four times a second
  whether the mouse or focus is in the message, and the message goes when
  it has been let go for its whole duration. This also holds in a page
  without a doctype, and a duration of `Infinity` keeps the message until
  it is closed.
- **The close button of a toast works when an app stops the click.** One
  listener on the region closes the messages, and a `stopPropagation()` on
  a click inside a message left the button dead. The region listens in
  the capture phase.
- **`<lt-connection-status>` keeps its bar when an update writes over it.**
  idiomorph matches an id-less node from the server with the bar and
  rewrites it in place, and the element took the rewritten node for its
  bar, so the outage was no longer shown. The element now keeps what the
  bar says itself, and gives a bar written over during an outage a new one,
  leaving the server's node to the server.
- **`lotek check` tells a text in a group where the group's id goes.**
  A help text, an error text or a warning in a `<fieldset>`, or in an
  element with `role="group"` or `role="radiogroup"`, that nothing points
  at was only told to use `<lt-field>` or `lt.field()`, which wire a field
  and not a group. The finding now also says that a text about the whole
  group goes in `aria-describedby` on the nearest of them. Whether a text
  is about one field or the whole group, the markup does not say. The
  role of an element is its first `role` token the core knows, also where
  the check asks whether `aria-describedby` is on a field.
- **`lotek check` passes a text in the legend of a fieldset.** A help
  text, an error text or a warning in the first `<legend>` of a
  `<fieldset>` no longer gets `text-not-wired`: the legend is the group's
  name, unless `aria-label` or `aria-labelledby` names the fieldset, which
  the check does not work out.
- **`lotek check` reports a text in a label once.** A help text, an error
  text or a warning inside `<label>` gets only `text-in-label`, which says
  to move it out of the label, and no longer `text-not-wired` as well.
- **`lotek check` finds "(optional)" and "(required)" on the label of an
  `<lt-field>`.** On a page in another language, with the style sheets
  given, the field's label, also a `<label for>` outside the field, is
  checked as the component marks it in the browser: with `lt-label`, and
  with `data-optional` when the field has `optional`. Before, only a label
  with the class and the attribute in the markup was checked.
- **Four messages of `lotek check` say what fits what was found.**
  - A help text or an error text counts as wired only when a field names
    it in `aria-describedby`: a control, a button, a fieldset, an
    editable element, or an element with the role of a field, a button or
    a group of them. A text that only a table points at was passed; it now
    gets `text-not-wired`.
  - An error text with no text, or only spaces such as `&nbsp;`, gives no
    `text-not-wired`, as `<lt-field>` does not wire it either.
  - `for` on an `<output>` at an id that does not exist says that the
    `<output>` is not tied to its field, and gives no advice for a label.
  - A duplicated id names what on the page points at it, and links to the
    field page only when `for` or `aria-describedby` does. It said that
    `for` and `aria-describedby` pointed at the first element, whatever
    did.
- **The cookie recipe for the theme says what Back does, and has a
  script for it.** After a change of theme, Back shows a page that was
  fetched before the change in the theme it had, in Chromium and in
  WebKit: one reads the page from its cache, the other sets the radio
  buttons back as they were. The page now says so, and shows a script
  for those who want it right. It reads the cookie when Back or Forward
  brings a page, and does nothing on an ordinary load. The recipe still
  works without JavaScript.
- **The panel of `<lt-popover>` and the card of `<lt-term>` stay in place
  in WebKit when `style` is taken off them.** Both are placed with inline
  variables, and both put them back when an update takes `style`. In
  WebKit a `removeAttribute("style")` from a script was never reported to
  them: the panel went to the top of the window, the card too, and the
  glossary lost the height the component held for it. An update that
  morphs the element was heard all along. After such a removal, closing
  the card also no longer leaves an empty `style=""` behind.
- **The list of `<lt-suggestion>` stays under the field when an update
  takes its `style`.** The list and the "No matches" message are placed
  with inline variables, and a server writes them without. A morph that
  changed nothing else left them in the corner of the window until the
  page was scrolled or resized, with and without `server-controlled`.
  The component now watches `style` and places them again.
- **`lotek check` gives the advice that fits a text nothing points at.**
  The message for a help text or an error text that is not wired to a
  field ended with the advice for a label: write `for` on the label and
  `id` on the field. It now says to write the text's id in
  `aria-describedby` on the field, or to put both in `<lt-field>`, and
  names what `lt.field()` takes: `help: true`, or `error: true` with
  `invalid: true`. A warning is told to name its id in `describedBy`,
  since neither `<lt-field>` nor `error` is for it. An `aria-describedby`
  or `aria-labelledby` that points at an id that does not exist had the
  advice for a label too, and each now has its own.
- **The `localStorage` recipe for the theme shows the right choice after
  Back.** Chrome brings a page back as the user left it, or loads it again
  and sets the radio buttons as they were. With a choice made on another
  page in between, the page came back in the old theme, with the old
  button checked, while the new choice was the one stored. Both scripts of
  the recipe, and of the one for `<ClientRouter />`, now do their work
  again at `pageshow`, and the second one in the first frame after
  `DOMContentLoaded`, so the old theme is not drawn while a page that is
  loaded again waits for its images. The script in `<head>` also removes `data-theme`
  from `<html>` when no theme is stored, so a `data-theme` written in the
  markup no longer stands when the user has chosen nothing.
- **The recipes for `help-text` and `error-text` are wired to a field.**
  The first example on each page showed the texts alone, and pasted into
  a page it gave the warning of `lotek check` that the text is not wired
  to any field. The recipe is now a field with its text, with
  `aria-describedby`, in HTML and in Kotlin with `Lt.field()`. The
  variants are still shown alone, in an example of their own that says
  so. A check in the tests of the documentation holds every example and
  every block of HTML in the tabs to what `lotek check` says about a
  page.
- **The page on choosing a theme has a recipe for Astro's
  `<ClientRouter />`.** With the router and the `localStorage` recipe, the
  choice was gone at the first link the user followed: the script in
  `<head>` does not run again, `<html>` gets the attributes of the new
  page, and the new buttons had no listener. The new recipe applies the
  choice again at `astro:after-swap` and listens on the document.
- **The Astro recipes for `toast` and `error-summary` pass `astro check`.**
  Under `astro/tsconfigs/strict` the toast recipe gave five type errors
  and the error summary one: `window.notify` was not declared, its
  parameters had no types, the container could be null and was not known
  as an `<lt-toast>`, and the errors came from untyped props. The recipes
  now declare what they use. `astro build` does not check types, so the
  pages built all along. A check in the tests of the documentation runs
  `astro check` on every Astro recipe on its pages.
- **The Astro recipe for `term` no longer glues "an" to "act of God".**
  From version 7 Astro follows the whitespace rule of JSX unless
  `compressHTML` says otherwise, and drops a line break between text and
  an element. The recipe had one before `<lt-term>`. The word now
  stands on the line of the text in the recipes and in the editor snippet
  `lt-term`, which is offered in `.astro` files too. A check in the tests
  of the documentation fails on such a line break in an Astro or JSX
  recipe.
- **The Astro recipe for `dialog` opens the dialog after a navigation with
  `<ClientRouter />`.** Its script put the listener on the button. Astro
  runs the script once and the router swaps the page under it, so the
  button did nothing after the first navigation. The listener is now on
  the document and finds the button at the click, and the page says why.
- **`<lt-tabs server-controlled>` no longer warns about `data-lt-written`
  in markup that never had it.** When the answer to a selection touched
  some of the tabs and panels and not others, as a new render from React
  does and a patch of the list alone does, or named another tab than the
  one chosen, the component took its own mark for one copied into the
  template and said to remove it. It now looks for a copied mark only the
  first time it meets a tab or a panel. The selection was right all along;
  only the warning was wrong.
- **The page of `term` says where focus goes on Escape.** It said focus
  always goes back to the word. It goes back when it was on the word, in
  the card or nowhere, and stays on a field, a button or a link elsewhere
  on the page, as the
  component has done all along.
- **Tabs do not move when the component is registered.** Until then no tab
  said it was selected, and the one the component selects turned semibold
  and wider at registration, which moved the tabs after it. `tabs.css` now
  gives the first tab the selected look from the start, when the markup is
  the plain recipe and the address points to no panel. In other cases, such
  as an address that points to a panel, the tab still changes at
  registration.
- **The content after `<lt-tabs>` stands the same distance below every
  tab.** With JavaScript, a panel that is shown is now `display: flow-root`
  and keeps the margin of its last child. That margin went out through the
  component in some states and not in others: the content after moved 16px
  at registration, and stood 16px closer under the last tab than under the
  rest. With `hidden` written without a value, as the React entry point
  does, it stood 16px closer under every tab, and now stands as far below
  as elsewhere. A panel also contains a float in it now.
- **A label without `lt-label` in `<lt-field>` does not move when the
  component is registered.** The component sets the class, and the label
  grew by 3px then. `label.css` gives the first `<label>` directly in an
  `<lt-field>` that has a control and is not registered yet the look of
  `.lt-label`, and writes the marker for `optional` on the element, which
  also appeared only at registration. A label further in, or outside the
  element, still needs the class in the markup.
- **Opening a term's card no longer scrolls a page that is scrolled to its
  end.** The card is the glossary entry itself, and it leaves the flow when
  it opens. The page got shorter by the entry, the browser scrolled it, and
  under a resting mouse the word moved away, the card closed, the entry
  came back and the card opened again. `<lt-term>` now keeps the `<dl>` as
  tall as it was while a card from it is open, with `min-block-size`, and
  takes it off when the card closes. On a `<dl>` that is a grid or a flex
  container it sets `align-content: start` as well, unless the page has set
  `align-content`, so the entries that are left do not grow into the room. The entries after the open one still
  close up where it was, and the stylesheet sets `overflow-anchor: none` on
  the `<dl>` meanwhile, so the browser does not scroll the page to keep one
  of them in place. A `style` attribute the server wrote on the entry or on
  the `<dl>` is also put back letter for letter when the card closes; the
  entry's came back with the browser's spelling.
- **The picker button of a date or time field shows focus.** In Chromium
  the browser's picker button is a tab stop of its own, after the parts of
  the value, in `.lt-input` with `data-variant` `date`, `time` or
  `datetime-local`. It was hidden with `opacity: 0`, and its focus ring
  with it, so nothing showed where the keyboard was. The button now keeps
  its ring, in the colour of the focus ring, round the icon. In a
  right-to-left field the button stands on the icon, on the left; it stood
  on the right, where a click on the icon did not reach it.

- **`<lt-error-summary>` has focus after htmx has swapped the form.** When
  the form was sent with Enter from a field, the box took focus as it
  arrived, and htmx then put focus back in the new field with the same id,
  after a swap with `outerHTML` or `innerHTML`. The box now takes focus
  again, once, when focus goes to the replacement of the element that had
  it.

- **The dialog page says when a dialog a click opens needs `<lt-dialog>`.**
  It said the component gives nothing to a dialog the app opens with
  `showModal()`. In a region the server morphs, with Datastar or with
  idiomorph, the morph takes `open` off the `<dialog>`, and the page is
  left inert under a dialog nobody can see. Inside `<lt-dialog>` the dialog
  stays open, and the page now says so, with a recipe.

- **The rulebooks for coding agents name every default text that can be
  replaced.** `--lt-steps-done-text`, the text of a completed step, was
  missing from the list. The Kotlin rulebook also names the fourth thing
  the IntelliJ plugin warns about, `Lt.field(error = true)` without
  `field.error`.
- **`<lt-error-summary>` takes focus when the form fails again.** The
  recipe sets `hidden` and removes it again in the same turn, and so do two
  Datastar patches in one response. The component looked for `hidden` a
  microtask later and found the box shown both times, so focus stayed where
  the user had put it, or was dropped to the page when it was still in the
  box: someone using a screen reader was not told that the form had failed
  a second time. It worked only when something came between the two
  changes. A script that moves focus itself in the same turn still decides,
  now also when `hidden` changed more than once in that turn.

- **`<lt-toast>` keeps its messages through an update that takes them
  away.** A morph that does not know `data-ignore-morph`, such as
  idiomorph, removed messages the user had not read. The ones `show()`
  made are now put back in their order, without `toast-dismiss`.

- **The close button works on every message in `<lt-toast>`.** A message
  the server patched into the region, or one that came back with a page
  restored from history, had a close button that did nothing, because the
  listener was put on the messages `show()` made. The region now listens
  for all of them, and closing such a message dispatches `toast-dismiss`
  as for the component's own.

- **`<lt-connection-status>` keeps its bar through an update that takes
  it away.** A morph that does not know `data-ignore-morph`, such as
  idiomorph, removed the bar, and the component drew nothing for the rest
  of the outage. The bar is now put back while the outage lasts, and
  `connection-lost` is not sent again. A bar the component did not make, such as
  the one in a page restored from history, is removed, so the next outage
  shows one bar and not two.

- **"No matches" in `<lt-suggestion>` no longer moves the page.** The
  message stood in the flow below the field and pushed everything after it
  down while it was shown. A press on a button there closed the list, the
  message went, the button moved back, and the click never arrived. The
  message now sits in the top layer below the field, where the list would
  be, and looks like it, so a dialog or a parent with `overflow` does not
  cut it off. `lt.suggestion()` and `Lt.suggestion()` write
  `popover="manual"` on it, and the component writes it on markup that
  comes without it.
- **The list of `<lt-suggestion>` is never a tab stop.** A list with more
  options than it has room for scrolls, and Chromium makes such a list a
  stop for Tab: focus went from the field to the list, which stayed open.
  `lt.suggestion()` and `Lt.suggestion()` now write `tabindex="-1"` on the
  list, and the component writes it on markup that comes without it.
- **Four options fit in the list of `<lt-suggestion>` without scrolling.**
  The height was four options with the borders inside it, two pixels too
  little.

## 0.48.0 (2026-11-23)

### Added

- **A theme builder in the documentation,** at
  `lo-tek.sobernetics.no/theme-builder/`. Set your brand colours, font and
  corners, and see every component, or a whole page, with the theme the
  generator builds from them, light and dark side by side. It says what
  became of each colour, as `lotek theme` does, and gives the recipe and
  the command. It runs the core in the browser, and nothing is sent
  anywhere. Nothing in the npm package is new for it.

### Changed

- **`lotek theme` says in plain words why a colour was moved.** The reason
  named the promises of the contract, `fill on raised would be 1.06:1, the
  requirement is 3.1:1`. It says what the fill is measured against now:
  `against a raised surface it would have a contrast of 1.06:1, and 3.1:1 is
  required`. The line about chroma says the fill is less saturated, and no
  longer names sRGB. A script that reads these lines must follow; the first
  line per colour and `brands` are unchanged.
- **The rulebooks for coding agents say what a theme recipe has.** The hue
  and chroma of each family, the font, the weights, the line heights, three
  kinds of corners, and the border and the weight of the button. They also
  say what it does not have, a scale for spacing or type size and roles of
  its own, and that CSS outside a layer beats the theme.

### Fixed

- **The theme generator refuses a square bracket that is not closed.**
  `fontFamily: "Inter ["` built a theme where the `[` swallowed the
  declaration after it, as an unclosed parenthesis does. It is refused now,
  with a message that names the bracket, and `a[b]` is still taken. A
  bracket and a parenthesis must also close in the order they opened.
- **The links to the IntelliJ plugin led to the plugin it replaced.** The
  editor page and the Kotlin page pointed at the earlier plugin on JetBrains
  Marketplace, which stops at 0.4.0. They point at LO-TEK Interfaces now.

## 0.47.0 (2026-11-22)

### Breaking

- **`Theme` in Kotlin has a new property, `brands`,** between `violations`
  and `css`. Code that constructs a `Theme` or destructures one must follow.
- **`Theme` and `CoreTheme` in TypeScript have a required `brands`.** Code
  that only reads a theme is unaffected. Code that builds one by hand, or
  implements `Core` itself, must add it.
- **`buildTheme` in TypeScript refuses a key it does not know.**
  `buildTheme({ acent: "#7c3aed" })` returned a theme without the colour, and
  now throws `Unknown key in the recipe: acent`, as `lotek theme` and Kotlin
  did. The keys are checked by the core, so every host answers the same, and
  the command line and Kotlin no longer keep lists of their own.
- **A number or `true` for a colour in a recipe file is an error.**
  `lotek theme` and `Lotek.buildTheme` dropped `{"accent": 12}` without a
  word, and the theme got LO-TEK's own accent. They now answer that `"12"`
  is not a valid hexadecimal colour, as `buildTheme` in TypeScript did. A
  list or an object is refused too, as `""`. A colour that is `""`, `0`,
  `false` or `null` is still a colour that is not given.
- **Text or a list for `typography.weights` or `typography.lineHeights` is
  refused by `lotek theme`.** `{"typography": {"weights": "ab"}}` built a
  theme on the command line, while Kotlin refused it. Both now answer
  `Unknown key in the recipe: typography.weights.0, typography.weights.1`.
- **A `typography` or `shape` without keys is not given, in TypeScript too.**
  `buildTheme({ typography: {} })` returned a theme with nothing in it, and
  now throws that the theme is empty, as the command line did.

### Added

- **The theme says what became of each brand colour.** The lightness is the
  role's, so the colour you give is moved, and a light one is moved far:
  `--accent=#f7df1e` gives the fill `#7a6d00`. The run used to answer only
  that every promise holds. `lotek theme` now says three things for each
  colour, on standard error: the fill it became in each theme, the promises
  about `fill` the colour would have broken as the fill itself, and how much
  of its chroma sRGB could show. The line about the fills is also written in
  a comment at the top of the generated file. `buildTheme` in TypeScript and
  `Lotek.buildTheme` in Kotlin return the same as `brands`, with the types
  `Brand` and `BrandFill`, and `ThemeBrand` and `ThemeBrandFill`. The theme
  itself is unchanged: every token has the value it had.
- **A JSON Schema for the theme recipe,** `@lo-tek/interfaces/theme.schema.json`,
  with a description of every key. The core's tests hold it to the keys the
  core knows, in both directions. LO-TEK for VS Code and the IntelliJ plugin
  complete and check a file named `lotek.theme.json` against it, with
  nothing to set up: no `$schema` in the file and no setting. The schema is
  stricter than `lotek theme` about a colour: it asks for text with a `#`,
  where the command also takes one without, and reads an empty one as not
  given.
- **The corners and the border width in `ThemeShape` can be the number
  `0`,** as the core already took it: `fieldRadius: 0`. Any other length is
  text with its unit.

### Fixed

- **The Gradle task `lotekTheme` shows what the command wrote.** It was
  logged at `info`, so the line about the file, and now the lines about the
  brand colours, were only seen with `--info`.
- **Your own theme no longer says that the chroma carries over, or that the
  generator does not move your colour.** Neither holds for a light brand
  colour. The page now says what happens to it, and that a light colour
  cannot be the fill.
- **The rulebooks for coding agents say what `lotek theme` does with a
  brand colour.** They had one sentence about the theme. They now say that
  the recipe can be in `lotek.theme.json`, that a key it does not have stops
  the run, that a light colour gives a darker fill and the command says so,
  that the fill is not to be overridden with the brand colour, and that
  `check-theme` checks a theme written by hand.
- **`surfaceRadius` reaches the panel of a term.** It set the corner of
  eleven surfaces and left `--lt-term-radius` alone, so the panel kept its own
  corner in a theme with another shape. A theme that sets `surfaceRadius`
  gets that corner on the panel too.
- **`lotek --help` names the Kotlin rulebook** among those `agent` can write.
  It was there, and the help text left it out.
- **The schemas are served at the addresses they name.**
  `https://lo-tek.sobernetics.no/manifest.schema.json`, the `$id` of the
  manifest's schema, gave 404. It and the theme recipe's schema are now on
  the documentation site.
- **Getting started said that `defineLt()` registers nine elements.** It
  registers ten.

## 0.46.0 (2026-11-19)

### Breaking

- **The `Manifest` type is written from `manifest.schema.json`,** and no
  longer by hand next to it. The two had drifted: the type lacked
  `textLanguage` and the `table` of a builder function, which the manifest
  has. The type from `@lo-tek/interfaces/diagnostics` now says what the
  schema says, so code that reads it may need a change: `schemaVersion` is
  `1`, not any number, every list is `readonly`, and an attribute of a class
  is either `{ values }` or `{ flag: true }`, so `values` is read after
  asking which, as `"values" in attribute`. `manifest.json` itself is
  unchanged.
- **The definitions in `manifest.schema.json` have new names.** Every
  shape the manifest has is now a definition of its own in `$defs`, as
  `element`, `manifestClass`, `builder` and `anatomy`, and four are
  renamed: `elementAttribute` is `attribute`, `optionType` is
  `builderOptionType`, `returns` is `builderReturns` and `attributes` is
  `tableAttributes`. The schema describes the same manifest as before. A
  reader that validates against it sees no difference, and one that points
  at a definition by name must follow.

### Added

- **`lotek check` reports a class on a tag it does not belong on,** with
  the rule `class-on-wrong-tag`: `<div class="lt-button">`, which is not a
  button to the keyboard or the screen reader, `<input class="lt-checkbox">`
  without `type="checkbox"`, and an `lt-button` or `lt-link` on an `<a>`
  without `href`. The message says where the class belongs and what to
  write. The rule leaves alone a component (`<Card>`), a custom element that
  is not LO-TEK's, and a type that is bound or comes from the template.
  Markup that passed before can fail now: every finding is an element that
  did not do what its class promised.
- **Every class in the manifest has `tags`:** the tags it can be on, with
  the attributes a tag must have, such as `type` on an input, and the ones
  it requires a value for, such as `href` on a link. The first is the one to
  write. The rulebooks show them in the class tables.
- **Every builder function has an anatomy in the manifest, or is a source
  in another's:** the markup it belongs in, which attributes each element
  takes from the builder functions, and the holes the template fills, each
  declared with what it takes and an example. A design tool, or a server in
  another language, can build every component from the manifest alone: 39
  components, each correct markup as created and with every option, choice
  and optional part. `@lo-tek/interfaces/anatomy` has `renderAnatomy()`,
  which writes an anatomy, `createdInstance()`, which fills it as a tool
  creates it, and `withItem()`, which inserts a tab, a row or an option
  without changing the ids of the others. `manifest/anatomy-cases.json` in
  the repository holds what it writes, for a renderer in another language.
  `annotate` gives every element attributes from its address, and never
  replaces one the anatomy gives: a tool that writes an id from the
  component's id and the address keeps every element through a Datastar
  patch or an idiomorph morph, as a browser test shows for every change a
  designer makes but one: an id the designer sets is the element's
  identity, and a new one gives a new element. A class from `annotate` is
  joined to the anatomy's.
- **The anatomies in Kotlin:** `Lotek.manifest` reads each anatomy as types
  (`Anatomy`, `AnatomyNode`, `AnatomyHole`, `AnatomyChoice` and the
  declarations of the holes), where `Builder.anatomy` was the raw JSON
  before. `Anatomies.render` writes the same markup as `renderAnatomy()`,
  character for character, and `Anatomies.created`, `withItem` and
  `variants` make the same instances, so a design tool on the JVM can
  build pages from real components and patch them with Datastar.
  `anatomy-cases.json` now holds every change a tool makes, with how the
  instance was made: an item inserted, a tag, a setting and `annotate`, as
  well as the variants.
- **`lotek check` reports an element where HTML does not allow it,** with
  the rule `invalid-nesting`: a `<form>` inside another form, and anything
  interactive, as a button, a field or a link with `href`, inside a link
  or a button. The browser drops the inner form, and cannot tell which of
  two nested controls is clicked. The rule reports only what HTML forbids:
  valid HTML is never a finding.
- **A design tool knows what may be dropped where.** `canDrop()` in
  `@lo-tek/interfaces/anatomy`, and `Anatomies.canDrop` in Kotlin, answer
  for a component in a hole, with why when the answer is no: what HTML
  forbids there, from the elements around the hole (`forbids` on the hole
  in the manifest), or LO-TEK's own choice for a tool, which `lotek check`
  leaves alone. The bottom of a dialog takes the buttons that answer it, a
  fieldset takes fields (`only` on the hole), and a dialog, a session
  timeout, a toast, the connection status and a skip link belong to the
  page (`page` on the anatomy). The paths of an icon are a hole of their
  own, `svg`, written as they are and not a place to drop components.
  `anatomy-cases.json` has every answer, for Kotlin to give the same.
- **`renderAnatomy()` takes the builder functions to call** as a fourth
  argument, `renderAnatomy(manifest, name, instance, builders)`. Left out,
  it is `lt`, as before. The generator of the manifest hands in the
  functions it was given, so the anatomy cases and the build cases come from
  the same ones.
- **`lt.tableSort({ link: true })`** gives a sorting link the class alone,
  without `type="button"`, for a column the server sorts on the next page
  load.
- **An element in the manifest says which ids it creates itself,** as
  `generatedIds`: `lt-dialog-title` for `<lt-dialog>`, which is what an id
  like `lt-dialog-title-k2x9qa1` begins with. The list is read from the
  components, and `lotek check` reads it from the manifest, where it had a
  list of its own. With a manifest from 0.45.0 or older, which has no such
  list, the rule `id-from-component` finds only the id a field gives its
  control.
- **`lotek lsp` completes and gives hover help.** Inside `class="…"` it
  suggests the `lt-` classes, and inside an attribute a class on the tag
  takes, the values. It also suggests the `<lt-…>` elements, their
  attributes and their values, except in the languages an editor says it
  does that itself in, with `htmlService: ["html", "handlebars"]` in
  `initializationOptions`, as the extension for VS Code does. Hovering over a class says
  what the component is. It reads the manifest it checks against, so a
  component taken over with `lotek takeover` is suggested, and Neovim and
  Helix get what VS Code had. The extension for VS Code gave these itself,
  from the manifest it was built with, and now leaves them to the server.

### Fixed

- **`lotek check` sends an id copied from the browser to the page of the
  component that created it.** The rule `id-from-component` linked to the
  field's page whichever component the id came from. It also reported an id
  that begins with `lt-popover-`, which no component creates, and no longer
  does.
- **`manifest.json` matches `manifest.schema.json`.** The schema forbade
  `siblingsBefore` on the texts of a class, which `lt-steps` has, and did not
  describe `removed` on the elements. The build now checks the manifest
  against the schema, and the schema no longer lets an undescribed field
  through on the manifest, an element, a class, a builder function or an
  option. A reader that validates against the schema can trust it.
- **`lotek lsp` passes over a folder named like a manifest.** A folder
  called `build/lotek/manifest.json` was taken for the manifest, could not be
  read, and the server then checked nothing. It now goes on to the next
  place, as the IntelliJ plugin does.
- **`lotek lsp` checks again when a whole folder with a manifest goes or
  comes.** After `gradle clean` or a removed `node_modules` the findings
  stayed as they were until the next keystroke, since the editor then
  reports the folder and not the file in it. The server now asks the editor
  to watch the folders on the way to a manifest too.

## 0.45.0 (2026-11-16)

### Breaking

- **The Kotlin package, the Gradle plugin and `lotek.jar` require Java 21.**
  They required Java 17. On Java 17 on Linux x86-64 the command line crashed:
  `lotekTheme` aborted with "Trapped on unreachable instruction" in 27 of 30
  runs, and in none of 30 on Java 21. The artifacts are now compiled for
  Java 21, so an older Java refuses to load them instead of crashing halfway.
  0.44.0 has the crash on Java 17.
- **`<lt-toast>` has no name.** `label` on the element, `label` in
  `lt.toast()` and `Lt.toast()`, and the default text "Notifications" are
  gone, and the component no longer writes `aria-label` on the region.
  Safari 27.2 announces nothing that is put into a live region with an
  accessible name, so VoiceOver in Safari said nothing about any message.
  Measured, and not found documented. Take `label` away, and `aria-label`
  with it; `lotek check` reports a `label` left in a template.

### Fixed

- **VoiceOver in Safari reads out the messages in `<lt-toast>`.** The
  component warns in the console when the markup names the region anyway,
  with `aria-label`, `aria-labelledby` or `title`, and leaves the name.
- **VoiceOver in Safari announces `<lt-toast>` and
  `<lt-connection-status>` when the markup leaves the region out.** Safari
  27.2 does not reliably pick up a `role` or `aria-live` that a script sets
  on an element already on the page, and a region the component filled in
  itself was silent. `<lt-toast>` now takes itself out and puts itself back when it had
  to add `role`, `aria-live` or `aria-atomic`: a message that had focus loses it, and Datastar runs
  `data-init` on the region once more. `<lt-connection-status>` no longer
  sets `role` and `aria-live` on itself; when the markup has neither, the
  bar is the region. Markup from `lt.toast()` and `lt.connectionStatus()`
  has the region, and behaves as before.
- **`<lt-connection-status>` writes the text two frames after a new bar,**
  not one. Firefox announced nothing when the bar was the region and its
  text came in the first frame.

## 0.44.0 (2026-11-16)

### Added

- **`ownParts()` in `@lo-tek/interfaces/host-element`** gives the elements
  matching a selector that belong to a host, and not to an element of the
  same kind inside it, optionally only inside a node of the host's own.
  `derivedParts()`, `<lt-field>`, `<lt-tabs>` and
  `<lt-term>` scope their parts through it, and behave as before.
- **`READS` in the same module** says which attributes each helper reads or
  writes on the elements it is given, so a component that calls one knows
  what to observe.

### Changed

- **`watcher()` always observes `data-lt-written`** when it is given an
  `attributeFilter`, so a morph that removes the mark is seen whatever the
  filter names.

### Fixed

- **`<lt-field>` and `<lt-suggestion>` wire a field a patch turns from
  `type="hidden"` into a control.** The control is found by `type`, which
  their observers did not watch.
- **`<lt-popover>` takes an element a patch gives `role="button"` as its
  trigger.**
- **`<lt-suggestion>` lets go of the highlight when a patch gives the
  highlighted option another `data-value`**, since the option is found again
  by its text and its code.

## 0.43.0 (2026-11-08)

### Breaking

- **`derivedParts()` in `@lo-tek/interfaces/host-element` takes the
  `ownership()` the roles were written through**, in place of the `WeakSet`
  of parts it took before. Write the roles with `own.write(part, "role", …)`
  and pass `own`.

### Added

- **`ownership()` in `@lo-tek/interfaces/host-element`** remembers, per
  node and attribute, what a web component wrote and the server's word it
  wrote it against, and tells the two apart with `serverWord()`: the value
  that stands there, unless it is the component's own echo. `write()` writes
  through `setAttr` or `setFlag` and can mark the attribute with
  `data-lt-written`, so a morph that removes the mark is seen as the server
  speaking. `<lt-field>` keeps its memory through it, and behaves as before.
- **`ownership()` also has `forget()`**, for an attribute the server has
  taken over, which takes the component's mark away with the memory, and **`lost()`**, which says that a morph from the server has
  removed the mark since the component wrote a value that differed from the
  server's. **`release()`** removes an attribute the component wrote and
  forgets it in the same step, so the memory cannot outlive the attribute.
  `<lt-error-summary>`, `<lt-term>`, `<lt-suggestion>` and
  `<lt-tabs>` keep what they wrote through `ownership()` now, and behave as
  before.
- **`watcher()` in the same module** starts a `MutationObserver` on a node
  and stops it, leaves the old node when it is started on a new one, and
  says with `watching` whether it runs.
- **`restoreModalOpen()`** puts `open` back on a `<dialog>` still in the top
  layer when a morph took it, and says whether it did. `<lt-dialog>` and
  `<lt-session-timeout>` repair through it.
- **`nameFromHeading()` in the same module** names an element from a
  heading with `aria-labelledby`, unless the server named it, and says how
  it is named. `<lt-dialog>`, `<lt-session-timeout>` and
  `<lt-error-summary>` name themselves through it, so the rule is in one
  place, and say so when `data-lt-written` was copied into the template.
  **`hasName()`** says whether an element has a name that is not blank, for
  the warnings about an element without one.
- **`warnAboutMarkup()` takes `{ silentWhenEmpty: true }`**, which keeps it
  silent about an element with no children, a region the server has not
  filled yet.

### Changed

- **`@lo-tek/interfaces/react` is derived from `lt`.** `react.ts` goes over
  every builder function in the main entry and gives the attribute sets in
  the result the React names, so a new component comes along by itself.
  What every function returns, and the lists and guards on it, are the same
  as before; a test holds each function to the main entry's result. The
  type of each function wrapped without a React result of its own is now
  the React result alone, where it used to be an intersection that also had
  the main entry's, and the documentation on
  each member of `lt` comes along to the editor from `/react` too.
  `ReactResult<R>` and `ReactLt` are exported for the types.

### Fixed

- **`<lt-dialog>` and `<lt-session-timeout>` keep the dialog's name when the
  server replaces the heading.** The component took the `aria-labelledby` it
  had written itself for the server's word, so a patch that sent the heading
  with another id left the name pointing at an id that was gone, and a
  screen reader announced the dialog without a name. The name the component
  wrote now follows the heading, gives way when the server names the
  dialog with `aria-label`, and is taken away when no heading is left, so
  the warning about a dialog without a name comes then. The component
  writes its own with `data-lt-written`, so an `aria-labelledby` the server
  sent is the server's and stays, also with the same id.
  `<lt-session-timeout>` now has that warning too.
- **`<lt-error-summary>` leaves an `aria-labelledby` the server sent with
  the same id the component wrote**, also beside an `aria-label`. It now
  writes its own with `data-lt-written`, as the dialog does.
- **A blank `aria-labelledby` or `aria-label` on `<lt-dialog>` and
  `<lt-session-timeout>` counts as no name**, as it already did on
  `<lt-error-summary>`: the dialog is named from its heading, and the
  warning about a dialog without a name comes when it has none.
- **`<lt-field>` leaves a `data-state="invalid"` the server sent itself.**
  When the component had written the value first and a morph then brought
  the same value from the server, the component removed it once the error
  text was hidden. It now writes the value with `data-lt-written`, as it
  does `aria-invalid`, and removes only its own.

## 0.42.0 (2026-11-06)

### Changed

- **The Kotlin live templates have no script of their own.** They are the
  Datastar recipe rendered by the server: the dialog is sent open and its
  choices go with `@post`, Escape included through `data-on:cancel`, the
  session timeout sends its events on with `data-on`, the toast's button
  posts and the server answers with the call to `show()`, and the
  connection status hears of a lost server through
  `data-on:datastar-fetch__document`. The page needs Datastar, loaded once
  in its template after the registration, and the server answers with a
  200: the signals as `application/json`, or as `text/javascript` the
  toast's call and, for a session that is already gone, the way to log in.

### Fixed

- **The rulebook for Datastar, `agent/datastar.md`, loads Datastar after
  the registration.** Module scripts run in the order they stand, and with
  Datastar first the answer to a request at load could reach a web component
  before it was registered.
- **`agent/datastar.md` says how Escape reaches the server from a dialog.**
  Escape is a close request, reported with `cancel` on the `<dialog>`, and
  `dialog-toggle` cannot tell it from a close the server makes.

## 0.41.0 (2026-11-05)

### Added

- **A rulebook for coding agents on a Kotlin or Java server, `agent/kotlin.md`.**
  It covers `Lt` with a table of every enum and its constants, kotlinx.html
  and strings, the WebJar and `LotekWebJar`, ids from a key in the data,
  `assertLotek` in tests, the Gradle plugin and `lotek.jar`. `llms.txt`
  names Kotlin and the check without Node.
- **`<lt-term>` and `lt.term()`: a word in the text that shows its entry
  from a glossary on the same page.** The word is a link to the entry, a
  `<div>` with a `<dt>` and a `<dd>` in a `<dl>`, and stays one without
  JavaScript. The web component shows the entry itself as a card by the
  word, in the top layer: the mouse opens it after a rest, a click, a tap or
  Enter pins it, and Escape, a click outside or the word scrolling out of
  view closes it. Below the `sm` breakpoint the card is a sheet across the
  bottom of the window, or the top when the word is down there. Nothing is
  copied and no id is made in the browser, so the card survives an update
  from the server. `lt.term({ id })` writes `href` and `aria-details` on the
  link, the classes `lt-term` and `lt-term__entry`, and the id; `/react`
  adds `aria-expanded="false"`. `Lt.term()` in Kotlin, and `ltTerm` and
  `ltTermEntry` in kotlinx.html. New entry points `./term` and
  `./term.css`, new component variables `--lt-term-width`,
  `--lt-term-gap`, `--lt-term-padding`, `--lt-term-radius`,
  `--lt-term-accent-color`, `--lt-term-underline-color`,
  `--lt-term-label-text`, `--lt-term-label-font` and
  `--lt-term-sheet-height`, and the default text "Glossary".
- **`lt-steps` and `lt.steps()`: a step indicator for a task over several
  pages.** The class goes on an `<ol>` with one `<li>` per step, and
  `aria-current="step"` on the step the user is on. The steps before it are
  drawn as done, with a check the screen reader reads as "Completed", as part
  of the step's link when it has one. Below `28rem` of the list's own width
  the steps stand in a column. `Lt.steps()` in Kotlin. New entry points
  `./steps` and `./steps.css`, new component variables
  `--lt-steps-marker-size`, `--lt-steps-done-icon` and
  `--lt-steps-done-text`, and the default text
  "Completed ".
- **The check reports `untranslated-text` for the step indicator's
  "Completed "** on a page in another language, as for the other texts in
  the stylesheets. In the manifest's `texts` on a class,
  `siblingsBefore: true` is a text shown on the children before the one with
  the attribute, and the Kotlin `CssText` has `siblingsBefore`. The term's
  "Glossary" is not checked, since the card shows it only while it is open.
- **The check reports `term-without-entry`** on a whole page, when a word
  in `<lt-term>` points at an id the page does not have, or at something
  that is not a glossary entry.
- **`place()` in `@lo-tek/interfaces/host-element`**, the placement
  `<lt-popover>` worked out, now shared with `<lt-term>`.

### Changed

- **`lotek agent` gives the Kotlin rulebook in a folder with
  `build.gradle.kts`, `build.gradle`, `settings.gradle.kts`,
  `settings.gradle` or `pom.xml`,** unless `package.json` names a framework
  other than Vite. Such a folder used to get `templates`, or `bundles` when it
  also had a `package.json`. `--framework=templates` and
  `--framework=bundles` still give those.

### Fixed

- **The snippets and the live templates follow the corrected recipes.** In
  the HTML snippets and live templates the error summary and the field post
  to the server, the popover's actions are forms that post, and the session
  timeout logs out with a post. In the Kotlin live templates the error
  summary has no script, and it and the field take what was typed; the
  popover, the tabs and the suggestion have no script; the dialog's Cancel
  and the session timeout's Log out post to the server; and the toast tells
  a refused restart from one that got no answer, and a redirect from a
  restart. The switch saves only an answer that is not a redirect, and
  stands in a `<form autocomplete="off">`, since HTML does not allow the
  attribute on a checkbox. The Kotlin live template for the error summary
  inserted the browser validation from the HTML recipe, which a Kotlin
  server does itself.
- **The editor descriptions of `session-logout` and `<lt-dialog>`.**
  `session-logout` comes only from a Log out button that closes the dialog;
  one with `formmethod="post"` submits instead. `<lt-dialog>` makes a dialog
  the server sends open a real modal.

## 0.40.0 (2026-11-03)

### Breaking

- **`lt.spinner()` without `label` writes `aria-hidden="true"`,** as
  `lt.icon()` without a label does. The page told you to write it yourself,
  so the HTML tab had it and the TypeScript tab had it by hand. A spinner
  named by hand, `lt.spinner()` with `role="status"` and `aria-label` written
  next to it, is now hidden from screen readers: pass the name as `label`,
  which gives the role and the name and no `aria-hidden`.
- **In Kotlin every builder function is a member of `Lt`.** `field`,
  `suggestion`, `tabs`, `errorSummary`, `label` and `legend` were extension
  functions on `Lt` in `Handwritten.kt`. A call such as `Lt.field(…)` reads
  the same, but `import no.lotek.field` no longer compiles and has to go,
  and code compiled against the old version calls a method that is gone, so
  it must be compiled again.

### Added

- **Each builder function in the manifest has `description`, `example` and
  `docs`, and an option with a closed list has `default`.** The description
  is the comment on the function in TypeScript without the code examples,
  the example is those examples, and `docs` is the component page. The
  default is read from the answers: the value that gives the same answer as
  leaving the option out, and the build stops when the comment on the
  option names another one. A builder function with several sets has
  `parts`, which says which part of a web component each set fills:
  `field.control` fills `control` in `lt-field`, with its selector there.
  All are optional, so `schemaVersion` is still 1, and a manifest from
  before reads as before.
- **The Kotlin API has the documentation from the manifest.** Every member
  of `Lt` has the description, an example call, a link to the component
  page and an `@param` per option with the default as the Kotlin constant,
  in the sources jar, so IntelliJ shows it in Quick Documentation.
- **The builder functions can be called from Java.** They are `@JvmStatic`
  and `@JvmOverloads`, with the required options first, `ButtonVariant.of(…)`
  and the other lookups are static, and `Lt.card.title` is a field:
  `Lt.field("fixer")` rather than `HandwrittenKt.field(Lt.INSTANCE, "fixer",
  null, …)`. In Kotlin the options are passed by name as before, but
  `Lt.suggestion` called with its options in order now has `id` first.
  `JavaCallTest` compiles the calls in Java.
- **`lo-tek-kotlinx-html` has one function per web component**, such as
  `ltField { … }` and `ltTabs { … }`, since kotlinx.html knows only the
  elements in HTML.
- **`live-templates-kotlin.xml`, live templates for Kotlin in IntelliJ,**
  one per web component, generated from the kotlinx.html tab on its page.
  The ids are empty variables, as in `live-templates.xml`.
- **Every component page has a kotlinx.html tab,** for a Kotlin or Java
  server with `lo-tek-kotlinx-html`. `RecipesTest` compiles each, renders it,
  and requires the elements, the texts, the classes and the attributes of
  the page's HTML recipe, with `lotek check` on the result.

### Changed

- **The snippets and the live templates leave the ids empty.** They filled
  in the id from the recipe, such as `codename`, and a snippet pasted twice
  on a page, or in a loop, then gave two fields with the same id, which a
  morph matches wrongly. The id is still one tab stop, mirrored in `for`
  and `href`.
- **The documentation says "with a builder function" where it said "with
  JavaScript".** A Kotlin or Java server renders without JavaScript and calls
  `Lt.field()` all the same, so the line between `lt.field()` and
  `<lt-field>` is whether the code that renders can call a builder function.
  The description of `<lt-field>` in the vocabulary, which the editors show,
  says the same.
- **The documentation of every id option says to make it from a key in the
  data**, never from the loop index or a counter, so it is unique on the
  page and the same on every render. The message when `Lt.field` and the
  others get an empty id in Kotlin says the same; it used to suggest "the
  field's name or another fixed id", which in a loop is the duplicate.
- **The examples come from the world LO-TEK belongs to, not from a housing
  benefit application.** Every recipe, demo, snippet, live template and
  rulebook now shows a system LO-TEK delivered to a client: the job
  console on floor 222, the operations console of Meridian Lattice, a claim
  at Aster & Vale, and others. Each component page shows one client, and the
  pages on accessibility stay neutral. The markup, the classes and the
  attributes are the same as before; only the text, the ids and the values
  in the examples have changed. The warning `<lt-tabs>` gives for a tab list
  without a name suggests `aria-label="Parts of the claim"`.

### Fixed

- **The recipe for the connection status reports a server that stopped
  answering.** Its script declared `saveRoute` inside a module, where no
  other code on the page could call it, and called the methods without
  waiting for the registration. It now puts `saveRoute` on `window`, where
  the app's other scripts call it, as a comment there shows. It sends the
  request first, counts a request without an answer and a gateway's 502, 503
  or 504 as a lost connection and any other answer as the server being
  there. It reports with `reportSuccess` and `reportFailure`, which wait for
  the registration, and returns the answer without awaiting them. The React
  tab and the example under "`navigator.onLine` is not enough" follow the
  same rule.

- **A date or time field fits its container in iOS Safari.** With the
  native appearance, `.lt-input` with `data-variant` `date`, `time` or
  `datetime-local` stood wider than the form around it. In iOS Safari
  these fields now have `appearance: none`, and the value starts at the
  start of the field.

## 0.39.0 (2026-11-01)

### Added

- **The classes for the parts a template writes itself are in the manifest,
  and in Kotlin.** `lt.card.title` and `lt.toggleGroup.option` were string
  constants on the TypeScript functions alone, so a Kotlin template had to
  write `lt-card__title` as text. Every such constant is now `classes` on the
  builder function in `manifest.json`, and `Lt` has the same names:
  `Lt.card.title`, `Lt.toggleGroup.option` and the rest, each a set with the
  class, so it goes where every other answer goes.

### Fixed

- **A property set on a web component before its registration now reaches
  the attribute.** `dialog.open = true` from a script that ran before
  `defineLt()` became a plain property on the element. Once the element was
  upgraded, that property shadowed the setter: the attribute was never set,
  and no later write reached the setter either, `dialog.open = false`
  included. The components now write such a property through the setter in
  the microtask after the upgrade, and a write made in between wins. This is
  the same gap `whenUpgraded()` closes for the methods.

## 0.38.0 (2026-10-31)

### Breaking

- **One rule, `without-name`, replaces `icon-without-name`,
  `control-without-label`, `tab-list-without-name` and
  `field-without-label`.** A `<!-- lotek-ignore-next -->` naming one of the
  four names now has to name `without-name`. The rule is an error, also for
  a field, which was a warning.

### Added

- **`lotek check` reports every element a screen reader gets no name for**
  (`without-name`): the roles WAI-ARIA 1.2 says must have one, on LO-TEK's
  classes and elements and on every button and link, and what LO-TEK demands
  beyond that, from `name` on an element, a part or a class in the manifest:
  a tab list, a fieldset, a toggle group, a dialog in `<lt-dialog>` without a
  heading, an error summary without a heading with an id. The name is
  computed as the browsers compute it (AccName 1.2), by the same model the
  accessibility check compares with Chromium and Firefox, and a `<title>` in
  an svg counts (SVG-AAM). Where a binding, a template or another part of
  the page could give the name, the rule says nothing.
- **`lotek check` warns about LO-TEK's own English texts on a page in
  another language** (`untranslated-text`): `<lt-toast>`,
  `<lt-connection-status>` and the counts in `<lt-suggestion>` without the
  attribute that replaces the text, and, when the style sheets are given,
  " (required)" and " (optional)" on a label or legend without the CSS
  variable. The language is the nearest `lang`. The manifest has
  `textLanguage`, `texts` on the elements and classes, and `name`, which
  `Manifest` in LO-TEK for Kotlin reads as `textLanguage`, `texts` and
  `named`.

### Changed

- **`lt.errorSummary()` writes the heading's id and the box's
  `aria-labelledby`.** `titleId` is new, and defaults to the box's `id` with
  `-title`, so `lt.errorSummary({ id: "errors" })` names the box after
  `<h2 id="errors-title">`. As with every option of a builder function,
  `lt.setAttributes()` with a set that has no `aria-labelledby` removes one
  the element had. An empty `titleId` counts as none, and one with whitespace
  throws, in TypeScript and in Kotlin; so does an `id` with whitespace,
  which `lt.errorSummary({ id })` accepted before, since the default
  `titleId` is made from it.
- **`lt.connectionStatus()` writes `role="status"` and `aria-live="polite"`**
  on the host, the live region; `lt.setAttributes()` sets them over a role
  the element had.

### Fixed

- **`<lt-field>` keeps an `aria-invalid` the server writes, and `<lt-tabs>`
  an `aria-selected`, when the value is the one the component had
  written.** The components told the server's word from their own by the
  value, and a morph leaves an attribute whose value is already right, so
  the server's `aria-invalid="true"` was taken for the component's own and
  removed. They now mark what they write that differs from the server, in
  `data-lt-written`, which a morph from the server removes; markup that is
  already right, as React renders it, gets no mark. Found by the new model
  tests, which try every order of server updates and user actions.
- **`<lt-tabs>` keeps the user's tab when the server inserts a tab before
  it.** Datastar and idiomorph match links without ids by position, and the
  link the user pressed became the inserted tab. The component now finds
  the user's tab by the panel it points to when a morph has moved or
  dropped the link, and still forgets the selection when the links are
  replaced.
- **`<lt-popover>` puts focus back on the button whatever closes the panel
  with focus in it**: `hide()`, `toggle()`, a click on the button in Safari,
  which gives a clicked button no focus, and the server taking `open`.
  Escape alone did it before, and otherwise the focus was lost to the page.
  A patch that only takes `open` for a moment, while the component puts it
  back, no longer closes and reopens the panel, which took the focus from a
  button in it.
- **`show()` on a `<lt-popover>` the server opened is remembered**, as
  `open = true` is: the next patch without `open` closed the panel, since
  `show()` returned before the setter that remembers it. `hide()` the same.
- **`<lt-suggestion>` filters an open list an update changed under
  `server-controlled` too.** The attribute is about whether the list is open
  and what is highlighted, but the repair returned before the filter, so the
  list showed every option the server sent whatever the user had typed, and
  an emptied list kept its empty message hidden.
- **`<lt-suggestion>` announces a count only for a list that opens.**
  Focusing an empty field over a list with nothing to show announced "No
  matches" for a list that stayed closed. An update that removed
  `prefiltered` counted the options before the morph had replaced them, and
  an update that also locked the field announced the count for a list it
  closed.
- **`<lt-dialog>` names the dialog after its heading again when an update
  removes `aria-label`.** The component did not watch `aria-label`, and the
  dialog was left without a name until something else changed.
- **`<lt-dialog>` no longer reports a close for a dialog that never
  opened.** `dialog-toggle` with `open: false` came when the component
  closed a `<dialog open>` it had never shown.
- **`<lt-session-timeout>` keeps the warning's role and name through an
  update.** A morph of the open warning removed `role="alertdialog"` and
  `aria-labelledby`, which the component had written, and a screen reader
  had a modal dialog without a name until the warning closed.
- **`<lt-session-timeout>` goes on with a warning the renderer replaced
  while it showed**, as `innerHTML` does: focus goes back to where the user
  was, not to the page, and `session-warn` is not sent a second time.
- **`<lt-error-summary>` has a name when it takes focus.** The box moves
  focus to itself when a submission fails, and had no name, so a screen
  reader said only "alert". The template writes the heading's `id` and the
  box's `aria-labelledby`, as it writes `for` and `id` on a field, and the
  recipes on the page do. When the heading has an id and the box no name,
  the component points `aria-labelledby` at it, and follows a heading a
  patch has replaced; when the heading has no id, it says so in the console.
  It never writes an id itself: Datastar and idiomorph replace an element
  whose id the server did not send, so the heading would have got a new one
  on every patch. A blank `aria-label` or `aria-labelledby` counts as
  missing.
- **`<lt-error-summary>` takes focus after an update, not in the middle of
  it.** It moved focus as a morph removed `hidden`, before the morph had
  updated the content, and idiomorph with `ignoreActiveValue` then left the
  content of the focused box as it was: the box showed the previous errors.
  A script that moves focus elsewhere in the same turn keeps it there.
- **`<lt-error-summary>` lets go of focus when it is hidden**, also from a
  link inside it. In Firefox and WebKit the hidden box kept focus, so the
  next errors never reached it.
- **`<lt-connection-status>` is announced in Firefox.** The component made
  the bar a live region as it inserted it, and Firefox then sent no
  live-region text through the accessibility API, so "No connection" was
  never read out. The host is now the live region from the moment it is
  connected, with `role="status"` and `aria-live="polite"` when it has
  neither, and the bar is content inside it. A role the server wrote keeps
  its own politeness. A morph that takes both off gets them back.

The name, and the announcement in Firefox, were found by
`check-accessibility-tree.ts`, which reads what a screen reader is given
through AT-SPI in Chromium and Firefox, against an accessibility contract per
component; the contracts are shown on the component pages, under
"Accessibility". The focus fixes were found by
`lt-error-summary.model.browser.test.ts`, which sends every version of the box
by Datastar, idiomorph and `outerHTML` in every order and checks the
accessibility tree the core computes after each step, and by the code review
of the pull request.

## 0.37.0 (2026-10-26)

### Breaking

- **Fristil is now LO-TEK, and everything is in English.** The package, the
  prefix, the API, the command line, the check, the default texts, the
  documentation and its addresses all have new names. Nothing else about the
  architecture changes: the same markup, written with the new prefix, behaves
  as before. The old packages stay where they are. `@fristil/designsystem` is
  deprecated on npm with a pointer to `@lo-tek/interfaces`, and the last
  version of each old Maven artifact carries a relocation to the new one, so
  Maven and Gradle follow it and warn. Nothing is deleted. **How to update:**
  install `@lo-tek/interfaces`, then replace the names in the tables below.

  | Before | Now |
  |---|---|
  | `@fristil/designsystem` | `@lo-tek/interfaces` |
  | `fristil.sobernetics.no` | `lo-tek.sobernetics.no` (every old address redirects) |
  | `github.com/MarkusAugust/fristil` | `github.com/MarkusAugust/lo-tek` |
  | `fs-button`, `<fs-field>`, every `fs-` class and element | `lt-button`, `<lt-field>`, `lt-` |
  | `--fs-…`, every token and component variable | `--lt-…` |
  | `@layer fristil` | `@layer lotek` (`@layer theme, base, lotek, components, utilities;`) |
  | `fristil-tema` (the theme layer) | `lotek-theme` |
  | `data-fs-boundary` | `data-lt-boundary` |
  | `fs` (the builder object) | `lt` |
  | `defineFs()`, `defineFsField()` and the others | `defineLt()`, `defineLtField()` |
  | `FS_FIELD_TAG`, `FS_FIELD_PARTS` and the others | `LT_FIELD_TAG`, `LT_FIELD_PARTS` |
  | `FsField` and the other classes, `FsEventMap` | `LtField`, `LtEventMap` |
  | `dist/fristil.css` | `dist/lotek.css` (`@lo-tek/interfaces/lotek.css`) |
  | exports `./tema`, `./farge`, `./kontrakt`, `./matrise`, `./tema-sjekk` | `./theme`, `./color`, `./contract`, `./matrix`, `./theme-check` |
  | exports `./fargekontrakt.json`, `./kjerne.wasm` | `./color-contract.json`, `./core.wasm` |
  | source folders `ramme/`, `frittstaende/` (in `lotek takeover`) | `frame/`, `standalone/` |
  | the binary `fristil` | `lotek` |
  | `fristil.tema.json` | `lotek.theme.json` |
  | env `FRISTIL_PACKAGE` | `LOTEK_PACKAGE` |
  | the comment `fristil-ignore-next` | `lotek-ignore-next` |
  | Kotlin `no.fristil`, `Fs`, `Fristil`, `Tag.fs(…)` | `no.lotek`, `Lt`, `Lotek`, `Tag.lt(…)` |
  | Maven `io.github.markusaugust:fristil`, `fristil-kotlinx-html`, `fristil-kommandolinje`, `fristil-gradle-plugin` | `lo-tek-interfaces`, `lo-tek-kotlinx-html`, `lo-tek-cli`, `lo-tek-gradle-plugin` |
  | Gradle plugin `io.github.markusaugust.fristil`, tasks `fristilSjekk`, `fristilTema`, `fristilManifest` | `io.github.markusaugust.lo-tek`, `lotekCheck`, `lotekTheme`, `lotekManifest` |
  | WebJar `webjars/fristil/` | `webjars/lo-tek/` |
  | VS Code `Fristil.fristil-vscode` | `lo-tek.interfaces` ("LO-TEK for VS Code") |
  | IntelliJ `no.fristil` | `no.lotek` ("LO-TEK Interfaces") |
  | rulebook `agent/maler.md` | `agent/templates.md` |

- **The command line has English verbs, flags and recipe keys.** There are
  no Norwegian aliases.

  | Before | Now |
  |---|---|
  | `sjekk`, `sjekk-tema`, `overta`, `tema` | `check`, `check-theme`, `takeover`, `theme` |
  | `--rendret`, `--ut`, `--rammeverk`, `--overskriv=ja`, `--hjelp` | `--rendered`, `--out`, `--framework`, `--overwrite=yes`, `--help` |
  | `--aksent`, `--fare`, `--suksess`, `--advarsel`, `--noytral`, `--besokt`, `--merke1..3` | `--accent`, `--danger`, `--success`, `--warning`, `--neutral`, `--visited`, `--brand1..3` |
  | `--skrift`, `--knapp-hjorner`, `--felt-hjorner`, `--flate-hjorner`, `--knapp-ramme`, `--knapp-vekt` | `--font`, `--button-radius`, `--field-radius`, `--surface-radius`, `--button-border`, `--button-weight` |
  | recipe keys `aksent` … `merke3`, `typografi`, `form` | `accent` … `brand3`, `typography`, `shape` |

- **The check's rule ids are English.** A filter or a suppression on an id
  must use the new one.

  | Before | Now |
  |---|---|
  | `boolsk-med-verdi` | `boolean-with-value` |
  | `deaktivert-med-href` | `disabled-with-href` |
  | `del-flere-ganger` | `part-repeated` |
  | `fane-uten-lenke` | `tab-without-link` |
  | `fanelenke-uten-panel` | `tab-link-without-panel` |
  | `fanerad-uten-navn` | `tab-list-without-name` |
  | `feilmelding-motsier` | `error-text-contradicts` |
  | `felt-uten-kontroll` | `field-without-control` |
  | `felt-uten-ledetekst` | `field-without-label` |
  | `id-fra-komponenten` | `id-from-component` |
  | `ikke-tall` | `not-a-number` |
  | `ikon-uten-navn` | `icon-without-name` |
  | `kontroll-uten-kobling` | `control-without-wiring` |
  | `panel-uten-id` | `panel-without-id` |
  | `tekst-i-ledetekst` | `text-in-label` |
  | `tidsavbrudd-uten-dialog` | `timeout-without-dialog` |
  | `ugyldig-klasseverdi` | `invalid-class-value` |
  | `ugyldig-verdi` | `invalid-value` |
  | `ukjent-attributt` | `unknown-attribute` |
  | `ukjent-element` | `unknown-element` |
  | `ukjent-klasse` | `unknown-class` |
  | `ustylet-klasse` | `unstyled-class` |
  | `ustylet-verdi` | `unstyled-value` |
  | `utgatt-attributt` | `removed-attribute` |
  | `verdi-uten-felt` | `value-without-field` |
  | `duplikat-id` | `duplicate-id` |
  | `id-finnes-ikke` | `id-not-found` |
  | `for-peker-feil` | `for-points-nowhere` |
  | `oppsummering-peker-feil` | `summary-points-nowhere` |
  | `kontroll-uten-ledetekst` | `control-without-label` |
  | `tekst-ikke-koblet` | `text-not-wired` |

  Every message from the check, the components' console warnings and the
  errors the builder functions throw are in English too.

- **The default texts are English.** Each can still be replaced, as before.

  | Before | Now |
  |---|---|
  | «Varsler» | "Notifications" |
  | «Lukk melding» | "Close message" |
  | «Ingen forbindelse. Det du skriver blir ikke lagret.» | "No connection. What you type is not being saved." |
  | «Forbindelsen er tilbake.» | "Connection restored." |
  | «Ingen treff», «Ett treff», «{n} treff» | "No matches", "One match", "{n} matches" |
  | « (påkrevd)», « (valgfri)» | " (required)", " (optional)" |

  **How to update:** a Norwegian page that relied on the defaults sets them
  as the translation page shows.

- **The documentation is in English, at new addresses.** Every old address
  redirects to its new one, and `/components/…` is unchanged.

  | Before | Now |
  |---|---|
  | `/introduksjon/`, `/kom-i-gang/`, `/rammeverk/` | `/introduction/`, `/getting-started/`, `/frameworks/` |
  | `/markup-og-oppforsel/`, `/tilpasning/`, `/tilgjengelighet/` | `/markup-and-behaviour/`, `/customising/`, `/accessibility/` |
  | `/oversettelse/`, `/eget-tema/`, `/typesikker-bruk/` | `/translation/`, `/your-own-theme/`, `/type-safe-use/` |
  | `/editoren/`, `/kommandolinjen/`, `/kodeagenter/` | `/the-editor/`, `/command-line/`, `/coding-agents/` |
  | `/lisens/`, `/veikart/`, `/versjonslogg/` | `/licence/`, `/roadmap/`, `/changelog/` |
  | `/monster/skjema/`, `liste`, `sideskjelett`, `bekreftelse`, `dato`, `tema` | `/patterns/form/`, `list`, `page-skeleton`, `confirmation`, `date`, `theme` |

## 0.36.0 (2026-10-25)

### Brytende

- **Forslagslista står i det øverste laget.** Den var `position: absolute` i
  `<fs-suggestion>`, og en forelder med `overflow`, som kroppen i en dialog,
  klippet den. Nå er lista `popover="manual"`, og komponenten åpner og lukker
  vinduet etter `hidden`, som fortsatt er det som sier om lista er åpen.
  Komponenten legger den rett under feltet, like bred som det.
  `--fs-suggestion-layer` er tatt ut, siden det øverste laget ligger over alt
  uten `z-index`. **Slik oppdaterer du:** ta bort `--fs-suggestion-layer` fra
  egen CSS. `fs.suggestion()` skriver `popover` selv; skriver du markupen for
  hånd, gjør komponenten det.
- **En rettelse fra `diagnoseMarkup` er en liste av endringer.** `Fix` har
  `edits`, hver med `start`, `end` og `text`, i tekstens rekkefølge og uten
  overlapp, i stedet for ett `start`, `end` og `text`. Det samme i Kotlin,
  `Fix(title, edits, preferred)` med `Edit`. Grunnen er «Gi feltet id
  «epost»», som skriver `id` på feltet og `for` på ledeteksten under ett.
  **Slik oppdaterer du:** bruk `fix.edits` bakfra, så posisjonene i de
  første holder. Språkserveren og editorene gjør det alt.
- **Fanene i `<fs-tabs>` er lenker til panelene, ikke knapper.** Raden er en
  `<ul class="fs-tabs__list">` med `<li><a href="#panel">`, og hvert
  `.fs-tabs__panel` har den id-en lenken peker på. Uten JavaScript er raden
  en innholdsfortegnelse, og panelene står etter hverandre under den. Med
  JavaScript skriver komponenten rollene, `aria-selected`, `aria-controls` fra
  `href`, tabbestoppene og `hidden="until-found"` på panelene som ikke er
  valgt, så søk i siden og en lenke til noe inni et panel velger fanen.
  Lenkene har ingen id, og komponenten skriver aldri en, så en oppdatering fra
  serveren kjenner dem igjen og valget står. Hvert valg skrives i adressen,
  som `#sak-vedlegg`, uten ny historikkoppføring, og adressen velger fane når
  siden lastes. En `role="tab"` på noe som ikke er en lenke til et panel, er
  ikke lenger en fane, og komponenten sier fra i konsollen. **Slik oppdaterer
  du:** bytt `<div class="fs-tabs__list">` med knapper til en `<ul>` med
  lenker, gi hvert panel en id og la lenken peke på den.
- **`fs.tabs()` og `Fs.tabs` tar `keys` i stedet for `count`, og `selected`
  er borte.** Nøklene kommer fra dataene, én per fane, og gir panelene
  `${id}-${nøkkel}` og overskriftene `${id}-${nøkkel}-heading`. En nøkkel som
  er tom, har mellomrom eller står to ganger, kaster, likt i TypeScript og
  Kotlin. Den første fanen er utgangspunktet; et annet valg kommer fra
  adressen, fra `hidden="until-found"` på de andre panelene, eller fra appen
  gjennom `selected` og `select()` på elementet. **Slik oppdaterer du:**
  `fs.tabs({ id, count: 3, selected: 1, label })` blir
  `fs.tabs({ id, keys: ["soknaden", "vedlegg", "meldinger"], label })`.
- **`fs.tabs()` og `Fs.tabs` skriver bare lenker, id-er og klasser.** `list`
  har klassen og `aria-label`, `tabs` har `href`, `panels` har `id` og
  klassen, og det nye `headings` har `id` til overskriften i hvert panel.
  Ingen roller, `aria-*`, `tabindex` eller `hidden`: uten JavaScript skal
  raden være en liste med lenker, og en `<section>` med navn ville blitt et
  landemerke. Komponenten
  skriver resten når den registreres. **Slik oppdaterer du:** spre
  `faner.tabs[i]` på en `<a>` i en `<li>`, og `faner.headings[i]` på
  overskriften i panelet.
- **En tom `label` kaster i `fs.tabs()`, i React-inngangen og i `Fs.tabs`.**
  Raden må ha et navn som sier hva fanene velger mellom; uten det sier
  skjermleseren bare «faneliste». `label` sjekkes før `keys`, med samme
  melding i TypeScript og Kotlin. **Slik oppdaterer du:** gi raden et navn,
  som `label: "Deler av saken"`.
- **`fs.tabs()` i `@fristil/designsystem/react` gir hele tilstanden.** Den tar
  `selected` (standard 0) og skriver rollene, `aria-selected`, `aria-controls`,
  `tabIndex`, `hidden` og `aria-labelledby` fra panelet til lenken, som får id
  `${id}-${nøkkel}-tab`. `item` gir `role="presentation"` til hvert `<li>`.
  Da har komponenten ingenting å skrive når den registreres, og React
  hydrerer uten avvik. `hidden` er boolsk, fordi React 19 skriver
  `hidden="until-found"` som `hidden=""`; søk i siden åpner derfor ikke et
  skjult panel i en React-app. Har markupen `aria-selected` fra serveren,
  gjelder den når siden lastes, og adressen velger ingen fane. **Slik
  oppdaterer du:** importer `fs` fra `@fristil/designsystem/react` og spre
  `faner.item` på `<li>`.
- **`fs.suggestion()` og `Fs.suggestion` tar `keys` i stedet for `count`.**
  Alternativene får id fra nøkkelen, `${id}-option-${nøkkel}`, ikke fra
  plassen i lista, så en oppdatering fra serveren kjenner dem igjen. Antall
  nøkler avgjør om tommeldingen har `hidden`, som `count` gjorde. Nøklene
  sjekkes som i `fs.tabs()`. **Slik oppdaterer du:**
  `fs.suggestion({ id, count: kommuner.length })` blir
  `fs.suggestion({ id, keys: kommuner.map((k) => k.nr) })`.

### Nytt

- **Forslagslista har et navn**, fra ledeteksten. `fs.suggestion()` gir
  ledeteksten id `${id}-label` og lista `aria-labelledby` mot den. Kommer
  markupen uten, gjør komponenten det samme, og står ledeteksten rundt
  feltet, får lista teksten som `aria-label`, uten å skrive id på ledeteksten.
- **`fs.suggestion({ pending: true })` skriver `aria-busy="true"` på lista**,
  og stilarket skjuler «Ingen treff» mens det står.
- **Ti regler i kjernen om det malen må skrive selv**, for at komponentene
  skal virke uten JavaScript og overleve en oppdatering fra serveren, i
  `fristil sjekk`, språkserveren, VS Code og IntelliJ: `kontroll-uten-kobling`
  (ledeteksten har verken `for` mot feltet eller står rundt det, med rettelsen
  «Gi feltet id «navn»» fra feltets `name`), `panel-uten-id` i
  `<fs-popover>`, `fanelenke-uten-panel`, `fane-uten-lenke` (`role="tab"` på
  noe som ikke er en lenke), `fanerad-uten-navn` (med rettelse),
  `tekst-i-ledetekst` (hjelpetekst eller feilmelding inni `<label>`),
  `verdi-uten-felt` (`data-value` uten `.fs-suggestion__value`, og omvendt),
  `feilmelding-motsier` (`hidden` på feilmeldingen ved siden av
  `aria-invalid="true"`), `utgatt-attributt` (`invalid`, `required-marker` og
  `control-id` på `<fs-field>`, med rettelse og beskjed om hva som gjelder i
  stedet) og `id-fra-komponenten` (en id komponenten lagde selv, kopiert inn
  fra DevTools; bare i markupmodus). Reglene tier der malen avgjør markupen,
  også ved en bundet id som `:id`, `th:id` eller `asp-for`. Hver bygde side
  i dokumentasjonen gir null funn, også hver forhåndsvisning lest som markup,
  og en vaktpost i bygget krever det.
- **Manifestet sier hvilke deler som må ha id fra serveren**, `stableId` på
  delen, og hvilke attributter som er tatt ut av et element, `removed` med
  beskjeden. Begge er tillegg; `schemaVersion` er fortsatt 1.
- **`fs.progress({ valueText })`** skriver `aria-valuetext`, som skjermleseren
  leser i stedet for prosenten: «Steg 3 av 7» sier mer, og `max` leses sjelden
  opp.
- **Snippetene har id-en som tabbestopp**, og `for` og `href` følger med. Og
  `live-templates.xml` i pakken har de samme oppskriftene som live templates
  for IntelliJ, med id-en som variabel.

### Rettet

- **Hvert alternativ i forslagslista har `aria-selected` fra starten.**
  Komponenten skrev det først når lista ble lukket, så alternativene serveren
  sendte, sto uten fram til da, mens resten av lista hadde det.
- **`<fs-popover>` skriver aldri id på panelet.** Den lagde en når malen ikke
  hadde skrevet en, og Datastar og idiomorph byttet da ut panelet ved neste
  oppdatering, med fokus og det brukeren gjorde i det. Nå beholdes panelet.
  Uten id kan knappen ikke kobles til panelet med `aria-controls`, og
  komponenten sier fra i konsollen. Byttes panelet ut mens det står åpent
  fordi id-en fra serveren endret seg, sier komponenten også fra, som
  `<fs-field>` gjør. Oppskriften har id på panelet og merker ingen forskjell.
- **`server-controlled` satt etter et klikk lot ikke serveren flytte fanen
  med bare `hidden`.** `aria-selected` komponenten selv hadde skrevet, ble
  regnet som serverens ord. Nå gjør komponenten det samme som når serveren
  svarer på et klikk, og attributtet kan også fjernes igjen mens siden lever.
- **Søk i siden velger fanen også i faner i faner.** Komponenten venter til
  nettleseren er ferdig med å avdekke treffet før den skriver raden; før
  stoppet Chromium og WebKit før det ytre panelet.
- **Serverens `aria-selected` vinner over adressen når siden lastes.** En
  React-app rendrer på serveren uten å se fragmentet, og valgte komponenten
  fra adressen før React hydrerte, meldte React avvik. Peker adressen på en
  annen fane i raden, rettes den til den valgte.
- **`hidden` skrives tilbake i formen serveren brukte**, `hidden=""` eller
  `hidden="until-found"`, og i én form per rad.
- **Før registrering viser `tabs.css` panelet adressen peker på**, eller
  panelet med det inni, i stedet for alltid det første, så innholdet ikke
  hopper når komponenten registreres. Serverens `hidden` går foran, og under
  `server-controlled` vises det første. Regelen står bak
  `@media (scripting: enabled)`: uten JavaScript vises alle panelene.

## 0.35.0 (2026-10-22)

### Brytende

- **`<fs-field>` og `<fs-suggestion>` skriver aldri id på feltet.** Datastar
  og idiomorph kjenner igjen et element på id, og et felt med en id serveren
  ikke sendte, ble byttet ut ved neste oppdatering, med fokus og det brukeren
  hadde skrevet. Nå er det malen som skriver `for` på ledeteksten og `id` på
  feltet, som HTML uansett krever for at feltet skal ha et navn før skriptet
  har kjørt, eller som legger ledeteksten rundt feltet. Komponenten skriver
  `for` fra feltets id når ledeteksten ikke står rundt feltet. Et felt uten id
  med ledeteksten ved siden av gir en advarsel i konsollen. Hjelpeteksten,
  feilmeldingen, lista og alternativene får fortsatt id av komponenten når de
  mangler: byttes de ut, kobler komponenten dem på nytt, og det markerte
  alternativet gjenfinnes på teksten. **Slik oppdaterer du:** skriv `for` og
  `id` i malen, eller legg `<label>` rundt feltet.
- **`invalid`, `required-marker` og `control-id` er tatt ut av `<fs-field>`.**
  Feltet er ugyldig når feilmeldingen synes, altså har tekst og står uten
  `hidden` og uten `display: none` (som `data-show` i Datastar setter), eller
  når serveren har skrevet `aria-invalid` på feltet. Komponenten rører aldri
  `hidden` på feilmeldingen; før skjulte den en feilmelding serveren hadde
  rendret synlig, fordi verten manglet `invalid`. Påkrevd-merket står som
  `data-required` på ledeteksten, og vises da også uten JavaScript.
  `control-id` fikk komponenten til å skrive en id serveren ikke sendte.
  **Slik oppdaterer du:** `<fs-field invalid>` blir en synlig `.fs-error-text`
  (i Datastar `data-attr:hidden="!$ugyldig"` på feilmeldingen framfor
  `data-attr:invalid` på verten), `required-marker="x"` blir
  `data-required="x"` på `<label>`, og `control-id` blir `id` på feltet.
  Egenskapene `invalid`, `requiredMarker` og `controlId` er borte, og
  React-typene i `react-jsx` er oppdatert.
- **`<fs-suggestion>` viser alltid teksten i feltet.** Før skrev den
  `data-value` inn i det synlige feltet, så brukeren som valgte Bergen, så
  «4601», og skjemaet sendte koden under feltets `name`. Nå får et skjult
  `.fs-suggestion__value` koden når serveren har skrevet det, og
  `suggestion-select` har både `value` og `label`. Tilbakestilles skjemaet,
  følger koden teksten: serverens når teksten er serverens, ellers det
  valgte, ellers alternativet med den teksten, ellers ingen. **Slik
  oppdaterer du:**
  skal skjemaet sende koden, legg inn `<input class="fs-suggestion__value"
  type="hidden" name="…">`, eller les `evt.detail.value`.
- **`.fs-suggestion__field` er borte, og statuselementet har verken
  `aria-live` eller `data-ignore-morph`.** Feltet, lista, tommeldingen og
  statuselementet står rett i `<fs-suggestion>`, som selv gir lista plassen
  under feltet. `role="status"` gir `aria-live="polite"` av seg selv, og
  tømmer en oppdatering statuselementet, skriver komponenten antallet på
  nytt (ikke under `prefiltered`, der det nye antallet kommer rett etter),
  så Datastars `data-ignore-morph` trengs ikke, og det samme gjelder med
  htmx. Tommeldingen trenger ikke `hidden`: stilarket skjuler den sammen
  med lista. `fs.suggestion()` gir ikke lenger `field`. **Slik oppdaterer
  du:** ta bort `<div class="fs-suggestion__field">` og `{...forslag.field}`
  rundt feltet, og `aria-live`, `data-ignore-morph` og `hidden` på de to
  elementene.

### Lagt til

- **`<fs-tabs>` og `<fs-popover>` sier fra når en patch byttet ut
  elementene fordi serveren ikke skrev id.** Datastar og idiomorph morfer
  ikke et element med id inn i et uten: det gamle fjernes og serverens
  settes inn. Lager komponenten id-ene selv, som den gjør for bar markup,
  byttes fanene og panelet ut ved neste patch som sender området på nytt, og
  fanevalget og fokus er borte. Nå kommer det én advarsel i konsollen i det
  øyeblikket det skjer, med beskjed om å skrive id i malen. Sider som aldri
  patcher, eller patcher smalt, får ingen advarsel. Reprodusert mot Datastar
  v1.0.4 i `fs-tabs-morph.browser.test.ts`, som kjører den ekte bundlen.
- **`<fs-field>` og `<fs-suggestion>` sier fra når en oppdatering byttet ut
  feltet fordi id-en fra serveren endret seg** mellom to rendringer, som når
  malen lager id-en av et tilfeldig tall eller en teller, og det brukeren
  hadde skrevet, gikk tapt.
- **`<fs-field>` og `<fs-suggestion>` sier fra når `for` på ledeteksten
  pekte på en annen id enn feltets.** Komponenten skriver den om, men uten
  JavaScript hadde feltet da ingen ledetekst.
- **`fs.suggestion()` gir det skjulte feltet for koden som `value`**, og
  `.fs-suggestion__value` er en ny del i manifestet og i begge editorene.
  Komponenten sender `input` og `change` på feltet når den skriver eller
  tømmer koden, så `data-bind` i Datastar ser den; de bobler ikke, så en
  `data-on:input` på verten utløses ikke av dem.
- **`<fs-suggestion>` går til første og siste alternativ med PgUp og PgDn.**
  Home og End røres ikke; de flytter markøren i teksten.
- **`idOrFallback` sier også at en ny id per rendring bytter ut
  elementene** ved neste patch.

### Rettet

- **`<fs-suggestion>` mistet markeringen når serveren sendte lista på
  nytt.** Alternativene får id av komponenten, og en oppdatering bytter dem
  ut med nye id-er. Markeringen gjenfinnes nå på teksten.
- **`<fs-suggestion>` valgte bare på `mousedown`.** Hjelpemidler som
  aktiverer et element, sender `click`, og den valgte da ingenting. Nå skjer
  valget på `click`, og `mousedown` holder bare fokus i feltet.
- **`<fs-suggestion>` åpnet lista og endret verdien i et felt med
  `readonly`.** Nå åpner et felt med `readonly` eller `disabled` ikke lista.
- **Et alternativ med `aria-disabled="true"` kunne velges.** Nå vises det,
  men hoppes over av piltastene og kan ikke velges med mus.
- **Enter under en IME-komposisjon valgte det markerte alternativet.** Nå
  hører tastene til komposisjonen.
- **`<fs-popover>` lukket vinduet etter en patch fra en mal uten
  `popover`.** Morfingen tok `open` på verten og `popover` på panelet i
  samme omgang. Komponenten lukket panelet, gjenåpnet det i neste mikrotask,
  og først etterpå kom `toggle` med «closed» fra lukkingen, som en egen
  oppgave. Den ble tatt som brukerens lukking. Nå gjelder `toggle` bare når
  den stemmer med panelets faktiske tilstand.

### Endret

- **«Markup og oppførsel» sier hvilke id-er som overlever en oppdatering.**
  Felt og forslagsfelt får `for` og `id` fra malen, fanene og
  sprettoppvinduet trenger id fra serveren når hele området sendes på nytt,
  og id-er i en løkke lages av en nøkkel i dataene, aldri av indeksen eller en
  teller. Regelbøkene i `agent/` og sidene for felt, forslagsfelt og faner
  sier det samme. Før sto det at `outer` morfer og at malen ikke trenger gjøre
  noe, og det holdt bare for markup fra byggefunksjonene.

## 0.34.0 (2026-10-18)

### Brytende

- **`hidden` på `<fs-error-summary>` er et flagg i JSX-typene.** `hidden`
  kom fra `HTMLAttributes` som `boolean`, så `hidden={false}` kompilerte,
  mens React 18 skriver det som `hidden="false"` på en web component, som er
  sant: boksen ble aldri vist. Typen er nå `true | undefined`, som `open` på
  `<fs-dialog>`, slik regelboka for React sier om hvert boolske attributt på
  en web component. `fs.errorSummary().host` sendte alt `true` eller
  ingenting.
  Det er brytende for den som skrev `hidden={!harFeil}` eller
  `hidden={false}`: det kompilerte, og i React 19 virket det, siden React 19
  setter egenskapen `hidden` i stedet for attributtet. Skriv
  `hidden={harFeil ? undefined : true}`, eller bruk
  `fs.errorSummary({ count }).host`, som sender det riktig.
- **`fristil sjekk` meldte grønt for en tom fil og en tom side.** Bare tom
  standard inn ga feilkode. En tom fil, og en adresse som svarte 200 med tom
  HTML, ga «Markupen stemmer» og 0, så en CI-linje mot en side som rendret
  tomt ble grønn. Nå gir en adresse med tom side feilkode, og det gjør også
  filer som alle er tomme. Én tom fil blant flere, som en tom partial i et
  glob, er fortsatt ikke en feil.
  En CI-linje som var grønn mot en tom side, blir rød med denne versjonen.

### Lagt til

- **`setAttributes` og typen `ReactSet` fra `/react`.** `fs.setAttributes`
  derfra er den samme funksjonen, for sett med `className`, `htmlFor` og
  `tabIndex` som tall. Hovedinngangen eksporterer `rememberManaged`, som
  `/react` bruker for å gi et omdøpt sett de samme forvaltede navnene; den
  er ikke ment for apper.
- **Regelen `del-flere-ganger` i `fristil sjekk`, editoren og
  `diagnoseMarkup`.** En del med det nye feltet `unique` i manifestet som
  står mer enn én gang, gir en advarsel: et `<fs-field>` med to kontroller,
  to hjelpetekster i ett felt, en `fs-table` med to `<caption>`. `unique`
  står på delene der en til er en feil og ikke vanlig innhold, og leses av
  `Part` i Kotlin og `Part` i TypeScript. Regelen leser `parts` på
  elementene og klassene i manifestet, så en ny del med `unique` sjekkes
  uten en egen regel. Et treff inni en nøstet vert av samme slag hører til
  den, det som står i en `<template>` teller ikke, og står det malsyntaks i
  verten, sier regelen ingenting.
- **`tbody` i `fs-table` kan stå flere ganger** i manifestet, som HTML
  tillater.
- **`Fristil.manifest.builders` i Kotlin-pakken.** Hver byggefunksjon med
  valgene (`name`, `required`, `type` som `values`, `flag`, `text`,
  `number` eller `textList`, og `description`) og formen på svaret
  (`attributes`, `text`, `values`, `list` eller `group`). Tabellen
  generatoren bak `Fs` bruker er fortsatt utelatt. TypeScript-typen
  `Manifest` har fått `builders` med samme form.
- **`Fristil.buildTheme(oppskrift)` og `Fristil.inspectTheme(css)` i
  Kotlin-pakken.** Temaet kunne før bare bygges med `fristil tema` og
  Gradle-oppgaven `fristilTema`. Oppskriften er JSON-teksten `fristil tema`
  leser, med norske eller engelske nøkler, og svarene `Theme` og
  `ThemeReport` har de samme feltene som `CoreTheme` og `CoreThemeReport`
  i TypeScript. Fargekontrakten ligger nå i jar-en, som manifestet.
- **Manifestet har en `tokens`-seksjon.** Avstandsskalaen, brekkpunktene
  og containerbreddene fra `tokens.ts`, fargefamiliene, rollene og lagene
  med hva hver er til, hvert `--fs-color-*`-navn, og komponentvariablene
  per komponent med standardverdien stilarket faller tilbake på. Fargene
  står som akser og navn, ikke som verdier, siden et tema kan ha andre
  verdier enn Fristils egne. `ManifestTokens` i Kotlin leser det samme.
  `schemaVersion` er fortsatt 1, og `tokens` i Kotlin er `null` i et manifest
  fra før denne versjonen. Beskrivelsene av familiene, rollene og
  lagene eksporteres også fra `@fristil/designsystem/tokens`, som
  `FAMILY_DESCRIPTIONS`, `ROLE_DESCRIPTIONS` og `LAYER_DESCRIPTIONS`.
- **Manifestet sier hva hver klasse tar som innhold, og hvilke deler den
  består av.** Hver klasse i `classes` har `content`, med samme ord som
  delene til elementene: `text`, `free`, `parts` eller `none`. Klassene med
  en fast struktur, som `fs-table`, `fs-list` og `fs-toggle-group`, har
  `parts` med `selector`, `description`, `content`, `multiple` og
  `optional`, og en klasse som bare er en del av en annen komponents
  markup, som `fs-card__title`, peker på forelderen med `partOf`.
  `schemaVersion` er fortsatt 1. I Kotlin har `ManifestClass` fått
  `content`, `partOf` og `parts`, og `content` er `null` i et manifest fra
  før denne versjonen, så IntelliJ kan lese manifestet til en eldre pakke.

### Endret

- **Pakken sender med kildene kartene peker på.** `dist` har kildekart og
  deklarasjonskart, og de for `fs`, `/react`, `/register`, `/dom`,
  `/diagnostics` og kommandolinja pekte på fjorten filer i `src` som ikke var
  med i tarballen, så «gå til definisjon» og et stakkspor derfra landet i en
  fil som ikke fantes. `src/*.ts`, `src/diagnostics`, `src/jsx` og
  `src/vocabulary` følger nå med, som `src/components` alt gjorde, og
  byggesteget krever at hvert medsendt kart peker på en fil i pakken.
- **Regelboka for maler sier at Kotlin-pakken ligger på Maven Central.**
  `agent/maler.md` sa at `io.github.markusaugust:fristil` og Gradle-pluginen
  måtte bygges fra kildekoden. Begge ligger på Central fra 0.33.0, med samme
  versjon som npm-pakken, men ikke hver npm-versjon går dit. Regelboka ber
  derfor agenten bruke den nyeste versjonen som finnes på Central, og aldri
  skrive en den ikke har sett der.

### Rettet

- **`<fs-error-summary>` tar fokus også i React.** React gir fokus tilbake
  til elementet som hadde det før en commit, og boksen flyttet fokus inne i
  den samme commiten. Fokus endte derfor på innsendingsknappen i Chromium og
  Firefox, og på feltet i alle tre motorene når skjemaet ble sendt med Enter,
  både når boksen ble satt inn og når `hidden` ble tatt bort. Boksen tar nå
  fokus én gang til etter commiten, hvis det gikk tilbake dit det var. Har et skript flyttet fokus
  til noe annet, står det. En React-app som viser boksen mens brukeren står
  i et felt, for eksempel ved `blur`, merker at fokus nå flyttes dit, slik
  det alltid har gjort uten React.
- **Et merke, en etikett, en knapp eller en lenke i et kort strekkes ikke
  lenger til hele bredden.** `.fs-card` er en flekskolonne, så
  `<span class="fs-badge">Innvilget</span>` ble et bånd tvers over kortet,
  slik eksempelet på komponentsiden viste. Avsnitt, lister og bilder
  strekkes som før.
- **`fristil lsp` leter ikke over arbeidsområdet for en fil utenfor det.**
  Letingen etter manifestet stoppet ved rota av arbeidsområdet fila lå
  under, men for en fil utenfor det, som en kladdefil, og for hver fil når
  editoren ikke ga noe arbeidsområde, som Neovim uten treff på
  `root_markers`, fantes ingen rot å stoppe ved, så den gikk helt til rota
  av filsystemet og tok en pakke i hjemmemappa som prosjektets. Nå letes det
  ikke fra en slik fil: den sjekkes mot manifestet ved rota av
  arbeidsområdet, om det har et, ellers mot pakkens, slik Editoren-siden og
  IntelliJ-pluginen alt sa.
- **Tagnavnene er typet fra `/register` og `/react-jsx` alene.** Typesikker
  bruk-siden sa at hendelsestypene følger med hver inngang til
  web-komponentene, men `HTMLElementTagNameMap` ble bare utvidet i
  komponentfilene, og `/register` og `/react-jsx` tar dem ikke med i typene.
  Da var `document.querySelector("fs-dialog")` et `Element`, og lytteren på
  det fikk `Event` uten `detail`, så mønsteret på siden var en typefeil. Kartet
  over tagnavnene står nå i `events.ts`, som hver inngang alt tar med, så
  `querySelector("fs-dialog")` gir `FsDialog | null` fra alle tretten
  inngangene, også hver komponentinngang for de andre komponentene. Bygget
  kompilerer en fil per inngang, med bare den importen, så det ikke kan gli
  tilbake.
- **`fs.setAttributes` fra `/react` skriver `class` og `for`, og rydder.**
  Funksjonen var hovedinngangens, mens settene fra `/react` har `className`
  og `htmlFor`, så den skrev attributtene `classname` og `htmlfor`, og fant
  ikke byggefunksjonen bak det omdøpte settet: `aria-invalid` ble stående
  etter at feltet var rettet, uten advarsel. Nå oversettes navnene tilbake
  før de settes, `tabIndex` blir `tabindex`, og settet rydder det samme som
  fra hovedinngangen.
- **`engines` slipper ikke lenger inn Node 21 og 22.0–22.2.** Kjernen lastes
  med `process.getBuiltinModule`, som kom i Node 20.16 og 22.3, men
  `>=20.16` tok med versjonene mellom, og der sa feilmeldingen at Node 22.1
  var eldre enn 20.16. Kravet er nå `^20.16.0 || >=22.3.0`, og meldingen
  nevner begge grensene. Oppføringen under 0.32.0 som sier «20.16 eller
  nyere», gjelder med dette unntaket.
- **Regelboka for React og Kodeagenter-siden sa at `react-jsx` stopper en
  variant som ikke finnes.** `react-jsx` typer attributtene på
  web-komponentene, og ingen av dem har en variant. Det er
  `fs.button({ variant })` som gjør en ukjent variant til en kompileringsfeil,
  med eller uten `react-jsx`, og en håndskrevet `className` eller
  `data-variant` ser ingen av dem, og heller ikke `fristil sjekk`, som leser
  `class`, ikke `className`. Begge tekstene sier nå hva som fanger hva, og
  at det håndskrevne skal erstattes av byggefunksjonene.
- **`defineFs*` kaster ikke når klassen alt er registrert under et eget
  navn.** `defineFsToast("app-toast")` fulgt av `defineFs()` ga
  NotSupportedError på `fs-toast`, siden en konstruktør bare kan stå i
  registeret én gang, og `<fs-session-timeout>` og `<fs-connection-status>`
  ble aldri registrert. Nå registreres en underklasse under det andre navnet,
  så begge navnene virker og flere kall er ufarlige, slik dokumentasjonen
  sier. `tagName` er dessuten typet som `string`. Før var typen standardnavnet,
  så TypeScript avviste `defineFsToast("app-toast")` før det kom så langt.
- **`<fs-toast>` flytter fokus riktig også i en skyggerot.** Komponenten
  leste `document.activeElement`, som peker på skyggeverten når regionen
  står i en skyggerot, slik hver forhåndsvisning i dokumentasjonen gjør. Da
  så det ut som om ingen melding hadde fokus: lukket brukeren meldingen med
  Enter, falt fokus til `body` i stedet for til meldingen ved siden av eller
  dit det kom fra, og det samme skjedde ved `clear()`. Fokus leses nå fra
  komponentens egen rot. `<fs-session-timeout>` husker hvor fokus sto før
  varselet enten feltet står i siden eller i samme skyggerot som
  komponenten, så det får fokus tilbake også når nettleseren ikke setter det
  dit selv.
- **README sier hva et eget tagnavn gir.** Den lovet at du bestemmer «hva
  det skal hete», men stilarkene til `<fs-field>`, `<fs-tabs>`,
  `<fs-popover>`, `<fs-dialog>` og `<fs-suggestion>` er skrevet for
  `fs-*`-navnene, så en komponent under et annet navn mistet `display`-regelen
  på verten, og `<fs-dialog>` også plasseringen av en dialog som står åpen
  før den er modal. README sier nå at oppførselen følger med navnet, men
  ikke stilen, og hvilke fire komponenter som setter klassen sin selv.
- **`popover-toggle` er beskrevet slik den sendes.** Beskrivelsen i
  `events.ts` og `web-types.json` sa «Panelet åpnet eller lukket seg», men
  hendelsen kommer bare når brukeren åpner eller lukker panelet, og fra
  `show()`, `hide()` og `toggle()`. Settes `open` som egenskap eller
  attributt, som React 19 og Datastars `data-attr:open` gjør, kommer ingen
  hendelse, ellers hadde Datastar-oppskriften fått sitt eget signal i retur.
  Popover-siden skiller nå `meny.open = false` fra `hide()`.
- **Regelboka for maler lovet at `<fs-tabs>` husker fanevalget etter enhver
  patch.** Den nevnte `innerHTML`, htmx og Turbo, men valget er knyttet til
  selve knappen og overlever bare en morfing som beholder elementene, som
  Datastars `outer`, htmx med idiomorph og Turbo 8 med morfing. Bytter
  patchen ut nodene, følger komponenten markupen. Regelboka sier nå hvilke
  patcher som beholder valget, og at serveren ellers må skrive det selv
  eller bruke `server-controlled`.
- **Regelbøkene sa at markupen i en `ramme`-komponent står der uansett.**
  «Kom i gang» og «Rammeverk» ble rettet i 0.33.0, men ikke teksten i
  generatoren, så alle seks regelbøkene manglet unntaket: Tabs viser bare det
  første panelet og Suggestion skjuler lista til de er registrert.
- **React-oppskriften på Dialog-siden og mønsteret «Bekreft en handling»
  tømmer `returnValue` før `showModal()`.** «Ren HTML»- og Astro-fanene
  fikk tømmingen i 0.33.0, men React-fanen, mønstersiden og demoen åpnet
  dialogen med den gamle verdien stående. Ble dialogen åpnet igjen etter en
  «Slett» og lukket uten knapp, fikk `close`-lytteren «slett» på nytt og
  slettet igjen.
- **`fristil sjekk-tema` og `inspectTheme` hoppet over en nøstet blokk som
  begynner med et element og et kolon.** `html:not([data-theme="light"]) { … }`
  eller `body:has(…) { … }` inni en `@media`, et `@layer` eller en annen
  blokk ble lest som deklarasjonen `html`, og den slukte alt fram til neste
  semikolon, blokkene etter den med. Et tema med et brudd der fikk «Temaet
  holder hvert løfte». Nå leses blokka som en regel, slik nettleseren gjør.
- **`fristil sjekk-tema` og `inspectTheme` leste
  `@media not (prefers-color-scheme: dark)` som mørkt tema.** Blokka gjelder
  i lyst tema, og Fristils egne lyse verdier ga brudd. `not` snur nå
  mediespørringen, også skrevet med en medietype, som `not all and (…)` eller
  `not screen and (…)`, og blokka kontrolleres bare som lys. Med en annen
  medietype, som `not print and (…)`, gjelder blokka skjermen i både lyst og
  mørkt tema, og den kontrolleres som en blokk uten betingelse.
- **`fristil sjekk-tema` og `inspectTheme` meldte systemfargene som feil.**
  `--fs-color-disabled-surface`, `--fs-color-disabled-text` og
  `--fs-color-overlay` er ingen celle, men ble lest som familien `disabled`
  med roller som manglet, og som et token systemet ikke har. En overstyring
  skrevet på hver temagrense, slik dokumentasjonen ber om, ga feilkode, og
  det gjorde Fristils egen `tokens.css` også, med tolv problemer. Nå hopper
  sjekken over dem: de lover ingen kontrast.
- **Et tema uten farger fra `fristil tema` ga feilkode i `fristil sjekk-tema`.**
  Et tema med bare skrift og form fikk «Fant ingen --fs-color-*-verdier»,
  og `inspectTheme` meldte det som et problem, enda dokumentasjonen sier at
  et tema laget med `tema` holder kravene. Nå svarer sjekken at det ikke er
  noen kontrast å kontrollere, uten feilkode. En fil uten noen
  `--fs-*`-verdier gir fortsatt feilkode.
- **En `fs-progress` med `value` viste ikke fyllet i høykontrastmodus.**
  Den fylte delen leste `currentColor`, og modusen tvang bakgrunnen på
  pseudoelementet tilbake til `Canvas`, så stolpen så tom ut uansett hvor
  langt den hadde kommet. Fyllet tegnes nå i `Highlight` rett på
  `::-webkit-progress-value` og `::-moz-progress-bar`.
- **Klassen på et avsnitt i `fs-card` og `fs-alert` vinner over
  komponenten.** `.fs-card p` og `.fs-alert p` slo klassene på avsnittet på
  spesifisitet. I et kort virket ikke `--fs-paragraph-line-height`, en
  `fs-card__title` som var en `<p>` fikk artikkelens linjehøyde, og
  `fs-help-text` og `fs-error-text` mistet marginen i toppen, også i en
  melding. Reglene teller nå bare elementet, så et avsnitt uten klasse ser
  ut som før.
- **En besøkt `fs-link` skifter farge under musa.** `:hover` sto før
  `:visited` med samme spesifisitet, så besøktfargen vant og hover-fargen
  kom aldri. Rekkefølgen er snudd.
- **Ringen rundt `fs-avatar` vises over bildet.** Den var en `box-shadow`
  innover, og en slik skygge males under innholdet, så et bilde dekket den
  helt og ringen fantes bare med initialer. Den er nå en `outline` innover,
  også i `fs-avatar-stack`, der skyggen utenfor fortsatt skiller bildene, og
  hver avatar i stabelen males for seg, så ringen til den bak ikke skinner
  gjennom bildet til den foran.
  En slik `outline` slår nettleserens egen fokusmarkering, så en
  `fs-avatar` som er en knapp får `--fs-focus-ring` på `:focus-visible`, og
  i en stabel løftes den med fokus over naboene så fokusringen vises hel.
- **`--fs-skeleton-radius` virker på `data-variant="text"`.** Tekstlinjene
  hadde en fast radius og leste ikke variabelen. Standarden der er
  fortsatt `var(--fs-spacing-0-5)`, og tabellen på siden sier det.
- **Et langt valg i `fs-select` med `data-picker="styled"` ble ikke
  klippet.** Regelen som klipper det, treffer `<selectedcontent>`, og
  kommentaren sa at nettleseren lager elementet selv. Det gjør den ikke, så
  med markupen på siden ble et langt valg brutt over flere linjer, og feltet
  ble høyere. Komponentsiden sier nå at
  `<button><selectedcontent></selectedcontent></button>` må stå først i
  `<select>`-en for at valget skal klippes.
- **Siden om `fs-textarea` sa at `rows` virker som før.** Minstehøyden er
  litt under tre rader, så `rows="1"` og `rows="2"` gir det samme feltet.
  Siden sier nå hvor grensen går, og at `--fs-textarea-min-height: 0` lar
  `rows` bestemme alene.
- **`fristil tema oppskrift.json --ut tema.css` skrev ingen fil.** Uten
  likhetstegn ble `--ut` og `tema.css` lest som to filnavn etter
  oppskriften og ignorert. Temaet gikk til utdata, og kjøringen avsluttet
  med 0. På samme måte forsvant `--aksent #f00` bak fargen i fila. Nå stopper
  `tema` og ber om likhetstegn, slik `overta` og `agent` gjør, og mer enn én
  oppskriftsfil gir også feilkode. `overta` og `agent` stopper dessuten på et
  ukjent flagg med likhetstegn, som `--utt=src/ui` eller `--rammverk=react`,
  i stedet for å bruke standarden.
- **`fristil tema` leser oppskriften som `JSON.parse`.** Sto en nøkkel to
  ganger, vant den første, mens `JSON.parse` lar den siste vinne. Tall som
  `0700` og `1.` og et rått kontrolltegn i en streng ble godtatt, og en fil
  med svært dyp nesting stoppet den kjørbare fila med «stack overflow». Nå
  vinner den siste verdien, slike tall og strenger gir «er ikke gyldig
  JSON», og det gjør også mer enn 128 objekter og lister inni hverandre.
- **Tall i temaet og manifestet skrives som `String(tall)` i JavaScript.**
  `1e-7` ble `0.0000001` og `1e21` ble `1000000000000000000000`, og et
  uendelig tall ble `inf`. Nå får de eksponent, som `1e-7` og `1e+21`, og
  `Infinity` heter `Infinity`. I manifestet blir et uendelig tall `null`,
  som i `JSON.stringify`. Vanlige tall skrives som før.
- **Meldingen for `aria-controls` som peker på en id som ikke finnes, slutter
  ikke lenger med et mellomrom.** Det sto igjen etter «styrer.», i
  `fristil sjekk`, i editoren og som to mellomrom før regelnavnet i
  `assertFristil`.
- **En BOM først i en fil eller side gir ikke lenger en kolonne for mye.**
  `fristil sjekk` talte U+FEFF som et tegn på linje 1, så kolonnen var én
  mer enn editoren viser. For en adresse svarte `npx` riktig, fordi Node
  fjerner BOM-en, mens den kjørbare fila og `java -jar` ga én kolonne mer.
  Nå fjernes den for filer, standard inn og adresser i alle verter.
- **Språkserveren og `fristil sjekk` regner `\r` som linjeskift.** Bare
  `\n` delte linjer, så et dokument med `\r`-linjeskift ble én lang linje,
  og en editor som sender bufferen slik den er, som Neovim med
  `fileformat=mac`, fikk funnene og hurtigrettelsene på feil sted. Nå er
  `\n`, `\r\n` og `\r` alene linjeskift, som LSP krever. Linje og kolonne i
  `diagnosePage`, `assertFristil` og `fristil sjekk` følger samme regel.
  Hurtigrettelsen «Sett inn en ledetekst» gir også `<label>` sin egen linje
  med samme innrykk når linjeskiftene er `\r`.
- **Eksempelet på siden om Kotlin viste feil regelnavn.** Funnet for en
  `for` som peker på en id som ikke finnes, sto med `[for-peker-feil]`, men
  regelen heter `id-finnes-ikke`. `for-peker-feil` gjelder en `for` som
  peker på et element som ikke kan ha ledetekst. Den som kopierte navnet
  til `<!-- fristil-ignore-next … -->`, fikk funnet likevel.
- **Oppskriften for å bytte skilletegn i `fs-breadcrumbs` tok ikke med
  alternativteksten.** Siden viste `content: "›"`, og en regel utenfor laget
  slår stilarket, så den som fulgte rådet fikk tilbake feilen 0.33.0 rettet:
  skjermleseren sa «›» mellom hvert steg. Snutten har nå `content: "›" / ""`
  bak samme `@supports` som stilarket, og siden sier hvorfor. En test kjører
  snutten fra siden mot stilarket.
- **Oppskriften for å bytte pila i `fs-accordion` lot rotasjonen stå.** Siden
  sa at `content` og `border` var nok, men pseudoelementet har fast størrelse
  og `transform`, og vinkelen byttes når panelet er åpent, så et «+» sto på
  skrå og ble et «×» i åpen tilstand. Et synlig tegn uten alternativ tekst
  ble dessuten en del av navnet på knappen, det skjermleseren sier når
  `<summary>` får fokus. Snutten nullstiller nå begge og gir tegnet tom
  alternativ tekst.
- **JSDoc-eksempelet for `alert` spredte `alert.title`.** `alert.title` er
  klassenavnet, en streng, og `<p {...alert.title}>` gir tegnene som
  attributter og ikke klassen. Eksempelet skriver `class={alert.title}`,
  som accordion og card.
- **Fieldset-siden sa at en `<legend>` lenger ned ikke kobles til gruppen.**
  Nettleserne bruker den første `<legend>`-en som navn og tegnet ledetekst
  uansett hvor den står. Regelen om at den skal stå først gjelder fortsatt,
  men begrunnelsen er at HTML krever det, og at markupen ellers er ugyldig.
- **Select-siden sa at listen tegnes i siden fra Chromium 148.** Det eneste
  stilarket spør om, er `@supports (appearance: base-select)`, og den slår
  til i eldre Chromium også; 148 er versjonen Fristil er testet i. Tabellen
  sier nå hva som avgjør, og hvilke versjoner som er testet.
- **Skip Link-siden begrunnet `tabindex="-1"` med at neste Tab fortsatte i
  menyen.** Nettleseren fortsetter fra målet etter hoppet også uten
  attributtet. Det som mangler uten det, er fokuset og skjermleserens
  opplesning, og det sier siden og mønstersiden «Sideskjelett» nå. Error
  Summary-siden og JSDoc-en til `fs-error-summary` sa det samme om en vanlig
  ankerlenke, at neste tastetrykk fortsatte i oppsummeringen, og sier nå at
  nettleseren bare gir fokus til et mål som kan få det. Siden og
  stilarket sa også at fokus satt fra kode aldri regnes som synlig fokus.
  Det gjelder bare etter et museklikk, og det er det tilfellet `:focus` er
  valgt for.
- **Lagringseksempelet på Switch-siden rullet ikke tilbake ved et feilsvar,
  og tok fokuset fra bryteren.** `fetch` avviser bare ved nettverksfeil, så
  et 500-svar ble meldt som «Varsler er på.» med bryteren stående i ny
  stilling. Eksemplet slo dessuten av bryteren mens den lagret, og
  `disabled` tar fokuset fra en bryter som har det uten å gi det tilbake, så
  et nytt mellomromstrykk gjorde ingenting. «Ren HTML» og React sjekker nå
  `svar.ok` og sperrer et nytt trykk uten `disabled`, Datastar-fanen og
  eksemplet med `fs.setAttributes` slår ikke lenger av bryteren, og
  JSDoc-en til `disabled` i `switchControl` advarer mot bruken. Det korte
  eksemplet på Connection Status-siden og i JSDoc-en til
  `FsConnectionStatus` sjekker også `svar.ok`. En test kjører «Ren
  HTML»-eksemplet fra siden mot en server som svarer 500.
- **`fs-list` beholder punktene og tallene sammen med Tailwinds Preflight.**
  Standardvarianten sa ingenting om `list-style` og lente seg på nettleseren,
  mens Preflight setter `list-style: none` på hver `<ul>` og `<ol>`. Med
  oppsettet Tailwind-siden anbefaler, `@import "tailwindcss"` og `base` før
  `fristil`, mistet lista punktene og nummereringen, og det gjorde lista i
  `fs-error-summary` også. Klassen setter nå `list-style-type: revert`, som
  går tilbake til nettleserens eget stilark, så listene ser ut som uten
  Tailwind. Variantene `plain` og `divided` er fortsatt uten punkter. Vil du
  ha et annet punkt på alle `.fs-list`, sett det selv, i CSS uten lag eller
  i et lag etter `fristil`: en `list-style` på `ul` i et lag foran, som
  `base`, når ikke lenger fram til klassen. Testen bygger oppsettet med
  Tailwinds egen `preflight.css`, ikke en håndskrevet utgave med bare
  knappereglene.
- **Lagrekkefølgen for Tailwind tar med `fristil-tema`.** Et generert tema
  erklærer `@layer fristil, fristil-tema;`, og en `@layer`-setning flytter
  ikke lag som alt er erklært. Med den anbefalte linja
  `@layer theme, base, fristil, components, utilities;` havnet temaet derfor
  sist, etter `utilities`, og slo Tailwind-klassene og `@layer base` på de
  samme elementene, enda Tilpasning- og Eget tema-sidene sa at din egen CSS
  fortsatt vinner. Linja i dokumentasjonen og i kommentaren i `tailwind.css`
  er nå `@layer theme, base, fristil, fristil-tema, components, utilities;`,
  og Eget tema-siden sier at laget må stå der når Tailwind brukes, og at
  linja må stå i `<head>` når temaet lastes som en `<link>` før den
  bundlede CSS-en, for da har temaet alt erklært lagene sine. Temaet
  `fristil tema` skriver, er uendret.
- **Tailwind-siden og Design tokens-siden sa at skalaen følger med når du
  setter `--fs-spacing-1`.** `p-4` er `calc(var(--fs-spacing-1) * 4)`, men
  `--fs-spacing-4` og de andre trinnene er egne verdier, så eksempelet
  `--fs-spacing-1: 0.3rem` ga `p-4` 1,2rem mens komponentene sto på 1rem.
  Sidene og kommentaren i `tailwind.css` sier nå at trinnene må skrives om
  hver for seg, og eksempelet gjør det. Tabellen over skalaen oppgir også
  `px` som Tailwind-motstykket til `--fs-spacing-px`, der det sto «ingen».

## 0.33.0 (2026-10-12)

### Brytende

- **Kjernen bærer ingen data.** `fristil-kjerne.wasm` hadde manifestet og
  fargekontrakten bygget inn. Nå gir verten dem. For `diagnoseMarkup`, `diagnosePage`,
  `buildTheme` og `fristil` fra npm er ingenting endret: pakken gir
  kjernen sitt eget manifest og sin egen fargekontrakt. Den som laster
  kjernen selv, merker det:
  - `loadCore()` gir en kjerne uten noe. Kall `loadManifest()` før
    sjekken og `loadContract()` før temaet, ellers kaster de med en
    forklaring. `resetManifest()` er fjernet, siden det ikke finnes noe
    innebygd å gå tilbake til. `version().manifest` er `null` før et
    manifest er gitt.
  - En vert i et annet språk kaller `load_manifest_raw` og den nye
    `load_contract_raw` først. `diagnose_markup_raw`, `diagnose_page_raw`
    og `inspect_theme_raw` svarer nå 0, eller 1 med `{"error": …}`, som
    `build_theme_raw` og `diagnose_styled_raw` alt gjorde.
    `reset_manifest` er fjernet.
  - Kommandolinja leser manifestet, fargekontrakten, regelbøkene og
    komponentene fra `@fristil/designsystem`: fra mappa
    `FRISTIL_PACKAGE` peker på, eller fra `node_modules` i arbeidsmappa
    eller over den. npm-pakken og `fristil.jar` setter variabelen selv.
    `fristil.wasm` i wasmtime og den kjørbare fila fra `cargo install`
    trenger den, eller pakken installert, og stopper med en forklaring
    uten. `fristil agent` og `fristil overta` svarer dermed for versjonen
    prosjektet har installert.

  Modulen er 93 kB mindre.
- **En temagrense har nå en flate.** Et element med `data-theme="light"`
  eller `data-theme="dark"` får temaets bakgrunn og tekstfarge. Før fikk det
  mørke tokens, men beholdt sidens hvite bakgrunn, så brødteksten i en mørk
  seksjon på en lys side ble 1,23:1. Regelen har spesifisitet null i
  `@layer fristil`, så en komponent med `data-theme` på seg, og din egen stil
  uten lag eller i et senere lag, beholder sin egen bakgrunn. Stil i et lag
  foran `fristil` taper. `<html>` og `fs-toast` får ingenting. En innebygd
  komponent med `data-theme` på rotelementet står nå på temaets flate i
  stedet for å være gjennomsiktig over verten.
- **`--fs-focus-ring`, `--fs-color-disabled-surface` og
  `--fs-color-disabled-text` følger en temagrense.** De sto bare på `:root`,
  der en `var()` regnes ut én gang for hele siden, så en mørk seksjon på en
  lys side fikk den lyse fokusringen, 2,4:1 mot flaten. De deklareres nå i
  hver temablokk. Har du overstyrt en av dem på `:root`, gjelder ikke
  overstyringen lenger inne i et `data-theme`. Skriv den også på
  `[data-theme="light"]` og `[data-theme="dark"]`.
- **`fristil sjekk-tema` kontrollerer en blokk som ikke er bundet til lyst
  tema, som en bar `:root`, i mørkt tema også.** Fristils mørke blokk
  overstyrer bare tokenene den selv har, så en verdi som ingen mørk blokk
  tar, står også når systemet er i mørkt. Sjekken så den bare som lys:
  `--fs-color-neutral-text: #0d4e8c` på `:root` ga «holder hvert løfte», men
  har 2,22:1 i mørkt. Funnene merkes «i mørkt tema, ingen mørk blokk
  overstyrer». En blokk med `color-scheme: light`, en selektor med `light`
  som eget ord og `@media print` gjelder bare lyst og kontrolleres som før. Et tema som før var grønt kan nå gi funn, og da var
  det brutt i mørkt hele tiden.
- **`fristil sjekk` melder nye funn.**
  - Et flagg med en tekstmal i verdien, som `data-optional="{{ .Optional }}"`
    eller `open="<%= open %>"`. Malen skriver verdien som tekst, og et boolsk
    attributt er på uansett verdi, også «false» og en tom streng. Regelen er
    `boolsk-med-verdi`. Astro, Svelte, JSX, Razor og JTE tar selv bort et
    usant boolsk attributt, og meldes ikke. Står attributtet alt i en
    betingelse i malen, som `{{ if .Open }} open="{{ .Open }}" {{ end }}`,
    meldes det heller ikke.
  - En `fs-link` eller `fs-button` med både `aria-disabled="true"` og `href`.
    Stilen slår av musa, men Enter følger lenken. Regelen er ny:
    `deaktivert-med-href`.
- **`fs.link({ disabled: true })` gir `role="link"` og `tabindex="0"`.** En
  deaktivert lenke skal skrives uten `href`, ellers følger Enter den, og uten
  `href` er en `<a>` ingen lenke for skjermleseren og står ikke i
  tabrekkefølgen. De to gir begge tilbake, og `disabled: false` fjerner dem.
  `fs.link()` forvalter dermed `role` og `tabindex`: setter du en av dem
  selv på en lenke, som `role="menuitem"` i en meny, fjerner
  `fs.setAttributes(lenke, fs.link())` den. Sett den etter. Komponentsidene
  for Link og Button viste en deaktivert lenke med `href`, og det gjorde også
  rådet i byggefunksjonen. Har du fulgt det, ta bort `href` mens lenken er
  av.
- **`hidden` skjuler nå alle komponentene.** Forfatterstil slår nettleserens
  `[hidden] { display: none }`, så `<div class="fs-alert" hidden>` og 41 andre
  klasser, åtte av elementene og barn uten klasse, som `option` i en stylet
  `fs-select`, et ledd i `fs-breadcrumbs` og en rad i fillista, sto
  synlige. En regel i `@layer fristil` med `!important` skjuler dem nå,
  slik nettleseren selv gjør. Den kan ikke overstyres med en regel uten
  `!important`, og heller ikke med `!important` uten lag. `hidden="until-found"`
  får stå.
- **`.fs-tooltip__bubble` er `display: none` når den er skjult**, ikke
  `visibility: hidden`. En skjult boble tok plass og ga sidelengs rulling ved
  høyre kant. Teksten er fortsatt knappens beskrivelse gjennom
  `aria-describedby`.

### Lagt til

- **`.fs-icon` og `fs.icon()`, for et ikon fra appens eget sett.** Klassen
  går på en `<svg>` og gjør den like stor som teksten rundt. `fs.icon()` gir
  `aria-hidden="true"`, og `fs.icon({ label })` gir `role="img"` og
  `aria-label` for et ikon som betyr noe alene. Fristil sender ingen ikoner.
  Stilarket er `@fristil/designsystem/icon.css`.
- **Regelen `ikon-uten-navn`.** En `<button>` eller `<a href>` med bare et
  ikon i seg og ikke noe navn er en feil i `fristil sjekk`, i editorene og
  i `diagnoseMarkup`. Navnet kan komme fra tekst, også med `fs-sr-only`, fra
  `aria-label`, `aria-labelledby` eller `title`, eller fra `alt` på et bilde.
  Det som er skjult med `aria-hidden="true"` eller `hidden`, teller ikke.
  Står det noe på knappen eller et barn som ikke er vanlig HTML, som
  `:aria-label`, `v-bind`, `x-text` eller `{...props}`, kan navnet komme
  derfra, og regelen tier.
- **Typen `Manifest` fra `@fristil/designsystem/diagnostics`**, formen på
  `manifest.json` slik skjemaet beskriver den, for den som leser manifestet
  selv. Kotlin-pakken har det samme som `Fristil.manifest`, og leser et
  prosjekts eget manifest med `Manifest.parse`: elementene med attributter,
  deler og hendelser, og klassene med attributtene og de lovlige verdiene.
- **Delene og beskrivelsene står i manifestet.** Hvert element har nå
  `description` og `parts`: delene web-komponenten finner i markupen, med
  selektoren den leter med, hva delen skal inneholde, og om den kan stå
  flere ganger eller mangle. `<fs-field>` har ledetekst, kontroll,
  hjelpetekst og feilmelding, og `<fs-dialog>` har dialogen, tittelen og
  kroppen. Hvert attributt på et element og hvert valg i en
  byggefunksjon har `description`, og et attributt på en klasse har
  beskrivelsen til valget med samme navn. Et verktøy eller et
  annet språk kan dermed lese hva hvert element leter etter, uten å lese
  kildekoden.
  Feltene er nye og valgfrie i skjemaet, så `schemaVersion` er fortsatt 1.
  Fragmentet fra `fristil overta` gir klassene nye navn også i selektorene
  og beskrivelsene, så kopien beskrives med sine egne klasser.
  Selektorene eksporteres også, fra hovedinngangen og fra inngangen til
  hver av de sju web-komponentene som finner deler, som `FS_FIELD_PARTS`
  fra `@fristil/designsystem/field`.
- **`@fristil/designsystem/fargekontrakt.json`** i `exports`, så en side
  som laster kjernen i nettleseren kan gi den fargekontrakten med
  `loadContract()`, som den gir manifestet fra `./manifest.json`.
- **Hendelsene har typer i `addEventListener`.** `HTMLElementEventMap` og
  `DocumentEventMap` utvides med hver hendelse web-komponentene sender,
  med `detail` slik komponenten sender den: `dialog-toggle` gir
  `event.detail.open` som `boolean` og `returnValue` som `string`. Typene
  følger med hver inngang til web-komponentene, `/register`, `/react` og
  `/react-jsx` medregnet, så `as CustomEvent<…>` trengs ikke lenger. Typen
  står også som `FsEventMap` i hovedinngangen. Den genereres fra den samme metadataen
  som manifestet og `web-types.json`, og har ingen avhengighet av React.
- **`"./package.json"` i `exports`.** Et verktøy som leser pakkens versjon
  med `require.resolve("@fristil/designsystem/package.json")` eller
  `import … with { type: "json" }`, fikk `ERR_PACKAGE_PATH_NOT_EXPORTED`.
  Nå finner de den.
- **`--fs-progress-border`** styrer kanten rundt sporet i `fs-progress`.
- **`fs.popover()` skriver `type="button"` på knappen.** En knapp uten `type`
  sender skjemaet den står i.
- **`session-activity` og `activity-interval` på `fs-session-timeout`.**
  Klokka nullstilles av aktivitet i nettleseren, men serverøkten visste
  ikke om den. En bruker som skrev i et langt skjema uten et eneste kall til
  serveren, fikk aldri varselet, og innsendingen feilet fordi serverøkten
  var ute. Hendelsen kommer i starten av hvert intervall med aktivitet og på
  slutten hvis brukeren har gjort noe siden, høyst én gang per
  `activity-interval` sekunder (standard 60, minst 1), og aldri mens
  varselet står eller etter at økten er ute. `fs.sessionTimeout()` tar
  `activityInterval`. Komponentsiden viser også hvordan flere faner holder
  klokkene i takt.
- **`--fs-accordion-padding-inline`** gir overskriften og innholdet i
  `fs-accordion` samme luft til sidene. Før gjaldt `--fs-accordion-padding`
  bare overskriften.
- **Hendelsene står i manifestet, i `web-types.json` og i regelbøkene.**
  Elementene som sender hendelser, har nå `events` i manifestet, med feltene
  i `detail` og typen deres, som `dialog-toggle` med `open` og `returnValue`.
  `web-types.json` har dem som `js.events`, og regelbøkene har en kolonne for
  dem. Før sto de bare på komponentsidene, og noen ikke der heller.

- **`manifest` i `Fristil.diagnoseMarkup` og `Fristil.diagnosePage` i
  Kotlin.** Teksten i et `manifest.json`, som det `fristilManifest`
  skriver, gir sjekk mot komponentene prosjektet har overtatt. Uten valget
  gjelder manifestet i pakken, som før. Et manifest kjernen ikke kan lese,
  kaster `IllegalArgumentException` med grunnen.

### Endret

- **Pil opp og ned bytter ikke lenger fane i en vannrett `fs-tabs`.** De
  stjal siderullingen og avvek fra WAI-ARIA. De virker når raden har
  `aria-orientation="vertical"`.

### Rettet

- **`fs.setAttributes` virker på en `<svg>`.** Klassen ble satt med
  `className`, som er skrivebeskyttet på et svg-element, og kallet kastet
  «Cannot set property className». Den settes nå med `setAttribute`.
- **`<fs-field>` kobler bare sine egne deler.** Sto et felt inni et annet,
  som et søkefelt i et sprettoppvindu inni feltet, fant det ytre feltet det
  innerste feltets kontroll først og skrev `for`, `id` og
  `aria-describedby` på den. Nå ser hvert felt bare kontrollen, ledeteksten,
  hjelpeteksten og feilmeldingen som hører til det selv, slik de andre
  komponentene alt avgrenset delene sine. Et felt med mer enn én kontroll
  gir en advarsel i konsollen, siden bare den første får koblingen.
- **En overskrift i kroppen til `<fs-dialog>` blir ikke lenger tittel.**
  Uten `aria-labelledby` og `aria-label` tok komponenten den første
  overskriften i dialogen, også en som sto i `fs-dialog__body`, og ga den
  klassen `fs-dialog__title` og stilen som følger med. Nå er tittelen den
  første overskriften utenfor kroppen, og en dialog som står uten navn,
  gir en advarsel i konsollen i stedet for å låne innholdets overskrift.
- **En ubestemt `fs-progress` var en tom ramme i høykontrastmodus.** Stripen
  som sveiper over, er en gradient, og modusen fjerner gradienter. Den
  tegnes nå i `Highlight` på `Canvas` med `forced-color-adjust: none`, så
  brukerens systemfarger fortsatt gjelder.
- **Kotlin skriver tall i attributter slik JavaScript gjør.** `jsNumber` ga
  `1000000000000000000000` for `1e+21`, `0.0000001` for `1e-7` og den
  eksakte binærverdien for heltall over 2^53, som `123456789012345683968`
  for `123456789012345680000`, og byggefunksjonene i
  Kotlin kunne dermed skrive et annet attributt enn `fs` i TypeScript. Nå
  brukes de færreste sifrene som gir det samme tallet tilbake, og
  JavaScripts regler for når eksponent brukes. Etterprøvd mot JavaScript på
  224 614 tall uten avvik, hver toerpotens medregnet.
- **`fristilManifest` skriver bare `build/fristil/manifest.json` når
  `manifests` har fragmenter**, og sletter fila når det siste fragmentet er
  fjernet. Språkserveren foretrekker den fila framfor pakken i
  `node_modules`, så en kopi uten fragmenter ble stående med versjonen fra
  da den ble skrevet, også etter at pakken var oppgradert.
- **Fokusringen på det valgte alternativet i `fs-toggle-group` var 1,23:1.**
  Ringen står oppå den valgte flaten, og har nå `accent-content` som farge
  der.
- **Sporet i `fs-progress` var 1,12:1 mot siden.** Stolpen har nå en kant i
  `neutral-border`, så det synes hvor langt den går. Kanten er tegnet innover
  og tar ikke av høyden.
- **`fs-dialog` meldte forrige knapps verdi når dialogen ble lukket uten
  knapp.** Escape og `close()` uten argument lar `returnValue` stå fra forrige
  lukking. En dialog serveren åpnet på nytt og så lukket, sendte derfor
  `dialog-toggle` med for eksempel `returnValue: "slett"` fra gangen før, og en
  app som skiller «Avbryt» fra «Slett» på verdien kunne slette noe brukeren
  aldri ba om. Komponenten tømmer nå verdien hver gang den åpner dialogen.
  Skriver noe `open` på verten etter at brukeren har trykket en knapp, men før
  `close` er kommet, åpner komponenten heller ikke dialogen igjen. Før gjorde
  den det, og verdien ble borte for en lytter på `close`.
- **`fs-dialog` åpnet seg ikke igjen etter at verten var flyttet.** En morfer
  som flytter verten kobler den fra og til, og komponenten tok den gamle
  `returnValue` for en lukking brukeren gjorde før skriptet kom, og fjernet
  `open` serveren nettopp hadde satt. Den sjekken gjøres nå bare første gang
  en dialog sees, også når den flyttes inn i en ny vert.
- **`fs-dialog` meldte `open: true` for en dialog som var åpen hele tiden.**
  En morfer som flytter verten eller dialogen, tar dialogen ut av topplaget,
  og komponenten åpner den igjen. `dialog-toggle` kommer nå bare når
  tilstanden faktisk endrer seg.
- **`data-color="neutral"` på `fs-dialog` ga mer luft enn ingen farge.**
  Verdien er standardverdien og skal se ut som ingen verdi, men reglene for
  luften traff bare en dialog uten attributtet. Nå gjelder de alt som ikke er
  en av de fem fargene, også en tom verdi fra en mal.
- **Knappen i `fs-popover` sendte skjemaet den sto i.** Komponenten setter nå
  `type="button"` på en `<button>` uten `type`, eller med en tom eller ukjent
  verdi, også etter en patch som river det bort. En knapp som sier
  `type="submit"` selv, får stå. Eksemplene på komponentsiden og snippeten i editoren har det med.
- **Escape i `fs-popover` tok for mye.**
  - Et trykk i et annet felt flyttet fokus fra feltet til knappen. Nå lukkes
    vinduet, og fokus blir stående.
  - Et trykk i en modal dialog åpnet oppå vinduet lukket vinduet også. Nå
    lukker det bare dialogen.
  - Et trykk noe annet alt hadde brukt, som en forslagsliste i vinduet som
    lukket seg, lukket vinduet også. Nå står vinduet.
  - Med to vinduer inni hverandre lukkes nå det innerste først.
- **`fristil sjekk --css` fulgte ikke `@import` fra en pakke.**
  `@import "@fristil/designsystem/fristil.css"` er et navn i pakkens
  `exports`, og fila ligger i `dist/`. Sjekken lette etter den som en fil i
  `node_modules` under arbeidsmappa, fant ingenting og meldte hver klasse som
  ustylet. Nå slår den opp i `exports`, også mønstre som `./*` og en pakke
  importert ved navn alene, i nærmeste `node_modules` over stilarket. En
  relativ sti slås aldri opp som en pakke.
- **`fristil sjekk-tema` leste `dark` inne i `:not()`.**
  `.kort:not([data-theme="dark"])` ble kontrollert som et mørkt tema.
  `:root:not([data-theme="dark"])` gjelder også i systemets mørke modus, og
  kontrolleres nå mot begge temaer.
- **`fristil sjekk` meldte Bootstraps `fs-1` til `fs-6` som ukjente
  klasser.** En klasse som er `fs-` og bare sifre, er ikke Fristils.
- **`fristil sjekk` kjente ikke `writingsuggestions`, `autocorrect` og
  `headingoffset`.** De er globale attributter i HTML.
- **`fs-suggestion` nådde ikke et felt React styrer.** Valget ble satt rett på
  noden, React så ingen endring, `onChange` kom aldri, og ved neste rendring
  skrev React den gamle teksten tilbake. Komponenten bruker nå setteren fra
  elementets prototype.
- **`fs-session-timeout` kunne hoppe over en opplesning.** Et tikk som kom
  sent, kunne gå fra 61 til 59 sekunder, og «1 minutt» ble aldri lest opp.
  Opplesningen kommer nå når en terskel krysses.
- **`fs-toast` mistet fokus.** Ble den siste meldingen lukket, eller ble alle
  fjernet med `clear()`, mens en melding hadde fokus, falt fokus til `body`.
  Det går nå tilbake dit det kom fra. `label` skrev også over en
  `aria-label` forfatteren hadde satt, og når `label` ble fjernet, sto det
  gamle navnet igjen.
- **`fs-tabs` og `fs-error-summary` holdt fast faner og lenker en morfing
  hadde byttet ut.** Begge har nå én lytter på verten.
- **Dokumentasjonen lovet for mye.** «Kom i gang» og «Rammeverk» sa at
  markupen i en `ramme`-komponent vises uansett, men Tabs og Suggestion
  skjuler innhold til de er registrert. Datastar-oppskriften for Error
  Summary flyttet ikke fokus ved andre feilede innsending, og skjema-mønsteret
  skrev oppsummeringen med `role="alert"` på nytt ved hvert tastetrykk, så
  skjermleseren ble avbrutt. Toast og Connection Status sier nå at de er
  inerte mens en modal dialog står åpen.
- **Avslått vant ikke over en tilstand.** Et ugyldig eller vellykket felt
  som var slått av, så rødt eller grønt ut, ikke avslått. Det gjaldt input,
  select, textarea, filopplasting, avkryssingsboks og radioknapp.
- **Gjeldende side i `fs-pagination` ble uleselig under musa i høykontrast.**
  Hover-regelen slo høykontrastregelen, og bakgrunn og tekst fikk samme farge.
- **Skilletegnet i `fs-breadcrumbs` ble lest opp.** Generert innhold leses
  opp, så skjermleseren sa «skråstrek» mellom hvert steg. Det har nå en tom
  alternativ tekst der nettleseren støtter det.
- **Boblen i `fs-tooltip` forsvant før musa nådde den.** Gapet mellom knappen
  og boblen har nå en usynlig bro i knappens bredde mens boblen vises. Flytter
  du boblen under knappen, må broen også flyttes; snutten på komponentsiden
  har det med. Komponentsiden sier at boblen ikke kan
  lukkes med Escape, som WCAG 1.4.13 krever, og når Popover passer bedre.
- **Pila i `fs-accordion` pekte sidelengs i høyre-til-venstre**, og pila i
  `fs-select` sto 6 piksler fra kanten der i stedet for 12.
- **En overskrift i `summary` i `fs-accordion` fikk nettleserens marg og
  størrelse.** Dokumentasjonen viser `<summary><h3>`, og raden ble høyere og
  teksten større enn uten overskrift.
- **Flaggene på klassene manglet i editoren og i regelbøkene.**
  `data-interactive` på `fs-card`, `data-selectable` på `fs-tag`,
  `data-hoverable` på `fs-table` og `data-optional` på `fs-label` og
  `fs-legend` sto i manifestet, men ikke i forklaringen i VS Code eller i
  tabellene en kodeagent leser. Klasseattributtene til web components, som
  `data-color` på `.fs-dialog`, sto heller ikke i regelbøkene.
- **`fristil sjekk` ga feil på `<fs-error-summary data-autofocus="true">`.**
  Komponenten flytter fokus for alt annet enn `"false"`, og `"true"` er nå
  lovlig.
- **Editoren sa at `required-marker="text"` skriver «må fylles ut».** Den
  skriver «(påkrevd)».
- **Regelbøkene kalte `data-variant="outline"` oppfunnet.** Det er
  standardvarianten til `fs-card` og `fs-tag`. Eksempelet er nå `outlined`.
  `fs-theme-control` sto ikke i lista som kalles «hele lista».
- **Språkserveren fant bare pakken ved rota av arbeidsområdet.** I et
  monorepo ble en side i `apps/web` sjekket mot det innebygde manifestet,
  enda `apps/web/node_modules` hadde pakken. Den leter nå fra mappa til fila
  og oppover, men ikke over rota av arbeidsområdet.
- **Dokumentasjonen sa at feilmeldingene bare finnes i VS Code.** Pluginen
  for IntelliJ har dem, i filer og i HTML i en merket streng, og regelbøkene
  nevner nå den og Fristil for Kotlin.
  Kotlin-siden sa at hver tråd får sin egen instans av kjernen. Det er en
  pool.

## 0.32.1 (2026-10-09)

### Rettet

- **`fs-divider` var usynlig i flex og grid.** Nettleseren gir `<hr>`
  auto-marger til sidene, og i en flex-kolonne vinner de over
  `align-items: stretch`. Streken har ikke noe innhold å være bred av, så den
  ble 0 piksler bred og forsvant. Det gjaldt også eksempelet på
  komponentsiden og demosiden for sideskjelettet. Klassen nullstiller nå
  margene til sidene og strekker seg selv, så streken fyller bredden også i en
  flex- eller grid-forelder som sentrerer barna eller legger dem til start.
  Har du gjort streken smalere selv, står den nå til start; sett
  `margin-inline: auto` for å sentrere den.

### Endret

- **`fs-divider` med `data-variant="subtle"` er litt tydeligere.** Den brukte
  `--fs-color-neutral-surface`, som lå så nær lerretet at streken nesten
  forsvant. Nå bruker den `--fs-color-neutral-raised`, som ligger mellom
  flatefargen og `border-subtle` i både lyst og mørkt tema.

## 0.32.0 (2026-10-08)

### Brytende

- **Sjekken er Rust-kjernen.** `diagnoseMarkup` og `diagnosePage` i
  `@fristil/designsystem/diagnostics` kjører nå den samme
  WebAssembly-modulen som VS Code, IntelliJ og Fristil for Kotlin, i stedet for
  en egen utgave i TypeScript. Svarene er de samme: begge utgavene ble kjørt
  side om side på over 4000 sider uten ett avvik før TypeScript-utgaven ble
  slettet. Modulen følger pakken og lastes første gang en av funksjonene
  kalles, i Node, Bun og Deno.

  Disse forsvinner fra `@fristil/designsystem/diagnostics`:

  | Borte | I stedet |
  | --- | --- |
  | `diagnose(text, elements, classes)` | `diagnoseMarkup(text)`. Et eget ordforråd gis som manifest med `loadCore(modul).loadManifest(json)`. |
  | `checkReferences(text)` | `diagnosePage(text)`, som gir koblingsfunnene sammen med resten. Regelnavnet i `rule` skiller dem. |
  | `pageSource(text)` | Ingen. `diagnosePage` leser siden slik den gjorde. |
  | `elements`, `classes` | `@fristil/designsystem/manifest.json`, med elementene, klassene og de lovlige verdiene. |
  | `closest`, `tagEnd`, `withoutHidden` | Ingen. De var hjelpere for sjekken. |
  | typene `Attribute`, `Element`, `Elements`, `ClassAttribute`, `ClassInfo`, `Classes` | Skjemaet i `@fristil/designsystem/manifest.json` (`manifest.schema.json`). |

  `diagnosePage(text, elementer, klasser)` tar ikke lenger egne lister.

  Ingenting endres i `fs`, i komponentene eller i CSS-en.

- **Temaet er Rust-kjernen.** `buildTheme` i `@fristil/designsystem/tema` og
  `inspectTheme` og `checkTheme` i `@fristil/designsystem/tema-sjekk` kjører
  den samme WebAssembly-modulen som sjekken. Svarene er de samme: de to
  utgavene ble kjørt side om side på over 6000 oppskrifter og temaer, med
  ugyldige farger, farlige verdier og ødelagt CSS, uten ett avvik, heller ikke
  i kontrastforholdene. `buildTheme` laster modulen fra pakken i Node, Bun og
  Deno. I nettleseren lastes den med `loadCore` fra
  `@fristil/designsystem/diagnostics`, og modulen er
  `@fristil/designsystem/kjerne.wasm`.

  Fargekontrakten er data, i `src/tokens/fargekontrakt.json`, og regningen
  finnes bare i kjernen. Disse forsvinner:

  | Borte | I stedet |
  | --- | --- |
  | `buildMatrix(merker, utseende)` fra `matrise` | `buildTheme(merker)`, som gir `light`, `dark` og `violations`. Fristils egne farger er `lightCells` og `darkCells` i `matrise`. |
  | `buildFamily`, `promisesFor`, `checkPromises` og typen `Violation` fra `kontrakt` | `buildTheme` for et tema, `inspectTheme` for å kontrollere ett. `Violation` står i `tema`. |
  | `parseBlocks` og typen `ParsedBlock` fra `tema-sjekk` | `inspectTheme`, som leser blokkene. |
  | typene `Matrix` og `RoleCss` fra `matrise` | `MatrixToken` gir hvert navn. |

  `ROLES`, `NEUTRAL_LAYERS`, `REQUIREMENT`, `FAMILIES`, `FRISTIL_BRANDS`,
  `roleToCss` og `tokenName` er der som før, og `@fristil/designsystem/farge`
  er uendret.

- **Pakken krever Node 20.16 eller nyere** (`engines` i `package.json`), eller
  Bun eller Deno. Kjernen lastes med `process.getBuiltinModule`, som kom i
  Node 20.16 og 22.3. En eldre Node får beskjed om at versjonen er for
  gammel. Node 18 og 20 har ikke lenger støtte fra Node-prosjektet.
- **`fristil overta` gir kopien nytt navn.** `fs-button` blir `app-button` i
  klassene, taggene, `customElements.define` og selektorene, så kopien er
  din og kan stå ved siden av originalen. Variablene fra temaet, `--fs-*`,
  beholder navnet. Bytt til det nye navnet i markupen der kopien skal brukes.
  Kopier du har tatt fra før, røres ikke.

### Nytt

- **Kommandolinja uten Node.** Den samme kommandolinja kjører som
  `java -jar fristil.jar` (Java 17 eller nyere), i wasmtime som
  `fristil.wasm`, og som en kjørbar fil med
  `cargo install --git https://github.com/MarkusAugust/fristil fristil`.
  Jar-en og modulen ligger ved hver utgivelse på GitHub, med attestasjon av
  hvilken commit de ble bygd av, og svarer det samme som `npx`, byte for
  byte.
- **`fristil overta` skriver et fragment av manifestet** ved siden av kopien,
  `fristil-manifest.json`, og `fristil sjekk --manifest=<fil>` sjekker
  markupen for kopien mot det. Bare kopiens egne navn sjekkes, ikke resten av
  prosjektets klasser.
- **Sjekken ser stilarkene.** `fristil sjekk --css=<fil>`, og `css` som valg
  til `diagnoseMarkup` og `diagnosePage`, sier fra om en klasse ingen av
  stilarkene styler (`ustylet-klasse`) og om en verdi uten regel
  (`ustylet-verdi`). Stilarkene leses av en CSS-leser i kjernen, med
  nesting, `:is()`, `:where()`, `@layer` og `@import`. Pakkens egen kontroll
  av at CSS-en og manifestet sier det samme, bruker den også.
- **`diagnoseRendered(page)`** sjekker siden slik nettleseren har rendret
  den, med Playwright: DOM-en etter at web-komponentene og skriptene har
  kjørt, og stilarkene den faktisk lastet, også fra et CDN.
- **`fristil lsp`, språkserveren.** Funnene og hurtigrettelsene i hver editor
  som snakker LSP: Neovim, Helix, VS Code og andre, med UTF-16-posisjoner.
  Den sjekker mot manifestet i `build/fristil/` eller i `node_modules`, med
  det innebygde som reserve, og leser det på nytt når det endres. Den
  startes med `npx`, `java -jar`, wasmtime eller den kjørbare fila.
- **`fristil manifest`** skriver manifestet sjekken bruker, med fragmentene
  lagt til, for en editor eller et annet verktøy.
- **Gradle-pluginen `io.github.markusaugust.fristil`**, med `fristilSjekk`
  (kjøres av `check`), `fristilTema` og `fristilManifest`, som skriver
  `build/fristil/manifest.json`. Den kjører den samme kommandolinja i
  Gradle-prosessen.

- **Kommandolinja er skrevet i Rust.** `npx @fristil/designsystem` kjører den
  som en WASI-modul med Node sin egen `node:wasi`, og den samme koden kan
  bygges som en kjørbar fil. Kommandoene, flaggene, meldingene og feilkodene
  er de samme: alle 130 kjøringene i pakkens egen test av kommandolinja svarer
  likt, byte for byte. Én melding er ny: er en oppskrift til `fristil tema`
  ikke gyldig JSON, er forklaringen kjernens egen og ikke Nodes.

- **Funnene har regelnavn, linje og kolonne.** `rule` er navnet på regelen,
  som `ukjent-klasse`, og `line` og `column` er der funnet begynner, fra 1.
- **Et funn kan undertrykkes med en kommentar** over taggen:
  `<!-- fristil-ignore-next ukjent-klasse -->`. Uten regelnavn gjelder den
  alle reglene for den neste taggen. Det virker i `fristil sjekk`, i
  editorene og i testene.
- **`loadCore(modul)`** i `@fristil/designsystem/diagnostics` laster kjernen
  fra en modul du har selv, som i nettleseren eller i en utvidelse som pakker
  den med seg. Den gir også `loadManifest(json)`, `resetManifest()` og
  `version()`.
- **`@fristil/designsystem/manifest.json`** beskriver hele ordforrådet og
  hver byggefunksjon som data, med skjema. Det er det Fristil for Kotlin
  genereres fra, og det kjernen sjekker mot.
- **`data-color` på `fs-dialog` sjekkes.** Sjekken kjente ikke fargene
  `fs.dialog({ color })` gir, fordi ordlista bare leste byggefunksjoner som
  svarer med ett sett. `data-color="red"` sa derfor ingenting. Nå meldes en
  ukjent farge, med de fem lovlige og `neutral` som standard.
- **Flaggene på klassene står i manifestet:** `data-optional` på `fs-label`
  og `fs-legend`, `data-interactive` på `fs-card`, `data-selectable` på
  `fs-tag` og `data-hoverable` på `fs-table`. Sjekken sier fra om
  `data-optional="false"`, som slår flagget på, slik den gjør for boolske
  attributter på elementene.
- **Kommentarer i malspråkene hoppes over.** Markup i `{{-- --}}` i Blade,
  `@* *@` i Razor, `{{/* */}}` i Go, `{# #}` i Jinja, Twig og Nunjucks, og
  `<%-- --%>` i JSP ble sjekket som om den ble rendret, og en tagg i en
  kommentar ga funn.
- **`fristil sjekk-tema` og `inspectTheme` leser CSS med en ekte
  tokenizer**, den fra Servo som Firefox bruker. En klamme eller et semikolon
  i en streng, i `url(…)` eller i en kommentar delte en blokk eller en
  deklarasjon, og en farge kunne forsvinne fra kontrollen uten et ord. En
  blokk som ikke er lukket, leses nå til fila slutter, slik nettleseren gjør,
  i stedet for å hoppes over, og meldingen om klammene står fortsatt.
- **En stor side med mange funn sjekkes raskere.** Linja og kolonnen til hvert
  funn ble regnet fra starten av teksten. 6000 funn på en side med 3000 linjer
  tok en kvart sekund, og tar nå 25 millisekunder.

- **Hver side i dokumentasjonen finnes som Markdown.** `/components/button/`
  har sin på `/components/button.md`, og hver side lenker til sin med
  `<link rel="alternate" type="text/markdown">`. Lenkene i `/llms.txt` går dit.
  Filene lages av de bygde sidene, så «Ren HTML»-fanen med `<link>`-ene,
  importlinjene og versjonsnummeret står der slik siden viser dem, og fanene
  står etter hverandre.

## 0.31.0 (2026-10-06)

### Nytt

- **`fristil sjekk` sjekker hele sider.** En adresse, som
  `fristil sjekk http://localhost:8080/skjema`, hentes og sjekkes som en hel
  side, og `--rendret` gjør det samme for filer og standard inn. På en hel side
  kreves det i tillegg at hver id i `for`, `aria-describedby`,
  `aria-labelledby` og `aria-controls` finnes, at `for` peker på et felt, at
  ingen id står to ganger, at hvert felt med en `fs-`-klasse har en
  ledetekst, at hver synlige hjelpetekst og feilmelding som ikke er et
  statusfelt er koblet, og at hver
  lenke i `<fs-error-summary>` går til en id som finnes. En adresse som svarer
  med noe annet enn HTML, gir feilkode. Bar markup inni `<fs-field>` gir ingen
  funn. En mal sjekkes som før uten flagget, siden en id der kan stå i en
  annen fil.
- **`diagnosePage(html)` og `checkReferences(html)`** i
  `@fristil/designsystem/diagnostics` gir den samme sjekken til tester skrevet
  i JavaScript. **`pageSource(html)`** gir siden slik sjekken leser den, uten
  kommentarer, innholdet i `<script>`, `<style>`, `<textarea>` og
  `<template>`, og markup i attributtverdier, med posisjonene uendret.

## 0.30.0 (2026-10-05)

### Nytt

- **Kolonner som kan sorteres i `.fs-table`.** `.fs-table__sort` er knappen
  i overskriften, og `aria-sort` på `<th>` er tilstanden. Pila tegnes fra
  `aria-sort`, med begge pilene dempet når kolonnen ikke er sortert, og
  knappen fyller cellen, så overskriftsraden har samme høyde og innrykk som
  uten knapp. `fs.tableSort({ direction })` gir `header` og `button`, og
  `tableSortDirections` er de lovlige retningene. Sorteringen er appens.

## 0.29.0 (2026-10-05)

### Brytende

- **`<fs-session-timeout>` lager ikke lenger dialogen selv.** Den som
  rendrer skriver dialogen og teksten inne i elementet, på sitt eget språk,
  og komponenten tar tiden: den åpner og lukker dialogen, fyller inn tallet
  og leser opp nedtellingen. Før var tittelen, teksten og knappene norsk
  skrevet rett i koden, og kunne ikke oversettes. Komponenten finner delene
  på `<dialog>`, `.fs-session-timeout__count`, `[role=status]` og knappene i
  et `<form method="dialog">`, og setter `open` tilbake når en morfing tar
  det fra en dialog som står i topplaget, slik `<fs-dialog>` gjør. Uten det
  sto siden fast etter en patch fra Datastar uten `data-ignore-morph`. En
  knapp med `value="logout"` logger ut, og
  alt annet, Escape medregnet, forlenger. Hendelsene, `warn-at`,
  `expires-at`, `extend()` og `reset()` er de samme, men `session-logout`
  og `session-extend` fra en knapp kommer nå med `close`-hendelsen, altså
  litt etter klikket og ikke i det. Det du må gjøre: skriv
  dialogen inn i elementet, slik komponentsiden viser. Et tomt
  `<fs-session-timeout>` sier fra i konsollen i det varselet skulle kommet,
  og `fristil sjekk` melder det.
- **`fs.sessionTimeout()` gir ett attributtsett per del,** som
  `fs.dialog()`: `host`, `dialog`, `title`, `text`, `count`, `live`,
  `actions`, `extend` og `logout`. `titleId` er påkrevd, siden en id som
  lages av seg selv ikke overlever hydrering.
- **Komponenten ligger i `ramme/` og ikke i `frittstaende/`.** Navnene i
  `exports` er de samme, men stien til fila er ny. Det du må gjøre: lenker
  du rett til fila på en CDN, bytt `frittstaende/session-timeout` med
  `ramme/session-timeout` i adressen.

- **Skrifttokenene heter `--fs-font-size-*` og `--fs-font-weight-*`.** De
  fjorten navnene var de eneste uten `fs-`, og de står på `:root` i en side
  Fristil ikke alltid eier. Et annet designsystem på samme side deklarerte de
  samme navnene, og da avgjorde rekkefølgen på stilarkene hvilken verdi
  begge systemenes komponenter fikk. Ved 0.22.0 fikk de beholde navnene,
  siden de alt fulgte CSS-egenskapen de setter; det holder ikke når
  navnet deles med andre. Det gjelder de ni størrelsene, de fire vektene og
  `--font-family-base` fra temageneratoren, som nå heter
  `--fs-font-family-base`. Tailwind-klassene, som `text-fs-m`, heter det
  samme. Det finnes ingen aliaser, siden et alias fortsatt måtte stått på
  `:root` under det gamle navnet. Det du må gjøre: bytt `--font-size-` med
  `--fs-font-size-`, `--font-weight-` med `--fs-font-weight-` og
  `--font-family-base` med `--fs-font-family-base` i egen CSS, og lag
  temaet ditt på nytt med `fristil tema` hvis du har ett. Et tema laget med
  en eldre utgave setter skriften under de gamle navnene, og den delen av
  temaet virker ikke lenger uten at noe sier fra. Fargene virker som før.

### Nytt

- **`data-fs-boundary` er en grense mot vertssiden.** Bygges en komponent
  inn i en side du ikke eier, slår vertens CSS uten lag `@layer fristil`, og
  en `button { background: none }` tar bakgrunnen fra `.fs-button`. Under
  et element med attributtet ser nettleseren bort fra CSS uten lag, så
  Fristils lag gjelder igjen, mens skrift og annet som arves fortsatt kommer
  fra verten og `--fs-*`-variablene virker. Regelen ligger i `fristil.css`,
  og som `@fristil/designsystem/boundary.css`. Den har spesifisiteten (0,2,0),
  og egen CSS inne i grensen må ligge i et lag. Se «Vertens CSS stopper ved
  grensen» under Tilpasning.
- **`--fs-select-padding` og `--fs-select-width`.** Luften i nedtrekkslista
  kan settes som i feltet. I standardutseendet står plassen til pila fast,
  og `auto` gir et kompakt felt så bredt som innholdet.
- **`--fs-input-width`,** av samme grunn.
- **Boblen i `.fs-tooltip` har `box-sizing: border-box`,** så
  `--fs-tooltip-width` er hele boblen også i en side uten en CSS-reset.

- **`close-label` på `<fs-toast>`** er standard for hva lukkeknappen i hver
  melding heter for skjermleseren. `fs.toast({ closeLabel })` skriver det,
  og `closeLabel` i `show()` overstyrer det for én melding.
- **Antall treff i `<fs-suggestion>` kan oversettes,** med `count-none`,
  `count-one` og `count-other`, og `count-zero`, `count-two`, `count-few` og
  `count-many` for språk som har dem. `{n}` står for antallet, og
  `Intl.PluralRules` velger form etter `lang` på siden. Uten attributtene er
  teksten norsk som før.
- **Markeringen på `.fs-label` og `.fs-legend` leses fra variabler:**
  `--fs-label-required-symbol`, `--fs-label-required-text` og
  `--fs-label-optional-text`, med « *», « (påkrevd)» og « (valgfri)» som
  reserve.
- **Opplesningen av nedtellingen følger sidens språk.** Varigheten skrives
  med `Intl` etter `lang`, så den er «1 minutt og 30 sekunder» på en norsk
  side og «1 minute and 30 seconds» på en engelsk.
- **`@fristil/designsystem/default-texts`** har hver standardtekst pakken
  skriver inn i siden. En vaktpost i bygget feller en tekst som står rett i
  en komponent i stedet for der, en tekst i CSS som ikke leses fra en
  variabel, og en tekst som mangler i tabellen på siden om oversettelse.

## 0.28.0 (2026-10-04)

### Brytende

- **`.fs-toast` er nå klassen på regionen, og meldingen heter
  `.fs-toast__message`.** Regionen ble stylet med elementnavnet, så en
  `<fs-toast>` registrert under et annet navn mistet plasseringen i hjørnet.
  Komponenten setter klassen på seg selv, og `fs.toast().host` skriver den.
  Elementnavnet `fs-toast` har fortsatt de samme reglene, så en region uten
  klassen står der den sto.
  Det du må gjøre: har du egen CSS mot `.fs-toast`, eller en server som
  skriver meldinger rett inn i regionen, bytt til `.fs-toast__message`.
  `fs.toast().toast` heter `fs.toast().message`, og `TOAST_MESSAGE_CLASS` er
  ny ved siden av `TOAST_CLASS`. `--fs-toast-*`-variablene er de samme.
- **Varianten `default` på hjelpeteksten heter `strong`.** Standardverdien
  er `muted`, og overalt ellers betyr `default` «gir ikke attributt». Det du
  må gjøre: bytt `data-variant="default"` med `data-variant="strong"`, og
  `fs.helpText({ variant: "default" })` med `"strong"`.
- **`fs.suggestion()` leser ikke lenger `open` for tommeldingen.** Den
  skriver `hidden` på «Ingen treff» når det finnes treff, eller når `pending`
  er satt. At lista er lukket, tar stilarket seg av: `.fs-suggestion__empty`
  vises ikke etter en liste med `hidden`. Før måtte en app som filtrerer selv
  (`prefiltered`) sende `open`, en tilstand bare komponenten kjenner, så
  meldingen kunne aldri vises. Det du må gjøre: tommeldingen må stå etter
  lista, som søsken, og et asynkront søk sender `pending: true` mens svaret
  er underveis.
- **Forslagslista åpnes ikke når den er tom og feltet er tomt.** Fokus åpnet
  en liste uten alternativer, med `aria-expanded="true"` over ingenting. Et
  felt som venter på sitt første søk viser dermed ikke «Ingen treff» før
  brukeren har skrevet noe.

- **`fs.setAttributes` rydder bare det byggefunksjonen selv forvalter.**
  Før hadde den én felles liste, og `fs.setAttributes(knapp, fs.button())`
  fjernet `disabled`, `hidden`, `open`, `aria-describedby`, `multiple` og
  `accept` fra elementet, selv om knappefunksjonen aldri har skrevet noen av
  dem. En deaktivert knapp ble aktiv, og et åpent `<details>` lukket seg. Nå
  fjernes et attributt bare når settet kommer fra en byggefunksjon som
  skriver det: `fs.switch()` kan ta bort `disabled`, `fs.button()` rører det
  ikke. Regelen går begge veier: har byggefunksjonen et valg for et
  attributt, eier den det. `fs.spinner()` har `label`, så et kall uten
  `label` fjerner `role` og `aria-label`, også når du skrev dem for hånd.
  Det gjorde den ikke før. `id` og `for` fjernes aldri. Det du må gjøre:
  send valgene på nytt i hvert kall, og skal to sett på samme element, send
  dem hver for seg, `fs.setAttributes(felt, fs.input(), kobling.control)`,
  ikke spredd sammen i ett objekt. Et spredd objekt settes riktig, men rydder
  bare `data-*`, og funksjonen sier fra i konsollen første gang.

### Lagt til

- **`pending` i `fs.suggestion()`.** Holder «Ingen treff» skjult mens svaret
  på et søk er underveis.
- **Regelboka for bundlere forklarer `fs.setAttributes()`.** Ingen av
  regelbøkene nevnte funksjonen, så en kodeagent som skrev markup uten
  spredning fikk ikke vite om den, eller om at to sett sendes hver for seg.

### Rettet

- **En dialog styrt av React-tilstand lot seg ikke lukke i React 19.** React
  skriver `el.open = undefined` når en prop går fra `true` til borte, og
  setteren vekslet attributtet i stedet for å fjerne det. Dialogen åpnet seg
  igjen etter både knappen og Escape, og sprettoppvinduet ble stående åpent.
  Det samme gjaldt `invalid`, `disabled` og `optional` på `<fs-field>` og
  `prefiltered` på `<fs-suggestion>`.
- **Fanene lot seg ikke bytte under `server-controlled`.** Klikket ble angret
  i neste mikrotask, fordi komponenten leste serverens gamle valg fra minnet.
  Klikket står nå til noen andre rører `aria-selected` eller `hidden`, og da
  bestemmer serveren som før.
- **`optional` og `required-marker` på `<fs-field>` lot seg ikke slå av.**
  Komponenten leste sin egen `data-optional` og `data-required` tilbake fra
  ledeteksten. Markeringer serveren skrev der, står fortsatt.
- **`<fs-field>` fjernet en `data-state="invalid"` malen hadde skrevet.** Den
  fjerner nå bare den den selv satte.
- **Feiloppsummeringen tok fokus når en synlig liste ble tømt og fylt igjen.**
  Brukeren ble rykket ut av feltet han rettet. Fokus flyttes nå bare når
  boksen går fra skjult til synlig.
- **`<fs-connection-status>` ble hengende etter å ha vært ute av dokumentet.**
  Kvitteringen sto for godt, og linja sa offline etter at nettet var tilbake.
- **Økttidsvarselet sluttet å være modalt når elementet ble flyttet,** og
  opplesningen sa «2 minutter» med 1:30 igjen. Den sier nå «ett minutt og 30
  sekunder».
- **`fs.setAttributes` rydder de boolske valgene.** `data-interactive` på
  kortet, `data-hoverable` på tabellen, `data-selectable` på etiketten,
  `data-autofocus` på feiloppsummeringen og `placement` på sprettoppvinduet
  ble stående etter at valget var tatt bort.
- **`fristil tema --merke1`, `--merke2` og `--merke3` ble lest som
  filnavn.** Flaggleseren godtok ikke sifre.
- **`fristil overta button --ut src/ui` ignorerte flagget** og skrev til
  standardmappa. Den stopper nå og ber om likhetstegn, slik `agent` gjør.
- **Advarselen fra `fs.dialog()` uten id ba om `id`.** Valget heter
  `titleId`, og det står nå i meldingen.
- **Eksempellinja i `fristil --hjelp`** hadde en linjefortsettelse som ble
  til fem mellomrom midt i kommandoen.
- **En deaktivert knapp med variant så aktiv ut.** `secondary`, `ghost` og
  `danger` hadde samme bakgrunn, tekst og kant med og uten `disabled`, og
  fikk hoverfarge under musa. Regelen for deaktivert sto over variantene og
  tapte på rekkefølgen.
- **Musa tok bort feilrammen og rammen på en valgt** avkryssingsboks, radio
  og bryter. Hover var løftet over tilstandene med `:not(:disabled)`.
- **Hjelpeboblen sto en hel boblebredde til venstre i RTL.**
- **Søkefeltet mistet forstørrelsesglasset** når det var ugyldig, gyldig
  eller deaktivert og `input.css` ble lastet etter `search.css`. Tilstandene
  setter nå `background-color` og ikke kortformen.
- **«(valgfri)» hadde kontrast 4,37:1 i lyst tema.** Teksten brukte fargen
  for deaktivert tekst. Den bruker nå `--fs-color-neutral-text-subtle`.
- **«(påkrevd)» kunne komme ut som «pÃ¥krevd».** Tegnet sto rått i
  stilarket, og en side uten `<meta charset>` fra en tjener som ikke sender
  tegnsettet, leste det feil. Det står nå som en escape.
- **Markup med både `data-required` og `data-optional` viste «(valgfri)».**
  Byggefunksjonen velger påkrevd, og stilarket gjør nå det samme.
- **Regelbøkene for kodeagenter sa tre ting som ikke stemte.** At
  registrering på en server gir «customElements is not defined» (den gjør
  ingenting, uten et ord), at siden «ser tom ut» uten registrering (det gjelder
  bare de tre frittstående), og at `tokens.css` må lastes før komponentens
  stilark (rekkefølgen betyr ikke noe). React-boka viser nå `fs.field()` med
  `useId()` for et felt, ikke `<fs-field>`, som gir hydreringsfeil med
  server-rendring. Formatet fra `fristil sjekk` står med alvoret,
  `fil:linje:kolonne: feil: melding`.
- **Lenkene til dokumentasjonen peker på `fristil.sobernetics.no`.**
  `homepage` i pakken, regelbøkene, `web-types.json` og lenkene diagnostikken
  skriver ut brukte `fristil.netlify.app`.
- **Byttet en patch ut et panel i `<fs-tabs>`, sto fanen og pekte på en id
  som ikke fantes.** Det nye panelet fikk verken id, rolle eller `hidden`.
  Det får nå den samme id-en fanen alt peker på. `<fs-suggestion>` gjør det
  samme for feltet og lista: et nytt felt får id-en ledetekstens `for` peker
  på.
- **Fanene tok piltaster med Alt, Ctrl og Cmd.** Alt+venstrepil er «tilbake»
  i nettleseren, og ble stoppet.
- **Escape i et sprettoppvindu inne i en modal dialog lukket begge.**
  Tastetrykket stopper nå i vinduet.
- **Feiloppsummeringen meldte en prosentkodet lenke som brutt.**
  `href="#f%C3%B8dselsdato"` peker på `id="fødselsdato"`, og oppslaget
  dekoder nå fragmentet slik nettleseren gjør.
- **Økttidsvarselet frøs når `warn-at` ble hevet mens dialogen sto.**
- **Tilkoblingslinja viste den gamle teksten** når `offline-text` eller
  `online-text` ble byttet mens den sto.
- **Skillelinja og skjelettet var usynlige i høykontrastmodus.** Begge var
  bare en bakgrunn. Linja bruker nå en systemfarge, og skjelettet får en
  kant.
- **Et kort som er en `<button>` hadde nettleserens knappeskrift,** 13
  piksler. Kortet arver nå hele skriften.
- **`<span aria-disabled="true">` i sidenavigeringen hadde ikke boksen til
  lenkene,** så rekka hoppet når «Neste» ble byttet inn på siste side.

## 0.27.1 (2026-10-03)

### Rettet

- **Størrelsen på `fristil.css` i regelbøkene.** Tre av dem sa «rundt 75 kB,
  under 10 kB komprimert» om en fil på 90 kB og 11 kB. Tallet var hardkodet i
  generatoren; det regnes nå ut av de samme `exports`-oppføringene fila
  bygges av. `bygg:css` skrev også KiB merket som kB, og telte
  UTF-16-kodeenheter framfor byte.

## 0.27.0 (2026-10-02)

### Lagt til

- **`fs.progress()` og `progress.css`.** En framdriftsstolpe på et ekte
  `<progress>`, så rollen og opplesningen av tallet kommer fra nettleseren.
  `data-color` gir `success`, `warning` og `danger`, og uten `value` blir
  stolpen ubestemt. `max` har standardverdien 100 og skrives alltid ut: HTMLs
  egen standard er `1`, og en `<progress value="40">` uten `max` viser en full
  stolpe uten at noe sier fra.

## 0.26.1 (2026-10-02)

### Rettet

- **Beskrivelsene i klassekatalogen stemmer med komponentsidene.** `classes.ts`
  og `web-types.json` leser frontmatteren fra hver komponentside, og fire av dem
  sa «én klasse» om en komponent med to. Hoverboksen i VS Code og
  JetBrains-IDE-ene siterte tallet videre.

## 0.26.0 (2026-10-02)

### Lagt til

- **`.fs-theme-control` lar brukeren velge tema uten JavaScript.** Klassen står
  på en radioknapp, og `value` sier hvilket tema den velger: `auto`, `light`
  eller `dark`. Selektoren er en ekstra linje på de to temablokkene i
  `tokens.css`, og den samme linja i temaer `buildTheme()` skriver. «Følg
  systemet» har ingen temablokk, siden en verdi uten blokk nettopp skal falle
  tilbake på mediespørringen. `light` og `dark` vinner over `data-theme` på
  `<html>`, slik at serveren kan sende et lagret valg mens et klikk slår
  igjennom før svaret er tilbake. `auto` gjør det ikke: har serveren skrevet
  `data-theme`, står serverens verdi, og det som lagrer valget må også fjerne
  attributtet.
- **Hvert av de tre valgene setter `color-scheme` selv.** `light` gir `light`,
  `dark` gir `dark`, og `auto` gir `light dark` så lenge `<html>` ikke bærer
  `data-theme="light"` eller `data-theme="dark"`. Det siste er ikke et tema, men beskjeden til nettleseren om at siden
  fungerer i begge, så den kan tegne sine egne flater etter systemet.

  Bruker du velgeren, skal du ikke skrive `color-scheme` på `<html>` selv: en
  regel utenfor et lag slår `@layer fristil`, og nettleserens egne flater blir
  låst til systemet mens brukeren har valgt noe annet. For den som ikke bruker
  velgeren, er ingenting endret, og bar `:root` har fortsatt ingen
  `color-scheme`.

  Overstyrer du et token per tema, må dine egne `[data-theme]`-blokker ha
  velgerens selektor ved siden av. CSS kan ikke skrive et attributt, så
  velgeren setter ingen `data-theme`.

## 0.25.0 (2026-10-01)

### Rettet

- **Språkvask i regelbøkene og dokumentasjonen.** Et «de» som skulle vært
  «dem», og en forklaring og et eksempel som var lånt fra en konkret
  feilrapport framfor å stå på egne bein. Teksten beskriver nå mekanismen:
  en innebygd komponent i en vertsside.

## 0.24.0 (2026-10-01)

### Lagt til

- **JetBrains-IDE-ene foreslår nå `fs-`-klassene.** `web-types.json` hadde
  bare de ni web-komponentene, så du fikk forslag på `<fs-field>` men
  ingenting på `fs-button`, enda klassene er den eneste delen en
  CSS-komponent har. Nå står alle 72 under `contributions.css.classes`, med
  komponentnavn og lenke til dokumentasjonssiden.

  VS Code-utvidelsen har hatt dette hele tiden, i kode framfor i data, så
  dette retter en skjevhet mellom de to editorene. Lista bygges av
  `classesData()`, den samme funksjonen som skriver `classes.ts`, så editoren
  kan ikke foreslå en klasse diagnostikken avviser.

## 0.23.0 (2026-10-01)

### Brytende

- **`data-theme="light"` deklarerer nå alle de lyse tokenene, ikke bare
  `color-scheme`.** Før sto blokken med én linje mens `[data-theme="dark"]`
  hadde alle 90, så lyst tema virket bare på `<html>`: et barn kan ikke
  overstyre en variabel det arver uten å deklarere den på nytt. Nå er
  attributtet en temagrense begge veier, på et hvilket som helst element, og
  et tema kan ligge inne i et annet.

  **Overstyrer du en farge per tema, må du legge til en `[data-theme="light"]`-
  blokk.** En deklarasjon på elementet selv vinner over en verdi det arver,
  uansett hvilket lag arven kom fra, så uten blokken står Fristils egen farge
  inne i en lys temagrense mens din gjelder ellers på siden. Oppskriften i
  «Tilpasning» viser alle fire blokkene.

- **Temageneratoren skriver nå også `[data-theme="light"]`.** `buildTheme()`
  skrev `:root`, mediespørringen og `[data-theme="dark"]`, men ikke den lyse
  blokken, så et generert tema hadde nøyaktig den samme asymmetrien: inne i en
  lys temagrense sto Fristils egen farge, mens temaets farge gjaldt ellers på
  siden. Har du et generert tema, må fila skrives om igjen med
  `fristil tema` for å få blokken.

- **`color-scheme` settes ikke lenger på `:root`.** Den står bare på
  `[data-theme="light"]` og `[data-theme="dark"]`, altså der noen har valgt et
  tema. Egenskapen arves nedover, så en verdi på roten gjaldt hele dokumentet,
  også der pakken bare er en gjest: en komponent som lastet `fristil.css` inn
  i en vertsside ga hele verten mørke rullefelt og skjemakontroller i mørk
  modus, langt utenfor komponenten selv.

  **Vil du at nettleserens flater skal følge systemet på hele siden, skriver
  du `color-scheme: light dark` på `<html>` selv.** Det er den samme avtalen
  som for lagrekkefølgen.

### Rettet

- **Regelbøkene for kodeagenter og dokumentasjonen sa ulike ord om det samme.**
  Regelbøkene under `agent/` skrev «byggerne» og «egendefinert element» der
  dokumentasjonen skrev «byggefunksjon» og «web component». En agent som får
  begge i konteksten møtte to navn på én ting. `sjekk-ordbruk.ts` vokter nå
  begge ordene, og leser også `README.md` i pakken, som den ikke gjorde før.

## 0.22.0 (2026-09-29)

### Brytende

- **Fargene er en matrise, ikke to lag.** En farge er et punkt i en matrise av
  **familie** (`accent`, `visited`, `brand1-3`, `neutral`, `danger`, `warning`,
  `success`) og **rolle** (`surface`, `border-subtle`, `border`,
  `border-strong`, `fill`, `content`, `text-subtle`, `text`, `text-strong`).
  Navnet er `--fs-color-<familie>-<rolle>`.

  `--palette-*` og `--semantic-*` er borte. Det samme er `--size-*`, som nå
  heter `--fs-spacing-*`. Hvert fargenavn, hver avstand, hver linjeavstand,
  hvert ikon, skyggen og fokusringen heter nå `--fs-<slag>-<navn>`, som hos
  Tailwind, daisyUI og Digdir, og slaget i navnet er det som lar Tailwind-temaet
  bli generert framfor skrevet av for hånd. De tretten `--font-size-*` og
  `--font-weight-*` beholder navnene sine, siden de alt følger CSS-egenskapen
  de setter.

- **Kontrasten er garantert av konstruksjonen.** Kuløren er konsumentens,
  lysheten er rollens. Lyshetene er regnet fram mot et sveip rundt hele
  fargesirkelen på den høyeste metningen sRGB kan vise, så løftene holder
  uansett merkefarge. Justeringspasset som flyttet fargen din etterpå er borte,
  og det samme er metningstaket `maxChroma`: uten et pass å mate finnes det
  ingenting å dempe for.

- **Generatoren er 352 linjer mot 744.** `buildScale`, `buildNeutralScale`,
  `adjustForContrast`, `SCALE_STEPS`, `NEUTRAL_STEPS`, `MAX_CHROMA`,
  `CHROMA_FLOOR`, `CHROMA_CEILING` og typen `AdjustResult` er fjernet fra
  `@fristil/designsystem/farge`, som nå bare har fargeregningen. Fra
  `@fristil/designsystem/tema` er typen `ThemeAdjustment` og feltet
  `Theme.adjustments` borte.
  En familie du utelater arver Fristils egen framfor å felle kjøringen, så
  `fristil tema --aksent=#7c3aed` er nok. Flagget het `--interaktiv`, og heter
  nå `--aksent`, som familien. To navn på den samme fargen var nettopp det
  matrisen skulle bli kvitt.

- **To nye roller og ett nytt lag kom av migreringen.** `border-strong`, fordi koden brukte
  tre kantnivåer og matrisen hadde to: en feltramme som endrer seg ved hover,
  og en tabellstrek som er tydeligere enn en radskiller. `text-strong`, fordi
  brødtekst satt til `text` ble `#4a4d51` der den før var `#1a1a1a`, altså
  8,5:1 mot hvitt der den hadde 17,4:1. Kravet holdt, lesbarheten ikke.
  Brødteksten står nå på `text-strong`, `#27292b`, som er 14,6:1. Og `raised`,
  som er et lag den nøytrale familien har ved siden av rollene, siden tekst må
  holde mot et kort som ligger over et kort.

### Lagt til

- **`fristil sjekk-tema <fil…>`** kontrollerer et tema noen har skrevet selv,
  og sier hvilken celle som ryker og hvorfor. Den teller verdiene konsumenten
  selv skrev: både filtallet og løftetallet er de samme for én linje som for et
  helt tema, siden standardverdiene fyller hullene.

- **Tre nye inngangspunkter:** `./kontrakt` med rollene og løftene, `./matrise`
  som bygger et tokensett av merkefarger, og `./tema-sjekk`.

### Rettet

- **Gjeldende side i pagineringen forsvant under musa.**
  `.fs-pagination a:hover` slo `[aria-current="page"]` på spesifisitet, så
  sidetallet brukeren sto på fikk en lys flate mens teksten ble stående i
  `accent-content`: 1,09:1 i lyst tema og 1,25:1 i mørkt. Gjeldende side er nå
  unntatt fra regelen og har sin egen hover. Feilen har vært der siden
  pagineringen kom, og ingen test så den, fordi `:hover` ikke kan leses av
  `getComputedStyle`.

  `hover.browser.test.ts` fører nå musa over tolv av de fjorten hover-reglene
  som bytter bakgrunn, i begge temaer, og krever 4,5:1. De to siste ligger bak
  et pseudoelement og bak en `@supports` Firefox ikke har, og kontrolleres på
  tokenparet. Lista er bundet til stilarkene, så en ny slik regel uten et
  tilfelle feller testen, og hvert tilfelle påstår at flaten under musa er en
  annen enn flaten uten.

- **Siste steg i brødsmulestien ble blått under musa.** Samme årsak:
  `:hover` slo `[aria-current="page"]`. Gjeldende steg er ikke et sted å gå,
  og står nå urørt.

- **Tre steder i dokumentasjonen sto «byggefunksjon» der ordet var et verb,**
  som «generatoren byggefunksjon skalaene». Setningene ga ingen mening.

- **«Tilpasning» sa «fire veier» over en tabell med tre rader.**

- **«Eget tema» sa at skriften settes i `@layer fristil`.** Den står i
  `fristil-tema`.

## 0.21.0 (2026-09-28)

### Lagt til

- **Folketelling over attributter bare morferen leser.** `fs.browser.test.ts`
  kaller hver byggefunksjon og krever at `data-ignore-morph` kommer ut fra
  nøyaktig `connectionStatus`, `sessionTimeout`, `suggestion` og `toast`, og at
  `data-preserve-attr` ikke kommer ut fra noen. Vakten feller både et nytt
  sted attributtet dukker opp og et sted det forsvinner fra, siden begge
  endrer hva malen må skrive. Hjelperen i `morfing.browser.test.ts` hopper
  over attributter som står i en fredningsliste, slik den ekte løkka gjør. Står
  et navn der, fjerner løkka ingenting for nettopp det attributtet, og testen
  etterprøver ingenting. Noen av fixturene bygges av byggefunksjonene, og der
  feller folketellingen. Andre er skrevet for hånd, som en Go-mal ville gjort,
  og der feller en ny påstand i hjelperen om at lista er tom.

### Rettet

- **`<fs-field>` leter ikke lenger etter `data-role` på hjelpetekst og
  feilmelding.** Komponenten leste `[data-role='help']` og
  `[data-role='error']` ved siden av klassene `fs-help-text` og
  `fs-error-text`. Kroken sto bare i en `querySelector` i kilden, uten tester
  og uten omtale noe sted, så ingen kunne bygge på den med vilje. `data-role`
  er uprefikset og eies i praksis av andre, og en app som brukte det til noe
  annet inne i et felt fikk sitt eget avsnitt adoptert som feilmelding, uten at
  noe sa fra. Komponentsiden sier nå hva komponenten faktisk krever, og en test
  holder fjerningen på plass.

  Fjerningen er ingen brytende endring etter reglene øverst. Ingen
  byggefunksjon skrev attributtet og ingen komponent satte det, så ingenting i
  konsumentens markup endrer betydning: den virker som før, den blir bare ikke
  koblet.

- **Dokumentasjonen påsto mer enn den kunne vise.** «Holder markupen der,
  holder den overalt» var en påstand om alle morfere, mens vi kjører løkka til
  én. Kravet står nå slik det er: det en komponent har satt, skal overleve at
  attributter blir fjernet fra et element som består. Og `data-preserve-attr`
  og `data-ignore-morph` er beskrevet som morferens egne attributtnavn, siden
  et `data-*`-attributt bare betyr noe for koden som leser det.

- **«To komponenter eier sitt eget innhold» var tre.** `<fs-toast>` sto ikke i
  lista i «Markup og oppførsel», og at `fs.suggestion()` setter
  `data-ignore-morph` på statusområdet sto bare på komponentsiden, ikke der
  regelen forklares.

- **`overta` sa ingenting om tilgjengelighetsansvaret.** Siden om tilpasning
  sier nå at en overtatt og endret komponent ikke dekkes av en
  tilgjengelighetserklæring som viser til designsystemet.

## 0.20.0 (2026-09-28)

### Lagt til

- **`fristil agent` og regelbøkene i `agent/`.** Seks regelbøker skrevet for
  kodeagenter som Claude Code og GitHub Copilot, én per miljø: `html`, `maler`,
  `bundles`, `react`, `astro` og `datastar`. Hver er komplett for sitt miljø og
  nevner ingen andre, siden en agent som leser om `className` i et prosjekt med
  Go-maler er en agent som skriver `className` i en Go-mal. Vue, Svelte, Solid
  og Lit deler `bundles`, og `--rammeverk=svelte` peker dit.

  Hver fil har de fire feilene en agent gjør oftest øverst: glemt stilark,
  oppfunne komponenter og varianter, hardkodede farger og bommet registrering.
  Så følger alle komponentene med klasse, element, attributter og lovlige
  verdier, tokenlagene, de tre reglene for web components, og sjekken som
  retteløkke. Kommandoen leser miljøet av `package.json`, og `--rammeverk=<navn>`
  overstyrer.

  Kommandoen skriver aldri en fil. `AGENTS.md`, `CLAUDE.md` og
  `.github/copilot-instructions.md` er konsumentens egne, og et verktøy som
  skriver i dem må gjette stier, flette med innhold det ikke har skrevet, og
  holde en kopi i takt med pakken. Regelboka blir derfor stående i pakken, på
  `node_modules/@fristil/designsystem/agent/<navn>.md`, og følger versjonen.
  Mappa er med i tarballen.

  De samme filene ligger også på dokumentasjonssiden, på `/llms.txt` og
  `/agent/<navn>.md`. Den viktigste agenten har ingen `node_modules`: blir noen
  bedt om å lage et skjema med Fristil i en tom mappe, skrives markupen før
  `npm install` har kjørt.

  Filene genereres av `scripts/generate-agent.ts`, og `scripts/sjekk-agent.ts`
  feller hvis de er utdaterte, hvis en komponent mangler i en av dem, hvis et
  markupeksempel ikke tåler `diagnoseMarkup`, hvis en importsti ikke finnes i
  `exports`, hvis et tokennavn ikke finnes, eller hvis en `html`-blokk
  importerer et pakkenavn der nettleseren trenger en URL.

### Rettet

- **Versjonen i dokumentasjonens CDN-adresser kom fra 74 hardkodede steder.**
  `prepare-version` skrev dem om ved hver utgivelse, men et omskrivingssteg må
  finne den gamle versjonen for å bytte den, så en adresse som hadde glidd ble
  stående og pekte på en eldre pakke enn teksten rundt beskrev. Kilden har nå
  plassholderen `@fristil/designsystem@VERSJON`, og `remark-versjon.mjs` setter
  inn versjonen fra `package.json` når siden bygges. Omskrivingssteget er
  fjernet, og fire vaktposter passer på: tre på at kilden bruker plassholderen,
  og `sjekk-bygget-versjon.ts` på at den faktisk ble byttet ut i det bygde
  resultatet.

- **To kodeeksempler i dokumentasjonen importerte et pakkenavn i nettleseren.**
  Datastar-sporet på [Rammeverk](https://fristil.sobernetics.no/rammeverk/) og
  dialogen på
  [Bekreft en handling](https://fristil.sobernetics.no/monster/bekreftelse/) hadde
  `import … from "@fristil/designsystem/field"` i en `<script type="module">`.
  Ingen av sidene har et byggesteg, og en nettleser slår ikke opp et pakkenavn
  uten byggesteg eller importmap, så koden feilet stille for den som limte den
  inn. Begge bruker nå hele URL-en.

  Regelen fantes i `sjekk-oppskrifter.ts`, men den leser bare komponentsidene
  og velger regel ut fra navnet på fanen, så de to sto med feilen i flere
  runder. `sjekk-nettleserimport.ts` dekker nå alle sidene uavhengig av fane:
  en `html`-blokk er markup for nettleseren uansett hvor den står.

## 0.19.0 (2026-09-28)

### Lagt til

- **`maxChroma` i temageneratoren, og `--maks-metning` på kommandolinja.**
  Taket på metningen i de kulørte skalaene har stått fast på 0,16 i OKLCH. De
  fleste merkefarger ligger under det, men neon gjør ikke: `#39ff14` ligger på
  0,286 og mistet 44 prosent mot taket, `#ff2d6f` på 0,240 og mistet 33. Taket
  kan nå settes, i `buildTheme({ maxChroma })`, med `--maks-metning` på
  kommandolinja, eller som `maksMetning` i en oppskriftsfil. Standarden er den
  samme som før, så et tema som ikke oppgir noe kommer ut likt.

  Kontrastkravet berøres ikke. Taket styrer metning, mens kontrasten kommer av
  de faste lyshetene i skalaen og av passet som måler hvert par etterpå og
  flytter lysheten. Mer metning gir flere slike justeringer, ikke en svakere
  garanti, og et merke med hevet tak kjøres nå gjennom hele listen av par i
  `theme.browser.test.ts`. Den nøytrale skalaen har sitt eget, mye lavere tak,
  og er uendret.

  Oppskriftsfila sier nå fra om en ukjent toppnøkkel, slik dokumentasjonen
  alltid har lovet. En fil som har stått med en skrivefeil og virket, stopper
  derfor nå. `$schema` er fortsatt lovlig: editorer skriver den inn av seg selv,
  og den sier ingenting om temaet. En fil som er gyldig JSON, men ikke et
  objekt, får også en forklaring framfor et stakkspor fra Node.

  `buildTheme` avviser et tak utenfor 0,01 til 0,33. Et negativt tak speilet
  fargen og gjorde knallgrønt til magenta, `NaN` ga en feilmelding om en
  heksadesimal farge som aldri var oppgitt, og 0 ga et helt grått tema, alle
  tre i stillhet.

## 0.18.0 (2026-09-27)

### Lagt til

- **`fristil sjekk <fil…>` og `@fristil/designsystem/diagnostics`.** Sjekken
  editorutvidelsen kjører mens du skriver, elementer som ikke finnes,
  attributter elementet ikke har, verdier utenfor lista, klasser som
  `fs-buton` og `<fs-field>` uten kontroll, ligger nå i pakken.
  Kommandolinjen leser filer eller standard inn og skriver hvert funn som
  `fil:linje:kolonne: melding`, med feilkode ved funn. `diagnoseMarkup(html)`
  er den samme sjekken som funksjon, for en test i appen som kjører den over
  HTML-en serveren faktisk sender, der det ikke finnes noen malfil å sjekke.
  Editorutvidelsen importerer nå diagnostikken fra pakken, og listene den
  sjekker mot genereres inn i pakken som `elements.ts` og `classes.ts`.
- **`<fs-popover>`, `<fs-suggestion>` og `<fs-dialog>` kobler fra bar
  struktur,** som fanene og feiloppsummeringen. En knapp og et panel med
  klassen `fs-popover` er nok: komponenten setter `popover="manual"`, lager
  id-en og skriver `aria-controls` på knappen, ellers den første knappen
  utenfor panelet som ikke peker på noe annet. En `<label>`, et `<input>`,
  en `.fs-suggestion__list` med `<li>` og et statuselement er nok for
  forslagsfeltet: komponenten setter rollene, lager id-ene, skriver `for`
  og `aria-controls`, og holder lista lukket til brukeren rører feltet.
  Dialogen får klassen, og navnet sitt fra den første overskriften når den
  ikke alt har et fra `aria-labelledby` eller `aria-label`, med en id
  komponenten lager om den mangler; peker `aria-labelledby` på en overskrift,
  er det den som får tittelklassen. Bare det som mangler skrives,
  `suggestion.css` holder en bar liste skjult til komponenten er
  registrert, og advarslene sier hva som faktisk mangler.
  `derivedParts` og `uniqueId` i `/host-element` er hjelperne bak.
- **`<fs-tabs>` og `<fs-error-summary>` kobler fra bar struktur.** En
  `.fs-tabs__list` med knapper og ett `.fs-tabs__panel` per knapp er nok:
  komponenten setter rollene, lager id-ene, kobler `aria-controls` og
  `aria-labelledby`, og skjuler panelene som ikke er valgt. Valget leses fra
  `aria-selected`, ellers fra hvilket panel som ikke er `hidden`.
  Feiloppsummeringen får klassen, `role="alert"` og `tabindex="-1"`, og
  overskriften klassen sin. Det serveren har skrevet står, og det
  komponenten fylte inn settes tilbake etter en patch, med de samme id-ene.
  `tabs.css` viser bare det første synlige panelet til komponenten er
  registrert, så innholdet ikke hopper. Kotlin-malen i spilldemoen skrev sju
  attributter per fane for hånd. `fs.tabs()` og `fs.errorSummary()` er som
  før, for markup som lages med JavaScript.

  To ting endrer seg for markup som alt fantes. Under `server-controlled`
  setter fanene fortsatt ikke brukerens valg tilbake, men skriver nå ut det
  markupen sier: `aria-selected`, tabbestoppet og `hidden` i takt, så en
  patch som bare rørte panelene flytter også markeringen. Det komponenten
  selv skrev teller ikke som markupens svar. Og advarselen om manglende
  `tabindex` på feiloppsummeringen er borte, siden komponenten setter den.
- **`@fristil/designsystem/register`: `defineFs()` registrerer alle ni
  web-komponentene i ett kall,** også fra `dist/register.js` på en CDN.
  Spilldemoen sto med sju `defineFs*`-kall i en `useEffect`, altså etter
  første tegning, og den første meldingen fra hendelsesstrømmen kom i gapet:
  «reportSuccess is not a function». Dokumentasjonen sier nå: registrer ved
  import, aldri i en effekt.
- **De frittstående komponentene har funksjoner som venter på
  registreringen:** `showToast(element, tekst, valg)`,
  `reportFailure(element)`, `reportSuccess(element)`,
  `extendSession(element)` og `resetSession(element)`. De venter på
  `customElements.whenDefined` for elementets tagnavn og kaller så metoden,
  så et kall som kommer for tidlig blir gjort i stedet for å feile. Et
  element ingen registrerer gir en advarsel i konsollen etter tre sekunder.
  `whenUpgraded(element)` i `/host-element` er hjelperen bak dem.
- **`@fristil/designsystem/fristil.css`: alle stilarkene i én fil.** For den
  som lenker fra CDN eller `node_modules` uten byggesteg. De enkelte stilarkene
  henter delene sine med `@import`, som nettleseren først ser når fila er
  lastet, og på mobilnett sto feltene uten ramme til den andre runden kom;
  spilldemoen forhåndslastet fem filer for hånd for å komme rundt det. Fila
  bygges av CSS-oppføringene i `exports`, med `tokens.css` først, uten
  `@import` og uten kommentarer. Et byggesteg bruker de enkelte stilarkene som
  før. Tailwind-temaet er ikke med, siden det ikke er et stilark for en side.
- **Dialogen kan ha en farget topp.** `fs.dialog({ color })` gir `data-color`
  på dialogen og en ny `header`-del som pakker overskriften, med en valgfri
  `subtitle` under. Fargene er varslerens, `info`, `success`, `warning` og
  `danger`, og `brand` for merkefargen. Med toppen i markupen flyttes luften
  fra dialogen til delene, så båndet går helt ut i kantene; uten den står
  dialogen som før. To dialoger i spilldemoen skrev om padding på tre
  klasser for å få til dette, og det brakk ved en oppgradering.
  `fs.dialog.colors` og `fs.dialog.isColor` lister og sjekker verdiene.

## 0.17.0 (2026-09-27)

### Brytende

- **`idEllerReserve` heter `idOrFallback`.** Hjelperen i `@fristil/designsystem/shared`
  var den siste eksporterte identifikatoren på norsk, og identifikatorer i
  pakken skal være engelske. Ingen alias: pakken har ingen konsumenter ennå,
  og en brytende endring gjøres én gang. Parameteren `oppgittId` i
  byggefunksjonene heter `givenId`; den er intern.

## 0.16.0 (2026-09-27)

### Lagt til

- **`reset()` på `<fs-session-timeout>`** nullstiller klokka uten å sende
  `session-extend`, for en app som alt har forlenget økten selv, som når en
  autolagring gikk gjennom.
- **`--fs-toast-layer`** styrer `z-index` på varselregionen, med `60` som
  reserve.
- **`isToastColor`** eksporteres ved siden av `toastColors`.
- **`fs.popover()` tar `placement`.** `fs.popover.isPlacement` sjekker en
  verdi, også i `/react`, og `popoverPlacements` fra hovedinngangen lister
  dem, med typen `PopoverPlacement`. Før måtte attributtet skrives for hånd
  uten typesjekk.
- **`--fs-suggestion-layer`** styrer `z-index` på forslagslista, med `30`
  som reserve.

### Rettet

- **Escape i `<fs-session-timeout>` forlenger, og dialogen kommer ikke
  tilbake.** Komponenten lyttet ikke på `close`, så neste tikk så en lukket
  dialog etter varselgrensen og åpnet den igjen, ett sekund etter Escape,
  hver gang, med en ny `session-warn`. Escape regnes nå som «jeg er her» og
  gjør det samme som knappen.
- **Skjermleseren får vite hvor lenge det er igjen i det varselet åpnes.**
  Tallet i avsnittet er `aria-hidden`, og live-området ble fylt først ved
  neste terskel, så med standardverdiene hørte skjermleseren «Vi logger deg
  ut om  for å beskytte opplysningene dine», og første tall kom tre minutter
  senere.
- **`<fs-session-timeout>` står stille etter utløpet og etter «Logg ut nå»**
  til `extend()` eller `reset()` kalles. Før startet syklusen på nytt av seg
  selv, med ny dialog og ny `session-expired` hvert `expires-at`-sekund, og
  en app som brukte mer enn ett sekund på utloggingen fikk dialogen tilbake.
- **`warn-at` og `expires-at` sjekkes.** Et tall som ikke er et tall, eller
  et varsel som ikke kommer før utløpet, gir beskjed i konsollen framfor
  stillhet. `warnAt` og `expiresAt` har fått settere, rulling i en boks
  teller som aktivitet, og hver forekomst har sin egen overskrift-id.
- **Pausen i `<fs-toast>` holder til både musa og fokus har forlatt
  meldingen.** Den var to uavhengige par, og musa som gikk ut startet klokka
  igjen mens fokus sto i meldingen, som så forsvant under brukeren.
- **`dismiss()` flytter fokus til meldingen ved siden av** når meldingen som
  lukkes hadde fokus. Før falt fokus til `body`, og neste Tab startet øverst
  på siden.
- **Varselregionen er `aria-atomic="false"`**, både fra `fs.toast()` og fra
  komponenten. `status` er atomisk som standard, og hele stabelen ble lest
  opp på nytt for hver ny melding.
- **Regionen heter «Varsler» begge steder.** Komponenten sa «Meldinger» når
  attributtet manglet, `fs.toast()` sa «Varsler». Et tomt `duration` gir
  standardverdien framfor null, og en ukjent `color` gir ingen kant.
- **`<fs-connection-status>` melder `connection-lost` én gang per utfall.**
  Nettlesere fyrer gjerne flere `offline` på rad, og hver ga en ny hendelse
  og en ny opplesning av den samme linja. Linja settes nå inn tom og fylles
  i neste tegning, slik at live-området finnes før innholdet kommer.
  `offlineText` og `onlineText` har fått settere.
- **`<fs-suggestion>` lukker lista når fokus forlater komponenten.** Tab
  gikk videre til neste felt, og lista ble stående over det med
  `aria-expanded="true"` på et felt som ikke lenger hadde fokus. Lytteren på
  `document` er borte: et trykk i lista holder fokus i feltet, fokus på noe
  inne i komponenten lar lista stå, og alt utenfor lukker den. Dermed virker
  feltet også inne i en skyggerot, der klikket i
  feltet før ble regnet som et klikk utenfor og lukket lista i samme klikk
  som åpnet den.
- **«Ingen treff» følger lista.** Meldingen er søsken til lista og ble
  stående synlig under et lukket felt etter Escape. `fs.suggestion()` skriver
  den også skjult på et lukket felt uten alternativer, som er det anbefalte
  oppsettet for asynkront søk; før sto meldingen der alt ved sidelasting.
- **Markeringen ryddes i det alternativet filtreres bort**, også med
  `server-controlled`. Før pekte `aria-activedescendant` på et skjult
  alternativ, og skjermleseren leste det opp.
- **Alternativene kjennes igjen på `role="option"`**, ikke på klassen. En mal
  med egen styling fikk verken filtrering eller piltaster, uten et ord.
- **`<fs-suggestion>` sier fra når `[role="status"]` mangler.** Antall treff
  leses opp der, og uten elementet sto komponenten stille.
- **`fs.suggestion()` skriver `aria-selected` og `aria-activedescendant`
  under samme vilkår**, altså bare når lista er åpen. Før fikk en lukket
  liste det ene uten det andre.
- **Det markerte alternativet vises i høykontrastmodus**, med systemfargene.
- **`<fs-popover>` står på riktig side i `dir="rtl"`.** Posisjonen er
  fysisk, men stilarket brukte den som `inset-inline-start`, som er høyre
  kant i en side som leses fra høyre. `start` og `end` i `placement` følger
  nå leseretningen.
- **`top-start` og `top-end` klemmes inn i vinduet.** Et panel ved toppen av
  siden lå helt utenfor skjermen, uten å kunne rulles fram. Er det ikke
  plass på den siden plasseringen ber om, legges panelet på den andre.
- **Verten følger med når nettleseren selv lukker et `popover="auto"`.**
  Håndskrevet markup med bare `popover` er `auto`, og etter en lett
  avvisning sto verten med `open` og knappen med `aria-expanded="true"`
  over et lukket panel. Komponenten lytter nå på `toggle`.
- **Klikk utenfor et sprettoppvindu i en skyggerot** leser
  `composedPath()`, så et klikk i panelet ikke regnes som utenfor.
- **`<fs-dialog server-controlled>` lukker når patchen tar `open` fra en
  modal dialog.** Reparasjonen var slått av, men ingen kalte `close()`, og
  dialogen sto igjen i topplaget med `display: none` mens resten av siden
  var inert.
- **`<fs-tabs>` hopper over deaktiverte faner.** Piltastene, Home og End
  valgte en fane med `disabled`, `focus()` på en deaktivert knapp gjør
  ingenting, og raden sto uten en eneste fane som kunne få fokus.
  Tastaturbrukeren var låst ute. `select()` avviser dem også.
- **Faner i faner er hver sin rad.** Komponenten fant faner og paneler i hele
  undertreet, så et klikk på en indre fane skjulte det ytre panelet den sto i.
- **Panelet finnes gjennom `aria-controls`.** Koblingen står i markupen og
  leses derfra, med rekkefølgen som reserve bare for markup uten
  `aria-controls`. Panelene kan dermed stå i en annen rekkefølge enn fanene,
  og utenfor verten. Peker `aria-controls` på en id som ikke finnes, sier
  komponenten fra i konsollen. Peker to faner på det samme panelet, vises
  det når en av dem er valgt.
- **Tabbestoppet flyttes når en patch deaktiverer fanen brukeren valgte**,
  til den neste fanen som kan få fokus. Valget står. Har brukeren ikke valgt
  noe, er markupen serverens, og komponenten rører den ikke.
- **Venstre og høyre pil bytter retning i `dir="rtl"`.**
- **`selected` på `<fs-tabs>` kan settes.** Getteren sto uten setter, og
  `faner.selected = 1`, som dokumentasjonen viste, kastet.
- **`fs.tabs()` med negativt `count` gir en tom rad** framfor å kaste.
- **`<fs-error-summary>` prøver igjen når fokus ikke landet.** Sto boksen i et
  skjult panel eller en lukket dialog i det den kom, feilet `focus()` i
  stillhet mens flagget «har flyttet fokus» ble satt, og boksen fikk aldri
  fokus da forelderen ble synlig og lista byttet ut. Gjenforsøket skjer bare
  når ingen står i et felt, så live-validering som patcher lista ikke river
  fokus ut av feltet brukeren retter i.
- **En lenke til en `<label>` uten kontroll følger `for`** dit den peker,
  som til en gruppe.
- **`<fs-error-summary>` sier fra når `tabindex` mangler.** Uten det gjør
  `focus()` ingenting, og hele grunnen til komponenten forsvant i stillhet.
- **En lenke til en `<label>` som omslutter kontrollen** sender fokus til
  kontrollen, ikke til ledeteksten.
- **Rullingen til feltet følger sidens `scroll-behavior`** framfor å tvinge
  `smooth`, så `prefers-reduced-motion` gjelder av seg selv.
- **`<fs-field>` eier bare det den selv skrev.** Komponenten leser
  `aria-invalid`, `aria-describedby` og `disabled` fra kontrollen, fordi
  serveren kan ha skrevet feltet med `fs.field()`. Skillet mellom serverens
  ord og komponentens eget ekko fantes bare for `aria-invalid`, og de to
  andre hadde samme feil: `aria-describedby` pekte fortsatt på feilmeldingen
  etter at feltet var gyldig, og på en hjelpetekst en patch hadde fjernet, og
  `felt.disabled = false` slo ikke av et `disabled` komponenten selv hadde
  satt. Minnet er nå nøklet på kontrollen og overlever at feltet flyttes,
  slik React gjør ved en omstrukturering, og at kontrollen forsvinner og
  kommer tilbake i en patch. Id-er serveren selv la i `aria-describedby` blir
  med videre.
- **Ingen `aria-disabled` på kontrollen.** Komponenten skrev det ved siden av
  `disabled`, og strøk samtidig et `aria-disabled` konsumenten selv hadde
  skrevet. `computeFieldAttributes` er kontrakten, og den skriver det bare på
  ledeteksten; et ekte `disabled` er alt synlig for hjelpemidlene.
- **Serverens `aria-invalid` står ordrett når det er serveren som sier feltet
  er ugyldig.** `false` er gyldig og vanlig i håndskrevet HTML, og ble strøket
  ved hver patch. `grammar` og `spelling` betyr ugyldig, men ble lest som
  «ikke true» og strøket på samme måte. Tom streng leses som `false`, slik
  ARIA sier.
- **`requiredMarker` som egenskap betyr det samme som attributtet.** Setteren
  skriver `"none"` bokstavelig, siden `required-marker="none"` overstyrer en
  `data-required` serveren skrev på ledeteksten. Før fjernet setteren
  attributtet, og markeringen kom tilbake fra ledeteksten. Getteren leser nå
  markupen, ledeteksten medregnet, framfor bare sitt eget attributt.

## 0.15.0 (2026-09-26)

- **`web-types.json` følger med pakken.** Det er JetBrains sitt format for
  fullføring og forklaring i HTML, med de ni `<fs-*>`-elementene og
  attributtene deres. IDE-en finner den selv fra `node_modules`, gjennom
  feltet `web-types` i `package.json`. Etterprøvd i IntelliJ IDEA Ultimate 2026.2:
  fullføring av elementene, attributtene og verdiene, og forklaring med
  lenke. Fila genereres fra `editor/metadata.ts` i repoet, der
  VS Code-utvidelsen også lages.
- `observedAttributes` på komponentklassene er nå skrivebeskyttede tupler
  (`as const`) i stedet for `string[]`. Verdiene er de samme. En klasse som
  arver fra en komponent og skriver over `observedAttributes` med `string[]`
  får en typefeil, og må bruke `as const` den også.

## 0.14.0 (2026-09-24)

### Brytende

- **Verten heter `host` i alle byggefunksjonene.** Den delen serveren skriver,
  og komponenten fester seg på, het tre ting: `host` i `fs.dialog()` og
  `fs.popover()`, `region` i `fs.toast()` og `container` i `fs.errorSummary()`.
  Tre ord for den samme tingen, og to av dem sa ikke hva den var. De heter nå
  `host`, som er ordet arkitekturen bruker om den ellers.

  `fs.connectionStatus()` og `fs.sessionTimeout()` er urørt. De har bare én
  del, og returnerer attributtene flatt, slik `fs.button()` gjør. Nøkkelen
  finnes der verten selv bærer attributter. `fs.field()`, `fs.tabs()` og
  `fs.suggestion()` har mange deler og ingen `host`, fordi verten deres
  ikke har noe å bære.

  ```diff
  - <fs-toast {...varsler.region} />
  + <fs-toast {...varsler.host} />
  - <fs-error-summary {...feil.container}>
  + <fs-error-summary {...feil.host}>
  ```

### Lagt til

- **`setAttributes` tar `null`.** `document.querySelector()` gir
  `Element | null`, så hvert eneste kallsted i en `strict`-app måtte skrive en
  vakt eller et utropstegn rundt et oppslag som nesten alltid treffer. Den gjør
  nå ingenting på `null`, som `element?.classList`. Parameteren er utvidet, så
  ingen kallsteder brytes.

### Rettet

- **Panelet i `<fs-popover>` nullstiller lista.** Panelet er ofte en `<ul>`
  med handlinger, og `.fs-popover` hadde ingen `list-style`. Markupen i
  dokumentasjonen skrev `data-variant="plain"` for å bøte på det, men det
  attributtet finnes bare på `.fs-list` og traff ingen regel, så panelet sto
  med nettleserens kuler. Nullstillingen hører i pakken og ikke
  hos konsumenten.

- **`ref` virker på de egendefinerte elementene i JSX.** Typene bygget på
  `HTMLAttributes`, som ikke har `ref`; den ligger i `RefAttributes`. Derfor
  var `<fs-toast ref={kø} />` en typefeil, altså nøyaktig mønsteret
  dokumentasjonen anbefaler for å kalle `.show()` og `.hide()` fra React. Alle
  vertene bygger nå på en felles `Host`-type som har begge.

- **`warn-at` og `expires-at` godtar det byggefunksjonen sender.** De sto som
  `number` i JSX-typene, mens `fs.sessionTimeout()` sender strenger, slik
  HTML-attributter er. Det er den samme feilen som `tabIndex: "0"`, motsatt
  vei, og den viste seg bare i en ekte React-app.

- **`fs.connectionStatus()` og `fs.sessionTimeout()` reklamerte med en død
  klasse.** Begge sender ut `fs-connection-status` og `fs-session-timeout`,
  men stilarkene stylet bare elementnavnet, så klassen gjorde ingenting. Nå
  treffer regelen begge, og en konsument som setter klassen på noe annet enn
  elementet får den samme oppførselen.

## 0.13.0 (2026-09-24)

### Brytende

- **`.fs-dialog` er en kolonne når `.fs-dialog__body` er et direkte barn.**
  Det er rettelsen under, men den endrer hvordan innholdet legger seg for
  markup som alt finnes, og det er den strukturen dokumentasjonen viser. Marger
  mellom avsnitt slutter å falle sammen, og tekst og knapper som står rett i
  dialogen ved siden av kroppen blir egne rader i full bredde. En dialog uten
  `.fs-dialog__body` er urørt.

- **`display` kan ikke lenger settes alene på `.fs-dialog`.** En `<dialog>`
  uten `open` skjules av nettleserens eget stilark, og lagene sorterer bare
  innenfor ett opphav, så en hvilken som helst forfatterregel med `display`
  slår den skjulingen. Setter du din egen, må du ta med
  `dialog.fs-dialog:not([open]):not(:is(:popover-open)) { display: none }`,
  minst like spesifikk som din egen regel. Det står på komponentsiden og på
  siden om tilpasning. Dette er det eneste unntaket fra løftet om at en enkel
  selektor slår hva som helst i pakken.

### Rettet

- **Dialogen hopper heller ikke sidelengs.** 0.12.1 ga den plassen til en
  modal før den var det, og det loddrette hoppet var borte. Et vannrett kom i
  stedet: nettleserens eget stilark setter `max-width: calc(100% - 6px - 2em)`
  på `dialog:modal`, og det hadde vi ikke. På en skjerm som er 390 piksler
  bred gikk dialogen derfor fra 358 til 352 piksler i det `showModal()` kjørte,
  og flyttet seg tre piksler mot høyre.

  `.fs-dialog[open]:not(:modal)` inne i `<fs-dialog>` bruker nå `inset: 0` med
  `margin: auto`, det samme maksmålet på bredden og `overflow: auto`, altså de
  samme verdiene spesifikasjonen gir en modal, i logisk form. Maksmålet på
  høyden står med vilje bare på `.fs-dialog`, siden det er det strengeste av
  de to og dermed gjelder i begge tilstandene. Testen leser boksen før og
  etter `showModal()`, med to slags innhold, og krever at den står stille.

- **`.fs-dialog__body` ruller nå faktisk.** Klassen har hatt `overflow-y: auto`
  siden komponenten kom, uten at den kunne gjøre noe: dialogen var en blokk, så
  kroppens høyde var innholdsbestemt og ble aldri klippet. Det som rullet var
  dialogen selv, og bare når den var modal, så overskriften og knapperaden
  forsvant ut av syne sammen med teksten. `.fs-dialog:has(> .fs-dialog__body)`
  er nå en kolonne, og da krymper kroppen og ruller mens tittelen og knappene
  blir stående. Det er også det dokumentasjonen har sagt hele tiden.

  Regelen tar samtidig tilbake det den tok: en `<dialog>` uten `open` er skjult
  av nettleserens eget stilark, og en forfatterregel med `display` slår den
  uansett lag og spesifisitet. `dialog.fs-dialog:not([open]):not(:popover-open)`
  setter `display: none` igjen, ellers ville en lukket dialog stått som et kort
  oppå innholdet rundt, fra sidelasting og etter hver lukking. Unntaket for
  popover står der spesifikasjonens eget stilark har det, siden en popover
  aldri setter `open`.

  **Det gjør `display` til den ene egenskapen en konsument ikke kan sette fritt
  på `.fs-dialog`.** Gjør du det, må du ta den skjulte tilstanden tilbake selv.
  Det står nå på komponentsiden.

  Vilkåret i selektoren er en del av oppførselen, og står nå i tabellen over
  klassene. Kolonnen virker bare når kroppen er et direkte barn, og den endrer
  samtidig hvordan alt annet legger seg: marger mellom avsnitt slutter å falle
  sammen, og tekst og knapper som står rett i dialogen blir egne rader i full
  bredde. En dialog uten kropp er derfor urørt.

## 0.12.1 (2026-09-24)

### Rettet

- **Dialogen hopper ikke lenger på plass.** En dialog serveren vil vise sendes
  med `open`, ellers finnes ikke innholdet uten JavaScript, og nettleseren
  legger den da i den vanlige flyten. Først når komponenten kaller
  `showModal()` flyttes den til topplaget og midtstilles, og mellom de to
  øyeblikkene hopper den. På en treg forbindelse er hoppet godt synlig:
  testet i Chromium sto dialogen på topp 0 og landet på topp 128, og det ble
  meldt fra en telefon.

  `.fs-dialog[open]:not(:modal)` inne i `<fs-dialog>` plasseres nå som en
  modal allerede før den er det, med flaten bak malt av en skygge, siden
  `::backdrop` bare finnes i topplaget. Laget kan settes med
  `--fs-dialog-layer`, som er 40 i utgangspunktet.

  Regelen gjelder bare inne i verten. En `.fs-dialog` som brukes uten
  komponenten, og med vilje ikke er modal, står der den står.

## 0.12.0 (2026-09-24)

### Brytende

- **`ThemeInput` er en union.** Merkefargene kan utelates, men da skal ingen av
  dem stå: enten alle fire, eller ingen. Vilkåret står i typen og ikke bare som
  en feilmelding i kjøretid, så `buildTheme({ interactive, danger })` er en
  typefeil. En konsument som leste `input.interactive` fra en variabel av typen
  `ThemeInput`, må nå skille de to tilfellene. Meldingen i kjøretid står ved
  siden av, for oppskriften kan komme fra en JSON-fil eller et skript uten
  typer.

### Lagt til

- **Temageneratoren kan også sette skrift og form.** Den bygget fargene, og
  bare dem, og to systemer med den samme paletten ser fortsatt ulike ut når
  skriften og hjørnene er ulike. `buildTheme()` tar nå to valgfrie blokker,
  `typography` og `shape`. Seks av verdiene finnes også som flagg: `--skrift`,
  `--knapp-hjorner`, `--felt-hjorner`, `--flate-hjorner`, `--knapp-ramme` og
  `--knapp-vekt`. Vektene og linjeavstandene settes fra fil. Utelates begge
  blokkene, er temaet nøyaktig det det var før.

  Hjørnene er delt i tre framfor ett felles tall, fordi ett tall er feil:
  et annet norsk designsystem har helt runde knapper mens feltene har nesten
  rette hjørner, og med én verdi blir feltene kapsler. `buttonRadius` treffer knapp,
  paginering og hopplenke, `fieldRadius` felt, tekstområde og nedtrekksliste,
  og `surfaceRadius` de elleve flatene, meldingen og hjelpeboblen medregnet.
  Avkryssingsboksen, merket, etiketten, valggruppa, avataren og skjelettet
  står utenfor, fordi hjørnet der ikke er et stilvalg, men selve formen.

  Skriften skrives som en ekte regel på `:root` og ikke bare som et token.
  Fristil arver skrift med vilje, så et token alene ville ikke endret én
  eneste bokstav.

- **Den genererte fila ligger i sitt eget lag,** `fristil-tema`, erklært etter
  `fristil` med `@layer fristil, fristil-tema;`. Den lå i `@layer fristil`
  først, og da avgjorde rekkefølgen stilarkene ble lastet i. Den rekkefølgen
  har konsumenten ikke alltid i hånda: både Astro og TanStack Start legger sin
  bundlede CSS inn rett før `</head>`, altså etter en `<link>` appen selv har
  skrevet, og temaet tapte da mot pakkens egne verdier. Begge lagene ligger
  fortsatt foran usortert CSS, så konsumentens egne regler vinner som før.

- **Et tema kan la fargene stå.** Merkefargene er nå valgfrie, og utelates
  alle fire, lages et tema som bare setter skrift og form. Det er ikke en
  kuriositet: bruker organisasjonen allerede Fristils palett, er det nettopp
  skriften og hjørnene som skiller, og å kjøre fargene gjennom generatoren
  ville flyttet dem bort fra der de skal være. `#1362ae` kommer ut som
  `#1e6ab7`, siden skalaene regnes om i OKLCH fra merkefargen. Enten alle fire
  fargene, eller ingen: to farger kaster, siden resten av temaet da ville blitt
  bygget av standardfarger uten at noen ba om det. Se «Brytende» over for hva
  det gjorde med typen.

- **Verdier i et tema kan ikke bryte ut av regelen de skrives inn i.**
  Oppskriften er en JSON-fil som kan komme fra et annet repo eller fra et
  byggesteg, og `«4px; } html { display: none } :root { --x: 1` lukket både
  erklæringen og `:root`-blokka, og fikk en vilkårlig regel inn i
  `@layer fristil`. Tre veier til var åpne, og alle er etterprøvd i nettleser:
  `1px (` åpnet en parentes som slukte resten av stilarket, `Arial\` lot
  baksnabelen spise semikolonet, og `Arial</style><script>…` kjørte et skript i
  en side der CSS-en står inline. Verdier med `;`, `{`, `}`, `<`, `>`, `\`,
  `/*` eller styretegn avvises nå, parenteser og anførselstegn må gå opp, og
  meldingen navngir nøkkelen i oppskriften framfor variabelen vi skriver.

- **Et ukjent flagg eller en ukjent nøkkel stopper kjøringen** framfor å bli
  ignorert. `--knapp-hjørner` med ø er den naturlige norske stavemåten, mens
  flagget heter `hjorner`, og temaet kom før ut uten hjørnet og uten et ord.
  Det samme gjaldt en skrivefeil inne i oppskriftsfila, altså den som kan
  komme fra et annet repo.

- **Vekt og linjeavstand er tokens.** `--font-weight-regular`,
  `--font-weight-medium`, `--font-weight-semibold`, `--font-weight-bold`,
  `--semantic-line-height-default`, `--semantic-line-height-heading`,
  `--semantic-line-height-article` og `--semantic-line-height-compact`.
  Verdiene er nøyaktig dem komponentene hadde skrevet ut fra før, så
  ingenting ser annerledes ut.

- **Trettisju stilark leser nå vekt og linjeavstand fra tokenene** framfor å
  skrive tallet. Verdiene er de samme, så ingenting ser annerledes ut, men uten
  dette ville `typography.weights` og `typography.lineHeights` i et tema truffet
  tre komponenter og ikke resten. Knappen, overskriften og avsnittet leser dem
  gjennom sin egen komponentvariabel, de andre leser tokenet direkte: en egen
  variabel per komponent er verdt det der man vil kunne skille dem, og støy der
  man ikke vil.

- **Seks nye komponentvariabler** der form sto skrevet ut i stilarket:
  `--fs-button-border-width`, `--fs-button-font-weight`,
  `--fs-button-line-height`, `--fs-heading-font-weight`,
  `--fs-heading-line-height` og `--fs-paragraph-line-height`. Regelen er at
  form og størrelse leses fra en komponentvariabel med tokenverdien som
  reserve, og disse tre komponentene brøt den.

## 0.11.0 (2026-09-23)

### Brytende

- **`server-filtered` heter `prefiltered`.** Navnet var misvisende på to
  måter. Det handler ikke om servere: en React-app som rendrer bare treffene
  har filtrert like fullt, uten at noen server er involvert. Og det handler
  ikke om hvem som filtrerte, men om hva de filtrerte på. Ingen konsumenter
  ennå, så navnet er byttet framfor å dokumenteres rundt.

- **`id` er påkrevd i `fs.field()`, og i de andre byggerne som tar en.** Den var valgfri, og funksjonen laget en
  når den manglet. Det var en felle: id-en er tilfeldig, så to kjøringer gir
  to ulike, og rendres det samme feltet på en server og så i nettleseren,
  peker `for` og `aria-describedby` på noe annet enn det som står der. React
  melder avvik ved hydreringen, og advarselen sier selv at avviket ikke blir
  rettet opp. Det er sett i en ekte app.

  Å kaste når `document` ikke finnes ble vurdert og forkastet: det er å slutte
  fra miljøet til hva utvikleren mente. `document === undefined` betyr bare
  «dette er ikke en nettleser», og en Astro-side rendres på serveren og
  hydrerer ingenting, så der er en laget id helt i orden.

  Typen alene er heller ikke nok, for en konsument uten TypeScript ser ingen
  type, og ren HTML med `<script type="module">` er en førsteklasses måte å
  bruke Fristil på. Utelates id-en likevel, lager byggeren en og sier fra i
  konsollen, én gang, med navnet på byggeren i meldingen. Uten den reserven
  fikk en JavaScript-konsument `aria-describedby="undefined-help"` og verken
  `for` eller `id`, altså verre enn den ustabile id-en kravet skulle bli
  kvitt.

  Reserven gjelder `fs.field()`, `fs.suggestion()`, `fs.tabs()`,
  `fs.popover()` og `fs.dialog()`. Forslagsfeltet er grunnen til at den ikke
  kunne bo i feltet alene: uten id ble `list.id` og `options[n].id` til
  `undefined-list` og `undefined-option-0`, mens meldingen sa «fs.field()» og
  sendte utvikleren til feil sted.

  Den tomme strengen teller som ingen id. `fs.field({ id: "" })` ga `for=""`
  og `help.id="-help"`, altså det samme problemet uten at noe sa fra.

  I React kommer id-en fra `useId()`. Ellers er feltets eget navn som regel
  det opplagte valget. Vet du sikkert at markupen rendres én gang, kall
  `createFieldId()` selv. Den er nå også eksportert fra
  `@fristil/designsystem/react`, siden det er inngangen React-dokumentasjonen
  ber deg bruke.

  `<fs-field>` er upåvirket når komponenten er det eneste som kobler feltet:
  den lager id-er i nettleseren, etter at HTML-en står der. Bruker du React
  med server-rendring, skal du bruke `fs.field()`, så koblingen står ferdig i
  markupen serveren sendte.

- **`createFieldId` eksporteres også fra `@fristil/designsystem/react`.** Den
  lå bare i hovedinngangen og i `./field-core`, mens dokumentasjonen peker på
  den i en seksjon som ber leseren importere fra `/react`.

### Rettet

- **Forslagsfeltet sluttet å melde antall treff når noen andre filtrerte.**
  `filter()` returnerte med en gang, så en app med attributtet mistet
  opplesningen i `[role="status"]`. Det sto ikke noe sted, og den som ikke
  ser skjermen merket det.

  Beskjeden kommer nå av at lista har endret seg, og ikke av tastetrykket.
  Med `prefiltered` rendrer appen lista, og mellom tastetrykket og det nye
  svaret kan det gå et halvt sekund over nettverket. Bare en endring i
  antallet leses opp; det første antallet er utgangspunktet og ikke en nyhet.

  Tommeldingen er derimot en del av det lista viser, og den eier du med
  `prefiltered`. `fs.suggestion({ count })` skriver `hidden` på den når du
  har treff, så rendrer du feltet for hvert søk, er det gjort. Komponenten
  kan ikke se forskjell på «søket ga ingenting» og «svaret er ikke kommet
  ennå», og meldte derfor «Ingen treff» ved fokus på et tomt felt og i hvert
  opphold i et asynkront søk.

- **`prefiltered` kunne ikke settes fra React.** Getteren hadde ingen setter,
  og React 19 skriver egenskapen framfor attributtet når et egendefinert
  element har en med det navnet. Skrivingen kastet «Cannot set property»,
  attributtet landet aldri, og komponenten skjulte det React nettopp hadde
  rendret. Det gamle navnet `server-filtered` kunne ikke være et
  egenskapsnavn, så feilen kom med omdøpingen.

- **`prefiltered` gjorde ingenting før neste tastetrykk.** Attributtet sto i
  `observedAttributes`, men tilbakekallet svarte bare på `server-controlled`.
  Slås det av mens siden lever, filtrerer komponenten nå med en gang.

### Lagt til

- **`sjekk-dokumentasjon.ts` avviser et eksempel som kaller `fs.field()` uten
  `id`.** Ingenting annet i rekka leser kodeblokkene i dokumentasjonen, så et
  utdatert eksempel kunne stått grønt gjennom hele `bun run sjekk`. Den leser
  koden: i mdx kodegjerdene, i Astro frontmatteret og skriptene. I brødtekst
  teller bare et kall som har en argumentliste, siden `fs.field()` uten
  argumenter er navnet på en funksjon og står slik i dusinvis av setninger.
  Det skillet måtte til: `fs.suggestion({ count: treff.length })` sto i en
  setning under et eksempel og slapp gjennom.

## 0.10.0 (2026-09-23)

### Brytende

- **`data-preserve-attr` er borte fra hele pakken.** `fs.tabs()`,
  `fs.popover()`, `fs.suggestion()` og `fs.dialog()` skriver det ikke lenger,
  og typene deres har ikke feltet. Skriver du markupen for hånd, kan du slette
  attributtet.

  Lista krevde at malen skrev av navnene på hvert attributt komponenten kom
  til å røre, ni strenger fordelt på fire komponenter, uten at noen
  kompilator så på dem. Endret Fristil hva en komponent satte, gikk malen
  stille i stykker. Komponentene setter nå tilbake det brukeren gjorde, og
  ingen mal trenger å kjenne attributtene.

### Lagt til

- **`server-controlled` på verten gir serveren tilstanden tilbake.** Det
  fredningen ga, og som reparasjonen måtte erstatte, er at den som skrev
  markupen kunne bestemme hvem som eier tilstanden. «Gå videre til steg 2» er
  en ekte ting en server vil kunne gjøre. Står attributtet der, reparerer
  komponenten ingenting, og hver patch bestemmer. Ett attributt å huske i
  stedet for ni, og standardvalget er det som er riktig nesten alltid. Gjelder
  `<fs-tabs>`, `<fs-popover>`, `<fs-suggestion>` og `<fs-dialog>`, og er
  deklarert for JSX på alle fire.

- **`setAttr`, `setFlag`, `setText`, `addClass`, `SERVER_CONTROLLED` og
  `isServerControlled` er nye eksporter** fra
  `@fristil/designsystem/host-element`. De fire første skriver bare når noe
  faktisk endrer seg, og er de eneste lovlige veiene til et attributt, et
  boolsk flagg, tekst og en klasse i en komponent som observerer sine egne. En
  overtatt komponent bruker dem.

- **`scripts/sjekk-skriving.ts` håndhever den regelen.** Den kjører som del av
  `build`, både i pakken og i rota, og leser kilden, fordi regelen ikke lar seg
  etterprøve ved å kjøre noe: bryter en komponent den, kaller observatøren seg
  selv, mikrooppgavekøen tømmes aldri, og en testkjøring **henger** framfor å
  feile. Ingen stakksporing, ingen påstand, bare en kjøring som må drepes for
  hånd.

  Den ser etter seks skrivemåter, ikke bare `setAttribute`: `el.hidden = x`,
  `el.tabIndex = n`, `el.htmlFor = s`, `el.textContent = s`,
  `classList.add()` og `el.style.cssText = s`. Alle gir en mutasjonspost når
  ingenting endrer seg, og fem av dem var i bruk. Verten er ikke et unntak:
  komponentene observerer seg selv, så `this.classList.add()` henger en
  kjøring like godt som en skriving på et barn.

- **`sjekk:server` kjøres nå også fra rota.** Den sto bare i pakkens egen
  `build`, så den kjørte ved publisering og ikke i CI, mens `CLAUDE.md` sa at
  den var en vaktpost.

- **`stabilitet.browser.test.ts`** teller mutasjoner i hver av de fem
  komponentene etter at brukeren har gjort noe, og krever null. Den fanger en
  komponent som skriver litt for mye.

### Endret

- **Komponentene setter tilbake det brukeren gjorde.** `<fs-tabs>` setter
  fanevalget tilbake, `<fs-popover>` at vinduet er åpent og hvor det står,
  `<fs-suggestion>` om lista er utvidet og hva som er markert, og
  `<fs-dialog>` `open` på selve `<dialog>` når den fortsatt står i topplaget.
  Alle fire observerer nå de attributtene de selv setter, og hver skriving
  sammenligner først.

  Sprettoppvinduet reparerer én vei: har noen bedt om at vinduet er åpent,
  blir det stående, men sender serveren `open`, åpnes det, for det er noe
  serveren faktisk sa. En app lukker det med egenskapen, altså
  `meny.open = false`, `hide()` eller `toggle()`; et attributt fjernet utenfra
  er ikke til å skille fra en morfing, og der er `server-controlled` svaret.
  Dialogen skiller på samme måte mellom `open` på verten, som er serverens
  beskjed, og `open` på `<dialog>`, som nettleseren setter.

  Komponentene husker identiteter og ikke posisjoner. `<fs-tabs>` husker selve
  knappen brukeren valgte: en indeks er ingen identitet, og en id virker ikke
  i håndskrevet markup, som ofte ikke har noen. En attributtmorfing beholder
  nodene, så referansen overlever den. `<fs-suggestion>` husker både id-en og
  teksten på det markerte alternativet, siden id-ene fra `fs.suggestion()` er
  posisjonelle og en ny liste gjenbruker dem. Er det borte, glemmer
  komponenten det framfor å gjette, og fanene rydder opp etter seg slik at
  raden fortsatt svarer.

## 0.9.0 (2026-09-23)

### Brytende

- **`FIELD_PRESERVED_ATTRIBUTES` er fjernet.** Lista fantes for at en mal
  skulle kunne skrive av navnene på alt `<fs-field>` setter, inn i
  `data-preserve-attr`, slik at en morfing lot dem stå. Den er ikke lenger
  nødvendig: komponenten ser at attributtene er borte, og setter dem
  tilbake. Bruker du den i dag, kan du ta bort både lista og
  `data-preserve-attr` på feltet.

### Rettet

- **Sprettoppvinduet åpnet seg igjen når en patch både fjernet `open` og
  overlot tilstanden.** En morfing setter ett attributt om gangen, og `open`
  kommer før `server-controlled` i dokumentrekkefølgen, så komponenten
  reparerte mens serveren var midt i å si at den overtar. Reparasjonen venter
  nå til hele patchen har landet, og sjekker vilkåret på nytt der.

- **Forslagsfeltet satte ikke tilbake `aria-activedescendant` alene.** Rev en
  patch bare pekeren, mens markeringen sto igjen, så ingenting galt ut i
  markupen, men skjermleseren hadde mistet lesepunktet sitt. Begge sidene av
  koblingen sjekkes nå.

- **En fanerad sluttet å svare når en patch fjernet den valgte fanen.**
  `<fs-tabs>` glemte valget, men lot markupen stå i utakt: ingen fane markert,
  alle paneler skjult, og et klikk gjorde ingenting, fordi `select(0)`
  sammenlignet mot en `selected` som svarer 0 også når ingenting er markert.
  Komponenten velger nå den første fanen i det tilfellet, og melder fra med
  `tab-select`, siden det er komponentens eget valg og ikke brukerens. Sendte
  serveren med vilje en rad uten markering, blir den overkjørt, men bare når
  brukeren hadde valgt noe fra før.

- **Et felt kunne ikke bli gyldig igjen.** `<fs-field>` leser `aria-invalid`
  fra kontrollen, fordi serveren kan ha skrevet feltet med `fs.field()` og da
  står svaret allerede der. Uten et skille mellom serverens attributt og
  komponentens eget leste den tilbake sitt eget svar fra forrige runde, så
  `felt.invalid = false` fjernet flagget på verten mens den røde rammen og
  feilmeldingen ble stående.

  Komponenten noterer nå verdien den selv skrev, og hvilken kontroll den ble
  skrevet på. Står det noe annet der neste gang, har noen andre rørt
  attributtet, og det er serverens ord som gjelder. Avlesningen er dermed
  alltid utledet av en endring som faktisk har skjedd, så det samme
  dokumentet gir alltid det samme svaret. Skrev serveren `aria-invalid` selv,
  står det derfor: `felt.invalid = false` fjerner flagget på verten, men
  stryker ikke det serveren sa. Bruk den ene av de to kildene, ikke begge.

### Endret

- **`<fs-field>` kobler også en ledetekst som står utenfor elementet.** En
  `<label for>` som peker på kontrollen navngir feltet like godt som en inni,
  og komponenten skriver nå `fs-label`, `data-required` og `aria-disabled` på
  den. Bytter en patch ut kontrollen med en uten id, husker komponenten
  id-en, så ledetekstens `for` fortsetter å peke på et element som finnes.
  Én forskjell er verdt å vite: en ledetekst utenfor ligger ikke i det
  komponenten observerer, så river en patch klassen av den, kommer den ikke
  tilbake før neste gang feltet synkroniserer.

- **`<fs-field>` reparerer sin egen kobling.** Bevaringslista var en kontrakt
  vi ikke kunne kontrollere: en Go- eller Kotlin-mal måtte skrive av ni
  attributtnavn fra dokumentasjonen, og endret Fristil hva komponenten satte,
  gikk malen stille i stykker. Komponenten observerer nå de attributtene den
  selv utleder, og setter dem tilbake i det en patch river dem bort. Id-ene
  den har laget huskes, så en skjermleser midt i en opplesning ikke følger en
  peker som skifter under den.

  Skillet er mellom det komponenten har **regnet ut** og det brukeren har
  **gjort**. Det første kan regnes ut på nytt, og repareres. Det andre, som
  `open` på et sprettoppvindu eller hvilken fane som er valgt, finnes det
  ingen kilde til, og en reparasjon ville dessuten kjempet mot en server som
  med vilje endret noe. Det fredes fortsatt med `data-preserve-attr`, skrevet
  av byggefunksjonen.

### Lagt til

- **Komponentene sier fra når markupen de fikk ikke henger sammen.** Alle
  disse ga før stillhet, og feilen viste seg først når noen leste siden med
  skjermleser:

  - `<fs-field>` uten en kontroll, og uten en ledetekst. Feltet regnes som
    navngitt av en `<label>` inni, en `<label for>` utenfor, eller
    `aria-label` og `aria-labelledby` på kontrollen, som i et søkefelt med
    bare et ikon;
  - `<fs-tabs>` uten noe med `role="tab"`, og med færre paneler enn faner;
  - `<fs-dialog>` uten en `<dialog>` som direkte barn;
  - `<fs-suggestion>` uten en combobox, og uten en listboks;
  - `<fs-popover>` uten et panel, uten en id på panelet, og uten en knapp som
    peker på det;
  - `<fs-error-summary>` med punkter som ikke lenker til feltene, og med en
    lenke som peker på en id som ikke finnes. Den siste meldes når boksen
    synkroniserer, ikke først når noen klikker: en lenke som ikke fører noe
    sted er like ødelagt om ingen prøver den.

  Advarselen kommer én gang per element og melding, og først når siden har
  falt til ro. Det siste er grunnen til at den kan stoles på: HTML som
  strømmer fra en server leveres i pakker, og et brudd mellom ledeteksten og
  feltet er helt vanlig, så komponenten ser ofte halvferdig markup i det den
  kobles til.

- **`warnAboutMarkup` er en ny eksport** fra `@fristil/designsystem/host-element`.
  En overtatt komponent bruker den, så den må være tilgjengelig.

- **En vaktpost på at hver komponent kan overtas.** `sjekk-cli.ts` kjører
  `overta` på hver komponent verktøyet selv lister opp, og krever at ingen
  fil i kopien peker ut av mappa, og at hver `@fristil/…`-henvisning står i
  `exports`. Faren har stått skrevet ned lenge: en komponent som henter noe
  fra en ny mappe uten et inngangspunkt gir en kopi som peker i løse lufta,
  og feilen viser seg først når konsumenten bygger. Nå sier den fra her.

## 0.8.3 (2026-09-23)

### Rettet

- **`<fs-dialog>` åpnet igjen en dialog brukeren nettopp hadde lukket.**
  Serveren skriver `open` begge steder, så innholdet finnes uten JavaScript,
  og `<form method="dialog">` lukker boksen uten JavaScript også. Skjer det
  før komponenten har fått kjøre, finnes det ingen lytter, og første
  synkronisering så en vert som sa «åpen» og en lukket dialog. Da spratt
  dialogen opp igjen. På mobil skjedde det hver gang, fordi vinduet der er
  langt nok til å rekke et trykk.

  `returnValue` skiller de to tilfellene: nettleseren setter den til verdien
  på knappen som lukket dialogen, så en dialog som aldri har vært åpnet har
  den tom. En mal som bare skriver `open` på verten åpnes derfor som før.
  Funnet i spilldemoen, på 375 piksler.

  Det holder bare når knappen har en `value`. Lukkes dialogen med en knapp
  uten verdi, etterlater nettleseren ingenting å se etter. Det står nå på
  dialogsiden, og eksemplene der har alltid hatt en.

## 0.8.2 (2026-09-23)

### Rettet

- **`<fs-field>` mistet koblingen mellom ledetekst og felt ved første
  patch.** Bytter en morfing ut selve kontrollen, finnes det ingen node å
  frede, og den nye kommer uten id. Ledeteksten står igjen med sin `for`.
  Komponenten fant da ingen id, fant opp en ny, skrev den bare på
  kontrollen, og `for` pekte etter det på et element som ikke fantes. Feltet
  var altså uten ledetekst for en skjermleser, og det holdt seg til siden
  ble lastet på nytt.

  Id-en leses nå også fra ledetekstens `for`, og `for` skrives hver gang, ikke
  bare når den mangler: de to er den samme opplysningen og kan ikke få si
  hver sin ting. Funnet i spilldemoen, i appen som sender HTML-biter fra en
  Kotlin-server.

## 0.8.1 (2026-09-23)

### Endret

- **`fs.dialog({ open: true })` skriver `open` på `<dialog>` også.** Det sto
  bare på verten, og da var innholdet borte for den som ikke har
  JavaScript: en `<dialog>` uten `open` er skjult. Nå vises det, plassert
  over innholdet under seg slik nettleserens egen stil gjør det, og
  komponenten gjør den om til en ekte modal med `showModal()` når den får
  kjøre. I React var det dessuten det eneste som stemte: komponenten setter
  `open` før React hydrerer, og sto det ikke i serverens HTML, meldte React
  avvik ved hvert eneste oppslag. Funnet i demoappen i TanStack Start.

  `<fs-dialog>` tar attributtet bort med `removeAttribute` framfor `close()`
  før den kaller `showModal()`. `close()` sender en ekte `close`-hendelse, og
  den ville nå kommet ved hver eneste lasting av en åpen dialog. En app som
  lytter på `close` rett på `<dialog>` fikk altså en lukking før brukeren
  hadde sett dialogen. `dialog-toggle` så den ikke, siden komponenten
  stopper på `:modal`.

  Komponenten ser nå på `:modal` og ikke på `open` når den lukker.
  Byggefunksjonen sender `open` på `<dialog>`, så i React er det React som
  eier attributtet, og React oppdaterer barn før forelder: lukker appen
  dialogen, er attributtet borte før komponenten får vite det. `close()` gjør
  ingenting uten attributtet, så dialogen ble stående i topplaget, usynlig,
  med resten av siden inert.

  Styrer du dialogen selv fra nettleseren, skal du ikke sende `open` inn i
  `fs.dialog()`. `showModal()` kaster `InvalidStateError` på en dialog som alt
  står åpen, så en app som gjorde begge deler virket før og kaster nå. Det
  står i typen, i JSDoc-en og på siden.

  Har du JavaScript, ser du dessuten dialogen et øyeblikk som en boks der den
  står i flyten, før komponenten flytter den til midten som en modal. Før var
  det ingenting å se før modalen kom.

### Rettet

- **`fs.field()` sa ikke fra om at en id som lages av seg selv er
  tilfeldig.** Rendres feltet både på serveren og i nettleseren, blir det to
  ulike, og `for` og `aria-describedby` peker på noe annet enn det som står
  der. React melder avvik ved hydreringen. Det står nå i typen, på feltsiden
  og i React-fanen, med `useId()` som svaret.

## 0.8.0 (2026-09-23)

### Brytende

- **Boolske attributter på en vert er `true`, ikke `""`.** `fs.dialog().host`
  og `fs.popover().host` sendte ut `open: ""`. React 19 setter egenskaper
  framfor attributter på egendefinerte elementer, og `el.open = ""` er usant,
  så setteren i komponenten fjernet attributtet igjen: dialogen og panelet
  åpnet seg ikke, og om det skjedde kom an på om elementet var oppgradert
  ennå. `data-*` er noe annet og beholder den tomme strengen, for dem sender
  React videre som attributter i begge versjoner. `Flag` i `jsx/react.ts` er
  dermed `true | undefined` igjen, slik dokumentasjonen har sagt hele tiden.

- **Avslaget på fokus i feiloppsummeringen heter `data-autofocus="false"`.**
  Det het `autofocus="false"`. `autofocus` er en boolsk egenskap på
  `HTMLElement`, så React 19 satte `el.autofocus = "false"`, som er sant,
  mens attributtet aldri kom i markupen. Avslaget virket altså ikke i React
  19, og feilen var taus. Samme feilklasse som `open` over.

- **`ReactAttributes<T>` gir `number` for `tabIndex`.** Typen er eksportert,
  altså offentlig API, og den sa før `string`. Rettelsen under er grunnen:
  verdien var feil, og typen beskrev feilen. Kode som tok imot den gamle
  typen som en streng, for eksempel `const t: string = fs.tabs(...).tabs[0]
  .tabIndex`, kompilerer ikke lenger. Selve attributtet i DOM-en er uendret.

### Rettet

- **`tabIndex` kom ut som en streng fra React-inngangen.** `NAVN` døpte om
  `tabindex`, men lot verdien stå. I HTML er den en streng, i React er
  `tabIndex` et tall, så `fs.tabs()` ga `tabIndex: "0"` og TypeScript avviste
  den i enhver React-app. Den virket i nettleseren, siden React gjør om
  verdien selv, så feilen viste seg bare som en typefeil hos konsumenten.
  Funnet i en ekte React-app, ikke her.

- **`fs.fieldset` lovet en tilstand som ikke fantes.** `states` har alltid
  oppgitt `success`, men `fieldset.css` hadde bare en regel for `invalid`.
  Attributtet ble skrevet, og ingenting skjedde.

- **JSX-deklarasjonene godtok ikke det byggerne sender ut.** Et boolsk
  attributt er `""` fra byggeren, mens `Flag` i `jsx/react.ts` bare tillot
  `true` og `undefined`. `<fs-popover {...fs.popover({ open: true }).host}>`
  type-sjekket derfor ikke, altså to deler av det samme API-et som var
  uenige om det samme attributtet.

### Lagt til

- **En vaktpost på at hver lovlig verdi finnes i CSS-en.** `pakke-css.browser.test.ts`
  går gjennom listene byggerne reklamerer med, `variants`, `colors`, `sizes`,
  `states`, `pickers`, `markers` og `types`, kaller byggeren med hver av dem,
  og rendrer elementet to ganger, med og uten attributtet. Noe i den beregnede
  stilen må være forskjellig, pseudoelementene medregnet. Et tekstsøk ville
  passert på en tom regel og på en som blir overstyrt lenger nede.
  Farger regelen et barn framfor elementet selv, som feltsettet gjør med
  `.fs-legend`, kreves det i stedet at en regel som gjelder her erklærer noe.
  Uten det ville en tom blokk passert, og det var nettopp en tom blokk som
  slapp gjennom første utgave av prøven.

  Verdier som ikke sender ut noe attributt hoppes over: standardverdien, og
  verdier som ikke er ment å se annerledes ut. To egne prøver passer på at
  hoppelista ikke blir en bakdør. Den ene krever at opsjonsnavnet er et
  byggefunksjonen kjenner, siden feil navn ellers tar en hel liste ut av
  prøven i stillhet. Den andre krever at hver liste en byggefunksjon har,
  står i tabellen.

  Hvilke regler som gjelder hentes fra CSSOM, ikke fra teksten: en regel i en
  `@supports` motoren ikke har, eller i en `@media` som ikke slår til, gjør
  ingenting. Den stylede nedtrekkslista står i begge, og skal ikke endre noe
  i Firefox.

  `dom.browser.test.ts` sjekket at en verdi kan settes og fjernes, ikke at
  den betyr noe. Fieldset-feilen over hadde ligget der siden komponenten kom.

- **En vaktpost på at ingen byggefunksjon sender ut et navn React staver
  annerledes.** `react.browser.test.ts` kalte før ti byggefunksjoner for hånd
  og så bare etter `class` og `for`. Den går nå gjennom hver byggefunksjon i
  `/react`, med hver lovlige verdi funksjonen selv oppgir, og avviser hvert
  navn i Reacts egen tabell, også `readonly`, `maxlength` og `colspan`, som
  ingen byggefunksjon sender ut ennå. Den krever også at hver byggefunksjon i
  `fs` finnes i `/react`.

- **En vaktpost på at byggerne passer i JSX-deklarasjonene.**
  `src/jsx/typer.browser.test.ts` tilordner det byggerne sender ut til
  `JSX.IntrinsicElements`, og det er `typecheck:tests` som er prøven. Begge
  deler er offentlig API, og de kan gå fra hverandre uten at noe sier fra.

## 0.7.0 (2026-09-22)

### Brytende

- **`fs.dialog()` tar nå et valgobjekt og gir ett attributtsett per element.**
  Den ga før `{ class: "fs-dialog" }` til selve `<dialog>`. Nå heter kallet
  `fs.dialog({ titleId, open })` og gir `host`, `dialog`, `title`, `body` og
  `footer`, på samme form som `fs.popover()`. Klassenavnene ligger fortsatt på
  funksjonen: `fs.dialog.title` og de andre.

- **Dialogen har flyttet fra `css/` til `ramme/`,** siden den nå har en
  komponent. `@fristil/designsystem/dialog` peker derfor på `<fs-dialog>` og
  ikke lenger på byggefunksjonen; den hentes fra hovedinngangen, som for de
  andre sammensatte komponentene. `@fristil/designsystem/dialog.css` er
  uendret.

### Lagt til

- **`<fs-dialog>` lar en server åpne en dialog.** Å åpne en `<dialog>` er et
  kall og ikke et attributt: bare `showModal()` flytter fokus inn, holder
  fokus inne i dialogen, lukker på Escape og gjør resten av siden
  utilgjengelig. `<dialog open>` er bare en boks på siden. En app som skriver
  HTML på serveren, i Datastar, htmx, en Go-mal eller en Razor-visning, kunne
  derfor ikke åpne en dialog i det hele tatt uten å skrive sitt eget skript
  ved siden av. Nå sier serveren `open` på `<fs-dialog>`, og komponenten gjør
  kallet.

  Lukker brukeren dialogen, fjernes `open` fra verten igjen, så markupen sier
  det samme som skjermen. De to `open`-ene er ikke det samme: det på verten er
  serverens beskjed og er ikke fredet, for ellers kunne serveren aldri åpnet
  dialogen igjen etter første lukking. Det nettleseren setter på selve
  `<dialog>` når `showModal()` kalles, er derimot fredet, ellers river
  morfingen det bort og lukker dialogen i samme øyeblikk som den åpnet den.
  `morfing.browser.test.ts` kjører hele runden.

  Komponenten melder fra med hendelsen `dialog-toggle`, som bærer `open` og
  `returnValue`, altså hvilken knapp som lukket dialogen. Den er `composed`,
  så den kommer ut av en skyggerot.

  Komponenten gjør ingenting når den står løsrevet fra siden. En morfer
  bygger serverens utgave i et løsrevet tre før den sammenlignes, og et
  egendefinert element tas i bruk der også; uten den sperren kastet
  `showModal()` ved hver patch som rørte dialogen.

### Rettet

- **`color-scheme` i `tokens.css`.** Uten den tegner nettleseren sine egne
  flater lyst uansett hva tokenene sier: nedtrekkslista til en `<select>`,
  rullefelt og kalenderpanelet i et datofelt. En side i mørkt tema fikk da en
  hvit liste midt i seg. `:root` sier nå `light dark`, så systemvalget
  avgjør, og `data-theme` setter den til `light` eller `dark` slik at
  nettleserens flater følger med når appen tvinger fram et tema.

  Dette ble funnet i en demoapp, ikke i enhetstestene. Det er bare
  nettleserens eget utseende som røper det.

- **`<fs-field>` sier selv at det er en blokk.** Et egendefinert element er
  `display: inline` til noen sier noe annet, og feltet var det eneste som
  pakker inn andre elementer uten å si det. Barna er blokker, så det så
  riktig ut helt til noen ga elementet en avstand eller la det i et rutenett.
  `<fs-suggestion>` har alltid sagt det samme om seg selv.

## 0.6.1 (2026-09-22)

### Lagt til

- **`--semantic-focus-ring` samler fokusringen på ett sted.** Den sto skrevet
  ut med bredde og farge i tjue regler fordelt på atten stilark. Selektorene
  er forskjellige i hver komponent, og `outline-offset` skal være ulik, så det
  som faktisk gjentok seg var verdien. Nå skriver hver komponent
  `outline: var(--semantic-focus-ring)`, og en konsument som vil ha en annen
  fokusring endrer ett token framfor atten filer.

  De tre stedene som med vilje har en annen farge, feiloppsummeringen og
  hopplenken, skriver `outline-color` etter kortformen og arver bredden. Da
  følger også de med hvis bredden endres.

  En ny vaktpost i `pakke-css.browser.test.ts` avviser en `outline` med
  `solid` skrevet ut i et komponentstilark.

## 0.6.0 (2026-09-22)

### Brytende

- **`fs.popover()` sender ikke lenger ut `slot="trigger"`.** Attributtet var
  et levn fra den gangen komponenten hadde shadow DOM. Uten en skyggerot gjør
  `slot` ingenting i HTML, så det var en merkelapp som så ut som noe annet enn
  det var, og dokumentasjonen ba leseren skrive noe nettleseren ignorerte.

  `<fs-popover>` kjenner nå igjen delene på koblingen som må være der uansett:
  panelet er det som har `popover`, og knappen er den som peker på panelet med
  `aria-controls`. Begge deler skriver `fs.popover()` fra før, så markup laget
  med byggefunksjonen virker uendret, og et `slot`-attributt som blir stående
  fra en server som ikke er oppdatert, gjør ingen skade.

  Skriver du markupen for hånd, må knappen ha `aria-controls` med panelets
  `id`, og panelet må ha `popover`. Det er de samme to tingene
  tilgjengeligheten krever.

  Typen `PopoverAttributes` har mistet `slot` fra `trigger`.

## 0.5.3 (2026-09-22)

### Rettet

- **Pakken lar seg importere på en server.** `class X extends HTMLElement`
  blir evaluert i det modulen lastes, og `HTMLElement` finnes bare i
  nettleseren. Ni av inngangspunktene stoppet derfor med «HTMLElement is not
  defined» på en server uten DOM, hovedinngangen `@fristil/designsystem`
  inkludert. Det gjorde `import { fs } from "@fristil/designsystem"` umulig i
  en Node- eller Bun-server, altså nøyaktig den linja «Kom i gang» ber leseren
  skrive, i nettopp den situasjonen systemet er bygd for.

  Web-komponentene arver nå fra `HostElement` i det nye inngangspunktet
  `@fristil/designsystem/host-element`, som faller tilbake på en tom klasse
  når `HTMLElement` ikke finnes. `defineFs*` gjør ingenting når det ikke
  finnes noen `customElements` å registrere i, så et kall fra en modul som
  kjøres begge steder er trygt.

  Ingen nettlesertest kunne se dette, for der finnes `HTMLElement`. En ny
  vaktpost, `scripts/sjekk-server-import.ts`, kjører i Bun uten DOM og
  importerer hver JavaScript-oppføring i `exports` fra `dist`.

## 0.5.2 (2026-09-22)

### Lagt til

- **`<select>` kan tegne nedtrekkslista inne i siden.** `fs.select({ picker:
  "styled" })` gir `data-picker="styled"`, og da bruker feltet
  `appearance: base-select`: lista blir et vanlig element i siden i stedet for
  et vindu fra operativsystemet, og får Fristils farger, avstander og skygge.
  Elementet er fortsatt en helt vanlig `<select>`, så innsending, tastatur og
  skjermleser er uendret.

  Det må slås på, og det er med vilje. Chromium 148 og WebKit 26.4 har
  `appearance: base-select`; Firefox 150 har det ikke og viser nettleserens
  egen liste som før. Begge deler er testet i hver sin motor. I
  høykontrastmodus faller alle tre tilbake til nettleserens egen liste, siden
  systemfargene er de eneste som er garantert lesbare der.

  Nye variabler: `--fs-select-option-padding` og
  `--fs-select-viewport-margin`. `--fs-select-radius` gjelder nå også lista.

### Rettet

- **`FIELD_PRESERVED_ATTRIBUTES` dekker nå hjelpeteksten og feilmeldingen.**
  Skriver malen ingen id-er, lager `<fs-field>` dem selv, og
  `aria-describedby` på kontrollen peker på dem. `id` sto ikke i noen liste,
  så en morfing fjernet den, og koblingen pekte på noe som ikke fantes: verken
  hjelpeteksten eller feilmeldingen ble lest opp. Lista har nå en `help`-nøkkel,
  `error` har fått `id` og ledeteksten har fått `for`.

- **`<fs-error-summary>` tar fokus hver gang boksen vises på nytt.** Den tok
  det bare første gang. Mønsteret i en Datastar-app er at serveren sender
  boksen skjult og bare slår `hidden` av og på, mens lista står med de samme
  lenkene, og da nullstilte ingenting flagget. Andre gang det samme skjemaet
  feilet, ble brukeren stående i feltet uten å få vite hvorfor innsendingen
  ikke gikk gjennom. Flagget nullstilles nå når boksen skjules.

- **`<fs-suggestion>` leser hvilket alternativ som er markert fra markupen.**
  Komponenten holdt en egen teller ved siden av `aria-selected`. Satte
  serveren markeringen selv med `fs.suggestion({ activeIndex })`, hoppet
  første piltast til toppen av lista i stedet for til alternativet etter, og
  markeringen serveren nettopp sendte var borte.

- **Pil opp åpner lista, og går til det siste alternativet.** Den markerte før
  et alternativ uten å åpne lista, så `aria-activedescendant` pekte inn i noe
  feltet samtidig meldte som lukket, og skjermleseren leste opp et alternativ
  som ikke sto på skjermen. Uten noe markert fra før gikk den dessuten til det
  nest siste, ikke det siste.

- **`fs.suggestion().empty` bevarer `hidden` gjennom en oppdatering.**
  Komponenten skjuler «Ingen treff» når noe passer, men elementet hadde ingen
  `data-preserve-attr`, så teksten dukket opp igjen ved hver patch, også midt
  i en liste med treff. Byggefunksjonen sender nå `hidden` når serveren har
  noe å velge mellom, og navnet står i lista.

  Begge ble funnet av en ny vaktpost, `morfing.browser.test.ts`, som kjører
  Datastars egen attributtsynkronisering mot ekte markup etter at komponenten
  har gjort jobben sin. Den dekker felt, forslagsfelt, faner og
  sprettoppvindu.

- **`.fs-select` snur riktig i språk som skrives fra høyre mot venstre.**
  Feltet holdt av plass til pila si med en `padding` på fire verdier, altså
  over, høyre, under og venstre. De to fysiske sidene snur ikke med språket,
  så i RTL lå plassen på feil side og teksten la seg oppå pila. Plassen settes
  nå logisk, og pila, som er to gradienter og derfor ikke har noen logisk
  variant, speilvendes med `:dir(rtl)`. Nedtrekkslista var ikke dekket av
  retningstesten i det hele tatt, og er det nå. En ny vaktpost i
  `pakke-css.browser.test.ts` avviser fysiske kortformer med fire verdier i
  alle stilark.

- **`fs.setAttributes` fjerner nå `data-size` og `data-picker` igjen.** Den
  rydder bare i en lukket liste av attributtnavn, og de to sto utenfor. En
  avatar eller en overskrift som gikk tilbake til standardstørrelsen beholdt
  altså `data-size` fra forrige kall, og fikk aldri standardutseendet sitt
  igjen. En ny vaktpost kaller hver byggefunksjon med hver lovlige verdi den
  selv oppgir, regner et attributt som valgfritt når det ikke er med i kallet
  uten argumenter, og krever at hvert av dem lar seg fjerne.

## 0.5.1 (2026-09-21)

### Rettet

- **React-inngangen døper nå også om `autocomplete` til `autoComplete`.**
  `fs.suggestion()` sender det ut på kontrollen, og React advarte «Invalid DOM
  property `autocomplete`» i konsollen for hvert forslagsfelt. En ny vaktpost
  kaller hver byggefunksjon, teller opp hvert attributtnavn de sender ut, og
  krever at ingen av dem er et navn React staver annerledes uten at
  `react.ts` døper det om.

- **`<fs-session-timeout>` bygger dialogen sin først når den skal vises.** Den
  lagde den i `connectedCallback`, altså før React rakk å hydrere, og
  hydreringen feilet med «server rendered HTML didn't match the client». Nå
  gjør den det samme som `<fs-toast>` og `<fs-connection-status>`: ingenting
  står i DOM-en før det trengs.

### Endret

- **`fs.toast()` er dokumentert.** Byggefunksjonen fantes, men sto ikke på
  komponentsiden. Den gir tre attributtsett, og det er `region` du sprer på
  `<fs-toast>`, ikke hele objektet.


## 0.5.0 (2026-09-21)

### Brytende

- **Serveren skriver markupen, komponentene fester bare oppførsel.** Seks
  komponenter satte tidligere klasser, roller og tilgjengelighetskoblinger på
  elementer serveren hadde sendt. Det virker ikke i en app med server-rendret
  HTML: Datastars morfing fjerner hvert attributt som ikke står i HTML-en
  serveren nettopp sendte, og React kan kaste bort noder et egendefinert
  element har lagt inn i et tre React eier. Testet med ekte Datastar mistet et
  `<fs-field>` både `aria-describedby`, klassen på ledeteksten og den skjulte
  feilmeldingen etter én patch, og fikk dem ikke tilbake.

  Markupen skrives nå av nye byggere i `fs`: `fs.errorSummary()`,
  `fs.popover()`, `fs.tabs()`, `fs.suggestion()` og `fs.toast()`. Byggerne
  setter også `data-preserve-attr` for de attributtene komponenten endrer
  underveis, så du slipper å vite om det. Se «Server først» i dokumentasjonen.

- **`<fs-calendar>` og `<fs-date-field>` er fjernet.** Nettleserens eget panel
  i `<input type="date">` gjør jobben, og `fs.field()` sammen med
  `fs.input({ type: "date" })` gir et komplett datofelt. Mønstersiden «Dato i
  et skjema» viser oppsettet, med de to forskjellene vi har testet mellom nettleserne.
  `exports`-oppføringene `./calendar`, `./date-field` og `./date-field.css` er
  borte, og det samme er `--fs-calendar-*`- og `--fs-date-field-*`-variablene
  og alle `part`-navnene i kalenderen.

- **`<fs-suggestion>` er flyttet fra `frittstående` til `ramme`.** Den lagde
  tidligere hele feltet selv, så det fantes verken ledetekst eller
  inndatafelt før skriptet hadde kjørt, og ingenting ble med i innsendingen.
  Nå skriver serveren feltet og lista med `fs.suggestion()`.

- **`<fs-tabs>` har ingen `selected`- eller `label`-attributter lenger.**
  Hvilken fane som er valgt står i markupen serveren sendte. `<fs-error-summary>`
  har ikke lenger `heading`: overskriften skrives av serveren.

- **Ingen komponent bruker shadow DOM.** `::part()` er dermed ikke lenger en
  del av det offentlige API-et.

- **`<fs-field>` leser tilstanden fra markupen, ikke fra egne attributter.**
  Skrev serveren feltet med `fs.field()`, står `aria-invalid` og
  `data-required` allerede på elementene. Komponenten regnet tidligere ut sitt
  eget svar fra attributtene på verten, fant ingenting der, og fjernet det
  serveren nettopp hadde skrevet. De to halvdelene av API-et kranglet altså
  med hverandre når de ble brukt sammen. Den setter heller ikke lenger
  `aria-hidden` på feilmeldingen: `hidden` tar den allerede ut av
  tilgjengelighetstreet, og attributtet ga hydreringsfeil i React.

### Lagt til

- **`<fs-session-timeout>`** varsler før en innlogget økt går ut, med en
  nedtelling som leses opp ved terskler i stedet for hvert sekund, og fokus
  som går tilbake dit brukeren var.

- **`<fs-connection-status>`** sier fra når forbindelsen til serveren er
  borte. `navigator.onLine` sier bare at maskinen har et nettverk, så
  `reportFailure()` og `reportSuccess()` lar appen melde fra selv.

- **Siden «Server først»** forklarer hvorfor markupen kommer fra serveren, med
  testene bak, og hva det betyr i TanStack Start, React Server Components og
  Datastar.

- **Mønstersiden «Dato i et skjema»** viser hvordan du ber om en dato uten en
  datovelger fra oss, med de to forskjellene vi har testet mellom nettleserne:
  WebKit krever skilletegnene, og Chromium tar imot feil rekkefølge som
  gyldig.

- **`FIELD_PRESERVED_ATTRIBUTES`** er lista serveren skal skrive som
  `data-preserve-attr` når den ikke kan kalle `fs.field()` selv.

### Rettet

- **`<fs-toast duration="0">` lot ikke meldingene bli stående.** Attributtet
  ble lest som «ugyldig» og falt tilbake til seks sekunder, så bare
  `show(…, { duration: 0 })` virket.

- **`<fs-error-summary>` fikk ikke fokus når serveren bare tok bort `hidden`.**
  Komponenten så etter endringer i barna, ikke i attributtene, så en
  oppsummering som nettopp ble synlig ble stående uten fokus.

- **`<fs-error-summary>` finner nå feltet i sin egen rot.** Oppslaget gikk mot
  `document`, som ikke ser inn i en skyggerot, så lenken ble en vanlig
  ankerlenke uten fokusflytting når skjemaet lå inne i en annen komponent.

- **`FIELD_PRESERVED_ATTRIBUTES` dekker alle tre elementene.** Den dekket bare
  kontrollen, men komponenten legger også `fs-label` og markeringene på
  ledeteksten og skjuler feilmeldingen. Serveren må derfor skrive én liste per
  element, og konstanten har nå `label`, `control` og `error`.

- **`<fs-popover>` lot seg ikke åpne etter at den var flyttet i DOM-en.**
  Referansen til knappen ble stående, så lytteren ble aldri festet på nytt.

- **`fs.popover({ open: true })` sier det nå på verten.** Før satte den bare
  `aria-expanded` på knappen, så markupen meldte at panelet var åpent mens
  komponenten mente det var lukket.

- **`<fs-suggestion>` mistet musevalg etter at serveren sendte en ny liste.**
  Alternativene fikk bare lytteren sin når selve feltet var nytt.

### Endret

- **React-inngangen døper også om `tabindex` til `tabIndex`,** og dekker de nye
  sammensatte byggerne. `fs.errorSummary()`, `fs.popover()`, `fs.tabs()`,
  `fs.suggestion()` og `fs.toast()` finnes nå også i
  `@fristil/designsystem/react`, der hvert attributtsett er døpt om for seg.
  Pakken har fortsatt ingen avhengighet til React: dette er ren omdøping av
  tre objektnøkler.

- **`lit` er ikke lenger en avhengighet.** Etter omleggingen rendrer ingen
  komponent sitt eget innhold, så Lit ble brukt til nesten ingenting.
  Komponentene er vanlige `HTMLElement`-klasser, og pakken har nå ingen
  avhengigheter i det hele tatt.

## 0.4.0 (2026-09-21)

### Endret

- `lit` er en vanlig avhengighet, ikke en valgfri `peerDependency`. Du trenger
  bare `npm install @fristil/designsystem`, og ikke lenger vite at Lit finnes.
  Bygget ditt er upåvirket: ingenting registreres ved import alene, så Lit
  kommer først med når du kaller en `defineFs*`.

## 0.3.0 (2026-09-21)

### Rettet

- `sjekk-eksport.ts` leser svaret fra `npm pack --json` i begge formene npm
  bruker. npm 11 svarer med en liste, npm 12 med et objekt der pakkenavnet er
  nøkkelen, og arbeidsflyten som publiserer henter alltid nyeste npm. Utgivelsen
  stoppet derfor på «{} is not iterable», med en feil som pekte på vår egen kode
  framfor på npm. Skriptet sier nå fra med npm sin egen feilmelding når
  pakkingen feiler.

- `bin` peker på `dist/cli.js` uten `./` foran. npm rettet det selv ved
  publisering og advarte om at navnet var «invalid and removed», som leste som
  om kommandolinja forsvant. Den var med hele tiden.

## 0.2.0 (2026-09-21)

### Lagt til

- `fristil overta <komponent>` kopierer kildekoden til én komponent inn i
  prosjektet ditt, og skriver om henvisningene ut av mappa. Til bruk når
  tilpasning gjennom CSS ikke strekker til. Kopien er din, og oppdateringer av
  pakken rører den ikke.

- `fristil --hjelp` (og `--help`, `-h`, `help`) skriver ut hva kommandoen kan.
  Uten argumenter gjorde den før et forsøk på å lage et tema, og klaget over
  manglende farger uten å nevne at `overta` fantes.

- Pakken kan publiseres på npm. Den har lisens (MIT), en README som blir
  forsiden på npm, og feltene `repository`, `homepage`, `bugs` og `keywords`.
  `publishConfig` sier `public`, siden en pakke med navnerom ellers blir
  privat, og `prepublishOnly` bygger, så en publisering fra et rent klon ikke
  kan komme ut uten `dist`.

- `bun run sjekk:pakke` kjører [publint](https://publint.dev) mot pakken, som
  en del av bygget. Den leser `exports` slik nettlesere, byggverktøy og TypeScript
  faktisk gjør det.

### Rettet

- `types` står først i hver oppføring i `exports`. Betingelsene leses i
  rekkefølge, og `import` sto først, så TypeScript fant typene bare fordi
  `.d.ts`-fila lå ved siden av `.js`-fila. Stiene er de samme som før.

- Kommandolinja svarer med en forklaring i stedet for et stakkspor fra Node
  når kommandoen er ukjent, eller når temafila mangler eller ikke er JSON.

- Lista over valgte filer i `file-upload` brekker nå til flere linjer på smal
  skjerm. Raden var bredere enn en telefon når filnavnet var langt, og knappen
  «Fjern <filnavn>» ble klippet av.
- `<fs-error-summary>` oppdaterer overskriften når `heading` endrer seg. Den
  ble bare skrevet første gang, så en oppsummering som talte ned fra to feil
  til én ble stående på to.

## 0.1.0 (2026-09-21)

Første versjon.

### Lagt til

- **Tokens** for farge, størrelse, typografi, radius og skygge, med semantiske
  navn (`--semantic-*`) over en råskala. Lyst og mørkt tema, og en egen fil for
  Tailwind 4.
- **34 CSS-komponenter** som bare trenger en klasse og `data-*`-attributter:
  accordion, alert, avatar, badge, breadcrumbs, button, card, checkbox, dialog,
  divider, error-text, fieldset, file-upload, heading, help-text, input, label,
  link, list, pagination, paragraph, radio, search, select, skeleton,
  skip-link, spinner, sr-only, switch, table, tag, textarea, toggle-group og
  tooltip.
- **Fire rammekomponenter** som kobler sammen markupen du selv skriver:
  `<fs-field>`, `<fs-error-summary>`, `<fs-popover>` og `<fs-tabs>`.
- **Fire frittstående komponenter** som eier markupen og interaksjonen:
  `<fs-calendar>`, `<fs-date-field>`, `<fs-suggestion>` og `<fs-toast>`.
- **`fs`-API-et**: én funksjon per komponent som tar et valgobjekt og gir
  attributter tilbake, med lovlige verdier og vakt hengt på funksjonen. En egen
  inngang for React (`@fristil/designsystem/react`) med `className` og
  `htmlFor`, og JSX-deklarasjoner for de egendefinerte elementene.
- **`fristil`-kommandoen** som bygger et tema fra egne farger, sjekker
  kontrasten mot WCAG og skriver ut CSS-en.
- **Tilpasning utenfra**: all CSS ligger i `@layer fristil`, form og størrelse
  leses fra `--fs-*`-variabler med tokenverdien som reserve, og komponenten med
  shadow DOM eksponerer delene sine med `::part()`.
