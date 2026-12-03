/**
 * All the rows on the page with one box, and a range with Shift.
 *
 * The boxes are the state. Nothing is written on the rows, so a form posts the
 * choice, and a server may send the rows again: call `update()` after that.
 * `tBodies` and `rows` hold this table's own rows, so a box in a table in the
 * content of a row is never counted and never changed.
 */
export function chooseRows(table, changed = () => {}) {
  const BOX = ":scope > * > .lt-table__select > input"
  const all = table.tHead?.querySelector(".lt-table__select > input")
  const boxes = () =>
    [...table.tBodies]
      .flatMap((body) => [...body.rows])
      .map((row) => row.querySelector(BOX))
      .filter((box) => box && !box.disabled)
  let from

  function update() {
    const every = boxes()
    const chosen = every.filter((box) => box.checked)
    if (all) {
      all.checked = every.length > 0 && chosen.length === every.length
      all.indeterminate = chosen.length > 0 && chosen.length < every.length
    }
    changed(chosen)
  }

  // Shift and Space on a box give a click with `shiftKey` too, so the range
  // works from the keyboard without a line of its own.
  table.addEventListener("click", (event) => {
    // Firefox does nothing with a press on a label while Shift is held. So the
    // label passes the press on to its box, in every browser.
    const label = event.target.closest(".lt-table__select")
    if (event.shiftKey && label?.control && event.target !== label.control) {
      event.preventDefault()
      label.control.dispatchEvent(
        new MouseEvent("click", { bubbles: true, shiftKey: true }),
      )
      return
    }
    const every = boxes()
    const to = every.indexOf(event.target)
    if (to < 0) return
    const start = every.indexOf(from)
    if (event.shiftKey && start >= 0) {
      const range = every.slice(Math.min(start, to), Math.max(start, to) + 1)
      for (const box of range) box.checked = event.target.checked
    }
    from = event.target
  })

  table.addEventListener("change", (event) => {
    if (event.target === all) {
      for (const box of boxes()) box.checked = all.checked
    } else if (!boxes().includes(event.target)) return
    update()
  })

  update()
  return { update }
}
