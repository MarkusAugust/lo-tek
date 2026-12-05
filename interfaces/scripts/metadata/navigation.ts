import type { ComponentDoc } from "./shared.js"

export const navigation: ComponentDoc = {
  classes: {
    "lt-navigation": {
      content: "parts",
      tags: [{ tag: "nav" }],
      name: {},
      parts: {
        button: {
          selector: "> button",
          description:
            "The button that opens the menu on a narrow window, with `popovertarget` pointing at the list's id. It is an `lt-button`, and shows only when the places are behind it.",
          content: "text",
          unique: true,
          optional: true,
        },
        list: {
          selector: "> .lt-navigation__list",
          description:
            "The list of places, with an id and `popover`. Without `popover` and the button, the places are in view at every width.",
          content: "parts",
          unique: true,
        },
        link: {
          selector: ".lt-navigation__list a",
          description:
            'The link to a place. The one the user is at has `aria-current="page"`, or `aria-current="true"` when the page is somewhere under it. An icon can come before the text, and a badge after it.',
          content: "text",
          multiple: true,
        },
        heading: {
          selector: ".lt-navigation__heading",
          description:
            "The heading over a group: an item with the heading and a `<ul>` that points at it with `aria-labelledby`.",
          content: "text",
          multiple: true,
          optional: true,
        },
      },
    },
    "lt-navigation__list": {
      content: "parts",
      partOf: "lt-navigation",
      tags: [{ tag: "ul" }],
    },
    "lt-navigation__heading": {
      content: "text",
      partOf: "lt-navigation",
      tags: [{ tag: "span" }, { tag: "p" }, { tag: "h2" }, { tag: "h3" }],
    },
  },
  anatomies: {
    navigation: {
      holes: {
        list: {
          description: "The id of the list the button opens.",
          kind: "id",
        },
        name: {
          description: "What the navigation is, for screen readers.",
          kind: "text",
          example: "Main menu",
        },
        menu: {
          description: "What the button says.",
          content: "text",
          example: "Menu",
        },
        href: {
          description: "Where a place is.",
          kind: "url",
          per: ["place"],
          example: "#",
        },
        text: {
          description: "A place's name.",
          content: "text",
          per: ["place"],
          example: "Place",
        },
      },
      options: { id: { hole: "list" }, label: { hole: "name" } },
      repeats: { place: { min: 1, description: "The places." } },
      nodes: [
        {
          tag: "nav",
          from: ["navigation.nav"],
          children: [
            {
              tag: "button",
              from: ["button", "navigation.button"],
              name: "button",
              settings: ["variant"],
              children: [{ hole: "menu" }],
            },
            {
              tag: "ul",
              from: ["navigation.list"],
              children: [
                {
                  name: "place",
                  description:
                    "A place, the one the user is at, or the one the page is under.",
                  repeat: "place",
                  oneOf: {
                    link: {
                      tag: "li",
                      children: [
                        {
                          tag: "a",
                          attributes: { href: { hole: "href" } },
                          children: [{ hole: "text" }],
                        },
                      ],
                    },
                    current: {
                      tag: "li",
                      children: [
                        {
                          tag: "a",
                          attributes: {
                            href: { hole: "href" },
                            "aria-current": "page",
                          },
                          children: [{ hole: "text" }],
                        },
                      ],
                    },
                    section: {
                      tag: "li",
                      children: [
                        {
                          tag: "a",
                          attributes: {
                            href: { hole: "href" },
                            "aria-current": "true",
                          },
                          children: [{ hole: "text" }],
                        },
                      ],
                    },
                  },
                },
              ],
            },
          ],
        },
      ],
    },
  },
  builderParts: {
    navigation: { nav: null, button: null, list: null },
  },
}
