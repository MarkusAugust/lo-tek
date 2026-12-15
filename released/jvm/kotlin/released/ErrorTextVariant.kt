@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// the entry no.lotek.ErrorTextVariant.ERROR
fun ErrorTextVariant_0() {
    val entry: no.lotek.ErrorTextVariant = no.lotek.ErrorTextVariant.ERROR
}

// the entry no.lotek.ErrorTextVariant.WARNING
fun ErrorTextVariant_1() {
    val entry: no.lotek.ErrorTextVariant = no.lotek.ErrorTextVariant.WARNING
}

// no.lotek.ErrorTextVariant.toString, every parameter by name
fun ErrorTextVariant_2() {
    val result: kotlin.String = released.given<no.lotek.ErrorTextVariant>().toString()
}

// the property value
fun ErrorTextVariant_3() {
    val value: kotlin.String = released.given<no.lotek.ErrorTextVariant>().value
}

// no.lotek.ErrorTextVariant.Companion.of, every parameter by name
fun ErrorTextVariant_4() {
    val result: no.lotek.ErrorTextVariant? = no.lotek.ErrorTextVariant.of(value = released.given<kotlin.String>())
}
