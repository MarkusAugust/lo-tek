package no.lotek.build

import groovy.json.JsonSlurper
import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * `Lt.kt` is in the sources jar, and it is what a developer reads in the IDE
 * to learn what a builder function writes. The generator wrote a branch for
 * every option in the table of every part, also where the option adds
 * nothing: `Lt.sessionTimeout` had 24 `if (warnAt != null) { }`, and
 * `Lt.toast` an `if (closeLabel != null)` around an empty `if`/`else`. The
 * output was right, and the code was noise.
 */
class EmptyBranchesTest {
    /**
     * The branches without a statement, found again after each one is taken
     * out, so an `if` around only empty branches is found too.
     */
    private fun emptyBranches(code: String): List<String> {
        val both = Regex("""if \([^\n]*\) \{\s*\} else \{\s*\}""")
        val emptyElse = Regex("""\} else \{\s*\}""")
        val emptyIf = Regex("""if \(([^\n]*)\) \{\s*\}""")
        val found = mutableListOf<String>()
        var text = code
        while (true) {
            both.find(text)?.let { m ->
                found += listOf(m.value.lineSequence().first().trim(), "} else {")
                text = text.replaceRange(m.range, "")
            } ?: emptyElse.find(text)?.let { m ->
                found += "} else {"
                text = text.replaceRange(m.range, "}")
            } ?: emptyIf.find(text)?.let { m ->
                found += m.value.lineSequence().first().trim()
                // Before an `else` with statements, the `if` stays, with a statement, so it is counted once.
                val beforeElse = text.startsWith(" else", m.range.last + 1)
                text = text.replaceRange(m.range, if (beforeElse) "if (${m.groupValues[1]}) { x }" else "")
            } ?: break
        }
        return found
    }

    @Test
    fun `the count finds an if around empty branches`() {
        val code = "if (a != null) {\n    if (a.isEmpty()) {\n    } else {\n    }\n}\n"
        assertEquals(listOf("if (a.isEmpty()) {", "} else {", "if (a != null) {"), emptyBranches(code))
        assertEquals(listOf("if (b.isEmpty()) {"), emptyBranches("if (b.isEmpty()) {\n} else {\n    a = 1\n}\n"))
        assertEquals(emptyList(), emptyBranches("if (c) {\n    a = 1\n}\n"))
    }

    @Test
    fun `the generated Lt has no branch without a statement`() {
        // The manifest in the repository, which the package carries and the build reads.
        val manifest = File("../../interfaces/manifest/manifest.json")
        assertTrue(manifest.isFile, "No manifest at ${manifest.absolutePath}")
        @Suppress("UNCHECKED_CAST")
        val parsed = JsonSlurper().parse(manifest) as Map<String, Any?>
        val lt = Generator(parsed).files().getValue("Lt.kt")
        assertTrue("fun toast(" in lt && "fun sessionTimeout(" in lt, "The builder functions with a table are not in Lt.kt.")
        assertEquals(emptyList(), emptyBranches(lt))
    }
}
