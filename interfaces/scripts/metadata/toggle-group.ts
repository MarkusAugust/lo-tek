import type { ManifestAnatomyNode } from "../../src/vocabulary/manifest.js"
import { type ComponentDoc, nameHole } from "./shared.js"

/** An option, the same whether the heading shows or not. */
const option: ManifestAnatomyNode = {
  tag: "label",
  from: ["toggleGroup.option"],
  repeat: "option",
  children: [
    {
      tag: "input",
      attributes: {
        type: "radio",
        name: { hole: "name" },
        value: { hole: "value" },
        checked: { hole: "checked" },
      },
    },
    { hole: "label" },
  ],
}

export const toggleGroup: ComponentDoc = {
  classes: {
    "lt-toggle-group": {
      content: "parts",
      // On a <div> the group is the <fieldset> around it, with its heading.
      tags: [{ tag: "fieldset" }, { tag: "div" }],
      name: {},
      parts: {
        legend: {
          selector: "> legend",
          description:
            "What the options choose between, hidden with `lt-sr-only`. It must be there when the class is on the `<fieldset>`. A heading that shows is the `lt-legend` of an `lt-fieldset` around the group instead, and the class is then on a `<div>`.",
          content: "text",
          optional: true,
          unique: true,
        },
        option: {
          selector: ".lt-toggle-group__option",
          description:
            "One option: a `<label>` with the radio button and the text.",
          content: "free",
          multiple: true,
        },
        radio: {
          selector: ".lt-toggle-group__option > input[type='radio']",
          description: "The radio button in each option, with the same `name`.",
          content: "none",
          multiple: true,
        },
      },
    },
    "lt-toggle-group__option": {
      content: "free",
      partOf: "lt-toggle-group",
      tags: [{ tag: "label" }],
    },
  },
  anatomies: {
    toggleGroup: {
      holes: {
        legend: {
          description: "What the group chooses.",
          content: "text",
          example: "View",
        },
        name: {
          ...nameHole,
          description:
            "The name the form sends the picked value under, the same for every option.",
          example: "view",
        },
        value: {
          description: "What an option sends.",
          kind: "value",
          per: ["option"],
          example: "all",
        },
        label: {
          description: "What an option says.",
          content: "text",
          per: ["option"],
          example: "All",
        },
        checked: {
          description: "The option is picked.",
          kind: "flag",
          per: ["option"],
        },
      },
      repeats: { option: { min: 2, description: "The options." } },
      nodes: [
        {
          name: "heading",
          description:
            "Hidden, and read by screen readers, or shown over the options.",
          oneOf: {
            hidden: {
              tag: "fieldset",
              from: ["toggleGroup"],
              children: [
                {
                  tag: "legend",
                  from: ["srOnly"],
                  children: [{ hole: "legend" }],
                },
                option,
              ],
            },
            shown: {
              tag: "fieldset",
              from: ["fieldset"],
              children: [
                {
                  tag: "legend",
                  from: ["legend"],
                  children: [{ hole: "legend" }],
                },
                { tag: "div", from: ["toggleGroup"], children: [option] },
              ],
            },
          },
        },
      ],
    },
  },
}
