package released.cases;

/** The released cases of `Lt.sessionTimeout`, called by position as Java calls them. Written by `writeReleased`; do not edit. */
@SuppressWarnings({"unchecked", "rawtypes", "deprecation", "removal"})
public final class SessionTimeoutCases {

    /** sessionTimeout({"titleId":"x"}) */
    public static Object case802() {
        return no.lotek.Lt.sessionTimeout("x");
    }

    /** sessionTimeout({"titleId":"a-b"}) */
    public static Object case804() {
        return no.lotek.Lt.sessionTimeout("a-b");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0}) */
    public static Object case805() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0);
    }

    /** sessionTimeout({"titleId":"x","warnAt":1}) */
    public static Object case806() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1);
    }

    /** sessionTimeout({"titleId":"x","warnAt":3}) */
    public static Object case807() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3);
    }

    /** sessionTimeout({"titleId":"x","expiresAt":0}) */
    public static Object case808() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 0);
    }

    /** sessionTimeout({"titleId":"x","expiresAt":1}) */
    public static Object case809() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 1);
    }

    /** sessionTimeout({"titleId":"x","expiresAt":3}) */
    public static Object case810() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 3);
    }

    /** sessionTimeout({"titleId":"x","activityInterval":0}) */
    public static Object case811() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) null, (java.lang.Number) 0);
    }

    /** sessionTimeout({"titleId":"x","activityInterval":1}) */
    public static Object case812() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) null, (java.lang.Number) 1);
    }

    /** sessionTimeout({"titleId":"x","activityInterval":3}) */
    public static Object case813() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) null, (java.lang.Number) 3);
    }

    /** sessionTimeout({"titleId":"x","descriptionId":"x"}) */
    public static Object case814() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) null, (java.lang.Number) null, "x");
    }

    /** sessionTimeout({"titleId":"x","descriptionId":""}) */
    public static Object case816() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) null, (java.lang.Number) null, "");
    }

    /** sessionTimeout({"titleId":"x","descriptionId":"a-b"}) */
    public static Object case817() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) null, (java.lang.Number) null, "a-b");
    }

    /** sessionTimeout({"titleId":"x","activityInterval":0,"descriptionId":"x"}) */
    public static Object case818() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) null, (java.lang.Number) 0, "x");
    }

    /** sessionTimeout({"titleId":"x","activityInterval":0,"descriptionId":""}) */
    public static Object case819() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) null, (java.lang.Number) 0, "");
    }

    /** sessionTimeout({"titleId":"x","activityInterval":1,"descriptionId":"x"}) */
    public static Object case820() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) null, (java.lang.Number) 1, "x");
    }

    /** sessionTimeout({"titleId":"x","activityInterval":1,"descriptionId":""}) */
    public static Object case821() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) null, (java.lang.Number) 1, "");
    }

    /** sessionTimeout({"titleId":"x","activityInterval":3,"descriptionId":"x"}) */
    public static Object case822() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) null, (java.lang.Number) 3, "x");
    }

    /** sessionTimeout({"titleId":"x","activityInterval":3,"descriptionId":""}) */
    public static Object case823() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) null, (java.lang.Number) 3, "");
    }

    /** sessionTimeout({"titleId":"x","expiresAt":0,"descriptionId":"x"}) */
    public static Object case824() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 0, (java.lang.Number) null, "x");
    }

    /** sessionTimeout({"titleId":"x","expiresAt":0,"descriptionId":""}) */
    public static Object case825() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 0, (java.lang.Number) null, "");
    }

    /** sessionTimeout({"titleId":"x","expiresAt":0,"activityInterval":0}) */
    public static Object case826() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 0, (java.lang.Number) 0);
    }

    /** sessionTimeout({"titleId":"x","expiresAt":0,"activityInterval":0,"descriptionId":"x"}) */
    public static Object case827() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 0, (java.lang.Number) 0, "x");
    }

    /** sessionTimeout({"titleId":"x","expiresAt":0,"activityInterval":0,"descriptionId":""}) */
    public static Object case828() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 0, (java.lang.Number) 0, "");
    }

    /** sessionTimeout({"titleId":"x","expiresAt":0,"activityInterval":1}) */
    public static Object case829() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 0, (java.lang.Number) 1);
    }

    /** sessionTimeout({"titleId":"x","expiresAt":0,"activityInterval":1,"descriptionId":"x"}) */
    public static Object case830() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 0, (java.lang.Number) 1, "x");
    }

    /** sessionTimeout({"titleId":"x","expiresAt":0,"activityInterval":1,"descriptionId":""}) */
    public static Object case831() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 0, (java.lang.Number) 1, "");
    }

    /** sessionTimeout({"titleId":"x","expiresAt":0,"activityInterval":3}) */
    public static Object case832() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 0, (java.lang.Number) 3);
    }

    /** sessionTimeout({"titleId":"x","expiresAt":0,"activityInterval":3,"descriptionId":"x"}) */
    public static Object case833() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 0, (java.lang.Number) 3, "x");
    }

    /** sessionTimeout({"titleId":"x","expiresAt":0,"activityInterval":3,"descriptionId":""}) */
    public static Object case834() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 0, (java.lang.Number) 3, "");
    }

    /** sessionTimeout({"titleId":"x","expiresAt":1,"descriptionId":"x"}) */
    public static Object case835() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 1, (java.lang.Number) null, "x");
    }

    /** sessionTimeout({"titleId":"x","expiresAt":1,"descriptionId":""}) */
    public static Object case836() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 1, (java.lang.Number) null, "");
    }

    /** sessionTimeout({"titleId":"x","expiresAt":1,"activityInterval":0}) */
    public static Object case837() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 1, (java.lang.Number) 0);
    }

    /** sessionTimeout({"titleId":"x","expiresAt":1,"activityInterval":0,"descriptionId":"x"}) */
    public static Object case838() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 1, (java.lang.Number) 0, "x");
    }

    /** sessionTimeout({"titleId":"x","expiresAt":1,"activityInterval":0,"descriptionId":""}) */
    public static Object case839() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 1, (java.lang.Number) 0, "");
    }

    /** sessionTimeout({"titleId":"x","expiresAt":1,"activityInterval":1}) */
    public static Object case840() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 1, (java.lang.Number) 1);
    }

    /** sessionTimeout({"titleId":"x","expiresAt":1,"activityInterval":1,"descriptionId":"x"}) */
    public static Object case841() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 1, (java.lang.Number) 1, "x");
    }

    /** sessionTimeout({"titleId":"x","expiresAt":1,"activityInterval":1,"descriptionId":""}) */
    public static Object case842() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 1, (java.lang.Number) 1, "");
    }

    /** sessionTimeout({"titleId":"x","expiresAt":1,"activityInterval":3}) */
    public static Object case843() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 1, (java.lang.Number) 3);
    }

    /** sessionTimeout({"titleId":"x","expiresAt":1,"activityInterval":3,"descriptionId":"x"}) */
    public static Object case844() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 1, (java.lang.Number) 3, "x");
    }

    /** sessionTimeout({"titleId":"x","expiresAt":1,"activityInterval":3,"descriptionId":""}) */
    public static Object case845() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 1, (java.lang.Number) 3, "");
    }

    /** sessionTimeout({"titleId":"x","expiresAt":3,"descriptionId":"x"}) */
    public static Object case846() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 3, (java.lang.Number) null, "x");
    }

    /** sessionTimeout({"titleId":"x","expiresAt":3,"descriptionId":""}) */
    public static Object case847() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 3, (java.lang.Number) null, "");
    }

    /** sessionTimeout({"titleId":"x","expiresAt":3,"activityInterval":0}) */
    public static Object case848() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 3, (java.lang.Number) 0);
    }

    /** sessionTimeout({"titleId":"x","expiresAt":3,"activityInterval":0,"descriptionId":"x"}) */
    public static Object case849() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 3, (java.lang.Number) 0, "x");
    }

    /** sessionTimeout({"titleId":"x","expiresAt":3,"activityInterval":0,"descriptionId":""}) */
    public static Object case850() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 3, (java.lang.Number) 0, "");
    }

    /** sessionTimeout({"titleId":"x","expiresAt":3,"activityInterval":1}) */
    public static Object case851() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 3, (java.lang.Number) 1);
    }

    /** sessionTimeout({"titleId":"x","expiresAt":3,"activityInterval":1,"descriptionId":"x"}) */
    public static Object case852() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 3, (java.lang.Number) 1, "x");
    }

    /** sessionTimeout({"titleId":"x","expiresAt":3,"activityInterval":1,"descriptionId":""}) */
    public static Object case853() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 3, (java.lang.Number) 1, "");
    }

    /** sessionTimeout({"titleId":"x","expiresAt":3,"activityInterval":3}) */
    public static Object case854() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 3, (java.lang.Number) 3);
    }

    /** sessionTimeout({"titleId":"x","expiresAt":3,"activityInterval":3,"descriptionId":"x"}) */
    public static Object case855() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 3, (java.lang.Number) 3, "x");
    }

    /** sessionTimeout({"titleId":"x","expiresAt":3,"activityInterval":3,"descriptionId":""}) */
    public static Object case856() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) null, (java.lang.Number) 3, (java.lang.Number) 3, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"descriptionId":"x"}) */
    public static Object case857() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) null, (java.lang.Number) null, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"descriptionId":""}) */
    public static Object case858() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) null, (java.lang.Number) null, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"activityInterval":0}) */
    public static Object case859() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) null, (java.lang.Number) 0);
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"activityInterval":0,"descriptionId":"x"}) */
    public static Object case860() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) null, (java.lang.Number) 0, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"activityInterval":0,"descriptionId":""}) */
    public static Object case861() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) null, (java.lang.Number) 0, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"activityInterval":1}) */
    public static Object case862() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) null, (java.lang.Number) 1);
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"activityInterval":1,"descriptionId":"x"}) */
    public static Object case863() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) null, (java.lang.Number) 1, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"activityInterval":1,"descriptionId":""}) */
    public static Object case864() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) null, (java.lang.Number) 1, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"activityInterval":3}) */
    public static Object case865() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) null, (java.lang.Number) 3);
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"activityInterval":3,"descriptionId":"x"}) */
    public static Object case866() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) null, (java.lang.Number) 3, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"activityInterval":3,"descriptionId":""}) */
    public static Object case867() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) null, (java.lang.Number) 3, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":0}) */
    public static Object case868() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 0);
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":0,"descriptionId":"x"}) */
    public static Object case869() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 0, (java.lang.Number) null, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":0,"descriptionId":""}) */
    public static Object case870() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 0, (java.lang.Number) null, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":0,"activityInterval":0}) */
    public static Object case871() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 0, (java.lang.Number) 0);
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":0,"activityInterval":0,"descriptionId":"x"}) */
    public static Object case872() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 0, (java.lang.Number) 0, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":0,"activityInterval":0,"descriptionId":""}) */
    public static Object case873() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 0, (java.lang.Number) 0, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":0,"activityInterval":1}) */
    public static Object case874() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 0, (java.lang.Number) 1);
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":0,"activityInterval":1,"descriptionId":"x"}) */
    public static Object case875() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 0, (java.lang.Number) 1, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":0,"activityInterval":1,"descriptionId":""}) */
    public static Object case876() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 0, (java.lang.Number) 1, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":0,"activityInterval":3}) */
    public static Object case877() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 0, (java.lang.Number) 3);
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":0,"activityInterval":3,"descriptionId":"x"}) */
    public static Object case878() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 0, (java.lang.Number) 3, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":0,"activityInterval":3,"descriptionId":""}) */
    public static Object case879() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 0, (java.lang.Number) 3, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":1}) */
    public static Object case880() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 1);
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":1,"descriptionId":"x"}) */
    public static Object case881() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 1, (java.lang.Number) null, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":1,"descriptionId":""}) */
    public static Object case882() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 1, (java.lang.Number) null, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":1,"activityInterval":0}) */
    public static Object case883() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 1, (java.lang.Number) 0);
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":1,"activityInterval":0,"descriptionId":"x"}) */
    public static Object case884() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 1, (java.lang.Number) 0, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":1,"activityInterval":0,"descriptionId":""}) */
    public static Object case885() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 1, (java.lang.Number) 0, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":1,"activityInterval":1}) */
    public static Object case886() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 1, (java.lang.Number) 1);
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":1,"activityInterval":1,"descriptionId":"x"}) */
    public static Object case887() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 1, (java.lang.Number) 1, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":1,"activityInterval":1,"descriptionId":""}) */
    public static Object case888() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 1, (java.lang.Number) 1, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":1,"activityInterval":3}) */
    public static Object case889() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 1, (java.lang.Number) 3);
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":1,"activityInterval":3,"descriptionId":"x"}) */
    public static Object case890() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 1, (java.lang.Number) 3, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":1,"activityInterval":3,"descriptionId":""}) */
    public static Object case891() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 1, (java.lang.Number) 3, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":3}) */
    public static Object case892() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 3);
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":3,"descriptionId":"x"}) */
    public static Object case893() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 3, (java.lang.Number) null, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":3,"descriptionId":""}) */
    public static Object case894() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 3, (java.lang.Number) null, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":3,"activityInterval":0}) */
    public static Object case895() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 3, (java.lang.Number) 0);
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":3,"activityInterval":0,"descriptionId":"x"}) */
    public static Object case896() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 3, (java.lang.Number) 0, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":3,"activityInterval":0,"descriptionId":""}) */
    public static Object case897() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 3, (java.lang.Number) 0, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":3,"activityInterval":1}) */
    public static Object case898() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 3, (java.lang.Number) 1);
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":3,"activityInterval":1,"descriptionId":"x"}) */
    public static Object case899() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 3, (java.lang.Number) 1, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":3,"activityInterval":1,"descriptionId":""}) */
    public static Object case900() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 3, (java.lang.Number) 1, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":3,"activityInterval":3}) */
    public static Object case901() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 3, (java.lang.Number) 3);
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":3,"activityInterval":3,"descriptionId":"x"}) */
    public static Object case902() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 3, (java.lang.Number) 3, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":0,"expiresAt":3,"activityInterval":3,"descriptionId":""}) */
    public static Object case903() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 0, (java.lang.Number) 3, (java.lang.Number) 3, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"descriptionId":"x"}) */
    public static Object case904() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) null, (java.lang.Number) null, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"descriptionId":""}) */
    public static Object case905() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) null, (java.lang.Number) null, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"activityInterval":0}) */
    public static Object case906() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) null, (java.lang.Number) 0);
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"activityInterval":0,"descriptionId":"x"}) */
    public static Object case907() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) null, (java.lang.Number) 0, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"activityInterval":0,"descriptionId":""}) */
    public static Object case908() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) null, (java.lang.Number) 0, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"activityInterval":1}) */
    public static Object case909() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) null, (java.lang.Number) 1);
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"activityInterval":1,"descriptionId":"x"}) */
    public static Object case910() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) null, (java.lang.Number) 1, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"activityInterval":1,"descriptionId":""}) */
    public static Object case911() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) null, (java.lang.Number) 1, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"activityInterval":3}) */
    public static Object case912() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) null, (java.lang.Number) 3);
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"activityInterval":3,"descriptionId":"x"}) */
    public static Object case913() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) null, (java.lang.Number) 3, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"activityInterval":3,"descriptionId":""}) */
    public static Object case914() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) null, (java.lang.Number) 3, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":0}) */
    public static Object case915() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 0);
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":0,"descriptionId":"x"}) */
    public static Object case916() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 0, (java.lang.Number) null, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":0,"descriptionId":""}) */
    public static Object case917() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 0, (java.lang.Number) null, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":0,"activityInterval":0}) */
    public static Object case918() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 0, (java.lang.Number) 0);
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":0,"activityInterval":0,"descriptionId":"x"}) */
    public static Object case919() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 0, (java.lang.Number) 0, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":0,"activityInterval":0,"descriptionId":""}) */
    public static Object case920() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 0, (java.lang.Number) 0, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":0,"activityInterval":1}) */
    public static Object case921() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 0, (java.lang.Number) 1);
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":0,"activityInterval":1,"descriptionId":"x"}) */
    public static Object case922() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 0, (java.lang.Number) 1, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":0,"activityInterval":1,"descriptionId":""}) */
    public static Object case923() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 0, (java.lang.Number) 1, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":0,"activityInterval":3}) */
    public static Object case924() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 0, (java.lang.Number) 3);
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":0,"activityInterval":3,"descriptionId":"x"}) */
    public static Object case925() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 0, (java.lang.Number) 3, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":0,"activityInterval":3,"descriptionId":""}) */
    public static Object case926() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 0, (java.lang.Number) 3, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":1}) */
    public static Object case927() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 1);
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":1,"descriptionId":"x"}) */
    public static Object case928() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 1, (java.lang.Number) null, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":1,"descriptionId":""}) */
    public static Object case929() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 1, (java.lang.Number) null, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":1,"activityInterval":0}) */
    public static Object case930() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 1, (java.lang.Number) 0);
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":1,"activityInterval":0,"descriptionId":"x"}) */
    public static Object case931() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 1, (java.lang.Number) 0, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":1,"activityInterval":0,"descriptionId":""}) */
    public static Object case932() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 1, (java.lang.Number) 0, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":1,"activityInterval":1}) */
    public static Object case933() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 1, (java.lang.Number) 1);
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":1,"activityInterval":1,"descriptionId":"x"}) */
    public static Object case934() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 1, (java.lang.Number) 1, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":1,"activityInterval":1,"descriptionId":""}) */
    public static Object case935() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 1, (java.lang.Number) 1, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":1,"activityInterval":3}) */
    public static Object case936() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 1, (java.lang.Number) 3);
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":1,"activityInterval":3,"descriptionId":"x"}) */
    public static Object case937() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 1, (java.lang.Number) 3, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":1,"activityInterval":3,"descriptionId":""}) */
    public static Object case938() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 1, (java.lang.Number) 3, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":3}) */
    public static Object case939() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 3);
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":3,"descriptionId":"x"}) */
    public static Object case940() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 3, (java.lang.Number) null, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":3,"descriptionId":""}) */
    public static Object case941() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 3, (java.lang.Number) null, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":3,"activityInterval":0}) */
    public static Object case942() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 3, (java.lang.Number) 0);
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":3,"activityInterval":0,"descriptionId":"x"}) */
    public static Object case943() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 3, (java.lang.Number) 0, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":3,"activityInterval":0,"descriptionId":""}) */
    public static Object case944() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 3, (java.lang.Number) 0, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":3,"activityInterval":1}) */
    public static Object case945() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 3, (java.lang.Number) 1);
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":3,"activityInterval":1,"descriptionId":"x"}) */
    public static Object case946() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 3, (java.lang.Number) 1, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":3,"activityInterval":1,"descriptionId":""}) */
    public static Object case947() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 3, (java.lang.Number) 1, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":3,"activityInterval":3}) */
    public static Object case948() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 3, (java.lang.Number) 3);
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":3,"activityInterval":3,"descriptionId":"x"}) */
    public static Object case949() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 3, (java.lang.Number) 3, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":1,"expiresAt":3,"activityInterval":3,"descriptionId":""}) */
    public static Object case950() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 1, (java.lang.Number) 3, (java.lang.Number) 3, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"descriptionId":"x"}) */
    public static Object case951() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) null, (java.lang.Number) null, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"descriptionId":""}) */
    public static Object case952() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) null, (java.lang.Number) null, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"activityInterval":0}) */
    public static Object case953() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) null, (java.lang.Number) 0);
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"activityInterval":0,"descriptionId":"x"}) */
    public static Object case954() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) null, (java.lang.Number) 0, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"activityInterval":0,"descriptionId":""}) */
    public static Object case955() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) null, (java.lang.Number) 0, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"activityInterval":1}) */
    public static Object case956() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) null, (java.lang.Number) 1);
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"activityInterval":1,"descriptionId":"x"}) */
    public static Object case957() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) null, (java.lang.Number) 1, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"activityInterval":1,"descriptionId":""}) */
    public static Object case958() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) null, (java.lang.Number) 1, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"activityInterval":3}) */
    public static Object case959() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) null, (java.lang.Number) 3);
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"activityInterval":3,"descriptionId":"x"}) */
    public static Object case960() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) null, (java.lang.Number) 3, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"activityInterval":3,"descriptionId":""}) */
    public static Object case961() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) null, (java.lang.Number) 3, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":0}) */
    public static Object case962() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 0);
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":0,"descriptionId":"x"}) */
    public static Object case963() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 0, (java.lang.Number) null, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":0,"descriptionId":""}) */
    public static Object case964() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 0, (java.lang.Number) null, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":0,"activityInterval":0}) */
    public static Object case965() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 0, (java.lang.Number) 0);
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":0,"activityInterval":0,"descriptionId":"x"}) */
    public static Object case966() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 0, (java.lang.Number) 0, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":0,"activityInterval":0,"descriptionId":""}) */
    public static Object case967() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 0, (java.lang.Number) 0, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":0,"activityInterval":1}) */
    public static Object case968() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 0, (java.lang.Number) 1);
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":0,"activityInterval":1,"descriptionId":"x"}) */
    public static Object case969() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 0, (java.lang.Number) 1, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":0,"activityInterval":1,"descriptionId":""}) */
    public static Object case970() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 0, (java.lang.Number) 1, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":0,"activityInterval":3}) */
    public static Object case971() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 0, (java.lang.Number) 3);
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":0,"activityInterval":3,"descriptionId":"x"}) */
    public static Object case972() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 0, (java.lang.Number) 3, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":0,"activityInterval":3,"descriptionId":""}) */
    public static Object case973() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 0, (java.lang.Number) 3, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":1}) */
    public static Object case974() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 1);
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":1,"descriptionId":"x"}) */
    public static Object case975() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 1, (java.lang.Number) null, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":1,"descriptionId":""}) */
    public static Object case976() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 1, (java.lang.Number) null, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":1,"activityInterval":0}) */
    public static Object case977() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 1, (java.lang.Number) 0);
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":1,"activityInterval":0,"descriptionId":"x"}) */
    public static Object case978() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 1, (java.lang.Number) 0, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":1,"activityInterval":0,"descriptionId":""}) */
    public static Object case979() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 1, (java.lang.Number) 0, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":1,"activityInterval":1}) */
    public static Object case980() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 1, (java.lang.Number) 1);
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":1,"activityInterval":1,"descriptionId":"x"}) */
    public static Object case981() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 1, (java.lang.Number) 1, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":1,"activityInterval":1,"descriptionId":""}) */
    public static Object case982() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 1, (java.lang.Number) 1, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":1,"activityInterval":3}) */
    public static Object case983() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 1, (java.lang.Number) 3);
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":1,"activityInterval":3,"descriptionId":"x"}) */
    public static Object case984() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 1, (java.lang.Number) 3, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":1,"activityInterval":3,"descriptionId":""}) */
    public static Object case985() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 1, (java.lang.Number) 3, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":3}) */
    public static Object case986() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 3);
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":3,"descriptionId":"x"}) */
    public static Object case987() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 3, (java.lang.Number) null, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":3,"descriptionId":""}) */
    public static Object case988() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 3, (java.lang.Number) null, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":3,"activityInterval":0}) */
    public static Object case989() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 3, (java.lang.Number) 0);
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":3,"activityInterval":0,"descriptionId":"x"}) */
    public static Object case990() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 3, (java.lang.Number) 0, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":3,"activityInterval":0,"descriptionId":""}) */
    public static Object case991() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 3, (java.lang.Number) 0, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":3,"activityInterval":1}) */
    public static Object case992() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 3, (java.lang.Number) 1);
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":3,"activityInterval":1,"descriptionId":"x"}) */
    public static Object case993() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 3, (java.lang.Number) 1, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":3,"activityInterval":1,"descriptionId":""}) */
    public static Object case994() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 3, (java.lang.Number) 1, "");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":3,"activityInterval":3}) */
    public static Object case995() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 3, (java.lang.Number) 3);
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":3,"activityInterval":3,"descriptionId":"x"}) */
    public static Object case996() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 3, (java.lang.Number) 3, "x");
    }

    /** sessionTimeout({"titleId":"x","warnAt":3,"expiresAt":3,"activityInterval":3,"descriptionId":""}) */
    public static Object case997() {
        return no.lotek.Lt.sessionTimeout("x", (java.lang.Number) 3, (java.lang.Number) 3, (java.lang.Number) 3, "");
    }
}
