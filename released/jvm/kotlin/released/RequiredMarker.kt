@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// the entry no.lotek.RequiredMarker.SYMBOL
fun RequiredMarker_0() {
    val entry: no.lotek.RequiredMarker = no.lotek.RequiredMarker.SYMBOL
}

// the entry no.lotek.RequiredMarker.TEXT
fun RequiredMarker_1() {
    val entry: no.lotek.RequiredMarker = no.lotek.RequiredMarker.TEXT
}

// no.lotek.RequiredMarker.toString, every parameter by name
fun RequiredMarker_2() {
    val result: kotlin.String = released.given<no.lotek.RequiredMarker>().toString()
}

// the property value
fun RequiredMarker_3() {
    val value: kotlin.String = released.given<no.lotek.RequiredMarker>().value
}

// no.lotek.RequiredMarker.Companion.of, every parameter by name
fun RequiredMarker_4() {
    val result: no.lotek.RequiredMarker? = no.lotek.RequiredMarker.of(value = released.given<kotlin.String>())
}
