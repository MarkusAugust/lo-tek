@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// the entry no.lotek.ProgressColor.SUCCESS
fun ProgressColor_0() {
    val entry: no.lotek.ProgressColor = no.lotek.ProgressColor.SUCCESS
}

// the entry no.lotek.ProgressColor.WARNING
fun ProgressColor_1() {
    val entry: no.lotek.ProgressColor = no.lotek.ProgressColor.WARNING
}

// the entry no.lotek.ProgressColor.DANGER
fun ProgressColor_2() {
    val entry: no.lotek.ProgressColor = no.lotek.ProgressColor.DANGER
}

// no.lotek.ProgressColor.toString, every parameter by name
fun ProgressColor_3() {
    val result: kotlin.String = released.given<no.lotek.ProgressColor>().toString()
}

// the property value
fun ProgressColor_4() {
    val value: kotlin.String = released.given<no.lotek.ProgressColor>().value
}

// no.lotek.ProgressColor.Companion.of, every parameter by name
fun ProgressColor_5() {
    val result: no.lotek.ProgressColor? = no.lotek.ProgressColor.of(value = released.given<kotlin.String>())
}
