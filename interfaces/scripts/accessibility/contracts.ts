/**
 * The accessibility contracts, one per component: what a screen reader must
 * be given when someone uses the recipe from the component's page. See
 * `contract.ts` for the shape and the rule that the expected values come from
 * the component's promise and the specifications, never from a browser.
 */
import { DEFAULT_TEXTS } from "../../src/components/default-texts"
import type { Contract, Step } from "./contract"
import type { Engine } from "./platform"

/**
 * Why a field without its label still has a name to `lotek check`: the
 * placeholder, HTML-AAM 4.1.1, step 4, as Chromium and Firefox give it.
 * Safari keeps the placeholder in AXPlaceholderValue and leaves AXTitle
 * empty (seen in 27.2, 2026-11-16), so there the name is empty.
 */
const PLACEHOLDER_IS_THE_NAME =
  "the placeholder is the name (HTML-AAM 4.1.1, step 4), and only Safari leaves it out of AXTitle"

const dialog: Contract = {
  component: "dialog",
  steps: [
    {
      name: "focus-opener",
      do: [{ focus: "#open-confirm" }],
      focus: { role: "button", name: "Cancel the job" },
    },
    {
      // HTML: showModal() runs the dialog focusing steps, so the first
      // focusable element gets focus, and the dialog is modal.
      name: "open",
      do: [{ press: "Enter" }],
      focus: { role: "button", name: "Keep the job" },
      within: {
        role: "dialog",
        name: "Cancel job 222-0481?",
        states: ["modal"],
      },
    },
    {
      // HTML: closing a modal dialog returns focus to the element that had it
      // when it was opened.
      name: "close",
      do: [{ press: "Escape" }],
      focus: { role: "button", name: "Cancel the job" },
    },
  ],
  mutations: [
    {
      name: "the dialog without a name",
      replace: [' aria-labelledby="confirm-title"', ""],
      failsAt: "open",
      lotekCheck: "without-name",
    },
    {
      name: "focus sent away after the close",
      replace: [
        "dialog.showModal()",
        'dialog.showModal(); dialog.addEventListener("close", () => requestAnimationFrame(() => document.activeElement.blur()), { once: true })',
      ],
      failsAt: "close",
    },
  ],
}

const field: Contract = {
  component: "field",
  steps: [
    {
      // AccName: the label's `::after` content is part of the name, so the
      // required marker " *" is read with it.
      name: "focus-field",
      do: [{ focus: "#codename" }],
      focus: {
        role: "textbox",
        name: "Codename *",
        states: ["required"],
        notStates: ["invalid"],
      },
    },
    {
      // The recipe shows the error text and keeps focus in the field; the
      // component wires the text as the description and sets aria-invalid.
      name: "submit-empty",
      do: [{ press: "Enter" }],
      focus: {
        role: "textbox",
        name: "Codename *",
        description: "Enter a codename.",
        states: ["required", "invalid"],
      },
      // The focus stays in the field, so only these events tell the screen
      // reader that the submit failed and why.
      changes: { states: ["invalid"], description: true },
    },
  ],
  mutations: [
    {
      // Not `for`: the component writes it when the field has an id and the
      // label does not wrap it. The text is the name, so that is the mutation.
      name: "the label without its text",
      replace: [">Codename</label>", "></label>"],
      failsAt: "focus-field",
      lotekCheck: "without-name",
    },
    {
      name: "the error text never shown",
      replace: ["error.hidden = !empty", "error.hidden = true"],
      failsAt: "submit-empty",
    },
  ],
}

const suggestion: Contract = {
  component: "suggestion",
  steps: [
    {
      name: "focus-field",
      do: [{ focus: "#breaker" }],
      focus: { role: "combobox", name: "Breaker" },
    },
    {
      // The count is announced when the list changes, and only when the
      // number does: "C" leaves one match, and "r" and "o" leave it at one.
      name: "type",
      do: [{ type: "Cro" }],
      focus: { role: "combobox", name: "Breaker", states: ["expanded"] },
      announce: { politeness: "polite", text: DEFAULT_TEXTS.suggestionOne },
    },
    {
      // aria-activedescendant: the option is focused for the screen reader
      // while DOM focus stays in the field.
      name: "arrow-to-option",
      do: [{ press: "ArrowDown" }],
      focus: { role: "option", name: "Crowbar", states: ["selected"] },
      within: { role: "listbox", name: "Breaker" },
      quiet: true,
    },
    {
      name: "choose",
      do: [{ press: "Enter" }],
      focus: { role: "combobox", name: "Breaker", notStates: ["expanded"] },
    },
  ],
  mutations: [
    {
      name: "no status element for the count",
      replace: ['<span class="lt-sr-only" role="status"></span>', ""],
      failsAt: "type",
    },
    {
      name: "the label without its text",
      replace: [">Breaker</label>", "></label>"],
      failsAt: "focus-field",
      lotekCheck: "without-name",
    },
  ],
}

const tabs: Contract = {
  component: "tabs",
  steps: [
    {
      // The component makes the links tabs and selects the first.
      name: "focus-first-tab",
      do: [{ focus: 'a[href="#claim"]' }],
      focus: { role: "tab", name: "Claim", states: ["selected"] },
      within: { role: "tablist", name: "Parts of the claim" },
    },
    {
      name: "arrow-to-second-tab",
      do: [{ press: "ArrowRight" }],
      focus: { role: "tab", name: "Attachments", states: ["selected"] },
      within: { role: "tablist", name: "Parts of the claim" },
    },
    {
      // Tab goes into the selected panel, which has its name from the heading
      // when the heading says the same as the tab.
      name: "into-the-panel",
      do: [{ press: "Tab" }],
      focus: { role: "tabpanel", name: "Attachments" },
    },
  ],
  mutations: [
    {
      name: "the tab list without a name",
      replace: [' aria-label="Parts of the claim"', ""],
      failsAt: "focus-first-tab",
      lotekCheck: "without-name",
    },
    {
      name: "the component not registered",
      replace: ["defineLt()\n", "\n"],
      failsAt: "focus-first-tab",
    },
  ],
}

/*
 * The panel has the tab's name (B5, B6, D7). The component names the panel
 * from its heading when the heading's name is the same as the tab's, and
 * from the tab otherwise, so it has to compute both names the way a browser
 * does. Each variant replaces the second tab's content, its panel's heading
 * and what stands outside, and requires the tab and the panel to have the
 * same name in the browser's own tree. These moved here from
 * lt-tabs-requirements.browser.test.ts, which computed the names with axe's
 * copy of AccName.
 */
const TAB_NAMES: {
  what: string
  link: string
  heading: string
  outside?: string
  name: string
}[] = [
  {
    what: "text",
    link: "Attachments",
    heading: "<h2>Attachments</h2>",
    name: "Attachments",
  },
  {
    what: "without a heading",
    link: "Attachments",
    heading: "",
    name: "Attachments",
  },
  {
    what: "heading with different text",
    link: "Attachments",
    heading: "<h2>Enclosures</h2>",
    name: "Attachments",
  },
  {
    what: "hidden heading",
    link: "Attachments",
    heading: "<h2 hidden>Attachments</h2>",
    name: "Attachments",
  },
  {
    what: "heading with aria-label equal to the tab",
    link: "Attachments",
    heading: '<h2 aria-label="Attachments">Enclosures</h2>',
    name: "Attachments",
  },
  {
    what: "heading with aria-label different from the tab",
    link: "Attachments",
    heading: '<h2 aria-label="Something else">Attachments</h2>',
    name: "Attachments",
  },
  {
    // If the panel points to the heading, the heading's own aria-labelledby
    // is not followed, and the panel would be named "Enclosures".
    what: "heading with aria-labelledby",
    link: "Attachments",
    heading: '<h2 aria-labelledby="heading-name">Enclosures</h2>',
    outside: '<span id="heading-name">Attachments</span>',
    name: "Attachments",
  },
  {
    what: "text hidden with CSS",
    link: 'Attachments<span style="display: none"> (2)</span>',
    heading: "",
    name: "Attachments",
  },
  {
    what: "text with aria-hidden",
    link: 'Attachments<span aria-hidden="true"> (2)</span>',
    heading: "<h2>Attachments</h2>",
    name: "Attachments",
  },
  {
    what: "image with alt",
    link: '<img alt="Attachments" width="1" height="1">',
    heading: "<h2>Attachments</h2>",
    name: "Attachments",
  },
  {
    what: "aria-label on a child",
    link: '<span role="img" aria-label="Attachments">📎</span>',
    heading: "",
    name: "Attachments",
  },
  {
    // AccName 2B also applies to a child of the tab.
    what: "aria-labelledby on a child, pointing to a hidden element",
    link: '<svg role="img" aria-labelledby="icon-name" width="16" height="16"></svg>',
    heading: "",
    outside: '<span id="icon-name" hidden>Enclosures</span>',
    name: "Enclosures",
  },
  {
    what: "aria-labelledby on the tab, pointing to a hidden element",
    link: "Attachments",
    heading: "",
    outside: '<span id="tab-name" hidden>Enclosures</span>',
    name: "Enclosures",
  },
  {
    // Inside an aria-labelledby that is already being followed, another one
    // is not followed.
    what: "aria-labelledby inside aria-labelledby",
    link: "Attachments",
    heading: "",
    outside:
      '<span id="tab-name"><span role="img" aria-labelledby="deeper">Enclosures</span></span><span id="deeper">Wrong</span>',
    name: "Enclosures",
  },
]

const tabNames: Contract[] = TAB_NAMES.map((v) => {
  const linkAttribute = v.outside?.includes('id="tab-name"')
    ? ' aria-labelledby="tab-name"'
    : ""
  return {
    component: "tabs",
    variant: {
      name: v.what,
      replace: [
        [
          '<a href="#attachments">Attachments</a>',
          `<a href="#attachments"${linkAttribute}>${v.link}</a>`,
        ],
        ["<h2>Attachments</h2>", v.heading],
        ["<lt-tabs>", `${v.outside ?? ""}<lt-tabs>`],
      ],
    },
    steps: [
      {
        name: "select-the-second-tab",
        do: [{ focus: 'a[href="#claim"]' }, { press: "ArrowRight" }],
        focus: { role: "tab", name: v.name, states: ["selected"] },
      },
      {
        name: "into-its-panel",
        do: [{ press: "Tab" }],
        focus: { role: "tabpanel", name: v.name },
      },
    ],
    mutations: [],
  }
})

const errorSummary: Contract = {
  component: "error-summary",
  steps: [
    {
      name: "focus-field",
      do: [{ focus: "#fixer" }],
      focus: { role: "textbox", name: "Fixer's address" },
    },
    {
      // The component moves focus to the box as soon as hidden is removed.
      name: "submit-with-an-error",
      do: [{ press: "Enter" }],
      focus: { role: "alert", name: "The form has one error" },
    },
    {
      name: "tab-to-the-message",
      do: [{ press: "Tab" }],
      focus: { role: "link", name: "Enter the fixer's address with an @" },
    },
    {
      // The link moves focus to the field it names.
      name: "follow-the-message",
      do: [{ press: "Enter" }],
      focus: { role: "textbox", name: "Fixer's address" },
    },
  ],
  mutations: [
    {
      name: "the box never shown",
      replace: ["box.hidden = errors.length === 0", "box.hidden = true"],
      failsAt: "submit-with-an-error",
    },
    {
      name: "the component not registered",
      replace: ["defineLt()\n", "\n"],
      failsAt: "submit-with-an-error",
    },
  ],
}

/**
 * The box with `data-autofocus="false"`, which leaves the focus in the
 * field. Then nothing but the alert tells the screen reader that the form
 * failed. Safari announces nothing from a named live region when text is
 * put into it, as <lt-toast> showed; a named alert that is shown, as this
 * one, it announces by its name, with AXPriorityKey 90 (Safari 27.2,
 * 2026-11-16).
 *
 * Not in Firefox, for a reason in the check: Firefox reports the shown box
 * as a child added to the form, with its text, and the AT-SPI adapter only
 * counts text inserted in a live region, so it sees no announcement. That is
 * a gap in `atspi.ts`, not one shown in Firefox.
 */
const errorSummaryWithoutFocus: Contract = {
  component: "error-summary",
  engines: ["chromium", "safari"],
  variant: {
    name: "without autofocus",
    replace: [
      [
        'aria-labelledby="errors-title" hidden>',
        'aria-labelledby="errors-title" data-autofocus="false" hidden>',
      ],
    ],
  },
  steps: [
    {
      name: "focus-field",
      do: [{ focus: "#fixer" }],
      focus: { role: "textbox", name: "Fixer's address" },
    },
    {
      name: "submit-with-an-error",
      do: [{ press: "Enter" }],
      focus: { role: "textbox", name: "Fixer's address" },
      // An alert is read whole when it is shown: the heading, and the list
      // with its marker. Safari reads only its name.
      announce: {
        politeness: "assertive",
        text: "The form has one error • Enter the fixer's address with an @",
      },
    },
  ],
  mutations: [
    {
      name: "the box never shown",
      replace: ["box.hidden = errors.length === 0", "box.hidden = true"],
      failsAt: "submit-with-an-error",
    },
  ],
}

const popover: Contract = {
  component: "popover",
  steps: [
    {
      name: "focus-trigger",
      do: [{ focus: "#menu > button" }],
      focus: {
        role: "button",
        name: "Actions",
        states: ["expandable"],
        notStates: ["expanded"],
      },
    },
    {
      // The focus stays on the button, so the expanded state change is what
      // tells the screen reader the menu opened.
      name: "open",
      do: [{ press: "Enter" }],
      focus: { role: "button", name: "Actions", states: ["expanded"] },
      changes: { states: ["expanded"] },
    },
    {
      name: "into-the-panel",
      do: [{ press: "Tab" }],
      focus: { role: "button", name: "Mark LDG-117 returned" },
    },
    {
      // Escape closes the panel and returns focus to the button.
      name: "escape",
      do: [{ press: "Escape" }],
      focus: { role: "button", name: "Actions", notStates: ["expanded"] },
    },
  ],
  // The component not registered is no mutation here: the browser keeps the
  // whole contract with `popovertarget` and `popover` alone.
  mutations: [
    {
      // In Safari this fails a step later: AX cannot show expandable
      // (AX_UNCOMPARED), so focus-trigger passes, and the menu that never
      // opens is what fails.
      name: "the panel not recognised",
      replace: [
        '<ul class="lt-popover lt-menu" id="actions" role="list" popover="auto">',
        '<ul id="actions">',
      ],
      failsAt: "focus-trigger",
      failsAtIn: { safari: "open" },
    },
    {
      name: "the button without its text",
      replace: [">Actions</button>", "></button>"],
      failsAt: "focus-trigger",
      lotekCheck: { not: "an empty button can get its text from a script" },
    },
  ],
}

/*
 * Buttons and links, and not role="menu": the focus goes into the panel with
 * Tab, and from one to the next. The list around them says how many there
 * are, and Safari needs role="list" to see one without bullets.
 */
const menu: Contract = {
  component: "menu",
  steps: [
    {
      name: "open",
      do: [{ focus: "#job-menu > button" }, { press: "Enter" }],
      focus: { role: "button", name: "Job 222-0481", states: ["expanded"] },
    },
    {
      name: "into-the-menu",
      do: [{ press: "Tab" }],
      focus: { role: "button", name: "Extend the deadline" },
      nodes: [{ element: "#job-actions", is: { role: "list", name: "" } }],
    },
    {
      name: "next-item",
      do: [{ press: "Tab" }],
      focus: { role: "button", name: "Put it on hold" },
    },
    {
      // Past the line between the groups, which takes no focus.
      name: "next-group",
      do: [{ press: "Tab" }],
      focus: { role: "button", name: "Cancel the job" },
    },
  ],
  mutations: [
    {
      name: "an item made of a div",
      replace: [
        '<button class="lt-button" data-variant="ghost">Put it on hold</button>',
        '<div class="lt-button" data-variant="ghost">Put it on hold</div>',
      ],
      failsAt: "next-item",
    },
    // The component not registered is no mutation here: the browser opens the
    // menu with `popovertarget` and `popover` alone.
    {
      name: "the list without its role",
      replace: [' role="list"', ""],
      failsAt: "into-the-menu",
      engines: ["safari"],
    },
  ],
}

/*
 * The word stays a link, and `aria-expanded` from the web component says that
 * it opens something. The focus never leaves the word: the card is the
 * glossary entry, which the reader can also reach in the glossary, so the
 * state change on the link is what tells the screen reader that the card
 * opened and closed.
 */
const term: Contract = {
  component: "term",
  steps: [
    {
      name: "focus-word",
      do: [{ focus: "lt-term > a" }],
      focus: {
        role: "link",
        name: "act of God",
        states: ["expandable"],
        notStates: ["expanded"],
      },
    },
    {
      name: "open",
      do: [{ press: "Enter" }],
      focus: { role: "link", name: "act of God", states: ["expanded"] },
      changes: { states: ["expanded"] },
    },
    {
      // Escape closes the card, and the focus is still on the word.
      name: "escape",
      do: [{ press: "Escape" }],
      focus: { role: "link", name: "act of God", notStates: ["expanded"] },
    },
  ],
  // In Safari these fail a step later, as the popover's do: AX cannot show
  // expandable, so focus-word passes, and the card that never opens fails.
  mutations: [
    {
      // Without the id on the entry the link points at nothing: the word
      // stays a plain link, which expands nothing.
      name: "the entry not recognised",
      replace: ['<div id="term-act-of-god">', "<div>"],
      failsAt: "focus-word",
      failsAtIn: { safari: "open" },
    },
    {
      // The recipe writes aria-expanded="false" (v1-2), so the word is
      // expandable without the component, and the card that never opens fails.
      name: "the component not registered",
      replace: ["defineLt()\n", "\n"],
      failsAt: "open",
    },
  ],
}

/**
 * Safari 27.2 does not take in a `role` or `aria-live` added to a node
 * that already exists by itself: text put into it later is not announced,
 * and VoiceOver says nothing (measured on 2026-11-16, and heard). A change
 * elsewhere on the page just before the text, such as the barrier's marker,
 * made Safari take it in after all, and the check announced what a quiet page
 * never does. So the step after such a change waits a second before it
 * acts, as a page does where nothing happens between.
 */
function settled(steps: Step[]): Step[] {
  const [first, ...rest] = steps
  return [{ ...first, do: [{ pause: 1000 }, ...first.do] }, ...rest]
}

/**
 * The component defined in a step of its own, after the page has loaded and
 * the browser has built its accessibility tree, as on a page whose package
 * comes late from a CDN. With the define in the recipe it usually ran before
 * the tree existed, and the check passed by timing only.
 */
function definedLate(
  define: string,
  steps: Step[],
): { replace: [string, string]; steps: Step[] } {
  return {
    replace: [`  ${define}()\n`, `  window.lotekDefine = ${define}\n`],
    steps: [
      { name: "define", do: [{ run: "window.lotekDefine()" }], quiet: true },
      ...settled(steps),
    ],
  }
}

/** Keeps the component's status element from being live, from the page. */
const STATUS_NEVER_LIVE =
  'const set = Element.prototype.setAttribute; Element.prototype.setAttribute = function (name, value) { if (!(this.className === "lt-toast__status" && (name === "role" || name === "aria-live"))) set.call(this, name, value) }'

const toast: Contract = {
  component: "toast",
  steps: [
    {
      name: "focus-restart",
      do: [{ focus: "#restart" }],
      focus: { role: "button", name: "Restart relay 14" },
    },
    {
      // The fixture server answers 404 for the recipe's POST to
      // /relays/14/restart, so the click takes the path where the server is
      // there and says no. A message never takes the focus. The first
      // message is announced a tenth of a second after it shows, once the
      // status element made with it has stood in the page, and the pause
      // lets that happen before the step ends.
      name: "restart-fails",
      do: [{ press: "Enter" }, { pause: 400 }],
      focus: { role: "button", name: "Restart relay 14" },
      announce: {
        politeness: "polite",
        text: "Relay 14 refused the restart. Try again.",
      },
    },
    {
      name: "show-success",
      do: [
        {
          run: 'document.getElementById("messages").show("Relay 14 is back", { color: "success" })',
        },
      ],
      focus: { role: "button", name: "Restart relay 14" },
      announce: {
        politeness: "polite",
        text: "Relay 14 is back",
      },
    },
  ],
  mutations: [
    {
      // The region as lt.toast() wrote it before 1.0: live itself, around
      // the component's status element. The message is then announced with
      // its close button, as it was before the fix.
      name: "the region live, as before 1.0",
      replace: [
        'class="lt-toast" data-ignore-morph',
        'class="lt-toast" role="status" aria-live="polite" aria-atomic="false" data-ignore-morph',
      ],
      failsAt: "restart-fails",
    },
    {
      // The component's status element is what announces: kept from being
      // live, nothing is.
      name: "the status element not live",
      replace: ["  defineLt()\n", `  ${STATUS_NEVER_LIVE}; defineLt()\n`],
      failsAt: "restart-fails",
    },
    {
      // The count itself is under test: one change seen at several levels
      // is one announcement, and this must still be two.
      name: "the same message shown twice",
      replace: [
        'messages.show("Relay 14 refused the restart. Try again.", { color: "danger", duration: 0 })',
        'messages.show("Relay 14 refused the restart. Try again.", { color: "danger", duration: 0 }); messages.show("Relay 14 refused the restart. Try again.", { color: "danger", duration: 0 })',
      ],
      failsAt: "restart-fails",
    },
    {
      // And two frames apart: the count is by event, not by text.
      name: "the same message shown again a frame later",
      replace: [
        'messages.show("Relay 14 refused the restart. Try again.", { color: "danger", duration: 0 })',
        'messages.show("Relay 14 refused the restart. Try again.", { color: "danger", duration: 0 }); requestAnimationFrame(() => requestAnimationFrame(() => messages.show("Relay 14 refused the restart. Try again.", { color: "danger", duration: 0 })))',
      ],
      failsAt: "restart-fails",
    },
  ],
}

/**
 * The package defined in a step of its own, after the page has loaded, as
 * on a page that loads it late from a CDN. The status element is made with
 * the first message, as always, in a page that already has its
 * accessibility tree.
 */
const toastLate = definedLate("defineLt", toast.steps)
const toastDefinedLate: Contract = {
  ...toast,
  variant: {
    name: "the package defined late",
    replace: [toastLate.replace],
  },
  steps: toastLate.steps,
  mutations: [],
}

/**
 * A morph that does not know `data-ignore-morph` takes a shown message out
 * of the region, and the component puts it back. The region is not live, so
 * no engine says it again. Before 1.0 the region was live, and Firefox
 * passed the message put back to the screen reader once more.
 *
 * Chromium and Firefox only: those are the engines measured. Safari is for
 * the session on real devices.
 */
const toastPutBack: Contract = {
  ...toast,
  engines: ["chromium", "firefox"],
  variant: { name: "a message taken out and put back", replace: [] },
  steps: [
    ...toast.steps,
    {
      name: "put-back",
      do: [
        {
          run: 'document.querySelector("#messages .lt-toast__message").remove()',
        },
        { pause: 500 },
      ],
      focus: { role: "button", name: "Restart relay 14" },
      quiet: true,
    },
    {
      // And the next message is announced once, in both engines.
      name: "show-after-put-back",
      do: [
        {
          run: 'document.getElementById("messages").show("Relay 9 is back", { color: "success" })',
        },
      ],
      focus: { role: "button", name: "Restart relay 14" },
      announce: { politeness: "polite", text: "Relay 9 is back" },
    },
  ],
  mutations: [],
}

/**
 * Keeps `role` and `aria-live` off the bar of `<lt-connection-status>`, from
 * the page: the fix switched off, for the mutations below.
 */
/**
 * Makes a frame asked for inside a frame run at once, so the component's
 * two frames before the text become the one they were.
 */
const ONE_FRAME =
  "const raf = window.requestAnimationFrame.bind(window); let inside = false; window.requestAnimationFrame = (f) => inside ? (f(performance.now()), 0) : raf((t) => { inside = true; try { f(t) } finally { inside = false } })"

const BAR_NEVER_THE_REGION =
  'const set = Element.prototype.setAttribute; Element.prototype.setAttribute = function (name, value) { if (!(this.className === "lt-connection-status__bar" && (name === "role" || name === "aria-live"))) set.call(this, name, value) }'

const sessionTimeout: Contract = {
  component: "session-timeout",
  clock: true,
  steps: [
    {
      // warn-at="1500": the dialog opens 25 minutes in, with the focus on its
      // first button.
      name: "warn",
      do: [{ clock: 1_500_000 }],
      focus: { role: "button", name: "Stay connected" },
      // The time left is the dialog's description, read as it opens. The
      // status is filled before `showModal()`, and Firefox announced nothing
      // from it (v1-4). The description is a hidden element of its own, not
      // the status: Firefox gives no description from `role="status"`.
      within: {
        role: "alertdialog",
        name: "Your session is ending",
        description:
          "Your session on the Lattice ends in 5 minutes. Unsaved routes will be lost.",
      },
      // And the status says nothing then: Chromium read the description and
      // the status both, and said the sentence twice.
      quiet: true,
    },
    {
      // The countdown is announced at 2 minutes, 1 minute, 30 and 10 seconds,
      // as the paragraph with the number in words.
      name: "two-minutes-left",
      do: [{ clock: 180_000 }],
      focus: { role: "button", name: "Stay connected" },
      announce: {
        politeness: "polite",
        text: "Your session on the Lattice ends in 2 minutes. Unsaved routes will be lost.",
      },
    },
  ],
  mutations: [
    {
      name: "no status element for the countdown",
      replace: ['<span class="lt-sr-only" role="status"></span>', ""],
      failsAt: "two-minutes-left",
    },
    {
      // The component does not make it, and the browser gives the dialog no
      // description of its own.
      name: "no description",
      replace: [
        '<span class="lt-session-timeout__description" id="session-description" hidden></span>',
        "",
      ],
      failsAt: "warn",
    },
  ],
}

const connectionStatus: Contract = {
  component: "connection-status",
  steps: [
    {
      name: "offline",
      do: [
        {
          run: 'document.querySelector("lt-connection-status").reportFailure()',
        },
      ],
      announce: { politeness: "polite", text: DEFAULT_TEXTS.connectionOffline },
    },
    {
      name: "online",
      do: [
        {
          run: 'document.querySelector("lt-connection-status").reportSuccess()',
        },
      ],
      announce: { politeness: "polite", text: DEFAULT_TEXTS.connectionOnline },
    },
  ],
  mutations: [
    {
      // The region switched off: the component keeps what the server wrote.
      name: "the region switched off",
      replace: [
        '<lt-connection-status class="lt-connection-status"',
        '<lt-connection-status class="lt-connection-status" aria-live="off"',
      ],
      failsAt: "offline",
    },
  ],
}

/**
 * The recipe writes the region itself, as `lt.connectionStatus()` does. This
 * variant takes it out, so the region comes only from the web component, the
 * way a template that leaves it out or a morph that tears it off gets it.
 */
const connectionStatusLate = definedLate("defineLt", connectionStatus.steps)
const connectionStatusWithoutRegion: Contract = {
  ...connectionStatus,
  variant: {
    name: "the region from the web component",
    replace: [
      [' role="status" aria-live="polite"', ""],
      connectionStatusLate.replace,
    ],
  },
  steps: connectionStatusLate.steps,
  mutations: [
    ...connectionStatus.mutations,
    {
      // As before 0.45.0: the component marked its host after it was on the
      // page, the bar was no region, and the text came one frame after the
      // bar. All three: with the text two frames after the bar, Safari 27.2
      // announced it from a host marked that late too (2026-11-16).
      // Chromium and Firefox take the late role in either way, so only
      // Safari runs it.
      name: "the role set on the host afterwards, none on the bar, and the text a frame after it",
      replace: [
        "window.lotekDefine = defineLt",
        `window.lotekDefine = () => { ${ONE_FRAME}; ${BAR_NEVER_THE_REGION}; defineLt(); const c = document.querySelector("lt-connection-status"); c.setAttribute("role", "status"); c.setAttribute("aria-live", "polite") }`,
      ],
      failsAt: "offline",
      engines: ["safari"],
    },
  ],
}

/**
 * A morph that does not know `data-ignore-morph` takes the bar out during
 * an outage, and the component puts the same bar back without telling the
 * app anything new. As the page says, Firefox then passes the bar to the
 * screen reader once more, and Chromium does not.
 *
 * Chromium and Firefox only: those are the engines measured. Safari is for
 * the session on real devices.
 */
const connectionStatusPutBack: Contract = {
  ...connectionStatus,
  engines: ["chromium", "firefox"],
  variant: { name: "the bar taken out and put back", replace: [] },
  steps: [
    connectionStatus.steps[0],
    {
      name: "put-back",
      do: [
        {
          run: 'document.querySelector("lt-connection-status .lt-connection-status__bar").remove()',
        },
        { pause: 500 },
      ],
      // Firefox announces the bar once more: a known deviation in
      // platform.ts. Chromium says nothing. The online step after it is
      // announced once in both engines.
      quiet: true,
    },
    ...connectionStatus.steps.slice(1),
  ],
  mutations: [],
}

/**
 * A morph without `data-ignore-morph` takes the server's `role` and
 * `aria-live` off the element after the page has loaded. The next outage
 * must still be announced.
 */
const connectionStatusMorphed: Contract = {
  ...connectionStatus,
  variant: { name: "the region taken off by a morph", replace: [] },
  steps: [
    {
      name: "morph",
      do: [
        {
          run: 'const c = document.querySelector("lt-connection-status"); c.removeAttribute("role"); c.removeAttribute("aria-live")',
        },
      ],
      quiet: true,
    },
    ...settled(connectionStatus.steps),
  ],
  mutations: [
    {
      // Without the fix the bar is no region once the morph has taken the
      // host's away, and then nothing is, in any engine.
      name: "the bar not made the region",
      replace: ["defineLt()\n", `${BAR_NEVER_THE_REGION}; defineLt()\n`],
      failsAt: "offline",
    },
  ],
}

/* The form controls. Their markup is the first example on each page. */

const input: Contract = {
  component: "input",
  example: 0,
  steps: [
    {
      name: "focus-field",
      do: [{ focus: "#fixer" }],
      focus: {
        role: "textbox",
        name: "Fixer's address",
        notStates: ["invalid"],
      },
    },
    {
      name: "focus-invalid-field",
      do: [{ focus: "#backup" }],
      focus: { role: "textbox", name: "Backup fixer", states: ["invalid"] },
    },
  ],
  mutations: [
    {
      name: "the label not pointing at the field",
      replace: [' for="fixer"', ""],
      failsAt: "focus-field",
      lotekCheck: { not: PLACEHOLDER_IS_THE_NAME },
    },
    // No "invalid only in colour" here: type="email" with the value "fixer@"
    // is invalid to the browser itself, so a screen reader is told so
    // without aria-invalid. The mutation is on the textarea, where only
    // aria-invalid says it.
  ],
}

const textarea: Contract = {
  component: "textarea",
  example: 0,
  steps: [
    {
      name: "focus-field",
      do: [{ focus: "#objective" }],
      focus: { role: "textbox", name: "Objective", notStates: ["invalid"] },
    },
    {
      name: "focus-invalid-field",
      do: [{ focus: "#terms" }],
      focus: { role: "textbox", name: "Terms", states: ["invalid"] },
    },
  ],
  mutations: [
    {
      name: "the label not pointing at the field",
      replace: [' for="objective"', ""],
      failsAt: "focus-field",
      lotekCheck: { not: PLACEHOLDER_IS_THE_NAME },
    },
    {
      // data-state="invalid" only colours the field; aria-invalid is what a
      // screen reader is given.
      name: "invalid only in colour",
      replace: [
        'data-state="invalid" aria-invalid="true">Too short',
        'data-state="invalid">Too short',
      ],
      failsAt: "focus-invalid-field",
    },
  ],
}

const select: Contract = {
  component: "select",
  example: 0,
  steps: [
    {
      // HTML-AAM: a <select> without multiple and with a size of one or less
      // is a combobox.
      name: "focus-field",
      do: [{ focus: "#building" }],
      focus: { role: "combobox", name: "Building", notStates: ["invalid"] },
    },
    {
      name: "focus-invalid-field",
      do: [{ focus: "#floor" }],
      focus: { role: "combobox", name: "Floor", states: ["invalid"] },
    },
  ],
  mutations: [
    {
      name: "the label not pointing at the field",
      replace: [' for="building"', ""],
      failsAt: "focus-field",
      lotekCheck: "without-name",
    },
  ],
}

const checkbox: Contract = {
  component: "checkbox",
  example: 0,
  steps: [
    {
      name: "focus-box",
      do: [{ focus: "#seasonal" }],
      focus: {
        role: "checkbox",
        name: "I accept that floors below 12 are seasonal.",
        notStates: ["checked"],
      },
    },
    {
      // The focus stays on the box, so the state change is what is heard.
      name: "check-it",
      do: [{ press: "Space" }],
      focus: {
        role: "checkbox",
        name: "I accept that floors below 12 are seasonal.",
        states: ["checked"],
      },
      changes: { states: ["checked"] },
    },
    {
      name: "focus-invalid-box",
      do: [{ focus: "#confirm" }],
      focus: {
        role: "checkbox",
        name: "I confirm that I have read the lease",
        states: ["invalid"],
      },
    },
  ],
  mutations: [
    {
      name: "the label not pointing at the box",
      replace: [' for="seasonal"', ""],
      failsAt: "focus-box",
      lotekCheck: "without-name",
    },
  ],
}

const radio: Contract = {
  component: "radio",
  example: 0,
  steps: [
    {
      // HTML-AAM: fieldset is a group, named by its legend, and the legend's
      // required marker is part of the name, as on a label.
      name: "focus-checked-option",
      do: [{ focus: "#lease-1" }],
      focus: {
        role: "radio",
        name: "One month",
        states: ["checked"],
      },
      within: {
        role: "group",
        name: "Lease length *",
      },
    },
    {
      // The arrow moves the focus and the choice together, past nothing
      // disabled here.
      name: "arrow-to-next-option",
      do: [{ press: "ArrowDown" }],
      focus: {
        role: "radio",
        name: "Six months",
        states: ["checked"],
      },
      within: {
        role: "group",
        name: "Lease length *",
      },
    },
  ],
  mutations: [
    {
      name: "the group without a legend",
      replace: [
        '<legend class="lt-legend" data-required="symbol">Lease length</legend>',
        "",
      ],
      failsAt: "focus-checked-option",
      lotekCheck: "without-name",
    },
  ],
}

const toggleGroup: Contract = {
  component: "toggle-group",
  example: 0,
  steps: [
    {
      // The legend is visually hidden, and still the group's name.
      name: "focus-checked-option",
      do: [{ focus: 'input[value="dry"]' }],
      focus: { role: "radio", name: "Dry", states: ["checked"] },
      within: { role: "group", name: "View" },
    },
    {
      name: "arrow-to-next-option",
      do: [{ press: "ArrowRight" }],
      focus: { role: "radio", name: "Seasonal", states: ["checked"] },
      within: { role: "group", name: "View" },
    },
  ],
  mutations: [
    {
      name: "the legend removed",
      replace: ['<legend class="lt-sr-only">View</legend>', ""],
      failsAt: "focus-checked-option",
      lotekCheck: "without-name",
    },
  ],
}

/*
 * With a heading that shows, the group is the fieldset around the frame, with
 * the heading as its name and the help text as its description.
 */
const toggleGroupWithHeading: Contract = {
  component: "toggle-group",
  example: 1,
  steps: [
    {
      name: "focus-checked-option",
      do: [{ focus: 'input[value="1"]' }],
      focus: { role: "radio", name: "One month", states: ["checked"] },
      within: {
        role: "group",
        name: "Lease length",
        description: "The rent is fixed for the whole lease.",
      },
    },
  ],
  mutations: [
    {
      name: "the heading removed",
      replace: ['<legend class="lt-legend">Lease length</legend>', ""],
      failsAt: "focus-checked-option",
      lotekCheck: "without-name",
    },
  ],
}

const switchControl: Contract = {
  component: "switch",
  steps: [
    {
      name: "focus-switch",
      do: [{ focus: "#auto-renew" }],
      focus: {
        role: "switch",
        name: "Auto-renew",
        notStates: ["checked"],
      },
    },
    {
      // The recipe saves with fetch, which answers 404 here, so it takes the
      // error path: the switch goes back, and the status says why.
      name: "turn-on-and-fail",
      do: [{ press: "Space" }],
      focus: {
        role: "switch",
        name: "Auto-renew",
        notStates: ["checked"],
      },
      announce: { politeness: "polite", text: "Could not save. Try again." },
    },
  ],
  mutations: [
    {
      name: "no status element",
      replace: [
        '<p class="lt-help-text" id="auto-renew-status" role="status"></p>',
        '<p class="lt-help-text" id="auto-renew-status"></p>',
      ],
      failsAt: "turn-on-and-fail",
    },
    {
      name: "the switch left on after the failure",
      replace: ["toggle.checked = !on", "toggle.checked = on"],
      failsAt: "turn-on-and-fail",
    },
  ],
}

/*
 * The icon page: a button with text next to the icon, and one with only the
 * icon and aria-label. The variant names the icon with a `<title>` in the
 * svg instead (SVG-AAM), which the core reads too.
 */
const icon: Contract = {
  component: "icon",
  example: 0,
  steps: [
    {
      name: "focus-text-button",
      do: [{ focus: "button:nth-of-type(1)" }],
      focus: { role: "button", name: "New ticket" },
    },
    {
      name: "focus-icon-button",
      do: [{ focus: "button:nth-of-type(2)" }],
      focus: { role: "button", name: "Delete ticket #0331" },
    },
  ],
  mutations: [
    {
      name: "the icon button without aria-label",
      replace: [' aria-label="Delete ticket #0331"', ""],
      failsAt: "focus-icon-button",
      lotekCheck: "without-name",
    },
  ],
}

const iconWithTitle: Contract = {
  ...icon,
  variant: {
    name: "a title in the svg",
    replace: [
      [
        ' aria-label="Delete ticket #0331">\n<svg class="lt-icon" aria-hidden="true"',
        '>\n<svg class="lt-icon"',
      ],
      [
        '<path d="M4 7h16',
        '<title>Delete ticket #0331</title><path d="M4 7h16',
      ],
    ],
  },
  mutations: [
    {
      name: "the title taken out",
      replace: ["<title>Delete ticket #0331</title>", ""],
      failsAt: "focus-icon-button",
      lotekCheck: "without-name",
    },
  ],
}

/**
 * The steps before the current one are done, and their marker is `::before`
 * on the step's link, with "Completed " as the alternative text of the
 * check. AccName 2F.ii puts it in front of the link's text. The number on
 * the current step and the ones after has an empty alternative text.
 */
const steps: Contract = {
  component: "steps",
  example: 0,
  steps: [
    {
      name: "focus-done-step",
      do: [{ focus: "li:nth-child(1) > a" }],
      focus: { role: "link", name: "Completed Site" },
      // A list though its numbers are the marker's, and with its name.
      nodes: [{ element: ".lt-steps", is: { role: "list", name: "Order" } }],
    },
    {
      name: "focus-step-before-current",
      do: [{ focus: "li:nth-child(2) > a" }],
      focus: { role: "link", name: "Completed Survey" },
      // The step after it is the one the user is on, with the state
      // current, as the page says.
      nodes: [
        {
          element: "li[aria-current]",
          is: {
            role: "listitem",
            name: "",
            text: "Walls",
            properties: { current: "step" },
          },
        },
      ],
    },
  ],
  mutations: [
    {
      name: "no step is current",
      replace: [' aria-current="step"', ""],
      failsAt: "focus-done-step",
    },
    {
      name: "the current step moved to the second",
      replace: [
        '<li><a href="#">Survey</a></li>\n<li aria-current="step">Walls</li>',
        '<li aria-current="step"><a href="#">Survey</a></li>\n<li>Walls</li>',
      ],
      failsAt: "focus-step-before-current",
    },
  ],
}

/*
 * The CSS components. Their markup is an example on each page; most of what
 * they give a screen reader is read where the focus is not, so the steps
 * name the elements (`nodes`). The roles are HTML-AAM's for the elements
 * (Editor's Draft, read 2026-12-01), and `platform.ts` has the platforms'
 * names for them.
 */

/** Why WAI-ARIA asks no name of what a mutation leaves without one. */
const NO_NAME_REQUIRED = (role: string) =>
  `WAI-ARIA requires no name on ${role}, so the markup is valid without one, and only the page asks for it`

const ACCORDION_QUESTION = "Who can take out a runner's policy?"

/*
 * <summary> has no WAI-ARIA role. HTML-AAM maps it to ROLE_TOGGLE_BUTTON and
 * AXDisclosureTriangle, which platform.ts reads as a button, and the open
 * attribute of its <details> is what the page promises is announced as
 * "expanded" or "collapsed". The content of a closed panel is not rendered,
 * so it is not in the tree either.
 */
const accordion: Contract = {
  component: "accordion",
  example: 0,
  steps: [
    {
      name: "focus-closed-question",
      do: [{ focus: "details:first-of-type > :first-child" }],
      focus: {
        role: "button",
        name: ACCORDION_QUESTION,
        states: ["expandable"],
        notStates: ["expanded"],
      },
      nodes: [{ element: "details:first-of-type p", ignored: true }],
    },
    {
      // The focus stays on the question, so the state change is what is heard.
      name: "open",
      do: [{ press: "Enter" }],
      focus: { role: "button", name: ACCORDION_QUESTION, states: ["expanded"] },
      changes: { states: ["expanded"] },
      nodes: [
        {
          element: "details:first-of-type p",
          is: {
            role: "paragraph",
            name: "",
            text: "Anyone who jacks in for a living can apply, once our medical has cleared them. You must be over 18, and the deck must be registered in your own name.",
          },
        },
      ],
    },
    {
      name: "focus-open-question",
      do: [{ focus: "details:last-of-type > :first-child" }],
      focus: {
        role: "button",
        name: "How long does a claim take?",
        states: ["expanded"],
      },
    },
  ],
  mutations: [
    {
      // What the page warns about: the panel built again from something that
      // is not a <summary>, here a focusable <div>, which says nothing about
      // opening.
      name: "a div in place of the summary",
      replace: [
        `<summary>${ACCORDION_QUESTION}</summary>`,
        `<div tabindex="0">${ACCORDION_QUESTION}</div>`,
      ],
      failsAt: "focus-closed-question",
      lotekCheck: { not: NO_NAME_REQUIRED("a <div>, which is generic") },
    },
    {
      // The panel the page opens from the start, closed: the state comes
      // from `open` on the <details>, and nothing else.
      name: "the second panel not open",
      replace: [
        '<details class="lt-accordion" open>',
        '<details class="lt-accordion">',
      ],
      failsAt: "focus-open-question",
    },
  ],
}

/*
 * The page's "Heading inside": with a heading in the <summary>, the page
 * promises that a screen reader can jump between the panels, so the heading
 * is in the tree with its level while the question is still the button.
 */
const accordionWithHeading: Contract = {
  component: "accordion",
  example: 0,
  variant: {
    name: "heading in the summary",
    replace: [
      [
        `<summary>${ACCORDION_QUESTION}</summary>`,
        `<summary><h3>${ACCORDION_QUESTION}</h3></summary>`,
      ],
    ],
  },
  steps: [
    {
      name: "focus-closed-question",
      do: [{ focus: "details:first-of-type > :first-child" }],
      focus: {
        role: "button",
        name: ACCORDION_QUESTION,
        states: ["expandable"],
        notStates: ["expanded"],
      },
      nodes: [
        {
          element: "details:first-of-type h3",
          is: {
            role: "heading",
            name: ACCORDION_QUESTION,
            properties: { level: "3" },
          },
        },
      ],
    },
  ],
  mutations: [
    {
      // The heading made into nothing: the jump the page promises is gone.
      name: "the heading without its role",
      replace: ["<h3>", '<h3 role="none">'],
      failsAt: "focus-closed-question",
    },
  ],
}

/*
 * A box in the markup when the page loads has no role. One that appears
 * later is put in a live region, which is empty on the page beforehand, as the
 * page says: role="alert" when the user must stop, role="status" otherwise.
 * The variants put that region in place of the last box of the example, and
 * the box is the one from the page's own code block.
 */
const ALERT_BOX =
  '<div class="lt-alert" data-color="danger">\n<p class="lt-alert__title">Sector 9 is dark</p>\n<p>Crews are on the way.</p>\n</div>'
const ALERT_FILL =
  'document.getElementById("routes").innerHTML = \'<div class="lt-alert" data-color="danger"><p class="lt-alert__title">Your routes were not saved</p><p>The wire did not respond. Try again in a moment.</p></div>\''

const alertLater = (role: "alert" | "status"): Contract => ({
  component: "alert",
  example: 0,
  /*
   * role="alert" not in Firefox, for a reason in the check, as with the
   * error summary without autofocus: Firefox 150 inserts the text into the
   * alert, which it exposes as ROLE_ALERT, where Core-AAM maps role=alert to
   * ROLE_NOTIFICATION (the known role deviation in platform.ts), and gives
   * it no `live` object attribute, and the AT-SPI adapter only counts text
   * inserted in a region that has one (seen 2026-12-01). A gap in
   * `atspi.ts`, not one shown in Firefox.
   */
  ...(role === "alert"
    ? { engines: ["chromium", "safari"] satisfies Engine[] }
    : {}),
  variant: {
    name: `a message that appears later, role=${role}`,
    replace: [[ALERT_BOX, `<div role="${role}" id="routes"></div>`]],
  },
  steps: [
    {
      name: "message-appears",
      do: [{ run: ALERT_FILL }],
      // The whole message, its title and its text, as a live region reads
      // what is put into it.
      announce: {
        politeness: role === "alert" ? "assertive" : "polite",
        text: "Your routes were not saved The wire did not respond. Try again in a moment.",
      },
    },
  ],
  mutations: [
    {
      name: "the role left out",
      replace: [` role="${role}" id="routes"`, ' id="routes"'],
      failsAt: "message-appears",
    },
  ],
})

/*
 * The other route, which the patterns take: the box has role="alert" and
 * its text, and no name, in the page and hidden from the start, and is
 * shown by removing hidden. The role and the text then come into the tree
 * together, which the page warns some screen readers say nothing about.
 * An alert that is shown is read whole, as the error summary without
 * autofocus is.
 *
 * Not in Firefox, for the reason in the check given at the error summary
 * without autofocus: Firefox 150 reports the shown box as a child added to
 * the body, with its text, and the AT-SPI adapter only counts text in a
 * region that has a `live` object attribute, which Firefox does not give
 * role=alert (seen 2026-12-14). The same events come without the role, so
 * the check cannot tell the two apart there.
 */
const ALERT_SHOWN =
  '<div class="lt-alert" data-color="danger" role="alert" id="dark" hidden>\n<p class="lt-alert__title">Sector 9 is dark</p>\n<p>Crews are on the way.</p>\n</div>'

const alertShown: Contract = {
  component: "alert",
  example: 0,
  engines: ["chromium", "safari"],
  variant: {
    name: "a message in the page from the start, shown by removing hidden",
    replace: [[ALERT_BOX, ALERT_SHOWN]],
  },
  steps: [
    {
      name: "message-shown",
      do: [{ run: 'document.getElementById("dark").hidden = false' }],
      announce: {
        politeness: "assertive",
        text: "Sector 9 is dark Crews are on the way.",
      },
    },
  ],
  mutations: [
    {
      name: "the role left out",
      replace: [' role="alert" id="dark"', ' id="dark"'],
      failsAt: "message-shown",
    },
  ],
}

/*
 * Initials beside the name are decoration: aria-hidden keeps them from being
 * read as "D P" before the name. Neither the element nor its text may be in
 * the tree.
 */
const avatar: Contract = {
  component: "avatar",
  example: 1,
  steps: [
    {
      name: "read-the-page",
      do: [],
      nodes: [{ element: ".lt-avatar", ignored: true }],
    },
  ],
  mutations: [
    {
      name: "the initials not hidden",
      replace: [' aria-hidden="true">DP', ">DP"],
      failsAt: "read-the-page",
    },
  ],
}

/** The stack: the pictures are hidden, and the names are in the text below. */
const avatarStack: Contract = {
  component: "avatar",
  example: 2,
  steps: [
    {
      name: "read-the-page",
      do: [],
      nodes: [
        { element: "li:nth-child(1) .lt-avatar", ignored: true },
        { element: "li:nth-child(2) .lt-avatar", ignored: true },
        { element: "li:nth-child(3) .lt-avatar", ignored: true },
        {
          element: "p",
          is: {
            role: "paragraph",
            name: "",
            text: "Dead Pixel, Nine Volt and Cold Kettle have decks in the queue",
          },
        },
      ],
    },
  ],
  mutations: [
    {
      name: "the initials of the second not hidden",
      replace: [' aria-hidden="true">NV', ">NV"],
      failsAt: "read-the-page",
    },
  ],
}

/*
 * A badge is text, and its colour says nothing to a screen reader, so the
 * word must be read with the item it stands in.
 */
const badge: Contract = {
  component: "badge",
  example: 1,
  steps: [
    {
      name: "read-the-list",
      do: [],
      nodes: [
        {
          element: "li:nth-child(1)",
          is: { role: "listitem", name: "", text: "Premium for February Paid" },
        },
        {
          element: "li:nth-child(2)",
          is: { role: "listitem", name: "", text: "Premium for March Overdue" },
        },
      ],
    },
  ],
  mutations: [
    {
      name: "the state only in colour",
      replace: [
        '<span class="lt-badge" data-color="danger">Overdue</span>',
        '<span class="lt-badge" data-color="danger"></span>',
      ],
      failsAt: "read-the-list",
    },
  ],
}

/*
 * The trail is a named navigation region, the page the user is on has
 * aria-current="page", and the separator from `::before` has an empty
 * alternative text, so it is not read between the steps.
 */
const breadcrumbs: Contract = {
  component: "breadcrumbs",
  example: 0,
  steps: [
    {
      name: "focus-current-page",
      do: [{ focus: "li:nth-child(3) > a" }],
      focus: {
        role: "link",
        name: "Claim AV-2079-0481",
        properties: { current: "page" },
      },
      within: { role: "navigation", name: "You are here" },
      nodes: [
        {
          element: "li:nth-child(2)",
          is: { role: "listitem", name: "", text: "My claims" },
        },
      ],
    },
  ],
  mutations: [
    {
      name: "the navigation without a name",
      replace: [' aria-label="You are here"', ""],
      failsAt: "focus-current-page",
      lotekCheck: { not: NO_NAME_REQUIRED("navigation") },
    },
    {
      name: "the current page not marked",
      replace: [' aria-current="page"', ""],
      failsAt: "focus-current-page",
    },
    {
      // What the page warns about: a separator without the empty
      // alternative text is read between every step.
      name: "the separator without its empty alternative text",
      replace: [
        '<nav aria-label="You are here">',
        '<style>.lt-breadcrumbs li + li::before { content: "/" }</style><nav aria-label="You are here">',
      ],
      failsAt: "focus-current-page",
    },
  ],
}

const button: Contract = {
  component: "button",
  example: 0,
  steps: [
    {
      name: "focus-button",
      do: [{ focus: ".lt-button" }],
      focus: { role: "button", name: "Order the job", notStates: ["disabled"] },
    },
  ],
  mutations: [
    {
      // A <div> made to look like the button, as the page warns about for
      // a card: it can be focused, but it is no button.
      name: "a div in place of the button",
      replace: [
        '<button class="lt-button">Order the job</button>',
        '<div class="lt-button" tabindex="0">Order the job</div>',
      ],
      failsAt: "focus-button",
      lotekCheck: { not: NO_NAME_REQUIRED("a <div>, which is generic") },
    },
  ],
}

/*
 * A disabled <button> is out of the tab order and still read as a button
 * that is unavailable; a link without href takes role="link" and
 * tabindex="0", so screen readers still find it and say that it is
 * unavailable, as the page says.
 */
/** Pressed is the state a screen reader says, and what the look comes from. */
const buttonPressed: Contract = {
  component: "button",
  example: 2,
  steps: [
    {
      name: "focus-pressed-button",
      do: [{ focus: "button:nth-of-type(1)" }],
      focus: { role: "button", name: "Watch this floor", states: ["pressed"] },
    },
    {
      name: "focus-button-that-is-not",
      do: [{ focus: "button:nth-of-type(2)" }],
      focus: { role: "button", name: "Show the tides", notStates: ["pressed"] },
    },
  ],
  mutations: [
    {
      name: "the state left out",
      replace: [' aria-pressed="true"', ""],
      failsAt: "focus-pressed-button",
    },
  ],
}

const buttonDisabled: Contract = {
  component: "button",
  example: 3,
  steps: [
    {
      name: "read-disabled-button",
      do: [],
      nodes: [
        {
          element: "button:nth-of-type(1)",
          is: { role: "button", name: "Order the job", states: ["disabled"] },
        },
      ],
    },
    {
      name: "focus-disabled-link",
      do: [{ focus: "a.lt-button" }],
      focus: {
        role: "link",
        name: "Back to open jobs",
        states: ["disabled"],
      },
    },
  ],
  mutations: [
    {
      name: "the button disabled only in looks",
      replace: [
        '<button class="lt-button" disabled>Order the job</button>',
        '<button class="lt-button">Order the job</button>',
      ],
      failsAt: "read-disabled-button",
    },
    {
      name: "the link without role",
      replace: [' role="link" tabindex="0"', ' tabindex="0"'],
      failsAt: "focus-disabled-link",
      lotekCheck: {
        not: NO_NAME_REQUIRED("an <a> without href, which is generic"),
      },
    },
    {
      name: "the link unavailable only in looks",
      replace: [
        ' aria-disabled="true">Back to open jobs',
        ">Back to open jobs",
      ],
      failsAt: "focus-disabled-link",
    },
  ],
}

/** The title in a card is a real heading, at the level the page needs. */
const card: Contract = {
  component: "card",
  example: 0,
  steps: [
    {
      name: "read-the-card",
      do: [],
      nodes: [
        {
          element: ".lt-card__title",
          is: {
            role: "heading",
            name: "Runner's policy AV-2079-0233",
            properties: { level: "3" },
          },
        },
      ],
    },
  ],
  mutations: [
    {
      name: "the title not a heading",
      replace: [
        '<h3 class="lt-card__title">Runner\'s policy AV-2079-0233</h3>',
        '<p class="lt-card__title">Runner\'s policy AV-2079-0233</p>',
      ],
      failsAt: "read-the-card",
      lotekCheck: { not: NO_NAME_REQUIRED("a paragraph") },
    },
    {
      name: "the title at another level",
      replace: [
        '<h3 class="lt-card__title">Runner\'s policy AV-2079-0233</h3>',
        '<h2 class="lt-card__title">Runner\'s policy AV-2079-0233</h2>',
      ],
      failsAt: "read-the-card",
    },
  ],
}

/*
 * A card that can be pressed is a link, reached with the keyboard and named
 * by its content. A <div> with data-interactive is neither.
 */
const cardInteractive: Contract = {
  component: "card",
  example: 1,
  steps: [
    {
      name: "focus-card",
      do: [{ focus: ".lt-card" }],
      focus: {
        role: "link",
        name: "See the whole claim All attachments, messages and the small print in one place.",
      },
    },
  ],
  mutations: [
    {
      name: "a div in place of the link",
      replace: [
        '<a class="lt-card" data-interactive href="#">',
        '<div class="lt-card" data-interactive>',
      ],
      failsAt: "focus-card",
    },
  ],
}

/*
 * The label is a term and the value a definition (HTML-AAM: <dt> and <dd>),
 * so a screen reader can say which is which. The <div> around the pair
 * changes nothing.
 */
const descriptionList: Contract = {
  component: "description-list",
  example: 0,
  steps: [
    {
      name: "read-a-pair",
      do: [],
      nodes: [
        {
          element: "div:nth-of-type(2) > dt",
          is: { role: "term", name: "", text: "Budget" },
        },
        {
          element: "div:nth-of-type(2) > dd",
          is: { role: "definition", name: "", text: "EB 5,000,000" },
        },
      ],
    },
  ],
  mutations: [
    {
      name: "the label made of a span",
      replace: ["<dt>Budget</dt>", "<span>Budget</span>"],
      failsAt: "read-a-pair",
    },
  ],
}

/** <hr> is a separator, a break in the content that a screen reader announces. */
const divider: Contract = {
  component: "divider",
  example: 0,
  steps: [
    {
      name: "read-the-page",
      do: [],
      nodes: [{ element: ".lt-divider", is: { role: "separator", name: "" } }],
    },
  ],
  mutations: [
    {
      name: "the line drawn with a div",
      replace: ['<hr class="lt-divider" />', '<div class="lt-divider"></div>'],
      failsAt: "read-the-page",
    },
  ],
}

/** A line that is only decoration, with aria-hidden from the page, is not read at all. */
const dividerDecoration: Contract = {
  component: "divider",
  example: 0,
  variant: {
    name: "decoration",
    replace: [
      [
        '<hr class="lt-divider" data-variant="subtle" />',
        '<hr class="lt-divider" data-variant="subtle" aria-hidden="true" />',
      ],
    ],
  },
  steps: [
    {
      name: "read-the-page",
      do: [],
      nodes: [
        { element: '.lt-divider[data-variant="subtle"]', ignored: true },
        { element: ".lt-divider", is: { role: "separator", name: "" } },
      ],
    },
  ],
  mutations: [
    {
      name: "the decoration not hidden",
      replace: [
        'data-variant="subtle" aria-hidden="true" />',
        'data-variant="subtle" />',
      ],
      failsAt: "read-the-page",
    },
  ],
}

/** The error text is the field's description, and the field is invalid. */
const errorText: Contract = {
  component: "error-text",
  example: 0,
  steps: [
    {
      name: "focus-field",
      do: [{ focus: "#fixer" }],
      focus: {
        role: "textbox",
        name: "Fixer's address",
        description:
          "Enter the fixer's address with an at sign, for example fixer@relay.example.",
        states: ["invalid"],
      },
    },
  ],
  mutations: [
    {
      name: "the message not wired to the field",
      replace: ['aria-describedby="fixer-error"', ""],
      failsAt: "focus-field",
    },
  ],
}

/*
 * The legend names the group and is announced before each option, and the
 * group's help and error texts are its description, through
 * aria-describedby on the <fieldset>, not on each button.
 */
const fieldset: Contract = {
  component: "fieldset",
  example: 1,
  steps: [
    {
      name: "focus-option",
      do: [{ focus: "#delivery-drop" }],
      focus: { role: "radio", name: "Dead drop", states: ["invalid"] },
      within: {
        role: "group",
        name: "Delivery method *",
        description:
          "The board does not meet crews. Choose how the delivery reaches floor 222.",
      },
    },
  ],
  mutations: [
    {
      name: "the texts not wired to the group",
      replace: [' aria-describedby="delivery-help delivery-error"', ""],
      failsAt: "focus-option",
    },
    {
      name: "the group without a legend",
      replace: [
        '<legend class="lt-legend" data-required="symbol">Delivery method</legend>',
        "",
      ],
      failsAt: "focus-option",
      lotekCheck: "without-name",
    },
  ],
}

/*
 * HTML-AAM gives <input type="file"> no WAI-ARIA role (ATK_ROLE_STATIC, and
 * AXButton). Read here as the button it is pressed as, named by its label
 * and described by the help text.
 */
const fileUpload: Contract = {
  component: "file-upload",
  example: 0,
  steps: [
    {
      name: "focus-field",
      do: [{ focus: "#firmware" }],
      focus: {
        role: "button",
        name: "Upload firmware",
        description:
          "Deck firmware (.bin, up to 64 MB). Dump it before I open anything.",
      },
    },
  ],
  mutations: [
    {
      name: "the label not pointing at the field",
      replace: [' for="firmware"', ""],
      failsAt: "focus-field",
      lotekCheck: "without-name",
    },
    {
      name: "the help text not wired to the field",
      replace: [' aria-describedby="firmware-help"', ""],
      failsAt: "focus-field",
    },
  ],
}

/** Each file in the list has a remove button that says which file it removes. */
const fileUploadList: Contract = {
  component: "file-upload",
  example: 1,
  steps: [
    {
      name: "focus-remove",
      do: [{ focus: "li:nth-child(1) button" }],
      focus: { role: "button", name: "Remove firmware-0331.bin" },
      nodes: [
        { element: ".lt-file-upload-list", is: { role: "list", name: "" } },
      ],
    },
  ],
  mutations: [
    {
      name: "the button says only Remove",
      replace: [">Remove firmware-0331.bin</button>", ">Remove</button>"],
      failsAt: "focus-remove",
    },
  ],
}

/** The level comes from the tag, whatever the size; the size never changes it. */
const heading: Contract = {
  component: "heading",
  example: 0,
  steps: [
    {
      name: "read-the-headings",
      do: [],
      nodes: (
        [
          ["Runner's policy terms", 1],
          ["About the policyholder", 2],
          ["What we cover", 2],
          ["Exclusions", 3],
          ["Acts of God", 4],
          ["Last changed", 5],
        ] as const
      ).map(([name, level], i) => ({
        element: `:nth-child(${i + 1} of .lt-heading)`,
        is: { role: "heading", name, properties: { level: `${level}` } },
      })),
    },
  ],
  mutations: [
    {
      name: "a level skipped to make the text smaller",
      replace: [
        '<h2 class="lt-heading">What we cover</h2>',
        '<h4 class="lt-heading">What we cover</h4>',
      ],
      failsAt: "read-the-headings",
    },
    {
      name: "a size without a heading",
      replace: [
        '<h4 class="lt-heading" data-size="s">Acts of God</h4>',
        '<p class="lt-heading" data-size="s">Acts of God</p>',
      ],
      failsAt: "read-the-headings",
      lotekCheck: { not: NO_NAME_REQUIRED("a paragraph") },
    },
  ],
}

/** The help text is the field's description, read after the label. */
const helpText: Contract = {
  component: "help-text",
  example: 0,
  steps: [
    {
      name: "focus-field",
      do: [{ focus: "#budget" }],
      focus: {
        role: "textbox",
        name: "Budget",
        description: "State the budget in EB. The crew sees the number.",
      },
    },
  ],
  mutations: [
    {
      name: "the text not wired to the field",
      replace: [' aria-describedby="budget-help"', ""],
      failsAt: "focus-field",
    },
  ],
}

/*
 * The marker from `::after` is part of the name (AccName 2F), and it is
 * `required` on the field that says it must be filled in. The marker's
 * texts are the stylesheet's defaults.
 */
const label: Contract = {
  component: "label",
  example: 0,
  steps: [
    {
      name: "focus-plain",
      do: [{ focus: "#codename" }],
      focus: { role: "textbox", name: "Codename", notStates: ["required"] },
    },
    {
      name: "focus-required-symbol",
      do: [{ focus: "#fixer" }],
      focus: {
        role: "textbox",
        name: "Fixer's address *",
        states: ["required"],
      },
    },
    {
      name: "focus-required-text",
      do: [{ focus: "#budget" }],
      focus: {
        role: "textbox",
        name: "Budget (required)",
        states: ["required"],
      },
    },
    {
      name: "focus-optional",
      do: [{ focus: "#entry" }],
      focus: {
        role: "textbox",
        name: "Entry point (optional)",
        notStates: ["required"],
      },
    },
    {
      name: "read-disabled",
      do: [],
      nodes: [
        {
          element: "#reference",
          is: { role: "textbox", name: "Reference", states: ["disabled"] },
        },
      ],
    },
  ],
  mutations: [
    {
      name: "the label not pointing at the field",
      replace: [' for="codename"', ""],
      failsAt: "focus-plain",
      lotekCheck: "without-name",
    },
    {
      // What the page warns about: data-required is only what is seen.
      name: "required only on the label",
      replace: [
        'id="fixer" type="email" required />',
        'id="fixer" type="email" />',
      ],
      failsAt: "focus-required-symbol",
    },
    {
      // aria-disabled on the label only colours it: the field is what is
      // disabled.
      name: "disabled only on the label",
      replace: [
        'id="reference" type="text" disabled />',
        'id="reference" type="text" />',
      ],
      failsAt: "read-disabled",
    },
  ],
}

/*
 * A link without href is no link to a screen reader; role="link" and
 * tabindex="0" give it back, and aria-disabled says it is unavailable.
 */
const link: Contract = {
  component: "link",
  example: 1,
  steps: [
    {
      name: "focus-link",
      do: [{ focus: "a:nth-of-type(1)" }],
      focus: {
        role: "link",
        name: "Read the small print",
        notStates: ["disabled"],
      },
    },
    {
      name: "focus-disabled-link",
      do: [{ focus: "a:nth-of-type(2)" }],
      focus: {
        role: "link",
        name: "See payout statement",
        states: ["disabled"],
      },
    },
  ],
  mutations: [
    {
      name: "the disabled link without role",
      replace: [' role="link" tabindex="0"', ' tabindex="0"'],
      failsAt: "focus-disabled-link",
      lotekCheck: {
        not: NO_NAME_REQUIRED("an <a> without href, which is generic"),
      },
    },
    {
      name: "unavailable only in looks",
      replace: [
        ' aria-disabled="true">See payout statement',
        ">See payout statement",
      ],
      failsAt: "focus-disabled-link",
    },
  ],
}

/*
 * A list is read as a list, with how many items it has, also when the
 * style takes the markers away, as the divided and plain variants do.
 */
const list: Contract = {
  component: "list",
  example: 0,
  steps: [
    {
      name: "read-the-lists",
      do: [],
      nodes: [
        {
          element: ":nth-child(1 of .lt-list)",
          is: { role: "list", name: "" },
        },
        {
          element: ":nth-child(2 of .lt-list)",
          is: { role: "list", name: "" },
        },
        {
          element: ":nth-child(3 of .lt-list)",
          is: { role: "list", name: "" },
        },
        {
          // In an <ol> the number is read with the item: the order is
          // why the page says to use one.
          element: ":nth-child(2 of .lt-list) > li:nth-child(2)",
          is: { role: "listitem", name: "", text: "2. Set the budget" },
        },
      ],
    },
  ],
  mutations: [
    {
      name: "the divided list made of a div",
      replace: [
        '<ul class="lt-list" data-variant="divided" role="list">',
        '<div class="lt-list" data-variant="divided">',
      ],
      failsAt: "read-the-lists",
    },
  ],
}

const listOfCards: Contract = {
  component: "list",
  example: 1,
  steps: [
    {
      name: "read-the-list",
      do: [],
      nodes: [
        { element: ".lt-list", is: { role: "list", name: "" } },
        {
          element: "li:nth-child(1) .lt-card__title",
          is: {
            role: "heading",
            name: "Job 222-0481",
            properties: { level: "3" },
          },
        },
      ],
    },
  ],
  mutations: [
    {
      name: "the plain list made of a div",
      replace: [
        '<ul class="lt-list" data-variant="plain" role="list">',
        '<div class="lt-list" data-variant="plain">',
      ],
      failsAt: "read-the-list",
    },
    {
      name: "the card's title at another level",
      replace: [
        '<h3 class="lt-card__title">Job 222-0481</h3>',
        '<h4 class="lt-card__title">Job 222-0481</h4>',
      ],
      failsAt: "read-the-list",
    },
  ],
}

/*
 * The places are in view in the window the checks use, and the list is a
 * popover all the same: a closed one, shown by the stylesheet. It must be the
 * list it is, inside the navigation, and the button must not be there. Opened
 * from script the menu is the one a phone has, since an open menu is the same
 * at every width. Chromium, WebKit and Firefox give the button its expanded
 * state from popovertarget, as HTML-AAM says.
 */
const navigation: Contract = {
  component: "navigation",
  example: 0,
  steps: [
    {
      name: "in-view",
      do: [{ focus: "li:nth-child(2) > a" }],
      focus: {
        role: "link",
        name: "Incidents",
        properties: { current: "page" },
      },
      within: { role: "navigation", name: "Main menu" },
      nodes: [
        { element: ".lt-navigation > button", ignored: true },
        {
          element: ".lt-navigation__list",
          is: {
            role: "list",
            name: "",
          },
        },
      ],
    },
    {
      name: "open",
      do: [
        { run: 'document.getElementById("main-menu").showPopover()' },
        { focus: ".lt-navigation > button" },
      ],
      focus: { role: "button", name: "Menu", states: ["expanded"] },
      within: { role: "navigation", name: "Main menu" },
      nodes: [
        {
          element: ".lt-navigation__list",
          is: {
            role: "list",
            name: "",
          },
        },
      ],
    },
    {
      name: "into-the-menu",
      do: [{ press: "Tab" }],
      focus: { role: "link", name: "Overview" },
      within: { role: "navigation", name: "Main menu" },
    },
  ],
  mutations: [
    {
      name: "the navigation without a name",
      replace: [' aria-label="Main menu"', ""],
      failsAt: "in-view",
      lotekCheck: "without-name",
    },
    {
      name: "the current place not marked",
      replace: [' aria-current="page"', ""],
      failsAt: "in-view",
    },
    {
      name: "the list announced as a dialog",
      replace: [' popover="auto"', ' popover="auto" role="dialog"'],
      failsAt: "in-view",
      lotekCheck: "without-name",
    },
    {
      name: "the button opens nothing",
      replace: [' popovertarget="main-menu"', ' popovertarget="menu"'],
      failsAt: "open",
    },
  ],
}

/*
 * A number alone says little: aria-label names the link "Page 2", and
 * aria-current="page" says which page the user is on.
 */
const pagination: Contract = {
  component: "pagination",
  example: 0,
  steps: [
    {
      name: "focus-current-page",
      do: [{ focus: "li:nth-child(3) > a" }],
      focus: {
        role: "link",
        name: "Page 2",
        properties: { current: "page" },
      },
      within: { role: "navigation", name: "Pagination" },
    },
  ],
  mutations: [
    {
      name: "the number alone",
      replace: [' aria-label="Page 2"', ""],
      failsAt: "focus-current-page",
    },
    {
      name: "the current page not marked",
      replace: [' aria-current="page"', ""],
      failsAt: "focus-current-page",
    },
  ],
}

/** A paragraph is one, which screen readers can jump between. */
const paragraph: Contract = {
  component: "paragraph",
  example: 0,
  steps: [
    {
      name: "read-the-paragraphs",
      do: [],
      nodes: [
        {
          element: ":nth-child(1 of .lt-paragraph)",
          is: {
            role: "paragraph",
            name: "",
            text: "Everything a runner's policy covers, and everything it does not.",
          },
        },
        {
          element: ":nth-child(3 of .lt-paragraph)",
          is: {
            role: "paragraph",
            name: "",
            text: "Last updated 4 March 2079.",
          },
        },
      ],
    },
  ],
  mutations: [
    {
      // What the page warns about: <br> where a new paragraph belongs.
      name: "paragraphs made with br",
      replace: [
        'does not.\n</p>\n\n<p class="lt-paragraph">',
        "does not.\n<br><br>",
      ],
      failsAt: "read-the-paragraphs",
    },
  ],
}

/*
 * <progress> is a progressbar (HTML-AAM), named with aria-label, and
 * aria-valuetext is read in place of the percentage.
 */
const progress: Contract = {
  component: "progress",
  example: 0,
  steps: [
    {
      name: "read-the-bars",
      do: [],
      nodes: [
        {
          element: "progress:nth-of-type(1)",
          is: {
            role: "progressbar",
            name: "Subscription CM-2079-0090",
            properties: { valuetext: "Your walls expire in 3 days." },
          },
        },
        {
          element: "progress:nth-of-type(2)",
          is: { role: "progressbar", name: "Renewal paid" },
        },
        {
          element: "progress:nth-of-type(3)",
          is: { role: "progressbar", name: "Checking your walls" },
        },
      ],
    },
  ],
  mutations: [
    {
      name: "the bar without a name",
      replace: ['\n        aria-label="Renewal paid"', ""],
      failsAt: "read-the-bars",
      lotekCheck: "without-name",
    },
    {
      name: "the percentage in place of the days",
      replace: [' aria-valuetext="Your walls expire in 3 days."', ""],
      failsAt: "read-the-bars",
    },
  ],
}

/*
 * role="search" makes the form a search landmark a screen reader can jump
 * to, and the label hidden with .lt-sr-only still names the field.
 */
const search: Contract = {
  component: "search",
  example: 0,
  steps: [
    {
      name: "focus-field",
      do: [{ focus: "#search" }],
      focus: { role: "searchbox", name: "Search breakers" },
      within: { role: "search", name: "" },
    },
    {
      name: "tab-to-the-button",
      do: [{ press: "Tab" }],
      focus: { role: "button", name: "Search" },
      within: { role: "search", name: "" },
    },
  ],
  mutations: [
    {
      name: "the form not a search landmark",
      replace: [' role="search"', ""],
      failsAt: "focus-field",
    },
  ],
}

/** The shapes are always hidden from screen readers. */
const skeleton: Contract = {
  component: "skeleton",
  example: 0,
  steps: [
    {
      name: "read-the-page",
      do: [],
      nodes: [1, 2, 3, 4].map((n) => ({
        element: `:nth-child(${n} of .lt-skeleton)`,
        ignored: true as const,
      })),
    },
  ],
  mutations: [
    {
      name: "a shape not hidden",
      replace: [
        '<div class="lt-skeleton sector-map" aria-hidden="true"></div>',
        '<div class="lt-skeleton sector-map"></div>',
      ],
      failsAt: "read-the-page",
      // Only Chromium shows it: Firefox 150 leaves an empty <div> out of the
      // tree whether it is hidden or not (2026-12-01), so there a shape
      // without aria-hidden is silent too. Safari not measured yet.
      engines: ["chromium"],
    },
  ],
}

/*
 * The link is the first thing Tab reaches, and the target has tabindex="-1",
 * so following the link moves the focus there and the screen reader is
 * told. The example is only the link; the variant adds the target as the
 * page's own code block shows it.
 */
const skipLink: Contract = {
  component: "skip-link",
  example: 0,
  variant: {
    name: "with its target",
    replace: [
      [
        '<a class="lt-skip-link" href="#main-content">Skip to main content</a>',
        '<a class="lt-skip-link" href="#main-content">Skip to main content</a>\n<header><a href="#">Recovery desk</a></header>\n<main id="main-content" tabindex="-1"><h1>Recovery orders</h1></main>',
      ],
    ],
  },
  steps: [
    {
      name: "first-tab",
      do: [{ press: "Tab" }],
      focus: { role: "link", name: "Skip to main content" },
    },
    {
      name: "follow",
      do: [{ press: "Enter" }],
      focus: { role: "main", name: "" },
    },
  ],
  mutations: [
    {
      name: "the target cannot take focus",
      replace: [' tabindex="-1"', ""],
      failsAt: "follow",
    },
  ],
}

/*
 * The ring beside visible text is hidden, so the wait is not announced
 * twice; the text in the status element says what is loading.
 */
const spinner: Contract = {
  component: "spinner",
  example: 1,
  steps: [
    {
      name: "read-the-status",
      do: [],
      nodes: [
        { element: ".lt-spinner", ignored: true },
        {
          element: "p",
          is: {
            role: "status",
            name: "",
            text: "Tracing the fault in sector 9",
          },
        },
      ],
    },
  ],
  mutations: [
    {
      // A name by hand on a ring that is shown, which the page warns about.
      name: "the ring named and shown",
      replace: [
        ' aria-hidden="true"></span>',
        ' role="img" aria-label="Loading"></span>',
      ],
      failsAt: "read-the-status",
    },
    {
      name: "the ring not hidden",
      replace: [' aria-hidden="true"></span>', "></span>"],
      failsAt: "read-the-status",
      // Safari leaves an empty <span> out of the tree by itself.
      engines: ["chromium", "firefox"],
    },
  ],
}

/*
 * As the page says: the status element is empty in the page beforehand, and
 * the ring and the text are written into it when the wait begins, so the
 * text is announced, once.
 */
const spinnerWait: Contract = {
  component: "spinner",
  example: 1,
  variant: {
    name: "the wait written into the status",
    replace: [
      ["</p>", "</template>"],
      [
        '<p role="status">',
        '<p role="status" id="wait-status"></p>\n<template id="wait">',
      ],
    ],
  },
  steps: [
    {
      name: "the-wait-begins",
      do: [
        {
          run: 'document.getElementById("wait-status").append(document.getElementById("wait").content.cloneNode(true))',
        },
      ],
      announce: { politeness: "polite", text: "Tracing the fault in sector 9" },
    },
  ],
  mutations: [
    {
      name: "the paragraph not a status",
      replace: [' role="status" id="wait-status"', ' id="wait-status"'],
      failsAt: "the-wait-begins",
    },
  ],
}

/** Text with .lt-sr-only is read with the button's own: its name says what is deleted. */
const srOnly: Contract = {
  component: "sr-only",
  example: 0,
  steps: [
    {
      name: "focus-button",
      do: [{ focus: "button" }],
      focus: { role: "button", name: "Delete the report from 4 March" },
    },
  ],
  mutations: [
    {
      // What the page warns about: display: none hides it from screen
      // readers too.
      name: "the text hidden with display: none",
      replace: ['<span class="lt-sr-only">', '<span style="display: none">'],
      failsAt: "focus-button",
    },
  ],
}

/*
 * The caption names the table, <th scope="col"> is a column header and
 * <th scope="row"> a row header, so a screen reader can say which column
 * and row a cell belongs to.
 */
const table: Contract = {
  component: "table",
  example: 0,
  steps: [
    {
      name: "read-the-table",
      do: [],
      nodes: [
        {
          element: "table",
          is: { role: "table", name: "Appraisal LR-2079-0112" },
        },
        {
          // By place, not by tag, so a <td> in its place is what is read.
          element: "thead tr > :nth-child(3)",
          is: { role: "columnheader", name: "Offer" },
        },
        {
          element: "tbody tr:nth-child(1) > :nth-child(1)",
          is: { role: "rowheader", name: "Smartgun link, left eye" },
        },
        {
          element: "tbody tr:nth-child(1) > :nth-child(3)",
          is: { role: "cell", name: "EB 1,800" },
        },
      ],
    },
  ],
  mutations: [
    {
      name: "the table without a caption",
      replace: ["<caption>Appraisal LR-2079-0112</caption>", ""],
      failsAt: "read-the-table",
      lotekCheck: "without-name",
    },
    {
      name: "the column header a plain cell",
      replace: [
        '<th scope="col" data-align="end">Offer</th>',
        '<td data-align="end">Offer</td>',
      ],
      failsAt: "read-the-table",
      // AX gives every cell the same role (`AX_ROLES`).
      engines: ["chromium", "firefox"],
    },
  ],
}

/*
 * A column that can be sorted has a button in its header, and the direction
 * is aria-sort on the <th>, so the screen reader hears it with the header.
 * The caption says that the columns can be sorted.
 */
const tableSortable: Contract = {
  component: "table",
  example: 1,
  steps: [
    {
      name: "focus-sorted-column",
      do: [{ focus: "th:nth-child(2) button" }],
      focus: { role: "button", name: "Recovered" },
      within: {
        role: "columnheader",
        name: "Recovered",
        properties: { sort: "descending" },
      },
      nodes: [
        {
          element: "table",
          is: {
            role: "table",
            name: "Recovery orders (columns with a button can be sorted)",
          },
        },
      ],
    },
  ],
  mutations: [
    {
      name: "the sorted column without aria-sort",
      replace: [' aria-sort="descending"', ""],
      failsAt: "focus-sorted-column",
    },
    {
      name: "the caption without the hint",
      replace: [
        '<span class="lt-sr-only">(columns with a button can be sorted)</span>',
        "",
      ],
      failsAt: "focus-sorted-column",
    },
    {
      // As the page had it until 2026-12-01: the hidden text out of the
      // line is read with a space in front, "Recovery orders , columns".
      name: "the hint starting with a comma",
      replace: [
        'Recovery orders <span class="lt-sr-only">(columns with a button can be sorted)</span>',
        'Recovery orders<span class="lt-sr-only">, columns with a button can be sorted</span>',
      ],
      failsAt: "focus-sorted-column",
    },
  ],
}

/*
 * A row that opens. The opener is a <summary>, a button by HTML-AAM as in the
 * accordion, and stands in the heading of the record. What opens is in the next
 * row: closed it is not in the tree, so a closed record is one row, and open it
 * is read after the row. The focus stays on the opener, so the state change is
 * what is heard.
 */
const rows: Contract = {
  component: "rows",
  steps: [
    {
      name: "focus-closed-record",
      do: [{ focus: "#LR-2079-0112 summary" }],
      focus: {
        role: "button",
        name: "LR-2079-0112",
        states: ["expandable"],
        notStates: ["expanded"],
      },
      nodes: [
        { element: "table", is: { role: "table", name: "Recoveries" } },
        { element: "#LR-2079-0112 p", ignored: true },
      ],
    },
    {
      name: "open",
      do: [{ press: "Enter" }],
      focus: { role: "button", name: "LR-2079-0112", states: ["expanded"] },
      changes: { states: ["expanded"] },
      nodes: [
        {
          element: "#LR-2079-0112 p",
          is: {
            role: "paragraph",
            name: "",
            text: "Two items removed intact. Next of kin: not found.",
          },
        },
        { element: "#LR-2079-0113 p", ignored: true },
      ],
    },
    {
      name: "close",
      do: [{ press: "Enter" }],
      // Not `changes`: it is an event that a state turned on.
      focus: { role: "button", name: "LR-2079-0112", notStates: ["expanded"] },
      nodes: [{ element: "#LR-2079-0112 p", ignored: true }],
    },
  ],
  mutations: [
    {
      // The state comes from the <details>, and nothing else says it.
      name: "a div in place of the summary",
      replace: [
        "<summary>LR-2079-0112</summary>",
        '<div tabindex="0">LR-2079-0112</div>',
      ],
      failsAt: "focus-closed-record",
      lotekCheck: { not: NO_NAME_REQUIRED("a <div>, which is generic") },
    },
    {
      name: "the record open from the server",
      replace: [
        '<details class="lt-table__opener"><summary>LR-2079-0112',
        '<details class="lt-table__opener" open><summary>LR-2079-0112',
      ],
      failsAt: "focus-closed-record",
    },
  ],
}

/** A tag that can be chosen is a button, and aria-pressed says whether it is. */
const tag: Contract = {
  component: "tag",
  example: 1,
  steps: [
    {
      name: "focus-pressed-tag",
      do: [{ focus: "button:nth-of-type(1)" }],
      focus: { role: "button", name: "Cutter", states: ["pressed"] },
      within: { role: "group", name: "Show breakers of kind" },
    },
    {
      name: "tab-to-next-tag",
      do: [{ press: "Tab" }],
      focus: { role: "button", name: "Worm", notStates: ["pressed"] },
      within: { role: "group", name: "Show breakers of kind" },
    },
  ],
  mutations: [
    {
      name: "pressed only in looks",
      replace: [' aria-pressed="true"', ""],
      failsAt: "focus-pressed-tag",
    },
    {
      name: "the group without a name",
      replace: [' aria-labelledby="filters"', ""],
      failsAt: "focus-pressed-tag",
      lotekCheck: { not: NO_NAME_REQUIRED("group") },
    },
  ],
}

/*
 * The bubble is the trigger's description, through aria-describedby, which
 * reads the text while the bubble is hidden. The hidden bubble is out of the
 * tree; with the focus on the trigger it is shown, as a tooltip.
 */
const tooltip: Contract = {
  component: "tooltip",
  example: 0,
  steps: [
    {
      // The fixture has the stylesheet in the body, so the bubble can be drawn
      // before it, and then it fades out, which takes 120 ms.
      name: "before-focus",
      do: [{ pause: 300 }],
      nodes: [{ element: ".lt-tooltip__bubble", ignored: true }],
    },
    {
      name: "tab-to-trigger",
      do: [{ press: "Tab" }],
      focus: {
        role: "button",
        name: "Appraise",
        description: "All chrome is appraised at street value",
      },
      nodes: [
        {
          element: ".lt-tooltip__bubble",
          is: {
            role: "tooltip",
            name: "All chrome is appraised at street value",
          },
        },
      ],
    },
  ],
  mutations: [
    {
      name: "the bubble not wired to the trigger",
      replace: [' aria-describedby="appraise-hint"', ""],
      failsAt: "tab-to-trigger",
    },
  ],
}

export const CONTRACTS: Contract[] = [
  dialog,
  field,
  suggestion,
  tabs,
  ...tabNames,
  errorSummary,
  errorSummaryWithoutFocus,
  popover,
  menu,
  rows,
  term,
  toast,
  toastDefinedLate,
  toastPutBack,
  sessionTimeout,
  connectionStatus,
  connectionStatusWithoutRegion,
  connectionStatusMorphed,
  connectionStatusPutBack,
  input,
  textarea,
  select,
  checkbox,
  radio,
  toggleGroup,
  toggleGroupWithHeading,
  switchControl,
  icon,
  iconWithTitle,
  steps,
  accordion,
  accordionWithHeading,
  alertLater("alert"),
  alertLater("status"),
  alertShown,
  avatar,
  avatarStack,
  badge,
  breadcrumbs,
  button,
  buttonPressed,
  buttonDisabled,
  card,
  cardInteractive,
  descriptionList,
  divider,
  dividerDecoration,
  errorText,
  fieldset,
  fileUpload,
  fileUploadList,
  heading,
  helpText,
  label,
  link,
  list,
  listOfCards,
  navigation,
  pagination,
  paragraph,
  progress,
  search,
  skeleton,
  skipLink,
  spinner,
  spinnerWait,
  srOnly,
  table,
  tableSortable,
  tag,
  tooltip,
]
