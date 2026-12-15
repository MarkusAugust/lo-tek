@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// the entry no.lotek.AccordionVariant.DEFAULT
fun AccordionVariant_0() {
    val entry: no.lotek.AccordionVariant = no.lotek.AccordionVariant.DEFAULT
}

// the entry no.lotek.AccordionVariant.PLAIN
fun AccordionVariant_1() {
    val entry: no.lotek.AccordionVariant = no.lotek.AccordionVariant.PLAIN
}

// the entry no.lotek.AccordionVariant.GHOST
fun AccordionVariant_2() {
    val entry: no.lotek.AccordionVariant = no.lotek.AccordionVariant.GHOST
}

// no.lotek.AccordionVariant.toString, every parameter by name
fun AccordionVariant_3() {
    val result: kotlin.String = released.given<no.lotek.AccordionVariant>().toString()
}

// the property value
fun AccordionVariant_4() {
    val value: kotlin.String = released.given<no.lotek.AccordionVariant>().value
}

// no.lotek.AccordionVariant.Companion.of, every parameter by name
fun AccordionVariant_5() {
    val result: no.lotek.AccordionVariant? = no.lotek.AccordionVariant.of(value = released.given<kotlin.String>())
}
