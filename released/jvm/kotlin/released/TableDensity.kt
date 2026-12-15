@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// the entry no.lotek.TableDensity.DEFAULT
fun TableDensity_0() {
    val entry: no.lotek.TableDensity = no.lotek.TableDensity.DEFAULT
}

// the entry no.lotek.TableDensity.COMPACT
fun TableDensity_1() {
    val entry: no.lotek.TableDensity = no.lotek.TableDensity.COMPACT
}

// no.lotek.TableDensity.toString, every parameter by name
fun TableDensity_2() {
    val result: kotlin.String = released.given<no.lotek.TableDensity>().toString()
}

// the property value
fun TableDensity_3() {
    val value: kotlin.String = released.given<no.lotek.TableDensity>().value
}

// no.lotek.TableDensity.Companion.of, every parameter by name
fun TableDensity_4() {
    val result: no.lotek.TableDensity? = no.lotek.TableDensity.of(value = released.given<kotlin.String>())
}
