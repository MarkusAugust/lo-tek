package no.lotek.promise

import com.google.gson.GsonBuilder
import com.google.gson.JsonElement
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import java.io.File
import java.lang.reflect.InvocationTargetException
import java.lang.reflect.Method
import java.lang.reflect.Modifier
import java.net.URLClassLoader
import java.util.zip.ZipFile
import kotlin.metadata.KmClassifier
import kotlin.metadata.KmFunction
import kotlin.metadata.Visibility
import kotlin.metadata.declaresDefaultValue
import kotlin.metadata.jvm.KotlinClassMetadata
import kotlin.metadata.jvm.signature
import kotlin.metadata.kind
import kotlin.metadata.visibility

/**
 * What a person does about a fault, printed after each one (spec §7), in the
 * same words as the TypeScript side (`interfaces/scripts/promise.ts`). It is
 * not part of the fault: `accepted.json` holds the fault alone, and an entry
 * copied with it is read without it.
 */
const val WHAT_TO_DO =
    "put the code back, or before 1.0.0 add the line to released/accepted.json with a reason and a \"Breaking\" entry in the changelog"
const val SEPARATOR = "  ← "

fun printed(fault: String) = "$fault$SEPARATOR$WHAT_TO_DO"

/**
 * The breaks accepted until the next release (spec §7): `released/accepted.json`,
 * a list of `{ "fault": "<the line>", "reason": "<why>" }`. The gate on when it
 * may have entries is the TypeScript side's; here a fault on the list is left
 * out, and what was matched is written to `build/promise-matched-<side>.txt`
 * at the root of the repository, so `prepare-version` can tell an entry that
 * matches nothing anywhere.
 */
object Accepted {
    fun read(released: File): Set<String> {
        val file = File(released, "accepted.json")
        if (!file.isFile) return emptySet()
        return JsonParser.parseString(file.readText()).asJsonArray.map { it.asJsonObject["fault"].asString.split(SEPARATOR)[0].trim() }.toSet()
    }

    /** The faults that are not accepted. Writes the accepted ones that were matched. */
    fun apply(side: String, faults: List<String>, setup: Setup): List<String> {
        val accepted = read(setup.released)
        // A hand edit of the record is never accepted: the record is what the release was.
        val acceptable = { fault: String -> fault in accepted && !fault.startsWith("promise › record ›") }
        val matched = faults.filter(acceptable).distinct().sorted()
        File(setup.repository, "build/promise-matched-$side.txt").apply { parentFile.mkdirs() }.writeText(matched.joinToString("") { "$it\n" })
        return faults.filterNot(acceptable)
    }
}

/** Whether there is a record to check against (spec §3): until `1.0.0-rc.1` is prepared there is none. */
fun hasRecord(setup: Setup): Boolean = File(setup.released, "version").isFile

/**
 * The record against the release it describes (spec §8, as corrected): a
 * hand edit to `released/` must not get through.
 *
 * - When the tag `v<released/version>` exists, here or on `origin`, every file
 *   of [part] must be the same bytes as at that tag: the record describes that
 *   release and changes only with the next one.
 * - When `origin` has no such tag, this is the release pull request, between
 *   `prepare-version` and the tag: [written] gives the part as the code writes
 *   it, and the files must be that.
 * - When `origin` cannot be asked, one note is printed and nothing compared.
 *
 * The same rule is in `gradle-plugin`'s `PromiseTest` and in `cli/tests/released.rs`.
 */
fun recordAgainstRelease(repository: File, part: String, written: () -> Map<String, ByteArray>): List<String> {
    val version = File(repository, "released/version").readText().trim()
    val tag = "v$version"
    fun git(vararg args: String): Pair<Int, ByteArray> {
        val process = ProcessBuilder("git", *args).directory(repository).redirectError(ProcessBuilder.Redirect.DISCARD).start()
        val out = process.inputStream.readBytes()
        return process.waitFor() to out
    }
    val local = git("rev-parse", "-q", "--verify", "refs/tags/$tag").first == 0
    val tagged = local || when (git("ls-remote", "--exit-code", "--tags", "origin", "refs/tags/$tag").first) {
        0 -> git("fetch", "-q", "--depth=1", "origin", "tag", tag).first == 0 || run {
            println("promise › record: $tag is on origin but could not be fetched, so released/$part was not compared with it.")
            return emptyList()
        }
        2 -> false
        else -> {
            println("promise › record: origin could not be asked for $tag, so released/$part was not compared with the release.")
            return emptyList()
        }
    }
    val folder = File(repository, "released/$part")
    val actual = folder.walkTopDown().filter { it.isFile }.associate { it.relativeTo(folder).invariantSeparatorsPath to it.readBytes() }
    val source = if (tagged) "the file at $tag" else "what writeReleased writes"
    val expected: Map<String, ByteArray> =
        if (tagged) {
            String(git("ls-tree", "-r", "--name-only", tag, "released/$part/").second).lines().filter { it.isNotBlank() }
                .associate { it.removePrefix("released/$part/") to git("show", "$tag:$it").second }
        } else {
            written()
        }
    println("promise › record: released/$part compared with " + if (tagged) "the release $tag." else "what writeReleased writes, since $tag is not tagged yet.")
    val faults = mutableListOf<String>()
    for ((path, bytes) in expected) {
        val now = actual[path]
        when {
            now == null -> faults += "promise › record › released/$part/$path: is missing, and $source has it"
            !now.contentEquals(bytes) -> faults += "promise › record › released/$part/$path: differs from $source"
        }
    }
    for (path in actual.keys - expected.keys) faults += "promise › record › released/$part/$path: is not in ${if (tagged) tag else source}"
    return faults
}

/**
 * The binary check (spec §5.2): every method of `consumer.jar`, compiled
 * against the released jars, run against the jars as they are now. A
 * `LinkageError` where the consumer calls LO-TEK is a fault. What else a call
 * throws is not: it is given `null` and zeros.
 */
fun binaryFaults(setup: Setup, counted: (Int) -> Unit = {}): List<String> {
    val consumer = File(setup.released, "jvm/consumer.jar")
    if (!consumer.isFile) return listOf("promise › binary › released/jvm/consumer.jar is missing")
    val faults = mutableListOf<String>()
    var calls = 0
    val urls = (listOf(consumer) + setup.jars + setup.classpath).map { it.toURI().toURL() }.toTypedArray()
    URLClassLoader(urls, Setup::class.java.classLoader).use { loader ->
        val names = ZipFile(consumer).use { zip -> zip.entries().toList().map { it.name }.filter { it.endsWith(".class") } }
        for (entry in names.sorted()) {
            val name = entry.removeSuffix(".class").replace('/', '.')
            val type = try {
                Class.forName(name, false, loader)
            } catch (e: LinkageError) {
                faults += "promise › binary › $name: ${e.javaClass.name}: ${e.message}"
                continue
            }
            for (method in type.declaredMethods.sortedBy { it.name }) {
                val uses = method.annotations.firstOrNull { it.annotationClass.java.name == "${JavaConsumer.PACKAGE}.Uses" } ?: continue
                val member = uses.annotationClass.java.getMethod("value").invoke(uses) as String
                calls++
                val thrown = try {
                    method.invoke(null)
                    null
                } catch (e: InvocationTargetException) {
                    e.cause
                } catch (e: LinkageError) {
                    e
                }
                if (thrown != null && isLinkage(thrown)) faults += "promise › binary › $member: ${thrown.javaClass.name}"
            }
        }
    }
    counted(calls)
    return faults
}

/**
 * A `LinkageError` the consumer's own call raised: a method, a field or a
 * released class not where it was. Not one raised inside LO-TEK, and not a
 * class that failed to initialise.
 */
private fun isLinkage(e: Throwable): Boolean {
    val atConsumer = e.stackTrace.firstOrNull()?.className?.startsWith("${JavaConsumer.PACKAGE}.") == true
    return atConsumer && when (e) {
        is ExceptionInInitializerError -> false
        is NoClassDefFoundError -> e.message.orEmpty().let { (it.startsWith("no/lotek/") || it.startsWith("no.lotek.")) }
        is IncompatibleClassChangeError -> true
        else -> false
    }
}

/**
 * The released build cases (spec §4.2, §5.1) through `Lt` as it is now, as a
 * Kotlin caller makes them: the options by name, the ones left out taking
 * their defaults. What `Lt` writes is compared with what was released,
 * attribute by attribute, in any order.
 */
fun caseFaults(setup: Setup, counted: (Int) -> Unit = {}): List<String> {
    val file = File(setup.released, "cases.json")
    if (!file.isFile) return listOf("promise › cases › released/cases.json is missing")
    val root = JsonParser.parseString(file.readText())
    val cases = (if (root.isJsonObject) root.asJsonObject["cases"] else root).asJsonArray.map { it.asJsonObject }
    val faults = mutableListOf<String>()
    var compared = 0
    URLClassLoader((setup.jars + setup.classpath).map { it.toURI().toURL() }.toTypedArray(), Setup::class.java.classLoader).use { loader ->
        val lt = Class.forName("no.lotek.Lt", true, loader)
        val km = (KotlinClassMetadata.readLenient(lt.getAnnotation(Metadata::class.java)) as KotlinClassMetadata.Class).kmClass
        for (case in cases) {
            // A case that threw in the release is not compared: no consumer relied on it.
            if (!case.has("expected")) continue
            compared++
            val builder = case["builder"].asString
            val options = case["options"].asJsonObject
            val prefix = caseCall(case)
            val function = km.functions.firstOrNull { it.name == builder && it.visibility == Visibility.PUBLIC }
            if (function == null) {
                faults += "$prefix: the builder function is gone"
                continue
            }
            val outcome = try {
                Result.success(call(lt, function, options, loader))
            } catch (e: CannotCall) {
                faults += "$prefix: ${e.message}"
                continue
            } catch (e: InvocationTargetException) {
                Result.failure(e.cause ?: e)
            }
            faults += compare(prefix, case, outcome)
        }
    }
    counted(compared)
    return faults
}

private class CannotCall(message: String) : Exception(message)

/** `JSON.stringify` as the TypeScript side writes the options: compact, in order, `<` as it is. */
internal val JSON = GsonBuilder().disableHtmlEscaping().create()

/** `promise › cases › button({"variant":"ghost"})`, as the TypeScript side begins a case's fault. */
fun caseCall(case: JsonObject) = "promise › cases › ${case["builder"].asString}(${JSON.toJson(case["options"])})"

/** A case's faults, for the positional run in `Cases.kt` too. */
fun compareCase(prefix: String, case: JsonObject, outcome: Result<Any?>): List<String> = compare(prefix, case, outcome)

private fun call(lt: Class<*>, function: KmFunction, options: JsonObject, loader: ClassLoader): Any? {
    // An option that is gone is left out, as `lt` in TypeScript leaves out an option it does not know:
    // the call is then compared by what it writes. That it no longer compiles is the Kotlin consumer's to say.
    val parameters = function.valueParameters
    val signature = function.signature ?: throw CannotCall("Lt.${function.name} has no JVM signature")
    val methods = lt.declaredMethods.filter { Modifier.isPublic(it.modifiers) || it.isSynthetic }
    val full = methods.first { it.name == signature.name && descriptor(it) == signature.descriptor }
    val arguments = parameters.mapIndexed { i, p ->
        val given = options[p.name] ?: return@mapIndexed absent(full.parameterTypes[i])
        convert(given, p.type.classifier, full.parameterTypes[i], p.name)
    }
    // The way a Kotlin caller leaves an option out: the `$default` method with a bit for each one.
    val defaulted = parameters.withIndex().filter { (_, p) -> p.declaresDefaultValue && options[p.name] == null }
    val instance = if (Modifier.isStatic(full.modifiers)) null else lt.getField("INSTANCE").get(null)
    if (defaulted.isEmpty()) return full.invoke(instance, *arguments.toTypedArray())
    val default = methods.first { it.name == "${signature.name}\$default" }
    var mask = 0
    for ((i, _) in defaulted) mask = mask or (1 shl i)
    val leading = if (default.parameterTypes.firstOrNull() == lt) listOf(instance) else emptyList()
    return default.invoke(null, *(leading + arguments + listOf(mask, null)).toTypedArray())
}

/** The text of a generated enum constant, `ButtonVariant.SECONDARY.value`. */
private fun valueOf(constant: Any): String =
    runCatching { constant.javaClass.getMethod("getValue").invoke(constant) as String }.getOrElse { constant.toString() }

private fun descriptor(m: Method) = "(" + m.parameterTypes.joinToString("") { descriptorOf(it) } + ")" + descriptorOf(m.returnType)

private fun absent(type: Class<*>): Any? = when (type) {
    java.lang.Boolean.TYPE -> false
    Integer.TYPE -> 0
    java.lang.Long.TYPE -> 0L
    java.lang.Double.TYPE -> 0.0
    else -> null
}

/** A value of the case as the parameter's type now: an enum by its text, a number, a list of texts. */
private fun convert(value: JsonElement, classifier: KmClassifier, type: Class<*>, option: String): Any? {
    if (value.isJsonNull) return null
    val name = (classifier as? KmClassifier.Class)?.name
    fun wrong(): Nothing = throw CannotCall("the option $option does not take ${JSON.toJson(value)}")
    return when {
        type.isEnum -> type.enumConstants.firstOrNull { valueOf(it) == value.asString } ?: wrong()
        name == "kotlin/String" && value.isJsonPrimitive && value.asJsonPrimitive.isString -> value.asString
        name == "kotlin/Boolean" && value.isJsonPrimitive && value.asJsonPrimitive.isBoolean -> value.asBoolean
        name == "kotlin/Number" && value.isJsonPrimitive && value.asJsonPrimitive.isNumber -> value.asNumber.let { n ->
            // A whole number as an Int, as a Kotlin caller writes it, and otherwise a Double.
            val d = n.toDouble()
            if (d == Math.rint(d) && Math.abs(d) < Int.MAX_VALUE) d.toInt() else d
        }
        name == "kotlin/Int" && value.isJsonPrimitive && value.asJsonPrimitive.isNumber -> value.asInt
        name == "kotlin/collections/List" && value.isJsonArray -> value.asJsonArray.map { if (it.isJsonPrimitive && it.asJsonPrimitive.isString) it.asString else wrong() }
        else -> wrong()
    }
}

/**
 * What a case wrote, attribute by attribute, as the TypeScript side writes it
 * (`flattenResult` in `promise-cases.ts`): `class`, and in a group
 * `label.for` and `items[0].class`, each value as `JSON.stringify` writes it.
 */
private fun flatten(value: Any?, path: String, out: MutableMap<String, String>) {
    when (value) {
        null -> {}
        is Map<*, *> -> for ((k, v) in value) flatten(v, if (path.isEmpty()) "$k" else "$path.$k", out)
        is List<*> -> value.forEachIndexed { i, v -> flatten(v, "$path[$i]", out) }
        is Boolean -> out[path] = value.toString()
        is Number -> out[path] = JSON.toJson(value)
        else -> out[path] = JSON.toJson(value.toString())
    }
}

private fun flattenJson(value: JsonElement, path: String, out: MutableMap<String, String>) {
    when {
        value.isJsonNull -> {}
        value.isJsonObject -> for ((k, v) in value.asJsonObject.entrySet()) flattenJson(v, if (path.isEmpty()) k else "$path.$k", out)
        value.isJsonArray -> value.asJsonArray.forEachIndexed { i, v -> flattenJson(v, "$path[$i]", out) }
        else -> out[path] = JSON.toJson(value)
    }
}

/**
 * A flag is `true` in TypeScript and the empty text in Kotlin, as HTML writes
 * it, so the empty text reads as `true` where the release had `true`, and in
 * an attribute that is new.
 */
private fun asReleased(value: String, released: String?): String =
    if (value == "\"\"" && (released == "true" || released == null)) "true" else value

private fun compare(prefix: String, case: JsonObject, outcome: Result<Any?>): List<String> {
    val thrown = outcome.exceptionOrNull()
    if (thrown != null) return listOf("$prefix: throws ${JSON.toJson(thrown.message ?: thrown.javaClass.name)}")
    val result = outcome.getOrNull()
    val written = linkedMapOf<String, String>()
    val shape = when {
        result is Map<*, *> -> result
        result != null -> runCatching { result.javaClass.getMethod("toMap").invoke(result) }.getOrNull()
            ?: return listOf("$prefix: returns ${result.javaClass.simpleName}, which has no toMap()")
        else -> null
    }
    flatten(shape, "", written)
    val expected = linkedMapOf<String, String>()
    flattenJson(case["expected"], "", expected)
    val faults = mutableListOf<String>()
    for ((key, old) in expected) {
        val now = written[key]?.let { asReleased(it, old) }
        when {
            now == null -> faults += "$prefix: $key was $old, is missing"
            now != old -> faults += "$prefix: $key was $old, is $now"
        }
    }
    for ((key, value) in written) if (key !in expected) faults += "$prefix: $key is new, ${asReleased(value, null)}"
    return faults
}

/**
 * `released/jvm/` against the release (see [recordAgainstRelease]). Written
 * again, `consumer.jar` is held to its class list, not its bytes: the sources
 * it is compiled from are held as text.
 */
fun recordFaults(setup: Setup): List<String> =
    recordAgainstRelease(setup.repository, "jvm") {
        val record = Record.write(setup)
        val jar = File(setup.released, "jvm/consumer.jar")
        val classes = if (jar.isFile) ZipFile(jar).use { zip -> zip.entries().toList().map { it.name }.sorted() } else emptyList()
        // The committed jar stands for itself when it has the classes the code compiles.
        val consumer = if (classes == record.classNames) jar.readBytes() else Record.jar(record.classes)
        record.kotlin.mapKeys { "kotlin/${it.key}" }.mapValues { it.value.toByteArray() } +
            record.java.mapKeys { "java/${it.key}" }.mapValues { it.value.toByteArray() } +
            mapOf("consumer.jar" to consumer, "counts.txt" to record.counts.toByteArray(), "html.txt" to record.html.toByteArray())
    }
