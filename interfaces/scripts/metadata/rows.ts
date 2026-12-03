import type { LtRows } from "../../src/components/frame/rows/lt-rows.js"
import {
  LT_ROWS_PARTS,
  LT_ROWS_TAG,
} from "../../src/components/frame/rows/lt-rows.js"
import { type ComponentDoc, element, flag, parts } from "./shared.js"

export const rows: ComponentDoc = {
  element: element<typeof LtRows>(
    LT_ROWS_TAG,
    "rows",
    "Goes around a table whose rows open, and keeps the ones the reader has opened open when the server writes the table again. It also opens a closed record for find in page, for a link to something in it and for a form that stops on a field in it. The rows open without it.",
    {
      "server-controlled": flag(
        "The server decides what is open. The component does not put `open` back when an update from the server removes it.",
      ),
    },
  ),
  parts: parts(LT_ROWS_PARTS, {
    table: {
      description:
        "The table, in its own container or directly. The first one counts. A table in the content of a record is the content's.",
      content: "free",
      multiple: true,
    },
    opener: {
      description:
        "The `<details>` in the first row of each `<tbody>` that opens. The `<tbody>` needs an id from the server, made from the data, so the record is found again after an update.",
      content: "free",
      multiple: true,
      optional: true,
    },
    content: {
      description:
        "What opens, in the second row of the same `<tbody>`. It can hold anything.",
      content: "free",
      multiple: true,
      optional: true,
    },
  }),
}
