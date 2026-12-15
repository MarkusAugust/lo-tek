@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// no.lotek.FieldParts.toMap, every parameter by name
fun FieldParts_0() {
    val result: kotlin.collections.Map<kotlin.String, kotlin.Any> = released.given<no.lotek.FieldParts>().toMap()
}

// no.lotek.FieldParts.equals, every parameter by name
fun FieldParts_1() {
    val result: kotlin.Boolean = released.given<no.lotek.FieldParts>().equals(other = released.given<kotlin.Any?>())
}

// no.lotek.FieldParts.hashCode, every parameter by name
fun FieldParts_2() {
    val result: kotlin.Int = released.given<no.lotek.FieldParts>().hashCode()
}

// no.lotek.FieldParts.toString, every parameter by name
fun FieldParts_3() {
    val result: kotlin.String = released.given<no.lotek.FieldParts>().toString()
}

// the property label
fun FieldParts_4() {
    val value: no.lotek.Attributes = released.given<no.lotek.FieldParts>().label
}

// the property control
fun FieldParts_5() {
    val value: no.lotek.Attributes = released.given<no.lotek.FieldParts>().control
}

// the property help
fun FieldParts_6() {
    val value: no.lotek.Attributes = released.given<no.lotek.FieldParts>().help
}

// the property error
fun FieldParts_7() {
    val value: no.lotek.Attributes = released.given<no.lotek.FieldParts>().error
}

// the property warning
fun FieldParts_8() {
    val value: no.lotek.Attributes = released.given<no.lotek.FieldParts>().warning
}

// the property state
fun FieldParts_9() {
    val value: no.lotek.FieldState = released.given<no.lotek.FieldParts>().state
}
