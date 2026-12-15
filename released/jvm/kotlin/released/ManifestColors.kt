@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// no.lotek.ManifestColors.equals, every parameter by name
fun ManifestColors_0() {
    val result: kotlin.Boolean = released.given<no.lotek.ManifestColors>().equals(other = released.given<kotlin.Any?>())
}

// no.lotek.ManifestColors.hashCode, every parameter by name
fun ManifestColors_1() {
    val result: kotlin.Int = released.given<no.lotek.ManifestColors>().hashCode()
}

// no.lotek.ManifestColors.toString, every parameter by name
fun ManifestColors_2() {
    val result: kotlin.String = released.given<no.lotek.ManifestColors>().toString()
}

// the property families
fun ManifestColors_3() {
    val value: kotlin.collections.Map<kotlin.String, kotlin.String> = released.given<no.lotek.ManifestColors>().families
}

// the property roles
fun ManifestColors_4() {
    val value: kotlin.collections.Map<kotlin.String, kotlin.String> = released.given<no.lotek.ManifestColors>().roles
}

// the property layers
fun ManifestColors_5() {
    val value: kotlin.collections.Map<kotlin.String, kotlin.String> = released.given<no.lotek.ManifestColors>().layers
}

// the property tokens
fun ManifestColors_6() {
    val value: kotlin.collections.List<kotlin.String> = released.given<no.lotek.ManifestColors>().tokens
}
