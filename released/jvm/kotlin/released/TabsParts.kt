@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// no.lotek.TabsParts.toMap, every parameter by name
fun TabsParts_0() {
    val result: kotlin.collections.Map<kotlin.String, kotlin.Any> = released.given<no.lotek.TabsParts>().toMap()
}

// no.lotek.TabsParts.equals, every parameter by name
fun TabsParts_1() {
    val result: kotlin.Boolean = released.given<no.lotek.TabsParts>().equals(other = released.given<kotlin.Any?>())
}

// no.lotek.TabsParts.hashCode, every parameter by name
fun TabsParts_2() {
    val result: kotlin.Int = released.given<no.lotek.TabsParts>().hashCode()
}

// no.lotek.TabsParts.toString, every parameter by name
fun TabsParts_3() {
    val result: kotlin.String = released.given<no.lotek.TabsParts>().toString()
}

// the property list
fun TabsParts_4() {
    val value: no.lotek.Attributes = released.given<no.lotek.TabsParts>().list
}

// the property tabs
fun TabsParts_5() {
    val value: kotlin.collections.List<no.lotek.Attributes> = released.given<no.lotek.TabsParts>().tabs
}

// the property panels
fun TabsParts_6() {
    val value: kotlin.collections.List<no.lotek.Attributes> = released.given<no.lotek.TabsParts>().panels
}

// the property headings
fun TabsParts_7() {
    val value: kotlin.collections.List<no.lotek.Attributes> = released.given<no.lotek.TabsParts>().headings
}
