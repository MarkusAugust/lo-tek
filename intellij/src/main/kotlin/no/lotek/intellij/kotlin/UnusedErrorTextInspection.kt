package no.lotek.intellij.kotlin

import com.intellij.codeInspection.LocalInspectionTool
import com.intellij.codeInspection.ProblemHighlightType
import com.intellij.codeInspection.ProblemsHolder
import com.intellij.psi.PsiElementVisitor
import com.intellij.psi.util.PsiTreeUtil
import org.jetbrains.kotlin.psi.KtCallExpression
import org.jetbrains.kotlin.psi.KtConstantExpression
import org.jetbrains.kotlin.psi.KtDotQualifiedExpression
import org.jetbrains.kotlin.psi.KtNameReferenceExpression
import org.jetbrains.kotlin.psi.KtVisitorVoid

/**
 * `Lt.field(error = true)` where `field.error` is never put on an element. The
 * field then points at an error text with `aria-describedby` when it is
 * invalid, and the error text the template writes has no id, so the screen
 * reader is told about an error it cannot find.
 *
 * The same for `warning = true` and `field.warning`, where it is worse: the
 * warning is named whenever the flag is on, so `aria-describedby` always
 * points at an id nothing has.
 *
 * It looks only in the function the call stands in, and is silent when the
 * answer goes anywhere else whole: passed to another function, returned or
 * put in a collection, where the text may well be written.
 */
class UnusedErrorTextInspection : LocalInspectionTool() {
    override fun buildVisitor(holder: ProblemsHolder, isOnTheFly: Boolean): PsiElementVisitor =
        object : KtVisitorVoid() {
            override fun visitCallExpression(call: KtCallExpression) {
                val builder = call.builderName() ?: return
                for ((flag, takes, what) in TEXTS) {
                    if (builder !in takes) continue
                    val argument =
                        call.valueArguments.firstOrNull { it.getArgumentName()?.asName?.asString() == flag } ?: continue
                    if ((argument.getArgumentExpression() as? KtConstantExpression)?.text != "true") continue
                    val variable = call.assignedTo() ?: return
                    val function = call.enclosingFunction() ?: return
                    // By name first, so only the references that can be the variable are resolved.
                    val uses = PsiTreeUtil.findChildrenOfType(function, KtNameReferenceExpression::class.java)
                        .filter { it.getReferencedName() == variable.name && it.target() == variable }
                    if (uses.isEmpty()) return
                    // Anything but `field.something` means the answer goes on elsewhere.
                    if (uses.any { (it.parent as? KtDotQualifiedExpression)?.receiverExpression != it }) return
                    if (uses.any { (it.parent as KtDotQualifiedExpression).selectorExpression?.text == flag }) continue
                    holder.registerProblem(
                        argument,
                        "$flag = true, but ${variable.name}.$flag is never put on an element, so $what",
                        ProblemHighlightType.WEAK_WARNING,
                    )
                }
            }
        }

    private companion object {
        /** Each flag, the builder functions that take it, and what goes wrong without its part. */
        val TEXTS by lazy {
            listOf(
                Triple("error", withErrorText, "the error text the field points at has no id"),
                Triple("warning", withWarning, "aria-describedby points at an id nothing has"),
            )
        }
    }
}
