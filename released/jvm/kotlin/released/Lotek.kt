@file:Suppress("DEPRECATION", "UNUSED_VARIABLE", "UNUSED_PARAMETER", "REDUNDANT_SPREAD_OPERATOR_IN_NAMED_FORM_IN_FUNCTION")

// Uses every public declaration in this part of LO-TEK as Kotlin sees it. Written by `writeReleased`; do not edit.
package released

// no.lotek.Lotek.diagnoseMarkup, every parameter by name
fun Lotek_0() {
    val result: kotlin.collections.List<no.lotek.Finding> = no.lotek.Lotek.diagnoseMarkup(html = released.given<kotlin.String>(), css = released.given<kotlin.collections.List<kotlin.String>?>(), manifest = released.given<kotlin.String?>())
}

// no.lotek.Lotek.diagnoseMarkup, only the required parameters
fun Lotek_1() {
    val result: kotlin.collections.List<no.lotek.Finding> = no.lotek.Lotek.diagnoseMarkup(html = released.given<kotlin.String>())
}

// no.lotek.Lotek.diagnosePage, every parameter by name
fun Lotek_2() {
    val result: kotlin.collections.List<no.lotek.Finding> = no.lotek.Lotek.diagnosePage(html = released.given<kotlin.String>(), css = released.given<kotlin.collections.List<kotlin.String>?>(), manifest = released.given<kotlin.String?>())
}

// no.lotek.Lotek.diagnosePage, only the required parameters
fun Lotek_3() {
    val result: kotlin.collections.List<no.lotek.Finding> = no.lotek.Lotek.diagnosePage(html = released.given<kotlin.String>())
}

// no.lotek.Lotek.diagnoseRendered, every parameter by name
fun Lotek_4() {
    val result: kotlin.collections.List<no.lotek.Finding> = no.lotek.Lotek.diagnoseRendered(rendered = released.given<kotlin.collections.Map<*, *>>(), manifest = released.given<kotlin.String?>())
}

// no.lotek.Lotek.diagnoseRendered, only the required parameters
fun Lotek_5() {
    val result: kotlin.collections.List<no.lotek.Finding> = no.lotek.Lotek.diagnoseRendered(rendered = released.given<kotlin.collections.Map<*, *>>())
}

// no.lotek.Lotek.checkRecipe, every parameter by name
fun Lotek_6() {
    val result: kotlin.collections.List<no.lotek.RecipeProblem> = no.lotek.Lotek.checkRecipe(recipe = released.given<kotlin.String>())
}

// no.lotek.Lotek.recipeValues, every parameter by name
fun Lotek_7() {
    val result: kotlin.collections.List<no.lotek.RecipeValue> = no.lotek.Lotek.recipeValues(recipe = released.given<kotlin.String>())
}

// no.lotek.Lotek.buildTheme, every parameter by name
fun Lotek_8() {
    val result: no.lotek.Theme = no.lotek.Lotek.buildTheme(recipe = released.given<kotlin.String>())
}

// no.lotek.Lotek.recipeBrands, every parameter by name
fun Lotek_9() {
    val result: kotlin.collections.List<no.lotek.ThemeBrand> = no.lotek.Lotek.recipeBrands(recipe = released.given<kotlin.String>())
}

// no.lotek.Lotek.suggestPalettes, every parameter by name
fun Lotek_10() {
    val result: no.lotek.ThemePalettes? = no.lotek.Lotek.suggestPalettes(recipe = released.given<kotlin.String>())
}

// no.lotek.Lotek.inspectTheme, every parameter by name
fun Lotek_11() {
    val result: no.lotek.ThemeReport = no.lotek.Lotek.inspectTheme(css = released.given<kotlin.String>())
}

// no.lotek.Lotek.checkTheme, every parameter by name
fun Lotek_12() {
    val result: kotlin.collections.List<no.lotek.ThemeProblem> = no.lotek.Lotek.checkTheme(css = released.given<kotlin.String>())
}

// no.lotek.Lotek.inspectStyles, every parameter by name
fun Lotek_13() {
    val result: no.lotek.StylesReport = no.lotek.Lotek.inspectStyles(css = released.given<kotlin.String>())
}

// no.lotek.Lotek.complete, every parameter by name
fun Lotek_14() {
    val result: kotlin.collections.List<no.lotek.Suggestion> = no.lotek.Lotek.complete(text = released.given<kotlin.String>(), offset = released.given<kotlin.Int>(), html = released.given<kotlin.Boolean>(), manifest = released.given<kotlin.String?>())
}

// no.lotek.Lotek.complete, only the required parameters
fun Lotek_15() {
    val result: kotlin.collections.List<no.lotek.Suggestion> = no.lotek.Lotek.complete(text = released.given<kotlin.String>(), offset = released.given<kotlin.Int>())
}

// no.lotek.Lotek.hover, every parameter by name
fun Lotek_16() {
    val result: no.lotek.Hover? = no.lotek.Lotek.hover(text = released.given<kotlin.String>(), offset = released.given<kotlin.Int>(), html = released.given<kotlin.Boolean>(), manifest = released.given<kotlin.String?>())
}

// no.lotek.Lotek.hover, only the required parameters
fun Lotek_17() {
    val result: no.lotek.Hover? = no.lotek.Lotek.hover(text = released.given<kotlin.String>(), offset = released.given<kotlin.Int>())
}

// the property READ_RENDERED_PAGE
fun Lotek_18() {
    val value: kotlin.String = no.lotek.Lotek.READ_RENDERED_PAGE
}

// the property manifest
fun Lotek_19() {
    val value: no.lotek.Manifest = no.lotek.Lotek.manifest
}
