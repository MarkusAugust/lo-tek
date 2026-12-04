import { ANY, type ComponentDoc } from "./shared.js"

export const errorText: ComponentDoc = {
  classes: {
    "lt-error-text": {
      content: "text",
      tags: [{ tag: "p" }, { tag: "span" }, ANY],
    },
  },
}
