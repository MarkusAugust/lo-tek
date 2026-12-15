package released;

/** Uses every public member of `no.lotek.Theme` as Java sees it. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class Theme {

    @released.Uses("no.lotek.Theme.equals(Ljava/lang/Object;)Z")
    public static void use0() {
        boolean result = ((no.lotek.Theme) null).equals((java.lang.Object) null);
    }

    @released.Uses("no.lotek.Theme.getBrands()Ljava/util/List;")
    public static void use1() {
        java.util.List<no.lotek.ThemeBrand> result = ((no.lotek.Theme) null).getBrands();
    }

    @released.Uses("no.lotek.Theme.getCss()Ljava/lang/String;")
    public static void use2() {
        java.lang.String result = ((no.lotek.Theme) null).getCss();
    }

    @released.Uses("no.lotek.Theme.getDark()Ljava/util/Map;")
    public static void use3() {
        java.util.Map<java.lang.String, java.lang.String> result = ((no.lotek.Theme) null).getDark();
    }

    @released.Uses("no.lotek.Theme.getLight()Ljava/util/Map;")
    public static void use4() {
        java.util.Map<java.lang.String, java.lang.String> result = ((no.lotek.Theme) null).getLight();
    }

    @released.Uses("no.lotek.Theme.getViolations()Ljava/util/List;")
    public static void use5() {
        java.util.List<no.lotek.ThemeViolation> result = ((no.lotek.Theme) null).getViolations();
    }

    @released.Uses("no.lotek.Theme.hashCode()I")
    public static void use6() {
        int result = ((no.lotek.Theme) null).hashCode();
    }

    @released.Uses("no.lotek.Theme.toString()Ljava/lang/String;")
    public static void use7() {
        java.lang.String result = ((no.lotek.Theme) null).toString();
    }
}
