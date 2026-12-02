package no.lotek.imports

import kotlin.test.Test
import kotlin.test.assertContains
import kotlinx.html.*
import kotlinx.html.stream.createHTML
import no.lotek.*
import no.lotek.html.lt

/*
 * The recipes import kotlinx.html and LO-TEK with a star each. A name both
 * packages have is then ambiguous, and an extension on kotlinx.html's `Tag`,
 * the commonest helper in a kotlinx.html app, stops compiling. This file
 * compiles only while no.lotek has no such name.
 */
private fun Tag.marked() {
    attributes["data-marked"] = ""
}

/*
 * The names for the anatomies, which a design tool imports with a star next
 * to kotlinx.html. Each is named here, so one that kotlinx.html has too
 * makes the file stop compiling.
 */
@Suppress("unused")
private val anatomyNames =
    listOf(
        Anatomies::class, AnatomyInstance::class, Keyed::class, ManifestAnatomy::class, ManifestAnatomyRepeat::class,
        ManifestAnatomyHoleDeclaration::class, ManifestHoleContent::class, ManifestHoleKind::class, ManifestAnatomyChild::class,
        ManifestAnatomyAttribute::class, ManifestAnatomyHole::class, ManifestAnatomyChoice::class, ManifestAnatomyNode::class, ManifestAnatomyOption::class,
        ManifestAnatomyForbidden::class, ManifestAnatomyOnly::class, DropPlace::class, DropAnswer::class,
    )

class StarImportsTest {
    @Test
    fun `kotlinx html and LO-TEK can both be imported with a star`() {
        val html = createHTML().button { lt(Lt.button()); marked(); +"Order" }
        assertContains(html, "data-marked")
    }
}
