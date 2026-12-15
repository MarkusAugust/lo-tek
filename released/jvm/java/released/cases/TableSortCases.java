package released.cases;

/** The released cases of `Lt.tableSort`, called by position as Java calls them. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class TableSortCases {

    /** tableSort({}) */
    public static Object case1431() {
        return no.lotek.Lt.tableSort();
    }

    /** tableSort({"direction":"ascending"}) */
    public static Object case1432() {
        return no.lotek.Lt.tableSort(no.lotek.TableSortDirection.ASCENDING);
    }

    /** tableSort({"direction":"descending"}) */
    public static Object case1433() {
        return no.lotek.Lt.tableSort(no.lotek.TableSortDirection.DESCENDING);
    }

    /** tableSort({"link":false}) */
    public static Object case1434() {
        return no.lotek.Lt.tableSort((no.lotek.TableSortDirection) null, java.lang.Boolean.FALSE);
    }

    /** tableSort({"link":true}) */
    public static Object case1435() {
        return no.lotek.Lt.tableSort((no.lotek.TableSortDirection) null, java.lang.Boolean.TRUE);
    }

    /** tableSort({"direction":"ascending","link":false}) */
    public static Object case1436() {
        return no.lotek.Lt.tableSort(no.lotek.TableSortDirection.ASCENDING, java.lang.Boolean.FALSE);
    }

    /** tableSort({"direction":"ascending","link":true}) */
    public static Object case1437() {
        return no.lotek.Lt.tableSort(no.lotek.TableSortDirection.ASCENDING, java.lang.Boolean.TRUE);
    }

    /** tableSort({"direction":"descending","link":false}) */
    public static Object case1438() {
        return no.lotek.Lt.tableSort(no.lotek.TableSortDirection.DESCENDING, java.lang.Boolean.FALSE);
    }

    /** tableSort({"direction":"descending","link":true}) */
    public static Object case1439() {
        return no.lotek.Lt.tableSort(no.lotek.TableSortDirection.DESCENDING, java.lang.Boolean.TRUE);
    }
}
