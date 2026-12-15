@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// no.lotek.NavigationParts.toMap, every parameter by name
fun NavigationParts_0() {
    val result: kotlin.collections.Map<kotlin.String, kotlin.Any> = released.given<no.lotek.NavigationParts>().toMap()
}

// no.lotek.NavigationParts.equals, every parameter by name
fun NavigationParts_1() {
    val result: kotlin.Boolean = released.given<no.lotek.NavigationParts>().equals(other = released.given<kotlin.Any?>())
}

// no.lotek.NavigationParts.hashCode, every parameter by name
fun NavigationParts_2() {
    val result: kotlin.Int = released.given<no.lotek.NavigationParts>().hashCode()
}

// no.lotek.NavigationParts.toString, every parameter by name
fun NavigationParts_3() {
    val result: kotlin.String = released.given<no.lotek.NavigationParts>().toString()
}

// the property nav
fun NavigationParts_4() {
    val value: no.lotek.Attributes = released.given<no.lotek.NavigationParts>().nav
}

// the property button
fun NavigationParts_5() {
    val value: no.lotek.Attributes = released.given<no.lotek.NavigationParts>().button
}

// the property list
fun NavigationParts_6() {
    val value: no.lotek.Attributes = released.given<no.lotek.NavigationParts>().list
}
