@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// no.lotek.ThemePalette.equals, every parameter by name
fun ThemePalette_0() {
    val result: kotlin.Boolean = released.given<no.lotek.ThemePalette>().equals(other = released.given<kotlin.Any?>())
}

// no.lotek.ThemePalette.hashCode, every parameter by name
fun ThemePalette_1() {
    val result: kotlin.Int = released.given<no.lotek.ThemePalette>().hashCode()
}

// no.lotek.ThemePalette.toString, every parameter by name
fun ThemePalette_2() {
    val result: kotlin.String = released.given<no.lotek.ThemePalette>().toString()
}

// the property name
fun ThemePalette_3() {
    val value: kotlin.String = released.given<no.lotek.ThemePalette>().name
}

// the property description
fun ThemePalette_4() {
    val value: kotlin.String = released.given<no.lotek.ThemePalette>().description
}

// the property colors
fun ThemePalette_5() {
    val value: kotlin.collections.List<no.lotek.ThemePaletteColor> = released.given<no.lotek.ThemePalette>().colors
}
