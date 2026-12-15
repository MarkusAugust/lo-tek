@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// the entry no.lotek.AvatarSize.SMALL
fun AvatarSize_0() {
    val entry: no.lotek.AvatarSize = no.lotek.AvatarSize.SMALL
}

// the entry no.lotek.AvatarSize.MEDIUM
fun AvatarSize_1() {
    val entry: no.lotek.AvatarSize = no.lotek.AvatarSize.MEDIUM
}

// the entry no.lotek.AvatarSize.LARGE
fun AvatarSize_2() {
    val entry: no.lotek.AvatarSize = no.lotek.AvatarSize.LARGE
}

// no.lotek.AvatarSize.toString, every parameter by name
fun AvatarSize_3() {
    val result: kotlin.String = released.given<no.lotek.AvatarSize>().toString()
}

// the property value
fun AvatarSize_4() {
    val value: kotlin.String = released.given<no.lotek.AvatarSize>().value
}

// no.lotek.AvatarSize.Companion.of, every parameter by name
fun AvatarSize_5() {
    val result: no.lotek.AvatarSize? = no.lotek.AvatarSize.of(value = released.given<kotlin.String>())
}
