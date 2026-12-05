package no.lotek.intellij

import com.intellij.ide.plugins.PluginManagerCore
import com.intellij.lang.documentation.ide.IdeDocumentationTargetProvider
import com.intellij.openapi.extensions.PluginId
import com.intellij.platform.backend.documentation.impl.computeDocumentationBlocking
import com.intellij.testFramework.fixtures.BasePlatformTestCase
import com.intellij.testFramework.fixtures.impl.CodeInsightTestFixtureImpl
import java.io.File

/**
 * That the IDE and the plugin do not say the same thing twice, where the IDE
 * has the elements from `web-types.json` in the npm package.
 *
 * The IDE reads the file with the JavaScript plugin, which the tests run
 * with, as IntelliJ IDEA does from 2026.1 also without a subscription.
 */
class WebTypesTest : BasePlatformTestCase() {
    override fun setUp() {
        super.setUp()
        assertTrue("the JavaScript plugin should be loaded", PluginManagerCore.getPlugin(PluginId.getId("JavaScript"))?.isEnabled == true)
        myFixture.addFileToProject("package.json", """{"name": "app", "dependencies": {"@lo-tek/interfaces": "*"}}""")
        val installed = "node_modules/@lo-tek/interfaces"
        myFixture.addFileToProject("$installed/package.json", """{"name": "@lo-tek/interfaces", "version": "0.0.0", "web-types": "./web-types.json"}""")
        myFixture.addFileToProject("$installed/web-types.json", File(System.getProperty("manifest")).parentFile.resolveSibling("web-types.json").readText())
        CodeInsightTestFixtureImpl.ensureIndexesUpToDate(project)
    }

    private fun listed(content: String, file: String = "page.html"): List<String> {
        myFixture.configureByText(file, content)
        myFixture.completeBasic()
        return myFixture.lookupElementStrings ?: error("no list, the text is ${myFixture.editor.document.text}")
    }

    /** The same markup in an HTML file and in a string in Kotlin. */
    private fun places(html: String) = mapOf("page.html" to html, "View.kt" to "// language=HTML\nval view = \"$html\"")

    fun `test the IDE has the names from web-types`() {
        // With a manifest without <lt-popover> and lt-card the plugin does
        // not know them, so what is suggested is the IDE's own. Without this
        // the test below would pass where the IDE reads nothing. From 2026.1
        // the IDE reads them in a string too.
        myFixture.addFileToProject(
            "build/lotek/manifest.json",
            File(System.getProperty("manifest"))
                .readText()
                .replaceFirst("\"lt-popover\": {", "\"lt-hanging\": {")
                .replace("\"lt-card\": {", "\"lt-claim\": {"),
        )
        for ((file, content) in places("<main><lt-<caret></main>")) {
            val out = listed(content, file)
            assertTrue("lt-hanging from the plugin and lt-popover from the IDE in $file, got $out", out.containsAll(listOf("lt-hanging", "lt-popover")))
        }
        for ((file, content) in places("<div class='lt-c<caret>'></div>")) {
            val out = listed(content, file)
            assertTrue("lt-claim from the plugin and lt-card from the IDE in $file, got $out", out.containsAll(listOf("lt-claim", "lt-card")))
        }
    }

    fun `test nothing is suggested twice`() {
        for (markup in listOf(
            "<main><lt-<caret></main>",
            "<lt-popover <caret>></lt-popover>",
            "<lt-popover placement='<caret>'></lt-popover>",
            "<div class='lt-c<caret>'></div>",
            "<button class='lt-button' data-variant='<caret>'></button>",
        )) {
            for ((file, content) in places(markup)) {
                val out = listed(content, file)
                val twice = out.groupingBy { it }.eachCount().filterValues { it > 1 }.keys
                assertTrue("$markup in $file gave $twice twice", twice.isEmpty())
            }
        }
    }

    fun `test an element and an attribute have one documentation`() {
        for ((content, says) in listOf(
            "<lt-pop<caret>over></lt-popover>" to "A panel that hangs from a button",
            "<lt-popover plac<caret>ement=\"top-end\"></lt-popover>" to "Which edge of the button",
        )) {
            myFixture.configureByText("page.html", content)
            val found =
                IdeDocumentationTargetProvider
                    .getInstance(project)
                    .documentationTargets(myFixture.editor, myFixture.file, myFixture.editor.caretModel.offset)
                    .mapNotNull { computeDocumentationBlocking(it.createPointer())?.html }
                    .filter { says in it }
            assertEquals("one text about $content, got $found", 1, found.size)
        }
    }
}
