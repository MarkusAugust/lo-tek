@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// the entry no.lotek.ParagraphVariant.DEFAULT
fun ParagraphVariant_0() {
    val entry: no.lotek.ParagraphVariant = no.lotek.ParagraphVariant.DEFAULT
}

// the entry no.lotek.ParagraphVariant.LEAD
fun ParagraphVariant_1() {
    val entry: no.lotek.ParagraphVariant = no.lotek.ParagraphVariant.LEAD
}

// the entry no.lotek.ParagraphVariant.MUTED
fun ParagraphVariant_2() {
    val entry: no.lotek.ParagraphVariant = no.lotek.ParagraphVariant.MUTED
}

// no.lotek.ParagraphVariant.toString, every parameter by name
fun ParagraphVariant_3() {
    val result: kotlin.String = released.given<no.lotek.ParagraphVariant>().toString()
}

// the property value
fun ParagraphVariant_4() {
    val value: kotlin.String = released.given<no.lotek.ParagraphVariant>().value
}

// no.lotek.ParagraphVariant.Companion.of, every parameter by name
fun ParagraphVariant_5() {
    val result: no.lotek.ParagraphVariant? = no.lotek.ParagraphVariant.of(value = released.given<kotlin.String>())
}
