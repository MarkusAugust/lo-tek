@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// no.lotek.ToastParts.toMap, every parameter by name
fun ToastParts_0() {
    val result: kotlin.collections.Map<kotlin.String, kotlin.Any> = released.given<no.lotek.ToastParts>().toMap()
}

// no.lotek.ToastParts.equals, every parameter by name
fun ToastParts_1() {
    val result: kotlin.Boolean = released.given<no.lotek.ToastParts>().equals(other = released.given<kotlin.Any?>())
}

// no.lotek.ToastParts.hashCode, every parameter by name
fun ToastParts_2() {
    val result: kotlin.Int = released.given<no.lotek.ToastParts>().hashCode()
}

// no.lotek.ToastParts.toString, every parameter by name
fun ToastParts_3() {
    val result: kotlin.String = released.given<no.lotek.ToastParts>().toString()
}

// the property host
fun ToastParts_4() {
    val value: no.lotek.Attributes = released.given<no.lotek.ToastParts>().host
}

// the property message
fun ToastParts_5() {
    val value: no.lotek.Attributes = released.given<no.lotek.ToastParts>().message
}

// the property close
fun ToastParts_6() {
    val value: no.lotek.Attributes = released.given<no.lotek.ToastParts>().close
}
