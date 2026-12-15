@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// the entry no.lotek.AvatarVariant.CIRCLE
fun AvatarVariant_0() {
    val entry: no.lotek.AvatarVariant = no.lotek.AvatarVariant.CIRCLE
}

// the entry no.lotek.AvatarVariant.SQUARE
fun AvatarVariant_1() {
    val entry: no.lotek.AvatarVariant = no.lotek.AvatarVariant.SQUARE
}

// no.lotek.AvatarVariant.toString, every parameter by name
fun AvatarVariant_2() {
    val result: kotlin.String = released.given<no.lotek.AvatarVariant>().toString()
}

// the property value
fun AvatarVariant_3() {
    val value: kotlin.String = released.given<no.lotek.AvatarVariant>().value
}

// no.lotek.AvatarVariant.Companion.of, every parameter by name
fun AvatarVariant_4() {
    val result: no.lotek.AvatarVariant? = no.lotek.AvatarVariant.of(value = released.given<kotlin.String>())
}
