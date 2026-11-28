package no.lotek.intellij.kotlin

class UnusedErrorTextInspectionTest : KotlinTestCase() {
    private fun found(body: String) = kotlin(body).let { problems(UnusedErrorTextInspection()) }

    fun `test error = true without field_error`() {
        val found = found(
            """
            fun FlowContent.form() {
                val field = Lt.field(id = "codename", error = true)
                label { lt(field.label); +"Codename" }
                input { lt(field.control) }
                p { lt(Lt.errorText()); +"Enter a codename." }
            }
            """.trimIndent(),
        )
        assertEquals("error = true", found.single().first)
    }

    fun `test with field_error it is silent`() {
        val found = found(
            """
            fun FlowContent.form() {
                val field = Lt.field(id = "codename", error = true)
                input { lt(field.control) }
                p { lt(Lt.errorText(), field.error); +"Enter a codename." }
            }
            """.trimIndent(),
        )
        assertEquals(emptyList<Pair<String, String>>(), found)
    }

    fun `test the answer passed on whole is silent`() {
        val found = found(
            """
            fun FlowContent.errorText(field: FieldParts) { p { lt(Lt.errorText(), field.error) } }
            fun FlowContent.form() {
                val field = Lt.field(id = "codename", error = true)
                input { lt(field.control) }
                errorText(field)
            }
            """.trimIndent(),
        )
        assertEquals(emptyList<Pair<String, String>>(), found)
    }

    /*
     * The warning, as the error text: `warning = true` names its id in
     * aria-describedby, so the warning the template writes needs it. Each
     * flag is judged on its own.
     */
    private val warningUnused = "warning = true, but field.warning is never put on an element, so aria-describedby points at an id nothing has"

    fun `test warning = true without field_warning`() {
        val found = found(
            """
            fun FlowContent.form() {
                val field = Lt.field(id = "budget", warning = true)
                label { lt(field.label); +"Budget" }
                input { lt(field.control) }
                p { lt(Lt.errorText(variant = ErrorTextVariant.WARNING)); +"More than the crew has taken before." }
            }
            """.trimIndent(),
        )
        assertEquals(listOf("warning = true" to warningUnused), found)
    }

    fun `test with field_warning it is silent`() {
        val found = found(
            """
            fun FlowContent.form() {
                val field = Lt.field(id = "budget", warning = true)
                input { lt(field.control) }
                p { lt(Lt.errorText(variant = ErrorTextVariant.WARNING), field.warning); +"More than the crew has taken before." }
            }
            """.trimIndent(),
        )
        assertEquals(emptyList<Pair<String, String>>(), found)
    }

    fun `test the answer with a warning passed on whole is silent`() {
        val found = found(
            """
            fun FlowContent.warning(field: FieldParts) { p { lt(Lt.errorText(variant = ErrorTextVariant.WARNING), field.warning) } }
            fun FlowContent.form() {
                val field = Lt.field(id = "budget", warning = true)
                input { lt(field.control) }
                warning(field)
            }
            """.trimIndent(),
        )
        assertEquals(emptyList<Pair<String, String>>(), found)
    }

    fun `test both flags with only the error text used reports the warning`() {
        val found = found(
            """
            fun FlowContent.form() {
                val field = Lt.field(id = "budget", error = true, invalid = true, warning = true)
                input { lt(field.control) }
                p { lt(Lt.errorText(), field.error); +"Enter the budget in EB." }
            }
            """.trimIndent(),
        )
        assertEquals(listOf("warning = true" to warningUnused), found)
    }

    fun `test both flags with only the warning used reports the error text`() {
        val found = found(
            """
            fun FlowContent.form() {
                val field = Lt.field(id = "budget", error = true, invalid = true, warning = true)
                input { lt(field.control) }
                p { lt(Lt.errorText(variant = ErrorTextVariant.WARNING), field.warning); +"More than the crew has taken before." }
            }
            """.trimIndent(),
        )
        assertEquals(listOf("error = true"), found.map { it.first })
    }

    fun `test both flags with neither used reports both`() {
        val found = found(
            """
            fun FlowContent.form() {
                val field = Lt.field(id = "budget", error = true, warning = true)
                input { lt(field.control) }
            }
            """.trimIndent(),
        )
        assertEquals(listOf("error = true", "warning = true"), found.map { it.first })
    }

    fun `test a suggestion with warning = true and no suggestion_warning`() {
        val found = found(
            """
            fun FlowContent.form() {
                val target = Lt.suggestion(id = "target", keys = listOf("lantern"), warning = true)
                input { lt(target.control) }
            }
            """.trimIndent(),
        )
        assertEquals(
            listOf("warning = true" to "warning = true, but target.warning is never put on an element, so aria-describedby points at an id nothing has"),
            found,
        )
    }

    fun `test a suggestion with target_warning is silent`() {
        val found = found(
            """
            fun FlowContent.form() {
                val target = Lt.suggestion(id = "target", keys = listOf("lantern"), warning = true)
                input { lt(target.control) }
                p { lt(Lt.errorText(variant = ErrorTextVariant.WARNING), target.warning); +"Far away." }
            }
            """.trimIndent(),
        )
        assertEquals(emptyList<Pair<String, String>>(), found)
    }
}
