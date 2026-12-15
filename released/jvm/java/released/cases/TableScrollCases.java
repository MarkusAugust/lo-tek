package released.cases;

/** The released cases of `Lt.tableScroll`, called by position as Java calls them. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class TableScrollCases {

    /** tableScroll({"label":"x"}) */
    public static Object case1419() {
        return no.lotek.Lt.tableScroll("x");
    }

    /** tableScroll({"label":"a b"}) */
    public static Object case1420() {
        return no.lotek.Lt.tableScroll("a b");
    }

    /** tableScroll({"label":""}) */
    public static Object case1421() {
        return no.lotek.Lt.tableScroll("");
    }

    /** tableScroll({"label":" ??"}) */
    public static Object case1422() {
        return no.lotek.Lt.tableScroll(" \u00a0\ufeff");
    }

    /** tableScroll({"label":"x","axis":"inline"}) */
    public static Object case1423() {
        return no.lotek.Lt.tableScroll("x", no.lotek.TableScrollAxis.INLINE);
    }

    /** tableScroll({"label":"x","axis":"both"}) */
    public static Object case1424() {
        return no.lotek.Lt.tableScroll("x", no.lotek.TableScrollAxis.BOTH);
    }

    /** tableScroll({"label":"a b","axis":"inline"}) */
    public static Object case1425() {
        return no.lotek.Lt.tableScroll("a b", no.lotek.TableScrollAxis.INLINE);
    }

    /** tableScroll({"label":"a b","axis":"both"}) */
    public static Object case1426() {
        return no.lotek.Lt.tableScroll("a b", no.lotek.TableScrollAxis.BOTH);
    }

    /** tableScroll({"label":"","axis":"inline"}) */
    public static Object case1427() {
        return no.lotek.Lt.tableScroll("", no.lotek.TableScrollAxis.INLINE);
    }

    /** tableScroll({"label":"","axis":"both"}) */
    public static Object case1428() {
        return no.lotek.Lt.tableScroll("", no.lotek.TableScrollAxis.BOTH);
    }

    /** tableScroll({"label":" ??","axis":"inline"}) */
    public static Object case1429() {
        return no.lotek.Lt.tableScroll(" \u00a0\ufeff", no.lotek.TableScrollAxis.INLINE);
    }

    /** tableScroll({"label":" ??","axis":"both"}) */
    public static Object case1430() {
        return no.lotek.Lt.tableScroll(" \u00a0\ufeff", no.lotek.TableScrollAxis.BOTH);
    }
}
