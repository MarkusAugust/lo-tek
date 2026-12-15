@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// no.lotek.ManifestTokens.equals, every parameter by name
fun ManifestTokens_0() {
    val result: kotlin.Boolean = released.given<no.lotek.ManifestTokens>().equals(other = released.given<kotlin.Any?>())
}

// no.lotek.ManifestTokens.hashCode, every parameter by name
fun ManifestTokens_1() {
    val result: kotlin.Int = released.given<no.lotek.ManifestTokens>().hashCode()
}

// no.lotek.ManifestTokens.toString, every parameter by name
fun ManifestTokens_2() {
    val result: kotlin.String = released.given<no.lotek.ManifestTokens>().toString()
}

// the property spacing
fun ManifestTokens_3() {
    val value: kotlin.collections.Map<kotlin.String, kotlin.String> = released.given<no.lotek.ManifestTokens>().spacing
}

// the property breakpoints
fun ManifestTokens_4() {
    val value: kotlin.collections.Map<kotlin.String, kotlin.String> = released.given<no.lotek.ManifestTokens>().breakpoints
}

// the property containers
fun ManifestTokens_5() {
    val value: kotlin.collections.Map<kotlin.String, kotlin.String> = released.given<no.lotek.ManifestTokens>().containers
}

// the property colors
fun ManifestTokens_6() {
    val value: no.lotek.ManifestColors = released.given<no.lotek.ManifestTokens>().colors
}

// the property components
fun ManifestTokens_7() {
    val value: kotlin.collections.Map<kotlin.String, kotlin.collections.Map<kotlin.String, kotlin.String>> = released.given<no.lotek.ManifestTokens>().components
}
