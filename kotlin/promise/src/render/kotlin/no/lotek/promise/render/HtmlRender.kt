package no.lotek.promise.render

import kotlinx.html.Tag
import kotlinx.html.div
import kotlinx.html.dl
import kotlinx.html.stream.createHTML
import kotlinx.html.table
import kotlinx.html.td
import kotlinx.html.th
import kotlinx.html.tr
import java.lang.reflect.InvocationTargetException
import java.lang.reflect.Method
import java.lang.reflect.Modifier

/**
 * What the kotlinx.html extensions in `no.lotek.html` write (spec §5.1, and
 * finding H3 of the evaluation): the HTML, which no compiler sees. Loaded in
 * a class loader with the jars of LO-TEK it renders through, the released ones
 * when the record is written and the current ones when it is checked, so the
 * same calls give the two answers to compare.
 *
 * Each call is made on an element that already has a class and an attribute
 * of its own, `<div class="own" data-own="kept">`, so a set that replaces the
 * class instead of joining it shows.
 */
object HtmlRender {
    /** `Tag.lt(*sets)` on the element, rendered. */
    @JvmStatic
    fun lt(sets: List<Map<String, String>>): String =
        attempt {
            createHTML(prettyPrint = false).div {
                own(this)
                (Class.forName("no.lotek.html.LtKt", true, HtmlRender::class.java.classLoader)
                    .getMethod("lt", Tag::class.java, java.lang.reflect.Array.newInstance(Map::class.java, 0).javaClass))
                    .invoke(null, this, sets.toTypedArray())
            }
        }

    /**
     * Each public extension on a kotlinx.html tag in `no.lotek.html` other than
     * `lt`, found in the class files, called on the element it goes in, with a
     * block that writes an attribute and a text, and with `false` and `true` for
     * a flag. One line each: `name(arguments)`, a tab, and the HTML.
     */
    @JvmStatic
    fun elements(classes: List<String>): List<String> {
        val loader = HtmlRender::class.java.classLoader
        val out = mutableListOf<String>()
        for (name in classes.sorted()) {
            val type = Class.forName(name, false, loader)
            for (m in type.declaredMethods.filter { Modifier.isPublic(it.modifiers) && Modifier.isStatic(it.modifiers) && !it.isSynthetic }.sortedBy { it.toString() }) {
                val receiver = m.parameterTypes.firstOrNull() ?: continue
                if (!Tag::class.java.isAssignableFrom(receiver) || m.name == "lt") continue
                val flags = m.parameterTypes.drop(1).count { it == java.lang.Boolean.TYPE }
                val variants = if (flags == 0) listOf(emptyList()) else listOf(List(flags) { false }, List(flags) { true })
                for (variant in variants) {
                    val key = m.name + "(" + (listOf(receiver.simpleName.lowercase()) + variant.map { "$it" }).joinToString(", ") + ")"
                    out += key + "\t" + attempt { render(m, receiver, variant) }
                }
            }
        }
        return out
    }

    private fun render(m: Method, receiver: Class<*>, flags: List<Boolean>): String {
        fun call(tag: Tag) {
            var flag = 0
            val arguments = m.parameterTypes.drop(1).map { p ->
                when {
                    p == java.lang.Boolean.TYPE -> flags[flag++]
                    Map::class.java.isAssignableFrom(p) -> mapOf("class" to "lt-given", "data-given" to "set")
                    Function1::class.java.isAssignableFrom(p) -> { t: Any? -> block(t as Tag) }
                    else -> throw IllegalArgumentException("a parameter of type ${p.name}")
                }
            }
            m.invoke(null, tag, *arguments.toTypedArray())
        }
        val html = createHTML(prettyPrint = false)
        return when {
            receiver.isAssignableFrom(kotlinx.html.DIV::class.java) -> html.div { own(this); call(this) }
            receiver.isAssignableFrom(kotlinx.html.DL::class.java) -> html.dl { own(this); call(this) }
            receiver.isAssignableFrom(kotlinx.html.TH::class.java) -> html.table { tr { th { own(this); call(this) } } }
            receiver.isAssignableFrom(kotlinx.html.TD::class.java) -> html.table { tr { td { own(this); call(this) } } }
            else -> throw IllegalArgumentException("no element takes ${receiver.name}")
        }
    }

    private fun own(tag: Tag) {
        tag.attributes["class"] = "own"
        tag.attributes["data-own"] = "kept"
    }

    private fun block(tag: Tag) {
        // A block on the list itself, as in `ltTermEntry`, runs after the list has begun: its attributes are written.
        try {
            tag.attributes["data-block"] = "set"
        } catch (written: IllegalStateException) {
        }
        with(tag) { +"content" }
    }

    /** The HTML, or what was thrown, so a call that fails is an answer too. */
    private fun attempt(render: () -> String): String =
        try {
            render()
        } catch (e: Throwable) {
            val cause = if (e is InvocationTargetException) e.cause ?: e else e
            "throws ${cause.javaClass.name}"
        }
}
