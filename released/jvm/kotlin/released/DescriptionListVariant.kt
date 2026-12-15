@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// the entry no.lotek.DescriptionListVariant.DEFAULT
fun DescriptionListVariant_0() {
    val entry: no.lotek.DescriptionListVariant = no.lotek.DescriptionListVariant.DEFAULT
}

// the entry no.lotek.DescriptionListVariant.DIVIDED
fun DescriptionListVariant_1() {
    val entry: no.lotek.DescriptionListVariant = no.lotek.DescriptionListVariant.DIVIDED
}

// no.lotek.DescriptionListVariant.toString, every parameter by name
fun DescriptionListVariant_2() {
    val result: kotlin.String = released.given<no.lotek.DescriptionListVariant>().toString()
}

// the property value
fun DescriptionListVariant_3() {
    val value: kotlin.String = released.given<no.lotek.DescriptionListVariant>().value
}

// no.lotek.DescriptionListVariant.Companion.of, every parameter by name
fun DescriptionListVariant_4() {
    val result: no.lotek.DescriptionListVariant? = no.lotek.DescriptionListVariant.of(value = released.given<kotlin.String>())
}
