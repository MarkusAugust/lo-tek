package released;

/** Uses every public member of `no.lotek.ManifestElement` as Java sees it. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class ManifestElement {

    @released.Uses("no.lotek.ManifestElement.equals(Ljava/lang/Object;)Z")
    public static void use0() {
        boolean result = ((no.lotek.ManifestElement) null).equals((java.lang.Object) null);
    }

    @released.Uses("no.lotek.ManifestElement.getAttributes()Ljava/util/Map;")
    public static void use1() {
        java.util.Map<java.lang.String, no.lotek.ManifestAttribute> result = ((no.lotek.ManifestElement) null).getAttributes();
    }

    @released.Uses("no.lotek.ManifestElement.getDescription()Ljava/lang/String;")
    public static void use2() {
        java.lang.String result = ((no.lotek.ManifestElement) null).getDescription();
    }

    @released.Uses("no.lotek.ManifestElement.getEvents()Ljava/util/Map;")
    public static void use3() {
        java.util.Map<java.lang.String, no.lotek.ManifestElementEvent> result = ((no.lotek.ManifestElement) null).getEvents();
    }

    @released.Uses("no.lotek.ManifestElement.getGeneratedIds()Ljava/util/List;")
    public static void use4() {
        java.util.List<java.lang.String> result = ((no.lotek.ManifestElement) null).getGeneratedIds();
    }

    @released.Uses("no.lotek.ManifestElement.getLink()Ljava/lang/String;")
    public static void use5() {
        java.lang.String result = ((no.lotek.ManifestElement) null).getLink();
    }

    @released.Uses("no.lotek.ManifestElement.getNamed()Lno/lotek/ManifestName;")
    public static void use6() {
        no.lotek.ManifestName result = ((no.lotek.ManifestElement) null).getNamed();
    }

    @released.Uses("no.lotek.ManifestElement.getParts()Ljava/util/Map;")
    public static void use7() {
        java.util.Map<java.lang.String, no.lotek.ManifestPart> result = ((no.lotek.ManifestElement) null).getParts();
    }

    @released.Uses("no.lotek.ManifestElement.getRemoved()Ljava/util/Map;")
    public static void use8() {
        java.util.Map<java.lang.String, java.lang.String> result = ((no.lotek.ManifestElement) null).getRemoved();
    }

    @released.Uses("no.lotek.ManifestElement.getTag()Ljava/lang/String;")
    public static void use9() {
        java.lang.String result = ((no.lotek.ManifestElement) null).getTag();
    }

    @released.Uses("no.lotek.ManifestElement.getTexts()Ljava/util/Map;")
    public static void use10() {
        java.util.Map<java.lang.String, no.lotek.ManifestDefaultText> result = ((no.lotek.ManifestElement) null).getTexts();
    }

    @released.Uses("no.lotek.ManifestElement.hashCode()I")
    public static void use11() {
        int result = ((no.lotek.ManifestElement) null).hashCode();
    }

    @released.Uses("no.lotek.ManifestElement.toString()Ljava/lang/String;")
    public static void use12() {
        java.lang.String result = ((no.lotek.ManifestElement) null).toString();
    }
}
