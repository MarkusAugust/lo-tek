package no.lotek.promise

import java.io.ByteArrayOutputStream
import java.io.File
import java.io.PrintWriter
import java.nio.file.Files
import java.util.spi.ToolProvider
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream
import javax.tools.DiagnosticCollector
import javax.tools.JavaFileObject
import javax.tools.ToolProvider as JavaTools

/**
 * Writes `released/jvm/`, the JVM part of the record of the last release
 * (spec §3, §5.1, §5.2, §6), from the jars as they are:
 *
 * - `kotlin/` and `java/`: the two consumers,
 * - `consumer.jar`: the Java consumer compiled against these jars, the same
 *   bytes for the same sources,
 * - `counts.txt`: what the consumers use and what they leave out, counted
 *   against `javap -public` on the same jars.
 *
 * `prepare-version` runs it through `./gradlew writeReleased`. It stops,
 * writing nothing, when the count does not add up or the Java consumer does
 * not compile against the jars it was written from: both are faults in this
 * generator, and a record written by it would hold the next version to less
 * than was released.
 */
fun main() {
    val setup = Setup.fromProperties()
    val record = Record.write(setup)
    val jvm = File(setup.released, "jvm")
    jvm.deleteRecursively()
    record.save(jvm)
    println("Wrote ${jvm.relativeTo(setup.repository)}:")
    println(record.counts.trimEnd().prependIndent("  "))
}

/** The jars the record is written from or checked against, and where the repository is. */
class Setup(val jars: List<File>, val classpath: List<File>, val repository: File, val render: List<File> = emptyList()) {
    val released = File(repository, "released")

    companion object {
        fun fromProperties(): Setup {
            fun files(property: String) = System.getProperty(property).orEmpty().split(File.pathSeparator).filter { it.isNotEmpty() }.map(::File)
            val jars = files("lotek.jars")
            check(jars.size == 2) { "Expected the jars of lo-tek-interfaces and lo-tek-kotlinx-html in lotek.jars, got $jars." }
            return Setup(jars, files("lotek.classpath"), File(System.getProperty("lotek.repository")), files("lotek.render"))
        }
    }
}

/** The JVM part of the record, in memory. */
class Record(val kotlin: Map<String, String>, val java: Map<String, String>, val classes: Map<String, ByteArray>, val counts: String, val html: String) {
    /** The class names in `consumer.jar`, which the up-to-date check compares instead of the bytes. */
    val classNames: List<String> get() = classes.keys.sorted()

    fun save(jvm: File) {
        for ((path, text) in kotlin) File(jvm, "kotlin/$path").apply { parentFile.mkdirs() }.writeText(text)
        for ((path, text) in java) File(jvm, "java/$path").apply { parentFile.mkdirs() }.writeText(text)
        File(jvm, "consumer.jar").writeBytes(jar(classes))
        File(jvm, "counts.txt").writeText(counts)
        File(jvm, "html.txt").writeText(html)
    }

    companion object {
        fun write(setup: Setup): Record = Surface(setup.jars, setup.classpath).use { surface ->
            val javap = Counts.javap(surface)
            val problems = Counts.compare(surface, javap)
            check(problems.isEmpty()) { "The public surface does not add up, and nothing was written:\n" + problems.joinToString("\n") }
            val kotlinConsumer = KotlinConsumer(surface)
            val kotlin = kotlinConsumer.files()
            val cases = releasedCases(setup)
            check(cases.isNotEmpty()) { "released/cases.json has no cases: the TypeScript side writes it before this, and nothing was written." }
            val java = JavaConsumer.files(surface) + CaseConsumer.files(surface, cases)
            val compiled = compileJava(java, setup.jars + setup.classpath)
            check(compiled.errors.isEmpty()) {
                "The Java consumer does not compile against the jars it was written from, and nothing was written:\n" + compiled.errors.joinToString("\n")
            }
            val html = Html.lines(setup, cases)
            val counts = Counts.text(surface, javap, kotlinConsumer) +
                "Positional cases: ${cases.count { it.has("expected") }} released cases called by position in released/jvm/java/released/cases/.\n" +
                "kotlinx.html: ${html.size} renderings in html.txt, ${html.count { it.startsWith("lt(") }} of them released sets through Tag.lt.\n"
            Record(kotlin, java, compiled.classes, counts, html.joinToString("") { "$it\n" })
        }

        /** A jar with the same bytes for the same classes: sorted entries, a fixed time, no manifest. */
        fun jar(classes: Map<String, ByteArray>): ByteArray {
            val bytes = ByteArrayOutputStream()
            ZipOutputStream(bytes).use { zip ->
                for ((name, content) in classes.toSortedMap()) {
                    val entry = ZipEntry(name)
                    entry.time = FIXED_TIME
                    zip.putNextEntry(entry)
                    zip.write(content)
                    zip.closeEntry()
                }
            }
            return bytes.toByteArray()
        }

        // 1 January 1980, the first time a zip file can hold, in the local zone as zip does.
        private val FIXED_TIME = java.time.LocalDateTime.of(1980, 1, 1, 0, 0).atZone(java.time.ZoneId.systemDefault()).toInstant().toEpochMilli()
    }
}

/** The class files javac wrote, by path in the jar, and the errors, as `file:line: message`. */
class Compiled(val classes: Map<String, ByteArray>, val errors: List<String>)

/** Compiles the Java consumer with javac in this process. */
fun compileJava(sources: Map<String, String>, classpath: List<File>): Compiled {
    val work = Files.createTempDirectory("lotek-java-consumer").toFile()
    try {
        val src = File(work, "src")
        val out = File(work, "classes").apply { mkdirs() }
        val files = sources.map { (path, text) -> File(src, path).apply { parentFile.mkdirs(); writeText(text) } }
        val compiler = JavaTools.getSystemJavaCompiler() ?: error("No Java compiler: run with a JDK.")
        val diagnostics = DiagnosticCollector<JavaFileObject>()
        compiler.getStandardFileManager(diagnostics, null, Charsets.UTF_8).use { manager ->
            val units = manager.getJavaFileObjectsFromFiles(files)
            val options = listOf("-classpath", classpath.joinToString(File.pathSeparator), "-d", out.path, "--release", "21", "-nowarn", "-implicit:none", "-encoding", "UTF-8")
            compiler.getTask(PrintWriter(ByteArrayOutputStream()), manager, diagnostics, options, null, units).call()
        }
        val errors = diagnostics.diagnostics.filter { it.kind == javax.tools.Diagnostic.Kind.ERROR }.map { d ->
            val file = d.source?.let { File(it.toUri()).relativeTo(src).invariantSeparatorsPath } ?: "?"
            // javac says what it cannot find on a line of its own: `symbol: method badge()`.
            val message = d.getMessage(null).lines()
            val symbol = message.firstOrNull { it.trim().startsWith("symbol:") }?.trim()?.removePrefix("symbol:")?.trim()
            "$file:${d.lineNumber}: ${message.first()}" + (symbol?.let { ": $it" } ?: "")
        }
        val classes = out.walkTopDown().filter { it.isFile }.associate { it.relativeTo(out).invariantSeparatorsPath to it.readBytes() }
        return Compiled(classes, errors)
    } finally {
        work.deleteRecursively()
    }
}

/**
 * The count of spec §6: every public member `javap -public` lists in the
 * classes of `no/lotek/` and `no/lotek/html/`, against what the Java consumer
 * uses and what it leaves out with a reason.
 */
object Counts {
    /** The members `javap -public` lists, as `class.name(types)`, for each class it calls public. */
    fun javap(surface: Surface): Map<String, List<String>> {
        val javap = ToolProvider.findFirst("javap").orElseThrow { IllegalStateException("No javap: run with a JDK.") }
        val classpath = (surface.jars).joinToString(File.pathSeparator)
        val out = ByteArrayOutputStream()
        val err = ByteArrayOutputStream()
        val code = javap.run(PrintWriter(out, true), PrintWriter(err, true), "-public", "-cp", classpath, *surface.classNames.toTypedArray())
        check(code == 0) { "javap failed: ${err.toString(Charsets.UTF_8)}" }
        val members = linkedMapOf<String, MutableList<String>>()
        var current: String? = null
        for (line in out.toString(Charsets.UTF_8).lines()) {
            val header = Regex("""^(public )?.*?\b(class|interface|enum) ([\w.$]+)""").find(line)
            if (header != null && line.endsWith("{")) {
                current = header.groupValues[3].takeIf { header.groupValues[1].isNotEmpty() }
                if (current != null) members[current] = mutableListOf()
                continue
            }
            val name = current ?: continue
            if (!line.startsWith("  ") || !line.endsWith(";") || line.trim().startsWith("static {}")) continue
            members.getValue(name).add(key(name, line.trim().removeSuffix(";")))
        }
        return members
    }

    /** `public static no.lotek.Attributes button(no.lotek.ButtonVariant, …)` as `no.lotek.Lt.button(no.lotek.ButtonVariant,…)`. */
    private fun key(owner: String, declaration: String): String {
        var text = declaration.substringBefore(" throws ")
        while (Regex("<[^<>]*>").containsMatchIn(text)) text = text.replace(Regex("<[^<>]*>"), "")
        if ('(' !in text) return "$owner.${text.substringAfterLast(' ')}"
        val head = text.substringBefore('(')
        val name = head.substringAfterLast(' ').let { if (it == owner) "<init>" else it }
        val parameters = text.substringAfter('(').substringBeforeLast(')').split(", ").filter { it.isNotEmpty() }.map { it.replace("...", "[]").trim() }
        return "$owner.$name(${parameters.joinToString(",")})"
    }

    /** What does not add up: a member one side has and the other has not, or one the surface could not place. */
    fun compare(surface: Surface, javap: Map<String, List<String>>): List<String> {
        val fromJavap = javap.values.flatten().toSet()
        val fromSurface = surface.javaMembers.map { it.key }.toSet()
        return (fromJavap - fromSurface).map { "javap lists $it, which the generator did not see." } +
            (fromSurface - fromJavap).map { "The generator saw $it, which javap does not list." } +
            surface.javaMembers.filter { it.left == "not matched to a Kotlin declaration" || it.left == "not Kotlin: no metadata" }
                .map { "${it.key} is public, and neither used nor left out with a reason." }
    }

    fun text(surface: Surface, javap: Map<String, List<String>>, kotlin: KotlinConsumer): String = buildString {
        val members = surface.javaMembers
        appendLine("javap -public on no/lotek/ and no/lotek/html/: ${javap.size} public classes, ${javap.values.sumOf { it.size }} public members.")
        appendLine("Java consumer: uses ${members.count { it.left == null }}, in ${members.filter { it.left == null }.map { it.owner.name }.distinct().size} classes.")
        for ((reason, count) in members.filter { it.left != null }.groupingBy { it.left!! }.eachCount().toSortedMap()) {
            appendLine("  left out, $reason: $count")
        }
        appendLine("Kotlin consumer: uses ${kotlin.used.entries.joinToString(", ") { "${it.value} ${it.key}" }}.")
        for ((reason, count) in kotlin.left) appendLine("  left out, $reason: $count")
    }
}
