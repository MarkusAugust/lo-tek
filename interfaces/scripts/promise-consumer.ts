/**
 * Writes the TypeScript consumer of the promise check: a program that uses
 * everything a release of `@lo-tek/interfaces` promises, the way a consumer
 * may, so that the TypeScript compiler can say whether a later version still
 * serves it (`check-promise.ts`).
 *
 * The answer comes from the compiler, not from a reader of types written
 * here. An earlier attempt compared the declarations itself and every review
 * found a new hole in it: a method declared with method syntax is checked
 * bivariantly, so a narrowed parameter passed assignment, and a new value in
 * a union a function returns failed it although the promise allows it. A
 * program written against the names, as a real consumer is, gets both right:
 * it calls `lt.button({ variant: "ghost" })`, which fails when `"ghost"` is
 * gone, and reads `const v: string = result.state`, which does not fail when
 * `state` has one value more.
 *
 * So this file only has to be simple and complete. A fault in it can only
 * mean that something is used less than it could be, never that a
 * compatible change is called breaking, and `countSurface()` holds it to the
 * runtime keys and the compiler's exports of every entry, so that a part of
 * the surface it skips stops the release.
 *
 * The program is generated from the built declarations in `dist`, and
 * imports only by the names a consumer uses: each entry in `exports` with
 * `types`, by its subpath, through `import * as`. It never names a file in
 * `dist`, so every name resolves to the code as it is when the check runs.
 *
 * Writing a value (an input): an object literal with every released
 * property, one literal per value where a property is a union of literals, a
 * literal for each primitive, and an arrow function for a callback, whose
 * parameters are annotated by the released type's name and read. Reading a
 * value (a result): every released property, each assigned to a variable of
 * the released type by name, or of its primitive where the type is a literal
 * or a union of them, since a result may grow a value. A function is called,
 * a class constructed.
 */

import { realpathSync } from "node:fs"
import { join, relative } from "node:path"
import ts from "typescript"

/**
 * What the consumer leaves out, each with the reason. `check-promise.ts`
 * prints the list when it writes the record, and `released/README.md` has
 * it, so that nothing is left out without a line here.
 */
export const LEFT_OUT = {
  entries: {
    "./anatomy":
      "The anatomies are outside the promise: they are made for design tools and change with them in a minor version (CHANGELOG).",
  } as Record<string, string>,
  names: [
    {
      entry: "./diagnostics",
      pattern: /^Manifest(Anatomy|Table)/,
      reason:
        "The manifest's anatomies and tables are outside the promise (CHANGELOG), and so are the types they take and give.",
    },
  ],
  /**
   * Interfaces the package defines for consumers to use and not to
   * implement. A new operation may come in a minor version, so a consumer
   * calls them through a value it is given, and never writes an object that
   * implements one.
   */
  implementOnlyByPackage: {
    Core: "A new operation on Core may come in a minor version: the consumer calls Core's operations through a value it is given, and never implements Core.",
  } as Record<string, string>,
}

type Entry = { name: string; types: string; slug: string; ns: string }

/** The surface the consumer used, for `countSurface()`. */
export type Used = {
  values: Record<string, string[]>
  types: Record<string, string[]>
}

export type Consumer = {
  /** File name in `released/ts/` to its content. */
  files: Record<string, string>
  used: Used
  /** Each thing met and left out, with the reason, sorted. */
  leftOut: string[]
}

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/
const property = (target: string, name: string) =>
  IDENTIFIER.test(name)
    ? `${target}.${name}`
    : `${target}[${JSON.stringify(name)}]`

/** The entries in `exports` with types, in their order, without the ones left out. */
export function typedEntries(packageDir: string): Entry[] {
  const pkg = JSON.parse(
    ts.sys.readFile(join(packageDir, "package.json")) ?? "{}",
  ) as { exports: Record<string, string | { types?: string }> }
  return Object.entries(pkg.exports)
    .flatMap(([name, value]) =>
      typeof value === "object" && value.types
        ? [{ name, types: value.types }]
        : [],
    )
    .filter(({ name }) => !(name in LEFT_OUT.entries))
    .map(({ name, types }) => {
      const slug = name === "." ? "index" : name.slice(2).replace(/\W/g, "-")
      return { name, types, slug, ns: `$${slug.replace(/-/g, "_")}` }
    })
}

/** The module specifier a consumer writes for an entry. */
export const specifier = (entry: string) =>
  entry === "." ? "@lo-tek/interfaces" : `@lo-tek/interfaces/${entry.slice(2)}`

class Lines {
  readonly lines: string[] = []
  private depth = 0
  add(line: string) {
    this.lines.push(`${"  ".repeat(this.depth)}${line}`)
  }
  block(head: string, body: () => void, tail = "}") {
    this.add(`${head} {`)
    this.depth++
    body()
    this.depth--
    this.add(tail)
  }
}

/** Generates the consumer from the declarations of the package in `packageDir`. */
export function generateConsumer(packageDir: string): Consumer {
  const dir = realpathSync(packageDir).replace(/\\/g, "/")
  const dist = `${dir}/dist/`
  const entries = typedEntries(dir)
  const program = ts.createProgram(
    entries.map((e) => join(dir, e.types)),
    {
      strict: true,
      noEmit: true,
      skipLibCheck: true,
      target: ts.ScriptTarget.ES2022,
      lib: ["lib.es2022.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      jsx: ts.JsxEmit.ReactJSX,
      types: [],
    },
  )
  const checker = program.getTypeChecker()
  const leftOut = new Set<string>()
  const used: Used = { values: {}, types: {} }

  const inPackage = (node: ts.Node) =>
    node.getSourceFile().fileName.replace(/\\/g, "/").startsWith(dist)
  const inAnatomy = (node: ts.Node) =>
    node
      .getSourceFile()
      .fileName.replace(/\\/g, "/")
      .startsWith(`${dist}anatomy/`)

  // Every exported name of every entry, and for each type symbol the entry
  // and name it is first exported under: that is how the consumer names it.
  const exportsOf = new Map<string, ts.Symbol[]>()
  const canonical = new Map<ts.Symbol, { entry: Entry; name: string }>()
  const leftOutName = (entry: string, name: string) =>
    LEFT_OUT.names.find((n) => n.entry === entry && n.pattern.test(name))
  for (const entry of entries) {
    const file = program.getSourceFile(join(dir, entry.types))
    const module = file && checker.getSymbolAtLocation(file)
    if (!module) throw new Error(`Could not read ${entry.name} as a module.`)
    const symbols = checker
      .getExportsOfModule(module)
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    exportsOf.set(entry.name, symbols)
    for (const s of symbols) {
      const left = leftOutName(entry.name, s.name)
      if (left) {
        leftOut.add(`${entry.name} ${s.name}: ${left.reason}`)
        continue
      }
      const target =
        s.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(s) : s
      if (!canonical.has(target)) canonical.set(target, { entry, name: s.name })
    }
  }

  const isLeftOutSymbol = (symbol: ts.Symbol | undefined): boolean => {
    if (!symbol) return false
    if (symbol.declarations?.some(inAnatomy)) return true
    return (
      LEFT_OUT.names.some((n) => n.pattern.test(symbol.name)) &&
      !canonical.has(symbol)
    )
  }

  /** Whether a type is, or is made of, a type the consumer leaves out. */
  const mentionsLeftOut = (
    type: ts.Type,
    seen = new Set<ts.Type>(),
  ): string | undefined => {
    if (seen.has(type)) return undefined
    seen.add(type)
    for (const symbol of [type.aliasSymbol, type.getSymbol()])
      if (symbol && isLeftOutSymbol(symbol)) return symbol.name
    if (type.isUnionOrIntersection())
      for (const t of type.types) {
        const found = mentionsLeftOut(t, seen)
        if (found) return found
      }
    if (checker.isArrayType(type) || checker.isTupleType(type))
      for (const t of checker.getTypeArguments(type as ts.TypeReference)) {
        const found = mentionsLeftOut(t, seen)
        if (found) return found
      }
    return undefined
  }

  const isInternal = (symbol: ts.Symbol) =>
    symbol.getJsDocTags().some((t) => t.name === "internal")

  const isPrivate = (symbol: ts.Symbol) =>
    symbol.name.startsWith("#") ||
    symbol.name.startsWith("__") ||
    (symbol.declarations ?? []).some(
      (d) =>
        ts.getCombinedModifierFlags(d as ts.Declaration) &
        (ts.ModifierFlags.Private | ts.ModifierFlags.Protected),
    )

  /** The type is declared outside the package: the DOM, React, the standard library. */
  const isExternal = (type: ts.Type) => {
    const symbol = type.aliasSymbol ?? type.getSymbol()
    const declarations = symbol?.declarations ?? []
    return declarations.length > 0 && !declarations.some(inPackage)
  }

  /** The members of a type that the package declares, and a consumer may use. */
  /**
   * A left-out type a member is declared with, as written: `table?:
   * ManifestTables` is a union of object types once resolved, and the name
   * is only in the declaration.
   */
  const declaredLeftOut = (member: ts.Symbol): string | undefined => {
    let found: string | undefined
    const visit = (node: ts.Node) => {
      if (found) return
      if (ts.isTypeReferenceNode(node)) {
        const at = checker.getSymbolAtLocation(node.typeName)
        const symbol =
          at && at.flags & ts.SymbolFlags.Alias
            ? checker.getAliasedSymbol(at)
            : at
        if (isLeftOutSymbol(symbol)) found = symbol?.name
      }
      ts.forEachChild(node, visit)
    }
    for (const d of member.declarations ?? []) {
      const type = (d as { type?: ts.Node }).type
      if (type) visit(type)
    }
    return found
  }

  const members = (type: ts.Type, where: string): ts.Symbol[] =>
    checker.getPropertiesOfType(type).filter((p) => {
      const declarations = p.declarations ?? []
      if (declarations.length > 0 && !declarations.some(inPackage)) return false
      if (p.name === "prototype" || isPrivate(p)) return false
      if (isInternal(p)) {
        leftOut.add(`${where}.${p.name}: marked @internal.`)
        return false
      }
      const t = checker.getTypeOfSymbol(p)
      const mentioned = mentionsLeftOut(t) ?? declaredLeftOut(p)
      if (mentioned) {
        leftOut.add(
          `${where}.${p.name}: its type ${mentioned} is outside the promise.`,
        )
        return false
      }
      return true
    })

  const named = (symbol: ts.Symbol | undefined) =>
    symbol ? canonical.get(symbol) : undefined

  /** The type parameters a type alias, an interface or a class is declared with. */
  const typeParameters = (symbol: ts.Symbol): readonly ts.Node[] => {
    for (const d of symbol.declarations ?? [])
      if (
        (ts.isTypeAliasDeclaration(d) ||
          ts.isInterfaceDeclaration(d) ||
          ts.isClassDeclaration(d)) &&
        d.typeParameters
      )
        return d.typeParameters
    return []
  }

  /**
   * The released name of a type, where it has one: a type alias, or the
   * instance type of an interface, a class or an enum. Not the type of a
   * function or of a class itself, which share the symbol with their value.
   */
  const typeName = (type: ts.Type) => {
    const alias = type.aliasSymbol
    const aliasName =
      alias && alias.flags & ts.SymbolFlags.TypeAlias ? named(alias) : undefined
    if (alias && aliasName) return { symbol: alias, name: aliasName }
    const symbol = type.getSymbol()
    if (
      !symbol ||
      !(
        symbol.flags &
        (ts.SymbolFlags.Interface | ts.SymbolFlags.Class | ts.SymbolFlags.Enum)
      )
    )
      return undefined
    const declared = checker.getDeclaredTypeOfSymbol(symbol)
    if (declared !== type && (type as ts.TypeReference).target !== declared)
      return undefined
    const c = named(symbol)
    return c ? { symbol, name: c } : undefined
  }

  const isLiteralLike = (t: ts.Type) =>
    !!(
      t.flags &
      (ts.TypeFlags.StringLiteral |
        ts.TypeFlags.NumberLiteral |
        ts.TypeFlags.BooleanLiteral |
        ts.TypeFlags.EnumLiteral |
        ts.TypeFlags.BigIntLiteral)
    )
  const isNullish = (t: ts.Type) =>
    !!(
      t.flags &
      (ts.TypeFlags.Undefined | ts.TypeFlags.Null | ts.TypeFlags.Void)
    )

  const primitiveOf = (t: ts.Type): string | undefined => {
    if (
      t.flags &
      (ts.TypeFlags.String |
        ts.TypeFlags.StringLiteral |
        ts.TypeFlags.TemplateLiteral)
    )
      return "string"
    if (t.flags & (ts.TypeFlags.Number | ts.TypeFlags.NumberLiteral))
      return "number"
    if (t.flags & (ts.TypeFlags.Boolean | ts.TypeFlags.BooleanLiteral))
      return "boolean"
    if (t.flags & (ts.TypeFlags.BigInt | ts.TypeFlags.BigIntLiteral))
      return "bigint"
    if (t.flags & ts.TypeFlags.Undefined) return "undefined"
    if (t.flags & ts.TypeFlags.Null) return "null"
    if (t.flags & ts.TypeFlags.Void) return "void"
    if (t.flags & ts.TypeFlags.Unknown) return "unknown"
    if (t.flags & ts.TypeFlags.Any) return "any"
    if (t.flags & ts.TypeFlags.Never) return "never"
    if (t.flags & ts.TypeFlags.ESSymbol) return "symbol"
    return undefined
  }

  // The files being written, each with its imports.
  type File = {
    name: string
    namespaces: Set<string>
    react: boolean
    body: Lines
    counter: number
  }
  const files: File[] = []
  const newFile = (name: string): File => {
    const f = {
      name,
      namespaces: new Set<string>(),
      react: false,
      body: new Lines(),
      counter: 0,
    }
    files.push(f)
    return f
  }
  const readers = newFile("read.ts")
  let current: File = readers
  const fresh = (prefix = "v") => `${prefix}${++current.counter}`
  const nameIn = (c: { entry: Entry; name: string }) => {
    current.namespaces.add(c.entry.name)
    return `${c.entry.ns}.${c.name}`
  }

  // What was met as an input and as a result, for the type exports.
  const metAsInput = new Set<ts.Symbol>()
  const metAsResult = new Set<ts.Symbol>()
  const note = (
    type: ts.Type,
    into: Set<ts.Symbol>,
    seen = new Set<ts.Type>(),
  ) => {
    if (seen.has(type)) return
    seen.add(type)
    const own = typeName(type)
    if (own) into.add(own.symbol)
    if (type.isUnionOrIntersection())
      for (const t of type.types) note(t, into, seen)
  }

  /**
   * The type as a consumer writes it in an annotation, by its released name
   * where it has one. For a result (`read`), a literal is its primitive,
   * since a result may grow a value. Undefined when it cannot be named.
   */
  const annotation = (
    type: ts.Type,
    read: boolean,
    depth = 0,
  ): string | undefined => {
    if (depth > 6) return undefined
    const primitive = primitiveOf(type)
    if (primitive && (read || !isLiteralLike(type)))
      return primitive === "any" ? undefined : primitive
    if (isLiteralLike(type)) return checker.typeToString(type)
    if (type.isUnion()) {
      const parts = type.types.map((t) => annotation(t, read, depth + 1))
      if (parts.some((p) => p === undefined)) return undefined
      const unique = [...new Set(parts as string[])]
      if (unique.includes("boolean"))
        return unique.filter((p) => p !== "true" && p !== "false").join(" | ")
      const own = typeName(type)
      if (!read && own) return withArguments(type, own.name, read, depth)
      return unique.join(" | ")
    }
    if (type.flags & ts.TypeFlags.TypeParameter) return undefined
    if (checker.isArrayType(type) || checker.isTupleType(type)) {
      const args = checker.getTypeArguments(type as ts.TypeReference)
      const texts = (checker.isTupleType(type) ? args : args.slice(0, 1)).map(
        (a) => annotation(a, read, depth + 1),
      )
      const element = texts.some((t) => t === undefined)
        ? undefined
        : texts.length === 0
          ? "never"
          : [...new Set(texts)].join(" | ")
      if (element === undefined) return undefined
      const readonly =
        read ||
        (checker.isTupleType(type)
          ? ((type as ts.TypeReference).target as ts.TupleType).readonly
          : type.getSymbol()?.name === "ReadonlyArray")
      return `${readonly ? "readonly " : ""}(${element})[]`
    }
    const own = typeName(type)
    if (own) return withArguments(type, own.name, read, depth)
    if (isExternal(type)) return external(type, read, depth)
    if (type.isIntersection()) {
      const parts = type.types.map((t) => annotation(t, read, depth + 1))
      return parts.some((p) => p === undefined) ? undefined : parts.join(" & ")
    }
    return undefined
  }

  const withArguments = (
    type: ts.Type,
    c: { entry: Entry; name: string },
    read: boolean,
    depth: number,
  ) => {
    const own = typeName(type)
    if (!own) return undefined
    const name = nameIn(c)
    const count = typeParameters(own.symbol).length
    if (count === 0) return name
    const args =
      own.symbol === type.aliasSymbol
        ? type.aliasTypeArguments
        : (type as ts.TypeReference).typeArguments
    // A class or interface lists its own `this` as the last argument.
    const declared = (args ?? []).slice(0, count)
    if (declared.length < count) return undefined
    const texts = declared.map((a) => annotation(a, read, depth + 1))
    return texts.some((t) => t === undefined)
      ? undefined
      : `${name}<${texts.join(", ")}>`
  }

  /** A type from the DOM, React or the standard library, by its global name. */
  const external = (
    type: ts.Type,
    read: boolean,
    depth: number,
  ): string | undefined => {
    const symbol = type.aliasSymbol ?? type.getSymbol()
    if (!symbol) return undefined
    const file =
      symbol.declarations?.[0]?.getSourceFile().fileName.replace(/\\/g, "/") ??
      ""
    let name: string
    if (file.includes("/@types/react/")) {
      current.react = true
      name = `React.${symbol.name}`
    } else if (file.includes("/typescript/lib/"))
      name = checker.getFullyQualifiedName(symbol)
    else return undefined
    const args = type.aliasSymbol
      ? type.aliasTypeArguments
      : (type as ts.TypeReference).typeArguments
    const declaredCount = type.aliasSymbol
      ? (args?.length ?? 0)
      : ((checker.getDeclaredTypeOfSymbol(symbol) as ts.InterfaceType)
          .typeParameters?.length ?? 0)
    const given = (args ?? []).slice(0, declaredCount)
    if (given.length === 0) return name
    const texts = given.map((a) => annotation(a, read, depth + 1))
    return texts.some((t) => t === undefined)
      ? undefined
      : `${name}<${texts.join(", ")}>`
  }

  // ---- Writing values -------------------------------------------------

  const writing: ts.Type[] = []
  let fallbacks = 0

  /** One value of a type, given by the consumer as it is: `given<T>()`. */
  const givenValue = (type: ts.Type) => {
    const name = annotation(type, false)
    if (name) return `given<${name}>()`
    fallbacks++
    return "given<any>()"
  }

  /**
   * Expressions of a type, as a consumer writes them: together they pass
   * each released literal value at least once.
   */
  const values = (type: ts.Type, where: string): string[] => {
    note(type, metAsInput)
    if (type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown))
      return ['"lo-tek"']
    if (type.flags & ts.TypeFlags.Never) return [givenValue(type)]
    if (type.flags & ts.TypeFlags.String) return ['"lo-tek"']
    if (type.flags & ts.TypeFlags.Number) return ["1"]
    if (type.flags & ts.TypeFlags.BigInt) return ["1n"]
    if (type.flags & ts.TypeFlags.ESSymbol) return ['Symbol("lo-tek")']
    if (type.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Void))
      return ["undefined"]
    if (type.flags & ts.TypeFlags.Null) return ["null"]
    if (isLiteralLike(type)) return [checker.typeToString(type)]
    if (type.flags & ts.TypeFlags.TemplateLiteral) {
      const t = type as ts.TemplateLiteralType
      const filler = (x: ts.Type) =>
        x.flags & ts.TypeFlags.Number ? "1" : "lo-tek"
      return [
        JSON.stringify(
          t.texts
            .map(
              (text, i) =>
                text + (t.types[i] ? filler(t.types[i] as ts.Type) : ""),
            )
            .join(""),
        ),
      ]
    }
    if (type.flags & ts.TypeFlags.TypeParameter) {
      const constraint = checker.getBaseConstraintOfType(type)
      return constraint && constraint !== type
        ? values(constraint, where)
        : ['"lo-tek"']
    }
    if (type.isUnion()) {
      const parts = type.types.filter((t) => !isNullish(t))
      if (parts.length === 0) return ["undefined"]
      return [...new Set(parts.flatMap((t) => values(t, where)))]
    }
    const own = typeName(type)
    const implement = own && LEFT_OUT.implementOnlyByPackage[own.symbol.name]
    if (implement) {
      leftOut.add(`${own.symbol.name} as an input: ${implement}`)
      return [givenValue(type)]
    }
    if (
      isExternal(type) &&
      !checker.isArrayType(type) &&
      !checker.isTupleType(type)
    )
      return [givenValue(type)]
    if (writing.includes(type) || writing.length > 8) return [givenValue(type)]
    writing.push(type)
    try {
      if (checker.isArrayType(type)) {
        const [element = checker.getAnyType()] = checker.getTypeArguments(
          type as ts.TypeReference,
        )
        return [`[${values(element, `${where}[]`).join(", ")}]`]
      }
      if (checker.isTupleType(type)) {
        const elements = checker
          .getTypeArguments(type as ts.TypeReference)
          .map((t, i) => values(t, `${where}[${i}]`))
        const count = Math.max(1, ...elements.map((e) => e.length))
        return Array.from(
          { length: count },
          (_, i) => `[${elements.map((e) => e[i % e.length]).join(", ")}]`,
        )
      }
      const calls = type.getCallSignatures()
      const props = members(type, where)
      if (calls.length > 0 && props.length === 0)
        return calls.slice(0, 1).map((signature) => arrow(signature, where))
      const fields = props.map((p) => {
        const optional = !!(p.flags & ts.SymbolFlags.Optional)
        const t = checker.getTypeOfSymbol(p)
        const own = values(
          optional ? checker.getNonNullableType(t) : t,
          `${where}.${p.name}`,
        )
        return {
          key: IDENTIFIER.test(p.name) ? p.name : JSON.stringify(p.name),
          own,
          optional,
        }
      })
      const index = checker.getIndexInfosOfType(type)
      for (const info of index)
        if (info.keyType.flags & ts.TypeFlags.String)
          fields.push({
            key: '"lo-tek"',
            own: values(info.type, `${where}[string]`),
            optional: true,
          })
      const count = Math.max(1, ...fields.map((f) => f.own.length))
      const literals = Array.from(
        { length: count },
        (_, i) =>
          `{ ${fields.map((f) => `${f.key}: ${f.own[i % f.own.length]}`).join(", ")} }`,
      )
      // And one with only what is required, since an optional property made
      // required breaks the consumer that leaves it out, at any depth.
      if (fields.some((f) => f.optional))
        literals.push(
          `{ ${fields
            .filter((f) => !f.optional)
            .map((f) => `${f.key}: ${f.own[0]}`)
            .join(", ")} }`,
        )
      return [...new Set(literals)]
    } finally {
      writing.pop()
    }
  }

  /** A callback as a consumer writes it: the released parameters, read, and a released value back. */
  const arrow = (signature: ts.Signature, where: string): string => {
    const body = new Lines()
    // A generic callback, as `evaluate<T>(script: () => Promise<T>)`, is
    // written generic too, with the released types as they are written:
    // its type parameters are in scope in it.
    const generic = signature.getTypeParameters() ?? []
    const typeText = (t: ts.Type) =>
      checker.typeToString(t, undefined, ts.TypeFormatFlags.NoTruncation)
    const mentionsParameter = (t: ts.Type) =>
      generic.length > 0 &&
      generic.some((g) => typeText(t).includes(typeText(g)))
    const params = signature.parameters.map((p, i) => {
      const t = checker.getTypeOfSymbol(p)
      const rest = !!(
        p.valueDeclaration &&
        ts.isParameter(p.valueDeclaration) &&
        p.valueDeclaration.dotDotDotToken
      )
      const name = `p${i}_${++current.counter}`
      const ann =
        annotation(t, true) ?? (mentionsParameter(t) ? typeText(t) : undefined)
      return { name, t, rest, ann }
    })
    const file = current
    const saved = file.body
    const inner = new Lines()
    file.body = inner
    for (const p of params)
      if (!p.rest) readValue(p.name, p.t, `${where}(${p.name})`)
    const returned = signature.getReturnType()
    if (
      !(
        returned.flags &
        (ts.TypeFlags.Void |
          ts.TypeFlags.Undefined |
          ts.TypeFlags.Any |
          ts.TypeFlags.Unknown)
      )
    )
      inner.add(
        `return ${mentionsParameter(returned) ? `given<${typeText(returned)}>()` : values(returned, `${where}()`)[0]}`,
      )
    file.body = saved
    body.lines.push(...inner.lines)
    const list = params
      .map(
        (p) =>
          `${p.rest ? "..." : ""}${p.name}${p.ann ? `: ${p.rest && !p.ann.startsWith("readonly") ? `${p.ann}[]` : p.ann}` : ""}`,
      )
      .join(", ")
    const typeParameters =
      generic.length > 0 ? `<${generic.map(typeText).join(", ")},>` : ""
    return `${typeParameters}(${list}) => { ${body.lines.map((l) => l.trim()).join("; ")} }`
  }

  // ---- Reading values -------------------------------------------------

  const readerOf = new Map<ts.Symbol, string>()
  const readerBlocks: string[][] = []
  const reading: ts.Type[] = []

  /** `const v: Released = expression`, and then what is in it. */
  const readValue = (expression: string, type: ts.Type, where: string) => {
    note(type, metAsResult)
    const out = current.body
    const nullable = type.isUnion() && type.types.some(isNullish)
    const inner = nullable ? checker.getNonNullableType(type) : type
    const ann = annotation(type, true)
    const v = fresh()
    out.add(`const ${v}${ann ? `: ${ann}` : ""} = ${expression}`)
    if (inner.flags & ts.TypeFlags.Never) return
    if (nullable)
      out.block(`if (${v} != null)`, () => readInside(v, inner, where))
    else readInside(v, inner, where)
  }

  const readInside = (v: string, type: ts.Type, where: string) => {
    const out = current.body
    if (
      primitiveOf(type) ||
      isLiteralLike(type) ||
      type.flags & ts.TypeFlags.TemplateLiteral
    )
      return
    if (type.isUnion()) {
      // What every member has; a union of literals is read as its primitive.
      if (type.types.every((t) => primitiveOf(t) || isLiteralLike(t))) return
    }
    const symbol = type.getSymbol()
    if (symbol?.name === "Promise" && isExternal(type)) {
      const [inner] = checker.getTypeArguments(type as ts.TypeReference)
      if (inner) {
        const x = fresh("x")
        out.block(
          `void ${v}.then((${x}) =>`,
          () => readValue(x, inner, `${where}.then`),
          "})",
        )
      }
      return
    }
    if (symbol?.name === "CustomEvent" && isExternal(type)) {
      const detail = checker.getPropertyOfType(type, "detail")
      if (detail)
        readValue(
          `${v}.detail`,
          checker.getTypeOfSymbol(detail),
          `${where}.detail`,
        )
      return
    }
    if (isExternal(type)) return
    if (checker.isArrayType(type) || checker.isTupleType(type)) {
      const args = checker.getTypeArguments(type as ts.TypeReference)
      if (args.length === 0) return
      // A tuple is read element by element only when they are all of one
      // type, as the list of the values of an option is.
      const [element] = args
      if (!element) return
      if (
        checker.isTupleType(type) &&
        new Set(args.map((a) => annotation(a, true))).size > 1
      )
        return
      const x = fresh("x")
      out.block(`for (const ${x} of ${v})`, () =>
        readInside(x, element, `${where}[]`),
      )
      return
    }
    // A named object type is read by one function, which keeps the program
    // small and lets a type that holds itself be read.
    const own = typeName(type)
    if (own && annotation(type, true) === nameIn(own.name)) {
      out.add(`${readerFor(own.symbol, type)}(${v})`)
      return
    }
    if (reading.includes(type) || reading.length > 8) return
    reading.push(type)
    try {
      readMembers(v, type, where)
    } finally {
      reading.pop()
    }
  }

  const readerFor = (symbol: ts.Symbol, type: ts.Type): string => {
    const existing = readerOf.get(symbol)
    if (existing) return existing
    const c = named(symbol)
    if (!c) throw new Error(`${symbol.name} has no released name.`)
    const name = `read_${c.entry.slug.replace(/-/g, "_")}_${c.name}`
    readerOf.set(symbol, name)
    // Written on its own and added after, since a reader met while this one
    // is written gets a function of its own, not one inside this.
    const saved = current
    const savedBody = readers.body
    current = readers
    readers.body = new Lines()
    const ann = nameIn(c)
    readers.body.block(`export function ${name}(v: ${ann}): void`, () => {
      reading.push(type)
      try {
        readMembers("v", type, c.name)
      } finally {
        reading.pop()
      }
    })
    readerBlocks.push(readers.body.lines)
    readers.body = savedBody
    current = saved
    return name
  }

  /** Calls a value that can be called, constructs one that can be constructed, and reads every member. */
  /**
   * The type a property takes when it is assigned, where the consumer may
   * assign it: a property declared without `readonly`, or an accessor with a
   * setter. A tuple is left alone, since assigning one breaks when it grows,
   * and so is a function.
   */
  const writeType = (p: ts.Symbol): ts.Type | undefined => {
    for (const d of p.declarations ?? []) {
      if (ts.isSetAccessorDeclaration(d) && d.parameters[0])
        return checker.getTypeAtLocation(d.parameters[0])
      if (
        (ts.isPropertySignature(d) || ts.isPropertyDeclaration(d)) &&
        !(ts.getCombinedModifierFlags(d) & ts.ModifierFlags.Readonly)
      ) {
        const t = checker.getTypeOfSymbol(p)
        const bare = checker.getNonNullableType(t)
        // A function is the package's to give, not the consumer's to swap.
        return checker.isTupleType(bare) || bare.getCallSignatures().length > 0
          ? undefined
          : t
      }
    }
    return undefined
  }

  /**
   * The members of a union of object types, one by one: narrowed on the
   * discriminant where one exists (`kind`, `type`), otherwise on a property
   * only that member has, so a member only one of them has is read too.
   */
  const readVariants = (v: string, members: ts.Type[], where: string) => {
    const out = current.body
    const literalsOf = (t: ts.Type) =>
      (t.isUnion() ? t.types : [t]).every(isLiteralLike)
        ? (t.isUnion() ? t.types : [t]).map((x) => checker.typeToString(x))
        : undefined
    const discriminant = checker
      .getPropertiesOfType(members[0] as ts.Type)
      .map((p) => p.name)
      .find((name) => {
        const sets = members.map((m) => {
          const q = checker.getPropertyOfType(m, name)
          return q && !(q.flags & ts.SymbolFlags.Optional)
            ? literalsOf(checker.getTypeOfSymbol(q))
            : undefined
        })
        if (sets.some((x) => x === undefined)) return false
        const all = sets.flat()
        return new Set(all).size === all.length
      })
    for (const m of members) {
      let condition: string | undefined
      if (discriminant) {
        const values = literalsOf(
          checker.getTypeOfSymbol(
            checker.getPropertyOfType(m, discriminant) as ts.Symbol,
          ),
        )
        condition = (values ?? [])
          .map((x) => `${property(v, discriminant)} === ${x}`)
          .join(" || ")
      } else {
        const own = checker
          .getPropertiesOfType(m)
          .find(
            (p) =>
              !(p.flags & ts.SymbolFlags.Optional) &&
              members.every(
                (o) => o === m || !checker.getPropertyOfType(o, p.name),
              ),
          )
        if (own) condition = `${JSON.stringify(own.name)} in ${v}`
      }
      if (condition)
        out.block(`if (${condition})`, () => readMembers(v, m, where))
    }
  }

  const readMembers = (v: string, type: ts.Type, where: string) => {
    const out = current.body
    if (
      type.isUnion() &&
      type.types.length > 1 &&
      type.types.every(
        (t) => !!(t.flags & ts.TypeFlags.Object) && !isExternal(t),
      ) &&
      !type.types.some((t) => t.getCallSignatures().length > 0)
    ) {
      readVariants(v, type.types, where)
      return
    }
    type.getCallSignatures().forEach((signature) => {
      call(v, signature, where, "")
    })
    type.getConstructSignatures().forEach((signature) => {
      call(v, signature, where, "new ")
    })
    for (const p of members(type, where)) {
      const t = checker.getTypeOfSymbol(p)
      const isMethod = (p.declarations ?? []).some(
        (d) => ts.isMethodSignature(d) || ts.isMethodDeclaration(d),
      )
      if (isMethod) {
        for (const signature of checker
          .getNonNullableType(t)
          .getCallSignatures())
          call(property(v, p.name), signature, `${where}.${p.name}`, "")
        continue
      }
      readValue(property(v, p.name), t, `${where}.${p.name}`)
      // And assigned a released value, where the consumer may assign it.
      // A text, a number, a flag or one of their values is written as a
      // released value; an object is given back what was read from it, since
      // writing a result whole would break on a field the promise lets it gain.
      const writable = writeType(p)
      if (writable) {
        const bare = checker.getNonNullableType(writable)
        const simple = (bare.isUnion() ? bare.types : [bare]).every(
          (t) => !!primitiveOf(t) || isLiteralLike(t),
        )
        const target = property(v, p.name)
        out.add(
          `${target} = ${simple ? values(bare, `${where}.${p.name}`)[0] : target}`,
        )
      }
    }
    for (const info of checker.getIndexInfosOfType(type))
      if (info.keyType.flags & ts.TypeFlags.String)
        readValue(`${v}["lo-tek"]`, info.type, `${where}[string]`)
  }

  /**
   * One call for each combination of the released values, the first one
   * read; and where there are optional parameters, one call with only the
   * required ones.
   */
  const call = (
    target: string,
    signature: ts.Signature,
    where: string,
    prefix: string,
  ) => {
    const out = current.body
    const params = signature.parameters.map((p) => {
      const t = checker.getTypeOfSymbol(p)
      const declaration = p.valueDeclaration as
        | ts.ParameterDeclaration
        | undefined
      const rest = !!declaration?.dotDotDotToken
      const optional =
        !!declaration &&
        (!!declaration.questionToken || !!declaration.initializer || rest)
      const own = rest
        ? values(
            checker.getTypeArguments(t as ts.TypeReference)[0] ?? t,
            `${where}(...${p.name})`,
          )
        : values(
            optional ? checker.getNonNullableType(t) : t,
            `${where}(${p.name})`,
          )
      return { own, optional, rest }
    })
    const count = Math.max(1, ...params.map((p) => p.own.length))
    const returned = signature.getReturnType()
    const ignore = !!(
      returned.flags &
      (ts.TypeFlags.Void | ts.TypeFlags.Undefined)
    )
    for (let i = 0; i < count; i++) {
      const args = params.map((p) => p.own[i % p.own.length]).join(", ")
      const expression = `${prefix}${target}(${args})`
      if (i === 0 && !ignore) readValue(expression, returned, `${where}()`)
      else out.add(`void ${expression}`)
    }
    const required = params.filter((p) => !p.optional)
    if (required.length < params.length)
      out.add(
        `void ${prefix}${target}(${required.map((p) => p.own[0]).join(", ")})`,
      )
  }

  // ---- The entries ----------------------------------------------------

  const entryFiles = new Map<string, File>()
  for (const entry of entries) {
    const file = newFile(`${entry.slug}.ts`)
    entryFiles.set(entry.name, file)
    current = file
    file.namespaces.add(entry.name)
    const values: string[] = []
    for (const s of exportsOf.get(entry.name) ?? []) {
      if (leftOutName(entry.name, s.name)) continue
      const target =
        s.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(s) : s
      if (!(target.flags & ts.SymbolFlags.Value)) continue
      values.push(s.name)
      const type = checker.getTypeOfSymbol(target)
      file.body.block(`/* ${s.name} */`, () =>
        readValue(property(entry.ns, s.name), type, `${entry.name} ${s.name}`),
      )
    }
    used.values[entry.name] = values
  }

  // The types, once everything a value reaches has been met.
  for (const entry of entries) {
    const file = entryFiles.get(entry.name)
    if (!file) continue
    current = file
    const types: string[] = []
    for (const s of exportsOf.get(entry.name) ?? []) {
      if (leftOutName(entry.name, s.name)) continue
      const target =
        s.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(s) : s
      if (!(target.flags & ts.SymbolFlags.Type)) continue
      types.push(s.name)
      writeTypeUse(entry, s.name, target)
    }
    used.types[entry.name] = types
  }

  function writeTypeUse(entry: Entry, name: string, symbol: ts.Symbol) {
    const out = current.body
    const declared = checker.getDeclaredTypeOfSymbol(symbol)
    const parameters = typeParameters(symbol)
    const reference = `${entry.ns}.${name}`
    if (parameters.length > 0) {
      // A generic type is named with `unknown` for each parameter: the
      // consumer can only say that the name still takes as many.
      out.add(
        `type T${++current.counter} = ${reference}<${parameters.map(() => "unknown").join(", ")}>`,
      )
      leftOut.add(
        `${entry.name} ${name}: generic, so only named, with unknown for each type parameter; what it maps a consumer's own type to is not held.`,
      )
      return
    }
    const asInput = metAsInput.has(symbol)
    const asResult = metAsResult.has(symbol)
    const literals = declared.isUnion()
      ? declared.types.every((t) => isLiteralLike(t) || isNullish(t))
      : isLiteralLike(declared)
    const isClass = !!(symbol.flags & ts.SymbolFlags.Class)
    const implement = LEFT_OUT.implementOnlyByPackage[name]
    // A type met as an input is written, one met as a result is read. One
    // met as neither is read, and also written when it is a union of
    // literals: an object written whole would fail on a new field, which a
    // result may gain.
    const write = !isClass && !implement && (asInput || literals)
    const read = asResult || !asInput || literals
    out.block(`/* type ${name} */`, () => {
      if (write)
        for (const value of values(declared, `${entry.name} ${name}`))
          out.add(`const ${fresh("w")}: ${reference} = ${value}`)
      if (read)
        readValue(`given<${reference}>()`, declared, `${entry.name} ${name}`)
    })
  }

  // ---- The global declarations ----------------------------------------

  const globals = newFile("globals.ts")
  current = globals
  globals.body.add('import type {} from "@lo-tek/interfaces/register"')
  const global = (name: string) => {
    const symbol = checker.resolveName(
      name,
      undefined,
      ts.SymbolFlags.Interface,
      false,
    )
    if (!symbol) throw new Error(`Found no global ${name}.`)
    return checker.getDeclaredTypeOfSymbol(symbol)
  }
  const tags = global("HTMLElementTagNameMap")
  for (const p of checker
    .getPropertiesOfType(tags)
    .filter(
      (p) => p.name.startsWith("lt-") && (p.declarations ?? []).some(inPackage),
    )) {
    const t = checker.getTypeOfSymbol(p)
    const ann = annotation(t, true)
    globals.body.block(`/* <${p.name}> */`, () => {
      globals.body.add(
        `const ${fresh("e")}${ann ? `: ${ann}` : ""} = document.createElement(${JSON.stringify(p.name)})`,
      )
      globals.body.add(
        `const ${fresh("q")}${ann ? `: ${ann} | null` : ""} = document.querySelector(${JSON.stringify(p.name)})`,
      )
    })
  }
  for (const map of ["HTMLElementEventMap", "DocumentEventMap"]) {
    const target =
      map === "DocumentEventMap" ? "document" : "given<HTMLElement>()"
    for (const p of checker
      .getPropertiesOfType(global(map))
      .filter((p) => (p.declarations ?? []).some(inPackage))) {
      const t = checker.getTypeOfSymbol(p)
      const e = fresh("event")
      const detail = checker.getPropertyOfType(t, "detail")
      globals.body.add(
        `${target}.addEventListener(${JSON.stringify(p.name)}, (${e}) => {`,
      )
      const saved = globals.body
      const inner = new Lines()
      globals.body = inner
      if (detail)
        readValue(
          `${e}.detail`,
          checker.getTypeOfSymbol(detail),
          `${map} ${p.name}.detail`,
        )
      globals.body = saved
      for (const line of inner.lines) globals.body.add(`  ${line}`)
      globals.body.add("})")
    }
  }

  // ---- JSX ------------------------------------------------------------

  const jsxFiles: File[] = []
  // The module "react" as the package's declarations resolve it, with the
  // augmentation in `jsx/react.d.ts` merged in.
  const reactFile = program
    .getSourceFiles()
    .find((f) =>
      f.fileName.replace(/\\/g, "/").endsWith("/@types/react/index.d.ts"),
    )
  const reactModule = reactFile && checker.getSymbolAtLocation(reactFile)
  const jsxNamespace =
    reactModule &&
    checker.getExportsOfModule(reactModule).find((s) => s.name === "JSX")
  const intrinsic =
    jsxNamespace &&
    checker
      .getExportsOfModule(jsxNamespace)
      .find((s) => s.name === "IntrinsicElements")
  if (!intrinsic)
    throw new Error(
      "Found no JSX.IntrinsicElements in the declarations of react.",
    )
  for (const entry of ["./react-jsx", "./react"]) {
    if (!entries.some((e) => e.name === entry)) continue
    const file = newFile(`jsx-${entry.slice(2)}.tsx`)
    current = file
    jsxFiles.push(file)
    file.body.add(`import type {} from ${JSON.stringify(specifier(entry))}`)
    const elements = checker.getDeclaredTypeOfSymbol(intrinsic)
    const tagsInJsx = checker
      .getPropertiesOfType(elements)
      .filter(
        (p) =>
          p.name.startsWith("lt-") && (p.declarations ?? []).some(inPackage),
      )
    file.body.block("export function Elements()", () => {
      file.body.add("return (")
      file.body.add("  <>")
      for (const p of tagsInJsx) {
        const t = checker.getTypeOfSymbol(p)
        const attributes = members(t, `<${p.name}>`).map((a) => ({
          name: a.name,
          own: values(
            checker.getNonNullableType(checker.getTypeOfSymbol(a)),
            `<${p.name}> ${a.name}`,
          ),
        }))
        const count = Math.max(1, ...attributes.map((a) => a.own.length))
        for (let i = 0; i < count; i++)
          file.body.add(
            `    <${p.name} ${attributes.map((a) => `${a.name}={${a.own[i % a.own.length]}}`).join(" ")} />`,
          )
      }
      file.body.add("  </>")
      file.body.add(")")
    })
  }

  // ---- The files --------------------------------------------------------

  for (const block of readerBlocks.sort((a, b) =>
    (a[0] ?? "") < (b[0] ?? "") ? -1 : 1,
  ))
    readers.body.lines.push(...block, "")
  const byName = new Map(entries.map((e) => [e.name, e]))
  const out: Record<string, string> = {}
  for (const file of files) {
    const head: string[] = [
      "// Generated by interfaces/scripts/promise-consumer.ts at a release. Do not edit: see released/README.md.",
    ]
    if (file.react) head.push('import type * as React from "react"')
    for (const name of [...file.namespaces].sort()) {
      const entry = byName.get(name)
      if (!entry) continue
      head.push(
        `import * as ${entry.ns} from ${JSON.stringify(specifier(name))}`,
      )
    }
    if (file !== readers) {
      const used = [...readerOf.values()].filter((r) =>
        file.body.lines.some((l) => l.includes(`${r}(`)),
      )
      if (used.length > 0)
        head.push(`import { ${used.sort().join(", ")} } from "./read.js"`)
    }
    head.push('import { given } from "./given.js"')
    out[file.name] = `${[...head, "", ...file.body.lines].join("\n")}\n`
  }
  out["given.ts"] =
    `// Generated by interfaces/scripts/promise-consumer.ts at a release. Do not edit: see released/README.md.

/**
 * A value the consumer holds, of a type it does not write itself: an
 * element, a page, a \`Core\` it was given. The program is compiled, never run.
 */
export function given<T>(): T {
  throw new Error("The released consumer is compiled, never run.")
}
`
  out["tsconfig.json"] = `${JSON.stringify(
    {
      compilerOptions: {
        target: "ES2022",
        lib: ["ES2022", "DOM", "DOM.Iterable"],
        module: "ESNext",
        moduleResolution: "bundler",
        jsx: "react-jsx",
        strict: true,
        noEmit: true,
        skipLibCheck: true,
        types: [],
      },
      include: ["*.ts", "*.tsx"],
    },
    null,
    2,
  )}\n`
  if (fallbacks > 0)
    leftOut.add(
      `${fallbacks} values written as given<any>(): their type could not be named.`,
    )
  void relative
  void jsxFiles
  return { files: out, used, leftOut: [...leftOut].sort() }
}
