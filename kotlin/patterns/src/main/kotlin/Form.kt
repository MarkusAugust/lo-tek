package orders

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
import io.ktor.server.response.respond
import io.ktor.server.response.respondRedirect
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.routing
import java.time.LocalDate
import java.util.concurrent.ConcurrentHashMap
import kotlinx.html.*
import no.lotek.*
import no.lotek.InputType
import no.lotek.html.lt
import no.lotek.html.ltErrorSummary
// /fold

/**
 * What the browser sent, as it was typed. It goes back when something is
 * wrong. A date the browser cannot read, such as 31/02, comes as nothing,
 * with [dateUnreadable].
 */
data class Order(val fixer: String = "", val deliverBy: String = "", val dateUnreadable: Boolean = false)

private val ADDRESS = Regex("""[^\s@]+@[^\s@.]+(\.[^\s@.]+)+""")

/** What the user should do, by the name of the field. Empty when the job can be ordered. */
fun faultsIn(order: Order): Map<String, String> = buildMap {
    when {
        order.fixer == "" -> put("fixer", "Enter the fixer's address")
        !ADDRESS.matches(order.fixer) ->
            put("fixer", "Enter the full address, for example fixer@relay.example")
        // Ask your own register here.
        order.fixer == "nobody@relay.example" -> put("fixer", "No fixer on file has that address")
    }
    val day = runCatching { LocalDate.parse(order.deliverBy) }.getOrNull()
    when {
        order.deliverBy == "" && !order.dateUnreadable -> put("deliver-by", "Enter the delivery date")
        day == null -> put("deliver-by", "Type a date that exists, with the day, the month and the year")
        day.year != 2079 -> put("deliver-by", "The board only takes jobs for 2079")
    }
}

/** The form, on the page and in the answer to a submission. */
fun FlowContent.orderForm(order: Order = Order(), faults: Map<String, String> = emptyMap()) {
    form(action = "/order", method = FormMethod.post) {
        id = "order"
        // The server checks, and the browser's own messages would come first.
        attributes["novalidate"] = ""
        // The summary stays as it is until the answer comes. An order that
        // got no answer is not sent again by itself, since it may have arrived.
        attributes["data-on:submit"] = "@post('/order', {contentType: 'form', retryMaxCount: 0})"
        // No answer came, and every field is right by now: the summary has
        // nothing left to say, as in a form the browser checks first.
        attributes["data-on:datastar-fetch"] =
            "evt.detail.el === el && ['error', 'retries-failed'].includes(evt.detail.type) && " +
            "!el.querySelector('[aria-invalid=true]') && " +
            "(document.getElementById('order-errors').hidden = true)"
        // Only the browser knows that a date was typed that it cannot read,
        // so it says so with the form, also when a field is checked.
        attributes["data-on:formdata"] =
            "el.elements['deliver-by'].validity.badInput && evt.formData.set('unreadable', 'deliver-by')"
        // A press on the button leaves the field. A message that came then
        // moved the button away under the press.
        attributes["data-on:mousedown"] = "evt.target.closest('button') && evt.preventDefault()"

        faultSummary(faults)
        fixerField(order, faults["fixer"])
        deliverByField(order, faults["deliver-by"])
        button { lt(Lt.button()); +"Order the job" }
    }
}

fun FlowContent.faultSummary(faults: Map<String, String>) {
    val summary = Lt.errorSummary(count = faults.size, id = "order-errors")
    ltErrorSummary {
        lt(summary.host)
        h2 {
            lt(summary.title)
            if (faults.size == 1) +"The form has one error"
            if (faults.size > 1) +"The form has ${faults.size} errors"
        }
        ul {
            lt(Lt.list())
            for ((field, message) in faults) li { a(href = "#$field") { +message } }
        }
    }
}

/** One field, on the page and in the answer to the check of it. */
fun FlowContent.fixerField(order: Order, fault: String?) {
    val field = Lt.field(
        id = "fixer", required = RequiredMarker.SYMBOL, help = true,
        error = fault != null, invalid = fault != null,
    )
    div {
        id = "fixer-field"
        label { lt(field.label); +"Fixer's address" }
        input {
            lt(Lt.input(type = InputType.EMAIL), field.control)
            checkedWhenLeft("fixer", order.fixer)
        }
        p { lt(Lt.helpText(), field.help); +"The board writes to the fixer, never to the crew." }
        if (fault != null) p { lt(Lt.errorText(), field.error); +fault }
    }
}

fun FlowContent.deliverByField(order: Order, fault: String?) {
    val field = Lt.field(
        id = "deliver-by", required = RequiredMarker.SYMBOL,
        error = fault != null, invalid = fault != null,
    )
    div {
        id = "deliver-by-field"
        label { lt(field.label); +"Deliver by" }
        input {
            lt(Lt.input(type = InputType.DATE), field.control)
            checkedWhenLeft("deliver-by", order.deliverBy)
            min = "2079-01-01"
            max = "2079-12-31"
        }
        if (fault != null) p { lt(Lt.errorText(), field.error); +fault }
    }
}

/** Asks about the field when the user leaves it, and while they correct it. */
private fun INPUT.checkedWhenLeft(field: String, typed: String) {
    name = field
    required = true
    if (typed != "") value = typed
    // The answer does not write over what the user has typed since.
    attributes["data-preserve-attr"] = "value"
    attributes["data-on:input"] = "el.typedIn = true"
    attributes["data-on:blur"] =
        "el.typedIn && @post('/order/check/$field', {contentType: 'form'})"
    attributes["data-on:input__debounce.300ms"] =
        "el.getAttribute('aria-invalid') && " +
        "@post('/order/check/$field?typing', {contentType: 'form'})"
}

/**
 * Above the form, and in the page from the start, or it is not announced.
 * Datastar puts no answer in the page unless its status is 200, and says so
 * in an event.
 */
fun FlowContent.notOrdered() {
    div {
        id = "not-ordered"
        lt(Lt.alert(color = AlertColor.DANGER))
        role = "alert"
        hidden = true
        attributes["data-on:datastar-fetch"] =
            "evt.detail.el.id === 'order' && " +
            "['started', 'error', 'retries-failed'].includes(evt.detail.type) && " +
            "(el.hidden = evt.detail.type === 'started')"
        p { lt(Lt.alert.title); +"The job has not been ordered" }
        p { +"The board did not answer. Try again in a moment." }
    }
}

/** In the page from the start, or the message is not announced. */
fun FlowContent.receipt(reference: String? = null) {
    div {
        id = "receipt"
        role = "status"
        if (reference != null) {
            div {
                lt(Lt.alert(color = AlertColor.SUCCESS))
                p { +"Job $reference has been ordered." }
            }
        }
    }
}

// fold: the page around the form
private const val DATASTAR =
    "https://cdn.jsdelivr.net/gh/starfederation/datastar@v1.0.4/bundles/datastar.js"

fun HTML.orderPage(content: FlowContent.() -> Unit) {
    lang = "en"
    // The browser's own parts, such as the scrollbars, follow the system too.
    attributes["data-theme"] = "auto"
    head {
        meta(charset = "utf-8")
        meta(name = "viewport", content = "width=device-width, initial-scale=1")
        title("Order a job")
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
                  max-inline-size: 34rem;
                  padding: var(--lt-spacing-5);
                }
                form, main { display: flex; flex-direction: column; gap: var(--lt-spacing-5); }
                form > button { align-self: start; }
                """.trimIndent()
            }
        }
    }
    body {
        main {
            h1 { lt(Lt.heading()); +"Order a job" }
            content()
        }
    }
}
// /fold

/** Stands in for your database. */
private val jobs = ConcurrentHashMap<String, Order>()

fun main() {
    embeddedServer(Netty, port = System.getenv("PORT")?.toInt() ?: 8080) {
        // A form on another site cannot post here as the user.
        install(CSRF) { originMatchesHost() }

        routing {
            staticResources("/webjars", "META-INF/resources/webjars")

            get("/order") {
                val reference = call.request.queryParameters["ordered"]?.takeIf(jobs::containsKey)
                call.respondHtml { orderPage { notOrdered(); orderForm(); receipt(reference) } }
            }

            post("/order") {
                val order = call.receiveParameters().toOrder()
                val faults = faultsIn(order)
                val reference = if (faults.isEmpty()) "222-%04d".format(481 + jobs.size) else null
                if (reference != null) jobs[reference] = order

                when {
                    // Datastar puts the elements in the page by their ids, and
                    // only when the status is 200.
                    call.isDatastar() -> call.respondElements {
                        // Hidden and shown again, the summary takes focus,
                        // also the second time.
                        faultSummary(emptyMap())
                        orderForm(order, faults)
                        receipt(reference)
                    }
                    reference != null -> call.respondRedirect("/order?ordered=$reference")
                    else -> call.respondHtml(HttpStatusCode.UnprocessableEntity) {
                        orderPage { notOrdered(); orderForm(order, faults); receipt() }
                    }
                }
            }

            // One field. Not the summary: it is an alert, and a screen reader
            // reads out every change in it, so it waits for the next submission.
            post("/order/check/{field}") {
                val order = call.receiveParameters().toOrder()
                val faults = faultsIn(order)
                val field = call.parameters["field"]
                // While the user types, a fault can go away, and no new one comes.
                if ("typing" in call.request.queryParameters && field in faults) {
                    return@post call.respond(HttpStatusCode.NoContent)
                }

                call.respondElements {
                    when (field) {
                        "fixer" -> fixerField(order, faults["fixer"])
                        "deliver-by" -> deliverByField(order, faults["deliver-by"])
                    }
                }
            }
        }
    }.start(wait = true)
}

private fun Parameters.toOrder() = Order(
    fixer = this["fixer"].orEmpty().trim(),
    deliverBy = this["deliver-by"].orEmpty(),
    dateUnreadable = this["unreadable"] == "deliver-by",
)

private fun ApplicationCall.isDatastar() = request.header("Datastar-Request") == "true"

/** Answers with elements and no page around them. */
private suspend fun ApplicationCall.respondElements(elements: FlowContent.() -> Unit) =
    respondHtmlPartial {
        class Around(consumer: TagConsumer<*>) :
            HTMLTag("", consumer, emptyMap(), inlineTag = false, emptyTag = false), FlowContent
        Around(this).elements()
    }
