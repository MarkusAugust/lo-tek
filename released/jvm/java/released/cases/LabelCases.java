package released.cases;

/** The released cases of `Lt.label`, called by position as Java calls them. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class LabelCases {

    /** label({}) */
    public static Object case602() {
        return no.lotek.Lt.label();
    }

    /** label({"required":"symbol"}) */
    public static Object case603() {
        return no.lotek.Lt.label(no.lotek.RequiredMarker.SYMBOL);
    }

    /** label({"required":"text"}) */
    public static Object case604() {
        return no.lotek.Lt.label(no.lotek.RequiredMarker.TEXT);
    }

    /** label({"optional":false}) */
    public static Object case605() {
        return no.lotek.Lt.label((no.lotek.RequiredMarker) null, java.lang.Boolean.FALSE);
    }

    /** label({"optional":true}) */
    public static Object case606() {
        return no.lotek.Lt.label((no.lotek.RequiredMarker) null, java.lang.Boolean.TRUE);
    }

    /** label({"disabled":false}) */
    public static Object case607() {
        return no.lotek.Lt.label((no.lotek.RequiredMarker) null, (java.lang.Boolean) null, java.lang.Boolean.FALSE);
    }

    /** label({"disabled":true}) */
    public static Object case608() {
        return no.lotek.Lt.label((no.lotek.RequiredMarker) null, (java.lang.Boolean) null, java.lang.Boolean.TRUE);
    }

    /** label({"optional":false,"disabled":false}) */
    public static Object case609() {
        return no.lotek.Lt.label((no.lotek.RequiredMarker) null, java.lang.Boolean.FALSE, java.lang.Boolean.FALSE);
    }

    /** label({"optional":false,"disabled":true}) */
    public static Object case610() {
        return no.lotek.Lt.label((no.lotek.RequiredMarker) null, java.lang.Boolean.FALSE, java.lang.Boolean.TRUE);
    }

    /** label({"optional":true,"disabled":false}) */
    public static Object case611() {
        return no.lotek.Lt.label((no.lotek.RequiredMarker) null, java.lang.Boolean.TRUE, java.lang.Boolean.FALSE);
    }

    /** label({"optional":true,"disabled":true}) */
    public static Object case612() {
        return no.lotek.Lt.label((no.lotek.RequiredMarker) null, java.lang.Boolean.TRUE, java.lang.Boolean.TRUE);
    }

    /** label({"required":"symbol","disabled":false}) */
    public static Object case613() {
        return no.lotek.Lt.label(no.lotek.RequiredMarker.SYMBOL, (java.lang.Boolean) null, java.lang.Boolean.FALSE);
    }

    /** label({"required":"symbol","disabled":true}) */
    public static Object case614() {
        return no.lotek.Lt.label(no.lotek.RequiredMarker.SYMBOL, (java.lang.Boolean) null, java.lang.Boolean.TRUE);
    }

    /** label({"required":"symbol","optional":false}) */
    public static Object case615() {
        return no.lotek.Lt.label(no.lotek.RequiredMarker.SYMBOL, java.lang.Boolean.FALSE);
    }

    /** label({"required":"symbol","optional":false,"disabled":false}) */
    public static Object case616() {
        return no.lotek.Lt.label(no.lotek.RequiredMarker.SYMBOL, java.lang.Boolean.FALSE, java.lang.Boolean.FALSE);
    }

    /** label({"required":"symbol","optional":false,"disabled":true}) */
    public static Object case617() {
        return no.lotek.Lt.label(no.lotek.RequiredMarker.SYMBOL, java.lang.Boolean.FALSE, java.lang.Boolean.TRUE);
    }

    /** label({"required":"symbol","optional":true}) */
    public static Object case618() {
        return no.lotek.Lt.label(no.lotek.RequiredMarker.SYMBOL, java.lang.Boolean.TRUE);
    }

    /** label({"required":"symbol","optional":true,"disabled":false}) */
    public static Object case619() {
        return no.lotek.Lt.label(no.lotek.RequiredMarker.SYMBOL, java.lang.Boolean.TRUE, java.lang.Boolean.FALSE);
    }

    /** label({"required":"symbol","optional":true,"disabled":true}) */
    public static Object case620() {
        return no.lotek.Lt.label(no.lotek.RequiredMarker.SYMBOL, java.lang.Boolean.TRUE, java.lang.Boolean.TRUE);
    }

    /** label({"required":"text","disabled":false}) */
    public static Object case621() {
        return no.lotek.Lt.label(no.lotek.RequiredMarker.TEXT, (java.lang.Boolean) null, java.lang.Boolean.FALSE);
    }

    /** label({"required":"text","disabled":true}) */
    public static Object case622() {
        return no.lotek.Lt.label(no.lotek.RequiredMarker.TEXT, (java.lang.Boolean) null, java.lang.Boolean.TRUE);
    }

    /** label({"required":"text","optional":false}) */
    public static Object case623() {
        return no.lotek.Lt.label(no.lotek.RequiredMarker.TEXT, java.lang.Boolean.FALSE);
    }

    /** label({"required":"text","optional":false,"disabled":false}) */
    public static Object case624() {
        return no.lotek.Lt.label(no.lotek.RequiredMarker.TEXT, java.lang.Boolean.FALSE, java.lang.Boolean.FALSE);
    }

    /** label({"required":"text","optional":false,"disabled":true}) */
    public static Object case625() {
        return no.lotek.Lt.label(no.lotek.RequiredMarker.TEXT, java.lang.Boolean.FALSE, java.lang.Boolean.TRUE);
    }

    /** label({"required":"text","optional":true}) */
    public static Object case626() {
        return no.lotek.Lt.label(no.lotek.RequiredMarker.TEXT, java.lang.Boolean.TRUE);
    }

    /** label({"required":"text","optional":true,"disabled":false}) */
    public static Object case627() {
        return no.lotek.Lt.label(no.lotek.RequiredMarker.TEXT, java.lang.Boolean.TRUE, java.lang.Boolean.FALSE);
    }

    /** label({"required":"text","optional":true,"disabled":true}) */
    public static Object case628() {
        return no.lotek.Lt.label(no.lotek.RequiredMarker.TEXT, java.lang.Boolean.TRUE, java.lang.Boolean.TRUE);
    }
}
