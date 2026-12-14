package no.lotek.gradle

import groovy.json.JsonSlurper
import java.io.File
import kotlin.test.Test
import kotlin.test.fail

/**
 * The Gradle plugin's part of the promise in `interfaces/CHANGELOG.md`: its
 * id, its tasks and its extension. The consumer build in `released/gradle/`,
 * written at the last release, must still configure against the plugin as it
 * is now. See [ReleasedGradle]. A fault can be accepted before 1.0.0 in
 * `released/accepted.json` (spec §7).
 */
class PromiseTest {
    @Test
    fun `the consumer build of the last release configures`() {
        val released = ReleasedGradle.released
        if (!File(released, "version").isFile) {
            println("promise › gradle: no record yet. prepare-version writes the first one, at 1.0.0-rc.1.")
            return
        }
        val faults = ReleasedGradle.faults().toMutableList()
        if (isRelease()) {
            faults += recordFaults()
            println("promise › record: released/gradle/ compared with what writeReleased writes, since released/version is the version.")
        }
        val accepted = acceptedFaults()
        val matched = faults.filter { it in accepted }.distinct().sorted()
        File(ReleasedGradle.repository, "build/promise-matched-gradle.txt").apply { parentFile.mkdirs() }.writeText(matched.joinToString("") { "$it\n" })
        for (fault in matched) println("accepted: $fault")
        val left = faults.filter { it !in accepted }
        if (left.isNotEmpty()) fail(left.joinToString("\n", postfix = "\n\n$WHAT_TO_DO"))
    }

    /** `released/gradle/` against what `writeReleased` writes from the plugin as it is (spec §8). */
    private fun recordFaults(): List<String> {
        val expected = ReleasedGradle.write(ReleasedGradle.probe())
        val folder = File(ReleasedGradle.released, "gradle")
        val actual = folder.walkTopDown().filter { it.isFile }.associate { it.relativeTo(folder).invariantSeparatorsPath to it.readText() }
        val faults = mutableListOf<String>()
        for ((path, text) in expected) {
            when (actual[path]) {
                null -> faults += "promise › record › released/gradle/$path: is missing, and writeReleased writes it"
                text -> {}
                else -> faults += "promise › record › released/gradle/$path: differs from what writeReleased writes"
            }
        }
        for (path in actual.keys - expected.keys) faults += "promise › record › released/gradle/$path: writeReleased does not write it"
        return faults
    }

    private fun isRelease(): Boolean {
        val recorded = File(ReleasedGradle.released, "version").readText().trim()
        val pkg = (JsonSlurper().parse(File(ReleasedGradle.repository, "interfaces/package.json")) as Map<*, *>)["version"]
        return recorded == pkg
    }

    private fun acceptedFaults(): Set<String> {
        val file = File(ReleasedGradle.released, "accepted.json")
        if (!file.isFile) return emptySet()
        return (JsonSlurper().parse(file) as List<*>).map { (it as Map<*, *>)["fault"] as String }.toSet()
    }

    companion object {
        /** The same words as the other sides print after their faults. */
        const val WHAT_TO_DO =
            "Each line is a change a consumer of the last release would notice. Put the code back as it was released, " +
                "or, before 1.0.0 only, add the line as it stands to released/accepted.json with the reason, " +
                "and write the change under \"Breaking\" in the CHANGELOG."
    }
}
