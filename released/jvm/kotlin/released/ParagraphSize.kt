@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// the entry no.lotek.ParagraphSize.SMALL
fun ParagraphSize_0() {
    val entry: no.lotek.ParagraphSize = no.lotek.ParagraphSize.SMALL
}

// the entry no.lotek.ParagraphSize.MEDIUM
fun ParagraphSize_1() {
    val entry: no.lotek.ParagraphSize = no.lotek.ParagraphSize.MEDIUM
}

// the entry no.lotek.ParagraphSize.LARGE
fun ParagraphSize_2() {
    val entry: no.lotek.ParagraphSize = no.lotek.ParagraphSize.LARGE
}

// no.lotek.ParagraphSize.toString, every parameter by name
fun ParagraphSize_3() {
    val result: kotlin.String = released.given<no.lotek.ParagraphSize>().toString()
}

// the property value
fun ParagraphSize_4() {
    val value: kotlin.String = released.given<no.lotek.ParagraphSize>().value
}

// no.lotek.ParagraphSize.Companion.of, every parameter by name
fun ParagraphSize_5() {
    val result: no.lotek.ParagraphSize? = no.lotek.ParagraphSize.of(value = released.given<kotlin.String>())
}
