@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// no.lotek.ManifestPart.equals, every parameter by name
fun ManifestPart_0() {
    val result: kotlin.Boolean = released.given<no.lotek.ManifestPart>().equals(other = released.given<kotlin.Any?>())
}

// no.lotek.ManifestPart.hashCode, every parameter by name
fun ManifestPart_1() {
    val result: kotlin.Int = released.given<no.lotek.ManifestPart>().hashCode()
}

// no.lotek.ManifestPart.toString, every parameter by name
fun ManifestPart_2() {
    val result: kotlin.String = released.given<no.lotek.ManifestPart>().toString()
}

// the property selector
fun ManifestPart_3() {
    val value: kotlin.String = released.given<no.lotek.ManifestPart>().selector
}

// the property description
fun ManifestPart_4() {
    val value: kotlin.String = released.given<no.lotek.ManifestPart>().description
}

// the property content
fun ManifestPart_5() {
    val value: no.lotek.ManifestPartContent = released.given<no.lotek.ManifestPart>().content
}

// the property multiple
fun ManifestPart_6() {
    val value: kotlin.Boolean = released.given<no.lotek.ManifestPart>().multiple
}

// the property unique
fun ManifestPart_7() {
    val value: kotlin.Boolean = released.given<no.lotek.ManifestPart>().unique
}

// the property optional
fun ManifestPart_8() {
    val value: kotlin.Boolean = released.given<no.lotek.ManifestPart>().optional
}

// the property stableId
fun ManifestPart_9() {
    val value: kotlin.Boolean = released.given<no.lotek.ManifestPart>().stableId
}

// the property named
fun ManifestPart_10() {
    val value: no.lotek.ManifestName? = released.given<no.lotek.ManifestPart>().named
}

// the property attributes
fun ManifestPart_11() {
    val value: kotlin.collections.Map<kotlin.String, no.lotek.ManifestClassAttribute> = released.given<no.lotek.ManifestPart>().attributes
}
