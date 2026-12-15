@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// the constructor of no.lotek.Attributes, every parameter by name
fun Attributes_0() {
    val result: no.lotek.Attributes = no.lotek.Attributes(values = released.given<kotlin.collections.Map<kotlin.String, kotlin.String>>())
}

// the constructor of no.lotek.Attributes, only the required parameters
fun Attributes_1() {
    val result: no.lotek.Attributes = no.lotek.Attributes()
}

// no.lotek.Attributes.plus, every parameter by name
fun Attributes_2() {
    val result: no.lotek.Attributes = released.given<no.lotek.Attributes>().plus(other = released.given<kotlin.collections.Map<kotlin.String, kotlin.String>>())
}

// no.lotek.Attributes.toHtml, every parameter by name
fun Attributes_3() {
    val result: kotlin.String = released.given<no.lotek.Attributes>().toHtml()
}

// no.lotek.Attributes.equals, every parameter by name
fun Attributes_4() {
    val result: kotlin.Boolean = released.given<no.lotek.Attributes>().equals(other = released.given<kotlin.Any?>())
}

// no.lotek.Attributes.hashCode, every parameter by name
fun Attributes_5() {
    val result: kotlin.Int = released.given<no.lotek.Attributes>().hashCode()
}

// no.lotek.Attributes.toString, every parameter by name
fun Attributes_6() {
    val result: kotlin.String = released.given<no.lotek.Attributes>().toString()
}

// no.lotek.Attributes.containsKey, every parameter by name
fun Attributes_7() {
    val result: kotlin.Boolean = released.given<no.lotek.Attributes>().containsKey(key = released.given<kotlin.String>())
}

// no.lotek.Attributes.containsValue, every parameter by name
fun Attributes_8() {
    val result: kotlin.Boolean = released.given<no.lotek.Attributes>().containsValue(value = released.given<kotlin.String>())
}

// no.lotek.Attributes.get, every parameter by name
fun Attributes_9() {
    val result: kotlin.String? = released.given<no.lotek.Attributes>().get(key = released.given<kotlin.String>())
}

// no.lotek.Attributes.isEmpty, every parameter by name
fun Attributes_10() {
    val result: kotlin.Boolean = released.given<no.lotek.Attributes>().isEmpty()
}

// the property entries
fun Attributes_11() {
    val value: kotlin.collections.Set<kotlin.collections.Map.Entry<kotlin.String, kotlin.String>> = released.given<no.lotek.Attributes>().entries
}

// the property keys
fun Attributes_12() {
    val value: kotlin.collections.Set<kotlin.String> = released.given<no.lotek.Attributes>().keys
}

// the property size
fun Attributes_13() {
    val value: kotlin.Int = released.given<no.lotek.Attributes>().size
}

// the property values
fun Attributes_14() {
    val value: kotlin.collections.Collection<kotlin.String> = released.given<no.lotek.Attributes>().values
}
