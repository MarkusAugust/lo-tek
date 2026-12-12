package no.lotek

/**
 * A value per item, one level for each group, as the title of each tab,
 * or a cell by row and column. Keyed by the item's key, not by position,
 * so an item inserted first moves nothing. A [Value] holds for every item.
 */
sealed interface Keyed<out T> {
    data class Value<out T>(val value: T) : Keyed<T>

    data class PerItem<out T>(val items: Map<String, Keyed<T>>) : Keyed<T>
}

/**
 * One component in the designer's document, as `AnatomyInstance` in
 * `@lo-tek/interfaces/anatomy`.
 */
data class AnatomyInstance(
    /**
     * The component's id in the document. The id holes it leaves empty are
     * made from it, so the same component has the same ids on every render.
     */
    val id: String,
    /** The options of the builder function the panel shows. */
    val options: Map<String, Any?> = emptyMap(),
    /** The keys of the items in each group, in order. A group left out has `min` items. */
    val repeats: Map<String, List<String>> = emptyMap(),
    /** The text of the text holes and the value of the attribute holes. A flag hole is on with `"true"`. */
    val holes: Map<String, Keyed<String>> = emptyMap(),
    /** Markup for the holes that take other elements, written as it is. */
    val content: Map<String, Keyed<String>> = emptyMap(),
    /** The alternative each choice takes. Left out, the first. */
    val choices: Map<String, Keyed<String>> = emptyMap(),
    /** What the designer set on a node, by its name, keyed per item when it repeats. */
    val settings: Map<String, Keyed<Map<String, Any?>>> = emptyMap(),
    /** Whether each optional node is there. Left out, when it is `created`. */
    val parts: Map<String, Boolean> = emptyMap(),
    /** The tag a node with several takes, by the node's name. */
    val tags: Map<String, String> = emptyMap(),
    /**
     * Attributes for every element, from its address: the path of child
     * indexes from the root, with `[key]` after a repeated node and
     * `:alternative` after a choice, as `0/1[claim]/0`. An attribute the
     * anatomy gives the element is kept, and a class is joined to its, so
     * a tool can give every element an id from the component's id and the
     * address, which is what Datastar and idiomorph know an element by.
     */
    val annotate: ((String) -> Map<String, String>)? = null,
)

/**
 * Writes the markup a builder function belongs in, from its [ManifestAnatomy], as
 * `renderAnatomy()` in `@lo-tek/interfaces/anatomy` does, so a server in
 * Kotlin writes the same markup as one in TypeScript. The attributes come
 * from calling the builder functions in [Lt], so the markup is the same as
 * a template that calls them.
 *
 * ```kotlin
 * val anatomy = Lotek.manifest.builders.first { it.name == "tabs" }.anatomy!!
 * var tabs = Anatomies.created(anatomy, "c1")
 * tabs = Anatomies.withItem(anatomy, tabs, "tab", "claim")
 * val html = Anatomies.render(Lotek.manifest, "tabs", tabs)
 * ```
 */
object Anatomies {
    /** The elements HTML writes without an end tag. */
    val VOID: Set<String> = setOf("area", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr")

    /**
     * The markup for the builder function [name], from the instance. Throws
     * [IllegalArgumentException] when the builder function has no anatomy,
     * or the instance is not one the anatomy allows: too few items, a hole
     * without a value, a tag or an alternative the node does not have.
     */
    fun render(manifest: Manifest, name: String, instance: AnatomyInstance): String {
        val anatomy =
            manifest.builders.firstOrNull { it.name == name }?.anatomy
                ?: throw IllegalArgumentException("Anatomies.render: Lt.$name has no anatomy in the manifest.")
        return Writer(manifest, name, anatomy, instance).start()
    }

    /**
     * A new component, as a tool creates it on a drop: the fewest items each
     * group may have, keyed `<group>1`, `<group>2` and so on, and every hole
     * filled with the example its declaration gives, for each item it is
     * per; a value per item gets the item's key, so every option sends its
     * own. Optional nodes are there when they are `created`, and every
     * choice takes its first alternative.
     */
    fun created(anatomy: ManifestAnatomy, id: String): AnatomyInstance {
        val repeats = anatomy.repeats.mapValues { (group, r) -> (1..r.min).map { "$group$it" } }

        fun perItem(per: List<String>, leaf: (String?) -> String, key: String? = null): Keyed<String> =
            if (per.isEmpty()) {
                Keyed.Value(leaf(key))
            } else {
                Keyed.PerItem((repeats[per[0]] ?: emptyList()).associateWith { perItem(per.drop(1), leaf, it) })
            }
        val holes = LinkedHashMap<String, Keyed<String>>()
        val content = LinkedHashMap<String, Keyed<String>>()
        for ((name, hole) in anatomy.holes) {
            val example = hole.example ?: continue
            val value =
                if (hole.kind == ManifestHoleKind.VALUE && hole.per.isNotEmpty()) perItem(hole.per, { it ?: "" }) else perItem(hole.per, { example })
            if (hole.markup) content[name] = value else holes[name] = value
        }
        return AnatomyInstance(id = id, repeats = repeats, holes = holes, content = content)
    }

    /**
     * The instance with an item inserted in a group, at [at] (from the end
     * when negative, as `splice` in TypeScript), its holes
     * filled with the examples, as a tool inserts a tab or a row. The other
     * items keep their keys, so their ids stay as they were.
     */
    fun withItem(anatomy: ManifestAnatomy, instance: AnatomyInstance, group: String, key: String, at: Int = 0): AnatomyInstance {
        val keys = (instance.repeats[group] ?: emptyList()).toMutableList().apply { add((if (at < 0) size + at else at).coerceIn(0, size), key) }
        val repeats = instance.repeats + (group to keys.toList())

        // The example at the new key, and at every key of the groups around it.
        fun filled(value: Keyed<String>?, per: List<String>, example: String): Keyed<String> {
            if (per.isEmpty()) return value ?: Keyed.Value(example)
            // One value for every item already holds for the new one too.
            if (value is Keyed.Value) return value
            val level = LinkedHashMap((value as Keyed.PerItem?)?.items ?: emptyMap())
            for (k in repeats[per[0]] ?: emptyList()) {
                if (per[0] != group || k == key || level[k] != null) level[k] = filled(level[k], per.drop(1), example)
            }
            return Keyed.PerItem(level)
        }
        val holes = LinkedHashMap(instance.holes)
        val content = LinkedHashMap(instance.content)
        for ((name, hole) in anatomy.holes) {
            val example = hole.example ?: continue
            if (group !in hole.per) continue
            val target = if (hole.markup) content else holes
            target[name] = filled(target[name], hole.per, example)
        }
        return instance.copy(repeats = repeats, holes = holes, content = content)
    }

    /**
     * Whether a design tool may drop the component [name] at the end of
     * [path], the holes it stands in, outermost first; an empty path is the
     * page. Throws [IllegalArgumentException] for a component without an
     * anatomy, a place that is not a hole that takes other elements, or a
     * path a tool cannot build, where a host could not have been dropped.
     */
    fun canDrop(manifest: Manifest, name: String, path: List<DropPlace>): DropAnswer {
        fun anatomyOf(builder: String) =
            manifest.builders.firstOrNull { it.name == builder }?.anatomy
                ?: throw IllegalArgumentException("Anatomies.canDrop: Lt.$builder has no anatomy in the manifest.")
        val anatomy = anatomyOf(name)
        // Each host must be one a tool can drop where it stands.
        for (i in 1 until path.size) {
            require(canDrop(manifest, path[i].builder, path.subList(0, i)) == DropAnswer.Yes) {
                "Anatomies.canDrop: ${path[i].builder} cannot stand in ${path[i - 1].builder}.${path[i - 1].hole}, so nothing is dropped inside it there."
            }
        }
        val declarations =
            path.map { (builder, hole) ->
                anatomyOf(builder).holes[hole]?.takeIf { it.content == ManifestHoleContent.FREE }
                    ?: throw IllegalArgumentException("Anatomies.canDrop: $builder has no hole $hole that takes other elements.")
            }
        // Every tag the component can write, in every alternative.
        val tags = mutableSetOf<String>()

        fun walk(child: ManifestAnatomyChild) {
            when (child) {
                is ManifestAnatomyHole -> {}
                is ManifestAnatomyChoice -> child.oneOf.values.forEach(::walk)
                is ManifestAnatomyNode -> {
                    tags += child.tags
                    child.children.forEach(::walk)
                }
            }
        }
        walk(anatomy.root)
        for (declaration in declarations) {
            for (forbidden in declaration.forbids) if (forbidden.tags.any { it in tags }) return DropAnswer.Html(forbidden.why)
        }
        if (path.isNotEmpty() && anatomy.page != null) return DropAnswer.Lotek(anatomy.page)
        val only = declarations.lastOrNull()?.only
        if (only != null && name !in only.builders) return DropAnswer.Lotek(only.why)
        return DropAnswer.Yes
    }

    /**
     * The instances a tool can make from [instance] with one change each,
     * the instance itself first: every alternative of every choice, every
     * optional part on and off, every option a node is there with on, and
     * every option or setting an attribute follows on. With [manifest] and
     * the [builder]'s name, an option that takes values gets the first of
     * them, as a tool offers it. Each change replaces the field it sets, as
     * `variantsOf()` spread over an instance does in TypeScript.
     */
    fun variants(
        anatomy: ManifestAnatomy,
        instance: AnatomyInstance,
        manifest: Manifest? = null,
        builder: String? = null,
    ): List<AnatomyInstance> {
        val out = mutableListOf(instance)
        // An option several attributes follow, as required on every control
        // of a choice, is one variant.
        val followed = mutableSetOf<String>()

        /** The first of the option's values, as a tool offers it, or true. */
        fun onValue(builders: List<String>, option: String): Any {
            for (name in builders) {
                val type = manifest?.builders?.firstOrNull { it.name == name }?.options?.firstOrNull { it.name == option }?.type ?: continue
                return if (type is ManifestBuilderOptionType.Values && type.values.isNotEmpty()) type.values.first() else true
            }
            return true
        }

        fun walk(child: ManifestAnatomyChild) {
            when (child) {
                is ManifestAnatomyHole -> {}
                is ManifestAnatomyChoice -> {
                    for (alternative in child.oneOf.keys) out += instance.copy(choices = mapOf(child.name to Keyed.Value(alternative)))
                    child.oneOf.values.forEach(::walk)
                }
                is ManifestAnatomyNode -> {
                    val name = child.name
                    if (name != null && (child.optional || child.wrapper)) {
                        for (on in listOf(true, false)) {
                            val requires = child.requires
                            out += instance.copy(parts = if (on && requires != null) mapOf(name to on, requires to true) else mapOf(name to on))
                        }
                    }
                    child.whenOption?.let { out += instance.copy(options = mapOf(it to true)) }
                    for (value in child.attributes.values) {
                        if (value !is ManifestAnatomyAttribute.When || !followed.add(value.option)) continue
                        val dot = value.option.indexOf('.')
                        if (dot < 0) {
                            out += instance.copy(options = mapOf(value.option to onValue(listOfNotNull(builder), value.option)))
                            continue
                        }
                        val node = value.option.substring(0, dot)
                        val setting = value.option.substring(dot + 1)
                        val sources = named(anatomy.root, node)?.from?.map { it.substringBefore('.') } ?: emptyList()
                        out += instance.copy(settings = mapOf(node to Keyed.Value(mapOf(setting to onValue(sources, setting)))))
                    }
                    child.children.forEach(::walk)
                }
            }
        }
        walk(anatomy.root)
        return out
    }

    /** The node, or the alternative of a choice, with the name. */
    private fun named(child: ManifestAnatomyChild, name: String): ManifestAnatomyNode? =
        when (child) {
            is ManifestAnatomyHole -> null
            is ManifestAnatomyChoice ->
                child.oneOf.values.firstOrNull { (it.name ?: child.name) == name }
                    ?: child.oneOf.values.firstNotNullOfOrNull { named(it, name) }
            is ManifestAnatomyNode -> if (child.name == name) child else child.children.firstNotNullOfOrNull { named(it, name) }
        }

    /**
     * The innermost group the node or the choice with the name repeats in,
     * which its settings are keyed by in the instance.
     */
    internal fun groupOf(anatomy: ManifestAnatomy, name: String): String? {
        fun walk(child: ManifestAnatomyChild, group: String?): Pair<Boolean, String?> =
            when (child) {
                is ManifestAnatomyHole -> false to null
                is ManifestAnatomyChoice -> {
                    val around = child.repeat ?: group
                    child.oneOf.values.asSequence().map { alternative ->
                        val inner = alternative.repeat ?: around
                        if ((alternative.name ?: child.name) == name) true to inner else walkChildren(alternative, inner, ::walk)
                    }.firstOrNull { it.first } ?: (false to null)
                }
                is ManifestAnatomyNode -> {
                    val inner = child.repeat ?: group
                    if (child.name == name) true to inner else walkChildren(child, inner, ::walk)
                }
            }
        return walk(anatomy.root, null).second
    }

    private fun walkChildren(
        node: ManifestAnatomyNode,
        group: String?,
        walk: (ManifestAnatomyChild, String?) -> Pair<Boolean, String?>,
    ): Pair<Boolean, String?> = node.children.asSequence().map { walk(it, group) }.firstOrNull { it.first } ?: (false to null)
}

/** Whether a hole takes markup, other elements or a drawing, written as it is. */
private val ManifestAnatomyHoleDeclaration.markup get() = content == ManifestHoleContent.FREE || content == ManifestHoleContent.SVG

/** Where a component is dropped: a hole that takes other elements, in a component. */
data class DropPlace(
    val builder: String,
    val hole: String,
)

/**
 * Whether a design tool may drop a component somewhere. [Html] is what
 * HTML forbids, which `lotek check` reports in markup too; [Lotek] is
 * LO-TEK's own choice, which only a tool keeps to.
 */
sealed interface DropAnswer {
    data object Yes : DropAnswer

    data class Html(val why: String) : DropAnswer

    data class Lotek(val why: String) : DropAnswer
}

/** Where a node is written. */
private data class Place(
    val address: String,
    /** The key of the item in each group around the node. */
    val keys: Map<String, String>,
    /** The innermost group around the node. */
    val group: String? = null,
    val answers: Map<String, Map<String, Any?>> = emptyMap(),
    /** The choice the node is an alternative of. */
    val choice: ManifestAnatomyChoice? = null,
)

private class Writer(
    private val manifest: Manifest,
    private val builder: String,
    private val anatomy: ManifestAnatomy,
    private val instance: AnatomyInstance,
) {
    private val options: Map<String, Any?>

    init {
        for ((group, r) in anatomy.repeats) {
            require(keys(group).size >= r.min) { "Anatomies.render: $builder needs at least ${r.min} items in $group." }
        }
        // An option the tool sets is not bound: the instance's value stands.
        val bound = LinkedHashMap<String, Any?>()
        for ((option, from) in anatomy.options) {
            when (from) {
                // A flag hole is on with "true", and the option takes a Boolean.
                is ManifestAnatomyOption.Hole ->
                    bound[option] = attribute(from.hole, emptyMap()).let { if (declared(from.hole).kind == ManifestHoleKind.FLAG) it == "true" else it }
                is ManifestAnatomyOption.Repeat -> bound[option] = keys(from.repeat)
                is ManifestAnatomyOption.Count -> bound[option] = keys(from.count).size
                // A choice each item makes for itself is not one alternative, so the option is off.
                is ManifestAnatomyOption.Choice ->
                    bound[option] =
                        when (val chosen = instance.choices[from.choice]) {
                            null -> firstAlternative(from.choice) == from.alternative
                            is Keyed.Value -> chosen.value == from.alternative
                            is Keyed.PerItem -> false
                        }
                is ManifestAnatomyOption.Tool -> {}
            }
        }
        options = instance.options + bound
    }

    fun start(): String = write(anatomy.root, Place(address = "0", keys = emptyMap()))

    /** The first alternative of the named choice, the one a tool creates. */
    private fun firstAlternative(name: String): String? {
        fun walk(child: ManifestAnatomyChild): String? =
            when (child) {
                is ManifestAnatomyHole -> null
                is ManifestAnatomyChoice -> if (child.name == name) child.oneOf.keys.first() else child.oneOf.values.firstNotNullOfOrNull(::walk)
                is ManifestAnatomyNode -> child.children.firstNotNullOfOrNull(::walk)
            }
        return walk(anatomy.root)
    }

    /** The keys of the items in a group: the instance's, or `min` made up. */
    private fun keys(group: String): List<String> =
        instance.repeats[group] ?: (1..(anatomy.repeats[group]?.min ?: 1)).map { "$group$it" }

    /** A keyed value, read with the keys of the given groups, outermost first. */
    private fun <T> read(value: Keyed<T>?, groups: List<String>, keys: Map<String, String>): T? {
        var found: Keyed<T>? = value
        for (group in groups) {
            val level = found as? Keyed.PerItem ?: break
            val key = keys[group] ?: throw IllegalArgumentException("Anatomies.render: $builder reads a value per $group outside $group.")
            found = level.items[key]
        }
        return when (found) {
            null -> null
            is Keyed.Value -> found.value
            is Keyed.PerItem -> throw IllegalArgumentException("Anatomies.render: $builder has a value per item where it has one value.")
        }
    }

    private fun declared(hole: String): ManifestAnatomyHoleDeclaration =
        anatomy.holes[hole] ?: throw IllegalArgumentException("Anatomies.render: $builder uses the hole $hole, which it does not declare.")

    /** The value of an attribute hole; an empty id hole gets one from the instance id. */
    private fun attribute(hole: String, keys: Map<String, String>): String? {
        val declaration = declared(hole)
        val given = read(instance.holes[hole], declaration.per, keys)
        // An empty id is no id; an empty value is a value, as value="".
        if (given != null && !(given.isEmpty() && declaration.kind == ManifestHoleKind.ID)) return given
        if (declaration.kind == ManifestHoleKind.ID) return (listOf(instance.id, hole) + declaration.per.map { keys[it] }).joinToString("-")
        return null
    }

    private fun write(child: ManifestAnatomyChild, place: Place): String {
        if (child is ManifestAnatomyHole) {
            val declaration = declared(child.hole)
            // Markup, as other elements or a drawing, is written as it is.
            if (declaration.markup) return read(instance.content[child.hole], declaration.per, place.keys) ?: ""
            return escapeText(read(instance.holes[child.hole], declaration.per, place.keys) ?: "")
        }
        val repeat =
            when (child) {
                is ManifestAnatomyNode -> child.repeat
                is ManifestAnatomyChoice -> child.repeat
                else -> null
            }
        if (repeat != null && repeat !in place.keys) {
            return keys(repeat).joinToString("") { key ->
                write(child, place.copy(address = "${place.address}[$key]", keys = place.keys + (repeat to key), group = repeat))
            }
        }
        if (child is ManifestAnatomyChoice) {
            val chosen = read(instance.choices[child.name], listOfNotNull(child.repeat), place.keys) ?: child.oneOf.keys.first()
            val node =
                child.oneOf[chosen]
                    ?: throw IllegalArgumentException("Anatomies.render: ${child.name} has no alternative $chosen, only ${child.oneOf.keys.joinToString(", ")}.")
            return element(node, place.copy(address = "${place.address}:$chosen", choice = child))
        }
        return element(child as ManifestAnatomyNode, place)
    }

    /** Whether an optional node is there. */
    private fun there(node: ManifestAnatomyNode): Boolean {
        if (!node.optional && !node.wrapper) return true
        val given = node.name?.let { instance.parts[it] }
        if (!(given ?: node.created)) return false
        val requires = node.requires ?: return true
        return find(requires, anatomy.root)?.let(::there) ?: false
    }

    /**
     * Whether the option an attribute follows is on: an option of the
     * anatomy's own builder function, or, as `legend.required`, what the
     * designer set on the named node, read for the item the attribute stands
     * in when that node repeats. Truthy is enough here: a value the option
     * does not have, as `"none"` for a marker, never gets this far, since the
     * builder function in Kotlin refuses it.
     */
    private fun on(option: String, place: Place): Boolean {
        val dot = option.indexOf('.')
        if (dot < 0) return truthy(options[option])
        val named = option.substring(0, dot)
        val settings = read(instance.settings[named], listOfNotNull(Anatomies.groupOf(anatomy, named)), place.keys) ?: emptyMap()
        return truthy(settings[option.substring(dot + 1)])
    }

    /** The node with the name, anywhere in the anatomy. */
    private fun find(name: String, child: ManifestAnatomyChild): ManifestAnatomyNode? =
        when (child) {
            is ManifestAnatomyHole -> null
            is ManifestAnatomyChoice -> child.oneOf.values.firstNotNullOfOrNull { find(name, it) }
            is ManifestAnatomyNode -> if (child.name == name) child else child.children.firstNotNullOfOrNull { find(name, it) }
        }

    private fun element(node: ManifestAnatomyNode, place: Place): String {
        fun children(inside: Place) =
            node.children.withIndex().joinToString("") { (i, c) -> write(c, inside.copy(address = "${place.address}/$i", choice = null)) }
        if (node.whenOption != null && !truthy(options[node.whenOption])) return ""
        if (!there(node)) return if (node.wrapper) children(place) else ""

        // The builder functions this node is the first to call. The designer's
        // settings come first, and the anatomy's fixed options win over them.
        val named = node.name ?: place.choice?.name
        val settings = named?.let { read(instance.settings[it], listOfNotNull(place.group), place.keys) } ?: emptyMap()
        val answers = LinkedHashMap(place.answers)
        for (source in node.from) {
            val name = source.substringBefore('.')
            val fixed = node.options[name]
            if (name in answers && fixed == null) continue
            // The anatomy's own builder function, unless the node calls it anew,
            // takes the instance's options and the bound ones.
            if (name == builder && fixed == null) {
                answers[name] = call(name, options)
                continue
            }
            val given = (fixed ?: emptyMap()).mapValues { (_, v) -> if (v is ManifestAnatomyHole) attribute(v.hole, place.keys) else v }
            val own = if (name == builder) options else emptyMap()
            answers[name] = call(name, own + settings + given)
        }

        // `null` is an attribute written bare. A builder function writes a flag
        // as the empty text, so that is bare; an empty value from a hole, the
        // anatomy or `annotate` is written as `=""`.
        val attributes = LinkedHashMap<String, String?>()
        for (source in node.from) {
            for ((attribute, value) in attributesOf(source, answers, place)) {
                val before = attributes[attribute]
                attributes[attribute] = if (value.isEmpty()) null else if (attribute == "class" && before != null) "$before $value" else value
            }
        }
        for ((attribute, value) in node.attributes) {
            if (value is ManifestAnatomyAttribute.Fixed) {
                attributes[attribute] = value.value
                continue
            }
            if (value is ManifestAnatomyAttribute.When) {
                if (on(value.option, place)) attributes[attribute] = null
                continue
            }
            val hole = value as ManifestAnatomyHole
            val declaration = declared(hole.hole)
            val given = attribute(hole.hole, place.keys)
            if (declaration.kind == ManifestHoleKind.FLAG) {
                if (given == "true") attributes[attribute] = hole.value
                continue
            }
            val values = declaration.values
            require(values == null || given == null || given in values) {
                "Anatomies.render: the hole ${hole.hole} can be ${values!!.joinToString(", ")}, not $given."
            }
            if (given == null) {
                require(declaration.optional) { "Anatomies.render: $builder needs a value for the hole ${hole.hole}." }
                continue
            }
            attributes[attribute] = given
        }
        // The tool's own attributes never replace the anatomy's: an id the
        // anatomy gives is the one aria-labelledby and the links point at. A
        // class is joined to the anatomy's, as classes from sources are.
        for ((given, value) in instance.annotate?.invoke(place.address) ?: emptyMap()) {
            val attribute = given.lowercase()
            val before = attributes[attribute]
            if (attribute == "class" && before != null) {
                attributes["class"] = "$before $value"
            } else if (attribute !in attributes) {
                attributes[attribute] = value
            }
        }

        val written = attributes.entries.joinToString("") { (attribute, value) -> if (value == null) " $attribute" else " $attribute=\"${escapeAttribute(value)}\"" }
        val asked = node.name?.let { instance.tags[it] }
        require(asked == null || asked in node.tags) { "Anatomies.render: ${node.name} can be ${node.tags.joinToString(", ")}, not $asked." }
        val tag = asked ?: node.tags.first()
        if (tag in Anatomies.VOID) return "<$tag$written>"
        return "<$tag$written>${children(place.copy(answers = answers))}</$tag>"
    }

    /**
     * The attributes one source gives: the whole answer of a builder
     * function, a set in it, the item's own when the set is a list, or a
     * class the function carries, read from [ManifestBuilder.classes].
     */
    @Suppress("UNCHECKED_CAST")
    private fun attributesOf(source: String, answers: Map<String, Map<String, Any?>>, place: Place): Map<String, String> {
        val name = source.substringBefore('.')
        val answer = answers.getValue(name)
        if ('.' !in source) return answer as Map<String, String>
        val field = source.substringAfter('.')
        val returns = manifest.builders.firstOrNull { it.name == name }?.returns
        if (field in answer) {
            val set = answer[field]
            if (set !is List<*>) return set as Map<String, String>? ?: emptyMap()
            // A list from the anatomy's own builder function has one set for each
            // key of the group its keys come from.
            val bound = anatomy.options.values.filterIsInstance<ManifestAnatomyOption.Repeat>().map { it.repeat }
            // The node's own group when its keys are bound, otherwise the one
            // bound group the node stands in.
            val group = place.group?.takeIf { it in bound } ?: bound.firstOrNull { it in place.keys }
            val at = if (group != null) keys(group).indexOf(place.keys[group]) else -1
            return set.getOrNull(at) as Map<String, String>? ?: emptyMap()
        }
        val constant = manifest.builders.firstOrNull { it.name == name }?.classes?.get(field)
        if (constant != null) return mapOf("class" to constant)
        // An optional set the answer leaves out gives nothing.
        if (returns is ManifestBuilderReturns.Group && field in returns.fields) return emptyMap()
        throw IllegalArgumentException("Anatomies.render: $source is neither a set nor a class.")
    }

    /** Calls a builder function in [Lt] by name. */
    @Suppress("UNCHECKED_CAST")
    private fun call(name: String, options: Map<String, Any?>): Map<String, Any?> =
        try {
            Dispatch.call(name, options) as Map<String, Any?>
        } catch (e: IllegalArgumentException) {
            throw e
        } catch (e: RuntimeException) {
            // A value of the wrong type, or one the option does not have.
            throw IllegalArgumentException("Anatomies.render: Lt.$name cannot take ${Json.write(options)}.", e)
        }

    /** As `!value` in JavaScript reads it the other way round. */
    private fun truthy(value: Any?): Boolean =
        when (value) {
            null, false, "" -> false
            is Number -> value.toDouble().let { it != 0.0 && !it.isNaN() }
            else -> true
        }

    /** Text: `&` and `<`. Attributes: `&` and `"`. Content is written as it is. */
    private fun escapeText(text: String) = text.replace("&", "&amp;").replace("<", "&lt;")

    private fun escapeAttribute(text: String) = text.replace("&", "&amp;").replace("\"", "&quot;")
}
