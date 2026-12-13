/**
 * The shared memory of who wrote an attribute, as the web components use it.
 *
 * The question "is this the server's word or my own echo?" was answered in
 * seven ways across the components, and the model tests found bugs in five
 * classes there. `ownership()` answers it once. These cases are the rule
 * itself; whether a component uses it right is in the component's tests.
 */
import { describe, expect, it, vi } from "vitest"
import {
  derivedParts,
  hasName,
  isServerControlled,
  nameFromHeading,
  ownership,
  ownParts,
  READS,
  rememberedId,
  restoreModalOpen,
  reveal,
  stillMarked,
  WRITTEN,
  warnAboutMarkup,
  watcher,
} from "./host-element"

const node = (html: string) => {
  const holder = document.createElement("div")
  holder.innerHTML = html
  return holder.firstElementChild as HTMLElement
}

describe("ownership", () => {
  it("reads what another host wrote on a node as its own, and a host that starts over reads none of its earlier writes", () => {
    const first = {}
    const second = {}
    const tab = node(`<a></a>`)
    ownership(first).write(tab, "aria-selected", "true", {
      server: "false",
      mark: true,
    })
    // The node moved to the second host: the first host's write is a
    // component's, and the server's word stands behind it.
    const moved = ownership(second)
    expect(moved.knows(tab, "aria-selected")).toBe(true)
    expect(moved.serverWord(tab, "aria-selected")).toBe("false")
    // The first host with a new memory, as tabs starts over, has not seen it.
    const again = ownership(first)
    expect(again.knows(tab, "aria-selected")).toBe(false)
    expect(again.serverWord(tab, "aria-selected")).toBe("true")
  })

  it("takes what stands on a node it never wrote as the server's word", () => {
    const own = ownership({})
    const control = node(`<input aria-invalid="true">`)
    expect(own.knows(control, "aria-invalid")).toBe(false)
    expect(own.serverWord(control, "aria-invalid")).toBe("true")
  })

  it("does not take its own echo for the server's word", () => {
    const own = ownership({})
    const control = node(`<input>`)
    own.write(control, "aria-invalid", "true", { server: null, mark: true })
    expect(control.getAttribute("aria-invalid")).toBe("true")
    expect(own.knows(control, "aria-invalid")).toBe(true)
    expect(own.serverWord(control, "aria-invalid")).toBe(null)
  })

  it("without the mark, a value that differs from its own is the server's, and its own is not", () => {
    const own = ownership({})
    const entry = node(`<div></div>`)
    own.write(entry, "aria-details", "entry-1", { server: null })
    expect(entry.hasAttribute(WRITTEN)).toBe(false)
    expect(own.serverWord(entry, "aria-details")).toBe(null)
    entry.setAttribute("aria-details", "entry-2")
    expect(own.serverWord(entry, "aria-details")).toBe("entry-2")
  })

  it("takes the same value for the server's word once a morph has removed the mark", () => {
    const own = ownership({})
    const control = node(`<input>`)
    own.write(control, "aria-invalid", "true", { server: null, mark: true })
    // A morph from the server sends aria-invalid="true" itself, and removes
    // the mark it never sends.
    control.removeAttribute(WRITTEN)
    expect(own.serverWord(control, "aria-invalid")).toBe("true")
  })

  it('compares a flag by presence, so disabled="disabled" is the same', () => {
    const own = ownership({})
    const control = node(`<input>`)
    own.write(control, "disabled", "", {
      server: null,
      mark: true,
      flag: true,
    })
    control.setAttribute("disabled", "disabled")
    expect(own.serverWord(control, "disabled", { flag: true })).toBe(null)
  })

  it("marks nothing when it writes what the server said", () => {
    const own = ownership({})
    const control = node(`<input aria-invalid="true">`)
    const records: MutationRecord[] = []
    const observer = new MutationObserver((r) => records.push(...r))
    observer.observe(control, { attributes: true })
    own.write(control, "aria-invalid", "true", { server: "true", mark: true })
    records.push(...observer.takeRecords())
    observer.disconnect()
    expect(control.hasAttribute(WRITTEN)).toBe(false)
    expect(records.map((r) => r.attributeName)).toEqual([])
    expect(own.written(control, "aria-invalid")).toBe("true")
  })

  it("can compare by presence and still write the value, as data-optional on a label", () => {
    const own = ownership({})
    const label = node(`<label data-optional="true"></label>`)
    const server = own.serverWord(label, "data-optional", { presence: true })
    own.write(label, "data-optional", "", {
      server,
      mark: true,
      presence: true,
    })
    // Written with setAttr, so the value is the one the component computed,
    // and present on both sides, so nothing is marked.
    expect(label.getAttribute("data-optional")).toBe("")
    expect(label.hasAttribute(WRITTEN)).toBe(false)
  })

  it("remembers how an attribute is compared, so a read without the option still knows its own echo", () => {
    const own = ownership({})
    const label = node(`<label></label>`)
    own.write(label, "data-optional", "true", {
      server: null,
      mark: true,
      presence: true,
    })
    expect(own.serverWord(label, "data-optional")).toBe(null)
  })

  it('takes the server\'s word for a flag in any form, so disabled="disabled" marks nothing', () => {
    const own = ownership({})
    const control = node(`<input disabled="disabled">`)
    own.write(control, "disabled", "", {
      server: control.getAttribute("disabled"),
      mark: true,
      flag: true,
    })
    expect(control.hasAttribute(WRITTEN)).toBe(false)
    expect(own.serverWord(control, "disabled", { flag: true })).toBe("")
  })

  it("knows an attribute only once it has written that attribute", () => {
    const own = ownership({})
    const control = node(`<input>`)
    own.write(control, "data-state", "invalid")
    expect(own.knows(control, "aria-invalid")).toBe(false)
    expect(own.knows(control, "data-state")).toBe(true)
  })

  it("keeps no server's word for a write that gave none, so a later read sees what stands there", () => {
    const own = ownership({})
    const label = node(`<label></label>`)
    own.write(label, "for", "codename")
    label.setAttribute("for", "codename")
    expect(own.written(label, "for")).toBe("codename")
    expect(own.serverWord(label, "for")).toBe("codename")
  })

  it("marks only against a server's word, since the mark says the value differs from it", () => {
    const own = ownership({})
    const control = node(`<input>`)
    own.write(control, "aria-invalid", "true", { mark: true })
    expect(control.hasAttribute(WRITTEN)).toBe(false)
  })

  it("forgets what it wrote when told, so the same value later is no longer its own", () => {
    const own = ownership({})
    const box = node(`<div></div>`)
    own.write(box, "aria-labelledby", "errors-title")
    own.forget(box, "aria-labelledby")
    expect(own.written(box, "aria-labelledby")).toBe(undefined)
    expect(own.knows(box, "aria-labelledby")).toBe(false)
  })

  it("removes an attribute and forgets it in one step with release()", () => {
    const own = ownership({})
    const panel = node(`<div></div>`)
    own.write(panel, "aria-label", "Claims")
    own.release(panel, "aria-label")
    const control = node(`<input>`)
    own.write(control, "disabled", "", { flag: true })
    own.release(control, "disabled", { flag: true })
    expect([
      panel.hasAttribute("aria-label"),
      own.knows(panel, "aria-label"),
      own.written(panel, "aria-label"),
      control.hasAttribute("disabled"),
      own.knows(control, "disabled"),
    ]).toEqual([false, false, undefined, false, false])
  })

  it("takes its mark away when it forgets a marked attribute someone else changed", () => {
    const own = ownership({})
    const box = node(`<div></div>`)
    own.write(box, "aria-labelledby", "t1", { server: null, mark: true })
    // A script, not a morph: the value changes and the mark stays.
    box.setAttribute("aria-labelledby", "other")
    own.forget(box, "aria-labelledby")
    expect(box.hasAttribute(WRITTEN)).toBe(false)
  })

  it("takes its mark away too when it releases a marked attribute", () => {
    const own = ownership({})
    const tab = node(`<a></a>`)
    own.write(tab, "aria-selected", "true", { server: "false", mark: true })
    own.release(tab, "aria-selected")
    expect(tab.hasAttribute(WRITTEN)).toBe(false)
  })

  it("says a mark is lost only for a value it marked against the server's word", () => {
    const own = ownership({})
    const tab = node(`<a></a>`)
    const other = node(`<a></a>`)
    own.write(tab, "aria-selected", "true", { server: "false", mark: true })
    own.write(other, "aria-selected", "false", { server: "false", mark: true })
    const before = [
      own.lost(tab, "aria-selected"),
      own.lost(other, "aria-selected"),
    ]
    tab.removeAttribute(WRITTEN)
    expect([
      ...before,
      own.lost(tab, "aria-selected"),
      // Never marked, since it was the server's own value: nothing to lose.
      own.lost(other, "aria-selected"),
    ]).toEqual([false, false, true, false])
  })
})

describe("watcher", () => {
  const flush = () => new Promise((r) => setTimeout(r, 0))

  it("watches the target it is started on, and stops with stop()", async () => {
    const seen: string[] = []
    const watch = watcher(
      (records) => seen.push(...records.map((r) => r.attributeName ?? "")),
      { attributes: true },
    )
    const target = node(`<div></div>`)
    watch.start(target)
    target.setAttribute("open", "")
    await flush()
    watch.stop()
    target.setAttribute("hidden", "")
    await flush()
    expect(seen).toEqual(["open"])
  })

  it("sees a morph take the mark away, whatever the filter names", async () => {
    const seen: string[] = []
    const watch = watcher(
      (records) => seen.push(...records.map((r) => r.attributeName ?? "")),
      { attributes: true, attributeFilter: ["aria-selected"] },
    )
    const target = node(`<a ${WRITTEN}="aria-selected"></a>`)
    watch.start(target)
    target.removeAttribute(WRITTEN)
    await flush()
    watch.stop()
    expect(seen).toEqual([WRITTEN])
  })

  it("started on a new node, leaves the old one", async () => {
    const seen: string[] = []
    const watch = watcher(
      (records) => seen.push(...records.map((r) => (r.target as Element).id)),
      { attributes: true },
    )
    const first = node(`<dialog id="first"></dialog>`)
    const second = node(`<dialog id="second"></dialog>`)
    watch.start(first)
    watch.start(second)
    first.setAttribute("open", "")
    second.setAttribute("open", "")
    await flush()
    watch.stop()
    expect(seen).toEqual(["second"])
  })

  it("says whether it is watching, as a component that is connected asks", () => {
    const watch = watcher(() => {}, { attributes: true })
    const states = [watch.watching]
    watch.start(node(`<div></div>`))
    states.push(watch.watching)
    watch.stop()
    states.push(watch.watching)
    expect(states).toEqual([false, true, false])
  })
})

describe("warnAboutMarkup", () => {
  const settled = () =>
    new Promise((r) =>
      requestAnimationFrame(() =>
        requestAnimationFrame(() => setTimeout(r, 20)),
      ),
    )

  it("is silent about an empty region when asked, and speaks about one with content", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    const empty = document.createElement("lt-example-empty")
    const filled = document.createElement("lt-example-filled")
    filled.innerHTML = "<p>no control</p>"
    document.body.append(empty, filled)
    for (const host of [empty, filled])
      warnAboutMarkup(host, "found no control", () => true, {
        silentWhenEmpty: true,
      })
    await settled()
    const said = warn.mock.calls.map((c) => String(c[0]))
    warn.mockRestore()
    empty.remove()
    filled.remove()
    expect(said).toEqual(["lt-example-filled: found no control"])
  })
})

describe("restoreModalOpen", () => {
  it("puts open back on a modal dialog a morph took it from, and says so", () => {
    const dialog = document.createElement("dialog")
    document.body.append(dialog)
    dialog.showModal()
    dialog.removeAttribute("open")
    const restored = restoreModalOpen(dialog)
    const open = dialog.hasAttribute("open")
    dialog.close()
    dialog.remove()
    expect([restored, open]).toEqual([true, true])
  })

  it("leaves a dialog that is not modal as it is", () => {
    const dialog = document.createElement("dialog")
    document.body.append(dialog)
    const restored = restoreModalOpen(dialog)
    dialog.remove()
    expect([restored, dialog.hasAttribute("open")]).toEqual([false, false])
    expect(restoreModalOpen(null)).toBe(false)
  })
})

describe("derivedParts", () => {
  it("counts every part when the roles there are the component's, and only the roled ones when one is the server's", () => {
    const host = document.createElement("lt-example-list")
    host.innerHTML = `<li class="x">a</li><li class="x" role="option">b</li>`
    document.body.append(host)
    const second = host.querySelectorAll("li")[1]
    const own = ownership(host)
    own.write(second, "role", "option")
    const ours = derivedParts(host, ".x", "option", own).length
    // A memory the host starts over with has not seen the write.
    const theServers = derivedParts(
      host,
      ".x",
      "option",
      ownership(host),
    ).length
    host.remove()
    expect([ours, theServers]).toEqual([2, 1])
  })
})

describe("nameFromHeading", () => {
  it("names from the heading, follows it, and gives way to the server's words", () => {
    const own = ownership({})
    const box = node(`<div></div>`)
    const said: string[] = []
    said.push(nameFromHeading(own, box, box, () => "t1"))
    const first = box.getAttribute("aria-labelledby")
    said.push(nameFromHeading(own, box, box, () => "t2"))
    const followed = box.getAttribute("aria-labelledby")
    box.setAttribute("aria-label", "Problems")
    said.push(nameFromHeading(own, box, box, () => "t2"))
    const gaveWay = box.hasAttribute("aria-labelledby")
    box.removeAttribute("aria-label")
    box.setAttribute("aria-labelledby", "server")
    said.push(nameFromHeading(own, box, box, () => "t3"))
    const kept = box.getAttribute("aria-labelledby")
    expect([first, followed, gaveWay, kept, said]).toEqual([
      "t1",
      "t2",
      false,
      "server",
      ["heading", "heading", "label", "server"],
    ])
  })

  it("takes a blank name for none, and lets go of its own when no heading is left", () => {
    const own = ownership({})
    const box = node(`<div aria-labelledby="" aria-label=" "></div>`)
    const said = [nameFromHeading(own, box, box, () => "t1")]
    const named = box.getAttribute("aria-labelledby")
    said.push(nameFromHeading(own, box, box, () => null))
    expect([named, box.hasAttribute("aria-labelledby"), said]).toEqual([
      "t1",
      false,
      ["heading", "none"],
    ])
  })

  it("never asks for the heading when the server named the element", () => {
    const own = ownership({})
    let asked = 0
    const heading = () => {
      asked++
      return "t1"
    }
    const named = node(`<div aria-labelledby="server"></div>`)
    const labelled = node(`<div aria-label="Problems"></div>`)
    nameFromHeading(own, named, named, heading)
    nameFromHeading(own, labelled, labelled, heading)
    expect(asked).toBe(0)
  })
})

describe("READS", () => {
  /**
   * The attributes a call touches, read from the DOM while it runs: the two
   * calls, the selectors given to `matches` and `closest`, and the
   * properties that reflect an attribute the helpers use. A read along a
   * path the calls below do not take is not seen.
   */
  const touched = (call: () => void) => {
    const names = new Set<string>()
    const selector = (s: string) => {
      for (const m of s.matchAll(/\[\s*([a-zA-Z][\w-]*)/g)) names.add(m[1])
    }
    const matches = Element.prototype.matches
    const closest = Element.prototype.closest
    const spies = [
      vi.spyOn(Element.prototype, "matches").mockImplementation(function (
        this: Element,
        s: string,
      ) {
        selector(s)
        return matches.call(this, s)
      }),
      vi.spyOn(Element.prototype, "closest").mockImplementation(function (
        this: Element,
        s: string,
      ) {
        selector(s)
        return closest.call(this, s)
      }),
      vi.spyOn(Element.prototype, "getAttribute").mockImplementation(function (
        this: Element,
        name: string,
      ) {
        names.add(name)
        return Element.prototype.getAttributeNS.call(this, null, name)
      }),
      vi.spyOn(Element.prototype, "hasAttribute").mockImplementation(function (
        this: Element,
        name: string,
      ) {
        names.add(name)
        return Element.prototype.getAttributeNS.call(this, null, name) !== null
      }),
    ]
    const id = Object.getOwnPropertyDescriptor(Element.prototype, "id")
    const open = Object.getOwnPropertyDescriptor(
      HTMLDialogElement.prototype,
      "open",
    )
    Object.defineProperty(Element.prototype, "id", {
      ...id,
      get(this: Element) {
        names.add("id")
        return id?.get?.call(this)
      },
    })
    Object.defineProperty(HTMLDialogElement.prototype, "open", {
      ...open,
      get(this: HTMLDialogElement) {
        names.add("open")
        return open?.get?.call(this)
      },
    })
    try {
      call()
    } finally {
      for (const spy of spies) spy.mockRestore()
      if (id) Object.defineProperty(Element.prototype, "id", id)
      if (open) Object.defineProperty(HTMLDialogElement.prototype, "open", open)
    }
    return [...names].sort()
  }

  const host = node(`<lt-x><h2>Title</h2><ul><li role="tab">A</li></ul></lt-x>`)
  const dialog = () => {
    const d = document.createElement("dialog")
    document.body.append(d)
    return d
  }
  const calls: Record<keyof typeof READS, () => void> = {
    hasName: () => hasName(node(`<div></div>`)),
    nameFromHeading: () =>
      nameFromHeading(ownership(host), host, node(`<div></div>`), () => null),
    isServerControlled: () => isServerControlled(node(`<lt-x></lt-x>`)),
    restoreModalOpen: () => {
      const d = dialog()
      d.showModal()
      d.removeAttribute("open")
      restoreModalOpen(d)
      d.close()
      d.remove()
    },
    derivedParts: () => derivedParts(host, "li", "tab", ownership(host)),
    rememberedId: () =>
      rememberedId(new WeakMap(), node(`<div></div>`), "lt-x"),
    stillMarked: () => stillMarked(node(`<div></div>`), "aria-label"),
    reveal: () =>
      reveal(
        node(
          `<details><summary>More</summary><div hidden="until-found"><b></b></div></details>`,
        ).querySelector("b") as Element,
      ),
  }

  for (const [name, call] of Object.entries(calls))
    it(`says what ${name}() touches`, () => {
      expect(touched(call)).toEqual(
        [...READS[name as keyof typeof READS]].sort(),
      )
    })
})

describe("ownParts", () => {
  it("gives a host only the parts that are not inside another of its kind", () => {
    const outer = node(
      `<lt-x><input id="a"><lt-x><input id="b"></lt-x><p><input id="c"></p></lt-x>`,
    )
    const inner = outer.querySelector("lt-x") as Element
    expect(ownParts(outer, "input").map((e) => e.id)).toEqual(["a", "c"])
    expect(ownParts(inner, "input").map((e) => e.id)).toEqual(["b"])
  })

  it("searches only inside the node it is given, when it is given one", () => {
    const outer = node(
      `<lt-x><ul><li id="a"></li><lt-x><ul><li id="b"></li></ul></lt-x></ul><li id="c"></li></lt-x>`,
    )
    const list = outer.querySelector("ul") as Element
    expect(ownParts(outer, "li", list).map((e) => e.id)).toEqual(["a"])
  })

  it("reads the host's own tag name, so a registration under another name scopes too", () => {
    const outer = node(
      `<app-x><b id="a"></b><app-x><b id="b"></b></app-x></app-x>`,
    )
    expect(ownParts(outer, "b").map((e) => e.id)).toEqual(["a"])
  })
})
