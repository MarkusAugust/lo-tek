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
        faults += recordFaults()
        // A hand edit of the record is never accepted: the record is what the release was.
        val accepted = acceptedFaults().filterNot { it.startsWith("promise › record ›") }.toSet()
        val matched = faults.filter { it in accepted }.distinct().sorted()
        File(ReleasedGradle.repository, "build/promise-matched-gradle.txt").apply { parentFile.mkdirs() }.writeText(matched.joinToString("") { "$it\n" })
        for (fault in matched) println("accepted: $fault")
        val left = faults.filter { it !in accepted }
        if (left.isNotEmpty()) fail("${left.size} broken promises:\n" + left.joinToString("\n") { "$it$SEPARATOR$WHAT_TO_DO" })
    }

    /**
     * `released/gradle/` against the release (spec §8, as corrected; the same rule as
     * `recordAgainstRelease` in `kotlin/promise`): byte for byte the files at the tag
     * `v<released/version>` when it exists, here or on `origin`; what `writeReleased`
     * writes from the plugin as it is when `origin` has no such tag, as in the release
     * pull request; and one note when `origin` cannot be asked.
     */
    private fun recordFaults(): List<String> {
        val repository = ReleasedGradle.repository
        val tag = "v" + File(ReleasedGradle.released, "version").readText().trim()
        fun git(vararg args: String): Pair<Int, ByteArray> {
            val process = ProcessBuilder("git", *args).directory(repository).redirectError(ProcessBuilder.Redirect.DISCARD).start()
            val out = process.inputStream.readBytes()
            return process.waitFor() to out
        }
        val tagged = git("rev-parse", "-q", "--verify", "refs/tags/$tag").first == 0 ||
            when (git("ls-remote", "--exit-code", "--tags", "origin", "refs/tags/$tag").first) {
                0 -> git("fetch", "-q", "--depth=1", "origin", "tag", tag).first == 0 || run {
                    println("promise › record: $tag is on origin but could not be fetched, so released/gradle was not compared with it.")
                    return emptyList()
                }
                2 -> false
                else -> {
                    println("promise › record: origin could not be asked for $tag, so released/gradle was not compared with the release.")
                    return emptyList()
                }
            }
        val expected: Map<String, ByteArray> =
            if (tagged) {
                String(git("ls-tree", "-r", "--name-only", tag, "released/gradle/").second).lines().filter { it.isNotBlank() }
                    .associate { it.removePrefix("released/gradle/") to git("show", "$tag:$it").second }
            } else {
                // The plugin as it is may not apply at all, as when its id has changed: that is said, not thrown.
                try {
                    ReleasedGradle.write(ReleasedGradle.probe()).mapValues { it.value.toByteArray() }
                } catch (e: IllegalStateException) {
                    val lines = e.message.orEmpty().lines()
                    val wrong = lines.getOrNull(lines.indexOfFirst { it.startsWith("* What went wrong:") } + 1)?.takeIf { it.isNotBlank() } ?: lines.first()
                    return listOf("promise › record › released/gradle: writeReleased cannot write it: ${wrong.trim().substringBefore(" in any of the following sources")}")
                }
            }
        val source = if (tagged) "the file at $tag" else "what writeReleased writes"
        println("promise › record: released/gradle compared with " + if (tagged) "the release $tag." else "what writeReleased writes, since $tag is not tagged yet.")
        val folder = File(ReleasedGradle.released, "gradle")
        val actual = folder.walkTopDown().filter { it.isFile }.associate { it.relativeTo(folder).invariantSeparatorsPath to it.readBytes() }
        val faults = mutableListOf<String>()
        for ((path, bytes) in expected) {
            val now = actual[path]
            when {
                now == null -> faults += "promise › record › released/gradle/$path: is missing, and $source has it"
                !now.contentEquals(bytes) -> faults += "promise › record › released/gradle/$path: differs from $source"
            }
        }
        for (path in actual.keys - expected.keys) faults += "promise › record › released/gradle/$path: is not in ${if (tagged) tag else source}"
        return faults
    }

    private fun acceptedFaults(): Set<String> {
        val file = File(ReleasedGradle.released, "accepted.json")
        if (!file.isFile) return emptySet()
        return (JsonSlurper().parse(file) as List<*>).map { ((it as Map<*, *>)["fault"] as String).split(SEPARATOR)[0].trim() }.toSet()
    }

    companion object {
        /** What to do, printed after each fault, in the same words as the other sides (`interfaces/scripts/promise.ts`). */
        const val WHAT_TO_DO =
            "put the code back, or before 1.0.0 add the line to released/accepted.json with a reason and a \"Breaking\" entry in the changelog"
        const val SEPARATOR = "  ← "
    }
}
