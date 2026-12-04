import type { ComponentDoc } from "./shared.js"

export const descriptionList: ComponentDoc = {
  classes: {
    "lt-description-list": {
      content: "parts",
      tags: [{ tag: "dl" }],
      parts: {
        pair: {
          selector: "> div",
          description:
            "The `<div>` around a label and its value. The layout is the pair's, so it is needed.",
          content: "parts",
          multiple: true,
        },
        label: {
          selector: "> div > dt",
          description: "The label, one or more for each value.",
          content: "text",
          multiple: true,
        },
        value: {
          selector: "> div > dd",
          description:
            'The value, one or more for each label. `data-align="end"` puts an amount at the end of the line.',
          content: "free",
          multiple: true,
        },
      },
    },
  },
  anatomies: {
    descriptionList: {
      holes: {
        label: {
          description: "What the value is.",
          content: "text",
          per: ["pair"],
          example: "Budget",
        },
        value: {
          description: "The value.",
          content: "free",
          per: ["pair"],
          example: "EB 5,000,000",
        },
      },
      repeats: {
        pair: { min: 1, description: "The labels, with a value each." },
      },
      nodes: [
        {
          tag: "dl",
          from: ["descriptionList"],
          children: [
            {
              tag: "div",
              repeat: "pair",
              children: [
                { tag: "dt", children: [{ hole: "label" }] },
                { tag: "dd", children: [{ hole: "value" }] },
              ],
            },
          ],
        },
      ],
    },
  },
}
