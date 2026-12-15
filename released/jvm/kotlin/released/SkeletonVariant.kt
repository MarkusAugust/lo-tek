@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// the entry no.lotek.SkeletonVariant.BLOCK
fun SkeletonVariant_0() {
    val entry: no.lotek.SkeletonVariant = no.lotek.SkeletonVariant.BLOCK
}

// the entry no.lotek.SkeletonVariant.TEXT
fun SkeletonVariant_1() {
    val entry: no.lotek.SkeletonVariant = no.lotek.SkeletonVariant.TEXT
}

// the entry no.lotek.SkeletonVariant.CIRCLE
fun SkeletonVariant_2() {
    val entry: no.lotek.SkeletonVariant = no.lotek.SkeletonVariant.CIRCLE
}

// no.lotek.SkeletonVariant.toString, every parameter by name
fun SkeletonVariant_3() {
    val result: kotlin.String = released.given<no.lotek.SkeletonVariant>().toString()
}

// the property value
fun SkeletonVariant_4() {
    val value: kotlin.String = released.given<no.lotek.SkeletonVariant>().value
}

// no.lotek.SkeletonVariant.Companion.of, every parameter by name
fun SkeletonVariant_5() {
    val result: no.lotek.SkeletonVariant? = no.lotek.SkeletonVariant.of(value = released.given<kotlin.String>())
}
