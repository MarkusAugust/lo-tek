@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// the entry no.lotek.ButtonVariant.PRIMARY
fun ButtonVariant_0() {
    val entry: no.lotek.ButtonVariant = no.lotek.ButtonVariant.PRIMARY
}

// the entry no.lotek.ButtonVariant.SECONDARY
fun ButtonVariant_1() {
    val entry: no.lotek.ButtonVariant = no.lotek.ButtonVariant.SECONDARY
}

// the entry no.lotek.ButtonVariant.GHOST
fun ButtonVariant_2() {
    val entry: no.lotek.ButtonVariant = no.lotek.ButtonVariant.GHOST
}

// the entry no.lotek.ButtonVariant.DANGER
fun ButtonVariant_3() {
    val entry: no.lotek.ButtonVariant = no.lotek.ButtonVariant.DANGER
}

// no.lotek.ButtonVariant.toString, every parameter by name
fun ButtonVariant_4() {
    val result: kotlin.String = released.given<no.lotek.ButtonVariant>().toString()
}

// the property value
fun ButtonVariant_5() {
    val value: kotlin.String = released.given<no.lotek.ButtonVariant>().value
}

// no.lotek.ButtonVariant.Companion.of, every parameter by name
fun ButtonVariant_6() {
    val result: no.lotek.ButtonVariant? = no.lotek.ButtonVariant.of(value = released.given<kotlin.String>())
}
