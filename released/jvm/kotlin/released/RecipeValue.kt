@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// no.lotek.RecipeValue.equals, every parameter by name
fun RecipeValue_0() {
    val result: kotlin.Boolean = released.given<no.lotek.RecipeValue>().equals(other = released.given<kotlin.Any?>())
}

// no.lotek.RecipeValue.hashCode, every parameter by name
fun RecipeValue_1() {
    val result: kotlin.Int = released.given<no.lotek.RecipeValue>().hashCode()
}

// no.lotek.RecipeValue.toString, every parameter by name
fun RecipeValue_2() {
    val result: kotlin.String = released.given<no.lotek.RecipeValue>().toString()
}

// the property path
fun RecipeValue_3() {
    val value: kotlin.collections.List<kotlin.String> = released.given<no.lotek.RecipeValue>().path
}

// the property text
fun RecipeValue_4() {
    val value: kotlin.String = released.given<no.lotek.RecipeValue>().text
}
