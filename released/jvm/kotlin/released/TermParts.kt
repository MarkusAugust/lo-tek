@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// no.lotek.TermParts.toMap, every parameter by name
fun TermParts_0() {
    val result: kotlin.collections.Map<kotlin.String, kotlin.Any> = released.given<no.lotek.TermParts>().toMap()
}

// no.lotek.TermParts.equals, every parameter by name
fun TermParts_1() {
    val result: kotlin.Boolean = released.given<no.lotek.TermParts>().equals(other = released.given<kotlin.Any?>())
}

// no.lotek.TermParts.hashCode, every parameter by name
fun TermParts_2() {
    val result: kotlin.Int = released.given<no.lotek.TermParts>().hashCode()
}

// no.lotek.TermParts.toString, every parameter by name
fun TermParts_3() {
    val result: kotlin.String = released.given<no.lotek.TermParts>().toString()
}

// the property word
fun TermParts_4() {
    val value: no.lotek.Attributes = released.given<no.lotek.TermParts>().word
}

// the property entry
fun TermParts_5() {
    val value: no.lotek.Attributes = released.given<no.lotek.TermParts>().entry
}
