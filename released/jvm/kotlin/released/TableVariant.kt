@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// the entry no.lotek.TableVariant.DEFAULT
fun TableVariant_0() {
    val entry: no.lotek.TableVariant = no.lotek.TableVariant.DEFAULT
}

// the entry no.lotek.TableVariant.STRIPED
fun TableVariant_1() {
    val entry: no.lotek.TableVariant = no.lotek.TableVariant.STRIPED
}

// no.lotek.TableVariant.toString, every parameter by name
fun TableVariant_2() {
    val result: kotlin.String = released.given<no.lotek.TableVariant>().toString()
}

// the property value
fun TableVariant_3() {
    val value: kotlin.String = released.given<no.lotek.TableVariant>().value
}

// no.lotek.TableVariant.Companion.of, every parameter by name
fun TableVariant_4() {
    val result: no.lotek.TableVariant? = no.lotek.TableVariant.of(value = released.given<kotlin.String>())
}
