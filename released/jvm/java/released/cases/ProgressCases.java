package released.cases;

/** The released cases of `Lt.progress`, called by position as Java calls them. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class ProgressCases {

    /** progress({}) */
    public static Object case766() {
        return no.lotek.Lt.progress();
    }

    /** progress({"value":0}) */
    public static Object case767() {
        return no.lotek.Lt.progress((java.lang.Number) 0);
    }

    /** progress({"value":1}) */
    public static Object case768() {
        return no.lotek.Lt.progress((java.lang.Number) 1);
    }

    /** progress({"value":3}) */
    public static Object case769() {
        return no.lotek.Lt.progress((java.lang.Number) 3);
    }

    /** progress({"max":0}) */
    public static Object case770() {
        return no.lotek.Lt.progress((java.lang.Number) null, (java.lang.Number) 0);
    }

    /** progress({"max":1}) */
    public static Object case771() {
        return no.lotek.Lt.progress((java.lang.Number) null, (java.lang.Number) 1);
    }

    /** progress({"max":3}) */
    public static Object case772() {
        return no.lotek.Lt.progress((java.lang.Number) null, (java.lang.Number) 3);
    }

    /** progress({"color":"success"}) */
    public static Object case773() {
        return no.lotek.Lt.progress((java.lang.Number) null, (java.lang.Number) null, no.lotek.ProgressColor.SUCCESS);
    }

    /** progress({"color":"warning"}) */
    public static Object case774() {
        return no.lotek.Lt.progress((java.lang.Number) null, (java.lang.Number) null, no.lotek.ProgressColor.WARNING);
    }

    /** progress({"color":"danger"}) */
    public static Object case775() {
        return no.lotek.Lt.progress((java.lang.Number) null, (java.lang.Number) null, no.lotek.ProgressColor.DANGER);
    }

    /** progress({"label":"x"}) */
    public static Object case776() {
        return no.lotek.Lt.progress((java.lang.Number) null, (java.lang.Number) null, (no.lotek.ProgressColor) null, "x");
    }

    /** progress({"label":"a b"}) */
    public static Object case777() {
        return no.lotek.Lt.progress((java.lang.Number) null, (java.lang.Number) null, (no.lotek.ProgressColor) null, "a b");
    }

    /** progress({"label":""}) */
    public static Object case778() {
        return no.lotek.Lt.progress((java.lang.Number) null, (java.lang.Number) null, (no.lotek.ProgressColor) null, "");
    }

    /** progress({"valueText":"x"}) */
    public static Object case779() {
        return no.lotek.Lt.progress((java.lang.Number) null, (java.lang.Number) null, (no.lotek.ProgressColor) null, (java.lang.String) null, "x");
    }

    /** progress({"valueText":"a b"}) */
    public static Object case780() {
        return no.lotek.Lt.progress((java.lang.Number) null, (java.lang.Number) null, (no.lotek.ProgressColor) null, (java.lang.String) null, "a b");
    }

    /** progress({"valueText":""}) */
    public static Object case781() {
        return no.lotek.Lt.progress((java.lang.Number) null, (java.lang.Number) null, (no.lotek.ProgressColor) null, (java.lang.String) null, "");
    }
}
