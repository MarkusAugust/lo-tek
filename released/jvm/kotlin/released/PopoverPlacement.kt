@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// the entry no.lotek.PopoverPlacement.BOTTOM_START
fun PopoverPlacement_0() {
    val entry: no.lotek.PopoverPlacement = no.lotek.PopoverPlacement.BOTTOM_START
}

// the entry no.lotek.PopoverPlacement.BOTTOM_END
fun PopoverPlacement_1() {
    val entry: no.lotek.PopoverPlacement = no.lotek.PopoverPlacement.BOTTOM_END
}

// the entry no.lotek.PopoverPlacement.TOP_START
fun PopoverPlacement_2() {
    val entry: no.lotek.PopoverPlacement = no.lotek.PopoverPlacement.TOP_START
}

// the entry no.lotek.PopoverPlacement.TOP_END
fun PopoverPlacement_3() {
    val entry: no.lotek.PopoverPlacement = no.lotek.PopoverPlacement.TOP_END
}

// no.lotek.PopoverPlacement.toString, every parameter by name
fun PopoverPlacement_4() {
    val result: kotlin.String = released.given<no.lotek.PopoverPlacement>().toString()
}

// the property value
fun PopoverPlacement_5() {
    val value: kotlin.String = released.given<no.lotek.PopoverPlacement>().value
}

// no.lotek.PopoverPlacement.Companion.of, every parameter by name
fun PopoverPlacement_6() {
    val result: no.lotek.PopoverPlacement? = no.lotek.PopoverPlacement.of(value = released.given<kotlin.String>())
}
