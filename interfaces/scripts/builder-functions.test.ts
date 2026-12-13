/**
 * What `declaredNames()` reads from a written options type. An interface that
 * extends another once made a node with `ts.factory`, which has no source
 * file, so `getText()` threw a TypeError instead of the names being read.
 *
 * Run with: bun test scripts, or as part of `bun run build`.
 */

import { expect, test } from "bun:test"
import ts from "typescript"
import { declaredNames } from "./builder-functions"

const namesOf = (source: string, alias = "Options") => {
  const file = "/virtual/options.ts"
  const host = ts.createCompilerHost({})
  const read = host.getSourceFile.bind(host)
  host.getSourceFile = (name, ...rest) =>
    name === file
      ? ts.createSourceFile(name, source, ts.ScriptTarget.ES2022, true)
      : read(name, ...rest)
  host.fileExists = (name) => name === file || ts.sys.fileExists(name)
  const program = ts.createProgram([file], {}, host)
  const checker = program.getTypeChecker()
  let found: ts.TypeNode | undefined
  program.getSourceFile(file)?.forEachChild((n) => {
    if (ts.isTypeAliasDeclaration(n) && n.name.text === alias) found = n.type
  })
  return declaredNames(checker, found)
}

test("an interface that extends another gives the parent's names first", () => {
  expect(
    namesOf(`
      interface Base { id: string; label?: string }
      interface Child extends Base { help?: string }
      type Options = Child
    `),
  ).toEqual(["id", "label", "help"])
})

test("Omit and Pick read from the type they name", () => {
  expect(
    namesOf(`
      interface Base { a: string; b: string; c: string }
      type Options = Omit<Base, "b"> & { d: string }
    `),
  ).toEqual(["a", "c", "d"])
})
