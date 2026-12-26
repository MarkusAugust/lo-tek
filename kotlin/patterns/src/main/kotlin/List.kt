package floors

// fold: the imports
import io.ktor.http.Parameters
import io.ktor.server.application.ApplicationCall
import io.ktor.server.engine.embeddedServer
import io.ktor.server.html.respondHtml
import io.ktor.server.html.respondHtmlPartial
import io.ktor.server.http.content.staticResources
import io.ktor.server.netty.Netty
import io.ktor.server.request.header
import io.ktor.server.routing.get
import io.ktor.server.routing.routing
import java.util.concurrent.atomic.AtomicInteger
import kotlinx.html.*
import kotlinx.html.InputType
import no.lotek.*
import no.lotek.html.lt
// /fold

data class Floor(val floor: Int, val height: Int, val rent: String, val status: String)

// fold: stands in for your database
private val FLOORS = listOf(
    Floor(14, 18, "EB 4,200", "Dry"),
    Floor(22, 42, "EB 9,800", "Dry"),
    Floor(12, 12, "EB 2,600", "Damp"),
    Floor(9, 3, "EB 1,100", "Seasonal"),
)
private val reloads = AtomicInteger()

/** The floors that match, or nothing when the database did not answer: every third reload. */
private fun findFloors(search: Search, reload: Boolean): List<Floor>? {
    if (reload && reloads.incrementAndGet() % 3 == 0) return null
    return FLOORS.filter {
        "floor ${it.floor} ${it.status}".contains(search.q, ignoreCase = true) &&
            (search.statuses.isEmpty() || it.status in search.statuses)
    }
}
// /fold

private val STATUSES = listOf("Dry", "Damp", "Seasonal")

/** What the user asked for. It is all in the address, so it can be shared and reloaded. */
data class Search(
    val q: String = "",
    val statuses: Set<String> = emptySet(),
    val sort: String = "height",
    val direction: TableSortDirection = TableSortDirection.DESCENDING,
) {
    /** The search after a press on a filter or a column heading. */
    fun after(form: Parameters): Search {
        val filter = form["toggle"]?.takeIf { it in STATUSES }
        val column = form["by"]?.takeIf { it in listOf("floor", "height") }
        return copy(
            statuses = when (filter) {
                null -> statuses
                in statuses -> statuses - filter
                else -> statuses + filter
            },
            sort = column ?: sort,
            direction = when {
                column == null -> direction
                column == sort && direction == TableSortDirection.ASCENDING -> TableSortDirection.DESCENDING
                else -> TableSortDirection.ASCENDING
            },
        )
    }
}

private fun Parameters.toSearch() = Search(
    q = this["q"].orEmpty().trim(),
    statuses = getAll("status").orEmpty().toSet().intersect(STATUSES.toSet()),
    sort = if (this["sort"] == "floor") "floor" else "height",
    direction = TableSortDirection.entries.find { it.value == this["direction"] }
        ?: TableSortDirection.DESCENDING,
)

/** The search and the list, on the page and in the answer to Datastar. */
fun FlowContent.floorList(search: Search, floors: List<Floor>?) {
    form(action = "/floors", method = FormMethod.get) {
        lt(Lt.search.row)
        id = "search"
        role = "search"
        attributes["data-on:submit"] = "@get('/floors', {contentType: 'form'})"
        attributes["data-indicator:_fetching"] = ""

        label { lt(Lt.label(), Lt.srOnly()); htmlFor = "q"; +"Search floors" }
        input(type = InputType.search, name = "q") {
            lt(Lt.input(), Lt.search())
            id = "q"
            placeholder = "Search floors"
            if (search.q != "") value = search.q
            // The answer does not write over what the user has typed since.
            attributes["data-preserve-attr"] = "value"
            // Not on every keystroke: the number of matches would be announced each time.
            attributes["data-on:input__debounce.300ms"] = "@get('/floors', {contentType: 'form'})"
        }

        // First of the form's buttons, so Enter in the field presses this one.
        button { lt(Lt.button(variant = ButtonVariant.SECONDARY)); type = ButtonType.submit; +"Search" }

        // What was chosen before goes along with the next press.
        for (status in search.statuses) hiddenInput(name = "status") { value = status }
        hiddenInput(name = "sort") { value = search.sort }
        hiddenInput(name = "direction") { value = search.direction.value }
    }

    div(classes = "filters") {
        id = "filters"
        role = "group"
        attributes["aria-labelledby"] = "filters-title"
        h2 { lt(Lt.heading(size = HeadingSize.XS)); id = "filters-title"; +"Status" }
        for (status in STATUSES) {
            button(type = ButtonType.submit, name = "toggle") {
                lt(Lt.tag(selectable = true))
                id = "filter-$status"
                form = "search"
                value = status
                attributes["aria-pressed"] = "${status in search.statuses}"
                +status
            }
        }
    }

    // Says the number of matches to those who do not see the list change.
    p {
        lt(Lt.srOnly())
        id = "matches"
        role = "status"
        when (floors?.size) {
            null -> {}
            0 -> +"No matches"
            1 -> +"1 floor"
            else -> +"${floors.size} floors"
        }
    }

    div {
        id = "result"
        attributes["data-attr:aria-busy"] = "\$_fetching && 'true'"
        when {
            floors == null -> {}
            floors.isEmpty() -> empty(search)
            else -> floorTable(search, floors)
        }
    }

    failed(shown = floors == null)
}

/**
 * Shown when the database did not answer, and by the browser when the server
 * did not: Datastar then puts nothing in the page, and says so in an event.
 * The old list is hidden, so it is not taken for the answer.
 */
private fun FlowContent.failed(shown: Boolean) = div {
    lt(Lt.alert(color = AlertColor.DANGER))
    id = "failed"
    role = "alert"
    hidden = !shown
    attributes["data-on:datastar-fetch"] =
        "['error', 'retrying', 'retries-failed'].includes(evt.detail.type) && " +
        "(el.hidden = false, document.getElementById('result').hidden = true, " +
        "document.getElementById('matches').textContent = '')"
    p { lt(Lt.alert.title); +"Could not fetch the floors" }
    p { +"The network did not respond. Try again." }
}

private fun FlowContent.empty(search: Search) = div {
    p {
        lt(Lt.paragraph())
        +(if (search.q != "") "No floors match “${search.q}”." else "No floors have that status.")
    }
    p { lt(Lt.paragraph(size = ParagraphSize.SMALL)); +"Try another word, or remove the filters." }
    val all = "/floors?sort=${search.sort}&direction=${search.direction.value}"
    a(href = all) {
        lt(Lt.button(variant = ButtonVariant.SECONDARY))
        // The link goes away, so the focus is moved to the field.
        attributes["data-on:click__prevent"] =
            "document.getElementById('q').value = ''; " +
            "document.getElementById('q').focus(); @get('$all')"
        +"Clear the search"
    }
}

private fun FlowContent.floorTable(search: Search, floors: List<Floor>) = div {
    lt(Lt.tableScroll(label = "Free floors"))
    table {
        lt(Lt.table(variant = TableVariant.STRIPED))
        caption {
            lt(Lt.srOnly())
            +"Free floors that match the search. Columns with a button can be sorted."
        }
        thead {
            tr {
                sortable(search, "floor", "Floor")
                sortable(search, "height", "Above the water")
                th(scope = ThScope.col) { attributes["data-align"] = "end"; +"Rent" }
                th(scope = ThScope.col) { +"Status" }
            }
        }
        tbody {
            val lowestFirst = floors.sortedBy { if (search.sort == "floor") it.floor else it.height }
            val up = search.direction == TableSortDirection.ASCENDING
            for (floor in if (up) lowestFirst else lowestFirst.reversed()) {
                tr {
                    id = "floor-${floor.floor}"
                    th(scope = ThScope.row) { +"Floor ${floor.floor}" }
                    td { +"${floor.height} m" }
                    td { attributes["data-align"] = "end"; +floor.rent }
                    td { +floor.status }
                }
            }
        }
    }
}

private fun TR.sortable(search: Search, column: String, name: String) {
    val sort = Lt.tableSort(direction = search.direction.takeIf { search.sort == column })
    th(scope = ThScope.col) {
        lt(sort.header)
        button(name = "by") {
            lt(sort.button)
            type = ButtonType.submit
            // Without an id the morph may take one button for the other, and focus with it.
            id = "by-$column"
            form = "search"
            value = column
            +name
        }
    }
}

// fold: the page around the list
private const val DATASTAR =
    "https://cdn.jsdelivr.net/gh/starfederation/datastar@v1.0.4/bundles/datastar.js"

fun HTML.floorsPage(content: FlowContent.() -> Unit) {
    lang = "en"
    // The browser's own parts, such as the scrollbars, follow the system too.
    attributes["data-theme"] = "auto"
    head {
        meta(charset = "utf-8")
        meta(name = "viewport", content = "width=device-width, initial-scale=1")
        title("Free floors")
        link(rel = "stylesheet", href = LotekWebJar.CSS)
        script(type = "module", src = DATASTAR) {}
        style {
            unsafe {
                +"""
                body {
                  margin: 0;
                  background: var(--lt-color-neutral-canvas);
                  color: var(--lt-color-neutral-text);
                  font-family: system-ui, sans-serif;
                }
                main {
                  display: flex;
                  flex-direction: column;
                  gap: var(--lt-spacing-6);
                  max-inline-size: 40rem;
                  padding: var(--lt-spacing-5);
                }
                .filters { display: flex; flex-wrap: wrap; gap: var(--lt-spacing-2); }
                .lt-paragraph + .lt-button { margin-block-start: var(--lt-spacing-4); }
                .filters > h2 { flex-basis: 100%; }
                main > button { align-self: start; }
                """.trimIndent()
            }
        }
    }
    body {
        main {
            h1 { lt(Lt.heading()); +"Free floors" }
            content()
        }
    }
}
// /fold

fun main() {
    embeddedServer(Netty, port = System.getenv("PORT")?.toInt() ?: 8080) {
        routing {
            staticResources("/webjars", "META-INF/resources/webjars")

            // The same address gives the page, and to Datastar the parts that change.
            get("/floors") {
                val asked = call.request.queryParameters
                val search = asked.toSearch().after(asked)
                val floors = findFloors(search, reload = "reload" in asked)

                if (call.isDatastar()) {
                    call.respondElements { floorList(search, floors) }
                } else {
                    call.respondHtml {
                        floorsPage {
                            floorList(search, floors)
                            button(type = ButtonType.submit, name = "reload") {
                                lt(Lt.button(variant = ButtonVariant.SECONDARY))
                                form = "search"
                                value = "yes"
                                +"Reload the list"
                            }
                        }
                    }
                }
            }
        }
    }.start(wait = true)
}

// fold: telling Datastar's requests from the browser's, and answering them
private fun ApplicationCall.isDatastar() = request.header("Datastar-Request") == "true"

/** Answers with elements and no page around them. Datastar puts them in the page by their ids. */
private suspend fun ApplicationCall.respondElements(elements: FlowContent.() -> Unit) =
    respondHtmlPartial {
        class Around(consumer: TagConsumer<*>) :
            HTMLTag("", consumer, emptyMap(), inlineTag = false, emptyTag = false), FlowContent
        Around(this).elements()
    }
// /fold
