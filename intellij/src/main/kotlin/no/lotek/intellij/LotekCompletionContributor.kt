package no.lotek.intellij

import com.intellij.codeInsight.completion.CompletionContributor
import com.intellij.codeInsight.completion.CompletionParameters
import com.intellij.codeInsight.completion.CompletionResultSet
import com.intellij.codeInsight.completion.CompletionType
import com.intellij.codeInsight.completion.XmlAttributeInsertHandler
import com.intellij.codeInsight.completion.XmlTagInsertHandler
import com.intellij.codeInsight.lookup.LookupElementBuilder
import com.intellij.icons.AllIcons
import no.lotek.Suggestion
import no.lotek.SuggestionKind

/**
 * Suggests LO-TEK's classes inside `class="…"`, the values of an attribute a
 * class on the tag or an `<lt-…>` element takes, and the elements and their
 * attributes, where the IDE does not have them.
 *
 * Registered on the HTML language, not on Kotlin. When IntelliJ injects HTML
 * into a string, the fragment becomes a real `PsiFile` with the HTML
 * language, and this is called for it. The same registration therefore
 * covers ordinary `.html` files, Kotlin strings and TypeScript strings.
 *
 * The gap the plugin exists for is where `web-types.json` is not read: in a
 * project without the npm package in a `package.json`, as a Kotlin server
 * with the Maven package, in an IDE without JavaScript support, and in
 * injected fragments in an IDE that does not read it there.
 *
 * Where the caret is, and what there is to write there, is the core's
 * answer, see [Editing]: the same one the language server gives. The core
 * reads the text backwards from the caret and not a tree, so a tag that is
 * not closed while you type, like `<table class="lt-`, is read the same.
 */
class LotekCompletionContributor : CompletionContributor() {
    override fun fillCompletionVariants(
        parameters: CompletionParameters,
        result: CompletionResultSet,
    ) {
        if (parameters.completionType != CompletionType.BASIC) return

        val file = parameters.originalFile
        val text = file.text
        val suggestions = Editing.complete(file, text, parameters.offset)
        if (suggestions.isEmpty()) return
        // The IDE has the same from `web-types.json` where it reads it, and
        // any other plugin may have them. So the others answer first, and
        // only what none of them has is added.
        val known = HashSet<String>()
        result.runRemainingContributors(parameters) { other ->
            known += other.lookupElement.lookupString
            result.passResult(other)
        }
        // What is typed is what the core replaces, and the IDE filters on it.
        val begun = result.withPrefixMatcher(text.substring(suggestions.first().start, parameters.offset))
        for (suggestion in suggestions) if (suggestion.label !in known) begun.addElement(element(suggestion))
    }

    private fun element(suggestion: Suggestion): LookupElementBuilder {
        val builder =
            LookupElementBuilder.create(suggestion.label)
                .withTypeText(suggestion.detail, true)
                .withCaseSensitivity(false)
        return when (suggestion.kind) {
            SuggestionKind.CLASS -> builder.withIcon(AllIcons.Xml.Css_class)
            SuggestionKind.VALUE -> builder.withIcon(AllIcons.Nodes.Enum)
            // Written as the IDE writes its own: with the tag closed, and
            // with the quotes and the caret between them. A flag has no value.
            SuggestionKind.ELEMENT -> builder.withIcon(AllIcons.Nodes.Tag).withInsertHandler(XmlTagInsertHandler.INSTANCE)
            SuggestionKind.ATTRIBUTE ->
                builder
                    .withIcon(AllIcons.Nodes.Property)
                    .withInsertHandler(if (suggestion.detail == "flag") null else XmlAttributeInsertHandler.INSTANCE)
        }
    }
}
