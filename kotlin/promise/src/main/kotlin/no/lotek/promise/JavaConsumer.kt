package no.lotek.promise

import java.lang.reflect.Constructor
import java.lang.reflect.Field
import java.lang.reflect.GenericArrayType
import java.lang.reflect.Method
import java.lang.reflect.Modifier
import java.lang.reflect.ParameterizedType
import java.lang.reflect.Type
import java.lang.reflect.TypeVariable
import java.lang.reflect.WildcardType

/**
 * The Java consumer (spec §5.1): one class per public class of the jars, and
 * one static method per public method, constructor and field, as Java sees
 * them. A method of `Lt` with `@JvmOverloads` is several methods here, one
 * for each number of options. Each argument is cast to the released type, so
 * the overload is pinned: a type changed, an option put in front of another
 * or an arity taken away no longer compiles, and, in `consumer.jar`, no
 * longer links.
 *
 * Each method is annotated with the member it uses, by its descriptor, so the
 * binary check can name it. The arguments are `null` and the zero of a
 * primitive: the consumer is run only to see whether it links.
 */
object JavaConsumer {
    const val PACKAGE = "released"

    /** The annotation each method carries: the member it uses, as `class.name(descriptor)`. */
    val annotation = """
        |package $PACKAGE;
        |
        |import java.lang.annotation.ElementType;
        |import java.lang.annotation.Retention;
        |import java.lang.annotation.RetentionPolicy;
        |import java.lang.annotation.Target;
        |
        |/** The member of LO-TEK the method uses, as the binary check names it. Written by `writeReleased`. */
        |@Retention(RetentionPolicy.RUNTIME)
        |@Target(ElementType.METHOD)
        |public @interface Uses {
        |    String value();
        |}
        |""".trimMargin()

    /** The source files, by path under `released/jvm/java/`. */
    fun files(surface: Surface): Map<String, String> {
        val out = sortedMapOf<String, String>()
        out["$PACKAGE/Uses.java"] = annotation
        val used = surface.javaMembers.filter { it.left == null }.groupBy { it.owner.name }
        for ((owner, members) in used.toSortedMap()) {
            val (pkg, simple) = consumerName(owner)
            val body = StringBuilder()
            body.append("package $pkg;\n\n")
            body.append("/** Uses every public member of `$owner` as Java sees it. Written by `writeReleased`; do not edit. */\n")
            body.append("@SuppressWarnings({\"unchecked\", \"rawtypes\", \"deprecation\", \"removal\"})\n")
            body.append("public final class $simple {\n")
            // Sorted by key, so the file is the same from one run to the next.
            for ((index, member) in members.sortedBy { it.key }.withIndex()) {
                body.append("\n    @$PACKAGE.Uses(\"${javaString(owner + "." + member.name + member.descriptor)}\")\n")
                body.append("    public static void use$index() {\n")
                body.append("        ${statement(member)}\n")
                body.append("    }\n")
            }
            body.append("}\n")
            out["${pkg.replace('.', '/')}/$simple.java"] = body.toString()
        }
        return out
    }

    /** `no.lotek.Lt$CardClasses` is `released.Lt_CardClasses`, `no.lotek.html.LtKt` is `released.html.LtKt`. */
    fun consumerName(binaryName: String): Pair<String, String> {
        val inner = binaryName.removePrefix("no.lotek.")
        val pkg = if (inner.contains('.')) "$PACKAGE." + inner.substringBeforeLast('.') else PACKAGE
        return pkg to inner.substringAfterLast('.').replace('$', '_')
    }

    private fun statement(m: JavaMember): String {
        val owner = source(m.owner.type)
        return when (val member = m.member) {
            is Method -> {
                val call = (if (Modifier.isStatic(member.modifiers)) owner else "(($owner) null)") +
                    ".${member.name}(${arguments(member.genericParameterTypes, member.parameterTypes)})"
                if (member.returnType == Void.TYPE) "$call;" else "${source(member.genericReturnType)} result = $call;"
            }
            is Constructor<*> -> "$owner result = new $owner(${arguments(member.genericParameterTypes, member.parameterTypes)});"
            is Field -> {
                val read = (if (Modifier.isStatic(member.modifiers)) owner else "(($owner) null)") + ".${member.name}"
                "${source(member.genericType)} value = $read;"
            }
            else -> error("unknown member $member")
        }
    }

    private fun arguments(types: Array<Type>, erased: Array<Class<*>>): String =
        // A constructor of an inner class or an enum can have more erased than generic types.
        (if (types.size == erased.size) types.toList() else erased.toList()).joinToString(", ") { t ->
            when {
                t == java.lang.Boolean.TYPE -> "false"
                t is Class<*> && t.isPrimitive -> "(${t.name}) 0"
                else -> "(${source(t)}) null"
            }
        }

    /** A type as Java source, with the generic arguments; a type variable is written as its erasure. */
    fun source(t: Type): String = when (t) {
        is Class<*> -> if (t.isArray) source(t.componentType) + "[]" else t.canonicalName
        is ParameterizedType ->
            if (t.actualTypeArguments.any { hasVariable(it) }) source(t.rawType)
            else source(t.rawType) + t.actualTypeArguments.joinToString(", ", "<", ">") { source(it) }
        is WildcardType -> when {
            t.lowerBounds.isNotEmpty() -> "? super " + source(t.lowerBounds[0])
            t.upperBounds.isEmpty() || t.upperBounds[0] == Any::class.java -> "?"
            else -> "? extends " + source(t.upperBounds[0])
        }
        is GenericArrayType -> source(t.genericComponentType) + "[]"
        is TypeVariable<*> -> source(t.bounds.firstOrNull() ?: Any::class.java)
        else -> error("unknown type $t")
    }

    private fun hasVariable(t: Type): Boolean = when (t) {
        is TypeVariable<*> -> true
        is ParameterizedType -> t.actualTypeArguments.any { hasVariable(it) }
        is WildcardType -> (t.upperBounds + t.lowerBounds).any { hasVariable(it) }
        is GenericArrayType -> hasVariable(t.genericComponentType)
        else -> false
    }

    private fun javaString(s: String) = s.replace("\\", "\\\\").replace("\"", "\\\"")
}
