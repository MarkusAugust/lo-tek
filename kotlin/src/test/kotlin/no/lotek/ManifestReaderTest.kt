package no.lotek

import java.io.File
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertTrue

/**
 * That `Manifest` reads everything the manifest has, without losing anything
 * on the way, and that a manifest it does not understand gives an error that
 * says where.
 */
class ManifestReaderTest {
    private val text = File(System.getProperty("manifest")).readText()

    @Suppress("UNCHECKED_CAST")
    private val raw = Json.parse(text) as Map<String, Any?>

    @Suppress("UNCHECKED_CAST")
    private fun Any?.map() = this as Map<String, Any?>

    // The schema lies next to the manifest in the package, and is where the
    // shape of the manifest is written.
    @Suppress("UNCHECKED_CAST")
    private val schema = Json.parse(File(System.getProperty("manifest")).resolveSibling("manifest.schema.json").readText()) as Map<String, Any?>

    private fun definition(name: String) = schema["\$defs"].map()[name]?.map() ?: error("The schema has no definition $name. The definitions got their names after 0.45.0, so the test needs a package packed from the repository: bun --filter @lo-tek/interfaces pack, and ./gradlew test -Plotek.package=../interfaces.")

    private fun Map<String, Any?>.field(name: String) = this["properties"].map()[name]?.map() ?: error("The schema has no field $name there.")

    /** The fields the schema gives an object, over every alternative when it has several. */
    private fun fieldsOf(node: Map<String, Any?>): Set<String> =
        (node["properties"]?.map()?.keys ?: emptySet()) + ((node["oneOf"] as? List<*>)?.flatMap { fieldsOf(it.map()) } ?: emptyList())

    /*
     * The tests below compare the fields the reader knows. They would not see
     * a new field in the schema, so the fields named here must be exactly the
     * ones the schema gives the object in [of]: the schema and not the
     * manifest, since a field no component uses yet is in no manifest. Every
     * raw object must then have only these.
     */
    private fun known(obj: Any?, vararg keys: String, of: Map<String, Any?>, at: String) {
        assertEquals(fieldsOf(of), keys.toSet(), "$at: the schema's fields, and the ones this test compares.")
        val unknown = obj.map().keys - keys.toSet()
        assertTrue(unknown.isEmpty(), "$at has $unknown, which Manifest does not read.")
    }

    @Test
    fun `the package manifest is the one in the jar`() {
        known(raw, "\$schema", "schemaVersion", "version", "textLanguage", "rulebooks", "elements", "classes", "attributes", "builders", "tokens", of = schema, at = "the manifest")
        assertEquals(Manifest.parse(text), Lotek.manifest)
        assertEquals(raw["version"], Lotek.manifest.version)
        assertEquals(raw["textLanguage"], Lotek.manifest.textLanguage)
    }

    @Test
    fun `every attribute any element can have keeps its fields, in order`() {
        val attributes = raw["attributes"].map()
        assertEquals(attributes.keys.toList(), Lotek.manifest.attributes.keys.toList())
        assertTrue("data-surface" in attributes)
        for ((name, a) in attributes) {
            known(a, "description", "values", "link", of = definition("globalAttribute"), at = name)
            val read = Lotek.manifest.attributes.getValue(name)
            assertEquals(a, mapOf("description" to read.description, "values" to read.values, "link" to read.link), name)
        }
    }

    @Test
    fun `every class keeps its fields and attributes, in order`() {
        val classes = raw["classes"].map()
        assertEquals(classes.keys.toList(), Lotek.manifest.classes.keys.toList())
        var attributes = 0
        var parts = 0
        var partOf = 0
        var named = 0
        var texts = 0
        var tags = 0
        var partAttributes = 0
        var removed = 0
        for ((name, c) in classes) {
            val read = Lotek.manifest.classes.getValue(name)
            val expected = c.map()
            known(c, "component", "title", "description", "link", "content", "partOf", "parts", "name", "texts", "tags", "attributes", "removed", of = definition("manifestClass"), at = name)
            assertEquals(
                expected["tags"] ?: emptyList<Any?>(),
                read.tags.map { t ->
                    buildMap {
                        put("tag", t.tag)
                        if (t.attributes.isNotEmpty()) put("attributes", t.attributes)
                        if (t.requires.isNotEmpty()) put("requires", t.requires)
                    }
                },
                "$name tags",
            )
            tags += read.tags.size
            (expected["tags"] as? List<*>)?.forEach { known(it, "tag", "attributes", "requires", of = definition("tag"), at = "$name tags") }
            assertEquals(nameJson(read.named), expected["name"], "$name name")
            assertEquals(
                expected["texts"] ?: emptyList<Any?>(),
                read.texts.map { t ->
                    buildMap {
                        put("variable", t.variable)
                        put("text", t.text)
                        put("attribute", t.attribute)
                        t.value?.let { put("value", it) }
                        if (t.unless.isNotEmpty()) put("unless", t.unless)
                        if (t.siblingsBefore) put("siblingsBefore", true)
                    }
                },
                "$name texts",
            )
            if (read.named != null) named += 1
            texts += read.texts.size
            assertEquals(name, read.name)
            assertEquals(listOf(expected["component"], expected["title"], expected["description"], expected["link"]), listOf(read.component, read.title, read.description, read.link), name)
            assertEquals(expected["content"], read.content?.name?.lowercase(), name)
            assertEquals(expected["partOf"], read.partOf, name)
            if (read.partOf != null) partOf += 1
            val rawParts = expected["parts"]?.map() ?: emptyMap()
            assertEquals(rawParts.keys.toList(), read.parts.keys.toList(), name)
            for ((part, p) in rawParts) {
                val r = read.parts.getValue(part)
                val pm = p.map()
                known(p, "selector", "description", "content", "multiple", "unique", "optional", "stableId", "name", "attributes", of = definition("part"), at = "$name $part")
                partAttributes += attributesMatch(pm["attributes"]?.map() ?: emptyMap(), r.attributes, "$name $part")
                assertEquals(nameJson(r.named), pm["name"], "$name $part name")
                assertEquals(listOf(pm["selector"], pm["description"], pm["content"], pm["multiple"] == true, pm["unique"] == true, pm["optional"] == true, pm["stableId"] == true), listOf(r.selector, r.description, r.content.name.lowercase(), r.multiple, r.unique, r.optional, r.stableId), "$name $part")
                parts += 1
            }
            attributes += attributesMatch(expected["attributes"].map(), read.attributes, name)
            assertEquals(expected["removed"] ?: emptyMap<String, String>(), read.removed, "$name removed")
            removed += read.removed.size
        }
        assertTrue(attributes > 0, "No class had attributes, so the comparison said nothing.")
        assertTrue(parts > 0 && partOf > 0, "Found $parts parts and $partOf classes with partOf, so the comparison said nothing.")
        assertTrue(named > 0 && texts > 0, "Found $named classes with name and $texts texts, so those branches in the reader are untested.")
        assertTrue(tags > 0, "No class had tags, so the reader of them is untested.")
        assertTrue(partAttributes > 0 && removed > 0, "Found $partAttributes attributes on parts and $removed removed attributes, so those branches in the reader are untested.")
    }

    /** Compares the attributes of a class or a part with the raw JSON, and gives how many there were. */
    private fun attributesMatch(raw: Map<String, Any?>, read: Map<String, ManifestClassAttribute>, at: String): Int {
        assertEquals(raw.keys.toList(), read.keys.toList(), at)
        for ((attr, a) in raw) {
            val r = read.getValue(attr)
            val e = a.map()
            known(a, "values", "default", "flag", "description", of = definition("manifestClassAttribute"), at = "$at $attr")
            assertEquals(e["values"] ?: emptyList<String>(), r.values, "$at $attr")
            assertEquals(e["default"], r.default, "$at $attr")
            assertEquals(e["flag"] == true, r.flag, "$at $attr")
            assertEquals(e["description"], r.description, "$at $attr")
        }
        return raw.size
    }

    @Test
    fun `every element keeps its attributes, parts and events`() {
        val elements = raw["elements"].map()
        assertEquals(elements.keys.toList(), Lotek.manifest.elements.keys.toList())
        var parts = 0
        var events = 0
        var stable = 0
        var removed = 0
        var generatedIds = 0
        var elementTexts = 0
        var partNames = 0
        for ((tag, el) in elements) {
            val read = Lotek.manifest.elements.getValue(tag)
            val e = el.map()
            known(el, "link", "description", "attributes", "parts", "events", "removed", "generatedIds", "name", "texts", of = definition("element"), at = tag)
            assertEquals(nameJson(read.named), e["name"], "$tag name")
            assertEquals(
                e["texts"] ?: emptyMap<String, Any?>(),
                read.texts.mapValues { (_, t) -> mapOf("text" to t.text, "replacedBy" to t.replacedBy) },
                "$tag texts",
            )
            elementTexts += read.texts.size
            assertEquals(tag, read.tag)
            assertEquals(e["link"], read.link)
            assertEquals(e["description"], read.description)
            assertEquals(e["removed"] ?: emptyMap<String, String>(), read.removed, "$tag removed")
            assertEquals(e["generatedIds"] ?: emptyList<String>(), read.generatedIds, "$tag generatedIds")
            generatedIds += read.generatedIds.size
            removed += read.removed.size
            for ((name, a) in e["attributes"].map()) {
                known(a, "type", "values", "description", of = definition("attribute"), at = "$tag $name")
                val r = read.attributes.getValue(name)
                assertEquals(a.map()["type"], r.type.name.lowercase(), "$tag $name")
                assertEquals(a.map()["values"] ?: emptyList<String>(), r.values, "$tag $name")
                assertEquals(a.map()["description"], r.description, "$tag $name")
            }
            assertEquals(e["attributes"].map().keys.toList(), read.attributes.keys.toList(), tag)
            val rawParts = e["parts"]?.map() ?: emptyMap()
            assertEquals(rawParts.keys.toList(), read.parts.keys.toList(), tag)
            for ((name, p) in rawParts) {
                val r = read.parts.getValue(name)
                val pm = p.map()
                known(p, "selector", "description", "content", "multiple", "unique", "optional", "stableId", "name", "attributes", of = definition("part"), at = "$tag $name")
                assertEquals(nameJson(r.named), pm["name"], "$tag $name name")
                if (r.named != null) partNames += 1
                assertEquals(listOf(pm["selector"], pm["description"], pm["content"], pm["multiple"] == true, pm["unique"] == true, pm["optional"] == true, pm["stableId"] == true), listOf(r.selector, r.description, r.content.name.lowercase(), r.multiple, r.unique, r.optional, r.stableId), "$tag $name")
                if (r.stableId) stable += 1
                parts += 1
            }
            val rawEvents = e["events"]?.map() ?: emptyMap()
            assertEquals(rawEvents.keys.toList(), read.events.keys.toList(), tag)
            for ((name, ev) in rawEvents) {
                known(ev, "detail", of = definition("elementEvent"), at = "$tag $name")
                assertEquals(ev.map()["detail"] ?: emptyMap<String, String>(), read.events.getValue(name).detail, "$tag $name")
                events += 1
            }
        }
        assertTrue(parts > 0 && events > 0, "Found $parts parts and $events events, so the comparison said nothing.")
        assertTrue(stable > 0 && removed > 0, "Found $stable parts with stableId and $removed removed attributes, so those branches in the reader are untested.")
        assertTrue(generatedIds > 0, "Found no element that creates an id, so that branch in the reader is untested.")
        assertTrue(elementTexts > 0 && partNames > 0, "Found $elementTexts texts and $partNames parts with name, so those branches in the reader are untested.")
    }

    /** A name as the raw JSON writes it, with each field only when it is there. */
    private fun nameJson(n: ManifestName?): Map<String, Any?>? =
        n?.let {
            buildMap {
                it.after?.let { a -> put("after", a) }
                if (it.id) put("id", true)
                if (it.component) put("component", true)
            }
        }

    /** The shape of a result as the raw JSON writes it, with `optional` only when it is there. */
    private fun returnsJson(r: ManifestBuilderReturns): Map<String, Any?> =
        buildMap {
            when (r) {
                is ManifestBuilderReturns.Attributes -> put("kind", "attributes")
                is ManifestBuilderReturns.Text -> put("kind", "text")
                is ManifestBuilderReturns.Values -> {
                    put("kind", "values")
                    put("values", r.values)
                }
                is ManifestBuilderReturns.ListOf -> {
                    put("kind", "list")
                    put("of", returnsJson(r.of))
                }
                is ManifestBuilderReturns.Group -> {
                    put("kind", "group")
                    put("fields", r.fields.mapValues { (_, f) -> returnsJson(f) })
                }
            }
            if (r.optional) put("optional", true)
        }

    private fun typeJson(t: ManifestBuilderOptionType): Map<String, Any?> =
        when (t) {
            is ManifestBuilderOptionType.Values -> mapOf("kind" to "values", "values" to t.values)
            ManifestBuilderOptionType.Flag -> mapOf("kind" to "flag")
            ManifestBuilderOptionType.Text -> mapOf("kind" to "text")
            ManifestBuilderOptionType.Number -> mapOf("kind" to "number")
            ManifestBuilderOptionType.TextList -> mapOf("kind" to "textList")
        }

    /** The anatomy written back as the manifest's JSON, so a field the reader drops is missing from it. */
    private fun anatomyJson(a: ManifestAnatomy): Map<String, Any?> =
        buildMap {
            put(
                "holes",
                a.holes.mapValues { (_, h) ->
                    buildMap {
                        put("description", h.description)
                        h.content?.let { put("content", it.name.lowercase()) }
                        h.kind?.let { put("kind", it.name.lowercase()) }
                        if (h.per.isNotEmpty()) put("per", h.per)
                        if (h.optional) put("optional", true)
                        h.example?.let { put("example", it) }
                        h.values?.let { put("values", it) }
                        if (h.forbids.isNotEmpty()) put("forbids", h.forbids.map { mapOf("tags" to it.tags, "why" to it.why) })
                        h.only?.let { put("only", mapOf("builders" to it.builders, "why" to it.why)) }
                    }
                },
            )
            if (a.options.isNotEmpty()) {
                put(
                    "options",
                    a.options.mapValues { (_, o) ->
                        when (o) {
                            is ManifestAnatomyOption.Hole -> mapOf("hole" to o.hole)
                            is ManifestAnatomyOption.Repeat -> mapOf("repeat" to o.repeat)
                            is ManifestAnatomyOption.Count -> mapOf("count" to o.count)
                            is ManifestAnatomyOption.Tool -> mapOf("tool" to o.tool)
                            is ManifestAnatomyOption.Choice -> mapOf("choice" to o.choice, "alternative" to o.alternative)
                        }
                    },
                )
            }
            if (a.repeats.isNotEmpty()) put("repeats", a.repeats.mapValues { (_, r) -> mapOf("min" to r.min.toDouble(), "description" to r.description) })
            put("nodes", listOf(childJson(a.root)))
            a.page?.let { put("page", it) }
        }

    private fun childJson(c: ManifestAnatomyChild): Map<String, Any?> =
        when (c) {
            is ManifestAnatomyHole -> holeJson(c)
            is ManifestAnatomyChoice ->
                buildMap {
                    put("name", c.name)
                    put("description", c.description)
                    put("oneOf", c.oneOf.mapValues { (_, n) -> childJson(n) })
                    c.repeat?.let { put("repeat", it) }
                }
            is ManifestAnatomyNode ->
                buildMap {
                    put("tag", c.tags.singleOrNull() ?: c.tags)
                    if (c.from.isNotEmpty()) put("from", c.from)
                    if (c.attributes.isNotEmpty()) {
                        put(
                            "attributes",
                            c.attributes.mapValues { (_, v) ->
                                when (v) {
                                    is ManifestAnatomyAttribute.Fixed -> v.value
                                    is ManifestAnatomyAttribute.When -> mapOf("when" to v.option)
                                    is ManifestAnatomyHole -> holeJson(v)
                                }
                            },
                        )
                    }
                    if (c.children.isNotEmpty()) put("children", c.children.map(::childJson))
                    if (c.options.isNotEmpty()) put("options", c.options.mapValues { (_, o) -> o.mapValues { (_, v) -> if (v is ManifestAnatomyHole) holeJson(v) else v } })
                    if (c.settings.isNotEmpty()) put("settings", c.settings)
                    c.name?.let { put("name", it) }
                    c.description?.let { put("description", it) }
                    if (c.optional) put("optional", true)
                    if (c.wrapper) put("wrapper", true)
                    if (c.created) put("created", true)
                    c.requires?.let { put("requires", it) }
                    c.whenOption?.let { put("when", it) }
                    c.repeat?.let { put("repeat", it) }
                }
        }

    private fun holeJson(h: ManifestAnatomyHole): Map<String, Any?> = buildMap {
        put("hole", h.hole)
        h.value?.let { put("value", it) }
    }

    @Test
    fun `every builder keeps its options and the shape of its answer, in order`() {
        val builders = raw["builders"] as List<*>
        assertEquals(builders.map { it.map()["name"] }, Lotek.manifest.builders.map { it.name })
        var options = 0
        val kinds = mutableSetOf<String>()
        val shapes = mutableSetOf<String>()
        fun shapesIn(r: Any?) {
            val m = r.map()
            known(r, "kind", "values", "of", "fields", "optional", of = definition("builderReturns"), at = "returns")
            shapes += m["kind"] as String
            m["of"]?.let { shapesIn(it) }
            m["fields"]?.map()?.values?.forEach { shapesIn(it) }
        }
        var withClasses = 0
        var withParts = 0
        var described = 0
        var defaults = 0
        var anatomies = 0
        val stable = mutableListOf<String>()
        for ((i, b) in builders.withIndex()) {
            val expected = b.map()
            val read = Lotek.manifest.builders[i]
            known(b, "name", "description", "example", "docs", "parts", "options", "returns", "table", "classes", "anatomy", of = definition("builder"), at = read.name)
            assertEquals(b.map()["anatomy"], read.anatomy?.let(::anatomyJson), "${read.name} anatomy")
            if (read.anatomy != null) anatomies += 1
            assertEquals(expected["classes"] ?: emptyMap<String, String>(), read.classes, "${read.name} classes")
            assertEquals(listOf(expected["description"], expected["example"], expected["docs"]), listOf(read.description, read.example, read.docs), "${read.name} documentation")
            assertEquals(
                expected["parts"] ?: emptyMap<String, Any?>(),
                read.parts.mapValues { (_, p) -> mapOf("element" to p.element, "part" to p.part) },
                "${read.name} parts",
            )
            if (read.parts.isNotEmpty()) withParts += 1
            if (read.description != null) described += 1
            if (read.classes.isNotEmpty()) withClasses += 1
            val rawOptions = expected["options"] as List<*>
            assertEquals(rawOptions.size, read.options.size, read.name)
            for ((j, o) in rawOptions.withIndex()) {
                val e = o.map()
                val r = read.options[j]
                known(o, "name", "required", "type", "description", "default", "stableId", of = definition("builder").field("options")["items"].map(), at = "${read.name} ${e["name"]}")
                known(e["type"], "kind", "values", of = definition("builderOptionType"), at = "${read.name} ${e["name"]} type")
                assertEquals(listOf(e["name"], e["required"], e["type"], e["description"], e["default"]), listOf(r.name, r.required, typeJson(r.type), r.description, r.default), "${read.name} ${e["name"]}")
                // Only `true` is written, and an option that does not say it is not an id.
                assertEquals(e["stableId"] ?: false, r.stableId, "${read.name} ${e["name"]} stableId")
                if (r.stableId) stable += "${read.name}.${r.name}"
                if (r.default != null) defaults += 1
                kinds += e["type"].map()["kind"] as String
                options += 1
            }
            shapesIn(expected["returns"])
            assertEquals(expected["returns"], returnsJson(read.returns), "${read.name} returns")
            // The maps have the manifest's order, and `Map.equals` above does not see it.
            val group = expected["returns"].map()["fields"]?.map()
            if (group != null) assertEquals(group.keys.toList(), (read.returns as ManifestBuilderReturns.Group).fields.keys.toList(), "${read.name} the order of the fields")
        }
        assertTrue(options > 0, "No builder function had options, so the comparison said nothing.")
        assertTrue(anatomies > 30, "Only $anatomies builder functions had an anatomy, so the comparison said little.")
        assertTrue(withClasses > 0, "No builder function had classes for its parts, so that branch of the reader is untested.")
        assertTrue(withParts > 0, "No builder function had parts, so that branch of the reader is untested.")
        assertEquals(builders.size, described, "every builder function has a description in the manifest")
        assertTrue(defaults > 0, "No option had a default, so that branch of the reader is untested.")
        assertEquals(
            listOf(
                "dialog.titleId", "errorSummary.id", "errorSummary.titleId", "field.errorId", "field.helpId", "field.id", "field.warningId", "navigation.id", "popover.id",
                "sessionTimeout.descriptionId", "sessionTimeout.titleId", "suggestion.errorId", "suggestion.helpId", "suggestion.id", "suggestion.keys", "suggestion.warningId", "tabs.id", "tabs.keys", "term.id",
            ),
            stable.sorted(),
            "the options that are an id which must be the same on every render",
        )
        assertEquals(setOf("values", "flag", "text", "number", "textList"), kinds, "every option type must be in the manifest, otherwise a branch in the reader is untested")
        // No builder function returns plain text today, so that branch is tested below, with a rewritten manifest.
        assertTrue(shapes.containsAll(setOf("attributes", "values", "list", "group")), "the shapes in the manifest were $shapes, so a branch in the reader is untested")
        val asText = Manifest.parse(text.replaceFirst("\"returns\": {\n        \"kind\": \"attributes\"", "\"returns\": {\n        \"kind\": \"text\""))
        assertEquals(ManifestBuilderReturns.Text(), asText.builders.first().returns)
        // Nor is there an optional field in a group today; `host` in the first group is made optional.
        val withOptional = Manifest.parse(text.replaceFirst("\"host\": {\n            \"kind\": \"attributes\"", "\"host\": {\n            \"kind\": \"attributes\", \"optional\": true"))
        val group = withOptional.builders.first { it.returns is ManifestBuilderReturns.Group }.returns as ManifestBuilderReturns.Group
        assertEquals(ManifestBuilderReturns.Attributes(optional = true), group.fields.getValue("host"))
        // Every option has a description today, so an option without one is tested by removing the first.
        // The description is last in the option, so the comma before it must go too, or the JSON becomes invalid.
        // The same sentence is on the class attribute further up, so the replacement is made from the first option onwards.
        // The function itself has a description before its options, so the search starts at the first option.
        val buildersAt = text.indexOf("\"options\"", text.indexOf("\"builders\""))
        val firstDescription = Regex(",\\n\\s*\"description\": \"(?:[^\"\\\\]|\\\\.)*\"").find(text, buildersAt)!!
        val withoutDescription = Manifest.parse(text.substring(0, buildersAt) + text.substring(buildersAt).replaceFirst(firstDescription.value, ""))
        assertEquals(null, withoutDescription.builders.first().options.first().description)
        assertTrue(Lotek.manifest.builders.first().options.first().description != null, "the rewrite must have removed a description that exists")
    }

    @Test
    fun `the tokens keep every scale, axis and component variable`() {
        val tokens = raw["tokens"].map()
        val read = Lotek.manifest.tokens!!
        known(tokens, "spacing", "breakpoints", "containers", "colors", "components", of = definition("manifestTokens"), at = "tokens")
        assertEquals(tokens["spacing"], read.spacing)
        assertEquals(tokens["breakpoints"], read.breakpoints)
        assertEquals(tokens["containers"], read.containers)
        val colors = tokens["colors"].map()
        known(colors, "families", "roles", "layers", "tokens", of = definition("manifestTokens").field("colors"), at = "tokens.colors")
        assertEquals(colors["families"], read.colors.families)
        assertEquals(colors["roles"], read.colors.roles)
        assertEquals(colors["layers"], read.colors.layers)
        assertEquals(colors["tokens"], read.colors.tokens)
        val components = tokens["components"].map()
        assertEquals(components.keys.toList(), read.components.keys.toList())
        var variables = 0
        for ((component, v) in components) {
            assertEquals(v, read.components.getValue(component), component)
            variables += v.map().size
        }
        assertTrue(
            read.spacing.size > 0 && read.breakpoints.size > 0 && read.containers.size > 0 && read.colors.families.size > 0 && read.colors.roles.size > 0 && read.colors.tokens.size > 0 && variables > 0,
            "One of the lists was empty, so the comparison said nothing.",
        )
        assertEquals("768px", read.breakpoints["md"])
        assertEquals("var(--lt-spacing-2) var(--lt-spacing-4)", read.components.getValue("button").getValue("--lt-button-padding"))
        assertTrue("text-subtle" in read.colors.roles && "--lt-color-accent-surface" in read.colors.tokens)
    }

    @Test
    fun `known entries read as expected`() {
        val tabs = Lotek.manifest.elements.getValue("lt-tabs")
        assertEquals(listOf("list", "tab", "panel"), tabs.parts.keys.toList())
        assertTrue(tabs.parts.getValue("tab").multiple)
        assertEquals(ManifestPartContent.TEXT, tabs.parts.getValue("tab").content)
        val field = Lotek.manifest.elements.getValue("lt-field")
        assertTrue(field.parts.getValue("control").unique && !field.parts.getValue("label").unique)
        assertEquals(ManifestAttributeType.FLAG, tabs.attributes.getValue("server-controlled").type)
        assertEquals(mapOf("index" to "number"), tabs.events.getValue("tab-select").detail)

        val variant = Lotek.manifest.classes.getValue("lt-button").attributes.getValue("data-variant")
        assertContains(variant.values, "secondary")
        assertEquals("primary", variant.default)
        assertTrue(Lotek.manifest.classes.values.any { c -> c.attributes.values.any { it.flag && it.values.isEmpty() } })

        val button = Lotek.manifest.builders.single { it.name == "button" }
        val variantOption = button.options.single { it.name == "variant" }
        assertEquals(false, variantOption.required)
        assertTrue(variantOption.type is ManifestBuilderOptionType.Values && "secondary" in variantOption.type.values)
        assertEquals(ManifestBuilderReturns.Attributes(), button.returns)
        val dialog = Lotek.manifest.builders.single { it.name == "dialog" }
        assertTrue(dialog.options.single { it.name == "titleId" }.required)
        assertTrue(dialog.returns is ManifestBuilderReturns.Group && "host" in dialog.returns.fields)

        val table = Lotek.manifest.classes.getValue("lt-table")
        assertEquals(ManifestPartContent.PARTS, table.content)
        assertEquals(listOf("caption", "head", "body", "foot", "cell", "select", "opener", "content", "sort"), table.parts.keys.toList())
        assertTrue(table.parts.getValue("caption").optional)
        assertEquals("lt-table", Lotek.manifest.classes.getValue("lt-table__sort").partOf)
        assertEquals(ManifestPartContent.TEXT, Lotek.manifest.classes.getValue("lt-button").content)
    }

    @Test
    fun `which dependency and which other name points to which rulebook, in the manifest's order`() {
        val expected = raw["rulebooks"].map()
        val read = Lotek.manifest.rulebooks
        assertEquals(
            expected["dependencies"],
            read.dependencies.map { mapOf("dependency" to it.dependency, "rulebook" to it.rulebook) },
        )
        assertEquals("astro", read.dependencies.first().dependency)
        assertEquals(expected["aliases"], read.aliases)
        assertEquals(expected["aliases"].map().keys.toList(), read.aliases.keys.toList(), "the order of the other names")
        assertEquals("bundles", read.aliases["vue"])
    }

    @Test
    fun `a manifest of schemaVersion 1 points to no rulebook and has no option that is a stable id`() {
        @Suppress("UNCHECKED_CAST")
        val old = (Json.parse(ofVersion(1)) as Map<String, Any?>).toMutableMap()
        old.remove("rulebooks")
        old["builders"] = (old["builders"] as List<Map<String, Any?>>).map { b ->
            b + ("options" to (b["options"] as List<Map<String, Any?>>).map { it - "stableId" })
        }
        val read = Manifest.parse(Json.write(old))
        assertEquals(emptyList(), read.rulebooks.dependencies)
        assertEquals(emptyMap(), read.rulebooks.aliases)
        assertTrue(read.builders.flatMap { it.options }.none { it.stableId })
        assertEquals(Lotek.manifest.builders.map { it.name }, read.builders.map { it.name })
    }

    @Test
    fun `a manifest from before 0_34 is read without tokens and contents`() {
        // What a manifest from 0.33.0 looks like: the same schemaVersion,
        // without tokens and without content and parts on the classes.
        // IntelliJ reads the project's own manifest, and it can be from an
        // older package.
        @Suppress("UNCHECKED_CAST")
        val old = (Json.parse(text) as Map<String, Any?>).toMutableMap()
        old.remove("tokens")
        old["classes"] = (old["classes"] as Map<String, Any?>).mapValues { (_, c) ->
            (c as Map<String, Any?>) - setOf("content", "parts", "partOf")
        }
        val read = Manifest.parse(Json.write(old))
        assertEquals(null, read.tokens)
        assertEquals(null, read.classes.getValue("lt-button").content)
        assertEquals(Lotek.manifest.classes.keys, read.classes.keys)
    }

    @Test
    fun `a project manifest is read as well`() {
        val takenOver = Manifest.parse(text.replace("\"lt-card\": {", "\"lt-kort\": {"))
        assertTrue("lt-kort" in takenOver.classes && "lt-card" !in takenOver.classes)
    }

    /** The package's manifest, saying it has another schemaVersion. */
    private fun ofVersion(version: Int): String {
        val written = Regex("\"schemaVersion\": \\d+")
        assertEquals(1, written.findAll(text).count(), "schemaVersion is written once in the manifest")
        return text.replace(written, "\"schemaVersion\": $version")
    }

    @Test
    fun `the package's manifest has schemaVersion 2`() {
        assertEquals(2.0, raw["schemaVersion"])
    }

    @Test
    fun `a manifest of schemaVersion 1 and one of 2 are read alike`() {
        // An application may hold a manifest an older LO-TEK wrote.
        val one = Manifest.parse(ofVersion(1))
        val two = Manifest.parse(ofVersion(2))
        assertEquals(one.classes.keys, two.classes.keys)
        assertEquals(one.elements.keys, two.elements.keys)
        assertTrue("lt-button" in two.classes)
    }

    @Test
    fun `a manifest it cannot read says where`() {
        fun error(json: String) = assertFailsWith<IllegalArgumentException> { Manifest.parse(json) }.message!!

        // The version it got, and both this reader understands.
        for (version in listOf(0, 3)) {
            val refused = error(ofVersion(version))
            assertContains(refused, "schemaVersion $version")
            val rest = refused.replace("schemaVersion $version", "")
            assertTrue(Regex("\\b1\\b").containsMatchIn(rest) && Regex("\\b2\\b").containsMatchIn(rest), refused)
        }
        assertContains(
            error(text.replaceFirst("\"link\": \"https://lo-tek.sobernetics.no/components/tabs/\"", "\"link\": 3")),
            "elements.lt-tabs.link",
        )
        assertContains(error(text.replaceFirst("\"content\": \"text\"", "\"content\": \"tekst\"")), "\"tekst\"")
        assertContains(error("""{"schemaVersion": 1, "version": "0", "elements": {}, "classes": []}"""), "classes should have been an object")
        // Without tokens the manifest is from before 0.34 and is read; with the wrong shape it throws.
        assertContains(error("""{"schemaVersion": 1, "version": "0", "elements": {}, "classes": {}, "builders": [], "tokens": 3}"""), "tokens should have been an object")
        // The kind of a hole in an anatomy.
        assertContains(error(text.replaceFirst("\"kind\": \"id\"", "\"kind\": \"identity\"")), "\"identity\"")
        // A child that is neither a node, a hole nor a choice.
        assertContains(error(text.replaceFirst(Regex("(\"children\": \\[\\s*\\{\\s*)\"hole\": "), "$1\"pit\": ")), "a node, a hole or a choice")
        // The type of an option; the first "kind": "flag" in the file can be
        // a hole in an anatomy, which has kinds of its own.
        assertContains(
            error(text.replaceFirst(Regex("(\"type\": \\{\\s*\"kind\": \")flag\""), "$1flagg\"")),
            "\"flagg\"",
        )
    }
}
