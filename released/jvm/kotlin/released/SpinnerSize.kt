@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// the entry no.lotek.SpinnerSize.SMALL
fun SpinnerSize_0() {
    val entry: no.lotek.SpinnerSize = no.lotek.SpinnerSize.SMALL
}

// the entry no.lotek.SpinnerSize.MEDIUM
fun SpinnerSize_1() {
    val entry: no.lotek.SpinnerSize = no.lotek.SpinnerSize.MEDIUM
}

// the entry no.lotek.SpinnerSize.LARGE
fun SpinnerSize_2() {
    val entry: no.lotek.SpinnerSize = no.lotek.SpinnerSize.LARGE
}

// no.lotek.SpinnerSize.toString, every parameter by name
fun SpinnerSize_3() {
    val result: kotlin.String = released.given<no.lotek.SpinnerSize>().toString()
}

// the property value
fun SpinnerSize_4() {
    val value: kotlin.String = released.given<no.lotek.SpinnerSize>().value
}

// no.lotek.SpinnerSize.Companion.of, every parameter by name
fun SpinnerSize_5() {
    val result: no.lotek.SpinnerSize? = no.lotek.SpinnerSize.of(value = released.given<kotlin.String>())
}
