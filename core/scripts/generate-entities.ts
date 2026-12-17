/**
 * Writes `core/src/entities.rs`: every named character reference in HTML,
 * from the standard's own list, https://html.spec.whatwg.org/entities.json.
 *
 * The check read only the 23 names it had been written for. `for="c&copy;"`
 * against `id="c©"` gave `id-not-found` on valid HTML, and two ids that the
 * browser reads as one were not seen as one (blind tester, 2026-12-17). The
 * list is the standard's, so no name is chosen by hand.
 *
 * The standard says the list "is static and will not be expanded or changed
 * in the future", so the file is written once and checked in, and is not part
 * of `generate`. The script stays to show where every byte came from.
 *
 * The table is one string, sorted by name, and the start of each entry as
 * a u16. It adds 35 kB to the WebAssembly module, from 692 to 727 kB. A list
 * of pairs of strings would add 16 bytes more for each of the 2,231 entries.
 *
 * Run with: bun core/scripts/generate-entities.ts
 */

import { spawnSync } from "node:child_process"
import { writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

const SOURCE = "https://html.spec.whatwg.org/entities.json"
const OUT = fileURLToPath(new URL("../src/entities.rs", import.meta.url))

type Entity = { codepoints: number[]; characters: string }
const list = (await (await fetch(SOURCE)).json()) as Record<string, Entity>

/** A Rust string literal, with everything but printable ASCII escaped. */
const literal = (s: string) =>
  `"${[...s]
    .map((c) => {
      const code = c.codePointAt(0) ?? 0
      return code >= 0x20 && code < 0x7f && c !== '"' && c !== "\\"
        ? c
        : `\\u{${code.toString(16)}}`
    })
    .join("")}"`

// Sorted by the bytes of the name, as the binary search compares them.
const names = Object.keys(list)
  .map((n) => n.slice(1))
  .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
const entries = names.map((name) => {
  const entity = list[`&${name}`]
  if (entity === undefined) throw new Error(`no entity &${name}`)
  return { name, characters: entity.characters }
})

let at = 0
const starts: number[] = []
for (const { name, characters } of entries) {
  starts.push(at)
  at += name.length + 1 + new TextEncoder().encode(characters).length
}
if (at > 0xffff)
  throw new Error(`the table is ${at} bytes, more than a u16 reaches`)
const longest = Math.max(...names.map((n) => n.length))

writeFileSync(
  OUT,
  `//! Every named character reference in HTML. Written by
//! \`core/scripts/generate-entities.ts\` from
//! ${SOURCE},
//! which the standard says will not change: do not edit it.

/// Each entry is the name without the \`&\`, with the \`;\` when it is written
/// with one, a NUL, and the characters it gives. The entries are sorted by
/// name and follow each other without a separator.
pub(crate) const TABLE: &str = concat!(
${entries.map(({ name, characters }) => `    ${literal(`${name}\0${characters}`)},`).join("\n")}
);

/// Where each entry in [\`TABLE\`] starts.
pub(crate) const STARTS: [u16; ${starts.length}] = [
${starts.map((s) => `    ${s},`).join("\n")}
];

/// The longest name, with its \`;\`.
pub(crate) const LONGEST: usize = ${longest};
`,
)
// As `cargo fmt` writes it, so the file is the same after the next one.
const fmt = spawnSync("rustfmt", ["--edition", "2021", OUT], {
  stdio: "inherit",
})
if (fmt.status !== 0) throw new Error("rustfmt failed")
console.log(
  `${entries.length} entries, ${at} bytes, the longest name ${longest}`,
)
