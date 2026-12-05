package no.lotek

/**
 * Fails with the findings as the message if LO-TEK finds anything in [html].
 *
 * For ordinary tests, with any test framework: it throws an
 * `AssertionError`, which JUnit, Kotest and TestNG all understand.
 *
 * ```kotlin
 * @Test
 * fun `the form is wired correctly`() {
 *     assertLotek(app.render("/form"))
 * }
 * ```
 *
 * By default a whole page is checked, with [Lotek.diagnosePage]: that every
 * id something points to exists, and that every field is wired. If [html] is
 * a piece of a page, like a template or a component, set [fragment], and
 * then only the vocabulary is checked, with [Lotek.diagnoseMarkup].
 *
 * With [css], the text of the stylesheets the page loads, it also reports a
 * class none of them styles, and a value without a rule.
 *
 * With [manifest], the text of a `manifest.json`, it checks against that one
 * instead of the manifest in the package, as [Lotek.diagnoseMarkup] does:
 * the one `lotekManifest` writes, with the components the project has taken
 * over.
 *
 * The message has one line per finding, like `12:30: error: message [rule]`,
 * and that is what a coding agent reads and fixes from.
 *
 * A finding with the severity `info` is valid markup that is probably not
 * what was meant. It does not make the test fail, and is not in the message:
 * [Lotek.diagnosePage] gives it.
 */
fun assertLotek(html: String, fragment: Boolean = false, css: List<String>? = null, manifest: String? = null) {
    report(if (fragment) Lotek.diagnoseMarkup(html, css, manifest) else Lotek.diagnosePage(html, css, manifest))
}

/**
 * Fails with the findings as the message if LO-TEK finds anything on the
 * page as the browser rendered it, with the stylesheets it loaded: what
 * [assertLotek] finds, and a class no stylesheet styles, or a value without
 * a rule.
 *
 * [evaluate] runs a script on the page and returns the result. With
 * Playwright for Java:
 *
 * ```kotlin
 * page.navigate("http://localhost:8080/form")
 * assertLotekRendered { script -> page.evaluate(script) }
 * ```
 */
fun assertLotekRendered(evaluate: (String) -> Any?) = assertRendered(null, evaluate)

/**
 * The same, against [manifest], the text of a `manifest.json`, instead of
 * the manifest in the package: the one `lotekManifest` writes, with the
 * components the project has taken over.
 *
 * ```kotlin
 * assertLotekRendered(manifest) { script -> page.evaluate(script) }
 * ```
 */
fun assertLotekRendered(manifest: String, evaluate: (String) -> Any?) = assertRendered(manifest, evaluate)

private fun assertRendered(manifest: String?, evaluate: (String) -> Any?) {
    val rendered = evaluate(Lotek.READ_RENDERED_PAGE) as? Map<*, *>
        ?: throw IllegalStateException("The script that reads the page did not return an object with html and css.")
    report(Lotek.diagnoseRendered(rendered, manifest))
}

private fun report(all: List<Finding>) {
    val findings = all.filter { it.severity != "info" }
    if (findings.isEmpty()) return
    val lines = findings.joinToString("\n") { "${it.line}:${it.column}: ${severityWord(it)}: ${it.message} [${it.rule}]" }
    val count = if (findings.size == 1) "one finding" else "${findings.size} findings"
    throw AssertionError("LO-TEK found $count:\n$lines")
}

private fun severityWord(finding: Finding): String = if (finding.severity == "error") "error" else "warning"
