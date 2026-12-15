@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// no.lotek.Suggestion.equals, every parameter by name
fun Suggestion_0() {
    val result: kotlin.Boolean = released.given<no.lotek.Suggestion>().equals(other = released.given<kotlin.Any?>())
}

// no.lotek.Suggestion.hashCode, every parameter by name
fun Suggestion_1() {
    val result: kotlin.Int = released.given<no.lotek.Suggestion>().hashCode()
}

// no.lotek.Suggestion.toString, every parameter by name
fun Suggestion_2() {
    val result: kotlin.String = released.given<no.lotek.Suggestion>().toString()
}

// the property label
fun Suggestion_3() {
    val value: kotlin.String = released.given<no.lotek.Suggestion>().label
}

// the property kind
fun Suggestion_4() {
    val value: no.lotek.SuggestionKind = released.given<no.lotek.Suggestion>().kind
}

// the property detail
fun Suggestion_5() {
    val value: kotlin.String? = released.given<no.lotek.Suggestion>().detail
}

// the property documentation
fun Suggestion_6() {
    val value: kotlin.String? = released.given<no.lotek.Suggestion>().documentation
}

// the property start
fun Suggestion_7() {
    val value: kotlin.Int = released.given<no.lotek.Suggestion>().start
}

// the property end
fun Suggestion_8() {
    val value: kotlin.Int = released.given<no.lotek.Suggestion>().end
}
