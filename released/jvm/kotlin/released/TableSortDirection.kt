@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// the entry no.lotek.TableSortDirection.ASCENDING
fun TableSortDirection_0() {
    val entry: no.lotek.TableSortDirection = no.lotek.TableSortDirection.ASCENDING
}

// the entry no.lotek.TableSortDirection.DESCENDING
fun TableSortDirection_1() {
    val entry: no.lotek.TableSortDirection = no.lotek.TableSortDirection.DESCENDING
}

// no.lotek.TableSortDirection.toString, every parameter by name
fun TableSortDirection_2() {
    val result: kotlin.String = released.given<no.lotek.TableSortDirection>().toString()
}

// the property value
fun TableSortDirection_3() {
    val value: kotlin.String = released.given<no.lotek.TableSortDirection>().value
}

// no.lotek.TableSortDirection.Companion.of, every parameter by name
fun TableSortDirection_4() {
    val result: no.lotek.TableSortDirection? = no.lotek.TableSortDirection.of(value = released.given<kotlin.String>())
}
