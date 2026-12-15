@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// the entry no.lotek.AlertColor.INFO
fun AlertColor_0() {
    val entry: no.lotek.AlertColor = no.lotek.AlertColor.INFO
}

// the entry no.lotek.AlertColor.SUCCESS
fun AlertColor_1() {
    val entry: no.lotek.AlertColor = no.lotek.AlertColor.SUCCESS
}

// the entry no.lotek.AlertColor.WARNING
fun AlertColor_2() {
    val entry: no.lotek.AlertColor = no.lotek.AlertColor.WARNING
}

// the entry no.lotek.AlertColor.DANGER
fun AlertColor_3() {
    val entry: no.lotek.AlertColor = no.lotek.AlertColor.DANGER
}

// no.lotek.AlertColor.toString, every parameter by name
fun AlertColor_4() {
    val result: kotlin.String = released.given<no.lotek.AlertColor>().toString()
}

// the property value
fun AlertColor_5() {
    val value: kotlin.String = released.given<no.lotek.AlertColor>().value
}

// no.lotek.AlertColor.Companion.of, every parameter by name
fun AlertColor_6() {
    val result: no.lotek.AlertColor? = no.lotek.AlertColor.of(value = released.given<kotlin.String>())
}
