/**
 * How the contracts' platform-neutral words become AT-SPI's.
 *
 * Documented: Core Accessibility API Mappings 1.2, the ATK/AT-SPI2 column of
 * the role, state and property tables, https://w3c.github.io/core-aam/
 * (read 2026-10-29). A role, state or attribute a contract uses must have a
 * row here, or the run stops: a contract cannot ask for something no table
 * says how to read.
 */

import { DEFAULT_TEXTS } from "../../src/components/default-texts"

/** WAI-ARIA role to the names AT-SPI's `get_role_name()` gives. */
export const ATSPI_ROLES = {
  // ROLE_PUSH_BUTTON. at-spi2 has called it both "push button" and "button".
  // ROLE_TOGGLE_BUTTON for a button with aria-pressed (Core-AAM), and for
  // <summary>, which HTML-AAM maps to ROLE_TOGGLE_BUTTON with no
  // corresponding WAI-ARIA role.
  button: ["push button", "button", "toggle button"],
  // ROLE_DIALOG
  dialog: ["dialog"],
  // ROLE_ALERT
  alertdialog: ["alert"],
  // ROLE_ENTRY
  textbox: ["entry"],
  // ROLE_COMBO_BOX
  combobox: ["combo box"],
  // ROLE_LIST_BOX; ROLE_MENU inside a combobox
  listbox: ["list box", "menu"],
  // ROLE_LIST_ITEM; ROLE_MENU_ITEM inside a combobox
  option: ["list item", "menu item"],
  // ROLE_PAGE_TAB
  tab: ["page tab"],
  // ROLE_PAGE_TAB_LIST
  tablist: ["page tab list"],
  // ROLE_SCROLL_PANE
  tabpanel: ["scroll pane"],
  // ROLE_CHECK_BOX
  checkbox: ["check box"],
  // ROLE_RADIO_BUTTON
  radio: ["radio button"],
  // ROLE_PANEL
  radiogroup: ["panel"],
  // ROLE_TOGGLE_BUTTON
  switch: ["toggle button"],
  // ROLE_STATUS_BAR
  status: ["status bar"],
  // ROLE_NOTIFICATION
  alert: ["notification"],
  // ROLE_LINK
  link: ["link"],
  // ROLE_PANEL
  group: ["panel"],
  // ROLE_HEADING
  heading: ["heading"],
  // ROLE_LIST
  list: ["list"],
  // ROLE_LIST_ITEM
  listitem: ["list item"],
  // ROLE_DESCRIPTION_TERM and ROLE_DESCRIPTION_VALUE. HTML-AAM maps <dt> to
  // term and <dd> to definition (read 2026-12-04).
  term: ["description term"],
  definition: ["description value"],
  // ROLE_PROGRESS_BAR
  progressbar: ["progress bar"],
  // ROLE_SEPARATOR. HTML-AAM maps <hr> to separator.
  separator: ["separator"],
  // ROLE_LANDMARK, with xml-roles:navigation, xml-roles:search and
  // xml-roles:main. The role alone does not tell them apart, so atspi.ts
  // names a landmark with its xml-roles: "landmark navigation".
  navigation: ["landmark navigation"],
  search: ["landmark search"],
  main: ["landmark main"],
  // ROLE_ENTRY, with xml-roles:searchbox and text-input-type:search, which
  // atspi.ts reads as "entry searchbox". HTML-AAM: <input type="search">
  // without list is a searchbox.
  searchbox: ["entry searchbox"],
  // ROLE_TABLE
  table: ["table"],
  // ROLE_COLUMN_HEADER
  columnheader: ["column header"],
  // ROLE_ROW_HEADER
  rowheader: ["row header"],
  // ROLE_TABLE_CELL
  cell: ["table cell"],
  // ROLE_PARAGRAPH
  paragraph: ["paragraph"],
  // ROLE_TOOL_TIP
  tooltip: ["tool tip"],
  // ROLE_IMAGE
  img: ["image"],
  // ROLE_SECTION
  generic: ["section"],
} as const

export type Role = keyof typeof ATSPI_ROLES

/**
 * WAI-ARIA states and properties to AT-SPI state names (`value_nick`).
 * aria-modal → STATE_MODAL, aria-expanded → STATE_EXPANDED, aria-selected →
 * STATE_SELECTED, aria-checked → STATE_CHECKED, aria-invalid →
 * STATE_INVALID_ENTRY, aria-required → STATE_REQUIRED, aria-busy →
 * STATE_BUSY, aria-pressed → STATE_PRESSED; focus → STATE_FOCUSED.
 *
 * A token that starts with "not " is a state that must be missing:
 * aria-disabled="true" → "STATE_ENABLED not exposed" (Core-AAM 1.2, read
 * 2026-12-01), and HTML-AAM maps the disabled attribute to aria-disabled.
 */
export const ATSPI_STATES = {
  modal: "modal",
  expanded: "expanded",
  expandable: "expandable",
  selected: "selected",
  checked: "checked",
  invalid: "invalid-entry",
  required: "required",
  busy: "busy",
  pressed: "pressed",
  focused: "focused",
  // Core-AAM: aria-readonly → STATE_READ_ONLY, aria-checked="mixed" →
  // STATE_INDETERMINATE.
  readonly: "read-only",
  mixed: "indeterminate",
  disabled: "not enabled",
} as const

export type State = keyof typeof ATSPI_STATES

/** Whether a node's platform states have the token: "not enabled" is enabled missing. */
export const hasToken = (states: readonly string[], token: string) =>
  token.startsWith("not ")
    ? !states.includes(token.slice("not ".length))
    : states.includes(token)

/** The platform state an event is sent for, and whether the token means it turned on or off. */
export const tokenEvent = (token: string) =>
  token.startsWith("not ")
    ? { state: token.slice("not ".length), on: false }
    : { state: token, on: true }

/**
 * States the core gives that the comparison with AT-SPI cannot check, and
 * why. Every state the core can give is in `ATSPI_STATES` or here
 * (`check-accessibility-sources.ts`). Empty since disabled is compared as
 * STATE_ENABLED missing.
 */
export const UNCOMPARED_STATES: Record<string, string> = {}

/**
 * What a screen reader reads with the role besides the name and the states:
 * WAI-ARIA properties that Core-AAM maps to object attributes, by their
 * WAI-ARIA name. Documented: Core-AAM 1.2, read 2026-12-01: aria-level on
 * heading → "level:<value>", aria-current → "current:<value>", aria-sort →
 * "sort:ascending" and "sort:descending", aria-valuetext →
 * "valuetext:<value>". HTML-AAM gives h1 to h6 aria-level from the tag name.
 */
export const ATSPI_PROPERTIES = {
  level: "level",
  current: "current",
  sort: "sort",
  valuetext: "valuetext",
} as const

export type Property = keyof typeof ATSPI_PROPERTIES

/**
 * A property on a platform: the attribute the recorder reads, and the value
 * the contract's value is there. `null`: the platform cannot show it.
 */
export type PlatformProperty = {
  attribute: string
  value: (contract: string) => string
} | null

/** aria-live to the object attribute on the region and inside it. */
export const ATSPI_LIVE = {
  polite: "polite",
  assertive: "assertive",
} as const

export type Politeness = keyof typeof ATSPI_LIVE

/*
 * The same words on macOS, where Safari gives VoiceOver its tree through the
 * AX API, read by `recorder.swift`. Documented: Core-AAM 1.2, the "AX API"
 * column, and HTML-AAM (Editor's Drafts of 2 and 29 July 2026, read
 * 2026-11-16). A role is "AXRole/AXSubrole", or "AXRole" when Core-AAM gives
 * the subrole as <nil>.
 */
export const AX_ROLES: Record<Role, readonly string[]> = {
  // A button with aria-pressed is a toggle: Core-AAM gives AXCheckBox with
  // the subrole AXToggle. HTML-AAM maps <summary> to AXDisclosureTriangle,
  // and WebKit adds a subrole of its own (undocumented, seen in Safari 27.2,
  // 2026-12-03), and <input type="file"> to AXButton with the subrole
  // AXFileUploadButton.
  button: [
    "AXButton",
    "AXButton/AXFileUploadButton",
    "AXCheckBox/AXToggle",
    "AXDisclosureTriangle",
    "AXDisclosureTriangle/AXSummary",
  ],
  dialog: ["AXGroup/AXApplicationDialog"],
  alertdialog: ["AXGroup/AXApplicationAlertDialog"],
  // aria-multiline false and true.
  textbox: ["AXTextField", "AXTextArea"],
  combobox: ["AXComboBox"],
  listbox: ["AXList"],
  option: ["AXStaticText"],
  tab: ["AXRadioButton/AXTabButton"],
  tablist: ["AXTabGroup"],
  tabpanel: ["AXGroup/AXTabPanel"],
  checkbox: ["AXCheckBox"],
  radio: ["AXRadioButton"],
  radiogroup: ["AXRadioGroup"],
  switch: ["AXCheckBox/AXSwitch"],
  status: ["AXGroup/AXApplicationStatus"],
  alert: ["AXGroup/AXApplicationAlert"],
  link: ["AXLink"],
  // HTML-AAM: a <fieldset> is the group role with the subrole AXFieldset.
  group: ["AXGroup/AXApplicationGroup", "AXGroup/AXFieldset"],
  heading: ["AXHeading"],
  list: ["AXList/AXContentList"],
  listitem: ["AXGroup"],
  term: ["AXGroup/AXTerm"],
  // Core-AAM has AXDefinition. Safari gives a <dd> AXDescription
  // (undocumented, seen in Safari 27.2, 2026-12-04).
  definition: ["AXGroup/AXDefinition", "AXGroup/AXDescription"],
  progressbar: ["AXProgressIndicator"],
  // The subrole is WebKit's own (undocumented, seen on <hr> in Safari 27.2,
  // 2026-12-03).
  separator: ["AXSplitter", "AXSplitter/AXContentSeparator"],
  navigation: ["AXGroup/AXLandmarkNavigation"],
  search: ["AXGroup/AXLandmarkSearch"],
  main: ["AXGroup/AXLandmarkMain"],
  searchbox: ["AXTextField/AXSearchField"],
  table: ["AXTable"],
  /*
   * A limit, not a check: Core-AAM gives columnheader, rowheader and cell
   * the same AXCell, and listitem, paragraph and generic the same AXGroup
   * with no subrole, so on AX the role does not tell them apart, and a
   * contract that expects one of them passes on any of the others. What
   * Safari puts in AXRoleDescription for them has not been read (no Safari
   * run yet); reading it would be the way to tell them apart.
   */
  columnheader: ["AXCell"],
  rowheader: ["AXCell"],
  cell: ["AXCell"],
  paragraph: ["AXGroup"],
  tooltip: ["AXGroup/AXUserInterfaceTooltip"],
  img: ["AXImage"],
  generic: ["AXGroup"],
}

/**
 * The states, as the tokens `recorder.swift` writes for them. `null`: AX has
 * no way to show it, and the comparison leaves it out, counted in the
 * report, with the reason in `AX_UNCOMPARED`.
 *
 * aria-expanded → AXExpanded, aria-selected → AXSelected, aria-invalid →
 * AXInvalid, aria-required → AXRequired, aria-busy → AXElementBusy, focus →
 * AXFocused. aria-checked → AXValue 1, and "mixed" → 2; aria-pressed →
 * AXValue 1 on the AXCheckBox/AXToggle a pressed button is; aria-readonly →
 * AXUIElementIsAttributeSettable(AXValue) is NO. aria-modal="true": "No
 * specific property is set … Only the tree whose root is that modal
 * accessible object is exposed", which the recorder reads as the dialog
 * being the only child of every element up to the web area. aria-disabled →
 * AXEnabled NO, which the recorder writes as "AXEnabled=NO".
 */
export const AX_STATES: Record<State, string | null> = {
  modal: "background pruned",
  expanded: "AXExpanded",
  expandable: null,
  selected: "AXSelected",
  checked: "AXValue=1",
  invalid: "AXInvalid",
  required: "AXRequired",
  busy: "AXElementBusy",
  pressed: "AXValue=1 (AXToggle)",
  focused: "AXFocused",
  readonly: "AXValue not settable",
  mixed: "AXValue=2",
  disabled: "AXEnabled=NO",
}

/** Why a state is not compared on AX. */
export const AX_UNCOMPARED: Partial<Record<State, string>> = {
  expandable:
    "Core-AAM maps an undefined aria-expanded to nothing, and Safari 27.2 gives AXExpanded NO on every element, a button or a text field without aria-expanded too (seen 2026-11-16), so whether a node can expand is not in the tree",
}

/**
 * The notification that carries a change, for the steps that require one.
 * Core-AAM 1.2, "State and Property Change Events", except where it says
 * otherwise. `null`: no notification is given for it.
 */
export const AX_CHANGES: Record<State | "description", string | null> = {
  invalid: "AXInvalidStatusChanged",
  required: "AXRequiredStatusChanged",
  busy: "AXElementBusyChanged",
  checked: "AXValueChanged",
  mixed: "AXValueChanged",
  pressed: "AXPressedStateChanged",
  readonly: "AXReadOnlyStatusChanged",
  selected: "AXSelectedChildrenChanged",
  focused: "AXFocusedUIElementChanged",
  description: "AXDescribedByChanged",
  // Core-AAM gives AXRowExpanded and AXRowCollapsed, which are for rows.
  // Undocumented for other elements: WebKit's own name.
  expanded: "AXExpandedChanged",
  modal: null,
  expandable: null,
  // Not looked up: no contract requires an event for it.
  disabled: null,
}

/**
 * The properties on AX. Documented: Core-AAM 1.2, read 2026-12-01: aria-level
 * on heading → AXValue, aria-current → AXARIACurrent, aria-sort →
 * AXSortDirection, AXAscendingSortDirection or AXDescendingSortDirection,
 * aria-valuetext → AXValueDescription. The recorder writes each as a string.
 */
export const AX_PROPERTIES: Record<Property, PlatformProperty> = {
  level: { attribute: "AXValue", value: (v) => v },
  current: { attribute: "AXARIACurrent", value: (v) => v },
  sort: {
    attribute: "AXSortDirection",
    value: (v) =>
      v === "ascending"
        ? "AXAscendingSortDirection"
        : v === "descending"
          ? "AXDescendingSortDirection"
          : v,
  },
  valuetext: { attribute: "AXValueDescription", value: (v) => v },
}

/**
 * What a live region announces through, by politeness: the AXPriorityKey of
 * the AXAnnouncementRequested Safari posts with AXAnnouncementIsLiveRegionKey
 * and the text in AXAnnouncementKey. Undocumented: Core-AAM gives
 * AXLiveRegionChanged, which carries no text, and Safari 27.2 sent no such
 * notification in a run on 2026-11-16, but this one, which VoiceOver spoke.
 * 10 was seen for polite, and 90 for assertive, from a role=alert that was
 * shown (the error summary without autofocus).
 */
export const AX_LIVE: Record<Politeness, number> = {
  polite: 10,
  assertive: 90,
}

/**
 * The notifications the recorder observes, on its command line: the changes,
 * the announcements, the load, and the focus.
 */
export const AX_EVENTS = [
  ...new Set(Object.values(AX_CHANGES).filter((e): e is string => e !== null)),
  "AXAnnouncementRequested",
  "AXLiveRegionChanged",
  "AXLoadComplete",
  "AXCreated",
]

/**
 * The engines the checks run in, and their names in prose. Chromium and
 * Firefox through AT-SPI (`accessibility/atspi.ts`, where it says why not
 * WebKitGTK), Safari through AX (`accessibility/ax.ts`).
 */
export const ENGINE_NAMES = {
  chromium: "Chromium",
  firefox: "Firefox",
  safari: "Safari",
} as const

export type Engine = keyof typeof ENGINE_NAMES

/**
 * Where a browser does not do what Core-AAM says, the contract requires what
 * it does instead, with the version it was seen in. When the browser starts
 * doing it right, the run goes red and says to remove the line, except for a
 * name marked `unstable`.
 */
export type Deviation = {
  engine: Engine
  /** The contract and the step it applies to, from `deviationAt()`: "dialog:open". */
  at: string
  seen: string
} & (
  | /** A state the spec says must be there, and which this engine leaves out. */
  { missingState: State }
  /** A state the spec says must not be there, and which this engine adds. */
  | { extraState: State }
  /**
   * A change the spec says the engine must send an event for, and which it
   * does not: a state turning on, or the description.
   */
  | { missingChange: State | "description" }
  /**
   * A name the engine computes differently from AccName: for the focused
   * node, with `on: "within"` for the ancestor the step names, or with the
   * selector of an element the step names (`nodes`). `unstable` is for an
   * engine that gives the right name in some runs and this one in others,
   * with the same page: either is taken, and the run cannot say when the
   * deviation is gone, so the line is removed by hand.
   */
  | { name: string; on?: string; unstable?: true }
  /**
   * Text the engine inserts into a live region at a step the contract has
   * `quiet`: a node the component puts back, which the engine takes for a
   * new one, or a dialog the engine announces by its name as it is shown.
   */
  | { extraAnnouncement: string }
  /**
   * What the engine announces at a step with `announce`, in place of the
   * text the contract states.
   */
  | { announcement: string }
)

/**
 * Roles an engine maps differently from Core-AAM, everywhere, or at the
 * steps it names. The contract keeps the WAI-ARIA role; the run accepts the
 * engine's name only for that engine, and fails when the engine starts
 * giving the right one.
 */
export type RoleDeviation = {
  engine: Engine
  role: Role
  /** What the engine's platform calls the role instead. */
  platformRole: string
  /**
   * The steps, as `deviationAt()` gives them, when the deviation belongs to
   * one element rather than the role: a <select> is a combobox, and so is a
   * text field with suggestions, and only the first deviates.
   */
  at?: string[]
  /** The selectors of the elements the steps name, when only they deviate. */
  on?: string[]
  seen: string
}

export const KNOWN_ROLE_DEVIATIONS: RoleDeviation[] = [
  {
    engine: "firefox",
    role: "alert",
    platformRole: "alert",
    seen: "Firefox 150 (Playwright firefox-1522), 2026-10-29: role=alert is ROLE_ALERT, where Core-AAM maps it to ROLE_NOTIFICATION",
  },
  {
    engine: "firefox",
    role: "alertdialog",
    platformRole: "dialog",
    seen: "Firefox 150, 2026-10-29: role=alertdialog on <dialog> is ROLE_DIALOG, where Core-AAM maps alertdialog to ROLE_ALERT",
  },
  {
    engine: "firefox",
    role: "definition",
    platformRole: "paragraph",
    seen: "Firefox 150, 2026-12-04: <dd> is ROLE_PARAGRAPH, where HTML-AAM maps it to the definition role, ROLE_DESCRIPTION_VALUE",
  },
  {
    engine: "safari",
    role: "tab",
    platformRole: "AXRadioButton",
    seen: "Safari 27.2 (macOS 27.2.1), 2026-11-16: role=tab is AXRadioButton without a subrole, where Core-AAM gives AXRadioButton with the subrole AXTabButton. Only its parent, the AXTabGroup, tells it from a radio button",
  },
  {
    engine: "safari",
    role: "combobox",
    platformRole: "AXPopUpButton",
    at: ["select:focus-field", "select:focus-invalid-field"],
    seen: "Safari 27.2 (macOS 27.2.1), 2026-11-16: a <select> shown as a drop-down is AXPopUpButton, where HTML-AAM maps it to the combobox role and the WAI-ARIA mapping, AXComboBox",
  },
]

/** The name of a <dt> and a <dd>, from their content. */
const PAIR_NAMED =
  'WAI-ARIA 1.2 gives term and definition "Name From: author", and the engine names it from its content'

/** Firefox's name for a list item, from its content. */
const LISTITEM_NAMED =
  'WAI-ARIA 1.2 gives listitem "Name From: author", so a list item without aria-label has no name, and Firefox names it from its content'

/**
 * The name of text with `text-transform: uppercase`, as `data-size="xs"` on
 * a heading gives it. Whether VoiceOver spells such a name out is heard in
 * the session with VoiceOver; until then the engine's name is accepted.
 */
const UPPERCASE_NAMED =
  "the name is the text as shown, in capitals from text-transform: uppercase, where the contract has the text as written. AccName takes text content, and CSS Text says text-transform changes only how the text is shown"

export const KNOWN_DEVIATIONS: Deviation[] = [
  {
    engine: "chromium",
    at: "description-list:read-a-pair",
    on: "div:nth-of-type(2) > dt",
    name: "Budget",
    seen: `Chromium (Playwright 1.60), 2026-12-04: ${PAIR_NAMED}`,
  },
  {
    engine: "firefox",
    at: "description-list:read-a-pair",
    on: "div:nth-of-type(2) > dt",
    name: "Budget",
    seen: `Firefox 150, 2026-12-04: ${PAIR_NAMED}`,
  },
  {
    engine: "firefox",
    at: "description-list:read-a-pair",
    on: "div:nth-of-type(2) > dd",
    name: "EB 5,000,000",
    seen: `Firefox 150, 2026-12-04: ${PAIR_NAMED}`,
  },
  {
    engine: "chromium",
    at: "heading:read-the-headings",
    on: ":nth-child(6 of .lt-heading)",
    name: "LAST CHANGED",
    seen: `Chromium (Playwright 1.60), 2026-12-02: ${UPPERCASE_NAMED}`,
  },
  {
    engine: "chromium",
    at: "tag:focus-pressed-tag",
    on: "within",
    name: "SHOW BREAKERS OF KIND",
    seen: `Chromium (Playwright 1.60), 2026-12-02: ${UPPERCASE_NAMED}, here the group's label`,
  },
  {
    engine: "chromium",
    at: "tag:tab-to-next-tag",
    on: "within",
    name: "SHOW BREAKERS OF KIND",
    seen: `Chromium (Playwright 1.60), 2026-12-02: ${UPPERCASE_NAMED}, here the group's label`,
  },
  {
    engine: "firefox",
    at: "heading:read-the-headings",
    on: ":nth-child(6 of .lt-heading)",
    name: "LAST CHANGED",
    seen: `Firefox 150, 2026-12-02: ${UPPERCASE_NAMED}`,
  },
  {
    engine: "firefox",
    at: "tag:focus-pressed-tag",
    on: "within",
    name: "SHOW BREAKERS OF KIND",
    seen: `Firefox 150, 2026-12-02: ${UPPERCASE_NAMED}, here the group's label`,
  },
  {
    engine: "firefox",
    at: "tag:tab-to-next-tag",
    on: "within",
    name: "SHOW BREAKERS OF KIND",
    seen: `Firefox 150, 2026-12-02: ${UPPERCASE_NAMED}, here the group's label`,
  },
  {
    engine: "firefox",
    at: "badge:read-the-list",
    on: "li:nth-child(1)",
    name: "Premium for February Paid",
    seen: `Firefox 150, 2026-12-01: ${LISTITEM_NAMED}`,
  },
  {
    engine: "firefox",
    at: "badge:read-the-list",
    on: "li:nth-child(2)",
    name: "Premium for March Overdue",
    seen: `Firefox 150, 2026-12-01: ${LISTITEM_NAMED}`,
  },
  {
    engine: "firefox",
    at: "breadcrumbs:focus-current-page",
    on: "li:nth-child(2)",
    name: "My claims",
    seen: `Firefox 150, 2026-12-01: ${LISTITEM_NAMED}`,
  },
  {
    engine: "firefox",
    at: "steps:focus-step-before-current",
    on: "li[aria-current]",
    name: "Walls",
    seen: `Firefox 150, 2026-12-13: ${LISTITEM_NAMED}`,
  },
  {
    engine: "firefox",
    at: "list:read-the-lists",
    on: ":nth-child(2 of .lt-list) > li:nth-child(2)",
    name: "2. Set the budget",
    seen: `Firefox 150, 2026-12-01: ${LISTITEM_NAMED}, the number from the marker with it`,
  },
  {
    engine: "firefox",
    at: "label:focus-required-symbol",
    extraState: "invalid",
    seen: 'Firefox 150, 2026-12-01: an empty required input has STATE_INVALID_ENTRY before anyone has touched it, as at field:focus-field. HTML-AAM, the required attribute: "If an element is required, user agents MUST NOT expose the element with an initial invalid state"',
  },
  {
    engine: "firefox",
    at: "label:focus-required-text",
    extraState: "invalid",
    seen: "Firefox 150, 2026-12-01: an empty required input has STATE_INVALID_ENTRY before anyone has touched it, as at label:focus-required-symbol",
  },
  {
    engine: "chromium",
    at: "file-upload:focus-field",
    name: "Upload firmware: No file chosen",
    seen: 'Chromium (Playwright 1.60), 2026-12-01: <input type="file"> is named "Upload firmware: No file chosen", with the chosen files after the label. HTML-AAM 4.1.7, "Other Form Elements Accessible Name Computation", gives the name from the <label> alone',
  },
  {
    engine: "firefox",
    at: "file-upload:focus-field",
    name: "Upload firmware Browse… No files selected.",
    seen: 'Firefox 150, 2026-12-01: <input type="file"> is named "Upload firmware Browse… No files selected.", the label with the button\'s text and the chosen files. HTML-AAM 4.1.7, "Other Form Elements Accessible Name Computation", gives the name from the <label> alone',
  },
  {
    engine: "firefox",
    at: "tabs (aria-labelledby inside aria-labelledby):select-the-second-tab",
    name: "Wrong",
    seen: 'Firefox 150, 2026-10-29: inside an aria-labelledby that is already being followed, Firefox follows another one, and the tab is named "Wrong" where AccName 1.2, step 2B, gives "Enclosures": "if the current node has an aria-labelledby attribute ... and the current node is not already part of an aria-labelledby traversal"',
  },
  {
    engine: "firefox",
    at: "dialog:open",
    missingState: "modal",
    seen: "Firefox 150 (Playwright firefox-1522), 2026-10-29: a <dialog> opened with showModal() has no STATE_MODAL, which Core-AAM maps from the modal dialog's implicit aria-modal",
  },
  {
    engine: "firefox",
    at: "field:focus-field",
    extraState: "invalid",
    seen: 'Firefox 150 (Playwright firefox-1522), 2026-10-29: an empty required input has STATE_INVALID_ENTRY before anyone has touched it, also in a form with novalidate. HTML-AAM, the required attribute: "If an element is required, user agents MUST NOT expose the element with an initial invalid state". A screen reader user in Firefox hears "invalid entry" on a field they have not filled in yet',
  },
  {
    engine: "firefox",
    at: "field:submit-empty",
    missingChange: "invalid",
    seen: "Firefox 150, 2026-10-29: follows from the deviation at field:focus-field. The field was already invalid-entry before the submit, so there is no change to send",
  },
  {
    engine: "firefox",
    at: "field:submit-empty",
    missingChange: "description",
    seen: "Firefox 150, 2026-10-29: when the component wires the error text with aria-describedby, Firefox has the new description when asked, but sends no description change event, which Core-AAM requires for aria-describedby. With the focus staying in the field, Orca says nothing about the error text until the focus moves",
  },
  {
    engine: "safari",
    at: "field:focus-field",
    extraState: "invalid",
    seen: 'Safari 27.2 (macOS 27.2.1), 2026-11-16: an empty required input is AXInvalid true before anyone has touched it, as in Firefox. HTML-AAM, the required attribute: "If an element is required, user agents MUST NOT expose the element with an initial invalid state"',
  },
  {
    engine: "safari",
    at: "label:focus-required-symbol",
    extraState: "invalid",
    seen: "Safari 27.2 (macOS 27.2.1), 2026-12-03: an empty required input is AXInvalid true before anyone has touched it, as at field:focus-field",
  },
  {
    engine: "safari",
    at: "label:focus-required-text",
    extraState: "invalid",
    seen: "Safari 27.2 (macOS 27.2.1), 2026-12-03: an empty required input is AXInvalid true before anyone has touched it, as at label:focus-required-symbol",
  },
  {
    engine: "safari",
    at: "tabs (aria-labelledby on the tab, pointing to a hidden element):select-the-second-tab",
    name: "Attachments",
    unstable: true,
    seen: 'Safari 27.2 (macOS 27.2.1), 2026-12-05: in some runs the tab is named from its content and not from the hidden element its aria-labelledby points to, which AccName 1.2, step 2B, follows even when it is hidden. With the same page and the same rendered markup: wrong in every run one night, right in four of six the next morning. Chromium, Firefox and the core give "Enclosures". The cause, found 2026-12-12 on a page without LO-TEK: when a script gives the link role="tab" after Safari has built the tree, Safari names it from its content, every time, until another attribute that points to an element changes on it. The component writes aria-controls after the role, which puts the name right in most runs; which comes first inside Safari depends on timing',
  },
  {
    engine: "safari",
    at: "field:submit-empty",
    missingChange: "description",
    seen: "Safari 27.2 (macOS 27.2.1), 2026-11-16: when the component wires the error text with aria-describedby, Safari has the new description in AXCustomContent when asked, but sends no AXDescribedByChanged, which Core-AAM gives for aria-describedby, only AXInvalidStatusChanged. Not checked by ear what VoiceOver says",
  },
  {
    engine: "safari",
    at: "accordion:open",
    missingChange: "expanded",
    seen: "Safari 27.2 (macOS 27.2.1), 2026-12-03: AXExpandedChanged is sent for the <details>, and not for its <summary>, which has the focus, as at rows:open",
  },
  {
    engine: "safari",
    at: "rows:open",
    missingChange: "expanded",
    seen: "Safari 27.2 (macOS 27.2.1), 2026-12-03: AXExpandedChanged is sent for the <details>, and not for its <summary>, which has the focus. VoiceOver says that it opened, heard the same day",
  },
  {
    engine: "safari",
    at: "tabs (aria-labelledby inside aria-labelledby):select-the-second-tab",
    name: "Attachments",
    seen: 'Safari 27.2 (macOS 27.2.1), 2026-11-16: when the element that the aria-labelledby of the tab points to has an aria-labelledby of its own, Safari names the tab from its content, "Attachments", where AccName 1.2, step 2B, follows the first and gives "Enclosures". Firefox follows the second, and gives "Wrong"',
  },
  {
    engine: "safari",
    at: "radio:focus-checked-option",
    name: "Lease length",
    on: "within",
    seen: 'Safari 27.2 (macOS 27.2.1), 2026-11-16: a <fieldset> takes its name from the legend without the required marker the stylesheet adds with ::after, "Lease length" where AccName 1.2, step 2F, includes CSS generated content and gives "Lease length *". A <label> with the same marker keeps it',
  },
  {
    engine: "safari",
    at: "radio:arrow-to-next-option",
    name: "Lease length",
    on: "within",
    seen: 'Safari 27.2 (macOS 27.2.1), 2026-11-16: a <fieldset> takes its name from the legend without the required marker the stylesheet adds with ::after, "Lease length" where AccName 1.2, step 2F, includes CSS generated content and gives "Lease length *". The same as at radio:focus-checked-option',
  },
  {
    engine: "safari",
    at: "error-summary (without autofocus):submit-with-an-error",
    announcement: "The form has one error",
    seen: "Safari 27.2 (macOS 27.2.1), 2026-11-16: a named alert that is shown is announced by its name, with AXPriorityKey 90, where Chromium reads the whole box (the comment on the contract). Not run again since the contract states the whole box (2026-12-13)",
  },
  {
    engine: "firefox",
    at: "connection-status (the bar taken out and put back):put-back",
    extraAnnouncement: DEFAULT_TEXTS.connectionOffline,
    seen: "Firefox 150, 2026-11-29: the bar the component puts back during an outage is inserted text in the live region, and Chromium says nothing. The owner decided to keep the repair and say so on the page",
  },
  {
    engine: "safari",
    at: "session-timeout:warn",
    extraAnnouncement: "Your session is ending",
    seen: "Safari 27.2 (macOS 27.2.1, 26B7131), 2026-12-15: the warning's alertdialog, opened with showModal(), is inserted text in a live region by its name, as a named alert that is shown is announced by its name (error-summary above). It is not the status, which stays empty as the warning opens. `quiet` at warn came on 2026-12-13 (d71aa78a) and was run in Chromium and Firefox only; the first Safari run after it was red on this alone",
  },
]
