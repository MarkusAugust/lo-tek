package no.lotek.promise

import java.io.File
import java.lang.reflect.Constructor
import java.lang.reflect.Executable
import java.lang.reflect.Field
import java.lang.reflect.GenericArrayType
import java.lang.reflect.Method
import java.lang.reflect.Modifier
import java.lang.reflect.ParameterizedType
import java.lang.reflect.Type
import java.lang.reflect.TypeVariable
import java.lang.reflect.WildcardType
import java.net.URLClassLoader
import java.util.zip.ZipFile
import kotlin.metadata.ClassKind
import kotlin.metadata.KmClass
import kotlin.metadata.KmClassifier
import kotlin.metadata.KmFunction
import kotlin.metadata.KmPackage
import kotlin.metadata.KmProperty
import kotlin.metadata.KmType
import kotlin.metadata.Visibility
import kotlin.metadata.isData
import kotlin.metadata.isSecondary
import kotlin.metadata.jvm.KotlinClassMetadata
import kotlin.metadata.jvm.fieldSignature
import kotlin.metadata.jvm.getterSignature
import kotlin.metadata.jvm.setterSignature
import kotlin.metadata.jvm.signature
import kotlin.metadata.kind
import kotlin.metadata.visibility

/** The packages the promise covers (`interfaces/CHANGELOG.md`). Their subpackages are not public API. */
val PACKAGES = listOf("no/lotek/", "no/lotek/html/")

/**
 * What is left out of the consumers, with the reason on each line (spec §5.1).
 * Anything public that is not used and not named here fails the release, by
 * the count against `javap` in [Counts].
 */
object Left {
    /** The anatomies are not covered yet (`interfaces/CHANGELOG.md`): they are made for design tools. */
    const val ANATOMY = "anatomy: not covered by the promise"

    /** `internal` in Kotlin is public in the class file, and is not API. */
    const val INTERNAL = "internal in Kotlin"

    /** A result is for reading: a new field changes the primary constructor, `copy` and `componentN`. */
    const val DATA = "data class: primary constructor, copy or componentN"

    /** Made by the compiler for its own calls: `$default`, the constructor with a marker, a lambda. */
    const val SYNTHETIC = "synthetic: made by the compiler for itself"

    /** The WebAssembly module, compiled to a class by Chicory when the package is built. */
    const val MODULE = "the core as Chicory compiled it, not a declaration in the sources"

    /** A class Kotlin makes for itself, such as `Lt$WhenMappings`. */
    const val COMPILER_CLASS = "a class the compiler makes for itself"

    /** An abstract class or an interface has no constructor a consumer can call. */
    const val ABSTRACT = "constructor of an abstract class"

    /** The anatomy classes and every class reachable only through them. */
    private val ANATOMY_CLASSES = setOf("Anatomies", "AnatomyInstance", "Keyed", "DropPlace", "DropAnswer", "AnatomiesKt")
    private val ANATOMY_PREFIXES = listOf("ManifestAnatomy", "ManifestHole", "ManifestTable")

    /** Whether the class (by its binary name, `no.lotek.Lt$CardClasses`) is outside the promise as an anatomy. */
    fun isAnatomy(binaryName: String): Boolean =
        binaryName.startsWith("no.lotek.") && isAnatomyOuter(binaryName.substringAfterLast('.').substringBefore('$'))

    /** The same for a name in Kotlin's metadata, `no/lotek/Lt.CardClasses`. */
    fun isAnatomyKotlin(name: String): Boolean =
        name.startsWith("no/lotek/") && isAnatomyOuter(name.substringAfterLast('/').substringBefore('.'))

    private fun isAnatomyOuter(outer: String) = outer in ANATOMY_CLASSES || ANATOMY_PREFIXES.any { outer.startsWith(it) }

    /** The Chicory classes: `LotekCore` and its holder. */
    fun isModule(binaryName: String): Boolean = binaryName.substringAfterLast('.').startsWith("LotekCore")
}

/** A class in the jars, with what Kotlin says of it. */
class JvmClass(val type: Class<*>, val metadata: KotlinClassMetadata?) {
    val kmClass: KmClass? get() = (metadata as? KotlinClassMetadata.Class)?.kmClass
    val kmPackage: KmPackage? get() = (metadata as? KotlinClassMetadata.FileFacade)?.kmPackage
    val name: String get() = type.name
}

/** A method, a constructor or a field as Java sees it, and whether the Java consumer uses it. */
class JavaMember(val owner: JvmClass, val member: java.lang.reflect.Member, val left: String?) {
    val isField get() = member is Field
    val isConstructor get() = member is Constructor<*>
    val name: String get() = if (isConstructor) "<init>" else member.name

    /** The parameter types as `javap` writes them: a type variable by its name, a generic type without its arguments. */
    val parameters: List<String>
        get() = when (member) {
            is Executable ->
                // A constructor of an inner class or an enum can have more erased than generic types.
                if (member.genericParameterTypes.size == member.parameterTypes.size) member.genericParameterTypes.map { javapName(it) }
                else member.parameterTypes.map { it.typeName }
            else -> emptyList()
        }

    private fun javapName(t: Type): String = when (t) {
        is Class<*> -> t.typeName
        is ParameterizedType -> javapName(t.rawType)
        is GenericArrayType -> javapName(t.genericComponentType) + "[]"
        is TypeVariable<*> -> t.name
        else -> t.typeName
    }

    /** `name(types)`, the key both [Surface] and `javap` give a member. */
    val key: String get() = "${owner.name}.$name" + if (isField) "" else parameters.joinToString(",", "(", ")")

    /** The JVM descriptor, as the binary fault names it. */
    val descriptor: String
        get() = when (member) {
            is Method -> "(" + member.parameterTypes.joinToString("") { descriptorOf(it) } + ")" + descriptorOf(member.returnType)
            is Constructor<*> -> "(" + member.parameterTypes.joinToString("") { descriptorOf(it) } + ")V"
            is Field -> ":" + descriptorOf(member.type)
            else -> error("unknown member $member")
        }
}

fun descriptorOf(c: Class<*>): String = when {
    c.isArray -> "[" + descriptorOf(c.componentType)
    c == Void.TYPE -> "V"
    c == Integer.TYPE -> "I"
    c == java.lang.Long.TYPE -> "J"
    c == java.lang.Boolean.TYPE -> "Z"
    c == java.lang.Double.TYPE -> "D"
    c == java.lang.Float.TYPE -> "F"
    c == java.lang.Short.TYPE -> "S"
    c == java.lang.Byte.TYPE -> "B"
    c == Character.TYPE -> "C"
    else -> "L" + c.name.replace('.', '/') + ";"
}

/**
 * The public surface of the jars: every class in [PACKAGES], loaded without
 * being initialised, with its Kotlin metadata.
 */
class Surface(val jars: List<File>, classpath: List<File>) : AutoCloseable {
    val loader = URLClassLoader(
        (jars + classpath.filter { it !in jars }).map { it.toURI().toURL() }.toTypedArray(),
        Surface::class.java.classLoader,
    )

    /** The binary names of the classes in [PACKAGES], from the jars' entries, sorted. */
    val classNames: List<String> = jars.flatMap { jar ->
        ZipFile(jar).use { zip ->
            zip.entries().toList().map { it.name }.filter { entry ->
                entry.endsWith(".class") && PACKAGES.any { entry.startsWith(it) && '/' !in entry.removePrefix(it) }
            }
        }
    }.map { it.removeSuffix(".class").replace('/', '.') }.sorted()

    val classes: List<JvmClass> = classNames.map { name ->
        val type = Class.forName(name, false, loader)
        val metadata = type.getAnnotation(Metadata::class.java)?.let { KotlinClassMetadata.readLenient(it) }
        JvmClass(type, metadata)
    }

    private val byName = classes.associateBy { it.name }

    /** Whether Java sees the class as public: the class and every class around it. */
    fun isPublicJava(c: Class<*>): Boolean = Modifier.isPublic(c.modifiers) && (c.enclosingClass?.let { isPublicJava(it) } ?: true)

    /** Whether Kotlin sees the class as public: the class and every class around it. */
    fun isPublicKotlin(c: JvmClass): Boolean {
        val km = c.kmClass ?: return c.kmPackage != null
        if (km.visibility != Visibility.PUBLIC) return false
        val outer = c.type.enclosingClass ?: return true
        return byName[outer.name]?.let { isPublicKotlin(it) } ?: false
    }

    /** Why a whole class is left out, or `null` when its public members are used. */
    fun classLeft(c: JvmClass): String? = when {
        Left.isModule(c.name) -> Left.MODULE
        Left.isAnatomy(c.name) -> Left.ANATOMY
        c.metadata == null -> "not Kotlin: no metadata" // A Java class here would have to be thought about.
        c.metadata is KotlinClassMetadata.SyntheticClass -> Left.COMPILER_CLASS
        !isPublicKotlin(c) -> Left.INTERNAL
        else -> null
    }

    /** Every public member Java sees, of every public class, with why it is left out where it is. */
    val javaMembers: List<JavaMember> by lazy {
        classes.filter { isPublicJava(it.type) }.flatMap { c ->
            val members: List<java.lang.reflect.Member> =
                c.type.declaredConstructors.filter { Modifier.isPublic(it.modifiers) } +
                    c.type.declaredMethods.filter { Modifier.isPublic(it.modifiers) } +
                    c.type.declaredFields.filter { Modifier.isPublic(it.modifiers) }
            members.map { JavaMember(c, it, classLeft(c) ?: memberLeft(c, it)) }
        }
    }

    /** The Kotlin declarations behind the JVM members of [c], public or not. */
    private class KotlinSignatures(val public: Set<String>, val hidden: Set<String>, val publicNames: Set<String>, val hiddenNames: Set<String>)

    private val signatures = HashMap<String, KotlinSignatures>()

    private fun signaturesOf(c: JvmClass): KotlinSignatures = signatures.getOrPut(c.name) {
        val public = HashSet<String>()
        val hidden = HashSet<String>()
        val publicNames = HashSet<String>()
        val hiddenNames = HashSet<String>()
        fun add(visible: Boolean, signature: String?, name: String?) {
            if (signature != null) (if (visible) public else hidden).add(signature)
            if (name != null) (if (visible) publicNames else hiddenNames).add(name)
        }
        val functions: List<KmFunction>
        val properties: List<KmProperty>
        val km = c.kmClass
        if (km != null) {
            functions = km.functions
            properties = km.properties
            for (constructor in km.constructors) add(constructor.visibility == Visibility.PUBLIC, constructor.signature?.toString(), null)
            // A companion's functions with `@JvmStatic` are also static methods of the class around it.
            km.companionObject?.let { byName["${c.name}\$$it"] }?.let { companion ->
                val s = signaturesOf(companion)
                public += s.public
                hidden += s.hidden
                publicNames += s.publicNames
                hiddenNames += s.hiddenNames
            }
        } else {
            val pkg = c.kmPackage
            functions = pkg?.functions.orEmpty()
            properties = pkg?.properties.orEmpty()
        }
        for (f in functions) add(f.visibility == Visibility.PUBLIC, f.signature?.toString(), f.signature?.name)
        for (p in properties) {
            val visible = p.visibility == Visibility.PUBLIC
            add(visible && p.getter.visibility == Visibility.PUBLIC, p.getterSignature?.toString(), p.getterSignature?.name)
            p.setter?.let { add(visible && it.visibility == Visibility.PUBLIC, p.setterSignature?.toString(), p.setterSignature?.name) }
            add(visible, p.fieldSignature?.let { "${it.name}:${it.descriptor}" }, null)
        }
        KotlinSignatures(public, hidden, publicNames, hiddenNames)
    }

    /** Why one member of a public class is left out, or `null` when the Java consumer uses it. */
    private fun memberLeft(c: JvmClass, m: java.lang.reflect.Member): String? {
        if (m.isSynthetic || (m is Method && m.isBridge)) return Left.SYNTHETIC
        if (mentionsAnatomy(m)) return Left.ANATOMY
        val km = c.kmClass
        if (m is Constructor<*>) {
            if (Modifier.isAbstract(c.type.modifiers) || c.type.isInterface) return Left.ABSTRACT
            // The primary constructor, and the one without parameters Kotlin adds when every parameter has a default.
            if (km != null && km.isData && km.constructors.none { it.isSecondary && it.signature?.toString() == "<init>" + jvmDescriptor(m) }) {
                return Left.DATA
            }
        }
        if (m is Method && km != null && km.isData && (m.name == "copy" || Regex("component\\d+").matches(m.name))) return Left.DATA
        val s = signaturesOf(c)
        val signature = when (m) {
            is Method -> m.name + jvmDescriptor(m)
            is Constructor<*> -> "<init>" + jvmDescriptor(m)
            is Field -> "${m.name}:${descriptorOf(m.type)}"
            else -> error("unknown member $m")
        }
        return when {
            signature in s.public -> null
            signature in s.hidden -> Left.INTERNAL
            // `@JvmOverloads` writes methods the metadata does not list: the name decides.
            m is Method && m.name in s.publicNames && m.name !in s.hiddenNames -> null
            m is Method && m.name in s.hiddenNames && m.name !in s.publicNames -> Left.INTERNAL
            // What Kotlin writes for every object, companion and enum: `INSTANCE`, `Companion`, the entries, `values()`.
            m is Field && Modifier.isStatic(m.modifiers) && (m.name == "INSTANCE" || m.name == km?.companionObject) -> null
            m is Field && km?.kind == ClassKind.ENUM_CLASS && m.name in km.kmEnumEntries.map { it.name } -> null
            m is Method && km?.kind == ClassKind.ENUM_CLASS && m.name in setOf("values", "valueOf", "getEntries") -> null
            // A data class's own `equals`, `hashCode` and `toString`, and the members a class delegates to an interface.
            m is Method && km != null -> null
            // A companion object's constructor with a marker is synthetic; anything else here is not understood.
            else -> "not matched to a Kotlin declaration"
        }
    }

    private fun jvmDescriptor(e: Executable): String =
        "(" + e.parameterTypes.joinToString("") { descriptorOf(it) } + ")" + (if (e is Method) descriptorOf(e.returnType) else "V")

    private fun mentionsAnatomy(m: java.lang.reflect.Member): Boolean {
        val types: List<Type> = when (m) {
            is Method -> m.genericParameterTypes.toList() + m.genericReturnType
            is Constructor<*> -> m.genericParameterTypes.toList()
            is Field -> listOf(m.genericType)
            else -> emptyList()
        }
        return types.any { t -> classesIn(t).any { Left.isAnatomy(it.name) } }
    }

    /** Whether a Kotlin type names an anatomy class anywhere in it. */
    fun mentionsAnatomy(type: KmType?): Boolean {
        if (type == null) return false
        val classifier = type.classifier
        if (classifier is KmClassifier.Class && Left.isAnatomyKotlin(classifier.name)) return true
        return type.arguments.any { mentionsAnatomy(it.type) }
    }

    override fun close() = loader.close()
}

/** Every class a type names. */
fun classesIn(t: Type): List<Class<*>> = when (t) {
    is Class<*> -> if (t.isArray) classesIn(t.componentType) else listOf(t)
    is ParameterizedType -> classesIn(t.rawType) + t.actualTypeArguments.flatMap { classesIn(it) }
    is WildcardType -> (t.upperBounds + t.lowerBounds).flatMap { classesIn(it) }
    is GenericArrayType -> classesIn(t.genericComponentType)
    is TypeVariable<*> -> emptyList()
    else -> emptyList()
}
