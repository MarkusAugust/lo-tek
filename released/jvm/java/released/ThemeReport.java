package released;

/** Uses every public member of `no.lotek.ThemeReport` as Java sees it. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class ThemeReport {

    @released.Uses("no.lotek.ThemeReport.equals(Ljava/lang/Object;)Z")
    public static void use0() {
        boolean result = ((no.lotek.ThemeReport) null).equals((java.lang.Object) null);
    }

    @released.Uses("no.lotek.ThemeReport.getBlocks()I")
    public static void use1() {
        int result = ((no.lotek.ThemeReport) null).getBlocks();
    }

    @released.Uses("no.lotek.ThemeReport.getDeclarations()I")
    public static void use2() {
        int result = ((no.lotek.ThemeReport) null).getDeclarations();
    }

    @released.Uses("no.lotek.ThemeReport.getOthers()I")
    public static void use3() {
        int result = ((no.lotek.ThemeReport) null).getOthers();
    }

    @released.Uses("no.lotek.ThemeReport.getProblems()Ljava/util/List;")
    public static void use4() {
        java.util.List<no.lotek.ThemeProblem> result = ((no.lotek.ThemeReport) null).getProblems();
    }

    @released.Uses("no.lotek.ThemeReport.getPromises()I")
    public static void use5() {
        int result = ((no.lotek.ThemeReport) null).getPromises();
    }

    @released.Uses("no.lotek.ThemeReport.getVerdict()Lno/lotek/ThemeVerdict;")
    public static void use6() {
        no.lotek.ThemeVerdict result = ((no.lotek.ThemeReport) null).getVerdict();
    }

    @released.Uses("no.lotek.ThemeReport.hashCode()I")
    public static void use7() {
        int result = ((no.lotek.ThemeReport) null).hashCode();
    }

    @released.Uses("no.lotek.ThemeReport.toString()Ljava/lang/String;")
    public static void use8() {
        java.lang.String result = ((no.lotek.ThemeReport) null).toString();
    }
}
