@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// the entry no.lotek.HelpTextVariant.MUTED
fun HelpTextVariant_0() {
    val entry: no.lotek.HelpTextVariant = no.lotek.HelpTextVariant.MUTED
}

// the entry no.lotek.HelpTextVariant.STRONG
fun HelpTextVariant_1() {
    val entry: no.lotek.HelpTextVariant = no.lotek.HelpTextVariant.STRONG
}

// the entry no.lotek.HelpTextVariant.SUCCESS
fun HelpTextVariant_2() {
    val entry: no.lotek.HelpTextVariant = no.lotek.HelpTextVariant.SUCCESS
}

// the entry no.lotek.HelpTextVariant.WARNING
fun HelpTextVariant_3() {
    val entry: no.lotek.HelpTextVariant = no.lotek.HelpTextVariant.WARNING
}

// no.lotek.HelpTextVariant.toString, every parameter by name
fun HelpTextVariant_4() {
    val result: kotlin.String = released.given<no.lotek.HelpTextVariant>().toString()
}

// the property value
fun HelpTextVariant_5() {
    val value: kotlin.String = released.given<no.lotek.HelpTextVariant>().value
}

// no.lotek.HelpTextVariant.Companion.of, every parameter by name
fun HelpTextVariant_6() {
    val result: no.lotek.HelpTextVariant? = no.lotek.HelpTextVariant.of(value = released.given<kotlin.String>())
}
