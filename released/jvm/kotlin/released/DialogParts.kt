@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// no.lotek.DialogParts.toMap, every parameter by name
fun DialogParts_0() {
    val result: kotlin.collections.Map<kotlin.String, kotlin.Any> = released.given<no.lotek.DialogParts>().toMap()
}

// no.lotek.DialogParts.equals, every parameter by name
fun DialogParts_1() {
    val result: kotlin.Boolean = released.given<no.lotek.DialogParts>().equals(other = released.given<kotlin.Any?>())
}

// no.lotek.DialogParts.hashCode, every parameter by name
fun DialogParts_2() {
    val result: kotlin.Int = released.given<no.lotek.DialogParts>().hashCode()
}

// no.lotek.DialogParts.toString, every parameter by name
fun DialogParts_3() {
    val result: kotlin.String = released.given<no.lotek.DialogParts>().toString()
}

// the property host
fun DialogParts_4() {
    val value: no.lotek.Attributes = released.given<no.lotek.DialogParts>().host
}

// the property dialog
fun DialogParts_5() {
    val value: no.lotek.Attributes = released.given<no.lotek.DialogParts>().dialog
}

// the property header
fun DialogParts_6() {
    val value: no.lotek.Attributes = released.given<no.lotek.DialogParts>().header
}

// the property title
fun DialogParts_7() {
    val value: no.lotek.Attributes = released.given<no.lotek.DialogParts>().title
}

// the property subtitle
fun DialogParts_8() {
    val value: no.lotek.Attributes = released.given<no.lotek.DialogParts>().subtitle
}

// the property body
fun DialogParts_9() {
    val value: no.lotek.Attributes = released.given<no.lotek.DialogParts>().body
}

// the property footer
fun DialogParts_10() {
    val value: no.lotek.Attributes = released.given<no.lotek.DialogParts>().footer
}
