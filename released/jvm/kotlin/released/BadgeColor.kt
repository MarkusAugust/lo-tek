@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// the entry no.lotek.BadgeColor.INFO
fun BadgeColor_0() {
    val entry: no.lotek.BadgeColor = no.lotek.BadgeColor.INFO
}

// the entry no.lotek.BadgeColor.SUCCESS
fun BadgeColor_1() {
    val entry: no.lotek.BadgeColor = no.lotek.BadgeColor.SUCCESS
}

// the entry no.lotek.BadgeColor.WARNING
fun BadgeColor_2() {
    val entry: no.lotek.BadgeColor = no.lotek.BadgeColor.WARNING
}

// the entry no.lotek.BadgeColor.DANGER
fun BadgeColor_3() {
    val entry: no.lotek.BadgeColor = no.lotek.BadgeColor.DANGER
}

// the entry no.lotek.BadgeColor.NEUTRAL
fun BadgeColor_4() {
    val entry: no.lotek.BadgeColor = no.lotek.BadgeColor.NEUTRAL
}

// no.lotek.BadgeColor.toString, every parameter by name
fun BadgeColor_5() {
    val result: kotlin.String = released.given<no.lotek.BadgeColor>().toString()
}

// the property value
fun BadgeColor_6() {
    val value: kotlin.String = released.given<no.lotek.BadgeColor>().value
}

// no.lotek.BadgeColor.Companion.of, every parameter by name
fun BadgeColor_7() {
    val result: no.lotek.BadgeColor? = no.lotek.BadgeColor.of(value = released.given<kotlin.String>())
}
