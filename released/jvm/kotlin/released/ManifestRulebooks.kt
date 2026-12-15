@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// no.lotek.ManifestRulebooks.equals, every parameter by name
fun ManifestRulebooks_0() {
    val result: kotlin.Boolean = released.given<no.lotek.ManifestRulebooks>().equals(other = released.given<kotlin.Any?>())
}

// no.lotek.ManifestRulebooks.hashCode, every parameter by name
fun ManifestRulebooks_1() {
    val result: kotlin.Int = released.given<no.lotek.ManifestRulebooks>().hashCode()
}

// no.lotek.ManifestRulebooks.toString, every parameter by name
fun ManifestRulebooks_2() {
    val result: kotlin.String = released.given<no.lotek.ManifestRulebooks>().toString()
}

// the property dependencies
fun ManifestRulebooks_3() {
    val value: kotlin.collections.List<no.lotek.ManifestRulebookDependency> = released.given<no.lotek.ManifestRulebooks>().dependencies
}

// the property aliases
fun ManifestRulebooks_4() {
    val value: kotlin.collections.Map<kotlin.String, kotlin.String> = released.given<no.lotek.ManifestRulebooks>().aliases
}
