@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// no.lotek.Theme.equals, every parameter by name
fun Theme_0() {
    val result: kotlin.Boolean = released.given<no.lotek.Theme>().equals(other = released.given<kotlin.Any?>())
}

// no.lotek.Theme.hashCode, every parameter by name
fun Theme_1() {
    val result: kotlin.Int = released.given<no.lotek.Theme>().hashCode()
}

// no.lotek.Theme.toString, every parameter by name
fun Theme_2() {
    val result: kotlin.String = released.given<no.lotek.Theme>().toString()
}

// the property light
fun Theme_3() {
    val value: kotlin.collections.Map<kotlin.String, kotlin.String> = released.given<no.lotek.Theme>().light
}

// the property dark
fun Theme_4() {
    val value: kotlin.collections.Map<kotlin.String, kotlin.String> = released.given<no.lotek.Theme>().dark
}

// the property violations
fun Theme_5() {
    val value: kotlin.collections.List<no.lotek.ThemeViolation> = released.given<no.lotek.Theme>().violations
}

// the property brands
fun Theme_6() {
    val value: kotlin.collections.List<no.lotek.ThemeBrand> = released.given<no.lotek.Theme>().brands
}

// the property css
fun Theme_7() {
    val value: kotlin.String = released.given<no.lotek.Theme>().css
}
