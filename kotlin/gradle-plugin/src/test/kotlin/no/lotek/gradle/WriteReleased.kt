package no.lotek.gradle

import java.io.File
import kotlin.test.Test

/**
 * Writes `released/gradle/` from the plugin as it is. Run only by the task
 * `writeReleased`, which `prepare-version` runs at a release; `test` leaves it
 * out. It is a test because TestKit, which reads the plugin, runs in tests.
 */
class WriteReleased {
    @Test
    fun `write released gradle`() {
        val folder = File(ReleasedGradle.released, "gradle")
        val files = ReleasedGradle.write(ReleasedGradle.probe())
        folder.deleteRecursively()
        for ((name, text) in files) File(folder, name).apply { parentFile.mkdirs() }.writeText(text)
        println("Wrote released/gradle:\n" + files.getValue("counts.txt").trimEnd().prependIndent("  "))
    }
}
