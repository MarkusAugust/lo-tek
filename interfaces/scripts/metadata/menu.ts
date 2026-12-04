import type { ComponentDoc } from "./shared.js"

// The markup is the popover's, which has the menu as its panel.
export const menu: ComponentDoc = {
  classes: {
    "lt-menu": {
      content: "parts",
      tags: [{ tag: "ul" }],
      parts: {
        item: {
          selector: "> li",
          description:
            "One action: a ghost button, a link that looks like one, or a form with one.",
          content: "free",
          multiple: true,
        },
        group: {
          selector: "> .lt-menu__group",
          description:
            "The item that starts a new group, with a line above it. The list is one list to a screen reader.",
          content: "free",
          multiple: true,
          optional: true,
        },
      },
    },
    "lt-menu__group": {
      content: "free",
      partOf: "lt-menu",
      tags: [{ tag: "li" }],
    },
  },
}
