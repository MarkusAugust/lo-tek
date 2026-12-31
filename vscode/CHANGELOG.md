# Changes in LO-TEK for VS Code

The extension has its own version number. It does not follow the package,
since it only changes when what the editor shows does.

## 0.20.0

The checker and the vocabulary from `@lo-tek/interfaces` 1.0.0-rc.2. What
the check reports is in the package's changelog for 1.0.0-rc.1 and
1.0.0-rc.2; in short:

- **A condition or a loop in a template no longer silences a whole
  component.** It decides only whether its markup is there, so a label with
  the wrong `for` is found inside it and beside it, and `for` is compared
  with the id that `asp-for` and `th:field` write.
- **New findings:** a field without a label, tabs without tabs, an id
  repeated in a loop, a tag that begins inside another tag, five faults a
  component cannot work with, the word in `<lt-term>` without
  `aria-expanded`, and `<lt-suggestion>` without a field.
- **Fewer findings on valid HTML,** as implied end tags, a quote that opens
  no value, an empty help text nothing points at, and a custom element
  whose name begins with `script` or `style`.
- **The vocabulary follows the package:** a badge has `data-color="info"`,
  `--lt-font-size-xxs` is gone, and the new variables for toasts, the error
  summary, avatars and skeletons are completed.

## 0.19.0

The checker and the vocabulary from `@lo-tek/interfaces` 0.51.0.

- **The HTML in TypeScript and JavaScript strings is checked and completed,**
  as a server writes it for Datastar or htmx: a template literal tagged
  `html`, a string with `/* HTML */` or `// language=HTML` before it, and any
  other that begins with a tag and has LO-TEK in it. What is in `${…}` gives
  no finding. There are no snippets in these. If you have set
  `lotek.languages` yourself, add `typescript` and `javascript`.
- **Astro, Vue and Svelte files are read in their own language.** In a correct
  file a `<button />` was told that it holds what comes after it, and a
  component in `<lt-field>` was not seen as its control.
- **Hover over an element or one of its attributes** says what it is in every
  template language, and not only in HTML and Handlebars.
- **An attribute that does nothing is reported,** as `data-variant` left on
  `lt-input`, and so is an attribute written twice with two values. A class
  that only draws a box or a text can be on any element, so `lt-card` on an
  `<aside>` is no error.
- **A flag in a Razor view that is always on** is reported, as
  `data-optional="@Model.Optional"` in a `.cshtml` file. An expression in a tag,
  as `@Html.Raw("data-required=\"symbol\"")` in Razor or `@if($errors->has('a'))`
  in Blade, is read as one attribute.
- **The new classes are known:** `lt-navigation`, `lt-menu` and
  `lt-description-list`, with the values of their attributes, and
  `data-surface` on any element.

## 0.18.0

The checker and the vocabulary from `@lo-tek/interfaces` 0.50.0.

- **Rows in a table that open are known:** `<lt-rows>` with its attribute and
  a snippet, and `lt-table__opener`, `lt-table__content` and
  `lt-table__select`, with `data-sticky`, `data-density` and `data-axis`
  completed on the classes that take them.
- **`lt-progress` without a name is reported.** A screen reader reads how far
  it has got without saying what it is about.

## 0.17.0

The checker and the vocabulary from `@lo-tek/interfaces` 0.49.0.

- **`label-without-class`** reports a field's label outside `<lt-field>`,
  or further in, without `lt-label`, which the stylesheet cannot give its
  look before the component is registered.
- **`disabled-not-on-control`** reports `<lt-field disabled>` whose control
  is not disabled.
- **Spreads and Svelte's `{name}` are read as what they are:** a spread on
  a label or control counts as its wiring, and `{invalid}` is the attribute
  `invalid`.
- **A help text nothing points at gets the advice that fits where it
  stands,** as `aria-describedby` on a button beside it.

## 0.16.0

The checker and the vocabulary from `@lo-tek/interfaces` 0.47.0.

- **A theme recipe is completed and checked.** A file named
  `lotek.theme.json` is held to the schema of a theme recipe, the one in the
  npm package: the keys are completed, each with its description, and a key
  that does not exist is marked before `lotek theme` refuses it. Nothing to
  set up: no `$schema` in the file and no setting.

## 0.15.0

The checker and the vocabulary from `@lo-tek/interfaces` 0.46.0.

- **The extension needs VS Code 1.94.** Up to 1.93 VS Code left
  `node_modules/*/**` out of what it watches, so an upgraded package was not
  seen until the next keystroke.
- **Completion and hover help come from the language server.** They follow
  the LO-TEK version the project has installed, and a component taken over
  with `lotek takeover` is suggested. Before, they came from the version the
  extension was built with.
- **Each `<lt-…>` element is suggested once in Handlebars files.** It came
  twice there.
- **`class-on-wrong-tag`** reports a class on a tag it does not belong on,
  as `<div class="lt-button">`.
- **`invalid-nesting`** reports an element where HTML does not allow it, as
  a button inside a link.
- **The findings follow a folder with a manifest that goes or comes,** as
  after `gradle clean`, without a keystroke.

## 0.14.0

The checker and the vocabulary from `@lo-tek/interfaces` 0.45.0.

- **`<lt-toast>` has no `label`.** Completion and hover no longer offer it,
  and `removed-attribute` reports one left in a template. The region has no
  name any more: Safari announces nothing that is put into a named live
  region, so VoiceOver said nothing about the messages.
- **`aria-label`, `aria-labelledby` and `title` on `<lt-toast>` are
  reported,** for the same reason.
- **`untranslated-text` on `<lt-toast>` names only "Close message",** and
  asks for `close-label`.

## 0.13.0

The checker and the vocabulary from `@lo-tek/interfaces` 0.41.0.

- **`<lt-term>` and `lt-steps`.** Completion and hover for the term, a word
  that shows its entry from a glossary, with the classes `lt-term` and
  `lt-term__entry`, and for the step indicator `lt-steps`. A snippet for
  the term, from the recipe on its page.
- **`term-without-entry`, a finding on a whole page,** when a word in
  `<lt-term>` points at an id the page does not have, or at something that
  is not a glossary entry.
- **`untranslated-text` covers the step indicator's "Completed "** on a
  page in another language, when the stylesheets do not set
  `--lt-steps-done-text`.

## 0.12.0

- **The snippets leave the ids empty.** They filled in the id from the
  recipe, such as `codename`, so a snippet pasted twice on a page, or in a
  loop, gave two elements with the same id, which a morph matches wrongly.
  The id is still one tab stop, mirrored in `for` and `href`.
- **The descriptions say "with a builder function" where they said "with
  JavaScript".** The line between `lt.field()` and `<lt-field>` is whether
  the code that renders can call a builder function, and a Kotlin or Java
  server does that without JavaScript.

## 0.11.0

The checker from `@lo-tek/interfaces` 0.38.0.

- **One rule for a missing name, `without-name`, an error.** It replaces
  `icon-without-name`, `control-without-label`, `tab-list-without-name`
  and `field-without-label`; a `<!-- lotek-ignore-next -->` naming one of
  them has to name `without-name`. It covers every role WAI-ARIA requires a
  name for on LO-TEK's elements and classes and on every button and link,
  computes the name as the browser does, a `<title>` in an svg included,
  and says nothing where a binding, a template or another part of the page
  could give one.
- **`untranslated-text`, a warning,** when a LO-TEK component shows one of
  its own English default texts on a page whose nearest `lang` is another
  language.

## 0.10.1

- The snippets are one snippet file, `lotek.code-snippets`, with the
  twenty languages as the scope of every snippet, instead of twenty
  contributions with a language each. VS Code reported "Unknown language"
  in the extension's runtime status for every contributed language no
  installed extension registers, sixteen of the twenty on a machine with
  none of the template-language extensions. The snippets worked where the
  language existed; the marks were the only symptom. A scope is read when
  the snippet is offered and never validated, so the marks are gone, and
  nothing else changes: the same snippets, in the same languages, through
  VS Code's own snippet service. As before, the snippets apply in the
  twenty languages of the default list and do not follow a changed
  `lotek.languages`.

## 0.10.0

In step with the package's 0.37.0, the first under the `lt-` prefix. The
first version under this name. It takes over from the earlier extension,
and the history starts here.

- Completion of the `<lt-*>` elements, their attributes and the allowed
  values, and of the `lt-` classes inside `class="…"`, with the values a
  class takes, such as `data-variant` on `lt-button`.
- Hover over an `lt-` class, and in HTML files over an element or an
  attribute, with a link to the component page.
- Snippets with the markup from the component pages, with the id as a tab
  stop that `for` and `href` follow.
- Diagnostics and quick fixes from the language server, `lotek lsp`, which
  ships with the extension and needs nothing installed. It checks against
  the LO-TEK version the project has installed, or the manifest the Gradle
  plugin writes, so components taken over with `lotek takeover` are known.
- The same in the template languages: PHP, Razor, Astro, Svelte, Vue, Twig,
  Blade, Jinja, Django, Handlebars, ERB, Go templates, EJS, Liquid, Nunjucks
  and Edge, set with `lotek.languages`.
