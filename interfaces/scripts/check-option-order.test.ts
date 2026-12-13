import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import {
  checkOptionOrder,
  kotlinParameters,
  type ManifestOption,
  type Parameter,
  parameterFaults,
  RELEASED_OPTION_ORDER,
  recordFile,
} from "./check-option-order"

const option = (
  name: string,
  kind: string,
  required = false,
  values?: string[],
): ManifestOption => ({
  name,
  required,
  type: values ? { kind, values } : { kind },
})

const manifestOf = (builders: Record<string, ManifestOption[]>) => ({
  builders: Object.entries(builders).map(([name, options]) => ({
    name,
    options,
  })),
})

const parameter = (
  name: string,
  type: string,
  required = false,
): Parameter => ({
  name,
  type,
  required,
})

// 0.51.0's lt.sessionTimeout(), before `descriptionId`.
const sessionTimeout051 = [
  option("titleId", "text", true),
  option("warnAt", "number"),
  option("expiresAt", "number"),
  option("activityInterval", "number"),
]
const released = kotlinParameters(
  manifestOf({ sessionTimeout: sessionTimeout051 }),
)

// lt.navigation() and lt.tabs() as they are released.
const navigation = [
  option("id", "text", true),
  option("label", "text", true),
  option("orientation", "values", false, ["horizontal", "vertical"]),
  option("fold", "values", false, ["md", "lg"]),
]
const tabs = [
  option("id", "text", true),
  option("keys", "textList", true),
  option("label", "text", true),
]

describe("the Kotlin parameters, as GenerateApi.kt writes them", () => {
  test("put the required options first, then the manifest's order", () => {
    const parameters = kotlinParameters(
      manifestOf({
        suggestion: [
          option("help", "flag"),
          option("id", "text", true),
          option("keys", "textList", true),
          option("open", "flag"),
        ],
      }),
    )
    expect(parameters.suggestion.map((p) => p.name)).toEqual([
      "id",
      "keys",
      "help",
      "open",
    ])
  })

  test("map each kind of option to its Kotlin type", () => {
    const parameters = kotlinParameters(
      manifestOf({
        field: [
          option("id", "text", true),
          option("help", "flag"),
          option("describedBy", "textList"),
          option("required", "values", false, ["asterisk", "text"]),
          option("state", "values", false, ["error"]),
        ],
        avatar: [option("size", "values", false, ["sm", "lg"])],
        progress: [option("value", "number")],
      }),
    )
    expect(parameters.field).toEqual([
      parameter("id", "String", true),
      parameter("help", "Boolean"),
      parameter("describedBy", "List<String>"),
      parameter("required", "RequiredMarker"),
      parameter("state", "FieldState"),
    ])
    expect(parameters.avatar).toEqual([parameter("size", "AvatarSize")])
    expect(parameters.progress).toEqual([parameter("value", "Number")])
  })
})

describe("the released Kotlin parameters", () => {
  test("rejects a new option in the middle, which moves the ones after it", () => {
    const faults = parameterFaults(
      released,
      kotlinParameters(
        manifestOf({
          sessionTimeout: [
            sessionTimeout051[0],
            option("descriptionId", "text"),
            ...sessionTimeout051.slice(1),
          ],
        }),
      ),
    )
    expect(faults).toHaveLength(1)
    expect(faults[0]).toContain(
      "Lt.sessionTimeout(): `warnAt` was parameter 2 and is now parameter 3",
    )
    expect(faults[0]).toContain("Declare a new option after activityInterval")
  })

  test("takes a new optional option after the released ones", () => {
    expect(
      parameterFaults(
        released,
        kotlinParameters(
          manifestOf({
            sessionTimeout: [
              ...sessionTimeout051,
              option("descriptionId", "text"),
            ],
          }),
        ),
      ),
    ).toEqual([])
  })

  test("rejects a new required option, which every released call leaves out", () => {
    const faults = parameterFaults(
      released,
      kotlinParameters(
        manifestOf({
          sessionTimeout: [
            ...sessionTimeout051,
            option("descriptionId", "text", true),
          ],
        }),
      ),
    )
    expect(faults.join("\n")).toContain("`descriptionId` is new and required")
  })

  test("rejects two released options that change places", () => {
    const faults = parameterFaults(
      released,
      kotlinParameters(
        manifestOf({
          sessionTimeout: [
            sessionTimeout051[0],
            sessionTimeout051[2],
            sessionTimeout051[1],
            sessionTimeout051[3],
          ],
        }),
      ),
    )
    expect(faults[0]).toContain(
      "`warnAt` was parameter 2 and is now parameter 3",
    )
  })

  test("rejects a required option made optional, which moves it after the required ones", () => {
    const before = kotlinParameters(manifestOf({ navigation, tabs }))
    const after = kotlinParameters(
      manifestOf({
        navigation: [option("id", "text"), ...navigation.slice(1)],
        tabs: [option("id", "text"), ...tabs.slice(1)],
      }),
    )
    const faults = parameterFaults(before, after)
    expect(faults).toHaveLength(2)
    expect(faults[0]).toContain(
      "Lt.navigation(): `id` was parameter 1 and is now parameter 2, since it is now optional",
    )
    expect(faults[0]).toContain("the required options come first")
    expect(faults[1]).toContain(
      "Lt.tabs(): `id` was parameter 1 and is now parameter 3, since it is now optional",
    )
  })

  test("rejects a required option made optional in the same place", () => {
    const faults = parameterFaults(
      kotlinParameters(manifestOf({ term: [option("id", "text", true)] })),
      kotlinParameters(manifestOf({ term: [option("id", "text")] })),
    )
    expect(faults).toHaveLength(1)
    expect(faults[0]).toContain(
      "Lt.term(): `id` was required (`String`) and is now optional (`String?`)",
    )
  })

  test("rejects an option of another type, in the same place", () => {
    const faults = parameterFaults(
      released,
      kotlinParameters(
        manifestOf({
          sessionTimeout: [
            sessionTimeout051[0],
            option("warnAt", "text"),
            ...sessionTimeout051.slice(2),
          ],
        }),
      ),
    )
    expect(faults).toHaveLength(1)
    expect(faults[0]).toContain(
      "Lt.sessionTimeout(): `warnAt` was `Number?` and is now `String?`",
    )
    expect(faults[0]).toContain("NoSuchMethodError")
  })

  test("rejects an enum that is renamed", () => {
    const faults = parameterFaults(
      { avatar: [parameter("size", "Size")] },
      kotlinParameters(
        manifestOf({ avatar: [option("size", "values", false, ["sm"])] }),
      ),
    )
    expect(faults[0]).toContain("`size` was `Size?` and is now `AvatarSize?`")
  })

  test("takes a new value of an enum, which keeps its name", () => {
    const before = kotlinParameters(
      manifestOf({ avatar: [option("size", "values", false, ["sm"])] }),
    )
    const after = kotlinParameters(
      manifestOf({ avatar: [option("size", "values", false, ["sm", "xl"])] }),
    )
    expect(parameterFaults(before, after)).toEqual([])
  })

  test("rejects a released option that is gone or renamed", () => {
    const faults = parameterFaults(
      released,
      kotlinParameters(
        manifestOf({
          sessionTimeout: [
            ...sessionTimeout051.slice(0, 2),
            option("expiresIn", "number"),
            sessionTimeout051[3],
          ],
        }),
      ),
    )
    expect(faults[0]).toContain("`expiresAt` is gone or has a new name")
    expect(faults[0]).toContain("only in a major version")
  })

  test("rejects a released builder function that is gone", () => {
    expect(parameterFaults(released, {})[0]).toContain(
      "Lt.sessionTimeout() was released, and is gone",
    )
  })

  test("takes a new builder function in any order", () => {
    expect(
      parameterFaults(released, {
        ...released,
        tableScroll: [
          parameter("label", "String"),
          parameter("axis", "TableScrollAxis"),
        ],
      }),
    ).toEqual([])
  })

  /*
   * A builder function without options had no line in the record, and the
   * loop goes through the record, so a required option on lt.tooltip(),
   * which takes Lt.tooltip() away, passed as a new builder function, and
   * so did removing it.
   */
  test("rejects a required option on a released builder function without options", () => {
    const faults = parameterFaults(
      { tooltip: [] },
      kotlinParameters(manifestOf({ tooltip: [option("id", "text", true)] })),
    )
    expect(faults).toHaveLength(1)
    expect(faults[0]).toContain("Lt.tooltip(): `id` is new and required")
  })

  test("takes a new optional option on a released builder function without options", () => {
    expect(
      parameterFaults(
        { tooltip: [] },
        kotlinParameters(manifestOf({ tooltip: [option("id", "text")] })),
      ),
    ).toEqual([])
  })

  test("rejects a released builder function without options that is gone", () => {
    expect(parameterFaults({ tooltip: [] }, {})[0]).toContain(
      "Lt.tooltip() was released, and is gone",
    )
  })

  test("names a new builder function without options as new", () => {
    const result = checkOptionOrder(
      released,
      manifestOf({ sessionTimeout: sessionTimeout051, tooltip: [] }),
    )
    expect(result.faults).toEqual([])
    expect(result.summary).toContain("New since the release: tooltip.")
  })

  test("stops on a record that lists nothing, since nothing was compared", () => {
    const result = checkOptionOrder({}, manifestOf({ navigation }))
    expect(result.faults.join("\n")).toContain("lists no options")
  })
})

describe("the record", () => {
  test("keeps descriptionId after the options 0.51.0 had", () => {
    expect(RELEASED_OPTION_ORDER.sessionTimeout).toEqual([
      ...released.sessionTimeout,
      parameter("descriptionId", "String"),
    ])
  })

  test("lists the builder functions without options, with no parameters", () => {
    expect(RELEASED_OPTION_ORDER.tooltip).toEqual([])
    expect(RELEASED_OPTION_ORDER.srOnly).toEqual([])
  })

  test("as prepare-version writes it, lists every builder function, also one without options", () => {
    const current = {
      button: [parameter("variant", "ButtonVariant")],
      spinner: [],
    }
    expect(JSON.parse(recordFile(current))).toEqual(current)
  })
})

/*
 * `prepare-version --without-safari` skips the build, where the check runs,
 * and the clean tree, and then froze the record from the source as it was,
 * so a reordering could be released. It now checks the source itself, before
 * the Safari check and before it writes anything, and writes the record
 * from what it checked.
 */
describe("prepare-version", () => {
  const source = readFileSync(
    fileURLToPath(new URL("./prepare-version.ts", import.meta.url)),
    "utf8",
  )
  const at = (text: string | RegExp) => {
    const index =
      typeof text === "string" ? source.indexOf(text) : source.search(text)
    expect(index).toBeGreaterThan(-1)
    return index
  }

  test("checks the options on every path, before it writes anything", () => {
    const check = at(/checkOptionOrder\(\s*RELEASED_OPTION_ORDER/)
    expect(check).toBeLessThan(at("if (withoutSafari !== undefined)"))
    expect(check).toBeLessThan(at("await Bun.write("))
    expect(check).toBeLessThan(at("writeFileSync("))
  })

  test("writes the record from what it checked", () => {
    expect(source).toContain("recordFile(order.current)")
  })
})
