@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// no.lotek.ThemeReport.equals, every parameter by name
fun ThemeReport_0() {
    val result: kotlin.Boolean = released.given<no.lotek.ThemeReport>().equals(other = released.given<kotlin.Any?>())
}

// no.lotek.ThemeReport.hashCode, every parameter by name
fun ThemeReport_1() {
    val result: kotlin.Int = released.given<no.lotek.ThemeReport>().hashCode()
}

// no.lotek.ThemeReport.toString, every parameter by name
fun ThemeReport_2() {
    val result: kotlin.String = released.given<no.lotek.ThemeReport>().toString()
}

// the property problems
fun ThemeReport_3() {
    val value: kotlin.collections.List<no.lotek.ThemeProblem> = released.given<no.lotek.ThemeReport>().problems
}

// the property blocks
fun ThemeReport_4() {
    val value: kotlin.Int = released.given<no.lotek.ThemeReport>().blocks
}

// the property declarations
fun ThemeReport_5() {
    val value: kotlin.Int = released.given<no.lotek.ThemeReport>().declarations
}

// the property promises
fun ThemeReport_6() {
    val value: kotlin.Int = released.given<no.lotek.ThemeReport>().promises
}

// the property others
fun ThemeReport_7() {
    val value: kotlin.Int = released.given<no.lotek.ThemeReport>().others
}

// the property verdict
fun ThemeReport_8() {
    val value: no.lotek.ThemeVerdict = released.given<no.lotek.ThemeReport>().verdict
}
