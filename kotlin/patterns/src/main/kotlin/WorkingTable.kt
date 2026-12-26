package recoveries

// fold: the imports
import io.ktor.http.HttpStatusCode
import io.ktor.http.Parameters
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.install
import io.ktor.server.engine.embeddedServer
import io.ktor.server.html.respondHtml
import io.ktor.server.html.respondHtmlPartial
import io.ktor.server.http.content.staticResources
import io.ktor.server.netty.Netty
import io.ktor.server.plugins.csrf.CSRF
import io.ktor.server.request.header
import io.ktor.server.request.receiveParameters
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.routing
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger
import kotlinx.html.*
import kotlinx.html.InputType
import no.lotek.*
import no.lotek.html.lt
import no.lotek.html.ltRows
import no.lotek.html.ltTableOpener
// /fold

/** [offer] is in EB, and nothing when the item has not been appraised. */
data class Recovery(
    val reference: String,
    val condition: String,
    val handler: String,
    val offer: Int?,
    val note: String,
)

// fold: stands in for your database
private val recoveries = ConcurrentHashMap(
    List(24) { i ->
        Recovery(
            reference = "LR-2079-0${100 + i}",
            condition = listOf("Removed intact", "Dented", "Still running")[i % 3],
            handler = listOf("Vesper", "Okoro", "Lindqvist")[i * 2 % 3],
            offer = if (i % 7 == 3) null else 650 + i * 1730 % 6900,
            note = if (i % 7 == 3) {
                "The recovery agent has not filed the list of items."
            } else {
                "Next of kin: not found. The offer stands for three days."
            },
        )
    }.associateBy { it.reference },
)
private val fetches = AtomicInteger()

/** What matches, or nothing when the database did not answer: every third "Fetch again". */
private fun find(view: View, again: Boolean): List<Recovery>? {
    if (again && fetches.incrementAndGet() % 3 == 0) return null
    val ascending = recoveries.values
        .filter { "${it.reference} ${it.condition} ${it.handler}".contains(view.q, ignoreCase = true) }
        .sortedBy { it.reference }
        .let { all -> if (view.sort == "offer") all.sortedBy { it.offer ?: -1 } else all }
    return if (view.direction == TableSortDirection.ASCENDING) ascending else ascending.reversed()
}
// /fold

/** What the user is looking at. */
data class View(
    val q: String = "",
    val sort: String = "reference",
    val direction: TableSortDirection = TableSortDirection.DESCENDING,
)

private fun Parameters.toView(): View {
    val sort = if (this["sort"] == "offer") "offer" else "reference"
    val ascending = this["direction"] == "ascending"
    // A press on a column heading sorts by it, and a second one turns the order.
    val pressed = this["by"]?.takeIf { it in listOf("offer", "reference") }
    val up = if (pressed == null) ascending else pressed != sort || !ascending
    return View(
        q = this["q"].orEmpty().trim(),
        sort = pressed ?: sort,
        direction = if (up) TableSortDirection.ASCENDING else TableSortDirection.DESCENDING,
    )
}

/** The search and the bar. The answers do not send them again. */
private fun FlowContent.controls(view: View, status: String) {
    form(action = "/recoveries", method = FormMethod.get) {
        lt(Lt.search.row)
        id = "search"
        role = "search"
        attributes["data-on:submit"] = "@get('/recoveries', {contentType: 'form'})"
        attributes["data-indicator:_fetching"] = ""
        label { lt(Lt.label(), Lt.srOnly()); htmlFor = "q"; +"Search the recoveries" }
        input(type = InputType.search, name = "q") {
            lt(Lt.input(), Lt.search())
            id = "q"
            placeholder = "Reference or handler"
            if (view.q != "") value = view.q
            attributes["data-on:input__debounce.300ms"] = "@get('/recoveries', {contentType: 'form'})"
        }
        button { lt(Lt.button(variant = ButtonVariant.SECONDARY)); type = ButtonType.submit; +"Search" }
    }

    // Always here. A bar that came when a row was chosen would push the table
    // down, under the pointer of someone about to choose the next.
    form(action = "/recoveries/release", method = FormMethod.post, classes = "bar") {
        id = "release"
        // Not sent again by itself when no answer came: the first may have
        // arrived, and the second would release nothing and say so.
        attributes["data-on:submit"] =
            "@post('/recoveries/release', {contentType: 'form', retryMaxCount: 0})"
        status(status)
        button {
            lt(Lt.button(variant = ButtonVariant.SECONDARY))
            type = ButtonType.submit
            +"Release the chosen recoveries"
        }
        p { lt(Lt.paragraph()); id = "chosen"; role = "status" }
        button(name = "again") {
            lt(Lt.button(variant = ButtonVariant.GHOST))
            type = ButtonType.submit
            form = "search"
            value = "yes"
            +"Fetch again"
        }
    }
    notReleased()
}

/**
 * In the page from the start, or it is not announced. Datastar puts nothing
 * in the page when the release failed, and says so in an event.
 */
private fun FlowContent.notReleased() = div {
    lt(Lt.alert(color = AlertColor.DANGER))
    id = "not-released"
    role = "alert"
    hidden = true
    attributes["data-on:datastar-fetch"] =
        "evt.detail.el.id === 'release' && " +
        "['started', 'error', 'retries-failed'].includes(evt.detail.type) && " +
        "(el.hidden = evt.detail.type === 'started')"
    p { lt(Lt.alert.title); +"The recoveries were not released" }
    p { +"The board did not answer. The chosen rows are still chosen. Try again in a moment." }
}

private fun FlowContent.status(text: String) = p { lt(Lt.paragraph()); id = "status"; role = "status"; +text }

/** The table. The boxes belong to the form in the bar, so the browser sends what is chosen. */
fun FlowContent.recoveryTable(view: View, found: List<Recovery>) {
    table {
        lt(Lt.table(sticky = true, density = TableDensity.COMPACT))
        id = "recoveries"
        attributes["data-attr:aria-busy"] = "\$_fetching && 'true'"
        caption {
            lt(Lt.srOnly())
            +"Recoveries. Columns with a button can be sorted, and a reference opens its record."
        }
        thead {
            tr {
                td { box("Choose all the recoveries") { id = "all" } }
                sortable(view, "reference", "Reference")
                th(scope = ThScope.col) { +"Condition" }
                th(scope = ThScope.col) { +"Handler" }
                sortable(view, "offer", "Offer") { attributes["data-align"] = "end" }
            }
        }
        for (recovery in found) record(recovery)
    }
}

/** One <tbody> per record. The first row is always shown, and the second one opens. */
private fun TABLE.record(recovery: Recovery) = tbody {
    id = recovery.reference
    tr {
        td {
            box("Choose ${recovery.reference}") {
                name = "recovery"
                value = recovery.reference
                form = "release"
            }
        }
        th(scope = ThScope.rowGroup) { ltTableOpener { +recovery.reference } }
        td { +recovery.condition }
        td { +recovery.handler }
        td {
            attributes["data-align"] = "end"
            // A word that says why. A screen reader reads neither a dash nor nothing.
            +(recovery.offer?.let { "EB " + "%,d".format(Locale.ENGLISH, it) } ?: "Not appraised")
        }
    }
    tr {
        td {
            colSpan = "5"
            div { lt(Lt.table.content); p { lt(Lt.paragraph()); +recovery.note } }
        }
    }
}

private fun TD.box(name: String, block: INPUT.() -> Unit) = label {
    lt(Lt.table.select)
    input(type = InputType.checkBox) { lt(Lt.checkbox()); block() }
    span { lt(Lt.srOnly()); +name }
}

private fun TR.sortable(view: View, column: String, name: String, block: TH.() -> Unit = {}) {
    val sort = Lt.tableSort(direction = view.direction.takeIf { view.sort == column })
    th(scope = ThScope.col) {
        lt(sort.header)
        block()
        button(name = "by") {
            lt(sort.button)
            type = ButtonType.submit
            id = "by-$column"
            form = "search"
            value = column
            +name
        }
    }
}

/**
 * Under the table and not in a cell across it: as wide as the page, and not
 * counted as a row. With what the next request needs to know.
 */
private fun FlowContent.below(view: View, found: List<Recovery>?) = div {
    id = "below"
    for (form in listOf("search", "release")) {
        hiddenInput(name = "sort") { this.form = form; value = view.sort }
        hiddenInput(name = "direction") { this.form = form; value = view.direction.value }
    }
    hiddenInput(name = "q") { form = "release"; value = view.q }

    // Shown when the database did not answer, and by the browser when the
    // server did not: Datastar then puts nothing in the page, and says so in
    // an event. The status no longer counts the old rows as the answer.
    div {
        lt(Lt.alert(color = AlertColor.DANGER))
        id = "failed"
        role = "alert"
        hidden = found != null
        attributes["data-on:datastar-fetch"] =
            "!evt.detail.el.closest('#release') && " +
            "['error', 'retrying', 'retries-failed'].includes(evt.detail.type) && " +
            "(el.hidden = false, document.getElementById('status').textContent = '')"
        p { lt(Lt.alert.title); +"Could not fetch the recoveries" }
        p { +"The rows above are from the last time it worked. Try again." }
    }
    when {
        found == null -> {}
        found.isEmpty() && view.q != "" -> {
            p { lt(Lt.paragraph()); +"No recoveries match “${view.q}”." }
            val all = "/recoveries?sort=${view.sort}&direction=${view.direction.value}"
            a(href = all) {
                lt(Lt.button(variant = ButtonVariant.SECONDARY))
                // The link goes away, so the focus is moved to the field.
                attributes["data-on:click__prevent"] =
                    "document.getElementById('q').value = ''; " +
                    "document.getElementById('q').focus(); @get('$all')"
                +"Clear the search"
            }
        }
        found.isEmpty() -> p {
            lt(Lt.paragraph())
            +"Every recovery has been released. New ones stand here when they are filed."
        }
    }
}

// fold: choosing rows: all of them, and a range with Shift
/**
 * The boxes are the state. Nothing is written on the rows, so the form posts
 * the choice, and the server can send the rows again: Datastar's morph leaves
 * the boxes as they are, and `update()` counts them after it.
 */
private const val CHOOSE_ROWS = """
function chooseRows(table, changed) {
  const BOX = ":scope > * > .lt-table__select > input"
  const all = table.tHead.querySelector(".lt-table__select > input")
  const boxes = () =>
    [...table.tBodies]
      .flatMap((body) => [...body.rows])
      .map((row) => row.querySelector(BOX))
      .filter((box) => box && !box.disabled)
  let from

  function update() {
    const every = boxes()
    const chosen = every.filter((box) => box.checked)
    all.checked = every.length > 0 && chosen.length === every.length
    all.indeterminate = chosen.length > 0 && chosen.length < every.length
    changed(chosen)
  }

  // Shift and Space on a box give a click with shiftKey in Chromium and
  // WebKit. Firefox gives the click none, so Shift is read from the key,
  // which comes just before it on the same box.
  let shiftSpaceOn
  table.addEventListener("keyup", (event) => {
    shiftSpaceOn = event.key === " " && event.shiftKey ? event.target : undefined
  })

  table.addEventListener("click", (event) => {
    const shift = event.shiftKey || event.target === shiftSpaceOn
    shiftSpaceOn = undefined
    // Firefox does nothing with a press on a label while Shift is held. So
    // the label passes the press on to its box, in every browser.
    const label = event.target.closest(".lt-table__select")
    if (event.shiftKey && label?.control && event.target !== label.control) {
      event.preventDefault()
      label.control.dispatchEvent(
        new MouseEvent("click", { bubbles: true, shiftKey: true }),
      )
      return
    }
    const every = boxes()
    const to = every.indexOf(event.target)
    if (to < 0) return
    const start = every.indexOf(from)
    if (shift && start >= 0) {
      const range = every.slice(Math.min(start, to), Math.max(start, to) + 1)
      for (const box of range) box.checked = event.target.checked
    }
    from = event.target
  })

  table.addEventListener("change", (event) => {
    if (event.target === all) {
      for (const box of boxes()) box.checked = all.checked
    } else if (!boxes().includes(event.target)) return
    update()
  })

  update()
  return { all, update }
}

const table = document.getElementById("recoveries")
const release = document.querySelector("#release > button")
const choosing = chooseRows(table, (chosen) => {
  document.getElementById("chosen").textContent =
    chosen.length > 0 ? chosen.length + " chosen" : ""
  release.disabled = chosen.length === 0
})

// Datastar has put an answer in the page.
document.addEventListener("datastar-fetch", ({ detail }) => {
  if (detail.type !== "finished") return
  choosing.update()
  // The button is disabled now, and the focus would be lost with it.
  if (detail.el === release.form && release.disabled) {
    const onward = table.tBodies.length > 0 ? choosing.all : document.getElementById("q")
    onward.focus()
  }
})
"""
// /fold

// fold: the page around the table
private const val DATASTAR =
    "https://cdn.jsdelivr.net/gh/starfederation/datastar@v1.0.4/bundles/datastar.js"

fun HTML.recoveriesPage(content: FlowContent.() -> Unit) {
    lang = "en"
    // The browser's own parts, such as the scrollbars, follow the system too.
    attributes["data-theme"] = "auto"
    head {
        meta(charset = "utf-8")
        meta(name = "viewport", content = "width=device-width, initial-scale=1")
        title("Recoveries")
        link(rel = "stylesheet", href = LotekWebJar.CSS)
        script(type = "module") {
            unsafe { +"import { defineLt } from \"${LotekWebJar.REGISTER}\"; defineLt()" }
        }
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
                  padding: var(--lt-spacing-5);
                }
                .bar {
                  display: flex;
                  flex-wrap: wrap;
                  align-items: center;
                  gap: var(--lt-spacing-2) var(--lt-spacing-4);
                }
                .lt-table-scroll { --lt-table-scroll-height: 24rem; }
                /* The width the columns need. The container scrolls on a narrow screen. */
                #recoveries { min-inline-size: 42rem; }
                #recoveries > thead th:first-of-type { inline-size: 10rem; }
                /* A reference is one word, and breaks at its hyphens otherwise. */
                #recoveries summary { white-space: nowrap; }
                """.trimIndent()
            }
        }
    }
    body {
        main {
            h1 { lt(Lt.heading()); +"Recoveries" }
            content()
        }
        script(type = "module") { unsafe { +CHOOSE_ROWS } }
    }
}
// /fold

private fun howMany(count: Int) = if (count == 1) "1 recovery" else "$count recoveries"

/** The whole page, or to Datastar the parts that change. */
private suspend fun ApplicationCall.respondRecoveries(view: View, found: List<Recovery>?, said: String) {
    if (request.header("Datastar-Request") == "true") {
        respondElements {
            status(said)
            // When the database did not answer, the old rows stay.
            if (found != null) recoveryTable(view, found)
            below(view, found)
        }
    } else {
        respondHtml(if (found == null) HttpStatusCode.ServiceUnavailable else HttpStatusCode.OK) {
            recoveriesPage {
                controls(view, said)
                // Outside what is sent again, so it remembers which records are open.
                ltRows {
                    div {
                        lt(Lt.tableScroll(label = "Recoveries", axis = TableScrollAxis.BOTH))
                        recoveryTable(view, found.orEmpty())
                    }
                }
                below(view, found)
            }
        }
    }
}

fun main() {
    embeddedServer(Netty, port = System.getenv("PORT")?.toInt() ?: 8080) {
        // A form on another site cannot post here as the user.
        install(CSRF) { originMatchesHost() }

        routing {
            staticResources("/webjars", "META-INF/resources/webjars")

            get("/recoveries") {
                val asked = call.request.queryParameters
                val view = asked.toView()
                val found = find(view, again = "again" in asked)
                call.respondRecoveries(view, found, said = found?.let { howMany(it.size) }.orEmpty())
            }

            post("/recoveries/release") {
                val asked = call.receiveParameters()
                val view = asked.toView()
                val released = asked.getAll("recovery").orEmpty().count { recoveries.remove(it) != null }
                val left = find(view, again = false)
                call.respondRecoveries(view, left, said = "Released ${howMany(released)}")
            }
        }
    }.start(wait = true)
}

// fold: answering Datastar
/** Answers with elements and no page around them. Datastar puts them in the page by their ids. */
private suspend fun ApplicationCall.respondElements(elements: FlowContent.() -> Unit) =
    respondHtmlPartial {
        class Around(consumer: TagConsumer<*>) :
            HTMLTag("", consumer, emptyMap(), inlineTag = false, emptyTag = false), FlowContent
        Around(this).elements()
    }
// /fold
