@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// the entry no.lotek.FieldState.DEFAULT
fun FieldState_0() {
    val entry: no.lotek.FieldState = no.lotek.FieldState.DEFAULT
}

// the entry no.lotek.FieldState.INVALID
fun FieldState_1() {
    val entry: no.lotek.FieldState = no.lotek.FieldState.INVALID
}

// the entry no.lotek.FieldState.SUCCESS
fun FieldState_2() {
    val entry: no.lotek.FieldState = no.lotek.FieldState.SUCCESS
}

// no.lotek.FieldState.toString, every parameter by name
fun FieldState_3() {
    val result: kotlin.String = released.given<no.lotek.FieldState>().toString()
}

// the property value
fun FieldState_4() {
    val value: kotlin.String = released.given<no.lotek.FieldState>().value
}

// no.lotek.FieldState.Companion.of, every parameter by name
fun FieldState_5() {
    val result: no.lotek.FieldState? = no.lotek.FieldState.of(value = released.given<kotlin.String>())
}
