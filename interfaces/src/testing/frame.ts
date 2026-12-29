/**
 * Another document of the same origin, to move a component into, as an app
 * does with an `<iframe>` or a Document Picture-in-Picture window, which
 * cannot be opened in a headless browser.
 */
export async function frameDocument(): Promise<Document> {
  const frame = document.createElement("iframe")
  document.body.append(frame)
  await new Promise((resolve) => requestAnimationFrame(resolve))
  return frame.contentDocument as Document
}

let keeps: Promise<boolean> | undefined

/**
 * Whether the browser keeps a custom element what it is when it is moved
 * into another document. Asked of the browser with an element of its own.
 *
 * Undocumented: Firefox 150 (2026-12-13) gives an element adopted into an
 * iframe's document the prototype of a plain element there, so the
 * component's methods are gone and its callbacks throw. Chromium 148 and
 * WebKit 26.4 keep it, and so does Firefox 155 (2026-12-22).
 */
export function keepsComponents(): Promise<boolean> {
  keeps ??= (async () => {
    class Probe extends HTMLElement {
      probe(): boolean {
        return true
      }
    }
    customElements.define("lt-adoption-probe", Probe)
    const into = await frameDocument()
    const probe = document.createElement("lt-adoption-probe")
    document.body.append(probe)
    into.body.append(probe)
    const moved = into.body.lastElementChild as Partial<Probe> | null
    const kept = typeof moved?.probe === "function"
    into.defaultView?.frameElement?.remove()
    return kept
  })()
  return keeps
}
