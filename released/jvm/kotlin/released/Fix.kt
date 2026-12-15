@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// no.lotek.Fix.equals, every parameter by name
fun Fix_0() {
    val result: kotlin.Boolean = released.given<no.lotek.Fix>().equals(other = released.given<kotlin.Any?>())
}

// no.lotek.Fix.hashCode, every parameter by name
fun Fix_1() {
    val result: kotlin.Int = released.given<no.lotek.Fix>().hashCode()
}

// no.lotek.Fix.toString, every parameter by name
fun Fix_2() {
    val result: kotlin.String = released.given<no.lotek.Fix>().toString()
}

// the property title
fun Fix_3() {
    val value: kotlin.String = released.given<no.lotek.Fix>().title
}

// the property edits
fun Fix_4() {
    val value: kotlin.collections.List<no.lotek.Edit> = released.given<no.lotek.Fix>().edits
}

// the property preferred
fun Fix_5() {
    val value: kotlin.Boolean? = released.given<no.lotek.Fix>().preferred
}
