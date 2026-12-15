package no.lotek.promise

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
import kotlin.metadata.Visibility
import kotlin.metadata.declaresDefaultValue
import kotlin.metadata.jvm.signature
import kotlin.metadata.visibility

/** The released build cases: `released/cases.json`, which the TypeScript side writes first at a release. */
fun releasedCases(setup: Setup): List<JsonObject> {
    val file = File(setup.released, "cases.json").takeIf { it.isFile } ?: return emptyList()
    val root = JsonParser.parseString(file.readText())
    return (if (root.isJsonObject) root.asJsonObject["cases"] else root).asJsonArray.map { it.asJsonObject }
}

/**
 * The released build cases as a Java developer writes them (finding H1 of the
 * evaluation): each case one call of `Lt` by position, with the released
 * values in the released order, and as many arguments as the last option the
 * case gives, as `@JvmOverloads` lets a Java caller leave out the rest. A
 * left-out option before it is `null`. Compiled into `consumer.jar` with the
 * rest of the Java consumer, and run against the jars as they are now: two
 * options of one type that change places compile and link, and write other
 * markup, which only a positional call shows.
 */
object CaseConsumer {
    const val PACKAGE = "${JavaConsumer.PACKAGE}.cases"

    /** The source files, by path under `released/jvm/java/`. A case of a builder function `Lt` does not have stops the release. */
    fun files(surface: Surface, cases: List<JsonObject>): Map<String, String> {
        val lt = surface.classes.first { it.name == "no.lotek.Lt" }
        val km = lt.kmClass ?: error("no.lotek.Lt has no Kotlin metadata")
        val byBuilder = sortedMapOf<String, StringBuilder>()
        for ((index, case) in cases.withIndex()) {
            if (!case.has("expected")) continue
            val builder = case["builder"].asString
            val function = km.functions.firstOrNull { it.name == builder && it.visibility == Visibility.PUBLIC }
                ?: error("A released case calls Lt.$builder, which Lt does not have.")
            val signature = function.signature ?: error("Lt.$builder has no JVM signature")
            val parameters = function.valueParameters
            val options = case["options"].asJsonObject
            val given = parameters.indexOfLast { options.has(it.name) }
            val required = parameters.indexOfLast { !it.declaresDefaultValue } + 1
            val arity = maxOf(given + 1, required)
            val methods = lt.type.declaredMethods.filter { it.name == signature.name && Modifier.isStatic(it.modifiers) && Modifier.isPublic(it.modifiers) && !it.isSynthetic }
            val method = methods.firstOrNull { it.parameterCount == arity } ?: methods.maxBy { it.parameterCount }
            val arguments = parameters.take(method.parameterCount).mapIndexed { i, p ->
                val value = options[p.name]
                if (value == null || value.isJsonNull) "(${JavaConsumer.source(method.genericParameterTypes[i])}) null"
                else literal(value, p.type.classifier, method.parameterTypes[i], builder, p.name)
            }
            byBuilder.getOrPut(builder) { StringBuilder() }
                .append("\n    /** ${javaComment("$builder(${case["options"]})")} */\n")
                .append("    public static Object case$index() {\n")
                .append("        return no.lotek.Lt.${signature.name}(${arguments.joinToString(", ")});\n")
                .append("    }\n")
        }
        return byBuilder.entries.associate { (builder, body) ->
            val simple = builder.replaceFirstChar { it.uppercase() } + "Cases"
            "${PACKAGE.replace('.', '/')}/$simple.java" to
                "package $PACKAGE;\n\n" +
                "/** The released cases of `Lt.$builder`, called by position as Java calls them. Written by `writeReleased`; do not edit. */\n" +
                "@SuppressWarnings({\"unchecked\", \"rawtypes\", \"deprecation\", \"removal\"})\n" +
                "public final class $simple {\n" + body + "}\n"
        }
    }

    private fun literal(value: JsonElement, classifier: KmClassifier, type: Class<*>, builder: String, option: String): String {
        val name = (classifier as? KmClassifier.Class)?.name
        return when {
            type.isEnum -> {
                val constant = type.enumConstants.firstOrNull { valueOf(it) == value.asString }
                    ?: error("The released case Lt.$builder passes ${value} as $option, which ${type.name} does not have.")
                "${type.canonicalName}.${(constant as Enum<*>).name}"
            }
            name == "kotlin/String" -> string(value.asString)
            name == "kotlin/Boolean" -> if (value.asBoolean) "java.lang.Boolean.TRUE" else "java.lang.Boolean.FALSE"
            name == "kotlin/Number" -> value.asNumber.toDouble().let { d -> if (d == Math.rint(d) && Math.abs(d) < Int.MAX_VALUE) "(java.lang.Number) ${d.toInt()}" else "(java.lang.Number) $d" }
            name == "kotlin/Int" -> "${value.asInt}"
            name == "kotlin/collections/List" -> value.asJsonArray.joinToString(", ", "java.util.List.of(", ")") { string(it.asString) }
            else -> error("The released case Lt.$builder passes $option as $name, which the Java consumer does not write yet.")
        }
    }

    private fun string(s: String) = buildString {
        append('"')
        for (c in s) {
            when {
                c == '"' -> append("\\\"")
                c == '\\' -> append("\\\\")
                c.code < 0x20 || c.code > 0x7e -> append("\\u%04x".format(c.code))
                else -> append(c)
            }
        }
        append('"')
    }

    private fun javaComment(s: String) = s.replace("*/", "*\\/").replace("\\u", "\\\\u").let { t -> t.map { if (it.code > 0x7e) '?' else it }.joinToString("") }

    private fun valueOf(constant: Any): String =
        runCatching { constant.javaClass.getMethod("getValue").invoke(constant) as String }.getOrElse { constant.toString() }
}

/**
 * The positional cases of `consumer.jar` run against the jars as they are now,
 * each compared with what it wrote at the release, with the same fault lines
 * as the TypeScript side and the run by name. A call that no longer links is
 * the binary check's to name.
 */
fun positionalCaseFaults(setup: Setup, counted: (Int) -> Unit = {}): List<String> {
    val consumer = File(setup.released, "jvm/consumer.jar")
    if (!consumer.isFile) return emptyList()
    val cases = releasedCases(setup)
    val faults = mutableListOf<String>()
    var ran = 0
    URLClassLoader((listOf(consumer) + setup.jars + setup.classpath).map { it.toURI().toURL() }.toTypedArray(), Setup::class.java.classLoader).use { loader ->
        val names = ZipFile(consumer).use { zip -> zip.entries().toList().map { it.name } }
            .filter { it.startsWith(CaseConsumer.PACKAGE.replace('.', '/') + "/") && it.endsWith(".class") }
        for (entry in names.sorted()) {
            val type = try {
                Class.forName(entry.removeSuffix(".class").replace('/', '.'), false, loader)
            } catch (e: LinkageError) {
                continue
            }
            for (method in type.declaredMethods.filter { it.name.matches(Regex("case\\d+")) }.sortedBy { it.name.removePrefix("case").toInt() }) {
                val case = cases.getOrNull(method.name.removePrefix("case").toInt()) ?: continue
                val outcome = try {
                    Result.success(method.invoke(null))
                } catch (e: InvocationTargetException) {
                    val cause = e.cause ?: e
                    if (cause is LinkageError) continue
                    Result.failure(cause)
                } catch (e: LinkageError) {
                    continue
                }
                ran++
                faults += compareCase(caseCall(case), case, outcome)
            }
        }
    }
    counted(ran)
    return faults
}
