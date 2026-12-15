package delivery

// fold: the imports
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.install
import io.ktor.server.engine.embeddedServer
import io.ktor.server.html.respondHtml
import io.ktor.server.http.content.staticResources
import io.ktor.server.netty.Netty
import io.ktor.server.plugins.csrf.CSRF
import io.ktor.server.request.receiveParameters
import io.ktor.server.response.respondRedirect
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.routing
import java.time.LocalDate
import kotlinx.html.*
import no.lotek.*
import no.lotek.InputType
import no.lotek.html.lt
// /fold

private val FIRST = LocalDate.of(2079, 1, 1)
private val LAST = LocalDate.of(2079, 12, 31)

/**
 * What the user should do, or nothing. The browser sends a date as
 * 2079-05-31, and nothing when the field is empty or has a date it cannot
 * read, such as 31/02. [unreadable] tells the two apart.
 */
fun faultIn(typed: String, unreadable: Boolean = false): String? {
    if (typed == "" && !unreadable) return "Enter the delivery date"
    val day = runCatching { LocalDate.parse(typed) }.getOrNull()
        ?: return "Type a date that exists, with the day, the month and the year"
    // The browser keeps to min and max, apart from Safari on an iPhone.
    return if (day in FIRST..LAST) null else "The board only takes jobs for 2079"
}

fun FlowContent.deliveryForm(typed: String = "", fault: String? = null) {
    val field = Lt.field(
        id = "deliver-by", required = RequiredMarker.SYMBOL, help = true,
        error = fault != null, invalid = fault != null,
    )
    form(action = "/delivery", method = FormMethod.post) {
        id = "delivery"
        // The server checks, and the browser's own messages would come first.
        attributes["novalidate"] = ""
        div {
            label { lt(field.label); +"Deliver by" }
            input {
                lt(Lt.input(type = InputType.DATE), field.control)
                name = "deliver-by"
                required = true
                min = "$FIRST"
                max = "$LAST"
                if (typed != "") value = typed
                if (fault != null) autoFocus = true
            }
            p { lt(Lt.helpText(), field.help); +"Type the day, the month and the year in the order the field shows them, or pick the date in the calendar." }
            if (fault != null) p { lt(Lt.errorText(), field.error); +fault }
        }
        button { lt(Lt.button()); +"Set the date" }
    }
    // Only the browser knows that a date was typed that it cannot read, so
    // it says so with the form. Without the script, the server asks for a date.
    script(type = "module") {
        unsafe {
            +"""
            const form = document.getElementById("delivery")
            form.addEventListener("formdata", ({ formData }) => {
              if (form.elements["deliver-by"].validity.badInput) formData.set("unreadable", "deliver-by")
            })
            """.trimIndent()
        }
    }
}

// fold: the page around the form
fun HTML.deliveryPage(content: FlowContent.() -> Unit) {
    lang = "en"
    // The browser's own parts, such as the scrollbars, follow the system too.
    attributes["data-theme"] = "auto"
    head {
        meta(charset = "utf-8")
        meta(name = "viewport", content = "width=device-width, initial-scale=1")
        title("Delivery")
        link(rel = "stylesheet", href = LotekWebJar.CSS)
        style {
            unsafe {
                +"""
                body {
                  margin: 0;
                  background: var(--lt-color-neutral-canvas);
                  color: var(--lt-color-neutral-text);
                  font-family: system-ui, sans-serif;
                }
                main, form { display: flex; flex-direction: column; gap: var(--lt-spacing-5); }
                main { max-inline-size: 26rem; padding: var(--lt-spacing-5); }
                form > button { align-self: start; }
                """.trimIndent()
            }
        }
    }
    body {
        main {
            h1 { lt(Lt.heading()); +"Delivery" }
            content()
        }
    }
}
// /fold

fun main() {
    embeddedServer(Netty, port = System.getenv("PORT")?.toInt() ?: 8080) {
        // A form on another site cannot post here as the user.
        install(CSRF) { originMatchesHost() }

        routing {
            staticResources("/webjars", "META-INF/resources/webjars")

            get("/delivery") {
                val set = call.request.queryParameters["set"].orEmpty().takeIf { faultIn(it) == null }
                call.respondHtml {
                    deliveryPage {
                        deliveryForm(typed = set.orEmpty())
                        if (set != null) {
                            p {
                                lt(Lt.paragraph())
                                role = "status"
                                +"The server receives $set, whatever the date looks like in the field."
                            }
                        }
                    }
                }
            }

            post("/delivery") {
                val sent = call.receiveParameters()
                val typed = sent["deliver-by"].orEmpty()
                val fault = faultIn(typed, unreadable = sent["unreadable"] == "deliver-by")
                if (fault == null) {
                    call.respondRedirect("/delivery?set=$typed")
                } else {
                    call.respondHtml(HttpStatusCode.UnprocessableEntity) {
                        deliveryPage { deliveryForm(typed, fault) }
                    }
                }
            }
        }
    }.start(wait = true)
}
