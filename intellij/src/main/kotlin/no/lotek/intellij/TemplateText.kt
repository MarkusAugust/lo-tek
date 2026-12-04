package no.lotek.intellij

import com.intellij.injected.editor.DocumentWindow
import com.intellij.lang.injection.InjectedLanguageManager
import com.intellij.openapi.util.TextRange
import com.intellij.psi.PsiDocumentManager
import com.intellij.psi.PsiFile

/**
 * The text of a file as the core is to read it.
 *
 * In HTML injected into a string, the IDE puts a word where an expression is:
 * `data-variant="$variant"` is `data-variant="variant"` in the fragment, and
 * `${attributes}` is `missingValue`. The core read them as written, and
 * reported a variant that does not exist. Here each stands as `${…}`,
 * template syntax the rules step back from, as the language server writes it
 * for a string in TypeScript (`core/src/strings.rs`).
 *
 * The positions are then no longer the file's, and [inFile] carries them back.
 */
internal class TemplateText(file: PsiFile) {
    /** An expression, where it stands in [text] and in the file. */
    private class Hole(val inText: TextRange, val inFile: TextRange)

    private val holes = ArrayList<Hole>()

    val text: String =
        buildString {
            val written = file.text
            var at = 0
            for (range in placeholders(file)) {
                // Two that meet are two expressions after each other.
                append(written, at, range.startOffset)
                holes += Hole(TextRange.from(length, HOLE.length), range)
                append(HOLE)
                at = range.endOffset
            }
            append(written, at, written.length)
        }

    /** Where what stands from [start] to [end] in [text] is in the file, with the whole of an expression it touches. */
    fun inFile(start: Int, end: Int): TextRange = TextRange(inFile(start, false), inFile(end, true))

    private fun inFile(at: Int, end: Boolean): Int {
        var shift = 0
        for (hole in holes) {
            if (at <= hole.inText.startOffset) break
            if (at < hole.inText.endOffset) return if (end) hole.inFile.endOffset else hole.inFile.startOffset
            shift = hole.inFile.endOffset - hole.inText.endOffset
        }
        return at + shift
    }

    private companion object {
        const val HOLE = "\${…}"

        fun placeholders(file: PsiFile): List<TextRange> {
            val window = PsiDocumentManager.getInstance(file.project).getDocument(file) as? DocumentWindow ?: return emptyList()
            return InjectedLanguageManager
                .getInstance(file.project)
                .getNonEditableFragments(window)
                .filter { !it.isEmpty && it.endOffset <= file.textLength }
                .sortedBy { it.startOffset }
        }
    }
}
