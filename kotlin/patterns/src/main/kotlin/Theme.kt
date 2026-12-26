package appearance

// fold: the imports
import io.ktor.http.Cookie
import io.ktor.http.HttpHeaders
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.install
import io.ktor.server.engine.embeddedServer
import io.ktor.server.html.respondHtml
import io.ktor.server.http.content.staticResources
import io.ktor.server.netty.Netty
import io.ktor.server.plugins.csrf.CSRF
import io.ktor.server.request.receiveParameters
import io.ktor.server.response.header
import io.ktor.server.response.respondRedirect
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.routing
import kotlinx.html.*
import no.lotek.*
import no.lotek.InputType
import no.lotek.html.lt
// /fold

private val THEMES = mapOf("auto" to "Follow the system", "light" to "Light", "dark" to "Dark")

/** The stored choice. The cookie comes from the browser, so it can have anything in it. */
private fun ApplicationCall.storedTheme() = request.cookies["theme"]?.takeIf { it == "light" || it == "dark" }

/** Every page of the app. The theme is in the HTML, so the page is never drawn in the wrong one. */
fun HTML.page(theme: String?, heading: String, content: FlowContent.() -> Unit) {
    lang = "en"
    // "auto" when nothing is stored, so the browser's own parts follow the system.
    attributes["data-theme"] = theme ?: "auto"
    head {
        meta(charset = "utf-8")
        meta(name = "viewport", content = "width=device-width, initial-scale=1")
        title(heading)
        link(rel = "stylesheet", href = LotekWebJar.CSS)
        // fold: the layout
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
                  align-items: start;
                  gap: var(--lt-spacing-6);
                  max-inline-size: 34rem;
                  padding: var(--lt-spacing-5);
                }
                /* As wide as the page and no wider, also with large text. */
                main > .lt-card { align-self: stretch; }
                """.trimIndent()
            }
        }
        // /fold
    }
    body {
        main {
            h1 { lt(Lt.heading()); +heading }
            content()
        }
    }
}

/** The stylesheet reads the choice, and changes the theme at once. The form makes it last. */
fun FlowContent.themePicker(theme: String?) {
    form(action = "/theme", method = FormMethod.post) {
        id = "theme"
        fieldSet {
            lt(Lt.toggleGroup())
            legend { lt(Lt.srOnly()); +"Theme" }
            for ((value, name) in THEMES) {
                label {
                    lt(Lt.toggleGroup.option)
                    radioInput(name = "theme", classes = "lt-theme-control") {
                        this.value = value
                        checked = value == (theme ?: "auto")
                    }
                    +name
                }
            }
        }
        // With the script, the choice is sent when it is made.
        noScript { button { lt(Lt.button()); +"Use this theme" } }
    }
    script(type = "module") { unsafe { +KEEP } }
}

private const val KEEP = """
const form = document.getElementById("theme")
form.addEventListener("change", () => {
  // A stored light or dark would stand in front of "Follow the system".
  // auto does not, and the buttons win over it.
  document.documentElement.dataset.theme = "auto"
  // The request is finished also if the user goes on to another page.
  fetch(form.action, {
    method: "POST",
    body: new URLSearchParams(new FormData(form)),
    redirect: "manual",
    keepalive: true,
  })
})

// Back can bring a page as it was left, with the old choice.
function showStored() {
  const stored = document.cookie.match(/(?:^|; )theme=(light|dark)/)?.[1]
  document.documentElement.dataset.theme = stored ?? "auto"
  for (const button of form.elements.theme) button.checked = button.value === (stored ?? "auto")
}
window.addEventListener("pageshow", showStored)
"""

// fold: something to see the theme on
private fun FlowContent.job() = section {
    lt(Lt.card())
    h2 {
        lt(Lt.card.title)
        +"Job 222-0481 "
        span { lt(Lt.badge()); +"Open to crews" }
    }
    p { lt(Lt.paragraph()); +"The surfaces, the borders and the text all follow the choice." }
    label { lt(Lt.label()); htmlFor = "deliver-by"; +"Deliver by" }
    input { lt(Lt.input(type = InputType.DATE)); id = "deliver-by"; value = "2079-03-14" }
}
// /fold

fun main() {
    embeddedServer(Netty, port = System.getenv("PORT")?.toInt() ?: 8080) {
        // A form on another site cannot post here as the user.
        install(CSRF) { originMatchesHost() }

        routing {
            staticResources("/webjars", "META-INF/resources/webjars")

            get("/jobs") {
                val theme = call.storedTheme()
                // The same address gives another page after another choice.
                call.response.header(HttpHeaders.Vary, HttpHeaders.Cookie)
                call.respondHtml {
                    page(theme, "Appearance") {
                        themePicker(theme)
                        job()
                    }
                }
            }

            post("/theme") {
                val chosen = call.receiveParameters()["theme"]?.takeIf(THEMES::containsKey) ?: "auto"
                // Not httpOnly: the script reads it after Back.
                val year = 365 * 24 * 60 * 60
                val sameSite = mapOf("SameSite" to "Lax")
                call.response.cookies.append(
                    Cookie("theme", chosen, path = "/", maxAge = year, extensions = sameSite),
                )
                call.respondRedirect("/jobs")
            }
        }
    }.start(wait = true)
}
