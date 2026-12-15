package no.lotek.promise

import kotlin.metadata.ClassKind
import kotlin.metadata.KmClass
import kotlin.metadata.KmClassifier
import kotlin.metadata.KmConstructor
import kotlin.metadata.KmFunction
import kotlin.metadata.KmProperty
import kotlin.metadata.KmType
import kotlin.metadata.KmTypeProjection
import kotlin.metadata.KmValueParameter
import kotlin.metadata.KmVariance
import kotlin.metadata.MemberKind
import kotlin.metadata.Modality
import kotlin.metadata.Visibility
import kotlin.metadata.declaresDefaultValue
import kotlin.metadata.isData
import kotlin.metadata.isNullable
import kotlin.metadata.isSecondary
import kotlin.metadata.kind
import kotlin.metadata.modality
import kotlin.metadata.visibility

/**
 * The Kotlin consumer (spec §5.1), from the metadata of the jars: every
 * public function called with a named argument for every parameter, and
 * once with only the required ones; every public property read into a
 * variable of its released type; every enum entry named; every public
 * constructor called, except the primary constructor of a data class.
 *
 * A value is written as its released type by name, `given<no.lotek.Attributes>()`,
 * and an enum as one of its entries, so the type of the parameter as it is
 * now judges it. The consumer is compiled, never run.
 */
class KotlinConsumer(private val surface: Surface) {
    /** What was used and what was left out, by kind, for the counts. */
    val used = sortedMapOf<String, Int>()
    val left = sortedMapOf<String, Int>()

    private fun count(map: MutableMap<String, Int>, what: String) {
        map[what] = (map[what] ?: 0) + 1
    }

    /** The helper every file calls for a value of a type. */
    private val helper = """
        |package ${JavaConsumer.PACKAGE}
        |
        |/** A value of the released type [T]. The consumer is compiled against the jars as they are now, and never run. */
        |fun <T> given(): T = throw UnsupportedOperationException("The consumer is compiled, never run.")
        |""".trimMargin()

    private class FileBuilder(val pkg: String, val prefix: String) {
        val imports = sortedSetOf<String>()
        val uses = StringBuilder()
        var index = 0

        fun use(what: String, body: List<String>) {
            uses.append("\n// $what\n")
            uses.append("fun ${prefix}_${index++}() {\n")
            for (line in body) uses.append("    $line\n")
            uses.append("}\n")
        }
    }

    /** The source files, by path under `released/jvm/kotlin/`. */
    fun files(): Map<String, String> {
        val out = sortedMapOf<String, String>()
        out["${JavaConsumer.PACKAGE}/Given.kt"] = helper
        val builders = sortedMapOf<String, FileBuilder>()
        for (c in surface.classes) {
            val reason = surface.classLeft(c)
            if (reason != null) {
                if (c.kmClass != null || c.kmPackage != null) count(left, reason)
                continue
            }
            val (pkg, simple) = JavaConsumer.consumerName(c.name)
            val outer = simple.substringBefore('_')
            val file = builders.getOrPut("${pkg.replace('.', '/')}/$outer.kt") { FileBuilder(pkg, outer) }
            c.kmClass?.let { write(file, it) }
            c.kmPackage?.let { pkgFacade ->
                val kotlinPackage = c.name.substringBeforeLast('.')
                for (f in pkgFacade.functions) function(file, f, null, kotlinPackage)
                for (p in pkgFacade.properties) property(file, p, null, kotlinPackage)
            }
        }
        for ((path, file) in builders) {
            if (file.index == 0) continue
            val text = StringBuilder()
            text.append("@file:Suppress(\"DEPRECATION\", \"UNUSED_VARIABLE\", \"UNUSED_PARAMETER\", \"REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION\")\n\n")
            text.append("// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.\n")
            text.append("package ${file.pkg}\n")
            if (file.imports.isNotEmpty()) text.append("\n")
            for (i in file.imports) text.append("import $i\n")
            text.append(file.uses)
            out[path] = text.toString()
        }
        return out
    }

    private fun fq(name: String) = name.replace('/', '.')

    /** The class as a type, with a star for each type parameter. */
    private fun typeOf(km: KmClass) = fq(km.name) + if (km.typeParameters.isEmpty()) "" else km.typeParameters.joinToString(", ", "<", ">") { "*" }

    private fun write(file: FileBuilder, km: KmClass) {
        val type = fq(km.name)
        // How a member is reached: an object by its name, a companion through the class around it, the rest through a value.
        val receiver = when (km.kind) {
            ClassKind.OBJECT -> type
            ClassKind.COMPANION_OBJECT -> type.substringBeforeLast('.')
            else -> "${JavaConsumer.PACKAGE}.given<${typeOf(km)}>()"
        }
        if (km.kind == ClassKind.ENUM_CLASS) {
            for (entry in km.kmEnumEntries) {
                file.use("the entry $type.${entry.name}", listOf("val entry: $type = $type.${id(entry.name)}"))
                count(used, "enum entries")
            }
        }
        for (constructor in km.constructors) constructor(file, km, constructor)
        for (f in km.functions) function(file, f, receiver, null, km)
        for (p in km.properties) property(file, p, receiver, null)
    }

    private fun constructor(file: FileBuilder, km: KmClass, c: KmConstructor) {
        val type = fq(km.name)
        when {
            c.visibility != Visibility.PUBLIC -> return
            km.kind != ClassKind.CLASS || km.modality == Modality.ABSTRACT || km.modality == Modality.SEALED -> return
            km.isData && !c.isSecondary -> { count(left, Left.DATA); return }
            c.valueParameters.any { surface.mentionsAnatomy(it.type) } -> { count(left, Left.ANATOMY); return }
        }
        for ((label, parameters) in calls(c.valueParameters)) {
            file.use("the constructor of $type, $label", listOf("val result: ${typeOf(km)} = $type(${arguments(parameters)})"))
        }
        count(used, "constructors")
    }

    private fun function(file: FileBuilder, f: KmFunction, receiver: String?, kotlinPackage: String?, owner: KmClass? = null) {
        if (f.visibility != Visibility.PUBLIC) {
            count(left, Left.INTERNAL)
            return
        }
        if (owner != null && owner.isData && f.kind == MemberKind.SYNTHESIZED && (f.name == "copy" || f.name.matches(Regex("component\\d+")))) {
            count(left, Left.DATA)
            return
        }
        if (surface.mentionsAnatomy(f.returnType) || surface.mentionsAnatomy(f.receiverParameterType) || f.valueParameters.any { surface.mentionsAnatomy(it.type) }) {
            count(left, Left.ANATOMY)
            return
        }
        check(f.typeParameters.isEmpty()) { "${f.name} has type parameters, which the Kotlin consumer does not write yet." }
        val name = id(f.name)
        val target = when {
            f.receiverParameterType != null && receiver == null -> {
                file.imports.add("$kotlinPackage.$name")
                "${JavaConsumer.PACKAGE}.given<${render(f.receiverParameterType!!)}>().$name"
            }
            f.receiverParameterType != null -> error("${f.name} is an extension declared in a class, which the Kotlin consumer does not write yet.")
            receiver == null -> {
                file.imports.add("$kotlinPackage.$name")
                name
            }
            else -> "$receiver.$name"
        }
        val returns = render(f.returnType)
        val what = (owner?.let { fq(it.name) + "." } ?: "$kotlinPackage.") + f.name
        for ((label, parameters) in calls(f.valueParameters)) {
            val call = "$target(${arguments(parameters)})"
            file.use("$what, $label", listOf(if (returns == "kotlin.Unit") call else "val result: $returns = $call"))
        }
        count(used, "functions")
    }

    private fun property(file: FileBuilder, p: KmProperty, receiver: String?, kotlinPackage: String?) {
        if (p.visibility != Visibility.PUBLIC || p.getter.visibility != Visibility.PUBLIC) {
            count(left, Left.INTERNAL)
            return
        }
        if (surface.mentionsAnatomy(p.returnType) || surface.mentionsAnatomy(p.receiverParameterType)) {
            count(left, Left.ANATOMY)
            return
        }
        val name = id(p.name)
        val read = when {
            p.receiverParameterType != null && receiver == null -> {
                file.imports.add("$kotlinPackage.$name")
                "${JavaConsumer.PACKAGE}.given<${render(p.receiverParameterType!!)}>().$name"
            }
            p.receiverParameterType != null -> error("${p.name} is an extension property declared in a class, which the Kotlin consumer does not write yet.")
            receiver == null -> {
                file.imports.add("$kotlinPackage.$name")
                name
            }
            else -> "$receiver.$name"
        }
        file.use("the property ${p.name}", listOf("val value: ${render(p.returnType)} = $read"))
        count(used, "properties")
    }

    /** Every parameter by name, and, when it is less, only the required ones. */
    private fun calls(parameters: List<KmValueParameter>): List<Pair<String, List<KmValueParameter>>> {
        val required = parameters.filter { !it.declaresDefaultValue && it.varargElementType == null }
        return if (required.size == parameters.size) listOf("every parameter by name" to parameters)
        else listOf("every parameter by name" to parameters, "only the required parameters" to required)
    }

    private fun arguments(parameters: List<KmValueParameter>): String =
        parameters.joinToString(", ") { p ->
            val vararg = p.varargElementType
            if (vararg != null) "${id(p.name)} = *arrayOf(${sample(vararg)})" else "${id(p.name)} = ${sample(p.type)}"
        }

    /** A value of the type: an entry of a LO-TEK enum, and otherwise `given<T>()`. */
    private fun sample(t: KmType): String {
        val classifier = t.classifier
        if (classifier is KmClassifier.Class) {
            val enum = surface.classes.firstNotNullOfOrNull { c -> c.kmClass?.takeIf { it.name == classifier.name && it.kind == ClassKind.ENUM_CLASS } }
            if (enum != null && enum.kmEnumEntries.isNotEmpty()) return "${fq(enum.name)}.${id(enum.kmEnumEntries.first().name)}"
        }
        return "${JavaConsumer.PACKAGE}.given<${render(t)}>()"
    }

    /** A type as Kotlin source. A function type is written as `kotlin.Function1<A, B>`, which takes a lambda with a receiver as well. */
    fun render(t: KmType): String {
        val base = when (val c = t.classifier) {
            is KmClassifier.Class -> fq(c.name) + typeArguments(t.arguments)
            is KmClassifier.TypeAlias -> fq(c.name) + typeArguments(t.arguments)
            is KmClassifier.TypeParameter -> return "kotlin.Any?"
        }
        return if (t.isNullable) "$base?" else base
    }

    private fun typeArguments(arguments: List<KmTypeProjection>): String =
        if (arguments.isEmpty()) "" else arguments.joinToString(", ", "<", ">") { projection ->
            val type = projection.type
            when {
                type == null -> "*"
                projection.variance == KmVariance.IN -> "in ${render(type)}"
                projection.variance == KmVariance.OUT -> "out ${render(type)}"
                else -> render(type)
            }
        }

    companion object {
        private val KEYWORDS = setOf(
            "as", "break", "class", "continue", "do", "else", "false", "for", "fun", "if", "in", "interface", "is",
            "null", "object", "package", "return", "super", "this", "throw", "true", "try", "typealias", "typeof",
            "val", "var", "when", "while",
        )

        /** A name as an identifier, in backticks where it is a keyword. */
        fun id(name: String) = if (name in KEYWORDS || !name.matches(Regex("[A-Za-z_][A-Za-z0-9_]*"))) "`$name`" else name
    }
}
