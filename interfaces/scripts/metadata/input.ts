import type { ComponentDoc } from "./shared.js"

export const input: ComponentDoc = {
  classes: {
    "lt-input": {
      content: "none",
      tags: [{ tag: "input" }],
      removed: {
        "data-variant":
          "A date or time field gets its icon from `type`. Take `data-variant` away.",
      },
    },
  },
}
