@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// the entry no.lotek.CardVariant.OUTLINE
fun CardVariant_0() {
    val entry: no.lotek.CardVariant = no.lotek.CardVariant.OUTLINE
}

// the entry no.lotek.CardVariant.FILLED
fun CardVariant_1() {
    val entry: no.lotek.CardVariant = no.lotek.CardVariant.FILLED
}

// no.lotek.CardVariant.toString, every parameter by name
fun CardVariant_2() {
    val result: kotlin.String = released.given<no.lotek.CardVariant>().toString()
}

// the property value
fun CardVariant_3() {
    val value: kotlin.String = released.given<no.lotek.CardVariant>().value
}

// no.lotek.CardVariant.Companion.of, every parameter by name
fun CardVariant_4() {
    val result: no.lotek.CardVariant? = no.lotek.CardVariant.of(value = released.given<kotlin.String>())
}
