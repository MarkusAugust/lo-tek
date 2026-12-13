import { attributes, createGuard } from "../shared.js"

export const TABLE_CLASS = "lt-table" as const
/** The container that lets a wide table scroll sideways. */
export const TABLE_SCROLL_CLASS = "lt-table-scroll" as const

/** The label that fills the cell with the box that chooses a row. */
export const TABLE_SELECT_CLASS = "lt-table__select" as const

/** The `<details>` in a cell that opens the rest of its `<tbody>`. */
export const TABLE_OPENER_CLASS = "lt-table__opener" as const
/** What opens: the `<div>` in the one cell of the record's second row. */
export const TABLE_CONTENT_CLASS = "lt-table__content" as const

export const tableVariants = ["default", "striped"] as const

export type TableVariant = (typeof tableVariants)[number]
export type NonDefaultTableVariant = Exclude<TableVariant, "default">

export const tableDensities = ["default", "compact"] as const

export type TableDensity = (typeof tableDensities)[number]
export type NonDefaultTableDensity = Exclude<TableDensity, "default">

export type TableOptions = {
  /** Every other row on a muted surface. Default: `default`. */
  variant?: TableVariant
  /** Highlights the row under the mouse, so a wide row is easier to follow. */
  hoverable?: boolean
  /** Less room in the cells. Default: `default`. */
  density?: TableDensity
  /**
   * The heading row and the row headings stay in view while the rest
   * scrolls. In a table wider than its place, put it in a container with
   * `tableScroll({ axis: "both" })`.
   */
  sticky?: boolean
}

export type TableAttributes = {
  class: typeof TABLE_CLASS
  "data-variant"?: NonDefaultTableVariant
  "data-hoverable"?: ""
  "data-density"?: NonDefaultTableDensity
  "data-sticky"?: ""
}

/**
 * The attributes for a table.
 *
 * The class goes on a real `<table>` with `<thead>` and `<th>`. The header
 * cells are what let screen readers say "Amount, 1,240 kroner" when the user
 * is in a cell. Build the table from `<div>` elements, and that connection
 * does not exist.
 *
 * ```ts
 * <table {...table({ variant: "striped" })}>…</table>
 * ```
 */
export const table = Object.assign(
  ({
    variant = "default",
    hoverable,
    density = "default",
    sticky,
  }: TableOptions = {}): TableAttributes =>
    attributes({
      class: TABLE_CLASS,
      "data-variant": variant === "default" ? undefined : variant,
      "data-hoverable": hoverable ? ("" as const) : undefined,
      "data-density": density === "default" ? undefined : density,
      "data-sticky": sticky ? ("" as const) : undefined,
    }),
  {
    // No `scroll`: the box around a wide table needs `tabindex`, a role and
    // a name, which `lt.tableScroll({ label })` writes. A constant with the
    // class alone was a way past them, and WebKit's Tab skipped the box.
    /** The class on the label around the box that chooses a row. */
    select: TABLE_SELECT_CLASS,
    /** The class on the `<details>` that opens a record. */
    opener: TABLE_OPENER_CLASS,
    /** The class on the `<div>` with what opens. Anything can be in it. */
    content: TABLE_CONTENT_CLASS,
    densities: tableDensities,
    isDensity: createGuard(tableDensities),
    variants: tableVariants,
    isVariant: createGuard(tableVariants),
  },
)

export const tableScrollAxes = ["inline", "both"] as const

export type TableScrollAxis = (typeof tableScrollAxes)[number]
export type NonDefaultTableScrollAxis = Exclude<TableScrollAxis, "inline">

export type TableScrollOptions = {
  /**
   * What the container holds, for screen readers. Usually the same as the
   * table's `<caption>`.
   */
  label: string
  /**
   * Which ways it scrolls. Default: `inline`, sideways only. `both` gives it
   * a height of its own, so the headings of a long and wide table with
   * `sticky` stay in view inside it.
   */
  axis?: TableScrollAxis
}

export type TableScrollAttributes = {
  class: typeof TABLE_SCROLL_CLASS
  role: "region"
  tabindex: "0"
  "aria-label": string
  "data-axis"?: NonDefaultTableScrollAxis
}

/**
 * The attributes for the container around a wide table.
 *
 * `tabindex` is what lets the keyboard reach the columns beyond the edge, and
 * the role and the name are what a screen reader says when focus lands there.
 *
 * ```ts
 * <div {...tableScroll({ label: "Recoveries", axis: "both" })}>
 *   <table {...table({ sticky: true })}>…</table>
 * </div>
 * ```
 */
export const tableScroll = Object.assign(
  ({ label, axis = "inline" }: TableScrollOptions): TableScrollAttributes =>
    attributes({
      class: TABLE_SCROLL_CLASS,
      role: "region" as const,
      tabindex: "0" as const,
      "aria-label": label,
      "data-axis": axis === "inline" ? undefined : axis,
    }),
  {
    axes: tableScrollAxes,
    isAxis: createGuard(tableScrollAxes),
  },
)

/** The class on the button in a sortable column header. */
export const TABLE_SORT_CLASS = "lt-table__sort" as const

export const tableSortDirections = ["ascending", "descending"] as const

export type TableSortDirection = (typeof tableSortDirections)[number]

export type TableSortOptions = {
  /**
   * The direction the column is sorted in. Left out, it means the table is
   * not sorted by this column, and the header gets no `aria-sort`.
   */
  direction?: TableSortDirection
  /**
   * The button is a link, `<a href="?sort=…">`, so the server sorts on the
   * next page load and the column sorts without JavaScript. The link gets
   * the class alone, since `type="button"` means nothing on `<a>`.
   */
  link?: boolean
}

export type TableSortAttributes = {
  header: {
    "aria-sort"?: TableSortDirection
  }
  button: {
    class: typeof TABLE_SORT_CLASS
    /** Absent with `link`. */
    type?: "button"
  }
}

/**
 * The attributes for a sortable column header.
 *
 * `aria-sort` is on the `<th>`, not on the button, because the cell is what
 * describes the column. Only the sorted column has the attribute. The arrow
 * is drawn from the same attribute, so what the screen reader says and what
 * is shown cannot drift apart. The sorting itself is the app's job.
 *
 * ```ts
 * const date = lt.tableSort({ direction: "descending" })
 * ```
 * ```html
 * <th scope="col" {...date.header}>
 *   <button {...date.button}>Date</button>
 * </th>
 * ```
 */
export const tableSort = Object.assign(
  ({ direction, link }: TableSortOptions = {}): TableSortAttributes => ({
    header: attributes({ "aria-sort": direction }),
    button: attributes({
      class: TABLE_SORT_CLASS,
      type: link ? undefined : ("button" as const),
    }),
  }),
  {
    // The list sits next to it, as `tableSortDirections`, and not on the
    // function. The guard for the lists requires the attribute and the class
    // to be on the same element, and here `aria-sort` is on the cell and the
    // class on the button. The table test requires each direction to give its
    // own arrow.
    isDirection: createGuard(tableSortDirections),
  },
)
