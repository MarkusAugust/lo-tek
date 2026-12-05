import type { ComponentDoc } from "./shared.js"

export const button: ComponentDoc = {
  classes: {
    "lt-button": {
      content: "text",
      tags: [
        { tag: "button" },
        { tag: "a", requires: ["href"] },
        {
          tag: "a",
          attributes: {
            role: ["link"],
            tabindex: ["0"],
            "aria-disabled": ["true"],
          },
        },
        { tag: "summary" },
        { tag: "input", attributes: { type: ["submit", "button", "reset"] } },
      ],
    },
  },
  anatomies: {
    button: {
      holes: {
        label: {
          description: "What the button does.",
          content: "text",
          example: "Order the job",
        },
        name: {
          description: "What the button does, for screen readers.",
          kind: "text",
          example: "Delete ticket #0331",
        },
        paths: {
          description: "The icon's paths, on a 24 by 24 grid.",
          content: "svg",
          example: '<path d="M12 5v14M5 12h14" />',
        },
        disabled: {
          description: "The button cannot be pressed.",
          kind: "flag",
        },
      },
      options: { iconOnly: { choice: "kind", alternative: "icon" } },
      nodes: [
        {
          name: "kind",
          description: "A text, or an icon alone.",
          oneOf: {
            text: {
              tag: "button",
              from: ["button"],
              attributes: { disabled: { hole: "disabled" } },
              children: [{ hole: "label" }],
            },
            icon: {
              tag: "button",
              from: ["button"],
              attributes: {
                "aria-label": { hole: "name" },
                disabled: { hole: "disabled" },
              },
              children: [
                {
                  tag: "svg",
                  from: ["icon"],
                  attributes: {
                    viewBox: "0 0 24 24",
                    fill: "none",
                    stroke: "currentColor",
                    "stroke-width": "2",
                  },
                  children: [{ hole: "paths" }],
                },
              ],
            },
          },
        },
      ],
    },
  },
}
