package jobs

// fold: the imports
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.install
import io.ktor.server.engine.embeddedServer
import io.ktor.server.html.respondHtml
import io.ktor.server.html.respondHtmlPartial
import io.ktor.server.http.content.staticResources
import io.ktor.server.netty.Netty
import io.ktor.server.plugins.csrf.CSRF
import io.ktor.server.request.header
import io.ktor.server.response.respond
import io.ktor.server.response.respondRedirect
import io.ktor.server.routing.get
import io.ktor.server.routing.post
import io.ktor.server.routing.routing
import java.util.concurrent.ConcurrentHashMap
import kotlinx.html.*
import no.lotek.*
import no.lotek.html.lt
import no.lotek.html.ltToast
// /fold

data class Job(val reference: String, val ordered: String, val cancelled: Boolean = false)

/** Stands in for your database. */
private val jobs = ConcurrentHashMap(mapOf("222-0481" to Job("222-0481", "4 March 2079")))

/** The job, on the page and in the answer when it has been cancelled. */
fun FlowContent.job(job: Job, justCancelled: Boolean = false) {
    section {
        id = "job"
        h1 {
            lt(Lt.heading())
            tabIndex = "-1"
            // The button that had the focus is gone with this answer.
            if (justCancelled) {
                attributes["data-init"] = "el.focus(); document.getElementById('messages')" +
                    ".show('Job ${job.reference} has been cancelled', {color: 'success'})"
            }
            +"Job ${job.reference}"
        }
        p {
            lt(Lt.paragraph())
            +"Ordered ${job.ordered}. "
            span { lt(Lt.badge()); +(if (job.cancelled) "Cancelled" else "Open to crews") }
        }
        if (!job.cancelled) {
            notCancelled()
            cancelling(job)
        }
    }
}

/** The button and the question. Without the script, the question is a page of its own. */
private fun FlowContent.cancelling(job: Job) {
    val question = Lt.dialog(titleId = "question-title")

    form(action = "/jobs/${job.reference}/cancel", method = FormMethod.get) {
        button {
            lt(Lt.button(variant = ButtonVariant.DANGER))
            attributes["data-on:click__prevent"] = "document.getElementById('question').showModal()"
            +"Cancel the job"
        }
    }

    dialog {
        lt(question.dialog)
        id = "question"
        h2 { lt(question.title); +"Cancel job ${job.reference}?" }
        div { lt(question.body); p { +CONSEQUENCE } }
        form(action = "/jobs/${job.reference}/cancel", method = FormMethod.post) {
            lt(question.footer)
            // Not sent again by itself when nothing came back. The user decides.
            attributes["data-on:submit"] =
                "el.closest('dialog').close(); " +
                "@post('/jobs/${job.reference}/cancel', {retryMaxCount: 0})"
            button {
                lt(Lt.button(variant = ButtonVariant.SECONDARY))
                type = ButtonType.button
                attributes["data-on:click"] = "el.closest('dialog').close()"
                +"Keep the job"
            }
            button { lt(Lt.button(variant = ButtonVariant.DANGER)); +"Cancel the job" }
        }
    }
}

/**
 * On the page, since a toast goes away. Datastar puts nothing in the page
 * when the request failed, and says so in an event.
 */
private fun FlowContent.notCancelled() = div {
    lt(Lt.alert(color = AlertColor.DANGER))
    id = "not-cancelled"
    role = "alert"
    hidden = true
    attributes["data-on:datastar-fetch"] =
        "evt.detail.el.closest('#question') && " +
        "['started', 'error', 'retries-failed'].includes(evt.detail.type) && " +
        "(el.hidden = evt.detail.type === 'started')"
    p { lt(Lt.alert.title); +"The job has not been cancelled" }
    p { +"The board did not answer. Try again in a moment." }
}

private const val CONSEQUENCE = "The crew keeps the advance. This cannot be undone."

// fold: the page around the job
private const val DATASTAR =
    "https://cdn.jsdelivr.net/gh/starfederation/datastar@v1.0.4/bundles/datastar.js"

fun HTML.jobPage(heading: String, content: FlowContent.() -> Unit) {
    lang = "en"
    // The browser's own parts, such as the scrollbars, follow the system too.
    attributes["data-theme"] = "auto"
    head {
        meta(charset = "utf-8")
        meta(name = "viewport", content = "width=device-width, initial-scale=1")
        title(heading)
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
                main { max-inline-size: 34rem; padding: var(--lt-spacing-5); }
                section {
                  display: flex;
                  flex-direction: column;
                  align-items: start;
                  gap: var(--lt-spacing-4);
                }
                """.trimIndent()
            }
        }
    }
    body {
        main { content() }
        ltToast { lt(Lt.toast().host); id = "messages" }
    }
}
// /fold

fun main() {
    embeddedServer(Netty, port = System.getenv("PORT")?.toInt() ?: 8080) {
        // A form on another site cannot post here as the user.
        install(CSRF) { originMatchesHost() }

        routing {
            staticResources("/webjars", "META-INF/resources/webjars")

            get("/jobs/{reference}") {
                val job = call.job() ?: return@get call.respond(HttpStatusCode.NotFound)
                call.respondHtml { jobPage("Job ${job.reference}") { job(job) } }
            }

            // The question for a browser without the script.
            get("/jobs/{reference}/cancel") {
                val job = call.job() ?: return@get call.respond(HttpStatusCode.NotFound)
                call.respondHtml {
                    jobPage("Cancel job ${job.reference}?") {
                        section {
                            h1 { lt(Lt.heading()); +"Cancel job ${job.reference}?" }
                            p { lt(Lt.paragraph()); +CONSEQUENCE }
                            form(action = "/jobs/${job.reference}/cancel", method = FormMethod.post) {
                                button { lt(Lt.button(variant = ButtonVariant.DANGER)); +"Cancel the job" }
                            }
                            a(href = "/jobs/${job.reference}") { lt(Lt.link()); +"Keep the job" }
                        }
                    }
                }
            }

            post("/jobs/{reference}/cancel") {
                val job = call.job()?.copy(cancelled = true)
                    ?: return@post call.respond(HttpStatusCode.NotFound)
                jobs[job.reference] = job
                if (call.isDatastar()) {
                    call.respondElements { job(job, justCancelled = true) }
                } else {
                    call.respondRedirect("/jobs/${job.reference}")
                }
            }
        }
    }.start(wait = true)
}

private fun ApplicationCall.job() = jobs[parameters["reference"].orEmpty()]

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
