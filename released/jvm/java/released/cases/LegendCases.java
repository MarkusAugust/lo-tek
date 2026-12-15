package released.cases;

/** The released cases of `Lt.legend`, called by position as Java calls them. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class LegendCases {

    /** legend({}) */
    public static Object case629() {
        return no.lotek.Lt.legend();
    }

    /** legend({"required":"symbol"}) */
    public static Object case630() {
        return no.lotek.Lt.legend(no.lotek.RequiredMarker.SYMBOL);
    }

    /** legend({"required":"text"}) */
    public static Object case631() {
        return no.lotek.Lt.legend(no.lotek.RequiredMarker.TEXT);
    }

    /** legend({"optional":false}) */
    public static Object case632() {
        return no.lotek.Lt.legend((no.lotek.RequiredMarker) null, java.lang.Boolean.FALSE);
    }

    /** legend({"optional":true}) */
    public static Object case633() {
        return no.lotek.Lt.legend((no.lotek.RequiredMarker) null, java.lang.Boolean.TRUE);
    }

    /** legend({"disabled":false}) */
    public static Object case634() {
        return no.lotek.Lt.legend((no.lotek.RequiredMarker) null, (java.lang.Boolean) null, java.lang.Boolean.FALSE);
    }

    /** legend({"disabled":true}) */
    public static Object case635() {
        return no.lotek.Lt.legend((no.lotek.RequiredMarker) null, (java.lang.Boolean) null, java.lang.Boolean.TRUE);
    }

    /** legend({"optional":false,"disabled":false}) */
    public static Object case636() {
        return no.lotek.Lt.legend((no.lotek.RequiredMarker) null, java.lang.Boolean.FALSE, java.lang.Boolean.FALSE);
    }

    /** legend({"optional":false,"disabled":true}) */
    public static Object case637() {
        return no.lotek.Lt.legend((no.lotek.RequiredMarker) null, java.lang.Boolean.FALSE, java.lang.Boolean.TRUE);
    }

    /** legend({"optional":true,"disabled":false}) */
    public static Object case638() {
        return no.lotek.Lt.legend((no.lotek.RequiredMarker) null, java.lang.Boolean.TRUE, java.lang.Boolean.FALSE);
    }

    /** legend({"optional":true,"disabled":true}) */
    public static Object case639() {
        return no.lotek.Lt.legend((no.lotek.RequiredMarker) null, java.lang.Boolean.TRUE, java.lang.Boolean.TRUE);
    }

    /** legend({"required":"symbol","disabled":false}) */
    public static Object case640() {
        return no.lotek.Lt.legend(no.lotek.RequiredMarker.SYMBOL, (java.lang.Boolean) null, java.lang.Boolean.FALSE);
    }

    /** legend({"required":"symbol","disabled":true}) */
    public static Object case641() {
        return no.lotek.Lt.legend(no.lotek.RequiredMarker.SYMBOL, (java.lang.Boolean) null, java.lang.Boolean.TRUE);
    }

    /** legend({"required":"symbol","optional":false}) */
    public static Object case642() {
        return no.lotek.Lt.legend(no.lotek.RequiredMarker.SYMBOL, java.lang.Boolean.FALSE);
    }

    /** legend({"required":"symbol","optional":false,"disabled":false}) */
    public static Object case643() {
        return no.lotek.Lt.legend(no.lotek.RequiredMarker.SYMBOL, java.lang.Boolean.FALSE, java.lang.Boolean.FALSE);
    }

    /** legend({"required":"symbol","optional":false,"disabled":true}) */
    public static Object case644() {
        return no.lotek.Lt.legend(no.lotek.RequiredMarker.SYMBOL, java.lang.Boolean.FALSE, java.lang.Boolean.TRUE);
    }

    /** legend({"required":"symbol","optional":true}) */
    public static Object case645() {
        return no.lotek.Lt.legend(no.lotek.RequiredMarker.SYMBOL, java.lang.Boolean.TRUE);
    }

    /** legend({"required":"symbol","optional":true,"disabled":false}) */
    public static Object case646() {
        return no.lotek.Lt.legend(no.lotek.RequiredMarker.SYMBOL, java.lang.Boolean.TRUE, java.lang.Boolean.FALSE);
    }

    /** legend({"required":"symbol","optional":true,"disabled":true}) */
    public static Object case647() {
        return no.lotek.Lt.legend(no.lotek.RequiredMarker.SYMBOL, java.lang.Boolean.TRUE, java.lang.Boolean.TRUE);
    }

    /** legend({"required":"text","disabled":false}) */
    public static Object case648() {
        return no.lotek.Lt.legend(no.lotek.RequiredMarker.TEXT, (java.lang.Boolean) null, java.lang.Boolean.FALSE);
    }

    /** legend({"required":"text","disabled":true}) */
    public static Object case649() {
        return no.lotek.Lt.legend(no.lotek.RequiredMarker.TEXT, (java.lang.Boolean) null, java.lang.Boolean.TRUE);
    }

    /** legend({"required":"text","optional":false}) */
    public static Object case650() {
        return no.lotek.Lt.legend(no.lotek.RequiredMarker.TEXT, java.lang.Boolean.FALSE);
    }

    /** legend({"required":"text","optional":false,"disabled":false}) */
    public static Object case651() {
        return no.lotek.Lt.legend(no.lotek.RequiredMarker.TEXT, java.lang.Boolean.FALSE, java.lang.Boolean.FALSE);
    }

    /** legend({"required":"text","optional":false,"disabled":true}) */
    public static Object case652() {
        return no.lotek.Lt.legend(no.lotek.RequiredMarker.TEXT, java.lang.Boolean.FALSE, java.lang.Boolean.TRUE);
    }

    /** legend({"required":"text","optional":true}) */
    public static Object case653() {
        return no.lotek.Lt.legend(no.lotek.RequiredMarker.TEXT, java.lang.Boolean.TRUE);
    }

    /** legend({"required":"text","optional":true,"disabled":false}) */
    public static Object case654() {
        return no.lotek.Lt.legend(no.lotek.RequiredMarker.TEXT, java.lang.Boolean.TRUE, java.lang.Boolean.FALSE);
    }

    /** legend({"required":"text","optional":true,"disabled":true}) */
    public static Object case655() {
        return no.lotek.Lt.legend(no.lotek.RequiredMarker.TEXT, java.lang.Boolean.TRUE, java.lang.Boolean.TRUE);
    }
}
