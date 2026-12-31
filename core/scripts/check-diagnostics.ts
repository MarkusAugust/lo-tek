/**
 * That the core fails on every error type it should, and only on those.
 *
 * The core is the Rust module as `bun run core` last built it, with the
 * package's manifest. A rule switched off in Rust fails here after the
 * next build of the module. Each case says how many findings it must give
 * and what the message must mention, and the clean cases must give none.
 * The snippets from the component pages are included as clean cases: if one
 * of them gives a finding, either the rule or the recipe is wrong, and both
 * must come out.
 *
 * The cases cover the parser too, not just the rules: a value with `>` in
 * it, an unquoted value, single quotes, a tag over several lines, a field
 * without a closing tag. A branch without a case survives being removed,
 * and then nobody knows it works.
 *
 * Run with: bun core/scripts/check-diagnostics.ts (after bun core/scripts/build.ts)
 */

import { readFileSync } from "node:fs"
import {
  classesData,
  diagnosticsData,
  snippets,
} from "../../interfaces/scripts/generate-vocabulary"
import {
  allBlocks,
  RECIPES,
  type RecipePage,
} from "../../interfaces/scripts/recipes"
import {
  type Finding,
  loadCore,
} from "../../interfaces/src/diagnostics/core.js"
import type {
  Classes,
  Elements,
} from "../../interfaces/src/vocabulary/types.js"
import { MODULE } from "./build.js"

const all: Elements = diagnosticsData()
const classes: Classes = classesData()
const core = loadCore(readFileSync(MODULE))
// The core carries no data, and gets the package's manifest as every host gives it.
core.loadManifest(
  readFileSync(
    new URL("../../interfaces/manifest/manifest.json", import.meta.url),
    "utf8",
  ),
)
const findings: string[] = []

type Case = {
  name: string
  html: string
  count: number
  mentions?: string[]
  severity?: "error" | "warning" | "info"
  /** The text the finding must cover, when the position is the point. */
  covers?: string
  /**
   * Where the finding must start. Needed when the same text appears in several
   * places: `covers` alone then passes even when the finding points at the
   * wrong occurrence.
   */
  coversAt?: number
  /** What the message must not mention. */
  notMentions?: string[]
  /** The fix applied to html must give this. */
  fixed?: string
  fixTitle?: string
  fixPreferred?: boolean
  /** The finding must have no fix. */
  noFix?: boolean
  /** How long the case may take, when speed is the point. */
  maxMs?: number
  /**
   * Markup the case must take less than half the time of, when the point is
   * that something is remembered: the same page with nothing to remember.
   * Two runs on the same machine are slowed alike, so this holds in CI too.
   */
  fasterThan?: string
  /** Check as a whole page, with the wiring rules. */
  page?: boolean
  /** The rule the finding must have. */
  rule?: string
  /** The page the finding must link to. */
  link?: string
}

const FIELD_OK = `<lt-field id="f"><label for="handle">Handle</label><input class="lt-input" name="handle" id="handle"></lt-field>`

const cases: Case[] = [
  {
    name: "a form inside a form",
    html: `<form method="dialog"><form action="/search"><input name="q" aria-label="Search"></form></form>`,
    count: 1,
    rule: "invalid-nesting",
    severity: "error",
    mentions: ["<form>"],
  },
  {
    name: "a button inside a link",
    html: `<a href="/jobs"><button>Order</button></a>`,
    count: 1,
    rule: "invalid-nesting",
    mentions: ["<button>", "<a>"],
  },
  {
    name: "what HTML allows in a form, a link and a button",
    html: `<form><button>Send</button></form>
<button><a>Jobs</a><input type="hidden" name="t"></button>
<a href="/jobs"><span>Jobs</span></a>`,
    count: 0,
  },
  {
    name: "a toggle group with its legend hidden, and one under a heading in a fieldset",
    html: `<fieldset class="lt-toggle-group"><legend class="lt-sr-only">View</legend><label class="lt-toggle-group__option"><input type="radio" name="view"> Dry</label></fieldset>
<fieldset class="lt-fieldset"><legend class="lt-legend">Lease length</legend><div class="lt-toggle-group"><label class="lt-toggle-group__option"><input type="radio" name="lease"> One month</label></div></fieldset>`,
    count: 0,
    page: true,
  },
  {
    name: "a toggle group in a fieldset without a legend is reported once, on the fieldset",
    html: `<fieldset class="lt-fieldset"><div class="lt-toggle-group"><label class="lt-toggle-group__option"><input type="radio" name="lease"> One month</label></div></fieldset>`,
    count: 1,
    rule: "without-name",
    mentions: ["<fieldset> with lt-fieldset", "<legend>"],
  },
  {
    name: "a button class on a <div>",
    html: `<div class="lt-button">Order</div>`,
    count: 1,
    rule: "class-on-wrong-tag",
    mentions: [
      "lt-button is on <div>",
      '<button>, <a href>, <a role="link" tabindex="0" aria-disabled="true">, <summary> or <input type="submit">',
      'Write <button class="lt-button">',
    ],
    severity: "error",
    covers: "lt-button",
    link: "https://lo-tek.sobernetics.no/components/button/",
  },
  {
    name: "a checkbox class on a text field",
    html: `<input class="lt-checkbox" type="text" id="a"><label for="a">A</label>`,
    count: 1,
    rule: "class-on-wrong-tag",
    mentions: [
      'lt-checkbox is on <input type="text">',
      '<input type="checkbox">',
      'Write <input class="lt-checkbox" type="checkbox">',
    ],
    covers: "lt-checkbox",
  },
  {
    name: "a list class on a <div> names every list",
    html: `<div class="lt-list">Orders</div>`,
    count: 1,
    rule: "class-on-wrong-tag",
    mentions: ["<ul>, <ol> or <menu>"],
  },
  {
    name: "a box or a text on the element the page needs",
    html: `<aside class="lt-card"><p class="lt-card__title">Orders</p></aside>
<fieldset><legend class="lt-heading">Orders</legend></fieldset>
<nav class="lt-popover" popover id="menu">Orders</nav>`,
    count: 0,
  },
  {
    name: "a button class on a link without href",
    html: `<a class="lt-button">Jobs</a>`,
    count: 1,
    rule: "class-on-wrong-tag",
    mentions: ["lt-button is on <a> without href", "Give it href"],
    covers: "lt-button",
  },
  {
    name: "a button class on a button, and on a link with href, also a bound one",
    html: `<button class="lt-button">Order</button>
<a class="lt-button" href="/jobs">Jobs</a>
<a class="lt-button" :href="url">Jobs</a>
<a class="lt-button" th:href="@{/jobs}">Jobs</a>`,
    count: 0,
  },
  {
    name: "a button with only an icon and no name",
    html: `<button class="lt-button"><svg class="lt-icon" aria-hidden="true"><path d="M0 0"/></svg><span aria-hidden="true">x</span></button>`,
    count: 1,
    mentions: ["<button> has only an icon", "aria-label", "lt-sr-only"],
    severity: "error",
    covers: "button",
    coversAt: 1,
  },
  {
    name: "a link with only an image without alt",
    html: `<a href="/hjem"><img src="hus.svg" alt=""></a>`,
    count: 1,
    mentions: ["<a> has only an icon", '"link"'],
    severity: "error",
  },
  {
    name: "an icon named by text, aria-label, title, alt or an svg title",
    html: `<button><svg class="lt-icon" aria-hidden="true"></svg> Delete</button>
<button aria-label="Delete"><svg class="lt-icon" aria-hidden="true"></svg></button>
<button title="Delete"><svg class="lt-icon" aria-hidden="true"></svg></button>
<button><svg class="lt-icon" aria-hidden="true"></svg><span class="lt-sr-only">Delete</span></button>
<button><img src="x.svg" alt="Delete"></button>
<button><svg><title>Delete</title></svg></button>
<a><svg class="lt-icon" aria-hidden="true"></svg></a>
<button>{{ .Handle }}<svg class="lt-icon" aria-hidden="true"></svg></button>
<button></button>`,
    count: 0,
  },
  {
    name: "a hidden button without a name: it can be shown, and then has none",
    html: `<button hidden><svg class="lt-icon" aria-hidden="true"></svg></button>`,
    count: 1,
    mentions: ["<button> has only an icon"],
  },
  {
    name: "a field with two controls",
    html: `<lt-field><label for="a">Phone</label><input name="a" id="a"><select name="b"></select></lt-field>`,
    count: 1,
    mentions: [
      '<lt-field> has the part "control" more than once',
      "only uses the first",
    ],
    severity: "warning",
    covers: "select",
  },
  {
    name: "two help texts in a field, where only the first is wired",
    html: `<lt-field><label for="n">Name</label><input name="n" id="n"><p class="lt-help-text">A</p><p class="lt-help-text">B</p></lt-field>`,
    count: 1,
    mentions: ['"help"'],
    coversAt: 90,
  },
  /*
   * An error text and a warning are two parts of a field, told apart by
   * `data-variant`. One of each is a field as it should be. Two of the
   * same is one too many: the component uses the first.
   */
  {
    name: "a field with an error text and a warning has one of each part",
    html: `<lt-field><label for="a">A</label><input id="a"><p class="lt-error-text" hidden>Wrong</p><p class="lt-error-text" data-variant="warning">Much</p></lt-field>`,
    count: 0,
  },
  {
    name: "a field with a warning before its error text has one of each part",
    html: `<lt-field><label for="a">A</label><input id="a"><p class="lt-error-text" data-variant="warning">Much</p><p class="lt-error-text" hidden>Wrong</p></lt-field>`,
    count: 0,
  },
  {
    name: "a field with two warnings",
    html: `<lt-field><label for="a">A</label><input id="a"><p class="lt-error-text" data-variant="warning">Much</p><p class="lt-error-text" data-variant="warning">Very much</p></lt-field>`,
    count: 1,
    rule: "part-repeated",
    mentions: ['<lt-field> has the part "warning" more than once'],
    notMentions: ['the part "error"'],
    severity: "warning",
  },
  {
    name: "a field with two error texts, and a warning beside them",
    html: `<lt-field><label for="a">A</label><input id="a"><p class="lt-error-text" hidden>Wrong</p><p class="lt-error-text" hidden>Also wrong</p><p class="lt-error-text" data-variant="warning">Much</p></lt-field>`,
    count: 1,
    rule: "part-repeated",
    mentions: ['<lt-field> has the part "error" more than once'],
    notMentions: ['the part "warning"'],
    severity: "warning",
  },
  {
    name: "a class with two of a part that must appear once",
    html: `<table class="lt-table"><caption>A</caption><caption>B</caption><thead></thead><tbody></tbody></table>`,
    count: 1,
    mentions: ['lt-table has the part "caption"', "must appear once"],
    coversAt: 45,
  },
  {
    name: "parts repeated where that is allowed, or belonging to something else",
    html: `<lt-popover><button>Menu</button><ul class="lt-popover" id="menu"><li><button>A</button></li><li><button>B</button></li></ul></lt-popover>
<lt-dialog><dialog><h2>Title</h2><div class="lt-dialog__body"><h3>Part</h3></div></dialog></lt-dialog>
<lt-field><label>A <input name="a"></label><lt-field><label>B <input name="b"></label></lt-field></lt-field>
<lt-tabs><ul class="lt-tabs__list" aria-label="Parts"><li><a href="#pa">A</a></li><li><a href="#pb">B</a></li></ul><div class="lt-tabs__panel" id="pa">A</div><div class="lt-tabs__panel" id="pb">B</div></lt-tabs>
<div class="lt-card"><h3 class="lt-card__title">A</h3><div class="lt-card"><h3 class="lt-card__title">B</h3></div></div>
<ul class="lt-list"><li>A</li><li>B</li></ul>`,
    count: 0,
  },
  {
    name: "two dialogs directly under <lt-dialog>, but not a nested one",
    html: `<lt-dialog><dialog></dialog><dialog></dialog></lt-dialog>
<lt-dialog><dialog></dialog><div><dialog></dialog></div></lt-dialog>`,
    count: 1,
    mentions: ['"dialog"'],
  },
  {
    name: "a hidden value is not another control, and a split button is not two triggers",
    html: `<lt-field><input type="hidden" name="x"><label><input type="checkbox" name="y"> Jeg godtar</label></lt-field>
<lt-popover><button type="button">Save</button><button type="button" aria-controls="m">More options</button><ul class="lt-popover" id="m"><li><button type="button">Save as</button></li></ul></lt-popover>
<fieldset class="lt-fieldset"><legend class="lt-legend">Address</legend><p class="lt-help-text">Where you sleep</p><lt-field><label for="g">Street</label><input name="g" id="g"><p class="lt-help-text">With the number</p></lt-field></fieldset>
<table class="lt-table"><caption>A</caption><thead></thead><tbody></tbody><tbody></tbody></table>`,
    count: 0,
  },
  {
    name: "deep nesting and a field with many controls are fast",
    html: `<ul class="lt-list">${"<li>x".repeat(3000)}</ul><lt-field><label for="a">A</label><input name="a" id="a">${'<input name="a">'.repeat(1999)}</lt-field>`,
    count: 1999,
    maxMs: 500,
  },
  {
    name: "two parts behind a condition in a template are not two parts",
    html: `<lt-field><label for="s">Answer</label>{{if .Long}}<textarea name="s" id="s"></textarea>{{else}}<input name="s" id="s">{{end}}</lt-field>`,
    count: 0,
  },
  {
    // A condition only decides whether a part is there: one written out
    // and one in a condition are two when it holds (the owner, 2026-12-29).
    name: "a part written out and one behind a condition are two parts",
    html: `<lt-field><label for="s">Answer</label><input name="s" id="s">{{if .E}}<p class="lt-error-text">One</p>{{end}}<p class="lt-error-text">Two</p></lt-field>`,
    count: 1,
    rule: "part-repeated",
  },
  {
    name: "an extra part can be suppressed",
    html: `<lt-field><label for="a">A</label><input name="a" id="a"><!-- lotek-ignore-next part-repeated --><input name="b"></lt-field>`,
    count: 0,
  },
  {
    name: "an element that does not exist",
    html: `<lt-dialog><dialog aria-label="Title"><lt-dialog-header>Title</lt-dialog-header></dialog></lt-dialog>`,
    count: 1,
    mentions: ["<lt-dialog-header> does not exist", "lt-dialog"],
    severity: "error",
    covers: "lt-dialog-header",
  },
  {
    name: "an attribute the element does not have",
    html: `<lt-popover placemnet="top-start"></lt-popover>`,
    count: 1,
    mentions: ['"placemnet"', "placement"],
    severity: "warning",
    covers: "placemnet",
  },
  {
    name: "global attributes, data-, aria- and event handlers pass",
    html: `<lt-popover id="p" class="x" data-on-click="@get('/x')" aria-label="Help" onclick="1" role="dialog" hidden></lt-popover>`,
    count: 0,
  },
  {
    name: "HTMX, Alpine and Vue prefixes pass",
    html: `<lt-popover hx-get="/x" x-data="{}" v-if="c"></lt-popover>`,
    count: 0,
  },
  {
    name: "Alpine, Svelte and Angular syntax passes",
    html: `<lt-popover @click="a" :open="b" on:click="d" bind:open="e" [open]="f" (close)="g"></lt-popover>`,
    count: 0,
  },
  {
    name: "Angular structural directives and i18n, and hyperscript's _, pass",
    html: `<lt-popover *ngIf="x" i18n placement="top-start"></lt-popover><lt-dialog _="on click toggle @open"></lt-dialog>`,
    count: 0,
  },
  {
    // On the page, since in a template a custom element can be a component
    // of the server's, as Blade's <x-input />, which renders the control.
    // With text in it, since an empty one is a place a script fills later.
    name: "a web component whose name starts with select is not a control",
    html: `<lt-field><label-x>N</label-x><select-all>All</select-all></lt-field>`,
    page: true,
    count: 1,
    mentions: ["found no control"],
  },
  {
    name: "Alpine in the tag does not make the rest a template",
    html: `<lt-popover @click="a" placemnet="top-start"></lt-popover>`,
    count: 1,
    mentions: ['"placemnet"'],
  },
  {
    name: "a Razor partial inside the field",
    html: `<lt-field><label>Handle</label>@Html.Partial("Input")</lt-field>`,
    count: 0,
  },
  {
    name: "a value outside the list",
    html: `<lt-popover placement="midt"></lt-popover>`,
    count: 1,
    mentions: ['"midt"', "Valid values"],
    severity: "error",
    covers: "placement",
  },
  {
    name: "a list attribute without a value",
    html: `<lt-popover placement></lt-popover>`,
    count: 1,
    mentions: ["Valid values"],
    severity: "error",
  },
  {
    name: 'a boolean attribute with "false"',
    html: `<lt-field disabled="false"><label>N <input></label></lt-field>`,
    count: 1,
    mentions: ["boolean", 'disabled="false" means the same as disabled'],
    severity: "warning",
  },
  /*
   * `="true"` on a boolean attribute of a LO-TEK element is the attribute
   * turned on, and says what it does. A framework writes it so: Astro
   * renders `optional={true}` on a custom element as `optional="true"`.
   * In small letters only, which is what it writes. `True` is how a
   * template in the Python family prints a boolean, and there the value is
   * written as text and will be `False` the next time.
   */
  {
    name: 'a boolean attribute of an element written optional="true" is on, and fine',
    html: `<lt-field optional="true"><label>N <input></label></lt-field>`,
    count: 0,
  },
  {
    name: 'several boolean attributes with "true" on one element, and on another element',
    html: `<lt-field optional="true" disabled="true"><label>N <input disabled="true"></label></lt-field><lt-popover open="true"></lt-popover>`,
    count: 0,
  },
  // Every other value still turns it on and reads as if it did not.
  ...[
    "false",
    "FALSE",
    "True",
    "TRUE",
    "tRue",
    " true",
    "true ",
    "truee",
    "1",
    "0",
    "yes",
    "no",
    "on",
  ].map(
    (value): Case => ({
      name: `a boolean attribute of an element with "${value}" is still reported`,
      html: `<lt-field optional="${value}"><label>N <input></label></lt-field>`,
      count: 1,
      rule: "boolean-with-value",
      severity: "warning",
      mentions: [
        "optional is a boolean attribute",
        `optional="${value}" means the same as optional`,
      ],
      fixed: `<lt-field><label>N <input></label></lt-field>`,
      fixTitle: "Remove optional",
    }),
  ),
  /*
   * A flag on a class takes the same: `="true"` in small letters is the
   * flag turned on, and nothing else is. `data-optional={true}` written by
   * hand in Astro comes out as `data-optional="true"`; the builder
   * functions write an empty value, which comes out bare. Every other
   * value still turns the flag on and reads as if it did not.
   */
  ...[
    ['<label class="lt-label" data-optional="true">N</label>', "label"],
    [
      '<article class="lt-card" data-interactive="true">Claim</article>',
      "card",
    ],
    [
      '<table class="lt-table" data-hoverable="true"><caption>Jobs</caption><tbody><tr><td>1</td></tr></tbody></table>',
      "table",
    ],
  ].map(
    ([html, on]): Case => ({
      name: `a flag on a class written "true" is on, and fine, on ${on}`,
      html,
      count: 0,
    }),
  ),
  ...[
    "false",
    "FALSE",
    "True",
    "TRUE",
    "tRue",
    " true",
    "true ",
    "truee",
    "1",
    "yes",
  ].map(
    (value): Case => ({
      name: `a flag on a class with "${value}" is still reported`,
      html: `<label class="lt-label" data-optional="${value}">N</label>`,
      count: 1,
      rule: "boolean-with-value",
      severity: "warning",
      mentions: [
        "data-optional is a flag on label",
        `data-optional="${value}" means the same as data-optional`,
      ],
      fixed: `<label class="lt-label">N</label>`,
      fixTitle: "Remove data-optional",
    }),
  ),
  {
    name: 'a flag on another class with "false" is still reported',
    html: `<article class="lt-card" data-interactive="false">Claim</article>`,
    count: 1,
    rule: "boolean-with-value",
    mentions: ["data-interactive is a flag on card"],
    fixed: `<article class="lt-card">Claim</article>`,
  },
  {
    name: "a text template that writes the value of a flag on a class is still reported",
    html: `<label class="lt-label" data-optional="{{ .Optional }}">N</label>`,
    count: 1,
    rule: "boolean-with-value",
    mentions: ["flag on label"],
  },
  {
    name: "a text template that writes the value of a boolean attribute is still reported",
    html: `<lt-popover open="{{ .Open }}"></lt-popover>`,
    count: 1,
    rule: "boolean-with-value",
    mentions: ["the template writes the value as text"],
    noFix: true,
  },
  {
    name: "a boolean attribute with its own name or an empty value is fine",
    html: `<lt-field disabled="disabled" optional=""><label>N <input disabled=""></label></lt-field>`,
    count: 0,
  },
  {
    name: "hidden=until-found is HTML",
    html: `<lt-error-summary hidden="until-found"></lt-error-summary>`,
    count: 0,
  },
  {
    name: "a number that is not a number",
    html: `<lt-toast duration="lenge"></lt-toast>`,
    count: 1,
    mentions: ["must be a number", '"lenge"'],
    severity: "error",
  },
  {
    name: "a number that is a number",
    html: `<lt-toast duration="5000"></lt-toast>`,
    count: 0,
  },
  {
    name: "a field without a control",
    html: `<lt-field><label>Handle</label><p class="lt-help-text">Help</p></lt-field>`,
    count: 1,
    mentions: ["found no control", "<input>, <textarea> or <select>"],
    severity: "warning",
    covers: "lt-field",
  },
  {
    name: "page: a field whose control an Astro island or a React boundary still has to give",
    html: `<lt-field><label class="lt-label">Deliver by</label><astro-island uid="Z1" client="only"></astro-island></lt-field>
<lt-field><label class="lt-label">Deliver by</label><!--$?--><template id="B:0"></template><!--/$--></lt-field>
<lt-dialog><astro-island></astro-island></lt-dialog>
<lt-popover><astro-island></astro-island></lt-popover>
<lt-session-timeout><astro-island></astro-island></lt-session-timeout>`,
    count: 0,
    page: true,
  },
  {
    name: "page: an icon font's empty <i> is no place a control comes later",
    html: `<lt-field><label class="lt-label">Deliver by</label><i class="icon"></i></lt-field>`,
    count: 1,
    page: true,
    rule: "field-without-control",
  },
  {
    name: "a hidden input is not a control, as in the component",
    html: `<lt-field><label>X</label><input type="hidden" name="csrf"></lt-field>`,
    count: 1,
    mentions: ["found no control"],
  },
  {
    name: "the control after a hidden input counts",
    html: `<lt-field><input type="hidden" name="csrf"><input aria-label="Search"></lt-field>`,
    count: 0,
  },
  {
    name: "a field without a label",
    html: `<lt-field><input class="lt-input"></lt-field>`,
    count: 1,
    page: true,
    mentions: ["has no label", "without a name"],
    severity: "error",
  },
  {
    name: "a session timeout without a dialog, as it used to be written",
    html: `<lt-session-timeout warn-at="1500"></lt-session-timeout>`,
    count: 1,
    mentions: ["found no <dialog>", "without warning"],
    severity: "warning",
    covers: "lt-session-timeout",
  },
  {
    name: "a suggestion without its list",
    html: `<lt-suggestion><label for="handler">Handler</label><input id="handler"><div role="status"></div></lt-suggestion>`,
    count: 1,
    mentions: ["found no list", "chosen with the keyboard"],
    severity: "warning",
    rule: "suggestion-without-list",
    covers: "lt-suggestion",
  },
  {
    name: "a suggestion without its field",
    html: `<lt-suggestion><label class="lt-label">Handler</label><ul class="lt-suggestion__list"><li>Cutter</li></ul><div role="status"></div></lt-suggestion>`,
    count: 1,
    mentions: ["found no field", "the arrow keys"],
    severity: "warning",
    rule: "suggestion-without-field",
  },
  {
    name: "a suggestion whose field another file gives",
    html: `<lt-suggestion><label class="lt-label">Handler</label>{{ template "handler" . }}<ul class="lt-suggestion__list"><li>Cutter</li></ul></lt-suggestion>`,
    count: 0,
  },
  {
    name: "a suggestion whose list a spread gives",
    html: `<lt-suggestion><label for="handler">Handler</label><input id="handler"><ul {...s.list}></ul></lt-suggestion>`,
    count: 0,
  },
  {
    name: "a dialog whose <dialog> is not a direct child",
    html: `<lt-dialog><div><dialog aria-label="Archive"><p>Archive the job?</p></dialog></div></lt-dialog>`,
    count: 1,
    mentions: ["as a direct child", "directly in <lt-dialog>"],
    severity: "warning",
    rule: "dialog-without-dialog",
    covers: "lt-dialog",
  },
  {
    name: "a dialog the server has not filled yet",
    html: `<lt-dialog id="confirm"></lt-dialog>`,
    count: 0,
  },
  {
    name: "a popover without a panel",
    html: `<lt-popover><button type="button">Actions</button><ul><li>Archive</li></ul></lt-popover>`,
    count: 1,
    mentions: ["found no panel", "nothing to open"],
    severity: "warning",
    rule: "popover-without-panel",
    covers: "lt-popover",
  },
  {
    name: "a popover whose only trigger is a link",
    html: `<lt-popover><a href="#acts">Actions</a><div id="acts" popover>Archive</div></lt-popover>`,
    count: 1,
    mentions: ["found no button", "Nothing opens the popover"],
    severity: "warning",
    rule: "popover-without-button",
    covers: "lt-popover",
  },
  {
    name: "a popover whose trigger has the role of a button",
    html: `<lt-popover><span role="button" tabindex="0">Actions</span><div id="acts" popover>Archive</div></lt-popover>`,
    count: 0,
  },
  {
    name: "a popover whose button is in a partial",
    html: `<lt-popover>{{ template "actions" . }}<div id="acts" popover>Archive</div></lt-popover>`,
    count: 0,
  },
  {
    name: "a dialog whose <dialog> a Thymeleaf fragment gives",
    html: `<lt-dialog><div th:replace="~{fragments :: archive}"></div></lt-dialog>`,
    count: 0,
  },
  {
    name: "a session timeout whose warning comes after the session ends",
    html: `<lt-session-timeout warn-at="1800" expires-at="1500"><dialog aria-label="Ends soon"><p>Ends soon</p></dialog></lt-session-timeout>`,
    count: 1,
    mentions: ["not less than", "Make warn-at smaller"],
    severity: "warning",
    rule: "warning-after-expiry",
    covers: "lt-session-timeout",
  },
  {
    name: "a session timeout whose warn-at the template writes",
    html: `<lt-session-timeout warn-at="{{ .WarnAt }}" expires-at="60"><dialog aria-label="Ends soon"><p>Ends soon</p></dialog></lt-session-timeout>`,
    count: 0,
  },
  {
    name: "a session timeout with a dialog",
    html: `<lt-session-timeout><dialog><h2>Ends soon</h2></dialog></lt-session-timeout>`,
    count: 0,
  },
  {
    name: "a session timeout without a closing tag, with another dialog further down",
    html: `<lt-session-timeout warn-at="1500">\n<lt-dialog><dialog><h2>Other</h2></dialog></lt-dialog>`,
    count: 0,
  },
  {
    name: "a session timeout whose dialog is in a partial",
    html: `<lt-session-timeout>{{ template "okt" . }}</lt-session-timeout>`,
    count: 0,
  },
  {
    name: "an empty field is an area the server has not filled",
    html: `<lt-field id="senere"></lt-field>`,
    count: 0,
  },
  {
    name: "label outside, with for",
    html: `<label class="lt-label" for="email">Email</label><lt-field><input id="email"></lt-field>`,
    count: 0,
  },
  {
    name: "label outside, with an unquoted for",
    html: `<label class="lt-label" for=email>Email</label><lt-field><input id="email"></lt-field>`,
    count: 0,
  },
  {
    name: "an id with brackets and parentheses does not throw",
    html: `<label class="lt-label" for="a[0].x(1)">X</label><lt-field><input id="a[0].x(1)"></lt-field>`,
    count: 0,
  },
  {
    name: "a full stop in the id is a full stop, not any character",
    html: `<label for="ab">X</label><lt-field><input id="a.b"></lt-field>`,
    count: 2,
    page: true,
    mentions: ["Write for on the label and id on the field"],
  },
  {
    name: "aria-label on the control",
    html: `<lt-field><input aria-label="Search"></lt-field>`,
    count: 0,
  },
  {
    name: "aria-labelledby on the control",
    html: `<lt-field><input aria-labelledby="tittel"></lt-field>`,
    count: 0,
  },
  {
    name: "a Go template in the tag",
    html: `<lt-field {{ if .Av }}disabled{{ end }}><label for="n">N</label><input id="n"></lt-field>`,
    count: 0,
  },
  {
    name: "Jinja in the tag and in the value",
    html: `<lt-popover {% if x %}open{% endif %} placement="{{ p }}"></lt-popover>`,
    count: 0,
  },
  {
    name: "PHP in the tag",
    html: `<lt-field <?= $av ? 'disabled' : '' ?>><label>N <input></label></lt-field>`,
    count: 0,
  },
  {
    name: "Razor in the value",
    html: `<lt-field disabled="@Model.Disabled"><label>N <input></label></lt-field>`,
    count: 0,
  },
  {
    name: "a partial inside the field is not a field without a control",
    html: `<lt-field><label>Handle</label>{{ template "input" . }}</lt-field>`,
    count: 0,
  },
  {
    name: "an unknown element is reported in a template too",
    html: `<lt-feild {{ if .X }}disabled{{ end }}></lt-feild>`,
    count: 1,
    mentions: ["does not exist"],
  },
  {
    name: "comments, scripts and stylesheets are not read",
    html: `<!-- <lt-finnes-ikke> --><script>"<lt-nei>"</script><style>/* <lt-nei> */</style>${FIELD_OK}`,
    count: 0,
  },
  {
    name: "the position holds when a comment spans several lines",
    html: `<!--\n<lt-nei>\n-->\n<lt-tull></lt-tull>`,
    count: 1,
    covers: "lt-tull",
  },
  {
    name: "upper case in tag and attribute, and self-closing",
    html: `<LT-TOAST DURATION="x"/>`,
    count: 1,
    mentions: ["must be a number"],
    covers: "DURATION",
  },
  {
    // The old toast recipe wrote aria-label, and a named region is silent in Safari.
    name: "aria-label on the toast region",
    html: `<lt-toast aria-label="Messages"></lt-toast>`,
    count: 1,
    mentions: ["aria-label has been removed"],
    covers: "aria-label",
  },
  {
    // The old toast recipe wrote aria-label, and a named region is silent in Safari.
    name: "aria-labelledby on the toast region",
    html: `<lt-toast aria-labelledby="t"></lt-toast>`,
    count: 1,
    mentions: ["aria-labelledby has been removed"],
    covers: "aria-labelledby",
  },
  {
    // The old toast recipe wrote aria-label, and a named region is silent in Safari.
    name: "title on the toast region",
    html: `<lt-toast title="Messages"></lt-toast>`,
    count: 1,
    mentions: ["title has been removed"],
    covers: "title",
  },
  {
    name: "a value with > in it",
    html: `<lt-toast close-label="a > b" duration="5"></lt-toast>`,
    count: 0,
  },
  {
    name: "an unquoted value",
    html: `<lt-popover placement=top-start></lt-popover><lt-popover placement=topp></lt-popover>`,
    count: 1,
    mentions: ['"topp"'],
  },
  {
    name: "single quotes",
    html: `<lt-popover placement='top-start'></lt-popover><lt-popover placement='topp'></lt-popover>`,
    count: 1,
    mentions: ['"topp"'],
  },
  {
    name: "a tag over several lines",
    html: `<lt-popover\n  placement="top-start"\n  open\n></lt-popover>`,
    count: 0,
  },
  {
    name: "a field in a field",
    html: `<lt-field><label>A <input></label><lt-field><label>B <input></label></lt-field></lt-field>`,
    count: 0,
  },
  {
    name: "a field without a closing tag",
    html: `<lt-field><label>A <input></label>`,
    count: 0,
  },
  {
    name: "Alpine on the control does not make the field a template",
    html: `<lt-field><input @input="x = 1"></lt-field>`,
    count: 1,
    page: true,
    mentions: ["has no label"],
  },
  {
    name: "nor does Alpine on a button in the field",
    html: `<lt-field><label>N</label><button @click="x">Send</button></lt-field>`,
    count: 1,
    mentions: ["found no control"],
  },
  {
    name: "upper-case field: an empty field is silent",
    html: `<LT-FIELD id="senere"></LT-FIELD>\n<p>text</p>`,
    count: 0,
  },
  {
    name: "upper-case field: without a label it fails",
    html: `<LT-FIELD><INPUT></LT-FIELD>\n<label>x</label>`,
    count: 1,
    page: true,
    mentions: ["has no label"],
  },
  {
    name: "a typo that resembles a known attribute",
    html: `<lt-connection-status onlinetext="Tilkoblet"></lt-connection-status>`,
    count: 1,
    mentions: ["Did you mean online-text?"],
    covers: "onlinetext",
  },
  {
    name: "a typo without a hyphen",
    html: `<lt-field describedBy="vilkar"><label>N <input></label></lt-field>`,
    count: 1,
    mentions: ["Did you mean described-by?"],
  },
  {
    name: "a tag that begins in another tag, where a > is missing",
    html: `<lt-field>
  <label class="lt-label" for="c">Codename</label>
  <input class="lt-input" id="c" name="c"
  <p>Help</p>
</lt-field>`,
    count: 1,
    mentions: [
      "<p> begins inside the tag <input>",
      "End the tag <input with >",
    ],
    severity: "error",
    covers: "p",
    coversAt: 107,
    rule: "tag-in-tag",
  },
  {
    name: "a tag in an attribute, a template block or a value is not one in a tag",
    html: `<input title="<b>bold</b>" {{if lt .A .B}}checked{{end}}><a href="/" title=x<y>Home</a>`,
    count: 0,
  },
  {
    // HTML reads `it's` as the value: a quote opens one only after `=`.
    name: "a quote in a value without quotes is part of it, and the control is found",
    html: `<lt-field><input placeholder=it's><span aria-label="x"></span></lt-field>`,
    count: 0,
  },
  {
    name: "a marked field that only ASP.NET's validation requires is told to say so to a screen reader",
    html: `<label class="lt-label" data-required for="Name">Name</label><input class="lt-input" type="text" data-val="true" data-val-required="The Name field is required." id="Name" name="Name" value="">`,
    page: true,
    count: 1,
    rule: "marker-without-required",
    mentions: ["beside asp-for"],
  },
  {
    name: "an error text that aria-errormessage on an invalid field names is wired",
    html: `<label class="lt-label" for="f">F</label><input class="lt-input" id="f" aria-invalid="true" aria-errormessage="e"><p class="lt-error-text" id="e">Write a date</p>`,
    page: true,
    count: 0,
  },
  {
    name: "aria-errormessage on a field that is not invalid wires nothing",
    html: `<label class="lt-label" for="f">F</label><input class="lt-input" id="f" aria-errormessage="e"><p class="lt-error-text" id="e">Write a date</p>`,
    page: true,
    count: 1,
    rule: "text-not-wired",
  },
  {
    name: "a field whose label is empty is told so, and not that it has no label",
    html: `<label class="lt-label" for="x"></label><input class="lt-input" id="x">`,
    page: true,
    count: 1,
    rule: "without-name",
    mentions: ["that gives it no name"],
    noFix: true,
  },
  {
    name: "a field whose label's text is hidden is told the label gives it no name",
    html: `<label class="lt-label" for="x"><span aria-hidden="true">Email</span></label><input class="lt-input" id="x">`,
    page: true,
    count: 1,
    rule: "without-name",
    mentions: ["or its text is hidden"],
    noFix: true,
  },
  {
    name: "a label names a field whose id has a <, written as a reference in for",
    html: `<label class="lt-label" for="a&lt;b">F</label><input class="lt-input" id="a<b">`,
    page: true,
    count: 0,
  },
  {
    name: "a Go condition right after a value, with a > in a string, does not end the tag",
    html: `<option value="gt"{{if eq .Op ">"}} selected{{end}} class="lt-buton">x</option>`,
    count: 1,
    rule: "unknown-class",
  },
  {
    name: 'a value without quotes with =" in it ends at the >',
    html: `<input class="lt-input" aria-label=a="b><p class="lt-buton">x</p>`,
    count: 1,
    rule: "unknown-class",
  },
  {
    name: "a quote in a name hides no tag after it",
    html: `<lt-field><label class="lt-label" for="b">F</label><input class="lt-input" "id"=a id=b></lt-field>`,
    page: true,
    count: 0,
  },
  {
    name: "numbers as the components read them",
    html: `<lt-toast duration=" 5000 "></lt-toast><lt-toast duration="1e3"></lt-toast><lt-toast duration=""></lt-toast>`,
    count: 1,
    mentions: ["must be a number"],
  },
  {
    name: "a Jinja comment in the tag",
    html: `<lt-popover {# note #} placement="top-start"></lt-popover>`,
    count: 0,
  },
  {
    name: "PHP in the tag does not end it, and the error after it fails",
    html: `<lt-popover <?= $x ?> placement="midt"></lt-popover>`,
    count: 1,
    mentions: ['"midt"'],
  },
  {
    name: "a class that does not exist, with a suggestion and a fix",
    html: `<button class="lt-buton">Send</button>`,
    count: 1,
    mentions: ['"lt-buton" does not exist', "Did you mean lt-button?"],
    severity: "warning",
    covers: "lt-buton",
    fixed: `<button class="lt-button">Send</button>`,
    fixTitle: "Change to lt-button",
  },
  {
    name: "a class far from every known one gets no suggestion",
    html: `<button class="lt-knapp">Send</button>`,
    count: 1,
    mentions: ['"lt-knapp" does not exist'],
    notMentions: ["Did you mean"],
  },
  {
    name: "a plain value in a tag with a template is still checked",
    html: `<button class="lt-button" {{ if .X }}disabled{{ end }} data-variant="ghots"></button>`,
    count: 1,
    mentions: ['"ghots"'],
  },
  {
    name: "a class with a template in its name is not a typo",
    html: `<div class="lt-{{ .Type }} card"></div><div class="lt-<?= $x ?>"></div>`,
    count: 0,
  },
  {
    name: "known classes, also several in one attribute and with a template",
    html: `<input class="lt-input lt-search" type="search"><div class="{{ .Class }} lt-card"></div><p class="card lt-paragraph"></p>`,
    count: 0,
  },
  {
    name: "a variant outside the list, with a suggestion and a fix",
    html: `<button class="lt-button" data-variant="ghots">Send</button>`,
    count: 1,
    mentions: [
      'data-variant cannot be "ghots" on button',
      "secondary, ghost, danger",
      "primary without the attribute",
    ],
    fixed: `<button class="lt-button" data-variant="ghost">Send</button>`,
    fixTitle: "Change to ghost",
  },
  {
    name: "valid variants, the default value and type on input",
    html: `<button class="lt-button" data-variant="danger"></button><button class="lt-button" data-variant="primary"></button><input class="lt-input" type="email"><h2 class="lt-heading" data-size="xl"></h2>`,
    count: 0,
  },
  {
    name: "an attribute only another class takes does nothing",
    html: `<span class="lt-badge" data-size="xl"></span>`,
    count: 1,
    rule: "unread-attribute",
    mentions: ["data-size does nothing on badge", "It takes data-color"],
    fixed: `<span class="lt-badge"></span>`,
  },
  {
    // A data attribute is valid HTML, and the page may use it for something
    // of its own: one a class of its own can read, or with a value LO-TEK
    // does not have.
    name: "a data attribute that can be the page's own",
    html: `<span class="lt-badge count" data-size="xl"></span><button class="lt-button" data-state="open"></button><input class="lt-input quantity" data-variant="date">`,
    count: 0,
  },
  {
    name: "a variant value from a template is not checked",
    html: `<button class="lt-button" data-variant="{{ .Variant }}"></button><button class="lt-button" data-variant="@Model.V"></button>`,
    count: 0,
  },
  {
    name: "the fix for an attribute name",
    html: `<lt-connection-status onlinetext="Tilkoblet"></lt-connection-status>`,
    count: 1,
    fixed: `<lt-connection-status online-text="Tilkoblet"></lt-connection-status>`,
    fixTitle: "Change to online-text",
  },
  {
    name: "the fix for a boolean attribute takes the value and the space",
    html: `<lt-field disabled="false" id="x"><label>N <input></label></lt-field>`,
    count: 1,
    fixed: `<lt-field id="x"><label>N <input></label></lt-field>`,
    fixTitle: "Remove disabled",
    fixPreferred: true,
  },
  {
    name: "the fix for a boolean attribute last in the tag",
    html: `<lt-field id="x" disabled="false"><label>N <input></label></lt-field>`,
    count: 1,
    fixed: `<lt-field id="x"><label>N <input></label></lt-field>`,
  },
  {
    name: "the fix for a field without a label",
    html: `<lt-field><input class="lt-input" id="handle"></lt-field>`,
    count: 1,
    page: true,
    fixed: `<lt-field><label for="handle">Label</label><input class="lt-input" id="handle"></lt-field>`,
    fixTitle: "Add a label",
  },
  {
    // A `<label>` without `for` next to the field is not wired to it.
    // Without an id there is no fix that is a single insertion.
    name: "a field without a label and without an id gets no fix",
    html: `<lt-field><input class="lt-input"></lt-field>`,
    count: 1,
    page: true,
    mentions: ["put the label around the field"],
    noFix: true,
  },
  {
    name: "the label gets its own line with the same indentation",
    html: `<lt-field>\n  <input class="lt-input" id="handle">\n</lt-field>`,
    count: 1,
    page: true,
    fixed: `<lt-field>\n  <label for="handle">Label</label>\n  <input class="lt-input" id="handle">\n</lt-field>`,
  },
  {
    name: "the label gets its own line with \\r line breaks too",
    html: `<lt-field>\r  <input class="lt-input" id="handle">\r</lt-field>`,
    count: 1,
    page: true,
    fixed: `<lt-field>\r  <label for="handle">Label</label>\r  <input class="lt-input" id="handle">\r</lt-field>`,
  },
  {
    name: "data-required on label and legend",
    html: `<label class="lt-label" data-required="stjerne">N</label><legend class="lt-legend" data-required="text">G</legend>`,
    count: 1,
    mentions: ['data-required cannot be "stjerne"', "symbol, text"],
  },
  {
    name: "data-variant on input is no longer read",
    html: `<input class="lt-input" data-variant="date" type="date">`,
    count: 1,
    rule: "removed-attribute",
    mentions: ["removed from input", "gets its icon from type"],
    fixed: `<input class="lt-input" type="date">`,
  },
  {
    name: "type on input belongs to HTML and is not checked, hidden included",
    html: `<input class="lt-input" type="color"><input class="lt-input" type="hidden"><input class="lt-input" type="file">`,
    count: 0,
  },
  {
    name: "a short name gets no suggestion two characters away",
    html: `<div class="lt-tabs"></div>`,
    count: 1,
    notMentions: ["Did you mean"],
  },
  {
    name: "a swap is one error, and the suggestion is not preferred",
    html: `<button class="lt-button" data-variant="ghots"></button>`,
    count: 1,
    fixTitle: "Change to ghost",
    fixPreferred: false,
  },
  {
    name: "the same letters are the safe fix",
    html: `<lt-connection-status onlinetext="x"></lt-connection-status>`,
    count: 1,
    mentions: ["Did you mean online-text"],
    fixPreferred: true,
  },
  {
    name: "a long name gets two characters of slack",
    html: `<p class="lt-eror-txt"></p>`,
    count: 1,
    mentions: ["Did you mean lt-error-text?"],
  },
  {
    name: "the length filter lets through exactly at the limit",
    html: `<a class="lt-lin"></a>`,
    count: 1,
    mentions: ["Did you mean lt-link?"],
  },
  {
    name: "at equal distance the one sharing the beginning wins",
    html: `<table class="lt-tabel"></table>`,
    count: 1,
    mentions: ["Did you mean lt-table?"],
  },
  {
    name: '"Remove" over several lines',
    html: `<lt-field\n  disabled="false"\n  id="x"><label>N <input></label></lt-field>`,
    count: 1,
    fixed: `<lt-field\n  id="x"><label>N <input></label></lt-field>`,
  },
  {
    name: "a fix on an unquoted class",
    html: `<p class=lt-buton></p>`,
    count: 1,
    fixed: `<p class=lt-button></p>`,
  },
  {
    name: "a fix on an unquoted value",
    html: `<button class=lt-button data-variant=ghots></button>`,
    count: 1,
    fixed: `<button class=lt-button data-variant=ghost></button>`,
  },
  {
    name: "two classes taking the same attribute give one finding",
    html: `<input class="lt-input lt-search" type="search" data-state="failed">`,
    count: 1,
  },
  {
    name: "Astro and Svelte: a value in braces is an expression",
    html: `<lt-popover placement={placement} open={isOpen}></lt-popover><lt-toast duration={ms}></lt-toast><button class="lt-button" data-variant={v}></button>`,
    count: 0,
  },
  {
    name: "Astro and Svelte: braces with quotes and nesting inside",
    html: `<input class="lt-input" data-state={error ? "invalid" : undefined}><lt-field class:list={["lt-card", { card }]}></lt-field>`,
    count: 0,
  },
  {
    name: "a brace inside a quote in the expression does not end it",
    html: `<lt-popover placement={a ? "}" : "x"} open></lt-popover>`,
    count: 0,
  },
  {
    name: "braces in braces, and the error after them still fails",
    html: `<lt-popover placement={c ? {a:1}.p : "top-start"} plasement="x"></lt-popover>`,
    count: 1,
    mentions: ['"plasement"'],
  },
  {
    name: "Svelte: a class with an expression in it is not checked, the others are",
    html: `<div class="lt-card lt-{b} lt-buton"></div>`,
    count: 1,
    mentions: ['"lt-buton"'],
  },
  {
    name: "a braced value followed by a real error",
    html: `<lt-popover open={isOpen} placemnet="top-start"></lt-popover>`,
    count: 1,
    mentions: ['"placemnet"'],
    covers: "placemnet",
  },
  {
    name: "an empty value is no value",
    html: `<button class="lt-button" data-variant=""></button>`,
    count: 0,
  },
  {
    name: "the same letters in a class are the safe fix",
    html: `<p class="lt-error_text"></p>`,
    count: 1,
    fixTitle: "Change to lt-error-text",
    fixPreferred: true,
  },
  {
    name: "the same unknown class many times is fast",
    html: Array.from(
      { length: 3000 },
      () => `<td class="lt-cell lt-celle">x</td>`,
    ).join("\n"),
    count: 6000,
    fasterThan: Array.from(
      { length: 3000 },
      (_, i) => `<td class="lt-cell lt-celle${i}">x</td>`,
    ).join("\n"),
  },
  {
    name: "the findings come in the order of the text",
    html: `<lt-popover placemnet="x"></lt-popover><button class="lt-buton"></button><lt-tull></lt-tull>`,
    count: 3,
    mentions: ["placemnet"],
  },
  {
    name: "several findings in one tag are reported separately",
    html: `<lt-popover placemnet="top-start" open="false"></lt-popover>`,
    count: 2,
  },
  {
    name: "a clean file",
    html: `<!doctype html><html><body>${FIELD_OK}<lt-popover placement="top-start" open></lt-popover></body></html>`,
    count: 0,
  },
]

// The wiring on a whole page, with `--rendered` or an address.
const LABELLED = `<label class="lt-label" for="email">Email</label><input class="lt-input" id="email" aria-describedby="email-help"><p class="lt-help-text" id="email-help">Help</p>`
cases.push(
  {
    name: "page: a clean field with label and help text",
    html: LABELLED,
    count: 0,
    page: true,
  },
  {
    name: "page: for points at an id that does not exist",
    html: `<label class="lt-label" for="e-mail">Email</label><input class="lt-input" id="email">`,
    count: 2,
    page: true,
    severity: "error",
    mentions: [
      "for=",
      '"e-mail"',
      "the label",
      "Write for on the label and id on the field",
      "lt.field({ id })",
    ],
    // The advice for a label, not the one for a text nothing points at.
    notMentions: ["aria-describedby on the field"],
    covers: "e-mail",
  },
  {
    name: "page: for points at a text, and the advice is the one for a label",
    html: `<label class="lt-label" for="a-help">A</label><input class="lt-input" id="a" aria-label="A" aria-describedby="a-help"><p class="lt-help-text" id="a-help">Help</p>`,
    count: 1,
    page: true,
    severity: "error",
    mentions: [
      "points at a <p>",
      "Write for on the label and id on the field",
      "lt.field({ id })",
    ],
    notMentions: ["help: true"],
  },
  {
    name: "page: one of several ids in aria-describedby does not exist",
    html: LABELLED.replace(
      'aria-describedby="email-help"',
      'aria-describedby="email-help email-error"',
    ),
    count: 1,
    page: true,
    severity: "error",
    // Not the advice for a label: the id is one a text should have.
    mentions: [
      '"email-error"',
      "The screen reader loses the description.",
      "Write that id on the text that describes this element, or take it out of aria-describedby.",
    ],
    notMentions: ["for on the label", "lt.field(", "describes the field"],
    covers: "email-error",
  },
  {
    name: "page: aria-describedby on something that is no field points at an id that does not exist",
    html: `<table class="lt-table" aria-describedby="note"><caption>Jobs</caption><tbody><tr><td>222-0479</td></tr></tbody></table>`,
    count: 1,
    page: true,
    severity: "error",
    rule: "id-not-found",
    mentions: [
      '"note"',
      "The screen reader loses the description.",
      "Write that id on the text that describes this element, or take it out of aria-describedby.",
    ],
    notMentions: ["for on the label", "lt.field(", "the field"],
  },
  {
    // lt.sessionTimeout() writes aria-describedby on the dialog since 0.52.0,
    // and a page from before has no description for it to point at.
    name: "page: a session timeout's dialog without its description is told to write the part",
    html: `<lt-session-timeout><dialog class="lt-session-timeout__dialog" role="alertdialog" aria-labelledby="session-title" aria-describedby="session-title-description"><h2 class="lt-session-timeout__title" id="session-title">Your session is ending</h2><form class="lt-session-timeout__actions" method="dialog"><button class="lt-button" value="extend">Stay connected</button></form></dialog></lt-session-timeout>`,
    count: 1,
    page: true,
    severity: "error",
    rule: "id-not-found",
    covers: "session-title-description",
    link: "https://lo-tek.sobernetics.no/components/session-timeout/",
    mentions: [
      '<span class="lt-session-timeout__description" id="session-title-description" hidden></span>',
      "session.description",
    ],
    notMentions: ["Write that id on the text that describes this element"],
  },
  {
    name: "page: aria-labelledby points at an id that does not exist",
    html: `<input class="lt-input" id="sok" aria-labelledby="sok-tittel">`,
    count: 1,
    page: true,
    mentions: [
      "aria-labelledby",
      "The screen reader loses the name.",
      "Write that id on the element that names this one, or take it out of aria-labelledby.",
    ],
    notMentions: ["for on the label", "lt.field("],
  },
  {
    name: "page: aria-controls gets no recipe about the field",
    html: `<button class="lt-button" aria-controls="menu">Menu</button>`,
    count: 1,
    page: true,
    mentions: ["aria-controls", '"menu"'],
    notMentions: ["lt.field(", "for on the label", "Write that id"],
  },
  {
    name: "page: popovertarget points at an id that does not exist",
    html: `<button class="lt-button" type="button" popovertarget="menu">Menu</button>`,
    count: 1,
    page: true,
    severity: "error",
    rule: "id-not-found",
    mentions: [
      'popovertarget="menu" points at the id "menu", which does not exist on the page. The browser then opens nothing when the button is pressed. Write that id on the panel.',
    ],
    notMentions: ["screen reader", "lt.field("],
  },
  /*
   * The browser reads popovertarget on a button and commandfor on a
   * <button>, and ignores them elsewhere: an id they name there is no
   * broken reference.
   */
  {
    name: "page: commandfor on a button points at an id that does not exist",
    html: `<button class="lt-button" type="button" commandfor="confirm" command="show-modal">Delete</button>`,
    count: 1,
    page: true,
    rule: "id-not-found",
    mentions: [
      'commandfor="confirm"',
      "Write that id on the element the command is for",
    ],
  },
  {
    name: "page: popovertarget and commandfor where the browser ignores them",
    html: `<a class="lt-link" href="/menu" popovertarget="menu">Menu</a><div commandfor="confirm">Delete</div><input type="button" commandfor="confirm" value="Delete">`,
    count: 0,
    page: true,
  },
  {
    name: "page: an empty for labels nothing",
    html: `<label class="lt-label" for="">Name <input class="lt-input" aria-label="Name"></label>`,
    count: 1,
    page: true,
    rule: "for-points-nowhere",
    mentions: ["for on the <label> is empty"],
  },
  {
    name: "page: for at an lt-field, which cannot have a label",
    html: `<label class="lt-label" for="f">Name</label><lt-field id="f"><label for="n">Name</label><input class="lt-input" id="n"></lt-field>`,
    count: 1,
    page: true,
    rule: "for-points-nowhere",
    mentions: ["points at a <lt-field>, which cannot have a label"],
  },
  {
    name: "page: a link in the error summary to an anchor with a name",
    html: `<lt-error-summary aria-labelledby="t"><h2 id="t">There is a problem</h2><ul><li><a href="#email">Enter an email</a></li></ul></lt-error-summary><a name="email"></a>`,
    count: 0,
    page: true,
  },
  /*
   * Hidden by a style attribute, in a closed popover or in a live region,
   * a text needs no wiring. hidden with a display from the style is shown.
   * The style is read as CSS reads it, not searched for words.
   */
  {
    name: "page: texts hidden by their style, in a closed popover and in live regions",
    html: `<p class="lt-help-text" style="DISPLAY: none !important">Help</p><p class="lt-help-text" style="visibility:hidden">Help</p><div popover><p class="lt-help-text">Help</p></div><div role="status"><p class="lt-help-text">Help</p></div><div aria-live="polite"><p class="lt-error-text">Wrong</p></div>`,
    count: 0,
    page: true,
  },
  {
    name: "page: a hidden text that its style shows, and display:none in a string",
    html: `<p class="lt-help-text" hidden style="display:block">Help</p><p class="lt-help-text" style="content:'display:none'">Help</p><div aria-live="assertive"><div aria-live="off"><p class="lt-error-text">Wrong</p></div></div>`,
    count: 3,
    page: true,
    rule: "text-not-wired",
  },
  /*
   * A custom data attribute can give text only to an element with nothing
   * in it, as data-i18n; beside an icon, as Bootstrap's data-bs-toggle, it
   * gives no name.
   */
  {
    name: "a data attribute beside an icon gives no name",
    html: `<button class="lt-button" data-bs-toggle="dropdown"><svg class="lt-icon" aria-hidden="true"></svg></button>`,
    count: 1,
    rule: "without-name",
  },
  {
    name: "a data attribute on an empty element can give its text",
    html: `<button class="lt-button" data-i18n="save"></button><button class="lt-button"><svg class="lt-icon" aria-hidden="true"></svg><span data-i18n="delete"></span></button>`,
    count: 0,
  },
  {
    name: "page: an empty text area and select need their label",
    html: `<textarea class="lt-textarea"></textarea><select class="lt-select"></select>`,
    count: 2,
    page: true,
    rule: "without-name",
  },
  {
    name: "page: a link with only an object is not named by its fallback",
    html: `<a class="lt-link" href="/map"><object data="map.svg">Map</object></a><a class="lt-link" href="/map"><object data="map.svg" title="Map"></object></a>`,
    count: 1,
    page: true,
    rule: "without-name",
  },
  {
    name: "a field in a foreignObject in a button",
    html: `<button class="lt-button"><svg><foreignObject><input aria-label="Name"></foreignObject></svg>Send</button>`,
    count: 1,
    rule: "invalid-nesting",
  },
  /*
   * `for` on an `<output>` names the fields its result is worked out from.
   * It is not a label, and the advice for one is not for it.
   */
  {
    name: "page: for on an output points at an id that does not exist",
    html: `<output for="a b">1</output>`,
    count: 2,
    page: true,
    severity: "error",
    rule: "id-not-found",
    mentions: [
      'for="a b" points at the id "a", which does not exist on the page. The <output> is then not tied to the field it shows the result of. Write that id on the field, or take it out of for.',
    ],
    notMentions: ["label", "lt.field(", "Lt.field(", "screen reader loses"],
  },
  {
    name: "page: for on an output at fields that are there is fine",
    html: `<input class="lt-input" id="a" aria-label="A"><input class="lt-input" id="b" aria-label="B"><output for="a b">1</output>`,
    count: 0,
    page: true,
  },
  /*
   * An id twice on a page: what points at it reaches the first. The message
   * says what on this page does, and links to the field only when what
   * points at it is the wiring of a field.
   */
  {
    name: "page: an id twice that aria-describedby points at",
    html: `${LABELLED}<p id="email-help">Again</p>`,
    count: 1,
    page: true,
    rule: "duplicate-id",
    mentions: [
      'id="email-help" appears more than once on the page. On this page, aria-describedby points at the first of them. Every id must be unique.',
    ],
    link: "https://lo-tek.sobernetics.no/components/field/",
  },
  {
    name: "page: an id twice that nothing points at",
    html: `<div id="dup"></div><span id="dup"></span>`,
    count: 1,
    page: true,
    severity: "error",
    rule: "duplicate-id",
    mentions: [
      'id="dup" appears more than once on the page. Anything that points at it reaches the first one. Every id must be unique.',
    ],
    notMentions: ["for and aria-describedby", "wiring", "points at the first"],
    link: "https://lo-tek.sobernetics.no/markup-and-behaviour/",
  },
  {
    name: "page: an id twice that aria-labelledby points at",
    html: `<h2 id="t">Jobs</h2><section aria-labelledby="t"><p>Open jobs.</p></section><h2 id="t">Again</h2>`,
    count: 1,
    page: true,
    rule: "duplicate-id",
    mentions: [
      'id="t" appears more than once on the page. On this page, aria-labelledby points at the first of them. Every id must be unique.',
    ],
    link: "https://lo-tek.sobernetics.no/markup-and-behaviour/",
  },
  {
    name: "page: an id twice that aria-controls and a link point at",
    html: `<button class="lt-button" aria-controls="menu">Menu</button><ul id="menu"><li>One</li></ul><a href="#menu">To the menu</a><div id="menu"></div>`,
    count: 1,
    page: true,
    rule: "duplicate-id",
    mentions: [
      'id="menu" appears more than once on the page. On this page, aria-controls and a link to "#menu" point at the first of them. Every id must be unique.',
    ],
    link: "https://lo-tek.sobernetics.no/markup-and-behaviour/",
  },
  {
    name: "page: an id twice that for, aria-describedby and a link point at",
    html: `<label class="lt-label" for="a">A</label><input class="lt-input" id="a" aria-describedby="a-help"><p class="lt-help-text" id="a-help">Help</p><a href="#a-help">The help</a><output for="a-help">1</output><span id="a-help"></span>`,
    count: 1,
    page: true,
    rule: "duplicate-id",
    mentions: [
      'id="a-help" appears more than once on the page. On this page, for, aria-describedby and a link to "#a-help" point at the first of them. Every id must be unique.',
    ],
    link: "https://lo-tek.sobernetics.no/components/field/",
  },
  {
    name: "page: an id twice in an SVG sprite that use points at is no link",
    html: `<svg aria-hidden="true"><symbol id="i"><path d="M0 0"/></symbol><symbol id="i"><path d="M1 1"/></symbol><use href="#i"/></svg>`,
    count: 1,
    page: true,
    rule: "duplicate-id",
    mentions: [
      'id="i" appears more than once on the page. Anything that points at it reaches the first one. Every id must be unique.',
    ],
    notMentions: ["a link"],
  },
  {
    name: "page: an id twice that an area of an image map points at",
    html: `<img src="map.png" alt="Map" usemap="#m"><map name="m"><area href="#zone" alt="Zone" shape="rect" coords="0,0,1,1"></map><div id="zone"></div><div id="zone"></div>`,
    count: 1,
    page: true,
    rule: "duplicate-id",
    mentions: [
      'id="zone" appears more than once on the page. On this page, a link to "#zone" points at the first of them. Every id must be unique.',
    ],
  },
  {
    name: "page: an id that appears twice",
    html: `${LABELLED}<p id="email">Again</p>`,
    count: 1,
    page: true,
    severity: "error",
    rule: "duplicate-id",
    mentions: [
      'id="email" appears more than once on the page. On this page, for points at the first of them. Every id must be unique.',
    ],
    notMentions: ["aria-describedby", "wiring"],
    link: "https://lo-tek.sobernetics.no/components/field/",
    covers: "email",
  },
  {
    name: "page: a LO-TEK field without a label",
    html: `<label class="lt-label">Handle</label><input class="lt-input" id="handle">`,
    count: 1,
    page: true,
    severity: "error",
    mentions: ["<input> has no label", "lt.field({ id })"],
    covers: "input",
  },
  {
    name: "page: a field with <label> around it has a label",
    html: `<label class="lt-label">Handle <input class="lt-input"></label>`,
    count: 0,
    page: true,
  },
  {
    name: "page: a field with aria-label has a label",
    html: `<input class="lt-input lt-search" type="search" aria-label="Search">`,
    count: 0,
    page: true,
  },
  {
    name: "page: a hidden field and a submit button need no label",
    html: `<input class="lt-input" type="hidden" name="t"><input class="lt-button" type="submit" value="Send">`,
    count: 0,
    page: true,
  },
  {
    name: "page: bare markup inside <lt-field> is correct",
    html: `<lt-field><label class="lt-label" for="handle">Handle</label><input class="lt-input" id="handle"><p class="lt-help-text">Help</p><p class="lt-error-text" hidden>Error</p></lt-field>`,
    count: 0,
    page: true,
  },
  {
    name: "page: an id pointing wrong inside <lt-field> is still reported, and the label is then not wired",
    html: `<lt-field><label class="lt-label" for="x">Handle</label><input class="lt-input" id="y"></lt-field>`,
    count: 2,
    page: true,
    mentions: ['"x"'],
  },
  /*
   * A text no field points at. The advice is for a text and its field, and
   * not the advice for a label. It says what is true for the text it is on:
   *
   *   - a text without an id is told to write one, and a text that has one
   *     is told where to write it;
   *   - the builder function is said to write the id and `aria-describedby`,
   *     and for an error text that is with `invalid`, since the builder
   *     hides an error text and leaves it out of `aria-describedby` until
   *     the field is invalid;
   *   - a warning is not an error on the field, and has an option of its
   *     own: `warning`, which names it whenever it is there and says nothing
   *     of the field being invalid. `<lt-field>` wires it the same way.
   */
  {
    name: "page: a help text without an id",
    html: `<label class="lt-label" for="a">A</label><input class="lt-input" id="a"><p class="lt-help-text">Text</p>`,
    count: 1,
    page: true,
    severity: "warning",
    rule: "text-not-wired",
    mentions: [
      "The help text is not wired to any field",
      "has no id",
      "Write an id on the text and the same id in aria-describedby on the field, or put the field and the text in <lt-field>, which wires them in the browser. If the code that renders the markup can call a builder function, lt.field({ id, help: true }) or Lt.field(id = ..., help = true) writes both the id and aria-describedby.",
      'If it belongs to no field, it is ordinary text: class="lt-paragraph" with data-variant="muted" and data-size="small", which has the same colour and is one size larger.',
    ],
    notMentions: [
      "for on the label",
      "error: true",
      "error = true",
      "does it",
      "describedBy",
      "Write that id",
    ],
  },
  /*
   * A help text with a variant is strong, green or amber, and the muted
   * paragraph has the colour of one without. The advice would change the
   * colour, so it is left out.
   */
  ...["strong", "success", "warning"].map((variant) => ({
    name: `page: a help text with data-variant="${variant}" is not told it has the muted paragraph's colour`,
    html: `<label class="lt-label" for="a">A</label><input class="lt-input" id="a"><p class="lt-help-text" data-variant="${variant}">Text</p>`,
    count: 1,
    page: true,
    severity: "warning" as const,
    rule: "text-not-wired",
    mentions: ["The help text is not wired to any field"],
    notMentions: ["lt-paragraph"],
  })),
  {
    name: "page: a help text with an id nothing points at",
    html: `<label class="lt-label" for="a">A</label><input class="lt-input" id="a"><p class="lt-help-text" id="a-text">Text</p>`,
    count: 1,
    page: true,
    severity: "warning",
    rule: "text-not-wired",
    mentions: [
      "The help text is not wired to any field",
      '"a-text"',
      "Write that id in aria-describedby on the field, or put the field and the text in <lt-field>, which wires them in the browser. If the code that renders the markup can call a builder function, lt.field({ id, help: true }) or Lt.field(id = ..., help = true) writes both the id and aria-describedby.",
    ],
    notMentions: [
      "for on the label",
      "error: true",
      "error = true",
      "does it",
      "describedBy",
      "Write an id on the text",
    ],
  },
  {
    name: "page: an error text without an id",
    html: `<label class="lt-label" for="a">A</label><input class="lt-input" id="a"><p class="lt-error-text">Text</p>`,
    count: 1,
    page: true,
    severity: "warning",
    rule: "text-not-wired",
    mentions: [
      "The error text is not wired to any field",
      "has no id",
      "Write an id on the text and the same id in aria-describedby on the field, or put the field and the text in <lt-field>, which wires them in the browser. If the code that renders the markup can call a builder function, lt.field({ id, error: true, invalid: true }) or Lt.field(id = ..., error = true, invalid = true) writes both the id and aria-describedby.",
    ],
    notMentions: [
      "for on the label",
      "help: true",
      "help = true",
      "does it",
      "describedBy",
      "lt.field({ id, error: true })",
      "Write that id",
      "lt-paragraph",
    ],
  },
  {
    name: "page: an error text with an id nothing points at",
    html: `<label class="lt-label" for="a">A</label><input class="lt-input" id="a"><p class="lt-error-text" id="a-text">Text</p>`,
    count: 1,
    page: true,
    severity: "warning",
    rule: "text-not-wired",
    mentions: [
      "The error text is not wired to any field",
      '"a-text"',
      "Write that id in aria-describedby on the field, or put the field and the text in <lt-field>, which wires them in the browser. If the code that renders the markup can call a builder function, lt.field({ id, error: true, invalid: true }) or Lt.field(id = ..., error = true, invalid = true) writes both the id and aria-describedby.",
    ],
    notMentions: [
      "for on the label",
      "help: true",
      "help = true",
      "does it",
      "describedBy",
      "lt.field({ id, error: true })",
      "Write an id on the text",
    ],
  },
  {
    name: "page: a warning without an id",
    html: `<label class="lt-label" for="a">A</label><input class="lt-input" id="a"><p class="lt-error-text" data-variant="warning">Text</p>`,
    count: 1,
    page: true,
    severity: "warning",
    rule: "text-not-wired",
    mentions: [
      "The error text is not wired to any field",
      "has no id",
      "Write an id on the text and the same id in aria-describedby on the field, or put the field and the text in <lt-field>, which wires them in the browser. If the code that renders the markup can call a builder function, lt.field({ id, warning: true }) or Lt.field(id = ..., warning = true) writes both the id and aria-describedby.",
    ],
    notMentions: [
      "for on the label",
      "describedBy",
      "error: true",
      "error = true",
      "invalid",
      "help: true",
      "does it",
      "Write that id",
    ],
  },
  {
    name: "page: a warning with an id nothing points at",
    html: `<label class="lt-label" for="a">A</label><input class="lt-input" id="a"><p class="lt-error-text" data-variant="warning" id="a-text">Text</p>`,
    count: 1,
    page: true,
    severity: "warning",
    rule: "text-not-wired",
    mentions: [
      "The error text is not wired to any field",
      '"a-text"',
      "Write that id in aria-describedby on the field, or put the field and the text in <lt-field>, which wires them in the browser. If the code that renders the markup can call a builder function, lt.field({ id, warning: true }) or Lt.field(id = ..., warning = true) writes both the id and aria-describedby.",
    ],
    notMentions: [
      "for on the label",
      "describedBy",
      "error: true",
      "error = true",
      "invalid",
      "help: true",
      "does it",
      "Write an id on the text",
    ],
  },
  /*
   * A text counts as wired when aria-describedby on a field names it: an
   * element a value is written in or chosen with, a button, or a group of
   * them. A table or a section that names it does not tie it to a field.
   */
  ...[
    [
      "a table",
      `<table class="lt-table" aria-describedby="note"><caption>Jobs</caption><tbody><tr><td>1</td></tr></tbody></table>`,
    ],
    ["a div", `<div aria-describedby="note">Jobs</div>`],
    [
      "an input of type hidden",
      `<input type="hidden" name="n" aria-describedby="note">`,
    ],
  ].map(
    ([what, html]): Case => ({
      name: `page: a help text only ${what} names is not wired`,
      html: `<p class="lt-help-text" id="note">Prices in EB.</p>${html}`,
      count: 1,
      page: true,
      rule: "text-not-wired",
      mentions: ['its id "note" is not in aria-describedby on any field'],
    }),
  ),
  ...[
    [
      "an input",
      `<input class="lt-input" aria-label="A" aria-describedby="note">`,
    ],
    [
      "a select",
      `<select aria-label="A" aria-describedby="note"><option>One</option></select>`,
    ],
    [
      "a textarea",
      `<textarea aria-label="A" aria-describedby="note"></textarea>`,
    ],
    [
      "a button",
      `<button class="lt-button" aria-describedby="note">Save</button>`,
    ],
    [
      "a fieldset",
      `<fieldset class="lt-fieldset" aria-describedby="note"><legend class="lt-legend">Delivery</legend></fieldset>`,
    ],
    ...[
      "combobox",
      "textbox",
      "searchbox",
      "spinbutton",
      "slider",
      "listbox",
      "radiogroup",
      "checkbox",
      "switch",
      "radio",
      "group",
    ].map((role) => [
      `an element with role="${role}"`,
      `<div role="${role}" aria-label="A" aria-describedby="note"></div>`,
    ]),
  ].map(
    ([what, html]): Case => ({
      name: `page: a help text ${what} names is wired`,
      html: `<p class="lt-help-text" id="note">Prices in EB.</p>${html}`,
      count: 0,
      page: true,
      rule: "text-not-wired",
    }),
  ),
  // What else is a field: a widget a value is written in, or one pressed.
  ...[
    [
      "a div with role=button",
      `<div role="button" tabindex="0" aria-describedby="note">Save</div>`,
    ],
    [
      "a contenteditable div",
      `<div contenteditable aria-label="A" aria-describedby="note"></div>`,
    ],
    [
      'a div with contenteditable="true"',
      `<div contenteditable="true" aria-label="A" aria-describedby="note"></div>`,
    ],
    [
      "a menu item with a check",
      `<div role="menuitemcheckbox" aria-checked="false" aria-describedby="note">Bold</div>`,
    ],
    [
      "a menu item with a radio",
      `<div role="menuitemradio" aria-checked="false" aria-describedby="note">Large</div>`,
    ],
  ].map(
    ([what, html]): Case => ({
      name: `page: a help text ${what} names is wired`,
      html: `<p class="lt-help-text" id="note">Prices in EB.</p>${html}`,
      count: 0,
      page: true,
    }),
  ),
  ...[
    [
      "a form",
      `<form aria-describedby="note"><input class="lt-input" aria-label="A"></form>`,
    ],
    [
      'a div with contenteditable="false"',
      `<div contenteditable="false" aria-describedby="note">Jobs</div>`,
    ],
  ].map(
    ([what, html]): Case => ({
      name: `page: a help text only ${what} names is not wired`,
      html: `<p class="lt-help-text" id="note">Prices in EB.</p>${html}`,
      count: 1,
      page: true,
      rule: "text-not-wired",
      mentions: ['its id "note" is not in aria-describedby on any field'],
    }),
  ),
  /*
   * An error text with no text is not shown as one: `<lt-field>` passes
   * over it, and so does the check. A help text with no text is still a
   * help text nothing names.
   */
  ...[
    ["an error text", `<p class="lt-error-text"></p>`],
    ["an error text of blanks", `<p class="lt-error-text">  \n </p>`],
    ["a warning", `<p class="lt-error-text" data-variant="warning"></p>`],
    // Blanks written as character references are blanks too.
    ...["&nbsp;", "&#160;", "&#x20;", "&#32;", "&nbsp; &#xA0;"].map((blank) => [
      `an error text of ${blank}`,
      `<p class="lt-error-text">${blank}</p>`,
    ]),
    [
      "an error text of a literal no-break space",
      `<p class="lt-error-text">\u00a0</p>`,
    ],
  ].map(
    ([what, html]): Case => ({
      name: `page: ${what} without text is not reported`,
      html: `<label class="lt-label" for="a">A</label><input class="lt-input" id="a">${html}`,
      count: 0,
      page: true,
    }),
  ),
  {
    name: "page: an error text of &amp; alone is text, and still reported",
    html: `<label class="lt-label" for="a">A</label><input class="lt-input" id="a"><p class="lt-error-text">&amp;</p>`,
    count: 1,
    page: true,
    rule: "text-not-wired",
    mentions: ["The error text is not wired"],
  },
  {
    // The owner's choice (2026-12-29), as for an error text: <lt-field> does
    // not wire an empty help text either.
    name: "page: a help text without text is not reported",
    html: `<label class="lt-label" for="a">A</label><input class="lt-input" id="a"><p class="lt-help-text"></p>`,
    count: 0,
    page: true,
  },
  {
    name: "page: a help text with text is reported",
    html: `<label class="lt-label" for="a">A</label><input class="lt-input" id="a"><p class="lt-help-text">Help</p>`,
    count: 1,
    page: true,
    rule: "text-not-wired",
    mentions: ["The help text is not wired"],
  },
  /*
   * A text in a <fieldset> may be about one field in it or about the whole
   * group, and the markup cannot tell which. Such a text gets the advice
   * for a field, as every text does, and one sentence more: where the id
   * goes when it is about the whole group. An element whose first known
   * role is group or radiogroup is a group too, and its sentence names the
   * role. Outside any group the sentence is not there.
   */
  {
    name: "page: the flat fieldset with a label, a field and a text for each of two fields gets the advice for a field, and for the group",
    html: `<fieldset class="lt-fieldset"><legend class="lt-legend">Crew</legend><label for="a">Runner</label><input id="a" name="a"><p class="lt-help-text" id="h">The one who carries it.</p><label for="b">Fixer</label><input id="b" name="b"><p class="lt-help-text">The one who pays.</p></fieldset>`,
    count: 2,
    page: true,
    severity: "warning",
    rule: "text-not-wired",
    mentions: [
      'The help text is not wired to any field: its id "h" is not in aria-describedby on any field. A screen reader does not announce it together with the field. Write that id in aria-describedby on the field, or put the field and the text in <lt-field>, which wires them in the browser. If the code that renders the markup can call a builder function, lt.field({ id, help: true }) or Lt.field(id = ..., help = true) writes both the id and aria-describedby. If it is about the whole group, aria-describedby on the <fieldset> is where the id goes.',
    ],
    link: "https://lo-tek.sobernetics.no/components/field/",
  },
  {
    name: "page: an error text beside two radio buttons in a div in a fieldset gets the advice for a field, and for the group",
    html: `<fieldset class="lt-fieldset"><legend class="lt-legend">Delivery</legend><div><label><input type="radio" name="d"> Drone</label><label><input type="radio" name="d"> Van</label><p class="lt-error-text">Choose one.</p></div></fieldset>`,
    count: 1,
    page: true,
    severity: "warning",
    rule: "text-not-wired",
    mentions: [
      "The error text is not wired to any field: it has no id, so no aria-describedby can point at it. A screen reader does not announce it together with the field. Write an id on the text and the same id in aria-describedby on the field, or put the field and the text in <lt-field>, which wires them in the browser. If the code that renders the markup can call a builder function, lt.field({ id, error: true, invalid: true }) or Lt.field(id = ..., error = true, invalid = true) writes both the id and aria-describedby. If it is about the whole group, aria-describedby on the <fieldset> is where the id goes.",
    ],
    link: "https://lo-tek.sobernetics.no/components/field/",
  },
  {
    name: "page: a help text in a fieldset with no field at all gets the advice for a field, and for the group",
    html: `<fieldset class="lt-fieldset"><legend class="lt-legend">Delivery</legend><p class="lt-help-text">Choose how it comes.</p></fieldset>`,
    count: 1,
    page: true,
    severity: "warning",
    rule: "text-not-wired",
    mentions: [
      "The help text is not wired to any field: it has no id, so no aria-describedby can point at it. A screen reader does not announce it together with the field. Write an id on the text and the same id in aria-describedby on the field, or put the field and the text in <lt-field>, which wires them in the browser. If the code that renders the markup can call a builder function, lt.field({ id, help: true }) or Lt.field(id = ..., help = true) writes both the id and aria-describedby. If it is about the whole group, aria-describedby on the <fieldset> is where the id goes.",
    ],
    link: "https://lo-tek.sobernetics.no/components/field/",
  },
  {
    name: "page: a help text beside a field and a Clear button in a div in a fieldset gets the advice for a field, and for the group",
    html: `<fieldset class="lt-fieldset"><legend class="lt-legend">Who</legend><div><label for="q">Name</label><input id="q"><button type="button">Clear</button><p class="lt-help-text" id="h">Full name.</p></div></fieldset>`,
    count: 1,
    page: true,
    severity: "warning",
    rule: "text-not-wired",
    mentions: [
      'The help text is not wired to any field: its id "h" is not in aria-describedby on any field. A screen reader does not announce it together with the field. Write that id in aria-describedby on the field, or put the field and the text in <lt-field>, which wires them in the browser. If the code that renders the markup can call a builder function, lt.field({ id, help: true }) or Lt.field(id = ..., help = true) writes both the id and aria-describedby. If it is about the whole group, aria-describedby on the <fieldset> is where the id goes.',
    ],
    link: "https://lo-tek.sobernetics.no/components/field/",
  },
  {
    name: "page: a warning in a fieldset gets the advice for a field, and for the group",
    html: `<fieldset class="lt-fieldset"><legend class="lt-legend">Budget</legend><label for="b">Budget</label><input id="b" name="b"><p class="lt-error-text" data-variant="warning">More than the crew has taken before.</p></fieldset>`,
    count: 1,
    page: true,
    severity: "warning",
    rule: "text-not-wired",
    mentions: [
      "The error text is not wired to any field: it has no id, so no aria-describedby can point at it. A screen reader does not announce it together with the field. Write an id on the text and the same id in aria-describedby on the field, or put the field and the text in <lt-field>, which wires them in the browser. If the code that renders the markup can call a builder function, lt.field({ id, warning: true }) or Lt.field(id = ..., warning = true) writes both the id and aria-describedby. If it is about the whole group, aria-describedby on the <fieldset> is where the id goes.",
    ],
    link: "https://lo-tek.sobernetics.no/components/field/",
  },
  {
    name: "page: a help text in the first legend of a fieldset is part of the group's name, and not reported",
    html: `<fieldset class="lt-fieldset"><legend class="lt-legend">Contact <span class="lt-help-text">Pick one</span></legend><label><input type="radio" name="c"> Mail</label></fieldset>`,
    count: 0,
    page: true,
  },
  {
    name: "page: a help text in a label is reported once, as in the label, and not as not wired",
    html: `<label class="lt-label" for="x">Name <span class="lt-help-text">As in your passport</span></label><input class="lt-input" id="x">`,
    count: 1,
    page: true,
    rule: "text-in-label",
    mentions: ["The help text is inside <label>"],
  },
  {
    name: "page: a help text in a div with role radiogroup gets the advice for a field, and for the group by its role",
    html: `<div role="radiogroup" aria-label="Contact"><label><input type="radio" name="c"> Mail</label><label><input type="radio" name="c"> Phone</label><p class="lt-help-text">Pick one</p></div>`,
    count: 1,
    page: true,
    severity: "warning",
    rule: "text-not-wired",
    mentions: [
      'The help text is not wired to any field: it has no id, so no aria-describedby can point at it. A screen reader does not announce it together with the field. Write an id on the text and the same id in aria-describedby on the field, or put the field and the text in <lt-field>, which wires them in the browser. If the code that renders the markup can call a builder function, lt.field({ id, help: true }) or Lt.field(id = ..., help = true) writes both the id and aria-describedby. If it is about the whole group, aria-describedby on the element with role="radiogroup" is where the id goes.',
    ],
    link: "https://lo-tek.sobernetics.no/components/field/",
  },
  {
    name: "page: a help text whose parent holds one control, a button, gets the advice for the button and not lt-field",
    html: `<div><button type="button">Send</button><p class="lt-help-text">We answer within a day.</p></div>`,
    count: 1,
    page: true,
    severity: "warning",
    rule: "text-not-wired",
    mentions: ["aria-describedby", "<button>"],
    notMentions: ["<lt-field>", "lt.field("],
  },
  {
    name: "page: a help text beside a field and a submit button in a form, with no fieldset, gets the advice for a field alone",
    html: `<form><label for="a">A</label><input id="a"><p class="lt-help-text" id="h">Help.</p><button>Go</button></form>`,
    count: 1,
    page: true,
    rule: "text-not-wired",
    mentions: [
      'The help text is not wired to any field: its id "h" is not in aria-describedby on any field. A screen reader does not announce it together with the field. Write that id in aria-describedby on the field, or put the field and the text in <lt-field>, which wires them in the browser. If the code that renders the markup can call a builder function, lt.field({ id, help: true }) or Lt.field(id = ..., help = true) writes both the id and aria-describedby.',
    ],
    notMentions: ["the whole group", "<fieldset>"],
    link: "https://lo-tek.sobernetics.no/components/field/",
  },
  {
    name: "page: a text after a fieldset, not in it, gets the advice for a field alone",
    html: `<fieldset class="lt-fieldset"><legend class="lt-legend">Delivery</legend><label><input type="checkbox" name="d"> By drone</label></fieldset><p class="lt-error-text">Choose how it comes.</p>`,
    count: 1,
    page: true,
    rule: "text-not-wired",
    mentions: [
      "The error text is not wired to any field: it has no id, so no aria-describedby can point at it. A screen reader does not announce it together with the field. Write an id on the text and the same id in aria-describedby on the field, or put the field and the text in <lt-field>, which wires them in the browser. If the code that renders the markup can call a builder function, lt.field({ id, error: true, invalid: true }) or Lt.field(id = ..., error = true, invalid = true) writes both the id and aria-describedby.",
    ],
    notMentions: ["the whole group", "<fieldset>"],
    link: "https://lo-tek.sobernetics.no/components/field/",
  },
  {
    name: "page: an error text the fieldset names is wired",
    html: `<fieldset class="lt-fieldset" aria-describedby="delivery-error"><legend class="lt-legend">Delivery</legend><label><input type="checkbox" name="d"> By drone</label><p class="lt-error-text" id="delivery-error">Choose how it comes.</p></fieldset>`,
    count: 0,
    page: true,
  },
  {
    name: "page: a text in an lt-field in a fieldset is the component's to wire",
    html: `<fieldset class="lt-fieldset"><legend class="lt-legend">Address</legend><lt-field><label for="g">Street</label><input id="g" name="g"><p class="lt-help-text">With the number</p><p class="lt-error-text">Enter the street.</p></lt-field></fieldset>`,
    count: 0,
    page: true,
  },
  {
    name: "page: two thousand texts nothing points at, beside their fields in a table, are checked in time",
    html: `<table><tbody>${Array.from(
      { length: 2000 },
      (_, n) =>
        `<tr><td><input aria-label="Row ${n}" name="r${n}"><p class="lt-help-text">Note ${n}</p></td></tr>`,
    ).join("")}</tbody></table>`,
    count: 2000,
    page: true,
    rule: "text-not-wired",
    maxMs: 1000,
  },
  {
    name: "page: a hidden error text needs no wiring",
    html: `<label class="lt-label" for="a">A</label><input class="lt-input" id="a"><p class="lt-error-text" id="a-error" hidden>Error</p>`,
    count: 0,
    page: true,
  },
  {
    name: "page: an id in a comment does not count",
    html: `<!-- <p id="help"></p> --><label class="lt-label" for="help">A</label><input class="lt-input" id="a">`,
    count: 2,
    page: true,
    mentions: ['"help"'],
  },
  {
    name: "page: a label without for inside <lt-suggestion> is reported, since the template must write it",
    html: `<lt-suggestion><label class="lt-label">Target</label><input class="lt-input" type="text"><ul class="lt-suggestion__list"></ul></lt-suggestion>`,
    count: 1,
    page: true,
    mentions: ["The label is not wired"],
  },
  {
    name: "page: a help text inside <lt-suggestion> must be wired",
    html: `<lt-suggestion><label class="lt-label" for="k">Target</label><input class="lt-input" type="text" id="k"><p class="lt-help-text">Help</p><ul class="lt-suggestion__list"></ul></lt-suggestion>`,
    count: 1,
    page: true,
    mentions: ["The help text"],
  },
  {
    name: "page: ids in a shadow root have their own scope",
    html: `${LABELLED}<div><template shadowrootmode="open"><label class="lt-label" for="email">Email</label><input class="lt-input" id="email"></template></div>`,
    count: 0,
    page: true,
  },
  {
    name: "page: markup in an attribute value is text, not elements",
    html: `${LABELLED}<button class="lt-button" data-code='<lt-modal open><input class="lt-input" id="email">'>Copy</button>`,
    count: 0,
    page: true,
  },
  {
    name: "page: a value ending in = does not swallow the rest of the page",
    html: `<img src="data:image/png;base64,iVBORw0KGgo=" alt="">${LABELLED}`,
    count: 0,
    page: true,
  },
  {
    name: "page: a field after a value ending in = is still checked",
    html: `<a href="/s" title="1+1=">x</a><input class="lt-input" id="q">`,
    count: 1,
    page: true,
    mentions: ["<input> has no label"],
  },
  {
    name: "page: for pointing at a <div>",
    html: `<label class="lt-label" for="box">Handle</label><div id="box"></div><input class="lt-input" aria-label="Handle">`,
    count: 1,
    page: true,
    severity: "error",
    mentions: ["<div>", "cannot have a label"],
    covers: "box",
  },
  {
    name: "page: a link in the error summary to a field that does not exist",
    html: `${LABELLED}<lt-error-summary><h2 id="errors-title">Fix the errors</h2><ul><li><a href="#e-mail">Email</a></li></ul></lt-error-summary>`,
    count: 1,
    page: true,
    severity: "error",
    mentions: ["error summary", '"#e-mail"'],
    covers: "e-mail",
  },
  {
    name: "page: a link in the error summary to a field that exists",
    html: `${LABELLED}<lt-error-summary><h2 id="errors-title">Fix the errors</h2><ul><li><a href="#email">Email</a></li></ul></lt-error-summary>`,
    count: 0,
    page: true,
  },
  {
    name: "page: a help text in a hidden parent or closed dialog",
    html: `<div hidden><p class="lt-help-text">A</p></div><dialog><p class="lt-error-text">B</p></dialog>`,
    count: 0,
    page: true,
  },
  {
    name: "page: a help text in an open dialog is checked",
    html: `<dialog open><p class="lt-help-text">A</p></dialog>`,
    count: 1,
    page: true,
    mentions: ["The help text"],
  },
  {
    name: "page: a help text that is a status region needs no wiring",
    html: `<p class="lt-help-text" role="status"></p><p class="lt-error-text" aria-live="assertive"></p>`,
    count: 0,
    page: true,
  },
  {
    name: "page: entities are decoded before the ids are compared",
    html: `<label class="lt-label" for="c&#46;d">C</label><input class="lt-input" id="c.d">`,
    count: 0,
    page: true,
  },
  {
    name: "page: markup in a <textarea> is text",
    html: `${LABELLED}<label class="lt-label" for="t">T</label><textarea class="lt-textarea" id="t"><input class="lt-input" id="email"></textarea>`,
    count: 0,
    page: true,
  },
  {
    name: "page: a <textarea> in an attribute value does not swallow the page",
    html: `<button class="lt-button" data-code="<textarea>">Copy</button><label class="lt-label" for="gone">X</label><label class="lt-label" for="t">T</label><textarea class="lt-textarea" id="t"></textarea>`,
    count: 1,
    page: true,
    mentions: ['"gone"'],
  },
  {
    name: "page: a <template> in an attribute value does not swallow the page",
    html: `<button class="lt-button" data-code='<template>'>Copy</button><label class="lt-label" for="gone">X</label><p>text</p><template></template>`,
    count: 1,
    page: true,
    mentions: ['"gone"'],
  },
  {
    name: "page: a comment in an attribute value does not swallow the page",
    html: `<button class="lt-button" data-code="<!--">Copy</button><label class="lt-label" for="gone">X</label><!-- end -->`,
    count: 1,
    page: true,
    mentions: ['"gone"'],
  },
  {
    name: "page: a numeric entity outside Unicode does not crash",
    html: `<p id="a&#99999999;">A</p><p id="b&#x110000;">B</p>`,
    count: 0,
    page: true,
  },
  {
    // Both are U+FFFD in the browser, so they are one id twice.
    name: "page: two numbers outside Unicode are the same id",
    html: `<p id="&#99999999;">A</p><p id="&#x110000;">B</p>`,
    count: 1,
    page: true,
    mentions: ["appears more than once"],
  },
  {
    name: "page: a percent-encoded link in the error summary",
    html: `<label class="lt-label" for="café">F</label><input class="lt-input" id="café"><lt-error-summary><h2 id="errors-title">Error</h2><ul><li><a href="#caf%C3%A9">Date</a></li></ul></lt-error-summary>`,
    count: 0,
    page: true,
  },
  {
    name: "page: an id that is part of another id counts on its own",
    html: `${LABELLED.replace('aria-describedby="email-help"', 'aria-describedby="email-help email"')}`,
    count: 0,
    page: true,
  },
  {
    name: "page: the finding points at the id that is missing",
    html: `<input class="lt-input" aria-label="A" aria-describedby="x-help x"><p id="x-help">H</p>`,
    count: 1,
    page: true,
    covers: "x",
    // The second `x` in the value, not the first letter of `x-help`.
    coversAt: '<input class="lt-input" aria-label="A" aria-describedby="x-help '
      .length,
  },
  {
    name: "page: <label/> opens an element in HTML",
    html: `<label class="lt-label"/>Handle <input class="lt-input"></label>`,
    count: 0,
    page: true,
  },
  {
    name: "page: a trailing / in an unquoted value belongs to the value",
    html: `<label class="lt-label" for=a/>A</label><input class="lt-input" id="a/">`,
    count: 0,
    page: true,
  },
  {
    name: "template: markup in an attribute value is read as before without --rendered",
    html: `<button class="lt-button" data-code="<lt-modal>">Copy</button>`,
    count: 1,
    mentions: ["lt-modal"],
  },
  {
    name: "template: an id pointing out of the file is not reported without --rendered",
    html: `<label class="lt-label" for="e-mail">Email</label><input class="lt-input" id="email">`,
    count: 0,
  },
)

// The snippets from the component pages must be clean, also as whole pages:
// they must work when pasted in, wiring included.
/**
 * The snippet as it stands in the document after the user has typed the ids:
 * the tab stops are empty (`check-vocabulary.ts` requires it), so `$1`
 * becomes `id-1` everywhere it stands, as VS Code mirrors it. The escaping is
 * removed last.
 */
function withoutTabStops(body: string[]): string {
  return body
    .join("\n")
    .replace(/(?<!\\)\$(\d+)\b/g, (_, n: string) => `id-${n}`)
    .replace(/\\\$/g, "$")
    .replace(/\\\\/g, "\\")
}

for (const [tag, snippet] of Object.entries(snippets()))
  for (const page of [false, true])
    cases.push({
      name: `the snippet for <${tag}>${page ? " as a whole page" : ""}`,
      html: withoutTabStops(snippet.body),
      count: 0,
      page,
    })

const started = performance.now()

// The wiring the template must write itself, so the field works without
// JavaScript and survives an update from the server (plan v6, PR 3).
const TABS = (
  list: string,
  panels = `<section class="lt-tabs__panel" id="claim"><h2>Claim</h2></section><section class="lt-tabs__panel" id="attachments"><h2>Attachments</h2></section>`,
) => `<lt-tabs>${list}${panels}</lt-tabs>`
const LIST = `<ul class="lt-tabs__list" aria-label="Case sections"><li><a href="#claim">Claim</a></li><li><a href="#attachments">Attachments</a></li></ul>`
cases.push(
  {
    name: "a label without for next to a field without an id",
    html: `<lt-field><label class="lt-label">Target</label><input class="lt-input" name="target"></lt-field>`,
    count: 1,
    mentions: ["The label is not wired to <input>", "for on the label"],
    severity: "warning",
    covers: "input",
    fixTitle: 'Give the field the id "target"',
    fixed: `<lt-field><label for="target" class="lt-label">Target</label><input id="target" class="lt-input" name="target"></lt-field>`,
    fixPreferred: true,
  },
  {
    name: "a label pointing at a different id than the field's",
    html: `<lt-field><label class="lt-label" for="other">Target</label><input class="lt-input" id="target" name="target"></lt-field>`,
    count: 1,
    mentions: ["The label is not wired"],
    noFix: true,
  },
  {
    name: "a name that cannot become an id gives no fix",
    html: `<lt-field><label class="lt-label">Email</label><input class="lt-input" name="items[0].email"></lt-field>`,
    count: 1,
    noFix: true,
  },
  {
    name: "a name that is already an id on the page gives no fix",
    html: `<p id="target"></p><lt-field><label class="lt-label">Target</label><input class="lt-input" name="target"></lt-field>`,
    count: 1,
    noFix: true,
  },
  {
    name: "a field with for and id is wired",
    html: `<lt-field><label class="lt-label" for="target">Target</label><input class="lt-input" id="target" name="target"></lt-field>`,
    count: 0,
  },
  {
    name: "a label around the field is wired",
    html: `<lt-field><label class="lt-label">Target <input class="lt-input" name="target"></label></lt-field>`,
    count: 0,
  },
  {
    name: "a field with aria-label needs no wiring",
    html: `<lt-field><label class="lt-label">Search</label><input class="lt-input" name="q" aria-label="Search the claim"></lt-field>`,
    count: 0,
  },
  {
    name: "a bound id is up to the server",
    html: `<lt-field><label class="lt-label" :for="id">Target</label><input class="lt-input" :id="id" name="target"></lt-field>`,
    count: 0,
  },
  {
    name: "an id with template syntax is up to the server",
    html: `<lt-field><label class="lt-label" for="{{ .Id }}">Target</label><input class="lt-input" id="{{ .Id }}" name="target"></lt-field>`,
    count: 0,
  },
  {
    name: "a field's label further in than label.css reaches, without lt-label",
    html: `<lt-field><div><label for="target">Target</label></div><input class="lt-input" id="target" name="target"></lt-field>`,
    count: 1,
    rule: "label-without-class",
    severity: "warning",
    covers: "label",
    mentions: ['class="lt-label"'],
  },
  {
    name: "a disabled field whose control the template does not disable",
    html: `<lt-field disabled><label class="lt-label" for="target">Target</label><input class="lt-input" id="target" name="target"></lt-field>`,
    count: 1,
    rule: "disabled-not-on-control",
    severity: "warning",
    covers: "lt-field",
    coversAt: 1,
    mentions: ["disabled"],
  },
  {
    name: "a disabled field whose control the template disables",
    html: `<lt-field disabled><label class="lt-label" for="target">Target</label><input class="lt-input" id="target" name="target" disabled></lt-field>`,
    count: 0,
  },
  {
    name: "asp-for gives an id in Razor",
    html: `<lt-field><label class="lt-label" asp-for="Target">Target</label><input class="lt-input" asp-for="Target"></lt-field>`,
    count: 0,
  },
  {
    name: "the suggestion field with a label without for",
    html: `<lt-suggestion><label class="lt-label">Breaker</label><input class="lt-input" id="breaker" name="breaker"><ul class="lt-suggestion__list"><li>Crowbar</li></ul><span class="lt-sr-only" role="status"></span></lt-suggestion>`,
    count: 1,
    mentions: ["The label is not wired"],
    noFix: true,
  },
  {
    name: "the suggestion field with no label at all",
    html: `<lt-suggestion><input class="lt-input" name="breaker"><ul class="lt-suggestion__list"><li>Crowbar</li></ul><span class="lt-sr-only" role="status"></span></lt-suggestion>`,
    count: 1,
    mentions: ["no label wired to it"],
    noFix: true,
  },
  {
    name: "the suggestion field whose label for is in a template a framework renders",
    html: `<template x-if="a"><label class="lt-label" for="breaker">Breaker</label></template><lt-suggestion><input class="lt-input" id="breaker" name="breaker"><ul class="lt-suggestion__list"><li>Crowbar</li></ul><span class="lt-sr-only" role="status"></span></lt-suggestion>`,
    count: 0,
  },
  {
    name: "a panel in the popover without an id",
    html: `<lt-popover><button class="lt-button" type="button">Menu</button><div class="lt-popover" popover>Contents</div></lt-popover>`,
    count: 1,
    mentions: ['"panel" without an id', "aria-controls", "never creates one"],
    covers: "div",
    noFix: true,
  },
  {
    name: "a panel with an id",
    html: `<lt-popover><button class="lt-button" type="button" popovertarget="menu">Menu</button><div class="lt-popover" popover id="menu">Contents</div></lt-popover>`,
    count: 0,
  },
  {
    name: "a panel with a bound id",
    html: `<lt-popover><button class="lt-button" type="button">Menu</button><div class="lt-popover" popover :id="id">Contents</div></lt-popover>`,
    count: 0,
  },
  {
    name: "a tab pointing at a panel that does not exist",
    html: TABS(
      LIST,
      `<section class="lt-tabs__panel" id="claim"><h2>Claim</h2></section>`,
    ),
    count: 1,
    mentions: ["#attachments", "no element has that id"],
    covers: "a",
  },
  {
    name: "a term with its glossary entry",
    html: `<p><lt-term><a class="lt-term" href="#term-signal" aria-expanded="false">signals</a></lt-term></p><dl><div class="lt-term__entry" id="term-signal"><dt>Signal</dt><dd>A value.</dd></div></dl>`,
    count: 0,
    page: true,
  },
  {
    name: "a term written by hand without aria-expanded, on a page",
    html: `<p><lt-term><a class="lt-term" href="#term-signal" aria-details="term-signal">signals</a></lt-term></p><dl><div class="lt-term__entry" id="term-signal"><dt>Signal</dt><dd>A value.</dd></div></dl>`,
    count: 1,
    page: true,
    rule: "term-without-expanded",
    severity: "warning",
    link: "https://lo-tek.sobernetics.no/components/term/",
    mentions: ['aria-expanded="false"', "lt.term()", "Safari", "VoiceOver"],
    covers: "a",
    fixed: `<p><lt-term><a aria-expanded="false" class="lt-term" href="#term-signal" aria-details="term-signal">signals</a></lt-term></p><dl><div class="lt-term__entry" id="term-signal"><dt>Signal</dt><dd>A value.</dd></div></dl>`,
    fixPreferred: true,
  },
  {
    name: "a term written by hand without aria-expanded, in a template",
    html: `<p><lt-term><a href="#term-signal">signals</a></lt-term></p>`,
    count: 1,
    rule: "term-without-expanded",
    severity: "warning",
    fixed: `<p><lt-term><a aria-expanded="false" href="#term-signal">signals</a></lt-term></p>`,
  },
  {
    name: "a term whose aria-expanded the template binds",
    html: `<p><lt-term><a href="#term-signal" th:aria-expanded="\${open}">a</a></lt-term><lt-term><a href="#term-signal" :aria-expanded="open">b</a></lt-term><lt-term><a href="#term-signal" [attr.aria-expanded]="open">c</a></lt-term><lt-term><a href="#term-signal" data-attr:aria-expanded="$open">d</a></lt-term><lt-term><a href="#term-signal" aria-expanded="@open">e</a></lt-term><lt-term><a href="#term-signal" aria-expanded="{{ .Open }}">f</a></lt-term><lt-term><a {...signal.word}>g</a></lt-term><lt-term><a href="#term-signal" data-th-aria-expanded="\${open}">h</a></lt-term><lt-term><a href="#term-signal" data-th-attr="aria-expanded=\${open}">i</a></lt-term><lt-term><a href="#term-signal" data-attr-aria-expanded="$open">j</a></lt-term></p>`,
    count: 0,
  },
  {
    name: "a link with lt-term outside <lt-term> expands nothing",
    html: `<p><a class="lt-term" href="#term-signal">signals</a></p>`,
    count: 0,
  },
  {
    name: "a term pointing at an id the page does not have",
    html: `<p><lt-term><a class="lt-term" href="#term-signal">signals</a></lt-term></p><dl><div id="term-patch"><dt>Patch</dt><dd>Markup.</dd></div></dl>`,
    count: 1,
    page: true,
    mentions: ["#term-signal", "no element has that id", "plain link"],
    covers: "a",
  },
  {
    name: "a term pointing at the <dt> rather than the entry",
    html: `<p><lt-term><a class="lt-term" href="#term-signal">signals</a></lt-term></p><dl><div><dt id="term-signal">Signal</dt><dd>A value.</dd></div></dl>`,
    count: 1,
    page: true,
    mentions: ["which is <dt>", "put the id on the <div>"],
    covers: "a",
  },
  {
    name: "a term pointing at a <div> outside a <dl>",
    html: `<p><lt-term><a href="#term-signal">signals</a></lt-term></p><div id="term-signal"><dt>Signal</dt><dd>A value.</dd></div>`,
    count: 1,
    page: true,
    mentions: ["which is <div>", "not a glossary entry"],
  },
  {
    name: "a term pointing at an entry without a <dd>",
    html: `<p><lt-term><a href="#term-signal">signals</a></lt-term></p><dl><div id="term-signal"><dt>Signal</dt></div></dl>`,
    count: 1,
    page: true,
    mentions: ["not a glossary entry"],
  },
  {
    name: "a term in a template, where the glossary can be in another file",
    html: `<p><lt-term><a class="lt-term" href="#term-signal" aria-expanded="false">signals</a></lt-term></p>`,
    count: 0,
  },
  {
    name: "a term with template syntax in href is up to the server",
    html: `<p><lt-term><a class="lt-term" href="#{{ .Term }}">signals</a></lt-term></p>`,
    count: 0,
    page: true,
  },
  {
    name: "a panel outside the tab list counts",
    html: `${TABS(LIST, `<section class="lt-tabs__panel" id="claim"><h2>Claim</h2></section>`)}<section class="lt-tabs__panel" id="attachments" hidden><h2>Attachments</h2></section>`,
    count: 0,
  },
  {
    name: "a link with template syntax in href is up to the server",
    html: TABS(
      `<ul class="lt-tabs__list" aria-label="Parts"><li><a href="#{{ .Id }}">Claim</a></li></ul>`,
      `<section class="lt-tabs__panel" id="{{ .Id }}"></section>`,
    ),
    count: 0,
  },
  {
    name: "a button with role=tab in the tab list",
    html: TABS(
      `<ul class="lt-tabs__list" aria-label="Case sections"><li><a href="#claim">Claim</a></li><li><button type="button" role="tab">Attachments</button></li></ul>`,
    ),
    count: 1,
    mentions: ['role="tab" is on <button>', "The tabs are links"],
    covers: "button",
  },
  {
    name: "a link with role=tab is a tab",
    html: TABS(
      `<ul class="lt-tabs__list" aria-label="Case sections" role="tablist"><li role="presentation"><a href="#claim" role="tab">Claim</a></li><li role="presentation"><a href="#attachments" role="tab">Attachments</a></li></ul>`,
    ),
    count: 0,
  },
  {
    name: "a tab list without a name",
    html: TABS(
      `<ul class="lt-tabs__list"><li><a href="#claim">Claim</a></li><li><a href="#attachments">Attachments</a></li></ul>`,
    ),
    count: 1,
    mentions: ["tab list without a name", '"tab list"'],
    covers: "ul",
    fixTitle: "Give the tab list a name with aria-label",
    fixed: TABS(
      `<ul aria-label="Case sections" class="lt-tabs__list"><li><a href="#claim">Claim</a></li><li><a href="#attachments">Attachments</a></li></ul>`,
    ),
  },
  {
    name: "a tab list with aria-labelledby",
    html: `<h2 id="parts">Parts of the claim</h2>${TABS(`<ul class="lt-tabs__list" aria-labelledby="parts"><li><a href="#claim">Claim</a></li><li><a href="#attachments">Attachments</a></li></ul>`)}`,
    count: 0,
  },
  {
    name: "a tab list with a bound aria-label",
    html: TABS(
      `<ul class="lt-tabs__list" :aria-label="handle"><li><a href="#claim">Claim</a></li><li><a href="#attachments">Attachments</a></li></ul>`,
    ),
    count: 0,
  },
  {
    name: "the help text inside the label",
    html: `<lt-field><label class="lt-label" for="email">Email <span class="lt-help-text">We never send adverts.</span></label><input class="lt-input" id="email" name="email"></lt-field>`,
    count: 1,
    mentions: ["The help text is inside <label>", "part of the field's name"],
    covers: "span",
  },
  {
    name: "the error text inside the label",
    html: `<lt-field><label class="lt-label" for="email">Email <span class="lt-error-text">Enter an email address.</span></label><input class="lt-input" id="email" name="email"></lt-field>`,
    count: 1,
    mentions: ["The error text is inside <label>"],
  },
  {
    name: "the help text next to the label",
    html: `<lt-field><label class="lt-label" for="email">Email</label><input class="lt-input" id="email" name="email"><p class="lt-help-text">We never send adverts.</p></lt-field>`,
    count: 0,
  },
  {
    name: "options with data-value without a value field",
    html: `<lt-suggestion><label class="lt-label" for="k">Target</label><input class="lt-input" id="k" name="k"><ul class="lt-suggestion__list"><li data-value="4601">Crowbar</li></ul><span class="lt-sr-only" role="status"></span></lt-suggestion>`,
    count: 1,
    mentions: ["data-value, but no .lt-suggestion__value"],
    covers: "li",
  },
  {
    name: "a value field without options with data-value",
    html: `<lt-suggestion><label class="lt-label" for="k">Target</label><input class="lt-input" id="k" name="k"><input type="hidden" class="lt-suggestion__value" name="number"><ul class="lt-suggestion__list"><li>Crowbar</li></ul><span class="lt-sr-only" role="status"></span></lt-suggestion>`,
    count: 1,
    mentions: ["no options with data-value"],
    covers: "input",
  },
  {
    name: "data-value and a value field together",
    html: `<lt-suggestion><label class="lt-label" for="k">Target</label><input class="lt-input" id="k" name="k"><input type="hidden" class="lt-suggestion__value" name="number"><ul class="lt-suggestion__list"><li data-value="4601">Crowbar</li></ul><span class="lt-sr-only" role="status"></span></lt-suggestion>`,
    count: 0,
  },
  {
    name: "an empty list the server fills later",
    html: `<lt-suggestion><label class="lt-label" for="k">Target</label><input class="lt-input" id="k" name="k"><input type="hidden" class="lt-suggestion__value" name="number"><ul class="lt-suggestion__list"></ul><span class="lt-sr-only" role="status"></span></lt-suggestion>`,
    count: 0,
  },
  {
    name: "a hidden error text next to aria-invalid",
    html: `<lt-field><label class="lt-label" for="budget">Budget</label><input class="lt-input" id="budget" name="budget" aria-invalid="true"><p class="lt-error-text" hidden>Enter the budget in EB.</p></lt-field>`,
    count: 1,
    mentions: ["The error text has hidden", 'aria-invalid="true"'],
    covers: "p",
  },
  {
    name: "a hidden error text on a valid field",
    html: `<lt-field><label class="lt-label" for="budget">Budget</label><input class="lt-input" id="budget" name="budget"><p class="lt-error-text" hidden>Enter the budget in EB.</p></lt-field>`,
    count: 0,
  },
  {
    name: "an error text Datastar hides is up to the server",
    html: `<lt-field><label class="lt-label" for="budget">Budget</label><input class="lt-input" id="budget" name="budget" aria-invalid="true"><p class="lt-error-text" data-attr:hidden="!$failed">Enter the budget in EB.</p></lt-field>`,
    count: 0,
  },
  {
    name: "invalid on lt-field, as it used to be written",
    html: `<lt-field invalid><label class="lt-label" for="budget">Budget</label><input class="lt-input" id="budget" name="budget"></lt-field>`,
    count: 1,
    mentions: ["invalid has been removed from <lt-field>", "aria-invalid"],
    covers: "invalid",
    fixTitle: "Remove invalid",
    fixed: `<lt-field><label class="lt-label" for="budget">Budget</label><input class="lt-input" id="budget" name="budget"></lt-field>`,
  },
  {
    name: "required-marker on lt-field, as it used to be written",
    html: `<lt-field required-marker="*"><label class="lt-label" for="budget">Budget</label><input class="lt-input" id="budget" name="budget"></lt-field>`,
    count: 1,
    mentions: ["data-required"],
    fixed: `<lt-field><label class="lt-label" for="budget">Budget</label><input class="lt-input" id="budget" name="budget"></lt-field>`,
  },
  {
    name: "an id the component made itself, copied into the template",
    html: `<lt-field><label class="lt-label" for="e">Email</label><input class="lt-input" id="e" name="email"><p class="lt-help-text" id="lt-field-help-a1b2c3d">Help</p></lt-field>`,
    count: 1,
    mentions: ["copied from DevTools"],
    covers: "lt-field-help-a1b2c3d",
  },
  {
    name: "an id from createFieldId, copied into the template",
    html: `<lt-field><label class="lt-label" for="lt-field-3-k2x9qa">Email</label><input class="lt-input" id="lt-field-3-k2x9qa" name="email"></lt-field>`,
    count: 1,
    mentions: ["copied from DevTools"],
  },
  {
    name: "the same id on a rendered page is correct",
    html: `<lt-field><label class="lt-label" for="e">Email</label><input class="lt-input" id="e" name="email" aria-describedby="lt-field-help-a1b2c3d"><p class="lt-help-text" id="lt-field-help-a1b2c3d">Help</p></lt-field>`,
    count: 0,
    page: true,
  },
  {
    name: "a custom id starting with lt-",
    html: `<lt-field><label class="lt-label" for="e">Email</label><input class="lt-input" id="e" name="email"><p class="lt-help-text" id="lt-field-help">Help</p></lt-field>`,
    count: 0,
  },
  {
    name: "an encoded fragment finds its panel, as in the browser",
    html: TABS(
      `<ul class="lt-tabs__list" aria-label="Parts"><li><a href="#caf%C3%A9">Claim</a></li></ul>`,
      `<section class="lt-tabs__panel" id="café"></section>`,
    ),
    count: 0,
  },
  {
    name: "invalid bound in Datastar, as the old recipe wrote it",
    html: `<lt-field data-attr:invalid="$failed"><label class="lt-label" for="e">Email</label><input class="lt-input" id="e"></lt-field>`,
    count: 1,
    mentions: ["invalid has been removed from <lt-field>"],
    fixTitle: "Remove data-attr:invalid",
    fixed: `<lt-field><label class="lt-label" for="e">Email</label><input class="lt-input" id="e"></lt-field>`,
  },
  {
    name: "invalid bound in Vue",
    html: `<lt-field :invalid="failed"><label class="lt-label" for="e">Email</label><input class="lt-input" id="e"></lt-field>`,
    count: 1,
    mentions: ["invalid has been removed from <lt-field>"],
  },
  {
    name: "the ids the suggestion field makes itself, copied into the template",
    html: `<lt-suggestion><label class="lt-label" for="k">Target</label><input class="lt-input" id="k"><ul class="lt-suggestion__list" id="lt-suggestion-list-a1b2c3d" aria-labelledby="lt-suggestion-label-z8y7x6w"><li id="lt-suggestion-option-q9w8e7r">Crowbar</li></ul><span id="lt-suggestion-label-z8y7x6w"></span></lt-suggestion>`,
    count: 3,
    mentions: ["copied from DevTools"],
  },
  {
    name: "a bound for on the label is up to the server",
    html: `<lt-suggestion><label class="lt-label" :for="'k'">Target</label><input class="lt-input" id="k"><ul class="lt-suggestion__list"><li>Crowbar</li></ul></lt-suggestion>`,
    count: 0,
  },
  {
    name: "[attr.id] and [attr.for] in Angular are up to the server",
    html: `<lt-field><label class="lt-label" [attr.for]="id">Target</label><input class="lt-input" [attr.id]="id" name="target"></lt-field>`,
    count: 0,
  },
  {
    name: "the message about a panel without an id is plain text",
    html: `<lt-popover><button class="lt-button" type="button">Menu</button><div class="lt-popover" popover>Contents</div></lt-popover>`,
    count: 1,
    notMentions: ["`"],
  },
  {
    // The label's text from the template once silenced the field, and the
    // label is no more wired on the page than without the loop (blind
    // tester, 2026-12-18).
    name: "a host in a loop in the template is judged on what it writes out",
    html: `{{ range .Fields }}<lt-field><label class="lt-label">{{ .Handle }}</label><input class="lt-input" name="{{ .Handle }}"></lt-field>{{ end }}`,
    count: 1,
    rule: "control-without-wiring",
  },
  {
    name: "a host in a loop with ids from the template is up to the server",
    html: `{{ range .Fields }}<lt-field><label class="lt-label" for="{{ .Handle }}">{{ .Handle }}</label><input class="lt-input" id="{{ .Handle }}" name="{{ .Handle }}"></lt-field>{{ end }}`,
    count: 0,
  },
  {
    // `v-if` decides whether the label is there, and when it is, it is not
    // wired to the field (the owner, 2026-12-29).
    name: "a label with v-if is judged as it is written",
    html: `<lt-field><label class="lt-label" v-if="show">Target</label><input class="lt-input" name="target"></lt-field>`,
    count: 1,
    rule: "control-without-wiring",
  },
  {
    name: "a label with v-if wired to the field",
    html: `<lt-field><label class="lt-label" v-if="show" for="t">Target</label><input class="lt-input" id="t" name="target"></lt-field>`,
    count: 0,
  },
  {
    // The component warns "found no <label>"; a placeholder gives a name,
    // but no label (blind tester, 2026-12-18).
    name: "a field with a placeholder and no label on a page",
    html: `<lt-field><input class="lt-input" name="client" placeholder="Client"></lt-field>`,
    page: true,
    count: 1,
    rule: "field-without-label",
    mentions: ["found no <label>"],
  },
  {
    name: "a field with no label in a form in a template",
    html: `<form><lt-field><input class="lt-input" name="client"></lt-field></form>`,
    count: 1,
    rule: "field-without-label",
  },
  {
    name: "a field alone in a template can get its label from another file",
    html: `<lt-field><input class="lt-input" name="client"></lt-field>`,
    count: 0,
  },
  {
    name: "a field whose id a label in another file can point at",
    html: `<form><lt-field><input class="lt-input" id="client" name="client"></lt-field></form>`,
    count: 0,
  },
  {
    name: "tabs without a tab list",
    html: `<lt-tabs><section class="lt-tabs__panel" id="brief">The brief</section></lt-tabs>`,
    count: 1,
    rule: "tabs-without-tabs",
    mentions: ["found no tabs"],
  },
  {
    name: "tabs whose links the template writes",
    html: `<lt-tabs><ul class="lt-tabs__list" aria-label="Case"><li th:each="t : \${tabs}"><a th:href="'#' + \${t.id}" th:text="\${t.name}">Tab</a></li></ul><section class="lt-tabs__panel" th:each="t : \${tabs}" th:id="\${t.id}">P</section></lt-tabs>`,
    count: 0,
  },
  {
    name: "a label round its field with for at another id",
    html: `<lt-field><label class="lt-label" for="client-name">Client <input class="lt-input" id="client"></label></lt-field>`,
    count: 1,
    rule: "control-without-wiring",
    mentions: ["wraps the field", "for wins"],
  },
  {
    name: "a label for the id asp-for does not write",
    html: `<lt-field><label class="lt-label" for="Address.Street">Street</label><input class="lt-input" asp-for="Address.Street" /></lt-field>`,
    count: 1,
    rule: "control-without-wiring",
    mentions: ['id="Address_Street"'],
  },
  {
    name: "a label for the id th:field writes on a checkbox",
    html: `<lt-field><label class="lt-label" for="newsletter1">News</label><input class="lt-checkbox" type="checkbox" th:field="*{newsletter}"></lt-field>`,
    count: 0,
  },
  {
    name: "an id written in a loop",
    html: `{{range .Items}}<lt-field><label class="lt-label" for="qty">Qty</label><input class="lt-input" id="qty"></lt-field>{{end}}`,
    count: 1,
    rule: "duplicate-id",
    mentions: ["in a loop"],
  },
  {
    name: "an id in a condition in a loop can be written once",
    html: `{{range .Fields}}{{if eq .Name "qty"}}<lt-field><label class="lt-label" for="qty">Qty</label><input class="lt-input" id="qty"></lt-field>{{end}}{{end}}`,
    count: 0,
  },
  {
    name: "a condition round a help text does not hide a label with the wrong for",
    html: `<lt-field><label class="lt-label" for="a">N</label><input class="lt-input" id="b"><p class="lt-help-text" th:if="\${hint}">Hint</p></lt-field>`,
    count: 1,
    rule: "control-without-wiring",
  },
  {
    name: "the else of a loop is written once",
    html: `<ul>{{range .Items}}<li>{{.}}</li>{{else}}<li><input class="lt-input" aria-label="Item" id="first-item"></li>{{end}}</ul>`,
    count: 0,
  },
  {
    name: "a mock-up th:remove takes away is not a second error text",
    html: `<lt-field><label class="lt-label" for="a">N</label><input class="lt-input" id="a"><p class="lt-error-text" th:errors="*{a}">E</p><p class="lt-error-text" th:remove="all">Mock</p></lt-field>`,
    count: 0,
  },
  {
    name: "an error text in a condition in a branch is on the page with the branch",
    html: `<lt-field><label class="lt-label" for="a">N</label><input class="lt-input" id="a">{{if .A}}<p class="lt-error-text">One</p>{{if .B}}<p class="lt-error-text">Two</p>{{end}}{{end}}</lt-field>`,
    count: 1,
    rule: "part-repeated",
  },
  {
    name: "a label whose asp-for is another field's",
    html: `<lt-field><label class="lt-label" asp-for="Name">Name</label><input class="lt-input" asp-for="Email" /></lt-field>`,
    count: 1,
    rule: "control-without-wiring",
  },
  {
    name: "a tag from a library can give the label",
    html: `<form><lt-field><form:label path="email">Email</form:label><input class="lt-input"></lt-field></form>`,
    count: 0,
  },
  {
    // Only Razor and Svelte read an expression inside a value. A text
    // without a file name, as here, can be either, and is left to the
    // template; a page, Vue, Astro and JSX are not
    // (core/tests/what_a_template_writes.rs).
    name: "without a file name, an @ inside a value can be Razor's, a class in it is not checked, the others are",
    html: `<div class="lt-card lt-@x lt-buton"></div>`,
    count: 1,
    mentions: ['"lt-buton"'],
  },
  {
    name: "without a file name, a tab link to #{tab} can be Svelte's, and points at a panel the template names",
    html: `<lt-tabs><ul class="lt-tabs__list" aria-label="Parts"><li><a href="#{tab}">Tab</a></li></ul><section id="a" class="lt-tabs__panel">A</section></lt-tabs>`,
    count: 0,
  },
  {
    name: "on a page, a tab link to #@Model.Tab is text, and no panel has it",
    html: `<!doctype html><html lang="en"><head><title>T</title></head><body><main><lt-tabs><ul class="lt-tabs__list" aria-label="Parts"><li><a href="#@Model.Tab">Tab</a></li></ul><section id="a" class="lt-tabs__panel">A</section></lt-tabs></main></body></html>`,
    page: true,
    count: 1,
    rule: "tab-link-without-panel",
  },
  {
    name: "without a file name, a tab link to #@Model.Tab can be Razor's, and points at a panel the template names",
    html: `<lt-tabs><ul class="lt-tabs__list" aria-label="Parts"><li><a href="#@Model.Tab">Tab</a></li></ul><section id="a" class="lt-tabs__panel">A</section></lt-tabs>`,
    count: 0,
  },
  {
    name: "a tab link to an e-mail address is no expression of Razor's",
    html: `<lt-tabs><ul class="lt-tabs__list" aria-label="Parts"><li><a href="#b@c">Tab</a></li></ul><section id="a" class="lt-tabs__panel">A</section></lt-tabs>`,
    count: 1,
    rule: "tab-link-without-panel",
  },
  {
    name: "an include in a list item of the tab list can be the tab",
    html: `<lt-tabs><ul class="lt-tabs__list" aria-label="Parts">{% for t in tabs %}<li>{% include "tab.html" %}</li>{% endfor %}</ul><section id="a" class="lt-tabs__panel">A</section></lt-tabs>`,
    count: 0,
  },
  {
    name: "htmx loading the tab list can give the tabs",
    html: `<lt-tabs><ul class="lt-tabs__list" aria-label="Parts"><li hx-get="/tabs" hx-trigger="load" hx-swap="outerHTML"></li></ul><section id="a" class="lt-tabs__panel">A</section></lt-tabs>`,
    count: 0,
  },
  {
    name: "a tab list with only a text in it has no tabs",
    html: `<lt-tabs><ul class="lt-tabs__list" aria-label="Parts"><li>Parts</li></ul><section id="a" class="lt-tabs__panel">A</section></lt-tabs>`,
    count: 1,
    rule: "tabs-without-tabs",
  },
  {
    name: "a label in an <ng-container> is directly in the field, as label.css styles it",
    html: `<lt-field><ng-container *ngIf="showLabel"><label for="name">Name</label></ng-container><input id="name" class="lt-input"></lt-field>`,
    count: 0,
  },
  {
    name: "a label in a <div> is further in than label.css styles",
    html: `<lt-field><div><label for="name">Name</label></div><input id="name" class="lt-input"></lt-field>`,
    count: 1,
    rule: "label-without-class",
  },
  {
    name: "a label the template writes in a paragraph cannot reach a control without an id",
    html: `<div><lt-field><p>{{ form.email.label_tag }}</p><input class="lt-input" name="email"></lt-field></div>`,
    count: 1,
    rule: "control-without-wiring",
    mentions: ["has no id"],
  },
)

for (const c of cases) {
  const fail = (message: string) => findings.push(`${c.name}: ${message}`)
  let found: Finding[]
  const before = performance.now()
  try {
    found = c.page ? core.diagnosePage(c.html) : core.diagnoseMarkup(c.html)
  } catch (error) {
    fail(`threw: ${error instanceof Error ? error.message : String(error)}`)
    continue
  }
  // The time limit is a local guard for the cache, not a claim about a
  // shared CI machine: there the wall clock can go red with nothing wrong.
  // A busy machine at home can do the same to one run, so a run over the
  // limit is taken twice more and the fastest counts: load only adds time.
  let took = performance.now() - before
  if (c.maxMs && !process.env.CI) {
    for (let again = 0; again < 2 && took > c.maxMs; again++) {
      const start = performance.now()
      if (c.page) core.diagnosePage(c.html)
      else core.diagnoseMarkup(c.html)
      took = Math.min(took, performance.now() - start)
    }
    if (took > c.maxMs)
      fail(`took ${Math.round(took)} ms, and must take less than ${c.maxMs}`)
  }
  if (c.fasterThan) {
    const fastest = (html: string) =>
      Math.min(
        ...[1, 2, 3].map(() => {
          const start = performance.now()
          core.diagnoseMarkup(html)
          return performance.now() - start
        }),
      )
    const [own, other] = [fastest(c.html), fastest(c.fasterThan)]
    if (own * 2 > other)
      fail(
        `took ${Math.round(own)} ms, and must take less than half of the ${Math.round(other)} ms the page with nothing to remember takes`,
      )
  }
  if (found.length !== c.count) {
    fail(
      `expected ${c.count} findings, got ${found.length}: ${found.map((f) => f.message).join(" | ") || "none"}`,
    )
    continue
  }
  if (!found.length) continue
  const first = found[0]
  for (const m of c.mentions ?? [])
    if (!first.message.includes(m))
      fail(`the message does not mention "${m}": ${first.message}`)
  for (const m of c.notMentions ?? [])
    if (first.message.includes(m))
      fail(`the message mentions "${m}": ${first.message}`)
  if (c.rule && first.rule !== c.rule)
    fail(`expected the rule ${c.rule}, got ${first.rule}`)
  if (c.link && first.link !== c.link)
    fail(`expected the link ${c.link}, got ${first.link}`)
  if (c.severity && first.severity !== c.severity)
    fail(`expected ${c.severity}, got ${first.severity}`)
  if (c.covers) {
    const covered = c.html.slice(first.start, first.end)
    if (covered !== c.covers)
      fail(`the finding covers "${covered}", not "${c.covers}"`)
  }
  if (c.coversAt !== undefined && first.start !== c.coversAt)
    fail(`the finding starts at ${first.start}, not at ${c.coversAt}`)
  if (!first.link.startsWith("https://lo-tek.sobernetics.no/"))
    fail(`the link does not point at the documentation: ${first.link}`)
  if (c.noFix && first.fix)
    fail(
      `the finding has a fix, "${first.fix.edits.map((e) => e.text).join('", "')}", and should not have one`,
    )
  if (c.fixed !== undefined || c.fixTitle || c.fixPreferred !== undefined) {
    if (!first.fix) fail("the finding has no fix")
    else {
      // From the end, so the positions in the first edits hold.
      const applied = [...first.fix.edits]
        .sort((a, b) => b.start - a.start)
        .reduce(
          (text, e) => text.slice(0, e.start) + e.text + text.slice(e.end),
          c.html,
        )
      if (c.fixed !== undefined && applied !== c.fixed)
        fail(`the fix gave "${applied}", not "${c.fixed}"`)
      if (c.fixTitle && first.fix.title !== c.fixTitle)
        fail(`the fix is called "${first.fix.title}", not "${c.fixTitle}"`)
      const preferred = first.fix.preferred ?? false
      if (c.fixPreferred !== undefined && preferred !== c.fixPreferred)
        fail(
          `the fix is ${preferred ? "" : "not "}preferred, and should ${c.fixPreferred ? "" : "not "}have been`,
        )
    }
  }
}

/*
 * The pages are the witness for `tags`. Every HTML block on every page,
 * the examples and the tabs, must be clean of class-on-wrong-tag, and of the
 * attributes that do nothing, and every
 * class must have tags and appear on a page: a row nobody shows is a
 * promise nothing holds it to. The four classes a component writes itself
 * are held to the component instead, in its browser test.
 */
const WRITTEN_BY_THE_COMPONENT = new Set([
  "lt-toast__message",
  "lt-toast__close",
  "lt-toast__status",
  "lt-connection-status__bar",
])
const pages = (
  JSON.parse(readFileSync(RECIPES, "utf8")) as { pages: RecipePage[] }
).pages
const markupOn = (page: RecipePage) => [
  ...page.examples.map((e) => e.code),
  ...allBlocks(page, "html"),
]
const ON_THE_PAGES = [
  "class-on-wrong-tag",
  "unread-attribute",
  "removed-attribute",
  "duplicate-attribute",
  "tag-in-tag",
]
const wrongTags = () =>
  pages.flatMap((page) =>
    markupOn(page).flatMap((html) =>
      core
        .diagnoseMarkup(html)
        .filter((f) => ON_THE_PAGES.includes(f.rule))
        .map((f) => `${page.path}: ${f.message}`),
    ),
  )
findings.push(...wrongTags())
const shown = new Set(
  pages
    .flatMap(markupOn)
    .flatMap((html) => [...html.matchAll(/\bclass="([^"]*)"/g)])
    .flatMap((m) => m[1].split(/\s+/)),
)
for (const [name, info] of Object.entries(classes)) {
  if (!info.tags?.length)
    findings.push(`${name} has no tags in scripts/metadata/`)
  else if (!shown.has(name) && !WRITTEN_BY_THE_COMPONENT.has(name))
    findings.push(
      `${name} appears on no page, so nothing holds its tags to the markup`,
    )
}
// The guard itself: with lt-button allowed only on <div>, the button page
// must give findings.
{
  const manifest = JSON.parse(
    readFileSync(
      new URL("../../interfaces/manifest/manifest.json", import.meta.url),
      "utf8",
    ),
  )
  const real = JSON.stringify(manifest)
  manifest.classes["lt-button"].tags = [{ tag: "div" }]
  core.loadManifest(JSON.stringify(manifest))
  if (wrongTags().length === 0)
    findings.push(
      "with lt-button allowed only on <div>, no page gave class-on-wrong-tag, so the witness sees nothing",
    )
  core.loadManifest(real)
}

// A local guard, like the limit on each case: not a claim about a shared CI
// machine.
const elapsed = performance.now() - started
if (elapsed > 2000 && !process.env.CI)
  findings.push(
    `all the cases took ${Math.round(elapsed)} ms, and must take less than 2000`,
  )

if (findings.length) {
  console.error(
    `The diagnostics fail on ${findings.length} points:\n  ${findings.join("\n  ")}`,
  )
  process.exit(1)
}
console.log(
  `The diagnostics pass ${cases.length} cases, ${Object.keys(all).length} elements and ${Object.keys(classes).length} classes.`,
)
