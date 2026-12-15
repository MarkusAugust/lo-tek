@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// no.lotek.StylesReport.equals, every parameter by name
fun StylesReport_0() {
    val result: kotlin.Boolean = released.given<no.lotek.StylesReport>().equals(other = released.given<kotlin.Any?>())
}

// no.lotek.StylesReport.hashCode, every parameter by name
fun StylesReport_1() {
    val result: kotlin.Int = released.given<no.lotek.StylesReport>().hashCode()
}

// no.lotek.StylesReport.toString, every parameter by name
fun StylesReport_2() {
    val result: kotlin.String = released.given<no.lotek.StylesReport>().toString()
}

// the property classes
fun StylesReport_3() {
    val value: kotlin.collections.List<kotlin.String> = released.given<no.lotek.StylesReport>().classes
}

// the property attributes
fun StylesReport_4() {
    val value: kotlin.collections.List<no.lotek.StylesAttribute> = released.given<no.lotek.StylesReport>().attributes
}

// the property imports
fun StylesReport_5() {
    val value: kotlin.collections.List<kotlin.String> = released.given<no.lotek.StylesReport>().imports
}
