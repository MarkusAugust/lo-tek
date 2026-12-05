package no.lotek.intellij

import com.intellij.lang.html.HTMLLanguage
import com.intellij.markdown.utils.doc.DocMarkdownToHtmlConverter
import com.intellij.model.Pointer
import com.intellij.openapi.project.Project
import com.intellij.platform.backend.documentation.DocumentationResult
import com.intellij.platform.backend.documentation.DocumentationTarget
import com.intellij.platform.backend.documentation.DocumentationTargetProvider
import com.intellij.platform.backend.presentation.TargetPresentation
import com.intellij.psi.PsiElement
import com.intellij.psi.PsiFile
import com.intellij.psi.templateLanguages.OuterLanguageElement
import com.intellij.psi.util.PsiTreeUtil
import com.intellij.psi.xml.XmlTag

/**
 * Quick Documentation on an `lt-` class in a class attribute, an `<lt-…>`
 * element and an attribute of one: what it is, what it takes and a link to
 * the component page.
 *
 * Where the IDE reads `web-types.json` it says it of an element and an
 * attribute itself, and the plugin says it of a class only.
 *
 * In HTML only, which covers HTML injected into a string, like the
 * completion. The text is the core's answer to `hover`, see [Editing], the
 * one the language server shows in other editors. The core writes Markdown,
 * and the IDE shows HTML, so it is converted with the platform's own
 * converter for documentation.
 */
class LotekDocumentationProvider : DocumentationTargetProvider {
    override fun documentationTargets(file: PsiFile, offset: Int): List<DocumentationTarget> {
        // The extension point is not keyed on a language, as the one for
        // completion is, so the provider is asked in every file.
        val element = htmlAt(file, offset) ?: return emptyList()
        val text = file.text
        val hover = Editing.hover(file, text, offset, html = knownToTheIde(element)) ?: return emptyList()
        return listOf(LotekDocumentation(file.project, text.substring(hover.start, hover.end), hover.text))
    }
}

/**
 * What stands at `offset` in the HTML of the file, or `null` when it is not
 * HTML. A file in a template language has HTML beside it in the view
 * provider, and so has Markdown, where a code span is not HTML: there the
 * HTML tree holds an element of the outer language.
 */
private fun htmlAt(file: PsiFile, offset: Int): PsiElement? {
    val provider = file.viewProvider
    return provider.languages.filter { it.isKindOf(HTMLLanguage.INSTANCE) }.firstNotNullOfOrNull { html ->
        val element = provider.findElementAt(offset, html) ?: provider.findElementAt(maxOf(offset - 1, 0), html)
        element.takeIf { it !is OuterLanguageElement }
    }
}

/**
 * Whether the IDE knows the element the tag is, as from `web-types.json`.
 * The descriptor it gives a tag it does not know takes any attribute, and
 * has no declaration.
 */
private fun knownToTheIde(element: PsiElement): Boolean =
    PsiTreeUtil.getParentOfType(element, XmlTag::class.java, false)?.descriptor?.declaration != null

/** The documentation of one name. It holds only text, so it is its own pointer. */
private class LotekDocumentation(
    private val project: Project,
    private val name: String,
    private val markdown: String,
) : DocumentationTarget {
    override fun createPointer(): Pointer<out DocumentationTarget> = Pointer.hardPointer(this)

    override fun computePresentation(): TargetPresentation = TargetPresentation.builder(name).presentation()

    override fun computeDocumentation(): DocumentationResult =
        DocumentationResult.documentation(DocMarkdownToHtmlConverter.convert(project, markdown))
}
