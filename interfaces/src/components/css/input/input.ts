import {
  attributes,
  createGuard,
  type FieldState,
  fieldStates,
  isFieldState,
  type NonDefaultFieldState,
} from "../shared.js"

/** Types this entry point is written with, so they can be imported from it. */
export type { FieldState, NonDefaultFieldState } from "../shared.js"

export const INPUT_CLASS = "lt-input" as const

export const inputTypes = [
  "text",
  "password",
  "email",
  "number",
  "date",
  "datetime-local",
  "week",
  "month",
  "tel",
  "url",
  "search",
  "time",
] as const

export type InputType = (typeof inputTypes)[number]

export type InputOptions = {
  /** The HTML type. Set as `type`, and decides the icon. Default: `text`. */
  type?: InputType
  /** Validation state. Default: `default`. */
  state?: FieldState
}

export type InputAttributes = {
  class: typeof INPUT_CLASS
  type: InputType
  "data-state"?: NonDefaultFieldState
  "aria-invalid"?: "true"
}

/**
 * The attributes for a text field.
 *
 * `type` is the HTML type, and a date or time field gets its icon from it.
 *
 * ```ts
 * <input {...input({ type: "date", state: "invalid" })} />
 * ```
 */
export const input = Object.assign(
  ({ type = "text", state = "default" }: InputOptions = {}): InputAttributes =>
    attributes({
      class: INPUT_CLASS,
      type,
      "data-state": state === "default" ? undefined : state,
      "aria-invalid": state === "invalid" ? ("true" as const) : undefined,
    }),
  {
    types: inputTypes,
    isType: createGuard(inputTypes),
    states: fieldStates,
    isState: isFieldState,
  },
)
