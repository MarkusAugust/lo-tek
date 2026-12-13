package no.lotek

import java.io.File
import kotlin.reflect.KClass
import kotlin.reflect.KParameter
import kotlin.reflect.KType
import kotlin.reflect.full.declaredMemberFunctions
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import org.junit.jupiter.api.Test

/**
 * That the compiled `Lt` takes the parameters `interfaces/scripts/released-option-order.json`
 * records as released: the same names in the same places, of the same types, and as required.
 *
 * Java and Kotlin pass the options by position. `check-option-order.ts` in the build holds
 * the source to the record, but works the parameters out with its own copy of what
 * `GenerateApi.kt` does, and a change to the generator that the copy does not have, such as
 * an enum given another name or the required options no longer put first, passed it. This
 * test reads the methods the generator wrote, so it is the one that sees such a change.
 *
 * A parameter is required when it has no default and cannot be `null`. A new parameter after
 * the released ones is allowed, if it is optional, as a new builder function is: the record
 * is written again at every release.
 */
class ReleasedParametersTest {
    private data class Parameter(val name: String, val type: String, val required: Boolean) {
        override fun toString() = "$name: $type${if (required) "" else "?"}"
    }

    @Test
    fun `every released function of Lt takes its released parameters in their places`() {
        @Suppress("UNCHECKED_CAST")
        val record = Json.parse(File(System.getProperty("releasedParameters")).readText()) as Map<String, List<Map<String, Any?>>>
        val functions = Lt::class.declaredMemberFunctions.groupBy { it.name }
        val faults = mutableListOf<String>()
        var functionsCompared = 0
        var parametersCompared = 0
        for ((name, entries) in record) {
            val released = entries.map { Parameter(it["name"] as String, it["type"] as String, it["required"] as Boolean) }
            val found = functions[name].orEmpty()
            if (found.size != 1) {
                faults += "Lt.$name() was released, and Lt has ${found.size} functions with that name."
                continue
            }
            val now = found.single().parameters.filter { it.kind == KParameter.Kind.VALUE }.map {
                Parameter(it.name!!, typeName(it.type), !it.isOptional && !it.type.isMarkedNullable)
            }
            if (now.take(released.size) != released) {
                faults += "Lt.$name(): released ($released), now ($now)."
            }
            for (added in now.drop(released.size).filter { it.required }) {
                faults += "Lt.$name(): `${added.name}` is new and required, and every call written for the release leaves it out."
            }
            functionsCompared++
            parametersCompared += released.size
        }
        println("Compared $functionsCompared of ${record.size} released functions of Lt, $parametersCompared parameters.")
        assertEquals(emptyList(), faults, "Lt against the release:\n" + faults.joinToString("\n"))
        // Counted from the manifest's builder functions, so an empty record does not pass in silence.
        assertEquals(Dispatch.names.count { it in record }, functionsCompared, "functions compared")
        assertTrue(functionsCompared > 0 && parametersCompared > 0, "nothing was compared")
    }

    /** The type as the record writes it: the simple name, with its type arguments, without `?`. */
    private fun typeName(type: KType): String {
        val name = (type.classifier as KClass<*>).simpleName!!
        val arguments = type.arguments.map { typeName(it.type!!) }
        return if (arguments.isEmpty()) name else "$name<${arguments.joinToString(", ")}>"
    }
}
