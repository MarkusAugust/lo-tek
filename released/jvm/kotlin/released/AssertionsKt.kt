@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

import no.lotek.assertLotek
import no.lotek.assertLotekRendered

// no.lotek.assertLotek, every parameter by name
fun AssertionsKt_0() {
    assertLotek(html = released.given<kotlin.String>(), fragment = released.given<kotlin.Boolean>(), css = released.given<kotlin.collections.List<kotlin.String>?>(), manifest = released.given<kotlin.String?>())
}

// no.lotek.assertLotek, only the required parameters
fun AssertionsKt_1() {
    assertLotek(html = released.given<kotlin.String>())
}

// no.lotek.assertLotekRendered, every parameter by name
fun AssertionsKt_2() {
    assertLotekRendered(evaluate = released.given<kotlin.Function1<kotlin.String, kotlin.Any?>>())
}

// no.lotek.assertLotekRendered, every parameter by name
fun AssertionsKt_3() {
    assertLotekRendered(manifest = released.given<kotlin.String>(), evaluate = released.given<kotlin.Function1<kotlin.String, kotlin.Any?>>())
}
