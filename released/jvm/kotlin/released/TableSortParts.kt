@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// no.lotek.TableSortParts.toMap, every parameter by name
fun TableSortParts_0() {
    val result: kotlin.collections.Map<kotlin.String, kotlin.Any> = released.given<no.lotek.TableSortParts>().toMap()
}

// no.lotek.TableSortParts.equals, every parameter by name
fun TableSortParts_1() {
    val result: kotlin.Boolean = released.given<no.lotek.TableSortParts>().equals(other = released.given<kotlin.Any?>())
}

// no.lotek.TableSortParts.hashCode, every parameter by name
fun TableSortParts_2() {
    val result: kotlin.Int = released.given<no.lotek.TableSortParts>().hashCode()
}

// no.lotek.TableSortParts.toString, every parameter by name
fun TableSortParts_3() {
    val result: kotlin.String = released.given<no.lotek.TableSortParts>().toString()
}

// the property header
fun TableSortParts_4() {
    val value: no.lotek.Attributes = released.given<no.lotek.TableSortParts>().header
}

// the property button
fun TableSortParts_5() {
    val value: no.lotek.Attributes = released.given<no.lotek.TableSortParts>().button
}
