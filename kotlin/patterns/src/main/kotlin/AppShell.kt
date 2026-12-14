package shell

// fold: the imports
import io.ktor.server.engine.embeddedServer
import io.ktor.server.html.respondHtml
import io.ktor.server.http.content.staticResources
import io.ktor.server.netty.Netty
import io.ktor.server.routing.get
import io.ktor.server.routing.routing
import kotlinx.html.*
import no.lotek.*
import no.lotek.html.lt
// /fold

/** Every page of the app. [at] is the address of the page. */
fun HTML.page(at: String, heading: String, content: FlowContent.() -> Unit) {
    lang = "en"
    // The browser's own parts, such as the scrollbars, follow the system too.
    attributes["data-theme"] = "auto"
    head {
        meta(charset = "utf-8")
        meta(name = "viewport", content = "width=device-width, initial-scale=1")
        title("$heading | Meridian Lattice")
        link(rel = "stylesheet", href = LotekWebJar.CSS)
        layout()
    }
    body {
        a(href = "#main-content") { lt(Lt.skipLink()); +"Skip to main content" }
        div(classes = "shell") {
            header(classes = "top") {
                a(href = "/overview", classes = "name") { +"Meridian Lattice" }
                span { +"Vera Lindqvist" }
            }
            div(classes = "side") { mainMenu(at) }
            main {
                id = "main-content"
                tabIndex = "-1"
                h1 { lt(Lt.heading(size = HeadingSize.XL)); +heading }
                content()
            }
        }
    }
}

private fun FlowContent.mainMenu(at: String) {
    val menu = Lt.navigation(
        id = "main-menu", label = "Main menu", orientation = NavigationOrientation.VERTICAL,
    )
    nav {
        lt(menu.nav)
        button { lt(Lt.button(variant = ButtonVariant.SECONDARY), menu.button); +"Menu" }
        ul {
            lt(menu.list)
            place(at, "/overview") { +"Overview" }
            li {
                span { lt(Lt.navigation.heading); id = "operations"; +"Operations" }
                ul {
                    attributes["aria-labelledby"] = "operations"
                    place(at, "/incidents") {
                        +"Incidents "
                        span {
                            lt(Lt.badge(color = BadgeColor.DANGER))
                            +"3 "
                            span { lt(Lt.srOnly()); +"critical" }
                        }
                    }
                    place(at, "/relays") { +"Relays" }
                    place(at, "/crews") { +"Crews" }
                }
            }
        }
    }
}

private fun UL.place(at: String, address: String, name: A.() -> Unit) = li {
    a(href = address) {
        if (address == at) attributes["aria-current"] = "page"
        name()
    }
}

private fun HEAD.layout() = style {
    unsafe {
        +"""
        /* On a narrow window the header and the menu are one bar. With larger
           text the menu goes on to a line of its own. */
        .shell {
          display: flex;
          flex-wrap: wrap;
          align-content: flex-start;
          min-block-size: 100dvh;
        }
        .top, .side {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: var(--lt-spacing-2);
          padding: var(--lt-spacing-2) var(--lt-spacing-4);
          background: var(--lt-color-neutral-surface);
        }
        .top { flex: 999 1 12rem; }
        .side { flex: 1 0 auto; justify-content: flex-end; padding-inline-start: 0; }
        .name { margin-inline-end: auto; color: inherit; font-weight: 700; text-decoration: none; }
        .name:focus-visible { outline: var(--lt-focus-ring); outline-offset: 2px; }
        main {
          box-sizing: border-box;
          flex: 1 0 100%;
          min-inline-size: 0;
          padding: var(--lt-spacing-6) var(--lt-spacing-4);
          border-block-start: 1px solid var(--lt-color-neutral-border-subtle);
        }
        main > * + * { margin-block-start: var(--lt-spacing-3); }
        main:focus:not(:focus-visible) { outline: none; }

        /* The width the navigation unfolds at, or 64rem with NavigationFold.LG. */
        @media (width >= 48rem) {
          .shell {
            display: grid;
            grid-template: auto 1fr / 14rem minmax(0, 1fr);
            align-content: normal;
          }
          .top {
            grid-column: 1 / -1;
            border-block-end: 1px solid var(--lt-color-neutral-border-subtle);
          }
          .side {
            display: block;
            padding: var(--lt-spacing-4) var(--lt-spacing-2);
            border-inline-end: 1px solid var(--lt-color-neutral-border-subtle);
          }
          main { padding-inline: var(--lt-spacing-8); border-block-start: 0; }
        }

        body {
          margin: 0;
          background: var(--lt-color-neutral-canvas);
          color: var(--lt-color-neutral-text);
          font-family: system-ui, sans-serif;
        }
        """.trimIndent()
    }
}

fun main() {
    embeddedServer(Netty, port = System.getenv("PORT")?.toInt() ?: 8080) {
        routing {
            staticResources("/webjars", "META-INF/resources/webjars")

            val pages = mapOf(
                "/overview" to ("Overview" to "One sector is dark. The crews are on the way."),
                "/incidents" to ("Incidents" to "Three of them are critical."),
                "/relays" to (
                    "Relays" to
                        "All 64 relays answer. Relay 36 has had its door open since 21:43, and says it is fine."
                    ),
                "/crews" to ("Crews" to "Eleven crews are out. One has not called in."),
            )
            for ((address, page) in pages) {
                val (heading, text) = page
                get(address) {
                    call.respondHtml { page(address, heading) { p { lt(Lt.paragraph()); +text } } }
                }
            }
        }
    }.start(wait = true)
}
