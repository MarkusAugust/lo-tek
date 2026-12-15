@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// the entry no.lotek.SelectPicker.AUTO
fun SelectPicker_0() {
    val entry: no.lotek.SelectPicker = no.lotek.SelectPicker.AUTO
}

// the entry no.lotek.SelectPicker.STYLED
fun SelectPicker_1() {
    val entry: no.lotek.SelectPicker = no.lotek.SelectPicker.STYLED
}

// no.lotek.SelectPicker.toString, every parameter by name
fun SelectPicker_2() {
    val result: kotlin.String = released.given<no.lotek.SelectPicker>().toString()
}

// the property value
fun SelectPicker_3() {
    val value: kotlin.String = released.given<no.lotek.SelectPicker>().value
}

// no.lotek.SelectPicker.Companion.of, every parameter by name
fun SelectPicker_4() {
    val result: no.lotek.SelectPicker? = no.lotek.SelectPicker.of(value = released.given<kotlin.String>())
}
