import { attributes } from "../../css/shared.js"

/**
 * The class on the host, that is, the region the messages are in.
 *
 * Until 0.28.0 this was the class on each message, and the region was styled
 * by its element name. Registered under another name, with
 * `defineLtToast("my-toast")`, it then lost its position.
 */
export const TOAST_CLASS = "lt-toast" as const
export const TOAST_MESSAGE_CLASS = "lt-toast__message" as const
export const TOAST_CLOSE_CLASS = "lt-toast__close" as const
/**
 * The element the web component announces each message through, hidden
 * from sight. It makes and owns it, with the first message; no markup
 * writes it, and one copied with the region is taken over.
 */
export const TOAST_STATUS_CLASS = "lt-toast__status" as const

export type ToastOptions = {
  /**
   * The screen reader name of the close button in each message. Default:
   * "Close message". `closeLabel` in `show()` overrides it for one message.
   */
  closeLabel?: string
}

export type ToastAttributes = {
  host: {
    class: typeof TOAST_CLASS
    "close-label"?: string
    "data-ignore-morph": ""
  }
  message: { class: typeof TOAST_MESSAGE_CLASS }
  close: { class: typeof TOAST_CLOSE_CLASS }
}

/**
 * The attributes for the toast region.
 *
 * The region is not a live region. Before 1.0 it was `role="status"`, and
 * each message was announced as it was added, its close button with it: a
 * screen reader read "Close message", or "×", after every message. The web
 * component now announces the text of each message through a status
 * element of its own, hidden from sight, and the visible messages with
 * their buttons are not read out as they come.
 *
 * `data-ignore-morph` is not optional. `<lt-toast>` creates and removes its
 * message elements inside the region, and without the attribute the Datastar
 * morph tears them away at the next patch, because the server's version of
 * the region is empty. The attribute must be in the HTML the server sends:
 * the component cannot set it on itself, since the morph reads it from the
 * server's node.
 */
export const toast = ({ closeLabel }: ToastOptions = {}): ToastAttributes => ({
  host: attributes({
    class: TOAST_CLASS,
    "close-label": closeLabel,
    "data-ignore-morph": "" as const,
  }),
  message: attributes({ class: TOAST_MESSAGE_CLASS }),
  close: attributes({ class: TOAST_CLOSE_CLASS }),
})
