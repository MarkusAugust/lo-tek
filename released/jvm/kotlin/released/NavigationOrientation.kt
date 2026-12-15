@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// the entry no.lotek.NavigationOrientation.HORIZONTAL
fun NavigationOrientation_0() {
    val entry: no.lotek.NavigationOrientation = no.lotek.NavigationOrientation.HORIZONTAL
}

// the entry no.lotek.NavigationOrientation.VERTICAL
fun NavigationOrientation_1() {
    val entry: no.lotek.NavigationOrientation = no.lotek.NavigationOrientation.VERTICAL
}

// no.lotek.NavigationOrientation.toString, every parameter by name
fun NavigationOrientation_2() {
    val result: kotlin.String = released.given<no.lotek.NavigationOrientation>().toString()
}

// the property value
fun NavigationOrientation_3() {
    val value: kotlin.String = released.given<no.lotek.NavigationOrientation>().value
}

// no.lotek.NavigationOrientation.Companion.of, every parameter by name
fun NavigationOrientation_4() {
    val result: no.lotek.NavigationOrientation? = no.lotek.NavigationOrientation.of(value = released.given<kotlin.String>())
}
