package no.lotek

/*
 * The builder functions whose options interact, so they cannot be written as
 * a table in the manifest. The rest are generated from the manifest
 * (`Lt.kt`), and so is the public member for each of these: `Lt.field` calls
 * `Handwritten.field` with the options by name, and carries the
 * documentation from the manifest. All are tested against the results from
 * TypeScript in `ContractTest`, so they cannot drift apart.
 */

/** The id must be given. TypeScript makes a random one, but that gives different markup on every run. */
private fun requireId(builder: String, id: String): String {
    require(id.isNotBlank()) {
        "Lt.$builder: id cannot be empty. Make it from a key in the data, never from the loop index or a counter, " +
            "so it is unique on the page and the same on every render."
    }
    return id
}

/**
 * The ids a builder function writes, checked as `checkedIds` in TypeScript,
 * in the order of its options: one with whitespace as JavaScript counts it
 * throws, with the name of the option. HTML splits an id list only on ASCII
 * whitespace, but Chromium splits on most of the rest too, and
 * `joinDescribedBy` splits on all of it. `aria-describedby`, `aria-labelledby`
 * and `aria-controls` split on whitespace, so `id = "a b"` wrote
 * `aria-describedby="a b-help"`, which names "a" and "b-help". One that is
 * empty or only whitespace is not refused here, as in TypeScript. The builder
 * functions generated from a table call it too, for every option the
 * manifest marks `stableId`.
 */
internal fun requireIds(builder: String, vararg ids: Pair<String, String?>) {
    for ((option, id) in ids) {
        if (id == null || id.all(::isJsWhitespace)) continue
        require(id.none(::isJsWhitespace)) {
            "Lt.$builder: the $option \"$id\" contains whitespace. An id cannot contain whitespace, " +
                "and an attribute that lists ids, such as aria-describedby, reads it as several."
        }
    }
}

/**
 * The keys a builder function makes ids from, checked as in TypeScript: an
 * empty key, one with whitespace as JavaScript counts it, or two equal keys
 * throw.
 */
private fun requireKeys(builder: String, keys: List<String>): List<String> {
    val seen = HashSet<String>()
    for (key in keys) {
        require(key.isNotEmpty()) {
            "Lt.$builder: a key in keys is empty. The keys become ids, and each must be a fixed value from the data."
        }
        require(key.none(::isJsWhitespace)) {
            "Lt.$builder: the key \"$key\" contains whitespace. The keys become ids, and an id cannot contain whitespace."
        }
        require(seen.add(key)) {
            "Lt.$builder: the key \"$key\" appears twice in keys. The keys become ids, and two equal ids point to the same element."
        }
    }
    return keys
}

/** The label for `lt.label` and `lt.legend`: `optional` applies only without `required`. */
private fun marked(
    className: String,
    required: RequiredMarker?,
    optional: Boolean?,
    disabled: Boolean?,
): LinkedHashMap<String, String> {
    val a = linkedMapOf("class" to className)
    if (required != null) a["data-required"] = required.value
    if (optional == true && required == null) a["data-optional"] = ""
    if (disabled == true) a["aria-disabled"] = "true"
    return a
}

/** The ids in `aria-describedby`, split on whitespace as JavaScript splits them, without empty ones and duplicates. */
private fun joinDescribedBy(ids: List<String?>): String? {
    val unique = LinkedHashSet<String>()
    for (id in ids) {
        if (id.isNullOrEmpty()) continue
        for (part in splitJsWhitespace(id)) if (part.isNotEmpty()) unique.add(part)
    }
    return if (unique.isEmpty()) null else unique.joinToString(" ")
}

/** The same as `text.split(/\s+/)` in JavaScript, with JavaScript's definition of whitespace. */
private fun splitJsWhitespace(text: String): List<String> {
    val out = ArrayList<String>()
    val current = StringBuilder()
    var inSpace = false
    for (c in text) {
        if (isJsWhitespace(c)) {
            if (!inSpace) out.add(current.toString().also { current.setLength(0) })
            inSpace = true
        } else {
            inSpace = false
            current.append(c)
        }
    }
    out.add(current.toString())
    return out
}

private fun isJsWhitespace(c: Char): Boolean =
    c == '\t' || c == '\n' || c == '\u000B' || c == '\u000C' || c == '\r' || c == ' ' ||
        c == ' ' || c == ' ' || c in ' '..' ' || c == ' ' ||
        c == ' ' || c == ' ' || c == ' ' || c == '　' || c == '﻿'

internal object Handwritten {
    /** `Lt.label`. The public member and its documentation are generated in `Lt.kt` from the manifest. */
    fun label(
        required: RequiredMarker? = null,
        optional: Boolean? = null,
        disabled: Boolean? = null,
    ): Attributes = Attributes(marked("lt-label", required, optional, disabled))

    /** `Lt.legend`. The public member and its documentation are generated in `Lt.kt` from the manifest. */
    fun legend(
        required: RequiredMarker? = null,
        optional: Boolean? = null,
        disabled: Boolean? = null,
    ): Attributes = Attributes(marked("lt-legend", required, optional, disabled))

    /** `Lt.errorSummary`. The public member and its documentation are generated in `Lt.kt` from the manifest. */
    fun errorSummary(
        count: Number? = null,
        id: String? = null,
        titleId: String? = null,
    ): ErrorSummaryParts {
        val titleId = titleId?.takeUnless { it.all(::isJsWhitespace) }
            ?: id?.takeUnless { it.all(::isJsWhitespace) }?.let { "$it-title" }
        // The box's own id first, since the heading's is made from it.
        requireIds("errorSummary", "id" to id, "titleId" to titleId)
        val host = linkedMapOf("class" to "lt-error-summary", "role" to "alert", "tabindex" to "-1")
        if (id != null) host["id"] = id
        if ((count?.toDouble() ?: 0.0) == 0.0) host["hidden"] = ""
        if (titleId != null) host["aria-labelledby"] = titleId
        val title = linkedMapOf("class" to "lt-error-summary__title")
        if (titleId != null) title["id"] = titleId
        return ErrorSummaryParts(host = Attributes(host), title = Attributes(title))
    }

    /** `Lt.field`. The public member and its documentation are generated in `Lt.kt` from the manifest. */
    fun field(
        id: String,
        help: Boolean? = null,
        error: Boolean? = null,
        warning: Boolean? = null,
        helpId: String? = null,
        errorId: String? = null,
        warningId: String? = null,
        required: RequiredMarker? = null,
        optional: Boolean? = null,
        invalid: Boolean? = null,
        disabled: Boolean? = null,
        describedBy: List<String>? = null,
    ): FieldParts = computeField("field", id, help, error, warning, helpId, errorId, warningId, required, optional, invalid, disabled, describedBy)

    private fun computeField(
        builder: String,
        givenId: String,
        help: Boolean?,
        error: Boolean?,
        warning: Boolean?,
        givenHelpId: String?,
        givenErrorId: String?,
        givenWarningId: String?,
        required: RequiredMarker?,
        optional: Boolean?,
        invalid: Boolean?,
        disabled: Boolean?,
        describedBy: List<String>?,
    ): FieldParts {
        val id = requireId(builder, givenId)
        requireIds(builder, "id" to id, "helpId" to givenHelpId, "errorId" to givenErrorId, "warningId" to givenWarningId)
        val helpId = givenHelpId ?: "$id-help"
        val errorId = givenErrorId ?: "$id-error"
        val warningId = givenWarningId ?: "$id-warning"
        val isInvalid = invalid == true

        val label = linkedMapOf("class" to "lt-label", "for" to id)
        if (required != null) label["data-required"] = required.value
        if (optional == true && required == null) label["data-optional"] = ""
        if (disabled == true) label["aria-disabled"] = "true"

        val control = linkedMapOf("id" to id)
        joinDescribedBy(
            listOf(
                if (help == true) helpId else null,
                if (isInvalid && error == true) errorId else null,
                // A warning is read out with the control, and the field is not invalid because of it.
                if (warning == true) warningId else null,
            ) + describedBy.orEmpty(),
        )?.let { control["aria-describedby"] = it }
        if (isInvalid) {
            control["aria-invalid"] = "true"
            control["data-state"] = "invalid"
        }
        if (disabled == true) control["disabled"] = ""

        val errorAttributes = linkedMapOf("id" to errorId)
        if (!isInvalid) errorAttributes["hidden"] = ""

        return FieldParts(
            label = Attributes(label),
            control = Attributes(control),
            help = Attributes(mapOf("id" to helpId)),
            error = Attributes(errorAttributes),
            warning = Attributes(mapOf("id" to warningId)),
            state = if (isInvalid) FieldState.INVALID else FieldState.DEFAULT,
        )
    }

    /** `Lt.suggestion`. The public member and its documentation are generated in `Lt.kt` from the manifest. */
    fun suggestion(
        invalid: Boolean? = null,
        error: Boolean? = null,
        disabled: Boolean? = null,
        required: RequiredMarker? = null,
        optional: Boolean? = null,
        help: Boolean? = null,
        warning: Boolean? = null,
        helpId: String? = null,
        errorId: String? = null,
        warningId: String? = null,
        describedBy: List<String>? = null,
        id: String,
        keys: List<String>? = null,
        activeIndex: Number? = null,
        open: Boolean? = null,
        pending: Boolean? = null,
    ): SuggestionParts {
        val field = computeField("suggestion", id, help, error, warning, helpId, errorId, warningId, required, optional, invalid, disabled, describedBy)
        val optionKeys = requireKeys("suggestion", keys ?: emptyList())
        val n = optionKeys.size.toDouble()
        val active = activeIndex?.toDouble() ?: -1.0
        val isOpen = open == true
        val listId = "$id-list"
        val labelId = "$id-label"
        val statusId = "$id-status"
        fun optionId(index: Int) = "$id-option-${optionKeys[index]}"
        // The active option is written only when the list is open, and only for an integer, as in TypeScript.
        val marked = isOpen && active % 1.0 == 0.0 && active >= 0 && active < n

        val control = LinkedHashMap(field.control)
        control["class"] = "lt-input"
        control["type"] = "text"
        control["role"] = "combobox"
        control["autocomplete"] = "off"
        control["aria-expanded"] = if (isOpen) "true" else "false"
        control["aria-controls"] = listId
        control["aria-describedby"] = listOfNotNull(field.control["aria-describedby"], statusId).joinToString(" ")
        control["aria-autocomplete"] = "list"
        if (marked) control["aria-activedescendant"] = optionId(active.toInt())

        val list = linkedMapOf(
            "class" to "lt-suggestion__list",
            "id" to listId,
            "role" to "listbox",
            "tabindex" to "-1",
            "aria-labelledby" to labelId,
            "popover" to "manual",
        )
        if (!isOpen) list["hidden"] = ""
        if (pending == true) list["aria-busy"] = "true"

        val empty = linkedMapOf("class" to "lt-suggestion__empty", "popover" to "manual")
        if (!(n == 0.0 && pending != true)) empty["hidden"] = ""

        return SuggestionParts(
            // The label also gives the list its name, through `aria-labelledby`.
            label = field.label + mapOf("id" to labelId),
            control = Attributes(control),
            list = Attributes(list),
            options = optionKeys.indices.map { index ->
                Attributes(
                    mapOf(
                        "class" to "lt-suggestion__option",
                        "id" to optionId(index),
                        "role" to "option",
                        "aria-selected" to if (marked && index.toDouble() == active) "true" else "false",
                    ),
                )
            },
            empty = Attributes(empty),
            status = Attributes(
                mapOf(
                    "class" to "lt-sr-only",
                    "id" to statusId,
                    "role" to "status",
                ),
            ),
            value = Attributes(mapOf("class" to "lt-suggestion__value", "type" to "hidden")),
            help = field.help,
            error = field.error,
            warning = field.warning,
            state = field.state,
        )
    }

    /**
     * `Lt.sessionTimeout`. The public member and its documentation are generated in `Lt.kt` from the
     * manifest. Written by hand since the description's id is made from the heading's when it is
     * left out, which a table cannot say.
     */
    fun sessionTimeout(
        titleId: String,
        descriptionId: String? = null,
        warnAt: Number? = null,
        expiresAt: Number? = null,
        activityInterval: Number? = null,
    ): SessionTimeoutParts {
        // The given ids are checked, not the one made: a blank titleId would
        // otherwise be reported as a descriptionId the caller never passed.
        requireIds("sessionTimeout", "titleId" to titleId, "descriptionId" to descriptionId)
        val describedBy = descriptionId?.takeUnless { it.all(::isJsWhitespace) } ?: "$titleId-description"
        // A number given is written, as the table this replaced wrote it, so
        // the recipe's `warnAt = 1500` gives the `warn-at="1500"` the HTML has.
        val host = linkedMapOf("class" to "lt-session-timeout")
        if (warnAt != null) host["warn-at"] = jsNumber(warnAt)
        if (expiresAt != null) host["expires-at"] = jsNumber(expiresAt)
        if (activityInterval != null) host["activity-interval"] = jsNumber(activityInterval)
        host["data-ignore-morph"] = ""
        return SessionTimeoutParts(
            host = Attributes(host),
            dialog = Attributes(
                linkedMapOf(
                    "class" to "lt-session-timeout__dialog",
                    "role" to "alertdialog",
                    "aria-labelledby" to titleId,
                    "aria-describedby" to describedBy,
                ),
            ),
            title = Attributes(linkedMapOf("class" to "lt-session-timeout__title", "id" to titleId)),
            text = Attributes(linkedMapOf("class" to "lt-session-timeout__text")),
            count = Attributes(linkedMapOf("class" to "lt-session-timeout__count", "aria-hidden" to "true")),
            live = Attributes(linkedMapOf("class" to "lt-sr-only", "role" to "status")),
            description = Attributes(
                linkedMapOf("class" to "lt-session-timeout__description", "id" to describedBy, "hidden" to ""),
            ),
            actions = Attributes(linkedMapOf("class" to "lt-session-timeout__actions", "method" to "dialog")),
            extend = Attributes(linkedMapOf("class" to "lt-button", "value" to "extend")),
            logout = Attributes(
                linkedMapOf("class" to "lt-button", "data-variant" to "secondary", "value" to "logout"),
            ),
        )
    }

    /** `Lt.term`. The public member and its documentation are generated in `Lt.kt` from the manifest. */
    fun term(id: String): TermParts {
        // A made-up id would point at nothing: only the template knows the entry's.
        require(!id.all(::isJsWhitespace)) {
            "Lt.term: id is required. It is the id of the entry in the glossary, such as \"term-signal\"."
        }
        // `aria-details` is a list of ids too.
        requireIds("term", "id" to id)
        return TermParts(
            // `aria-expanded` from the start, as in TypeScript: Safari exposes no state
            // for one only a script writes, on some pages, and VoiceOver said nothing.
            word = Attributes(
                mapOf("class" to "lt-term", "href" to "#$id", "aria-details" to id, "aria-expanded" to "false"),
            ),
            entry = Attributes(mapOf("class" to "lt-term__entry", "id" to id)),
        )
    }

    /** `Lt.tabs`. The public member and its documentation are generated in `Lt.kt` from the manifest. */
    fun tabs(
        id: String,
        keys: List<String>,
        label: String,
    ): TabsParts {
        requireId("tabs", id)
        requireIds("tabs", "id" to id)
        // Whitespace as JavaScript counts it, like `trim()` in TypeScript.
        require(!label.all(::isJsWhitespace)) {
            "Lt.tabs: label is missing or empty. The tab list needs a name that says what the tabs choose between, otherwise the screen reader says only \"tab list\"."
        }
        val tabKeys = requireKeys("tabs", keys)
        fun panelId(key: String) = "$id-$key"

        return TabsParts(
            list = Attributes(mapOf("class" to "lt-tabs__list", "aria-label" to label)),
            // The id is what a morph knows the link by, so focus stays on the user's
            // tab when the server puts another one before it.
            tabs = tabKeys.map { key ->
                Attributes(mapOf("id" to "$id-$key-tab", "href" to "#${panelId(key)}"))
            },
            panels = tabKeys.map { key ->
                Attributes(mapOf("id" to panelId(key), "class" to "lt-tabs__panel"))
            },
            headings = tabKeys.map { key -> Attributes(mapOf("id" to "$id-$key-heading")) },
        )
    }
}
