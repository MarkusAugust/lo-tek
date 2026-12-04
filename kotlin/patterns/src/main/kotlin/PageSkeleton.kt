package console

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

/** The places in the main menu, written once. */
private val PLACES = listOf("/incidents" to "Incidents", "/sectors" to "Sectors", "/relays" to "Relays")

/**
 * Every page of the app. [at] is the address of the page, and [path] the pages
 * above it.
 */
fun HTML.page(
    at: String,
    heading: String,
    path: List<Pair<String, String>>,
    content: FlowContent.() -> Unit,
) {
    lang = "en"
    head {
        meta(charset = "utf-8")
        meta(name = "viewport", content = "width=device-width, initial-scale=1")
        title("$heading | Meridian Lattice")
        link(rel = "stylesheet", href = LotekWebJar.CSS)
        layout()
    }
    body {
        // First, so it is the first stop for someone using the keyboard.
        a(href = "#main-content") { lt(Lt.skipLink()); +"Skip to main content" }

        header {
            div(classes = "width top") {
                a(href = "/incidents", classes = "name") {
                    attributes["aria-label"] = "Meridian Lattice, console home"
                    +"Meridian Lattice"
                }
                mainMenu(at)
            }
        }

        nav(classes = "width path") {
            attributes["aria-label"] = "You are here"
            ol {
                lt(Lt.breadcrumbs())
                for ((address, name) in path + (at to heading)) {
                    li {
                        a(href = address) {
                            lt(Lt.link())
                            if (address == at) attributes["aria-current"] = "page"
                            +name
                        }
                    }
                }
            }
        }

        main(classes = "width") {
            id = "main-content"
            // Or the skip link moves the view and leaves the focus behind.
            tabIndex = "-1"
            h1 { lt(Lt.heading(size = HeadingSize.XL)); +heading }
            content()
        }

        footer {
            p(classes = "width") {
                lt(Lt.paragraph(size = Size.SMALL))
                +"Meridian Lattice, operations. The duty crew is on the wire around the clock."
            }
        }
    }
}

private fun FlowContent.mainMenu(at: String) {
    val menu = Lt.navigation(id = "main-menu", label = "Main menu")
    nav {
        lt(menu.nav)
        button { lt(Lt.button(variant = ButtonVariant.SECONDARY), menu.button); +"Menu" }
        ul {
            lt(menu.list)
            for ((address, name) in PLACES) {
                li { a(href = address) { if (address == at) attributes["aria-current"] = "page"; +name } }
            }
        }
    }
}

/** The name makes the section a landmark. */
private fun FlowContent.incidents() = section {
    attributes["aria-labelledby"] = "this-week"
    h2 { lt(Lt.heading(size = HeadingSize.M)); id = "this-week"; +"This week" }
    ul {
        lt(Lt.list(variant = ListVariant.PLAIN))
        incident("Sector 9 is dark", "Reported 4 March 2079. Incident LAT-0412.") {
            span { lt(Lt.badge(color = BadgeColor.WARNING)); +"Crews on the way" }
        }
        incident("Someone on the wire in sector 3", "Reported 2 March 2079. Incident LAT-0409. It was us.") {
            span { lt(Lt.badge(color = BadgeColor.SUCCESS)); +"False alarm" }
        }
    }
}

private fun UL.incident(name: String, reported: String, status: P.() -> Unit) = li {
    article {
        lt(Lt.card())
        h3 { lt(Lt.card.title); +name }
        p { lt(Lt.paragraph(size = Size.SMALL)); +reported }
        p { status() }
    }
}

// fold: the layout, which is yours and not LO-TEK's
private fun HEAD.layout() = style {
    unsafe {
        +"""
        /* The scrollbar and the browser's own controls follow the system too. */
        html { color-scheme: light dark; }
        body {
          margin: 0;
          background: var(--lt-color-neutral-canvas);
          color: var(--lt-color-neutral-text);
          font-family: system-ui, sans-serif;
        }
        .width {
          box-sizing: border-box;
          max-inline-size: 60rem;
          margin-inline: auto;
          padding-inline: var(--lt-spacing-4);
        }
        body > header {
          background: var(--lt-color-neutral-surface);
          border-block-end: 1px solid var(--lt-color-neutral-border-subtle);
        }
        .top {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: var(--lt-spacing-2) var(--lt-spacing-4);
          padding-block: var(--lt-spacing-2);
        }
        /* The product's name is a link home, and not a link in a text. */
        .name {
          color: inherit;
          font-size: var(--lt-font-size-l);
          font-weight: 700;
          text-decoration: none;
        }
        .name:focus-visible { outline: var(--lt-focus-ring); outline-offset: 2px; }
        .path { padding-block-start: var(--lt-spacing-4); }
        main, section { display: flex; flex-direction: column; gap: var(--lt-spacing-4); }
        main { padding-block: var(--lt-spacing-5) var(--lt-spacing-7); }
        /* The skip link moves focus here. A click somewhere on the page does too. */
        main:focus:not(:focus-visible) { outline: none; }
        body > footer {
          padding-block: var(--lt-spacing-5);
          background: var(--lt-color-neutral-surface);
          border-block-start: 1px solid var(--lt-color-neutral-border-subtle);
        }
        """.trimIndent()
    }
}
// /fold

fun main() {
    embeddedServer(Netty, port = System.getenv("PORT")?.toInt() ?: 8080) {
        routing {
            staticResources("/webjars", "META-INF/resources/webjars")

            val console = listOf("/" to "Console", "/operations" to "Operations")
            get("/incidents") {
                call.respondHtml {
                    page("/incidents", "Incidents", console) {
                        p {
                            lt(Lt.paragraph(variant = ParagraphVariant.LEAD))
                            +"Every incident on the Lattice, and what the crews are doing about it."
                        }
                        incidents()
                    }
                }
            }
            get("/sectors") {
                call.respondHtml {
                    page("/sectors", "Sectors", console) {
                        p { lt(Lt.paragraph()); +"Nine sectors. One is dark." }
                    }
                }
            }
            get("/relays") {
                call.respondHtml {
                    page("/relays", "Relays", console) {
                        p { lt(Lt.paragraph()); +"All 64 relays answer." }
                    }
                }
            }
        }
    }.start(wait = true)
}
