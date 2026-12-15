package released;

/** Uses every public member of `no.lotek.Lotek` as Java sees it. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class Lotek {

    @released.Uses("no.lotek.Lotek.INSTANCE:Lno/lotek/Lotek;")
    public static void use0() {
        no.lotek.Lotek value = no.lotek.Lotek.INSTANCE;
    }

    @released.Uses("no.lotek.Lotek.READ_RENDERED_PAGE:Ljava/lang/String;")
    public static void use1() {
        java.lang.String value = no.lotek.Lotek.READ_RENDERED_PAGE;
    }

    @released.Uses("no.lotek.Lotek.buildTheme(Ljava/lang/String;)Lno/lotek/Theme;")
    public static void use2() {
        no.lotek.Theme result = ((no.lotek.Lotek) null).buildTheme((java.lang.String) null);
    }

    @released.Uses("no.lotek.Lotek.checkRecipe(Ljava/lang/String;)Ljava/util/List;")
    public static void use3() {
        java.util.List<no.lotek.RecipeProblem> result = ((no.lotek.Lotek) null).checkRecipe((java.lang.String) null);
    }

    @released.Uses("no.lotek.Lotek.checkTheme(Ljava/lang/String;)Ljava/util/List;")
    public static void use4() {
        java.util.List<no.lotek.ThemeProblem> result = ((no.lotek.Lotek) null).checkTheme((java.lang.String) null);
    }

    @released.Uses("no.lotek.Lotek.complete(Ljava/lang/String;IZLjava/lang/String;)Ljava/util/List;")
    public static void use5() {
        java.util.List<no.lotek.Suggestion> result = ((no.lotek.Lotek) null).complete((java.lang.String) null, (int) 0, false, (java.lang.String) null);
    }

    @released.Uses("no.lotek.Lotek.diagnoseMarkup(Ljava/lang/String;Ljava/util/List;Ljava/lang/String;)Ljava/util/List;")
    public static void use6() {
        java.util.List<no.lotek.Finding> result = ((no.lotek.Lotek) null).diagnoseMarkup((java.lang.String) null, (java.util.List<java.lang.String>) null, (java.lang.String) null);
    }

    @released.Uses("no.lotek.Lotek.diagnosePage(Ljava/lang/String;Ljava/util/List;Ljava/lang/String;)Ljava/util/List;")
    public static void use7() {
        java.util.List<no.lotek.Finding> result = ((no.lotek.Lotek) null).diagnosePage((java.lang.String) null, (java.util.List<java.lang.String>) null, (java.lang.String) null);
    }

    @released.Uses("no.lotek.Lotek.diagnoseRendered(Ljava/util/Map;Ljava/lang/String;)Ljava/util/List;")
    public static void use8() {
        java.util.List<no.lotek.Finding> result = ((no.lotek.Lotek) null).diagnoseRendered((java.util.Map<?, ?>) null, (java.lang.String) null);
    }

    @released.Uses("no.lotek.Lotek.getManifest()Lno/lotek/Manifest;")
    public static void use9() {
        no.lotek.Manifest result = ((no.lotek.Lotek) null).getManifest();
    }

    @released.Uses("no.lotek.Lotek.hover(Ljava/lang/String;IZLjava/lang/String;)Lno/lotek/Hover;")
    public static void use10() {
        no.lotek.Hover result = ((no.lotek.Lotek) null).hover((java.lang.String) null, (int) 0, false, (java.lang.String) null);
    }

    @released.Uses("no.lotek.Lotek.inspectStyles(Ljava/lang/String;)Lno/lotek/StylesReport;")
    public static void use11() {
        no.lotek.StylesReport result = ((no.lotek.Lotek) null).inspectStyles((java.lang.String) null);
    }

    @released.Uses("no.lotek.Lotek.inspectTheme(Ljava/lang/String;)Lno/lotek/ThemeReport;")
    public static void use12() {
        no.lotek.ThemeReport result = ((no.lotek.Lotek) null).inspectTheme((java.lang.String) null);
    }

    @released.Uses("no.lotek.Lotek.recipeBrands(Ljava/lang/String;)Ljava/util/List;")
    public static void use13() {
        java.util.List<no.lotek.ThemeBrand> result = ((no.lotek.Lotek) null).recipeBrands((java.lang.String) null);
    }

    @released.Uses("no.lotek.Lotek.recipeValues(Ljava/lang/String;)Ljava/util/List;")
    public static void use14() {
        java.util.List<no.lotek.RecipeValue> result = ((no.lotek.Lotek) null).recipeValues((java.lang.String) null);
    }

    @released.Uses("no.lotek.Lotek.suggestPalettes(Ljava/lang/String;)Lno/lotek/ThemePalettes;")
    public static void use15() {
        no.lotek.ThemePalettes result = ((no.lotek.Lotek) null).suggestPalettes((java.lang.String) null);
    }
}
