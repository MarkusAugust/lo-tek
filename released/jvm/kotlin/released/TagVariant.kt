@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// the entry no.lotek.TagVariant.OUTLINE
fun TagVariant_0() {
    val entry: no.lotek.TagVariant = no.lotek.TagVariant.OUTLINE
}

// the entry no.lotek.TagVariant.FILLED
fun TagVariant_1() {
    val entry: no.lotek.TagVariant = no.lotek.TagVariant.FILLED
}

// no.lotek.TagVariant.toString, every parameter by name
fun TagVariant_2() {
    val result: kotlin.String = released.given<no.lotek.TagVariant>().toString()
}

// the property value
fun TagVariant_3() {
    val value: kotlin.String = released.given<no.lotek.TagVariant>().value
}

// no.lotek.TagVariant.Companion.of, every parameter by name
fun TagVariant_4() {
    val result: no.lotek.TagVariant? = no.lotek.TagVariant.of(value = released.given<kotlin.String>())
}
