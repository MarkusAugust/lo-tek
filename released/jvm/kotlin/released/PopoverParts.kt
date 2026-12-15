@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// no.lotek.PopoverParts.toMap, every parameter by name
fun PopoverParts_0() {
    val result: kotlin.collections.Map<kotlin.String, kotlin.Any> = released.given<no.lotek.PopoverParts>().toMap()
}

// no.lotek.PopoverParts.equals, every parameter by name
fun PopoverParts_1() {
    val result: kotlin.Boolean = released.given<no.lotek.PopoverParts>().equals(other = released.given<kotlin.Any?>())
}

// no.lotek.PopoverParts.hashCode, every parameter by name
fun PopoverParts_2() {
    val result: kotlin.Int = released.given<no.lotek.PopoverParts>().hashCode()
}

// no.lotek.PopoverParts.toString, every parameter by name
fun PopoverParts_3() {
    val result: kotlin.String = released.given<no.lotek.PopoverParts>().toString()
}

// the property host
fun PopoverParts_4() {
    val value: no.lotek.Attributes = released.given<no.lotek.PopoverParts>().host
}

// the property trigger
fun PopoverParts_5() {
    val value: no.lotek.Attributes = released.given<no.lotek.PopoverParts>().trigger
}

// the property panel
fun PopoverParts_6() {
    val value: no.lotek.Attributes = released.given<no.lotek.PopoverParts>().panel
}
