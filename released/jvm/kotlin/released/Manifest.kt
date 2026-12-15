@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// no.lotek.Manifest.equals, every parameter by name
fun Manifest_0() {
    val result: kotlin.Boolean = released.given<no.lotek.Manifest>().equals(other = released.given<kotlin.Any?>())
}

// no.lotek.Manifest.hashCode, every parameter by name
fun Manifest_1() {
    val result: kotlin.Int = released.given<no.lotek.Manifest>().hashCode()
}

// no.lotek.Manifest.toString, every parameter by name
fun Manifest_2() {
    val result: kotlin.String = released.given<no.lotek.Manifest>().toString()
}

// the property version
fun Manifest_3() {
    val value: kotlin.String = released.given<no.lotek.Manifest>().version
}

// the property elements
fun Manifest_4() {
    val value: kotlin.collections.Map<kotlin.String, no.lotek.ManifestElement> = released.given<no.lotek.Manifest>().elements
}

// the property classes
fun Manifest_5() {
    val value: kotlin.collections.Map<kotlin.String, no.lotek.ManifestClass> = released.given<no.lotek.Manifest>().classes
}

// the property tokens
fun Manifest_6() {
    val value: no.lotek.ManifestTokens? = released.given<no.lotek.Manifest>().tokens
}

// the property builders
fun Manifest_7() {
    val value: kotlin.collections.List<no.lotek.ManifestBuilder> = released.given<no.lotek.Manifest>().builders
}

// the property textLanguage
fun Manifest_8() {
    val value: kotlin.String? = released.given<no.lotek.Manifest>().textLanguage
}

// the property rulebooks
fun Manifest_9() {
    val value: no.lotek.ManifestRulebooks = released.given<no.lotek.Manifest>().rulebooks
}

// the property attributes
fun Manifest_10() {
    val value: kotlin.collections.Map<kotlin.String, no.lotek.ManifestGlobalAttribute> = released.given<no.lotek.Manifest>().attributes
}

// no.lotek.Manifest.Companion.parse, every parameter by name
fun Manifest_11() {
    val result: no.lotek.Manifest = no.lotek.Manifest.parse(json = released.given<kotlin.String>())
}

// the property SCHEMA_VERSION
fun Manifest_12() {
    val value: kotlin.Int = no.lotek.Manifest.SCHEMA_VERSION
}

// the property UNDERSTOOD
fun Manifest_13() {
    val value: kotlin.collections.Set<kotlin.Int> = no.lotek.Manifest.UNDERSTOOD
}
