# The record of the last release

What `@lo-tek/interfaces` 1.0.0-rc.1 promises, written by `prepare-version`
from the code of that release, so that the next one can be held to it. Older
releases are in the git tags. Do not edit it by hand: the build compares
every file with the tag `v<version>`, and before that tag exists it writes
the record again from the code and compares that. A fault of the record
cannot be accepted.

The top of `interfaces/CHANGELOG.md` says what the promise covers. The
checks ask one question: would a consumer written against this release, that
keeps to the promise, stop compiling, linking or parsing, or get other
markup? The compilers answer it, against consumers written here:

- `ts/`: a TypeScript program that calls every function and reads every
  result, writes and reads every type, every element, event and JSX
  attribute. `interfaces/scripts/check-promise.ts` compiles it with tsc.
- `cases.json`: what every builder function wrote, run through `lt` and
  through `Lt` in Kotlin; `react-cases.json`: the same cases as the
  builder functions of `./react` wrote them.
- `names.json`: the tags, attributes, events, classes, values and defaults,
  builders and options, variables, layers and symbols.
- `schemas/`: the manifest schema and the theme schema as released, and
  recipes that use every part of the theme schema.
- `jvm/`, `cli.json`, `gradle/`: Kotlin, Java, the command line and the
  Gradle plugin, checked in `./gradlew test` and `cargo test`.

## Accepting a break

Before 1.0.0, and for a candidate of a new major version, a fault can be
accepted: copy the line as printed into `accepted.json`, with the reason,

```json
[{ "fault": "promise › names › classes › lt-button › data-variant › ghost: was released, is gone", "reason": "Renamed to quiet." }]
```

and say what a consumer must do under "Breaking" in "Unreleased" in the
changelog. From 1.0.0 a break waits for the next major version. The next
release empties the file.

## What was counted

The TypeScript consumer names 314 runtime exports and 459 type
exports of 61 entries, counted from `Object.keys(await import(entry))`
and from the compiler's exports of each. 1496 cases, 8 recipes.

| Entry | Runtime exports | Type exports |
| --- | --- | --- |
| `.` | 91 | 179 |
| `./lotek.js` | 6 | 3 |
| `./label` | 3 | 3 |
| `./input` | 3 | 5 |
| `./textarea` | 2 | 4 |
| `./select` | 4 | 6 |
| `./help-text` | 3 | 4 |
| `./icon` | 2 | 2 |
| `./error-text` | 3 | 4 |
| `./field` | 4 | 1 |
| `./tabs` | 4 | 1 |
| `./error-summary` | 4 | 1 |
| `./button` | 4 | 6 |
| `./tokens` | 9 | 8 |
| `./theme` | 5 | 14 |
| `./theme-check` | 2 | 3 |
| `./badge` | 3 | 4 |
| `./link` | 2 | 2 |
| `./sr-only` | 2 | 1 |
| `./file-upload` | 3 | 4 |
| `./term` | 4 | 1 |
| `./popover` | 4 | 2 |
| `./rows` | 4 | 1 |
| `./toast` | 6 | 3 |
| `./suggestion` | 4 | 1 |
| `./checkbox` | 3 | 4 |
| `./radio` | 3 | 4 |
| `./switch` | 3 | 2 |
| `./fieldset` | 4 | 7 |
| `./alert` | 4 | 4 |
| `./card` | 4 | 4 |
| `./divider` | 3 | 4 |
| `./progress` | 3 | 3 |
| `./steps` | 2 | 1 |
| `./spinner` | 3 | 4 |
| `./field-core` | 3 | 4 |
| `./react` | 5 | 16 |
| `./react-jsx` | 0 | 15 |
| `./dom` | 1 | 1 |
| `./table` | 13 | 13 |
| `./menu` | 3 | 1 |
| `./description-list` | 3 | 4 |
| `./list` | 3 | 4 |
| `./tag` | 3 | 4 |
| `./avatar` | 5 | 6 |
| `./skeleton` | 3 | 4 |
| `./breadcrumbs` | 2 | 1 |
| `./navigation` | 6 | 6 |
| `./pagination` | 3 | 1 |
| `./skip-link` | 2 | 1 |
| `./accordion` | 4 | 4 |
| `./dialog` | 4 | 1 |
| `./search` | 3 | 3 |
| `./toggle-group` | 3 | 1 |
| `./tooltip` | 3 | 1 |
| `./heading` | 3 | 4 |
| `./paragraph` | 4 | 6 |
| `./session-timeout` | 6 | 1 |
| `./connection-status` | 5 | 1 |
| `./register` | 6 | 3 |
| `./diagnostics` | 5 | 53 |

## What the TypeScript consumer leaves out

- ./anatomy: The anatomies are outside the promise: they are made for design tools and change with them in a minor version (CHANGELOG).
- ./diagnostics ManifestAnatomy: The manifest's anatomies and tables are outside the promise (CHANGELOG), and so are the types they take and give.
- ./diagnostics ManifestAnatomyChild: The manifest's anatomies and tables are outside the promise (CHANGELOG), and so are the types they take and give.
- ./diagnostics ManifestAnatomyChoice: The manifest's anatomies and tables are outside the promise (CHANGELOG), and so are the types they take and give.
- ./diagnostics ManifestAnatomyForbidden: The manifest's anatomies and tables are outside the promise (CHANGELOG), and so are the types they take and give.
- ./diagnostics ManifestAnatomyHole: The manifest's anatomies and tables are outside the promise (CHANGELOG), and so are the types they take and give.
- ./diagnostics ManifestAnatomyHoleDeclaration: The manifest's anatomies and tables are outside the promise (CHANGELOG), and so are the types they take and give.
- ./diagnostics ManifestAnatomyNode: The manifest's anatomies and tables are outside the promise (CHANGELOG), and so are the types they take and give.
- ./diagnostics ManifestAnatomyOption: The manifest's anatomies and tables are outside the promise (CHANGELOG), and so are the types they take and give.
- ./diagnostics ManifestAnatomyWhen: The manifest's anatomies and tables are outside the promise (CHANGELOG), and so are the types they take and give.
- ./diagnostics ManifestTable: The manifest's anatomies and tables are outside the promise (CHANGELOG), and so are the types they take and give.
- ./diagnostics ManifestTableAttributes: The manifest's anatomies and tables are outside the promise (CHANGELOG), and so are the types they take and give.
- ./diagnostics ManifestTables: The manifest's anatomies and tables are outside the promise (CHANGELOG), and so are the types they take and give.
- ./react ForReactFn: generic, so only named, with unknown for each type parameter; what it maps a consumer's own type to is not held.
- ./react ForReactHostFn: generic, so only named, with unknown for each type parameter; what it maps a consumer's own type to is not held.
- ./react ForReactOptions: generic, so only named, with unknown for each type parameter; what it maps a consumer's own type to is not held.
- ./react ReactAttributes: generic, so only named, with unknown for each type parameter; what it maps a consumer's own type to is not held.
- ./react ReactHostAttributes: generic, so only named, with unknown for each type parameter; what it maps a consumer's own type to is not held.
- ./react ReactResult: generic, so only named, with unknown for each type parameter; what it maps a consumer's own type to is not held.
- ManifestBuilder.anatomy: its type ManifestAnatomy is outside the promise.
- ManifestBuilder.table: its type ManifestTables is outside the promise.
