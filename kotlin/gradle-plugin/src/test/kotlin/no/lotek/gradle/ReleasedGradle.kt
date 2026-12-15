package no.lotek.gradle

import org.gradle.testkit.runner.GradleRunner
import org.gradle.testkit.runner.UnexpectedBuildFailure
import java.io.File
import java.nio.file.Files

/**
 * The Gradle part of the promise (spec §5.4): `released/gradle/` is a
 * consumer build that applies the plugin by its id, sets every property of
 * the `lotek` extension and names every task the plugin registers, by name
 * and by type. `PromiseTest` runs it against the plugin as it is now, and
 * Gradle decides: a renamed id, task or property, or a property of another
 * type, does not configure.
 *
 * What the plugin registers is read from the plugin itself, applied in a
 * build run by TestKit (spec §6): the tasks that are there after it is
 * applied and were not before, and the properties of the extension's public
 * type. The consumer build must use each of them, or nothing is written.
 */
object ReleasedGradle {
    const val ID = "no.sobernetics.lo-tek"

    val repository: File get() = File(System.getProperty("lotek.repository") ?: error("lotek.repository is not set"))
    val released: File get() = File(repository, "released")

    /** A task the plugin registers, with its public type. */
    data class Task(val name: String, val type: String)

    /** A property of the extension, with the type its getter returns. */
    data class Property(val name: String, val type: String)

    class Surface(val extension: String, val tasks: List<Task>, val properties: List<Property>)

    private fun runner(project: File, vararg arguments: String): Pair<Boolean, String> {
        val runner = GradleRunner.create().withProjectDir(project).withPluginClasspath().withArguments(*arguments)
        return try {
            true to runner.build().output
        } catch (failure: UnexpectedBuildFailure) {
            false to failure.buildResult.output
        }
    }

    /** What the plugin registers, read from a build that applies it. */
    fun probe(): Surface {
        val project = Files.createTempDirectory("lotek-gradle-probe").toFile()
        try {
            File(project, "settings.gradle.kts").writeText("rootProject.name = \"probe\"\n")
            File(project, "build.gradle.kts").writeText(
                """
                plugins {
                    id("$ID") apply false
                }

                val before = tasks.names.toSet()
                apply(plugin = "$ID")
                val schema = extensions.extensionsSchema.elements.single { it.name == "lotek" }
                val type = schema.publicType.concreteClass
                println("probe extension lotek " + type.name)
                for (getter in type.methods.filter { it.parameterCount == 0 && it.name.startsWith("get") && it.declaringClass == type }.sortedBy { it.name }) {
                    println("probe property " + getter.name.removePrefix("get").replaceFirstChar { it.lowercase() } + " " + getter.genericReturnType.typeName)
                }
                for (name in (tasks.names - before).sorted()) {
                    println("probe task " + name + " " + tasks.getByName(name).javaClass.name.removeSuffix("_Decorated"))
                }
                """.trimIndent(),
            )
            val (built, output) = runner(project, "help", "-q")
            check(built) { "The probe build failed:\n$output" }
            val lines = output.lines().filter { it.startsWith("probe ") }.map { it.removePrefix("probe ").split(" ") }
            return Surface(
                extension = lines.single { it[0] == "extension" }[2],
                tasks = lines.filter { it[0] == "task" }.map { Task(it[1], it[2]) },
                properties = lines.filter { it[0] == "property" }.map { Property(it[1], it[2]) },
            )
        } finally {
            project.deleteRecursively()
        }
    }

    /** How the consumer build sets a property of each type, or `null` for a type it does not know. */
    private fun setter(p: Property): String? = when {
        p.type == "org.gradle.api.file.ConfigurableFileCollection" -> "${p.name}.from(\"${p.name}\")"
        p.type == "org.gradle.api.file.RegularFileProperty" -> "${p.name}.set(layout.projectDirectory.file(\"${p.name}\"))"
        p.type == "org.gradle.api.file.DirectoryProperty" -> "${p.name}.set(layout.projectDirectory.dir(\"${p.name}\"))"
        p.type == "org.gradle.api.provider.Property<java.lang.Boolean>" -> "${p.name}.set(true)"
        p.type == "org.gradle.api.provider.Property<java.lang.String>" -> "${p.name}.set(\"${p.name}\")"
        p.type == "org.gradle.api.provider.Property<java.lang.Integer>" -> "${p.name}.set(1)"
        else -> null
    }

    /** The files of `released/gradle/`, by name. Fails when the surface has something it cannot use. */
    fun write(surface: Surface): Map<String, String> {
        val unknown = surface.properties.filter { setter(it) == null }
        check(unknown.isEmpty()) { "The consumer build does not know how to set ${unknown.joinToString { "${it.name}: ${it.type}" }}." }
        check(surface.tasks.isNotEmpty() && surface.properties.isNotEmpty()) { "The plugin registered no task or no property, so the probe read nothing." }
        val build = buildString {
            appendLine("// The Gradle plugin as released, used the way a consumer may: written by writeReleased, do not edit.")
            appendLine("// Every line ends with what it uses, which is what a fault on that line names.")
            appendLine("plugins {")
            appendLine("    id(\"$ID\") // plugin $ID")
            appendLine("}")
            appendLine()
            appendLine("lotek {")
            for (p in surface.properties) appendLine("    ${setter(p)} // lotek.${p.name}")
            appendLine("}")
            appendLine()
            // Not the inline `named<T>`: Gradle gives the line of an error in inlined code past the end of the file.
            for (t in surface.tasks) appendLine("tasks.named(\"${t.name}\", ${t.type}::class.java) // task ${t.name}")
        }
        val counts = buildString {
            appendLine("The plugin $ID, applied in TestKit: ${surface.tasks.size} tasks, ${surface.properties.size} properties of the extension lotek (${surface.extension}).")
            appendLine("The consumer build names ${surface.tasks.size} tasks by name and type, and sets ${surface.properties.size} properties.")
        }
        return sortedMapOf(
            "settings.gradle.kts" to "rootProject.name = \"consumer\"\n",
            "build.gradle.kts" to build,
            "counts.txt" to counts,
        )
    }

    /**
     * Runs the released consumer build against the plugin as it is now, and
     * gives a fault for each error Gradle reports, named by what the line it
     * is on uses.
     */
    fun faults(): List<String> {
        val record = File(released, "gradle")
        if (!File(record, "build.gradle.kts").isFile) return listOf("promise › gradle › released/gradle/build.gradle.kts is missing")
        val project = Files.createTempDirectory("lotek-gradle-consumer").toFile()
        try {
            record.copyRecursively(project)
            val lines = File(record, "build.gradle.kts").readLines()
            val tasks = lines.mapNotNull { Regex("// task (\\S+)$").find(it)?.groupValues?.get(1) }
            val (built, output) = runner(project, *(tasks + "--dry-run").toTypedArray())
            println("promise › gradle: ran released/gradle with ${tasks.size} tasks, --dry-run.")
            if (built) return emptyList()
            val subjects = lines.mapNotNull { Regex("// (?:task |plugin )?(\\S+)$").find(it)?.groupValues?.get(1) }
            // What the line uses, or, where Gradle names no line of its own (a plugin not found is told at `plugins {`), what the message names.
            fun subject(line: Int?, message: String = ""): String =
                line?.let { lines.getOrNull(it - 1) }?.let { Regex("// (?:task |plugin )?(\\S+)$").find(it)?.groupValues?.get(1) }
                    ?: subjects.firstOrNull { "'$it'" in message || "'${it.removePrefix("lotek.")}'" in message }
                    ?: "build"
            // A script that does not compile: `e: file:///…/build.gradle.kts:12:5: Unresolved reference 'rendered'.`
            val compiled = output.lines().mapNotNull { Regex("^e: .*build\\.gradle\\.kts:(\\d+):\\d+: (.*)$").find(it) }
            if (compiled.isNotEmpty()) return compiled.map { "promise › gradle › ${subject(it.groupValues[1].toInt())}: ${it.groupValues[2]}" }
            // Anything else: the line in "* Where:" and the first line of "* What went wrong:".
            val all = output.lines()
            val where = all.indexOfFirst { it.startsWith("* Where:") }
            val line = all.getOrNull(where + 1)?.takeIf { where >= 0 }?.let { Regex("line: (\\d+)").find(it)?.groupValues?.get(1)?.toInt() }
            val wrong = all.indexOfFirst { it.startsWith("* What went wrong:") }.takeIf { it >= 0 }?.let { all.getOrNull(it + 1)?.trim() } ?: "the build failed"
            return listOf("promise › gradle › ${subject(line, wrong)}: ${wrong.substringBefore(" in any of the following sources")}")
        } finally {
            project.deleteRecursively()
        }
    }
}
