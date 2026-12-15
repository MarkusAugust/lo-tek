package released;

/** Uses every public member of `no.lotek.Manifest` as Java sees it. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class Manifest {

    @released.Uses("no.lotek.Manifest.Companion:Lno/lotek/Manifest$Companion;")
    public static void use0() {
        no.lotek.Manifest.Companion value = no.lotek.Manifest.Companion;
    }

    @released.Uses("no.lotek.Manifest.SCHEMA_VERSION:I")
    public static void use1() {
        int value = no.lotek.Manifest.SCHEMA_VERSION;
    }

    @released.Uses("no.lotek.Manifest.equals(Ljava/lang/Object;)Z")
    public static void use2() {
        boolean result = ((no.lotek.Manifest) null).equals((java.lang.Object) null);
    }

    @released.Uses("no.lotek.Manifest.getAttributes()Ljava/util/Map;")
    public static void use3() {
        java.util.Map<java.lang.String, no.lotek.ManifestGlobalAttribute> result = ((no.lotek.Manifest) null).getAttributes();
    }

    @released.Uses("no.lotek.Manifest.getBuilders()Ljava/util/List;")
    public static void use4() {
        java.util.List<no.lotek.ManifestBuilder> result = ((no.lotek.Manifest) null).getBuilders();
    }

    @released.Uses("no.lotek.Manifest.getClasses()Ljava/util/Map;")
    public static void use5() {
        java.util.Map<java.lang.String, no.lotek.ManifestClass> result = ((no.lotek.Manifest) null).getClasses();
    }

    @released.Uses("no.lotek.Manifest.getElements()Ljava/util/Map;")
    public static void use6() {
        java.util.Map<java.lang.String, no.lotek.ManifestElement> result = ((no.lotek.Manifest) null).getElements();
    }

    @released.Uses("no.lotek.Manifest.getRulebooks()Lno/lotek/ManifestRulebooks;")
    public static void use7() {
        no.lotek.ManifestRulebooks result = ((no.lotek.Manifest) null).getRulebooks();
    }

    @released.Uses("no.lotek.Manifest.getTextLanguage()Ljava/lang/String;")
    public static void use8() {
        java.lang.String result = ((no.lotek.Manifest) null).getTextLanguage();
    }

    @released.Uses("no.lotek.Manifest.getTokens()Lno/lotek/ManifestTokens;")
    public static void use9() {
        no.lotek.ManifestTokens result = ((no.lotek.Manifest) null).getTokens();
    }

    @released.Uses("no.lotek.Manifest.getVersion()Ljava/lang/String;")
    public static void use10() {
        java.lang.String result = ((no.lotek.Manifest) null).getVersion();
    }

    @released.Uses("no.lotek.Manifest.hashCode()I")
    public static void use11() {
        int result = ((no.lotek.Manifest) null).hashCode();
    }

    @released.Uses("no.lotek.Manifest.toString()Ljava/lang/String;")
    public static void use12() {
        java.lang.String result = ((no.lotek.Manifest) null).toString();
    }
}
