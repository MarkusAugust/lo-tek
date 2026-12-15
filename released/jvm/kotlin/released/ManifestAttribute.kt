@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// no.lotek.ManifestAttribute.equals, every parameter by name
fun ManifestAttribute_0() {
    val result: kotlin.Boolean = released.given<no.lotek.ManifestAttribute>().equals(other = released.given<kotlin.Any?>())
}

// no.lotek.ManifestAttribute.hashCode, every parameter by name
fun ManifestAttribute_1() {
    val result: kotlin.Int = released.given<no.lotek.ManifestAttribute>().hashCode()
}

// no.lotek.ManifestAttribute.toString, every parameter by name
fun ManifestAttribute_2() {
    val result: kotlin.String = released.given<no.lotek.ManifestAttribute>().toString()
}

// the property type
fun ManifestAttribute_3() {
    val value: no.lotek.ManifestAttributeType = released.given<no.lotek.ManifestAttribute>().type
}

// the property values
fun ManifestAttribute_4() {
    val value: kotlin.collections.List<kotlin.String> = released.given<no.lotek.ManifestAttribute>().values
}

// the property description
fun ManifestAttribute_5() {
    val value: kotlin.String? = released.given<no.lotek.ManifestAttribute>().description
}
