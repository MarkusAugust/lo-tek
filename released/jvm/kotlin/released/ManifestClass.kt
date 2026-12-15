@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// no.lotek.ManifestClass.equals, every parameter by name
fun ManifestClass_0() {
    val result: kotlin.Boolean = released.given<no.lotek.ManifestClass>().equals(other = released.given<kotlin.Any?>())
}

// no.lotek.ManifestClass.hashCode, every parameter by name
fun ManifestClass_1() {
    val result: kotlin.Int = released.given<no.lotek.ManifestClass>().hashCode()
}

// no.lotek.ManifestClass.toString, every parameter by name
fun ManifestClass_2() {
    val result: kotlin.String = released.given<no.lotek.ManifestClass>().toString()
}

// the property name
fun ManifestClass_3() {
    val value: kotlin.String = released.given<no.lotek.ManifestClass>().name
}

// the property component
fun ManifestClass_4() {
    val value: kotlin.String = released.given<no.lotek.ManifestClass>().component
}

// the property title
fun ManifestClass_5() {
    val value: kotlin.String = released.given<no.lotek.ManifestClass>().title
}

// the property description
fun ManifestClass_6() {
    val value: kotlin.String = released.given<no.lotek.ManifestClass>().description
}

// the property link
fun ManifestClass_7() {
    val value: kotlin.String = released.given<no.lotek.ManifestClass>().link
}

// the property content
fun ManifestClass_8() {
    val value: no.lotek.ManifestPartContent? = released.given<no.lotek.ManifestClass>().content
}

// the property partOf
fun ManifestClass_9() {
    val value: kotlin.String? = released.given<no.lotek.ManifestClass>().partOf
}

// the property parts
fun ManifestClass_10() {
    val value: kotlin.collections.Map<kotlin.String, no.lotek.ManifestPart> = released.given<no.lotek.ManifestClass>().parts
}

// the property attributes
fun ManifestClass_11() {
    val value: kotlin.collections.Map<kotlin.String, no.lotek.ManifestClassAttribute> = released.given<no.lotek.ManifestClass>().attributes
}

// the property named
fun ManifestClass_12() {
    val value: no.lotek.ManifestName? = released.given<no.lotek.ManifestClass>().named
}

// the property texts
fun ManifestClass_13() {
    val value: kotlin.collections.List<no.lotek.ManifestCssText> = released.given<no.lotek.ManifestClass>().texts
}

// the property tags
fun ManifestClass_14() {
    val value: kotlin.collections.List<no.lotek.ManifestTag> = released.given<no.lotek.ManifestClass>().tags
}

// the property removed
fun ManifestClass_15() {
    val value: kotlin.collections.Map<kotlin.String, kotlin.String> = released.given<no.lotek.ManifestClass>().removed
}
