@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// the entry no.lotek.DividerVariant.DEFAULT
fun DividerVariant_0() {
    val entry: no.lotek.DividerVariant = no.lotek.DividerVariant.DEFAULT
}

// the entry no.lotek.DividerVariant.SUBTLE
fun DividerVariant_1() {
    val entry: no.lotek.DividerVariant = no.lotek.DividerVariant.SUBTLE
}

// the entry no.lotek.DividerVariant.STRONG
fun DividerVariant_2() {
    val entry: no.lotek.DividerVariant = no.lotek.DividerVariant.STRONG
}

// no.lotek.DividerVariant.toString, every parameter by name
fun DividerVariant_3() {
    val result: kotlin.String = released.given<no.lotek.DividerVariant>().toString()
}

// the property value
fun DividerVariant_4() {
    val value: kotlin.String = released.given<no.lotek.DividerVariant>().value
}

// no.lotek.DividerVariant.Companion.of, every parameter by name
fun DividerVariant_5() {
    val result: no.lotek.DividerVariant? = no.lotek.DividerVariant.of(value = released.given<kotlin.String>())
}
