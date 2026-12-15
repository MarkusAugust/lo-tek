@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// no.lotek.ThemeBrand.equals, every parameter by name
fun ThemeBrand_0() {
    val result: kotlin.Boolean = released.given<no.lotek.ThemeBrand>().equals(other = released.given<kotlin.Any?>())
}

// no.lotek.ThemeBrand.hashCode, every parameter by name
fun ThemeBrand_1() {
    val result: kotlin.Int = released.given<no.lotek.ThemeBrand>().hashCode()
}

// no.lotek.ThemeBrand.toString, every parameter by name
fun ThemeBrand_2() {
    val result: kotlin.String = released.given<no.lotek.ThemeBrand>().toString()
}

// the property family
fun ThemeBrand_3() {
    val value: kotlin.String = released.given<no.lotek.ThemeBrand>().family
}

// the property given
fun ThemeBrand_4() {
    val value: kotlin.String = released.given<no.lotek.ThemeBrand>().given
}

// the property light
fun ThemeBrand_5() {
    val value: no.lotek.ThemeBrandFill = released.given<no.lotek.ThemeBrand>().light
}

// the property dark
fun ThemeBrand_6() {
    val value: no.lotek.ThemeBrandFill = released.given<no.lotek.ThemeBrand>().dark
}

// the property summary
fun ThemeBrand_7() {
    val value: kotlin.String = released.given<no.lotek.ThemeBrand>().summary
}

// the property reasons
fun ThemeBrand_8() {
    val value: kotlin.collections.List<kotlin.String> = released.given<no.lotek.ThemeBrand>().reasons
}
