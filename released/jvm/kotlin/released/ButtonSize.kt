@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// the entry no.lotek.ButtonSize.SMALL
fun ButtonSize_0() {
    val entry: no.lotek.ButtonSize = no.lotek.ButtonSize.SMALL
}

// the entry no.lotek.ButtonSize.MEDIUM
fun ButtonSize_1() {
    val entry: no.lotek.ButtonSize = no.lotek.ButtonSize.MEDIUM
}

// no.lotek.ButtonSize.toString, every parameter by name
fun ButtonSize_2() {
    val result: kotlin.String = released.given<no.lotek.ButtonSize>().toString()
}

// the property value
fun ButtonSize_3() {
    val value: kotlin.String = released.given<no.lotek.ButtonSize>().value
}

// no.lotek.ButtonSize.Companion.of, every parameter by name
fun ButtonSize_4() {
    val result: no.lotek.ButtonSize? = no.lotek.ButtonSize.of(value = released.given<kotlin.String>())
}
