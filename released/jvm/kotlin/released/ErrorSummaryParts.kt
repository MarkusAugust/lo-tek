@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// no.lotek.ErrorSummaryParts.toMap, every parameter by name
fun ErrorSummaryParts_0() {
    val result: kotlin.collections.Map<kotlin.String, kotlin.Any> = released.given<no.lotek.ErrorSummaryParts>().toMap()
}

// no.lotek.ErrorSummaryParts.equals, every parameter by name
fun ErrorSummaryParts_1() {
    val result: kotlin.Boolean = released.given<no.lotek.ErrorSummaryParts>().equals(other = released.given<kotlin.Any?>())
}

// no.lotek.ErrorSummaryParts.hashCode, every parameter by name
fun ErrorSummaryParts_2() {
    val result: kotlin.Int = released.given<no.lotek.ErrorSummaryParts>().hashCode()
}

// no.lotek.ErrorSummaryParts.toString, every parameter by name
fun ErrorSummaryParts_3() {
    val result: kotlin.String = released.given<no.lotek.ErrorSummaryParts>().toString()
}

// the property host
fun ErrorSummaryParts_4() {
    val value: no.lotek.Attributes = released.given<no.lotek.ErrorSummaryParts>().host
}

// the property title
fun ErrorSummaryParts_5() {
    val value: no.lotek.Attributes = released.given<no.lotek.ErrorSummaryParts>().title
}
