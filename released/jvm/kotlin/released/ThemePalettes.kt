@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// no.lotek.ThemePalettes.equals, every parameter by name
fun ThemePalettes_0() {
    val result: kotlin.Boolean = released.given<no.lotek.ThemePalettes>().equals(other = released.given<kotlin.Any?>())
}

// no.lotek.ThemePalettes.hashCode, every parameter by name
fun ThemePalettes_1() {
    val result: kotlin.Int = released.given<no.lotek.ThemePalettes>().hashCode()
}

// no.lotek.ThemePalettes.toString, every parameter by name
fun ThemePalettes_2() {
    val result: kotlin.String = released.given<no.lotek.ThemePalettes>().toString()
}

// the property from
fun ThemePalettes_3() {
    val value: kotlin.String = released.given<no.lotek.ThemePalettes>().from
}

// the property palettes
fun ThemePalettes_4() {
    val value: kotlin.collections.List<no.lotek.ThemePalette> = released.given<no.lotek.ThemePalettes>().palettes
}
