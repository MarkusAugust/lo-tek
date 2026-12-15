package no.lotek.promise

import com.google.gson.JsonElement
import com.google.gson.JsonObject
import java.io.File
import java.net.URLClassLoader
import java.util.zip.ZipFile

/**
 * What the kotlinx.html extensions in `no.lotek.html` write (finding H3 of the
 * evaluation): `released/jvm/html.txt` holds, at a release, every released
 * case's sets put on an element through `Tag.lt`, and each `lt*` element
 * extension, rendered by `HtmlRender` against the released jars. The check
 * renders the same against the jars as they are now and compares.
 *
 * A line is `lt(button({"variant":"ghost"}))`, `lt(field({"id":"x"}).label)`
 * or `ltTableOpener(th, true)`, a tab, and the HTML.
 */
object Html {
    fun lines(setup: Setup, cases: List<JsonObject>): List<String> {
        val urls = (setup.render + setup.jars + setup.classpath).map { it.toURI().toURL() }.toTypedArray()
        return URLClassLoader(urls, ClassLoader.getPlatformClassLoader()).use { loader ->
            val render = Class.forName("no.lotek.promise.render.HtmlRender", true, loader)
            val lt = render.getMethod("lt", List::class.java)
            val elements = render.getMethod("elements", List::class.java)
            val out = linkedMapOf<String, String>()
            for (case in cases) {
                if (!case.has("expected")) continue
                val call = "${case["builder"].asString}(${JSON.toJson(case["options"])})"
                val sets = linkedMapOf<String, Map<String, String>>()
                sets(case["expected"], "", sets)
                for ((part, set) in sets) {
                    val key = "lt($call${if (part.isEmpty()) "" else ".$part"})"
                    out.putIfAbsent(key, lt.invoke(null, listOf(set)) as String)
                }
                // A group's sets on one element, as `lt(field.label, Lt.srOnly())` puts several.
                if (sets.size > 1) out.putIfAbsent("lt($call.*)", lt.invoke(null, sets.values.toList()) as String)
            }
            val html = setup.jars.flatMap { jar ->
                ZipFile(jar).use { zip -> zip.entries().toList().map { it.name } }
                    .filter { it.startsWith("no/lotek/html/") && it.endsWith(".class") && '/' !in it.removePrefix("no/lotek/html/") }
            }.map { it.removeSuffix(".class").replace('/', '.') }
            @Suppress("UNCHECKED_CAST")
            for (line in elements.invoke(null, html) as List<String>) out.putIfAbsent(line.substringBefore('\t'), line.substringAfter('\t'))
            out.map { (key, value) -> "$key\t$value" }
        }
    }

    /** The attribute sets of a result: the result itself, or each part of a group, a list's items by index. */
    private fun sets(value: JsonElement, path: String, out: MutableMap<String, Map<String, String>>) {
        when {
            value.isJsonArray -> value.asJsonArray.forEachIndexed { i, v -> sets(v, "$path[$i]", out) }
            value.isJsonObject -> {
                val o = value.asJsonObject
                if (o.entrySet().all { it.value.isJsonPrimitive }) {
                    out[path] = o.entrySet().associate { (k, v) -> k to if (v.asJsonPrimitive.isBoolean) (if (v.asBoolean) "" else "false") else v.asString }
                } else {
                    for ((k, v) in o.entrySet()) sets(v, if (path.isEmpty()) k else "$path.$k", out)
                }
            }
        }
    }

    /** `released/jvm/html.txt` against what the extensions write now. */
    fun faults(setup: Setup, counted: (Int) -> Unit = {}): List<String> {
        val file = File(setup.released, "jvm/html.txt")
        if (!file.isFile) return listOf("promise › html › released/jvm/html.txt is missing")
        val released = file.readLines().filter { it.isNotEmpty() }.associate { it.substringBefore('\t') to it.substringAfter('\t') }
        val now = lines(setup, releasedCases(setup)).associate { it.substringBefore('\t') to it.substringAfter('\t') }
        counted(released.size)
        return released.mapNotNull { (key, old) ->
            val html = now[key]
            when {
                html == null -> "promise › html › $key: is gone"
                html != old -> "promise › html › $key: was ${JSON.toJson(old)}, is ${JSON.toJson(html)}"
                else -> null
            }
        }
    }
}
