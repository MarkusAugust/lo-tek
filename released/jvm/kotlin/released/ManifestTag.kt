@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// no.lotek.ManifestTag.equals, every parameter by name
fun ManifestTag_0() {
    val result: kotlin.Boolean = released.given<no.lotek.ManifestTag>().equals(other = released.given<kotlin.Any?>())
}

// no.lotek.ManifestTag.hashCode, every parameter by name
fun ManifestTag_1() {
    val result: kotlin.Int = released.given<no.lotek.ManifestTag>().hashCode()
}

// no.lotek.ManifestTag.toString, every parameter by name
fun ManifestTag_2() {
    val result: kotlin.String = released.given<no.lotek.ManifestTag>().toString()
}

// the property tag
fun ManifestTag_3() {
    val value: kotlin.String = released.given<no.lotek.ManifestTag>().tag
}

// the property attributes
fun ManifestTag_4() {
    val value: kotlin.collections.Map<kotlin.String, kotlin.collections.List<kotlin.String>> = released.given<no.lotek.ManifestTag>().attributes
}

// the property requires
fun ManifestTag_5() {
    val value: kotlin.collections.List<kotlin.String> = released.given<no.lotek.ManifestTag>().requires
}
