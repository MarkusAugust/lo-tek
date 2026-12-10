package no.lotek.build

import kotlin.test.Test
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/**
 * What an enum is called. It is named after its builder, whatever the other
 * builders allow. It used to get a shared name (`Size`) when several builders
 * happened to have the same values, so adding one value to one builder in a
 * minor version renamed the enum of every one of them and broke the code of
 * whoever used it. Only `state` and `required` are shared, since they are one
 * concept across the field builders, and they are shared by name, not by
 * what they hold.
 */
class EnumNamesTest {
    private fun builder(name: String, vararg options: Pair<String, List<String>>): Map<String, Any?> = mapOf(
        "name" to name,
        "options" to options.map { (option, values) ->
            mapOf(
                "name" to option,
                "required" to false,
                "type" to mapOf("kind" to "values", "values" to values),
                "description" to "The $option.",
                "default" to values.first(),
            )
        },
        "returns" to mapOf("kind" to "attributes"),
        "table" to mapOf(
            "kind" to "attributes",
            "table" to mapOf(
                "base" to mapOf("class" to "lt-$name"),
                "options" to options.associate { (option, values) ->
                    option to mapOf("cases" to values.associateWith { mapOf("data-$option" to it) })
                },
            ),
        ),
        "classes" to emptyMap<String, String>(),
        "description" to "The $name.",
    )

    private fun valuesOf(vararg builders: Map<String, Any?>): String {
        val manifest = mapOf("version" to "0.0.0", "builders" to builders.toList())
        return Generator(manifest).files().getValue("Values.kt")
    }

    private val sizes = listOf("small", "large")

    @Test
    fun `two builders with the same values each get an enum named after the builder`() {
        val out = valuesOf(builder("avatar", "size" to sizes), builder("spinner", "size" to sizes))
        assertTrue("enum class AvatarSize(" in out, out)
        assertTrue("enum class SpinnerSize(" in out, out)
        assertFalse("enum class Size(" in out, out)
    }

    @Test
    fun `the name does not change when another builder allows the same values`() {
        val alone = valuesOf(builder("avatar", "size" to sizes))
        val together = valuesOf(builder("avatar", "size" to sizes), builder("spinner", "size" to sizes))
        assertTrue("enum class AvatarSize(" in alone, alone)
        assertTrue("enum class AvatarSize(" in together, together)
    }

    @Test
    fun `variant is not shared either`() {
        val out = valuesOf(builder("card", "variant" to listOf("a", "b")), builder("tag", "variant" to listOf("a", "b")))
        assertTrue("enum class CardVariant(" in out, out)
        assertTrue("enum class TagVariant(" in out, out)
        assertFalse("enum class SurfaceVariant(" in out, out)
    }

    @Test
    fun `state and required stay shared by name`() {
        val out = valuesOf(
            builder("field", "state" to listOf("default", "invalid"), "required" to listOf("none", "mark")),
            builder("fieldset", "state" to listOf("default", "invalid"), "required" to listOf("none", "mark")),
        )
        assertTrue("enum class FieldState(" in out, out)
        assertTrue("enum class RequiredMarker(" in out, out)
        assertFalse("enum class FieldFieldState(" in out, out)
    }

    @Test
    fun `a shared name is not given to different values`() {
        assertFailsWith<IllegalStateException> {
            valuesOf(
                builder("field", "state" to listOf("default", "invalid")),
                builder("fieldset", "state" to listOf("default", "invalid", "warning")),
            )
        }
    }
}
