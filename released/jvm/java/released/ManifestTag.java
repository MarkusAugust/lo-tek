package released;

/** Uses every public member of `no.lotek.ManifestTag` as Java sees it. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class ManifestTag {

    @released.Uses("no.lotek.ManifestTag.equals(Ljava/lang/Object;)Z")
    public static void use0() {
        boolean result = ((no.lotek.ManifestTag) null).equals((java.lang.Object) null);
    }

    @released.Uses("no.lotek.ManifestTag.getAttributes()Ljava/util/Map;")
    public static void use1() {
        java.util.Map<java.lang.String, java.util.List<java.lang.String>> result = ((no.lotek.ManifestTag) null).getAttributes();
    }

    @released.Uses("no.lotek.ManifestTag.getRequires()Ljava/util/List;")
    public static void use2() {
        java.util.List<java.lang.String> result = ((no.lotek.ManifestTag) null).getRequires();
    }

    @released.Uses("no.lotek.ManifestTag.getTag()Ljava/lang/String;")
    public static void use3() {
        java.lang.String result = ((no.lotek.ManifestTag) null).getTag();
    }

    @released.Uses("no.lotek.ManifestTag.hashCode()I")
    public static void use4() {
        int result = ((no.lotek.ManifestTag) null).hashCode();
    }

    @released.Uses("no.lotek.ManifestTag.toString()Ljava/lang/String;")
    public static void use5() {
        java.lang.String result = ((no.lotek.ManifestTag) null).toString();
    }
}
