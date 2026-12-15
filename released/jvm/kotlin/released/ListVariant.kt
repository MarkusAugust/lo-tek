@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// the entry no.lotek.ListVariant.DEFAULT
fun ListVariant_0() {
    val entry: no.lotek.ListVariant = no.lotek.ListVariant.DEFAULT
}

// the entry no.lotek.ListVariant.PLAIN
fun ListVariant_1() {
    val entry: no.lotek.ListVariant = no.lotek.ListVariant.PLAIN
}

// the entry no.lotek.ListVariant.DIVIDED
fun ListVariant_2() {
    val entry: no.lotek.ListVariant = no.lotek.ListVariant.DIVIDED
}

// no.lotek.ListVariant.toString, every parameter by name
fun ListVariant_3() {
    val result: kotlin.String = released.given<no.lotek.ListVariant>().toString()
}

// the property value
fun ListVariant_4() {
    val value: kotlin.String = released.given<no.lotek.ListVariant>().value
}

// no.lotek.ListVariant.Companion.of, every parameter by name
fun ListVariant_5() {
    val result: no.lotek.ListVariant? = no.lotek.ListVariant.of(value = released.given<kotlin.String>())
}
