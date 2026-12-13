/**
 * Shared building blocks for the component API.
 *
 * Each component exports one function that takes an object of options and
 * returns the attributes you spread onto the element. The shape is the same
 * for all of them, so you only need to learn it once.
 */

/**
 * The attributes each set manages, including those that are off right now.
 *
 * `attributes()` drops the keys without a value, and with them the record of
 * which attributes the builder function has a say in. `setAttributes` needs
 * exactly that: `lt.switchControl()` manages `disabled` and must be able to remove
 * it, while `lt.button()` has never written it and must leave it alone.
 *
 * The list is on the set, under a key that is not enumerable, so spreading,
 * `Object.keys`, JSON and React see the same as before. It is not in a map
 * in this module: a copy from `lotek takeover` has its own copy of this
 * file, and the package's `setAttributes` and `/react` must read the sets the
 * copy makes, and the other way round. Two versions of the package in one
 * app read each other's sets the same way. `Symbol.for` gives the same key in
 * every module, so the name of the key can never change: a copy made today
 * reads it as it is spelled here.
 */
const MANAGED = Symbol.for("lotek.managed")

/** The names the set manages, or `undefined` for a set we did not create. */
export function managedNames(set: object): readonly string[] | undefined {
  const names = (set as { [MANAGED]?: unknown })[MANAGED]
  return Array.isArray(names) ? names : undefined
}

/**
 * Gives a set rewritten from another the same managed names.
 *
 * `/react` renames `class` to `className` in a new object, and the new object
 * had no list. `lt.setAttributes` from there then only cleaned up
 * `data-*`, and `aria-invalid` stayed after the field was corrected. The
 * names are given as they are spelled in the new set.
 *
 * For `/react` and other entry points that rewrite the sets, not for apps: a
 * set from `lt.*` is already managed.
 */
export function rememberManaged(set: object, names: readonly string[]): void {
  Object.defineProperty(set, MANAGED, {
    value: names,
    enumerable: false,
    configurable: true,
    writable: true,
  })
}

/**
 * The attributes where `true` and `false` are values and not on and off: the
 * ARIA states and properties whose value can be the word, and the four in the
 * HTML standard. Without a value, or left out, they mean something else:
 * `aria-expanded=""` counts as missing. `lt.toHtml` and `lt.setAttributes`
 * write the word for these. The other `aria-*` hold ids, text or numbers, and
 * `false` takes them away: `aria-describedby="false"` would point at an
 * element with the id `false`.
 *
 * Documented: https://www.w3.org/TR/wai-aria-1.2/#state_prop_def, the "Value"
 * of each (true/false, tristate, or a token list that has true and false).
 */
const WORD_VALUED = new Set([
  "aria-atomic",
  "aria-busy",
  "aria-checked",
  "aria-current",
  "aria-disabled",
  "aria-expanded",
  "aria-grabbed",
  "aria-haspopup",
  "aria-hidden",
  "aria-invalid",
  "aria-modal",
  "aria-multiline",
  "aria-multiselectable",
  "aria-pressed",
  "aria-readonly",
  "aria-required",
  "aria-selected",
  "contenteditable",
  "draggable",
  "spellcheck",
  "writingsuggestions",
])
export const isWordValued = (name: string): boolean =>
  WORD_VALUED.has(name.toLowerCase())

/**
 * Removes attributes without a value, so `{...spread}` does not set empty
 * fields.
 *
 * When the set builds on another, as `lt.search()` does on `lt.input()`, the
 * other is passed in as `based`. The spread has already lost the keys that
 * were off, and without this the search field only managed `data-state` when
 * it happened to be set: it could be set, but not removed.
 */
export function attributes<T extends Record<string, unknown>>(
  values: T,
  ...based: object[]
): T {
  const result = {} as T
  for (const [name, value] of Object.entries(values)) {
    if (value !== undefined) {
      ;(result as Record<string, unknown>)[name] = value
    }
  }
  const names = new Set(Object.keys(values))
  for (const set of based) {
    for (const name of managedNames(set) ?? []) names.add(name)
  }
  rememberManaged(result, [...names])
  return result
}

/** Creates a type guard for a list of allowed strings. */
export function createGuard<T extends string>(allowed: readonly T[]) {
  return (value: string): value is T =>
    (allowed as readonly string[]).includes(value)
}

/**
 * Validation state for form controls.
 *
 * Input, textarea and select each had an identical type of their own. Now
 * there is one, so a value can pass between them without conversion.
 */
export const fieldStates = ["default", "invalid", "success"] as const
export type FieldState = (typeof fieldStates)[number]
export type NonDefaultFieldState = Exclude<FieldState, "default">
export const isFieldState = createGuard(fieldStates)

/** How a required field is marked in its label. */
export const requiredMarkers = ["symbol", "text"] as const
export type RequiredMarker = (typeof requiredMarkers)[number]
export const isRequiredMarker = createGuard(requiredMarkers)

/**
 * Warns once per message, in the console.
 *
 * The builder functions are pure functions without an element to attach the
 * message to, so they cannot use `warnAboutMarkup`. The deduplication is
 * needed all the same: an app that renders a list of fields would otherwise
 * say the same thing per field and per render.
 */
const said = new Set<string>()

export function warnOnce(message: string): void {
  if (typeof console === "undefined" || said.has(message)) return
  said.add(message)
  console.warn(message)
}

let idCounter = 0

/**
 * Creates an id that is unique within the document.
 *
 * Safe only when the markup is rendered once. When the same field is rendered
 * both on a server and in the browser, the two runs give two different ids,
 * and the wiring is broken until the framework has corrected it.
 */
export function createFieldId(): string {
  idCounter += 1
  return `lt-field-${idCounter}-${Math.random().toString(36).slice(2, 8)}`
}

/**
 * The keys a builder function creates ids from, checked.
 *
 * A key is the same as `key` in React: a fixed value from the data, such as
 * a record id. The id is the same on every render, and a server update
 * recognises the element. An index is not a key: if the server inserts a row
 * first, the same index points to something else.
 *
 * Throws, instead of warning and creating a fallback as `idOrFallback` does:
 * an empty key, one with whitespace or two identical ones give ids that are
 * empty, invalid or identical, and there is no fallback that is right.
 * Whitespace is what JavaScript counts as whitespace (`\s`), which the
 * Kotlin version spells out.
 */
export function checkedKeys(builder: string, keys: unknown): string[] {
  if (!Array.isArray(keys)) {
    throw new Error(
      `${builder}: keys is missing. Pass a list with one key per element, taken from the data, such as a record id.`,
    )
  }
  const seen = new Set<string>()
  for (const key of keys) {
    if (typeof key !== "string") {
      throw new Error(
        `${builder}: a key in keys is not a string but ${typeof key}. The keys become ids; turn numbers into strings, as in String(recordId).`,
      )
    }
    if (key === "") {
      throw new Error(
        `${builder}: a key in keys is empty. The keys become ids, and each must be a fixed value from the data.`,
      )
    }
    if (/\s/.test(key)) {
      throw new Error(
        `${builder}: the key "${key}" contains whitespace. The keys become ids, and an id cannot contain whitespace.`,
      )
    }
    if (seen.has(key)) {
      throw new Error(
        `${builder}: the key "${key}" appears twice in keys. The keys become ids, and two equal ids point to the same element.`,
      )
    }
    seen.add(key)
  }
  return keys
}

/**
 * The ids a builder function writes, checked: one with whitespace throws,
 * with the name of the option.
 *
 * `aria-describedby`, `aria-labelledby` and `aria-controls` are lists of ids
 * split on whitespace, so an id `"a b"` became `aria-describedby="a b-help"`,
 * which names "a" and "b-help", and the help text was never read. An id
 * cannot contain whitespace in HTML anyway. Whitespace is what JavaScript
 * counts as whitespace (`\s`), as for the keys. HTML splits an id list only
 * on ASCII whitespace, but Chromium splits it on U+3000, U+000B and most of
 * the rest too, and gave no description for such an id (Chromium 148,
 * 2026-12-13), and `joinDescribedBy` splits on all of `\s`.
 *
 * Every builder function that writes an id calls it, in the order of its
 * options, and `Lt` in Kotlin throws the same message in the same order.
 * The web components never call it: they read the ids the server wrote, and
 * a component that throws breaks the page instead of the wiring.
 * `computeFieldAttributes`, which `<lt-field>` applies to the markup, does
 * not check either. An id left out, empty or only whitespace is not checked
 * here: it counts as none, and `idOrFallback` makes one.
 */
export function checkedIds(
  builder: string,
  ids: Record<string, string | undefined>,
): void {
  for (const [option, id] of Object.entries(ids)) {
    if (typeof id === "string" && id.trim() !== "" && /\s/.test(id)) {
      throw new Error(
        `${builder}: the ${option} "${id}" contains whitespace. An id cannot contain whitespace, and an attribute that lists ids, such as aria-describedby, reads it as several.`,
      )
    }
  }
}

/**
 * The id the builder function received, or a fallback with a warning.
 *
 * Every builder function that takes an id requires it in the type. That is
 * not enough on its own: a consumer without TypeScript sees no type, and
 * plain HTML with `<script type="module">` is a first-class way to use
 * LO-TEK. Without the fallback the ids became strings like `undefined-list`,
 * `aria-controls` pointed there, and the wiring was broken in a way that
 * looked valid.
 *
 * The empty string counts as no id. `lt.field({ id: "" })` gave `for=""` and
 * `help.id="-help"`, the same problem without anything saying so.
 *
 * The name of the builder function is in the message. Without it the
 * suggestion field said "lt.field()" and sent the developer to the wrong
 * place.
 */
export function idOrFallback(
  builder: string,
  id: string | undefined,
  option = "id",
): string {
  if (typeof id === "string" && id.trim() !== "") return id

  warnOnce(
    `${builder}: no ${option} given, so a random one is created, and two runs ` +
      "create two different ones. Rendered on a server and in the browser, the " +
      "wiring points to something that does not exist, and a server that sends " +
      "the region again with a new id makes the morph replace the elements and " +
      `lose what the user did in them. Pass ${option}, in React from useId().`,
  )
  return createFieldId()
}
