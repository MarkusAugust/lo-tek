package no.lotek.intellij

import com.intellij.codeInsight.lookup.LookupElementPresentation
import com.intellij.testFramework.fixtures.BasePlatformTestCase

/**
 * That the classes, the elements and their attributes are suggested where
 * they should be, and nothing is suggested where they should not be.
 *
 * The test project has no npm package, so the IDE has nothing from
 * `web-types.json`, and what is suggested is the plugin's. `WebTypesTest` has
 * the package. The tests cover both an ordinary file and HTML injected into a
 * string.
 */
class CompletionTest : BasePlatformTestCase() {
    /**
     * The suggestions completion gives at this place.
     *
     * If there is only one match, IntelliJ inserts it at once and closes the
     * list, and then `lookupElementStrings` is null. That is not the same as
     * nothing being suggested, so the one match is read from the document
     * instead. Without this, a successful autocompletion looked like an empty
     * list, and the test failed correct code.
     */
    private fun suggestions(
        fileName: String,
        content: String,
    ): List<String> {
        myFixture.configureByText(fileName, content)
        val elements = myFixture.completeBasic()

        myFixture.lookupElementStrings?.let { return it }
        if (elements != null) return elements.map { it.lookupString }

        /*
         * `completeBasic` returns null when it inserted the one match itself.
         *
         * Then the list is closed, and what was inserted must be read from
         * the document. The text before the caret is compared with what was
         * there before: if it is unchanged, nothing happened, and that is not
         * the same as a suggestion. Without that comparison the helper
         * reported the user's own text as if the plugin had delivered it.
         */
        val before = content.substringBefore("<caret>").takeLastWhile { !it.isWhitespace() && it != '"' && it != '\'' }
        val text = myFixture.editor.document.text
        val end = myFixture.editor.caretModel.offset
        val start = text.lastIndexOfAny(charArrayOf(' ', '"', '\'', '\n', '='), end - 1) + 1
        val after = text.substring(start, end)

        return if (after != before && after.startsWith("lt-")) listOf(after) else emptyList()
    }

    fun `test suggests classes in an ordinary HTML file`() {
        val out = suggestions("test.html", """<button class="lt-<caret>">Save</button>""")
        assertTrue("lt-button should be included, got $out", out.contains("lt-button"))
        assertTrue("lt-table should be included", out.contains("lt-table"))
    }

    fun `test finds the right class from a longer prefix`() {
        val out = suggestions("test.html", """<table class="lt-tab<caret>">""")
        assertTrue("lt-table should be included, got $out", out.contains("lt-table"))
    }

    fun `test finds the second class in a value with several`() {
        val out = suggestions("test.html", """<button class="my-own lt-but<caret>">""")
        assertTrue("lt-button should be included, got $out", out.contains("lt-button"))
    }

    /*
     * That the prefix actually filters, not just that something comes out.
     *
     * Without this, all the tests passed even when completion listed the
     * whole list regardless of what was before the caret. It tells «found
     * the right class» apart from «found all classes, and one of them was
     * right».
     */
    fun `test filters on what is already typed`() {
        val all = suggestions("test.html", """<button class="lt-<caret>">""")
        val narrow = suggestions("test.html", """<button class="lt-tab<caret>">""")

        assertTrue("lt- should give the whole list, got ${all.size}", all.size > 50)
        assertTrue("lt-tab should give fewer, got ${narrow.size}", narrow.size < all.size)
        assertTrue("lt-table should be among them", narrow.contains("lt-table"))
        assertFalse("lt-button should not be included", narrow.contains("lt-button"))
    }

    fun `test suggests nothing outside a class value`() {
        val out = suggestions("test.html", """<button id="lt-<caret>">""")
        assertFalse("should not suggest in id, got $out", out.contains("lt-button"))
    }

    fun `test works on an unquoted value`() {
        // An unquoted value is valid HTML. When only quotes counted,
        // `class=lt-` gave nothing.
        val out = suggestions("test.html", """<div class=lt-tab<caret>""")
        assertTrue("lt-table should be included, got $out", out.contains("lt-table"))
    }

    fun `test suggests nothing in the long forms of a bound class attribute`() {
        /*
         * Vue and Alpine take a JavaScript expression in `x-bind:class` and
         * `v-bind:class`, and the core does not read them as class
         * attributes.
         */
        for (attribute in listOf("x-bind:class", "v-bind:class")) {
            val out = suggestions("test.html", """<div $attribute="lt-<caret>">""")
            assertFalse("should suggest nothing in $attribute, got $out", out.contains("lt-button"))
        }
    }

    fun `test suggests nothing in a bound class attribute before a name is begun`() {
        /*
         * `:class` takes an expression too, where a variable or an operator
         * stands as often as a class. A list of every class at each of them
         * is in the way, so nothing is suggested until a name is begun.
         */
        for (value in listOf("<caret>", "active ? <caret>", "['<caret>lt-button']", "isAc<caret>")) {
            val out = suggestions("test.html", """<div :class="$value">""")
            assertTrue("should suggest no class in :class=\"$value\", got $out", out.none { it.startsWith("lt-") })
        }
    }

    fun `test suggests the classes a begun name begins in a bound class attribute`() {
        val out = suggestions("test.html", """<div :class="['lt-b<caret>']">""")
        assertTrue("lt-button and lt-badge should be included, got $out", out.containsAll(listOf("lt-badge", "lt-breadcrumbs", "lt-button")))
        assertFalse("lt-table should not be included, got $out", out.contains("lt-table"))
        val inKotlin =
            suggestions(
                "View.kt",
                """
                // language=HTML
                val view = ""${'"'}
                    <div :class="{ 'lt-b<caret>': on }">
                ""${'"'}
                """.trimIndent(),
            )
        assertTrue("lt-button should be included in an injected string, got $inKotlin", inKotlin.contains("lt-button"))
    }

    fun `test is not fooled by a class equals sign in another value`() {
        // The loop stops at the closing quote, and without the requirement
        // that `=` stands right before the name, the `=` from the value's
        // content was left.
        val out = suggestions("test.html", """<div title="class=" lt-<caret>""")
        assertFalse("should not suggest here, got $out", out.contains("lt-button"))
    }

    fun `test suggests nothing in plain text`() {
        val out = suggestions("test.html", """<p>lt-<caret></p>""")
        assertFalse("should not suggest in body text, got $out", out.contains("lt-button"))
    }

    fun `test suggests nothing in text right after a closed tag`() {
        /*
         * The tag is closed, so the caret is in content and not in an
         * attribute.
         *
         * Without the check that the tag is open, the code finds `class=`
         * further back in the same tag, and sees no whitespace between it and
         * the caret. The test above does not catch this: there is no `=` at
         * all there, so it stops for another reason.
         */
        val out = suggestions("test.html", """<div class="a">lt-<caret>""")
        assertFalse("should not suggest after a closed tag, got $out", out.contains("lt-button"))
    }

    fun `test suggests in HTML injected into a Kotlin string`() {
        // This is the whole reason the plugin exists. `language=HTML` is
        // IntelliJ's comment-based injection and gives the same fragment as
        // @Language("HTML").
        val out =
            suggestions(
                "View.kt",
                """
                // language=HTML
                val table = ""${'"'}
                    <table class="lt-<caret>">
                ""${'"'}
                """.trimIndent(),
            )
        assertTrue("lt-table should be included in an injected string, got $out", out.contains("lt-table"))
    }

    /** The same markup in an HTML file, and in a string in Java and in Kotlin. */
    private fun places(html: String) =
        mapOf(
            "page.html" to html,
            "View.java" to "class View {\n    // language=HTML\n    String view = \"$html\";\n}\n",
            "View.kt" to
                """
                // language=HTML
                val view = ""${'"'}
                    $html
                ""${'"'}
                """.trimIndent(),
        )

    /** What is in the list. A test that uses it asks where there is more than one suggestion. */
    private fun listed(
        fileName: String,
        content: String,
    ): List<String> {
        myFixture.configureByText(fileName, content)
        myFixture.completeBasic()
        return myFixture.lookupElementStrings ?: error("no list in $fileName, the text is ${myFixture.editor.document.text}")
    }

    fun `test suggests the elements, each once`() {
        for ((file, content) in places("<main><lt-<caret></main>")) {
            val out = listed(file, content)
            for (element in listOf("lt-popover", "lt-field", "lt-tabs")) {
                assertEquals("$element should be suggested once in $file, got $out", 1, out.count { it == element })
            }
        }
    }

    fun `test suggests the attributes of an element, each once`() {
        for ((file, content) in places("<lt-popover <caret>></lt-popover>")) {
            val out = listed(file, content)
            for (attribute in listOf("placement", "open", "server-controlled")) {
                assertEquals("$attribute should be suggested once in $file, got $out", 1, out.count { it == attribute })
            }
        }
    }

    fun `test an element and its attributes are written as the IDE writes others`() {
        for ((file, content) in places("<lt-pop<caret>")) {
            myFixture.configureByText(file, content)
            myFixture.completeBasic()
            val host = com.intellij.lang.injection.InjectedLanguageManager.getInstance(project).getTopLevelFile(myFixture.file)
            assertTrue("<lt-popover> should be inserted in $file, got ${host.text}", "<lt-popover" in host.text)
        }
        // A value is written between the quotes, which in a string are the
        // ones the IDE picks, and a flag has none.
        for ((file, content) in places("<lt-popover plac<caret>></lt-popover>")) {
            myFixture.configureByText(file, content)
            myFixture.completeBasic()
            val host = com.intellij.lang.injection.InjectedLanguageManager.getInstance(project).getTopLevelFile(myFixture.file)
            assertTrue("placement should be inserted with quotes in $file, got ${host.text}", Regex("<lt-popover placement=(\"\"|'')>").containsMatchIn(host.text))
        }
        for ((file, content) in places("<lt-popover server-c<caret>></lt-popover>")) {
            myFixture.configureByText(file, content)
            myFixture.completeBasic()
            val host = com.intellij.lang.injection.InjectedLanguageManager.getInstance(project).getTopLevelFile(myFixture.file)
            assertTrue("a flag should be inserted alone in $file, got ${host.text}", "<lt-popover server-controlled>" in host.text)
        }
    }

    fun `test suggests no element outside a tag`() {
        for ((file, content) in places("<p>lt-<caret></p>")) {
            val out = suggestions(file, content)
            assertFalse("should not suggest an element in text in $file, got $out", out.contains("lt-popover"))
        }
    }

    fun `test suggests the elements in the project's manifest`() {
        myFixture.addFileToProject(
            "build/lotek/manifest.json",
            java.io.File(System.getProperty("manifest")).readText().replaceFirst("\"lt-popover\": {", "\"lt-hanging\": {"),
        )
        val out = listed("page.html", "<main><lt-<caret></main>")
        assertFalse("lt-popover is not in the project's manifest, got $out", out.contains("lt-popover"))
        assertTrue("lt-hanging should be included, got $out", out.contains("lt-hanging"))
    }

    /** The manifest in the package with `lt-card` replaced by `lt-claim`, as after `lotek takeover`. */
    private val takenOver =
        java.io.File(System.getProperty("manifest")).readText().replace("\"lt-card\": {", "\"lt-claim\": {")

    fun `test suggests the classes in the project's manifest`() {
        // The same manifest the check runs against (DiagnosticsTest), so
        // completion does not suggest lt-card right before the annotator
        // underlines it. It used to read the package's manifest always.
        myFixture.addFileToProject("build/lotek/manifest.json", takenOver)
        val out = suggestions("test.html", """<div class="lt-<caret>">""")
        assertTrue("lt-claim should be included, got $out", out.contains("lt-claim"))
        assertFalse("lt-card should not be included, got $out", out.contains("lt-card"))
    }

    fun `test suggests from the project's manifest in an injected fragment`() {
        myFixture.addFileToProject("node_modules/@lo-tek/interfaces/manifest/manifest.json", takenOver)
        val out =
            suggestions(
                "View.kt",
                """
                // language=HTML
                val card = ""${'"'}
                    <div class="lt-<caret>">
                ""${'"'}
                """.trimIndent(),
            )
        assertTrue("lt-claim should be included in an injected string, got $out", out.contains("lt-claim"))
        assertFalse("lt-card should not be included, got $out", out.contains("lt-card"))
    }

    fun `test a manifest the core cannot read gives the package's classes`() {
        myFixture.addFileToProject("build/lotek/manifest.json", "{}")
        val out = suggestions("test.html", """<div class="lt-<caret>">""")
        assertTrue("lt-button should be included, got $out", out.contains("lt-button"))
    }

    fun `test every class of the package is suggested with the title of its component, and no other`() {
        myFixture.configureByText("test.html", """<div class="lt-<caret>">""")
        myFixture.completeBasic()
        val suggested = myFixture.lookupElements.orEmpty().filter { it.lookupString.startsWith("lt-") }
        // The classes of the manifest the plugin is built with, read from the file.
        val inManifest =
            Regex("\"(lt-[a-z0-9_-]+)\": \\{\\s*\"component\"").findAll(java.io.File(System.getProperty("manifest")).readText()).map { it.groupValues[1] }.toSet()
        assertTrue("the manifest should have classes, got ${inManifest.size}", inManifest.size > 50)
        assertEquals(inManifest, suggested.map { it.lookupString }.toSet())
        assertFalse("an invented class should not be suggested", suggested.any { it.lookupString == "lt-modal" })

        val untitled =
            suggested.filter { element ->
                val shown = LookupElementPresentation.renderElement(element)
                listOfNotNull(shown.typeText, shown.tailText).all { it.isBlank() }
            }
        assertTrue("every class should have the title of its component beside it, missing: ${untitled.map { it.lookupString }}", untitled.isEmpty())
    }
}
