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
 *
 * `lotek.jar`, which `publish.yml` builds with `:cli:fatJar` and attaches to
 * the GitHub release, has the other libraries in it, and their licences ask
 * the same. Each has its licence text, and its NOTICE where it has one,
 * under `META-INF/licenses/<group>/<artifact>/`.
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

    private val lotekJar = File(System.getProperty("lotekJar"))

    // What `:cli`'s runtime classpath puts in the jar, as `group:artifact`.
    private val bundled = System.getProperty("bundled").split(",").filter { it.isNotBlank() }.toSortedSet()

    @Test
    fun `lotek jar has the licence text of LO-TEK and of every library it bundles`() {
        ZipFile(lotekJar).use { jar ->
            val names = jar.entries().toList().map { it.name }
            val entry = jar.getEntry("META-INF/LICENSE")
            assertTrue(entry != null && jar.getInputStream(entry).bufferedReader().readText() == licence, "lotek.jar has no META-INF/LICENSE of LO-TEK")
            // The jar itself says what it bundles: Maven's pom.properties, and the
            // Kotlin module files the standard library has instead. The list from
            // Gradle must say the same, so a library with neither cannot slip past.
            val inJar =
                names.mapNotNull { Regex("META-INF/maven/([^/]+)/([^/]+)/pom.properties").matchEntire(it)?.let { m -> "${m.groupValues[1]}:${m.groupValues[2]}" } }.toSortedSet()
            if (names.any { it.matches(Regex("META-INF/kotlin-stdlib[^/]*\\.kotlin_module")) }) inJar += "org.jetbrains.kotlin:kotlin-stdlib"
            assertEquals(bundled, inJar, "what lotek.jar says it bundles is not what Gradle puts in it")
            val missing =
                bundled.filter { coordinates ->
                    val folder = "META-INF/licenses/${coordinates.replace(':', '/')}/"
                    jar.entries().toList().none { it.name.startsWith(folder + "LICENSE") && it.size > 0 }
                }
            assertTrue(missing.isEmpty(), "lotek.jar has no licence text under META-INF/licenses/<group>/<artifact>/ for $missing")
        }
    }
}
