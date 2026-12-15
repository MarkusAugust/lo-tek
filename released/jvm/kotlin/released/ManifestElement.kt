@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// no.lotek.ManifestElement.equals, every parameter by name
fun ManifestElement_0() {
    val result: kotlin.Boolean = released.given<no.lotek.ManifestElement>().equals(other = released.given<kotlin.Any?>())
}

// no.lotek.ManifestElement.hashCode, every parameter by name
fun ManifestElement_1() {
    val result: kotlin.Int = released.given<no.lotek.ManifestElement>().hashCode()
}

// no.lotek.ManifestElement.toString, every parameter by name
fun ManifestElement_2() {
    val result: kotlin.String = released.given<no.lotek.ManifestElement>().toString()
}

// the property tag
fun ManifestElement_3() {
    val value: kotlin.String = released.given<no.lotek.ManifestElement>().tag
}

// the property link
fun ManifestElement_4() {
    val value: kotlin.String = released.given<no.lotek.ManifestElement>().link
}

// the property description
fun ManifestElement_5() {
    val value: kotlin.String? = released.given<no.lotek.ManifestElement>().description
}

// the property attributes
fun ManifestElement_6() {
    val value: kotlin.collections.Map<kotlin.String, no.lotek.ManifestAttribute> = released.given<no.lotek.ManifestElement>().attributes
}

// the property parts
fun ManifestElement_7() {
    val value: kotlin.collections.Map<kotlin.String, no.lotek.ManifestPart> = released.given<no.lotek.ManifestElement>().parts
}

// the property events
fun ManifestElement_8() {
    val value: kotlin.collections.Map<kotlin.String, no.lotek.ManifestElementEvent> = released.given<no.lotek.ManifestElement>().events
}

// the property removed
fun ManifestElement_9() {
    val value: kotlin.collections.Map<kotlin.String, kotlin.String> = released.given<no.lotek.ManifestElement>().removed
}

// the property generatedIds
fun ManifestElement_10() {
    val value: kotlin.collections.List<kotlin.String> = released.given<no.lotek.ManifestElement>().generatedIds
}

// the property named
fun ManifestElement_11() {
    val value: no.lotek.ManifestName? = released.given<no.lotek.ManifestElement>().named
}

// the property texts
fun ManifestElement_12() {
    val value: kotlin.collections.Map<kotlin.String, no.lotek.ManifestDefaultText> = released.given<no.lotek.ManifestElement>().texts
}
