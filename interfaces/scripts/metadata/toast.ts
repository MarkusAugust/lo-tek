import type { LtToast } from "../../src/components/standalone/toast/lt-toast.js"
import { LT_TOAST_TAG } from "../../src/components/standalone/toast/lt-toast.js"
import { type ComponentDoc, element, number, text } from "./shared.js"

/** Why the toast region takes no name, for each attribute that would give it one. */
const TOAST_UNNAMED =
  "The region has no name: it is not a region a screen reader lists, and the web component announces the messages through a status element of its own."

/** Why the region is no longer live, for each attribute that made it so. */
const TOAST_NOT_LIVE =
  "The region is not live since 1.0: the web component announces each message through a status element of its own, and a live region read each message twice, once with its close button."

export const toast: ComponentDoc = {
  element: element<typeof LtToast>(
    LT_TOAST_TAG,
    "toast",
    "A queue of short messages in the corner of the screen. The messages are created from script with `show(text, { color, duration })`.",
    {
      duration: number(
        "Milliseconds before a message disappears. The default is 6000, and 0 keeps the messages.",
      ),
      "close-label": text(
        'What the close button in each message is called for screen readers. The default is "Close message".',
      ),
    },
    {
      "toast-dismiss": {
        description:
          "A message was closed, by the user, because its time ran out, or with `dismiss()`. `clear()` dispatches none.",
      },
    },
    {
      label: `${TOAST_UNNAMED} Take \`label\` away, and \`aria-label\` with it.`,
      "aria-label": `${TOAST_UNNAMED} Take \`aria-label\` away.`,
      "aria-labelledby": `${TOAST_UNNAMED} Take \`aria-labelledby\` away.`,
      title: `${TOAST_UNNAMED} Take \`title\` away.`,
      role: `${TOAST_NOT_LIVE} Take \`role\` away.`,
      "aria-live": `${TOAST_NOT_LIVE} Take \`aria-live\` away.`,
      "aria-atomic": `${TOAST_NOT_LIVE} Take \`aria-atomic\` away.`,
    },
  ),
  classes: {
    "lt-toast": { content: "none", tags: [{ tag: "lt-toast" }] },
    "lt-toast__message": { content: "free", tags: [{ tag: "div" }] },
    "lt-toast__close": { content: "text", tags: [{ tag: "button" }] },
    "lt-toast__status": { content: "free", tags: [{ tag: "div" }] },
  },
  anatomies: {
    toast: {
      page: "A toast speaks for the whole page, from one place.",
      holes: {},
      nodes: [{ tag: "lt-toast", from: ["toast.host"] }],
    },
  },
  builderParts: {
    toast: { host: null, message: null, close: null },
  },
}
