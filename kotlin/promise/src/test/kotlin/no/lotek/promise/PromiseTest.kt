package no.lotek.promise

import java.io.File
import java.nio.file.Files
import kotlin.test.Test
import kotlin.test.assertTrue
import kotlin.test.fail
import org.jetbrains.kotlin.cli.common.arguments.K2JVMCompilerArguments
import org.jetbrains.kotlin.cli.common.messages.CompilerMessageSeverity
import org.jetbrains.kotlin.cli.common.messages.CompilerMessageSourceLocation
import org.jetbrains.kotlin.cli.common.messages.MessageCollector
import org.jetbrains.kotlin.cli.jvm.K2JVMCompiler
import org.jetbrains.kotlin.config.Services

/**
 * The promise in `interfaces/CHANGELOG.md`, for Kotlin and Java: a consumer
 * written against the last release, that keeps to the promise, still
 * compiles, links and gets the same attributes. `released/jvm/` holds the
 * consumers (`writeReleased` writes them at a release), and the compilers
 * and the JVM decide:
 *
 * - kotlinc compiles the Kotlin consumer, which passes every parameter by
 *   name and leaves out every one with a default: a renamed parameter, a
 *   default taken away, a type or a return type changed, a function, a
 *   property, a class or an enum entry taken away;
 * - javac compiles the Java consumer, which passes them by position with
 *   every arity `@JvmOverloads` gives: an option put before an old one;
 * - the JVM runs `consumer.jar`, compiled against the released jars: a method
 *   no longer where a class compiled from Java looks for it, as when
 *   `@JvmOverloads` is taken away;
 * - the released build cases run through `Lt`: what it writes.
 *
 * This replaced `ReleasedParametersTest` and `released-option-order.json`,
 * which held only the order and types of `Lt`'s parameters, by a list of our
 * own. Each fault is one line; `released/accepted.json` can accept it before
 * 1.0.0 (spec §7).
 */
class PromiseTest {
    private val setup = Setup.fromProperties()

    @Test
    fun `a consumer of the last release compiles, links and gets the same attributes`() {
        if (!hasRecord(setup)) {
            println("promise › jvm: no record yet. prepare-version writes the first one, at 1.0.0-rc.1.")
            return
        }
        val jvm = File(setup.released, "jvm")
        val faults = mutableListOf<String>()
        if (!jvm.isDirectory) faults += "promise › jvm › released/jvm is missing: writeReleased writes it"
        else {
            faults += kotlinFaults(File(jvm, "kotlin"))
            faults += javaFaults(File(jvm, "java"))
            faults += binaryFaults(setup) { calls ->
                println("promise › binary: ran $calls calls of released/jvm/consumer.jar.")
                assertTrue(calls > 0, "consumer.jar has no calls, so the binary check said nothing.")
            }
        }
        faults += positionalCaseFaults(setup) { cases ->
            println("promise › cases: ran $cases released cases by position from released/jvm/consumer.jar.")
            assertTrue(cases > 0, "consumer.jar has no positional cases, so the comparison by position said nothing.")
        }
        faults += Html.faults(setup) { renderings ->
            println("promise › html: rendered $renderings released calls of the kotlinx.html extensions again.")
            assertTrue(renderings > 0, "released/jvm/html.txt is empty, so the HTML said nothing.")
        }
        faults += caseFaults(setup) { cases ->
            println("promise › cases: ran $cases released cases through Lt.")
            assertTrue(cases > 0, "released/cases.json has no cases, so the comparison said nothing.")
        }
        faults += recordFaults(setup)
        val left = Accepted.apply("jvm", faults, setup)
        for (fault in faults - left.toSet()) println("accepted: $fault")
        if (left.isNotEmpty()) fail("${left.size} broken promises:\n" + left.joinToString("\n") { printed(it) })
    }

    /** kotlinc's errors in the Kotlin consumer, as `promise › kotlin › released/jvm/kotlin/<file>:<line>: <message>`. */
    private fun kotlinFaults(sources: File): List<String> {
        val files = sources.walkTopDown().filter { it.isFile && it.extension == "kt" }.toList()
        if (files.isEmpty()) return listOf("promise › kotlin › released/jvm/kotlin has no sources")
        val out = Files.createTempDirectory("lotek-kotlin-consumer").toFile()
        val faults = mutableListOf<String>()
        try {
            val collector = object : MessageCollector {
                override fun clear() {}

                override fun hasErrors() = faults.isNotEmpty()

                override fun report(severity: CompilerMessageSeverity, message: String, location: CompilerMessageSourceLocation?) {
                    if (!severity.isError) return
                    val where = location?.let { "released/jvm/kotlin/${File(it.path).relativeTo(sources).invariantSeparatorsPath}:${it.line}: " }.orEmpty()
                    faults += "promise › kotlin › $where${message.lineSequence().first()}"
                }
            }
            val arguments = K2JVMCompilerArguments().apply {
                freeArgs = files.map { it.absolutePath }
                classpath = (setup.jars + setup.classpath).joinToString(File.pathSeparator)
                destination = out.absolutePath
                noStdlib = true
                noReflect = true
                jvmTarget = "21"
                suppressWarnings = true
            }
            K2JVMCompiler().exec(collector, Services.EMPTY, arguments)
            println("promise › kotlin: compiled ${files.size} files of released/jvm/kotlin.")
        } finally {
            out.deleteRecursively()
        }
        return faults
    }

    /** javac's errors in the Java consumer, as `promise › java › released/jvm/java/<file>:<line>: <message>`. */
    private fun javaFaults(sources: File): List<String> {
        val files = sources.walkTopDown().filter { it.isFile && it.extension == "java" }.associate { it.relativeTo(sources).invariantSeparatorsPath to it.readText() }
        if (files.isEmpty()) return listOf("promise › java › released/jvm/java has no sources")
        val compiled = compileJava(files, setup.jars + setup.classpath)
        println("promise › java: compiled ${files.size} files of released/jvm/java.")
        return compiled.errors.map { "promise › java › released/jvm/java/$it" }
    }
}
