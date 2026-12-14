package no.lotek

import java.io.File
import java.util.zip.ZipFile
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * Every jar the four modules publish to Maven Central has the licence text
 * in `META-INF/LICENSE`. MIT asks for the copyright notice and the text to
 * follow every copy, and up to 0.51.0 the jars only named the licence in
 * the POM. The build passes the jars from the publications themselves, as
 * `artifactId@classifier=path`, so a jar a publication gains later is held to
 * this too.
 */
class PublishedJarsTest {
    private val licence = File(System.getProperty("licence")).readText()
    private val jars =
        System.getProperty("publishedJars").split(File.pathSeparator).filter { it.isNotBlank() }.map {
            val (name, path) = it.split("=", limit = 2)
            name to File(path)
        }

    @Test
    fun `each module publishes a jar, a sources jar and a javadoc jar`() {
        val expected =
            listOf("lo-tek-interfaces", "lo-tek-kotlinx-html", "lo-tek-cli", "lo-tek-gradle-plugin")
                .flatMap { listOf("$it@", "$it@sources", "$it@javadoc") }
        assertEquals(expected.sorted(), jars.map { it.first }.sorted())
    }

    @Test
    fun `every published jar has the licence text in META-INF`() {
        val missing =
            jars.filter { (_, file) ->
                ZipFile(file).use { jar ->
                    val entry = jar.getEntry("META-INF/LICENSE")
                    entry == null || jar.getInputStream(entry).bufferedReader().readText() != licence
                }
            }
        assertTrue(missing.isEmpty(), "META-INF/LICENSE is missing or differs from the repository's LICENSE in ${missing.map { it.first }}")
    }
}
