@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// no.lotek.ManifestDefaultText.equals, every parameter by name
fun ManifestDefaultText_0() {
    val result: kotlin.Boolean = released.given<no.lotek.ManifestDefaultText>().equals(other = released.given<kotlin.Any?>())
}

// no.lotek.ManifestDefaultText.hashCode, every parameter by name
fun ManifestDefaultText_1() {
    val result: kotlin.Int = released.given<no.lotek.ManifestDefaultText>().hashCode()
}

// no.lotek.ManifestDefaultText.toString, every parameter by name
fun ManifestDefaultText_2() {
    val result: kotlin.String = released.given<no.lotek.ManifestDefaultText>().toString()
}

// the property text
fun ManifestDefaultText_3() {
    val value: kotlin.String = released.given<no.lotek.ManifestDefaultText>().text
}

// the property replacedBy
fun ManifestDefaultText_4() {
    val value: kotlin.collections.List<kotlin.String> = released.given<no.lotek.ManifestDefaultText>().replacedBy
}
