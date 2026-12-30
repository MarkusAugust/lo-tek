//! What the check says about a file in its own language, as the command line
//! and the language server read it. Each case was a false alarm on a correct
//! app, or a fault nothing found.

// The helpers unwrap too, as the tests may (see clippy.toml).
#![allow(clippy::unwrap_used, clippy::expect_used)]

use lotek_core::text::{lossy, utf16};
use lotek_core::types::{Finding, Reading, Vocabulary};
use lotek_core::{diagnose, manifest};

fn vocabulary() -> Vocabulary {
    let path = concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../interfaces/manifest/manifest.json"
    );
    manifest::from_json(&std::fs::read_to_string(path).unwrap()).unwrap()
}

/// The text as it stands in the file: in Vue the markup is in a `<template>`,
/// beside a script and a style sheet.
fn written(file: &str, text: &str) -> String {
    if !file.ends_with(".vue") {
        return text.to_string();
    }
    format!("<script setup lang=\"ts\">\nconst a = ref<Form>(\"<form>\")\n</script>\n\n<template>\n  {text}\n</template>\n\n<style scoped>\n.a > b {{ color: red }}\n</style>\n")
}

fn found(file: &str, text: &str) -> Vec<Finding> {
    let text = &written(file, text);
    let reading = if file == "page" {
        Reading::Page
    } else {
        Reading::of(file)
    };
    diagnose(&utf16(text), &vocabulary(), None, reading)
}

/// The rule of each finding, and the text it points at.
fn marks(file: &str, text: &str) -> Vec<(String, String)> {
    found(file, text)
        .iter()
        .map(|f| {
            let text = utf16(&written(file, text));
            (f.rule.into(), lossy(&text[f.start..f.end]))
        })
        .collect()
}

fn one(file: &str, text: &str) -> (String, String) {
    let all = marks(file, text);
    assert_eq!(all.len(), 1, "{file}: {text}\n{all:?}");
    all[0].clone()
}

fn clean(file: &str, text: &str) {
    let all = found(file, text);
    assert!(all.is_empty(), "{file}: {text}\n{all:?}");
}

#[test]
fn a_file_is_read_in_the_language_its_name_or_the_editor_says() {
    for name in ["src/a.tsx", "a.jsx", "typescriptreact"] {
        assert_eq!(Reading::of(name), Reading::Jsx, "{name}");
    }
    assert_eq!(Reading::of("a.astro"), Reading::Astro);
    assert_eq!(Reading::of("a.vue"), Reading::Vue);
    assert_eq!(Reading::of("a.svelte"), Reading::Svelte);
    for name in ["views/a.blade.php", "blade"] {
        assert_eq!(Reading::of(name), Reading::Blade, "{name}");
    }
    for name in ["a.html", "a.tsx.html", "stdin", "go-template", "a.ts", ""] {
        assert_eq!(Reading::of(name), Reading::Template, "{name}");
    }
}

#[test]
fn a_type_or_a_component_is_not_the_element_with_its_name() {
    clean(
        "a.tsx",
        "const [a, set] = useState<Form>(x)\nconst b = {} as Partial<Form>\nreturn <form></form>",
    );
    clean("a.tsx", "<Form><form></form></Form>");
    clean("a.astro", "<Button><a href=\"/jobs\">Jobs</a></Button>");
    // A type with one letter, which HTML would take for a link.
    clean(
        "a.tsx",
        "function f(x: Box<A>) {\n  return <button>Order</button>\n}",
    );
    // Without knowing the file, a name in both cases is a component.
    clean("a.html", "<Form><form></form></Form>");
    // The element is still found, and in HTML the case of it says nothing.
    assert_eq!(
        one("a.tsx", "<form><form></form></form>"),
        ("invalid-nesting".into(), "form".into())
    );
    assert_eq!(one("a.html", "<FORM><form></form></FORM>").1, "form");
}

#[test]
fn a_component_can_be_the_label_the_control_or_the_dialog() {
    clean("a.tsx", "<lt-field><NameField /></lt-field>");
    clean(
        "a.tsx",
        "<lt-field><Label>Name<input id=\"n\" /></Label></lt-field>",
    );
    clean(
        "a.astro",
        "<lt-session-timeout><Warning /></lt-session-timeout>",
    );
    // With no component in it, the field has no control.
    assert_eq!(
        one("a.tsx", "<lt-field><label>Name</label></lt-field>").0,
        "field-without-control"
    );
}

#[test]
fn a_slash_closes_the_tag_where_a_compiler_reads_it() {
    for file in ["a.tsx", "a.astro", "a.svelte", "a.vue"] {
        clean(
            file,
            "<div><button aria-label=\"Close\" /><a href=\"/jobs\">Jobs</a></div>",
        );
    }
    clean(
        "a.tsx",
        "<div><button aria-label=\"Close\" {...props}/><a href=\"/jobs\">Jobs</a></div>",
    );
    // A browser does not: the link is inside the button.
    for file in ["a.html", "page"] {
        assert_eq!(
            one(
                file,
                "<div><button aria-label=\"Close\" /><a href=\"/jobs\">Jobs</a></div>"
            ),
            ("invalid-nesting".into(), "a".into())
        );
    }
}

#[test]
fn a_tag_ends_after_the_expressions_in_it() {
    clean(
        "a.tsx",
        "<div><button aria-label=\"Less\" disabled={n > 3} onClick={() => set(n - 1)} /><a href=\"/\">Jobs</a></div>",
    );
    // What comes after the expression is part of the tag.
    assert_eq!(
        one(
            "a.tsx",
            "<lt-toast onClick={() => f()} closeLabel=\"Close\" />"
        ),
        ("unknown-attribute".into(), "closeLabel".into())
    );
    // The `>` in Blade's `->` is not the end of it either.
    for field in [
        "<lt-field @if($errors->has('a')) invalid @endif></lt-field>",
        "<lt-field @if ($errors->has('a')) invalid @endif></lt-field>",
    ] {
        assert_eq!(one("a.blade.php", field).0, "removed-attribute");
    }
    // A brace that does not close hides nothing.
    assert_eq!(
        one("a.html", "<div title={ ><b class=\"lt-buton\"></b>").1,
        "lt-buton"
    );
}

#[test]
fn a_razor_view_always_writes_a_data_attribute() {
    let label =
        |value: &str| format!("<label class=\"lt-label\" data-optional=\"{value}\">A</label>");
    for value in ["@optional", "@Model.Optional", "@(Model.Optional)"] {
        let found = found("Views/_Field.cshtml", &label(value));
        assert_eq!(found.len(), 1, "{value}: {found:?}");
        assert_eq!(found[0].rule, "boolean-with-value");
        assert!(found[0].message.contains("Html.Raw"), "{found:?}");
        // A component leaves it out, and so does a view for another attribute.
        clean("Field.razor", &label(value));
        clean(
            "Views/_Menu.cshtml",
            &format!("<lt-popover open=\"{value}\"></lt-popover>"),
        );
    }
    // Razor refuses an expression between the attributes of a tag helper.
    let helper =
        "<label class=\"lt-label\" asp-for=\"A\" data-optional=\"@Model.Optional\">A</label>";
    let found = found("Views/_Field.cshtml", helper);
    assert!(!found[0].message.contains("Html.Raw"), "{found:?}");
}

#[test]
fn a_comment_in_the_script_is_not_markup() {
    clean(
        "a.tsx",
        "/** The <form> asks. */\n// A <form> again.\nreturn (\n  <form>\n    {/* <form> */}\n  </form>\n)",
    );
    // Nor is the frontmatter in Astro, and what comes after it is.
    let astro = "---\nconst a = \"<button>\"\nconst b = {} as Partial<form>\n---\n<a href=\"/jobs\">Jobs</a>";
    clean("a.astro", astro);
    assert_eq!(
        one("a.astro", &format!("{astro}<b class=\"lt-buton\"></b>")).1,
        "lt-buton"
    );
    // An address is not a comment.
    assert_eq!(
        one("a.tsx", "const a = \"https://x.example\"; <lt-fiel />").1,
        "lt-fiel"
    );
}

#[test]
fn react_writes_html_for_as_for() {
    let field = "<lt-field><label htmlFor=\"fixer\">Fixer</label><input id=\"fixer\" /></lt-field>";
    clean("a.tsx", field);
    // Anywhere else it is an attribute that does nothing.
    assert_eq!(one("a.html", field).0, "control-without-wiring");
}

#[test]
fn react_and_vue_keep_ref_and_key_to_themselves() {
    clean(
        "a.tsx",
        "<lt-toast key=\"t\" ref={toast} className=\"top\" suppressHydrationWarning />",
    );
    clean("a.vue", "<lt-toast ref=\"toast\" key=\"t\" />");
    assert_eq!(
        one("a.html", "<lt-toast ref=\"toast\"></lt-toast>"),
        ("unknown-attribute".into(), "ref".into())
    );
    assert_eq!(one("a.tsx", "<lt-toast label2=\"x\" />").1, "label2");
}

#[test]
fn a_box_or_a_text_can_be_any_element() {
    for html in [
        "<aside class=\"lt-card\">Claim</aside>",
        "<li class=\"lt-card\">Claim</li>",
        "<form class=\"lt-card\"></form>",
        "<fieldset class=\"lt-card\"><legend>Claim</legend></fieldset>",
        "<label class=\"lt-card\">Claim <input type=\"radio\" name=\"c\"></label>",
        "<nav class=\"lt-popover\" popover id=\"menu\">Claims</nav>",
        "<header class=\"lt-dialog__header\"><p class=\"lt-dialog__title\">Claim</p></header>",
        "<h2 class=\"lt-alert__title\">Denied</h2>",
        "<menu class=\"lt-list\"><li>Claim</li></menu>",
        // Not a box, but a button all the same to the keyboard.
        "<details><summary class=\"lt-button\">More</summary>Claim</details>",
    ] {
        clean("a.html", html);
    }
}

#[test]
fn a_class_that_needs_the_element_is_held_to_it() {
    for (html, class) in [
        ("<div class=\"lt-button\">Order</div>", "lt-button"),
        ("<span class=\"lt-label\">Name</span>", "lt-label"),
        ("<div class=\"lt-list\">Claim</div>", "lt-list"),
        // Any element can be a card, and a link still needs its address.
        ("<a class=\"lt-card\">Claim</a>", "lt-card"),
    ] {
        assert_eq!(
            one("a.html", html),
            ("class-on-wrong-tag".into(), class.into())
        );
    }
}

#[test]
fn described_by_on_the_field_wires_a_text_outside_it() {
    let page = |by: &str| {
        format!("<p class=\"lt-help-text\" id=\"terms\">Read the terms.</p><p class=\"lt-help-text\" id=\"more\">More.</p><lt-field described-by=\"{by}\"><label for=\"a\">A</label><input id=\"a\"></lt-field>")
    };
    clean("page", &page("terms more"));
    assert_eq!(one("page", &page("terms")).0, "text-not-wired");
}

#[test]
fn the_codes_of_a_suggestion_are_the_apps_when_the_field_sends_nothing() {
    let field = |name: &str| {
        format!("<lt-suggestion><label for=\"b\">Building</label><input id=\"b\"{name}><ul class=\"lt-suggestion__list\"><li data-value=\"1\">Tower</li></ul></lt-suggestion>")
    };
    clean("a.html", &field(""));
    for name in [" name=\"building\"", " :name=\"key\"", " name={key}"] {
        assert_eq!(one("a.html", &field(name)).0, "value-without-field");
    }
}

#[test]
fn an_attribute_that_does_nothing_on_the_class() {
    let (rule, at) = one(
        "a.html",
        "<input class=\"lt-input\" type=\"date\" data-variant=\"date\">",
    );
    assert_eq!(
        (rule.as_str(), at.as_str()),
        ("removed-attribute", "data-variant=\"date\"")
    );
    assert_eq!(
        one(
            "a.html",
            "<select class=\"lt-select\" data-variant=\"ghost\"></select>"
        ),
        ("unread-attribute".into(), "data-variant=\"ghost\"".into())
    );
    assert_eq!(
        one(
            "a.html",
            "<span class=\"lt-badge\" data-size=\"small\">New</span>"
        )
        .0,
        "unread-attribute"
    );
    for html in [
        // Not a value LO-TEK has: it is something else's.
        "<button class=\"lt-button\" data-state=\"open\">Menu</button>",
        // A class of the app's own can be what reads it.
        "<input class=\"lt-input quantity\" data-variant=\"date\">",
        "<span class=\"lt-badge count\" data-size=\"small\">2</span>",
        // One of the two classes takes it.
        "<input class=\"lt-input lt-search\" type=\"search\" data-state=\"invalid\">",
        "<input class=\"lt-input\" data-variant=\"{{ .Variant }}\">",
        // The component writes it there.
        "<div class=\"lt-toast__message\" data-color=\"success\">Sent</div>",
    ] {
        clean("a.html", html);
    }
}

#[test]
fn a_value_the_stylesheet_does_not_have_on_a_cell() {
    let table = |cell: &str| {
        format!(
            "<table class=\"lt-table\"><caption>Claims</caption><tr><td {cell}>1</td></tr></table>"
        )
    };
    assert_eq!(
        one("a.html", &table("data-align=\"right\"")),
        ("invalid-class-value".into(), "data-align=\"right\"".into())
    );
    for right in [
        "data-align=\"end\"",
        "data-align=\"start\"",
        "data-align=\"${a}\"",
    ] {
        clean("a.html", &table(right));
    }
    // In a table that is not LO-TEK's, the attribute is not either.
    clean(
        "a.html",
        "<table><tr><td data-align=\"right\">1</td></tr></table>",
    );
}

#[test]
fn an_attribute_twice_on_the_same_element() {
    for file in ["a.html", "page", "a.astro", "a.vue"] {
        assert_eq!(
            one(
                file,
                "<ul class=\"lt-list\" class=\"lt-list mine\"><li>x</li></ul>"
            ),
            (
                "duplicate-attribute".into(),
                "class=\"lt-list mine\"".into()
            ),
            "{file}"
        );
    }
    // Without LO-TEK as well, and whatever the case.
    assert_eq!(
        one("page", "<a href=\"/a\" HREF=\"/b\">Jobs</a>").1,
        "HREF=\"/b\""
    );
    for template in [
        "<a href=\"/a\" {{if .Wide}}class=\"a\"{{else}}class=\"b\"{{end}}>Jobs</a>",
        "<a href=\"/a\" {% if wide %}class=\"a\"{% else %}class=\"b\"{% endif %}>Jobs</a>",
        "<a href=\"/a\" <?php if ($w): ?>class=\"a\"<?php else: ?>class=\"b\"<?php endif ?>>Jobs</a>",
        "<a href=\"/a\" @if($w) class=\"a\" @else class=\"b\" @endif>Jobs</a>",
        "<a href=\"/a\" ${wide ? 'class=\"a\"' : 'class=\"b\"'}>Jobs</a>",
        "function f<T extends A | B | C>(x: T) {} <a href=\"/a\">Jobs</a>",
    ] {
        clean("a.html", template);
    }
    // The same value twice loses nothing.
    clean(
        "page",
        "<button type=\"button\" type=\"button\">Order</button>",
    );
    // Vue's :class stands beside class, and becomes one.
    clean(
        "a.vue",
        "<a href=\"/a\" class=\"a\" :class=\"{ b: wide }\">Jobs</a>",
    );
    // TypeScript stops at this one, and React takes the last.
    clean("a.tsx", "<a href=\"/a\" href=\"/b\">Jobs</a>");
}

#[test]
fn a_class_beside_the_set_of_a_builder_function_in_astro() {
    for (html, second) in [
        ("<ul {...lt.list()} class=\"mine\"></ul>", "class=\"mine\""),
        ("<ul class=\"mine\" {...lt.list()}></ul>", "{...lt.list()}"),
        (
            "<ul { ...lt.list({ variant: plain(\"a\") }) } class:list={[\"mine\"]}></ul>",
            "class:list={[\"mine\"]}",
        ),
        (
            "<label {...lt.label()} {...lt.srOnly()}>Name</label>",
            "{...lt.srOnly()}",
        ),
    ] {
        assert_eq!(
            one("a.astro", html),
            ("duplicate-attribute".into(), second.into())
        );
    }
    for right in [
        "<ul {...lt.list()} id=\"mine\"></ul>",
        "<ul class=\"mine\" class:list={[\"wide\"]}></ul>",
        "<ul {...add(lt.list(), \"mine\")}></ul>",
        // What is in this set, the source does not say.
        "<label {...lt.field({ id }).label} class=\"mine\">Name</label>",
        "<ul {...attributes} class=\"mine\"></ul>",
    ] {
        clean("a.astro", right);
    }
    // The last one wins, and nothing is lost that was not meant to be.
    clean("a.svelte", "<ul {...lt.list()} class=\"mine\"></ul>");
}

#[test]
fn a_wrapper_gets_its_control_from_the_one_who_uses_it() {
    let field = |inner: &str| format!("<lt-field><label>Name</label>{inner}</lt-field>");
    for (file, inner) in [
        ("a.tsx", "{children}"),
        ("a.tsx", "<div>{render({ id })}</div>"),
        ("a.tsx", "<form.Field />"),
        ("a.astro", "<slot />"),
        ("a.svelte", "{@render children()}"),
        ("a.svelte", "<slot />"),
        ("a.svelte", "<svelte:element this={\"input\"} />"),
        ("a.vue", "<slot />"),
        ("a.vue", "<component :is=\"control\" />"),
        ("a.vue", "<name-field />"),
    ] {
        clean(file, &field(inner));
        clean(
            file,
            &format!("<lt-session-timeout><p>Ends soon</p>{inner}</lt-session-timeout>"),
        );
    }
    // The text of the label is not the control, and neither is LO-TEK's own.
    for (file, html) in [
        (
            "a.tsx",
            "<lt-field><label>{label}</label></lt-field>".to_string(),
        ),
        ("a.astro", field("<lt-toast />")),
        ("a.html", field("")),
    ] {
        assert_eq!(one(file, &html).0, "field-without-control", "{html}");
    }
    assert_eq!(
        one(
            "a.tsx",
            "<lt-session-timeout><p>Ends soon</p></lt-session-timeout>"
        )
        .0,
        "timeout-without-dialog"
    );
}

#[test]
fn what_is_put_in_a_slot_can_have_the_name() {
    clean("a.astro", "<table class=\"lt-table\"><slot /></table>");
    clean("a.vue", "<table class=\"lt-table\"><job-rows /></table>");
    clean(
        "a.vue",
        "<lt-dialog><dialog class=\"lt-dialog\"><slot /></dialog></lt-dialog>",
    );
    clean(
        "a.tsx",
        "<lt-dialog><dialog><DialogBody /></dialog></lt-dialog>",
    );
    assert_eq!(
        one(
            "a.astro",
            "<table class=\"lt-table\"><tr><td>1</td></tr></table>"
        )
        .0,
        "without-name"
    );
}

#[test]
fn a_class_from_the_framework_can_be_what_reads_an_attribute() {
    for (file, own) in [
        ("a.vue", ":class=\"$style.count\""),
        ("a.vue", "v-bind:class=\"{ count }\""),
        ("a.html", "x-bind:class=\"count\""),
        ("a.html", "data-class=\"{count: $small}\""),
        ("a.html", "data-class:count=\"$small\""),
        ("a.svelte", "class:count={small}"),
        ("a.astro", "class:list={[\"count\"]}"),
        ("a.astro", "{...props}"),
    ] {
        clean(
            file,
            &format!("<span class=\"lt-badge\" {own} data-size=\"small\">2</span>"),
        );
        clean(
            file,
            &format!("<table class=\"lt-table\"><caption>Jobs</caption><tr><td {own} data-align=\"center\">2</td></tr></table>"),
        );
    }
    let cell = |class: &str| {
        format!("<table class=\"lt-table\"><caption>Jobs</caption><tr><td class=\"{class}\" data-align=\"center\">2</td></tr></table>")
    };
    clean("a.html", &cell("status"));
    clean("a.html", &cell("{{ .Class }}"));
    assert_eq!(one("a.html", &cell("lt-sr-only")).0, "invalid-class-value");
}

#[test]
fn svelte_takes_an_event_and_an_action_more_than_once() {
    clean(
        "a.svelte",
        "<button on:click={save} on:click={track} use:tip={a} use:tip={b}>Save</button>",
    );
    assert_eq!(
        one("a.svelte", "<button title=\"a\" title=\"b\">Save</button>").0,
        "duplicate-attribute"
    );
    // Datastar's is an attribute, and the browser drops the second.
    assert_eq!(
        one(
            "a.html",
            "<button data-on:click=\"a()\" data-on:click=\"b()\">Save</button>"
        )
        .0,
        "duplicate-attribute"
    );
}

#[test]
fn what_looks_like_the_beginning_of_a_comment_hides_nothing() {
    // A `/*` after code stays: only a reader of the whole language can tell
    // where it begins, and a regular expression hid the file down to the
    // next comment.
    for before in [
        "const a = b.replace(/\\/*$/, \"\")\nconst c = ",
        "const a = \"//x.example\"; ",
        "const a = 'src/*'; ",
        "const a = b.replace(/\\/\\//g, \"\"); ",
        "const u = `https://x.example`; ",
    ] {
        let text = format!("{before}<lt-fiel />\n/** The end. */");
        assert_eq!(one("a.tsx", &text).1, "lt-fiel", "{text}");
    }
}

#[test]
fn a_line_comment_after_the_code_is_not_markup() {
    // A `//` after code on its line, with no tag, slash, open quote or colon
    // before it there, is a comment, and a tag in it is not markup.
    for line in [
        "const a = 1 // the <form> is below",
        "const a = 1; // the <form> is below",
        "save(); // the <form> is below",
        "const a = \"x\" // the <form> is below",
        "if (open) { close() } // the <form> closes",
    ] {
        clean("a.tsx", &format!("{line}\nreturn <form></form>"));
    }
    // In the text of an element it is text, and the tag after it closes the
    // element.
    clean(
        "a.tsx",
        "<a href=\"/jobs\">\n  {done(a)} // {total}</a>\n<a href=\"/\">Home</a>",
    );
    // A `/*` after code is read, as before.
    assert_eq!(
        one(
            "a.tsx",
            "const a = 1 /* the <form> */\nreturn <form></form>"
        )
        .0,
        "invalid-nesting"
    );
}

#[test]
fn the_names_are_read_in_a_vue_file() {
    assert_eq!(
        one("a.vue", "<button class=\"lt-button\"><svg></svg></button>"),
        ("without-name".into(), "button".into())
    );
    assert_eq!(
        one(
            "a.vue",
            "<table class=\"lt-table\"><tbody><tr><td>1</td></tr></tbody></table>"
        )
        .0,
        "without-name"
    );
    // A <template> in it with a directive is only a place to put one, and
    // what it holds may be there.
    for html in [
        "<button class=\"lt-button\"><template v-if=\"busy\">Saving</template><template v-else>Save</template></button>",
        "<button class=\"lt-button\" @click=\"save\"><svg></svg>{{ label }}</button>",
        "<button class=\"lt-button\" v-text=\"label\"></button>",
        "<button class=\"lt-button\" :aria-label=\"label\"><svg></svg></button>",
        "<table class=\"lt-table\"><template v-if=\"title\"><caption>{{ title }}</caption></template><tbody></tbody></table>",
        "<table class=\"lt-table\"><caption>Jobs</caption><tbody><template v-for=\"j in jobs\" :key=\"j.id\"><tr><td>{{ j.id }}</td></tr></template></tbody></table>",
        "<lt-field><label class=\"lt-label\" :for=\"id\">Name</label><template v-if=\"long\"><textarea :id=\"id\"></textarea></template><input v-else :id=\"id\"></lt-field>",
        "<Modal><template #title>Delete?</template><template #footer=\"{ close }\"><button class=\"lt-button\" @click=\"close\">Close</button></template></Modal>",
        "<p>\n  // not a comment</p><button class=\"lt-button\">Save</button>",
    ] {
        clean("a.vue", html);
    }
    // What is in a <template> without one is not on the page, as in HTML.
    clean("a.vue", "<template><button><svg></svg></button></template>");
    // The other blocks are not markup, and neither is another language in it.
    clean("a.svelte", "<p>x</p>");
    let file = |text: &str| {
        diagnose(&utf16(text), &vocabulary(), None, Reading::Vue)
            .iter()
            .map(|f| f.rule)
            .collect::<Vec<_>>()
    };
    let wrong = "<b class=\"lt-buton\">x</b>";
    assert_eq!(
        file(&format!("<template>{wrong}</template>")),
        ["unknown-class"]
    );
    assert_eq!(
        file(&format!(
            "<docs>{wrong}</docs><template><p>x</p></template>"
        )),
        [""; 0]
    );
    assert_eq!(
        file(&format!("<template lang=\"pug\">\np {wrong}\n</template>")),
        [""; 0]
    );
    // While the file is being written, and a piece of one.
    assert_eq!(file(&format!("<template><div>{wrong}")), ["unknown-class"]);
    assert_eq!(file(wrong), ["unknown-class"]);
}

#[test]
fn what_cannot_be_the_title_does_not_hide_that_there_is_none() {
    let dialog = |inner: &str| {
        format!("<lt-dialog><dialog class=\"lt-dialog\"><p>Delete the job?</p>{inner}</dialog></lt-dialog>")
    };
    for (file, inner) in [
        (
            "a.html",
            "<button class=\"lt-button\"><sl-icon name=\"trash\"></sl-icon> Delete</button>",
        ),
        (
            "a.vue",
            "<button class=\"lt-button\"><TrashIcon /> Delete</button>",
        ),
        ("a.vue", "<a href=\"/jobs\"><TrashIcon /> Jobs</a>"),
        ("a.astro", "<label><Icon /> Name <input></label>"),
    ] {
        assert_eq!(
            one(file, &dialog(inner)),
            ("without-name".into(), "dialog".into()),
            "{inner}"
        );
    }
    for inner in ["<Body />", "<slot />", "<Button>Delete</Button>"] {
        clean("a.vue", &dialog(inner));
    }
}

#[test]
fn a_caption_comes_first_in_a_table() {
    let table = |inner: &str| format!("<table class=\"lt-table\">{inner}</table>");
    for rows in ["<JobRows />", "<slot />", "<tr v-for=\"j in jobs\"></tr>"] {
        assert_eq!(
            one(
                "a.vue",
                &table(&format!("<thead><tr><th>Job</th></tr></thead>{rows}"))
            )
            .0,
            "without-name",
            "{rows}"
        );
    }
    assert_eq!(
        one(
            "a.tsx",
            "<table class=\"lt-table\"><thead><tr><th>Job</th></tr></thead>{rows}</table>"
        )
        .0,
        "without-name"
    );
    clean("a.vue", &table("<JobCaption /><tbody></tbody>"));
    clean(
        "a.tsx",
        "<table class=\"lt-table\">{caption}<tbody></tbody></table>",
    );
}

#[test]
fn a_dialog_can_have_its_host_in_another_piece() {
    let alone = "<dialog class=\"lt-dialog\"><h2>Delete?</h2><p>For good.</p></dialog>";
    for file in ["a.html", "a.astro", "a.vue"] {
        clean(file, alone);
    }
    // On the whole page it is not there, and without a heading nothing names it.
    assert_eq!(one("page", alone).0, "without-name");
    assert_eq!(
        one(
            "a.html",
            "<dialog class=\"lt-dialog\"><p>For good.</p></dialog>"
        )
        .0,
        "without-name"
    );
}

#[test]
fn a_component_of_a_server_template_can_be_the_control() {
    // Blade's components and Livewire's are rendered on the server, and
    // what they render is in another file.
    for inner in [
        "<x-input name=\"email\" />",
        "<x-forms.input name=\"email\" />",
        "<livewire:email-input />",
    ] {
        let field = format!("<lt-field><label class=\"lt-label\">Email</label>{inner}</lt-field>");
        clean("a.blade.php", &field);
        clean(
            "a.blade.php",
            &format!("<lt-session-timeout><p>Ends soon</p>{inner}</lt-session-timeout>"),
        );
    }
    // On the page the server sent, the element is what it is: a name with a
    // dot or a colon is no element the check reads, and the field has no
    // control. `<x-input />` opens an empty custom element, which is a place
    // a script may fill, as `<lt-field>` itself counts it (below).
    for inner in [
        "<x-forms.input name=\"email\" />",
        "<livewire:email-input />",
    ] {
        let field = format!("<lt-field><label class=\"lt-label\">Email</label>{inner}</lt-field>");
        assert_eq!(one("page", &field).0, "field-without-control", "{field}");
    }
    // Vue's <component> is an element of no meaning in any other template.
    assert_eq!(
        one(
            "a.blade.php",
            "<lt-field><label class=\"lt-label\">Email</label><component></component></lt-field>"
        )
        .0,
        "field-without-control"
    );
    // A custom element is sent as it is in a template language without
    // components of the server's, and in Blade one that is not Blade's own.
    // Empty, it is a place a script fills later, as an Astro island is, and
    // `<lt-field>` says nothing about it (`awaitsContent` in
    // `host-element.ts`, since 0.52.0): the check says the same. With
    // content of its own and no control, it is an element like any other.
    let custom =
        "<lt-field><label class=\"lt-label\">Codename</label><fancy-input name=\"codename\"></fancy-input></lt-field>";
    let filled =
        "<lt-field><label class=\"lt-label\">Codename</label><fancy-input name=\"codename\">Codename</fancy-input></lt-field>";
    for file in [
        "a.html",
        "a.twig",
        "a.jinja",
        "a.erb",
        "a.blade.php",
        "page",
    ] {
        clean(file, custom);
        assert_eq!(one(file, filled).0, "field-without-control", "{file}");
    }
    // A name with a colon is a tag the template language reads itself, as
    // JSP's <c:if>, Razor's <vc:email> and Livewire's.
    clean(
        "Views/a.cshtml",
        "<lt-field><label class=\"lt-label\">Email</label><vc:email-input /></lt-field>",
    );
}

#[test]
fn a_value_on_a_cell_is_read_by_what_the_style_sheets_say() {
    let table = |class: &str, row: &str| {
        format!("<table class=\"{class}\"><caption>Jobs</caption><tr{row}><td data-align=\"center\">2</td></tr></table>")
    };
    // A class on the table or a row says nothing about a cell: `w-full`
    // styles the table, and a value no rule reads is still a mistake.
    for (class, row) in [
        ("lt-table w-full", ""),
        ("lt-table", " class=\"odd:bg-gray-50\""),
        ("lt-table jobs", ""),
        ("lt-table", ""),
    ] {
        assert_eq!(
            one("a.html", &table(class, row)).0,
            "invalid-class-value",
            "{class} {row}"
        );
    }
    // A style sheet with a rule for the value bears witness that something
    // reads it, as `.jobs td[data-align="center"]` does.
    let styles =
        lotek_core::styles::read_styles(".jobs td[data-align=\"center\"] { text-align: center }");
    let found = diagnose(
        &utf16(&table("lt-table jobs", "")),
        &vocabulary(),
        Some(&styles),
        Reading::Template,
    );
    assert!(
        found.iter().all(|f| f.rule != "invalid-class-value"),
        "{found:?}"
    );
    // A rule for another value does not.
    let other = lotek_core::styles::read_styles(".jobs td[data-align=\"middle\"] { }");
    let found = diagnose(
        &utf16(&table("lt-table jobs", "")),
        &vocabulary(),
        Some(&other),
        Reading::Template,
    );
    assert!(
        found.iter().any(|f| f.rule == "invalid-class-value"),
        "{found:?}"
    );
}

#[test]
fn tags_that_never_end_are_read_in_a_time_that_grows_with_the_text() {
    // Several hundred kB of `{` that never close in tags took over twelve
    // seconds: every tag looked for its end through the rest of the text,
    // and at every brace for the brace that closes it. An absolute limit
    // fails on a loaded machine, so each text is read at two sizes, eight
    // times apart, as in `a_long_form_is_read_in_time` in names.rs. Linear
    // work grows about eight times, quadratic 64 and cubic 512.
    let vocabulary = vocabulary();
    let mut slow = Vec::new();
    for (piece, reading) in [
        ("<div {", Reading::Template),
        ("<div {", Reading::Jsx),
        ("<div {>", Reading::Template),
        ("<a b={", Reading::Jsx),
        ("<div { ", Reading::Template),
        ("<div ", Reading::Template),
        ("<div title=\"x ", Reading::Template),
        ("<lt-field {", Reading::Page),
    ] {
        let growth = growth(&vocabulary, reading, &|n| piece.repeat(n));
        if growth >= 20.0 {
            slow.push(format!(
                "{piece:?} as {reading:?}: eight times the text took {growth:.1} times as long"
            ));
        }
    }
    assert!(slow.is_empty(), "{}", slow.join("\n"));
}

/// How many times as long the text made with 2000 takes as with 250: about
/// eight for linear work, 64 for quadratic and 512 for cubic. An absolute
/// limit fails on a loaded machine, so the sizes are compared, as in
/// `a_long_form_is_read_in_time` in names.rs. The runs take turns, and the
/// fastest of each counts, so a spike of load lands on both sizes alike.
fn growth(vocabulary: &Vocabulary, reading: Reading, text: &dyn Fn(usize) -> String) -> f64 {
    growth_from(vocabulary, reading, text, 250)
}

/// [`growth`] from `n` to eight times `n`, for work whose square shows only
/// in a longer text.
fn growth_from(
    vocabulary: &Vocabulary,
    reading: Reading,
    text: &dyn Fn(usize) -> String,
    n: usize,
) -> f64 {
    let time = |source: &[u16]| {
        let started = std::time::Instant::now();
        diagnose(source, vocabulary, None, reading);
        started.elapsed()
    };
    let (small, large) = (utf16(&text(n)), utf16(&text(8 * n)));
    let (mut once, mut eight_times) = (std::time::Duration::MAX, std::time::Duration::MAX);
    for _ in 0..2 {
        once = once.min(time(&small)).min(time(&small));
        eight_times = eight_times.min(time(&large));
    }
    eight_times.as_secs_f64() / once.as_secs_f64()
}

#[test]
fn tags_that_end_far_away_are_read_in_a_time_that_grows_with_the_text() {
    // `<div <div <div … >>>`: each `<div` after the first is in the first
    // tag, where HTML reads it as the name of an attribute, and every one
    // was read as a tag with all the text up to the `>` in it.
    let vocabulary = vocabulary();
    let mut slow = Vec::new();
    for (piece, reading) in [
        ("<div ", Reading::Template),
        ("<div class=\"lt-card\" ", Reading::Template),
        ("<div ", Reading::Jsx),
    ] {
        let growth = growth(&vocabulary, reading, &|n| {
            format!("{}{}", piece.repeat(n), ">".repeat(n))
        });
        if growth >= 20.0 {
            slow.push(format!(
                "{piece:?} as {reading:?}: eight times the text took {growth:.1} times as long"
            ));
        }
    }
    assert!(slow.is_empty(), "{}", slow.join("\n"));
}

#[test]
fn a_tag_in_another_tag_is_a_tag_only_in_an_attribute() {
    // HTML reads `<span` here as the name of an attribute of the <div>, and
    // the class was reported twice, once for each. Now once, and the place
    // where the `>` is missing.
    assert_eq!(
        marks("a.html", "<div <span class=\"lt-buton\">x</span>"),
        [
            ("tag-in-tag".to_string(), "span".to_string()),
            ("unknown-class".to_string(), "lt-buton".to_string())
        ]
    );
    // In an expression it is a tag of its own.
    assert_eq!(
        one(
            "a.tsx",
            "<Foo render={() => <div className=\"x\" class=\"lt-buton\" />} />"
        )
        .1,
        "lt-buton"
    );
    assert_eq!(
        one("a.tsx", "<Foo render={() => <lt-fiel />} />").1,
        "lt-fiel"
    );
}

#[test]
fn a_field_has_only_its_own_parts() {
    // The component takes the parts whose nearest field it is, as
    // `ownParts` does: a control in a field inside it is that field's.
    let nested = |inner: &str| {
        format!("<lt-field><label class=\"lt-label\">Outer</label><lt-field><label class=\"lt-label\">Inner</label>{inner}</lt-field></lt-field>")
    };
    for inner in ["<input name=\"a\">", "{{if .A}}<input name=\"a\">{{end}}"] {
        assert_eq!(
            marks("a.html", &nested(inner))
                .iter()
                .filter(|(rule, _)| rule == "field-without-control")
                .count(),
            1,
            "{inner}"
        );
    }
    // With its own control, and each field closed, nothing is wrong.
    clean(
        "a.html",
        "<lt-field><label class=\"lt-label\" for=\"o\">Outer</label><input id=\"o\" name=\"o\"><lt-field><label class=\"lt-label\" for=\"i\">Inner</label><input id=\"i\" name=\"i\"></lt-field></lt-field>",
    );
    // A field closed by the end of what holds it has the text up to there.
    clean(
        "a.html",
        "<div><lt-field><label class=\"lt-label\" for=\"a\">A</label><input id=\"a\" name=\"a\"></div><p>After</p>",
    );
}

#[test]
fn fields_in_fields_are_read_in_a_time_that_grows_with_them() {
    // A loop that forgets </lt-field> nests each field in the one before.
    // Each field read its text to its end, through the fields in it: the
    // square of their number. Now each reads only its own.
    let vocabulary = vocabulary();
    let mut slow = Vec::new();
    for (piece, reading) in [
        ("<lt-field><label>A</label><input>", Reading::Template),
        ("<lt-field><label>A</label><input>", Reading::Page),
        ("<lt-field>", Reading::Template),
        ("<lt-session-timeout><dialog>", Reading::Template),
    ] {
        let growth = growth(&vocabulary, reading, &|n| piece.repeat(n));
        if growth >= 20.0 {
            slow.push(format!(
                "{piece:?} as {reading:?}: eight times the fields took {growth:.1} times as long"
            ));
        }
    }
    assert!(slow.is_empty(), "{}", slow.join("\n"));
}

#[test]
fn a_tag_that_begins_in_another_tag_is_where_a_greater_than_is_missing() {
    // While the `>` is missing, the browser reads `<p` as the name of an
    // attribute of the tag before it, and the element is not there. The
    // place is reported, rather than nothing at all.
    assert_eq!(
        one(
            "a.html",
            "<div class=\"lt-card\"\n<lt-field>x</lt-field></div>"
        ),
        ("tag-in-tag".into(), "lt-field".into())
    );
    let typing = marks(
        "a.html",
        "<input class=\"lt-input\" id=\"c\"\n<p class=\"lt-help-text\">Help</p>",
    );
    assert!(
        typing.contains(&("tag-in-tag".into(), "p".into())),
        "{typing:?}"
    );
    // A tag in an attribute is one of its own, in the languages that have
    // them, and a `<` that is not a tag's is not one.
    for (file, html) in [
        ("a.tsx", "<Foo render={() => <div className=\"x\" />} />"),
        ("a.astro", "<Card title={<b>Jobs</b>} />"),
        ("a.svelte", "<Card render={(a) => a<b ? 1 : 2} />"),
        ("a.vue", "<div v-if=\"a<b && c\">x</div>"),
        ("a.html", "<input title=\"<b>bold</b>\">"),
        ("a.twig", "<input {% if a<b %}checked{% endif %}>"),
        ("a.blade.php", "<input @if($a < $b) disabled @endif>"),
        ("a.html", "<input {{if lt .A .B}}checked{{end}}>"),
        // A tag of the template language, as JSP's, is the template's.
        ("a.jsp", "<input <c:if test=\"${a}\">checked</c:if>>"),
        // In an unquoted value the browser keeps the `<` in the value.
        ("a.html", "<a href=\"/\" title=x<y>Home</a>"),
    ] {
        clean(file, html);
    }
}

/// With no `data-value` on the options, `<lt-suggestion>` writes the text of
/// the chosen option in `.lt-suggestion__value` (`choose()`: `data-value ??
/// label`, and the `suggestion-select` row on the page). The check said the
/// field "stays empty", which sent the developer looking for a fault in the
/// component. It must say what happens: the field gets the text, and the
/// form no code.
#[test]
fn a_value_field_without_codes_receives_the_text_and_the_check_says_so() {
    let page = "<lt-suggestion><label for=\"b\">Breaker</label><input id=\"b\" name=\"breaker\"><input class=\"lt-suggestion__value\" type=\"hidden\" name=\"breaker-code\"><ul class=\"lt-suggestion__list\"><li>Crowbar</li><li>Needle</li></ul></lt-suggestion>";
    let all = found("a.html", page);
    assert_eq!(all.len(), 1, "{all:?}");
    assert_eq!(all[0].rule, "value-without-field");
    assert_eq!(all[0].severity, lotek_core::types::Severity::Warning);
    let message = &all[0].message;
    assert!(!message.contains("stays empty"), "{message}");
    assert!(
        message.contains("writes the text of the chosen option in it"),
        "{message}"
    );
    // Only what is true whatever has a name: without a name on the field,
    // the text is not sent twice, and without one on the value field, it is
    // not sent from there at all.
    for (control, value) in [
        (" name=\"breaker-text\"", " name=\"breaker\""),
        ("", " name=\"breaker\""),
        (" name=\"breaker-text\"", ""),
    ] {
        let page = format!("<lt-suggestion><label for=\"b\">Breaker</label><input id=\"b\"{control}><input class=\"lt-suggestion__value\" type=\"hidden\"{value}><ul class=\"lt-suggestion__list\"><li>Crowbar</li><li>Needle</li></ul></lt-suggestion>");
        let all = found("a.html", &page);
        assert_eq!(all.len(), 1, "{all:?}");
        let message = &all[0].message;
        assert!(!message.contains("twice"), "{control} {value}: {message}");
        assert!(message.contains("no code"), "{control} {value}: {message}");
    }
}

/// What a component cannot work without, found in the host's own text, as
/// `field-without-control` and `timeout-without-dialog` are: a suggestion
/// without its list, a dialog without a `<dialog>` as a direct child, a
/// popover without a panel or without a button, and a session timeout whose
/// warning can never come before the session ends. The component says so in
/// the console; the check said nothing, as a template or as a page. Silent
/// where the host is empty or the template decides.
#[test]
fn a_host_without_what_its_component_needs_is_found() {
    let cases = [
        (
            "<lt-suggestion><label for=\"b\">Breaker</label><input id=\"b\" name=\"b\"><div role=\"status\"></div></lt-suggestion>",
            "suggestion-without-list",
            "lt-suggestion",
        ),
        (
            "<lt-dialog><div><dialog aria-label=\"Delete the job\"><p>Delete the job?</p></dialog></div></lt-dialog>",
            "dialog-without-dialog",
            "lt-dialog",
        ),
        (
            "<lt-dialog><div><p>Delete the job?</p></div></lt-dialog>",
            "dialog-without-dialog",
            "lt-dialog",
        ),
        (
            "<lt-popover><button type=\"button\">Actions</button><ul><li>Archive</li></ul></lt-popover>",
            "popover-without-panel",
            "lt-popover",
        ),
        (
            "<lt-popover><a href=\"#actions\">Actions</a><div id=\"actions\" popover>Archive</div></lt-popover>",
            "popover-without-button",
            "lt-popover",
        ),
        (
            "<lt-session-timeout warn-at=\"1800\" expires-at=\"1500\"><dialog><h2>Ends soon</h2></dialog></lt-session-timeout>",
            "warning-after-expiry",
            "lt-session-timeout",
        ),
        (
            "<lt-session-timeout warn-at=\"1800\"><dialog><h2>Ends soon</h2></dialog></lt-session-timeout>",
            "warning-after-expiry",
            "lt-session-timeout",
        ),
    ];
    for (html, rule, tag) in cases {
        for file in ["a.html", "page"] {
            assert_eq!(
                one(file, html),
                (rule.to_string(), tag.to_string()),
                "{file}: {html}"
            );
        }
        let message = &found("a.html", html)[0];
        assert_eq!(message.severity, lotek_core::types::Severity::Warning);
    }
}

#[test]
fn a_host_the_template_or_another_file_fills_is_not_found_wanting() {
    for (file, html) in [
        // Empty: a region the server has not filled yet.
        ("a.html", "<lt-dialog></lt-dialog>"),
        ("a.html", "<lt-popover></lt-popover>"),
        ("a.html", "<lt-suggestion></lt-suggestion>"),
        // What the docs show.
        ("a.html", "<lt-dialog><dialog class=\"lt-dialog\"><h2>Delete?</h2></dialog></lt-dialog>"),
        ("a.html", "<lt-popover><button type=\"button\" aria-controls=\"m\" popovertarget=\"m\">Actions</button><div id=\"m\" class=\"lt-popover\" popover>Archive</div></lt-popover>"),
        ("a.html", "<lt-suggestion><label for=\"b\">Breaker</label><input id=\"b\"><ul class=\"lt-suggestion__list\" role=\"listbox\"><li>Crowbar</li></ul><div role=\"status\"></div></lt-suggestion>"),
        ("a.html", "<lt-session-timeout warn-at=\"1500\" expires-at=\"1800\"><dialog><h2>Ends soon</h2></dialog></lt-session-timeout>"),
        ("a.html", "<lt-session-timeout><dialog><h2>Ends soon</h2></dialog></lt-session-timeout>"),
        // The trigger as the component finds it: a [role=button], or any
        // element with aria-controls at the panel.
        ("a.html", "<lt-popover><span role=\"button\" tabindex=\"0\">Actions</span><div id=\"m\" popover>Archive</div></lt-popover>"),
        ("a.html", "<lt-popover><a href=\"#m\" aria-controls=\"m\">Actions</a><div id=\"m\" popover>Archive</div></lt-popover>"),
        // A loop, a condition or bound content decides.
        ("a.html", "<lt-dialog>{% if open %}<dialog><h2>Delete?</h2></dialog>{% endif %}</lt-dialog>"),
        ("a.html", "<lt-popover>{{ template \"menu\" . }}</lt-popover>"),
        ("a.tsx", "<lt-suggestion><label htmlFor=\"b\">B</label><input id=\"b\" />{list}</lt-suggestion>"),
        ("a.tsx", "<lt-popover><button type=\"button\">Actions</button><div {...box.panel}>Archive</div></lt-popover>"),
        ("a.tsx", "<lt-suggestion><label htmlFor=\"b\">B</label><input id=\"b\" /><ul {...s.list}></ul></lt-suggestion>"),
        ("a.vue", "<lt-popover><button type=\"button\">Actions</button><div :class=\"panel\">Archive</div></lt-popover>"),
        // Another file gives the part.
        ("a.astro", "<lt-dialog><ConfirmDialog /></lt-dialog>"),
        ("a.tsx", "<lt-popover><MenuButton /><div id=\"m\" popover>Archive</div></lt-popover>"),
        ("a.vue", "<lt-suggestion><label for=\"b\">B</label><input id=\"b\" /><suggestion-list /></lt-suggestion>"),
        // A value the template writes.
        ("a.astro", "<lt-session-timeout warn-at={warnAt}><dialog><h2>Ends soon</h2></dialog></lt-session-timeout>"),
        ("a.vue", "<lt-session-timeout :warn-at=\"warnAt\" expires-at=\"60\"><dialog><h2>Ends soon</h2></dialog></lt-session-timeout>"),
        ("a.html", "<lt-session-timeout warn-at=\"{{ .WarnAt }}\" expires-at=\"60\"><dialog><h2>Ends soon</h2></dialog></lt-session-timeout>"),
    ] {
        clean(file, html);
    }
}

/// Thymeleaf's `th:replace`, `th:insert` and `th:include` and Razor's
/// `<partial>` put markup from another file in the host, as an include in
/// Twig or Go does. The part can be there, so the rules about a missing
/// part say nothing.
#[test]
fn a_part_from_a_thymeleaf_fragment_or_a_razor_partial_is_not_missing() {
    for attribute in [
        "th:replace",
        "th:insert",
        "th:include",
        "data-th-replace",
        "layout:insert",
        "layout:replace",
    ] {
        for html in [
            format!("<lt-dialog><div {attribute}=\"~{{fragments :: dialog}}\"></div></lt-dialog>"),
            format!("<lt-popover><button type=\"button\">Actions</button><div {attribute}=\"~{{fragments :: panel}}\"></div></lt-popover>"),
            format!("<lt-suggestion><label for=\"b\">B</label><input id=\"b\"><div {attribute}=\"~{{fragments :: list}}\"></div></lt-suggestion>"),
            format!("<lt-session-timeout><div {attribute}=\"~{{fragments :: warning}}\"></div></lt-session-timeout>"),
            format!("<lt-field><label class=\"lt-label\">Name</label><div {attribute}=\"~{{fragments :: name}}\"></div></lt-field>"),
        ] {
            clean("a.html", &html);
        }
    }
    for html in [
        "<lt-dialog><partial name=\"_ArchiveDialog\" /></lt-dialog>",
        "<lt-session-timeout><partial name=\"_Warning\" /></lt-session-timeout>",
        "<lt-field><label class=\"lt-label\">Name</label><partial name=\"_NameInput\" /></lt-field>",
    ] {
        clean("a.cshtml", html);
    }
}

/// Only the name of an attribute puts a fragment in: the words in a value,
/// as a title or a note that mentions `th:replace`, do not.
#[test]
fn a_fragment_named_in_a_value_gives_no_part() {
    for html in [
        "<lt-dialog><div title=\"see th:replace\"><p>Archive?</p></div></lt-dialog>",
        "<lt-dialog><div data-note=\"th:include\"><p>Archive?</p></div></lt-dialog>",
    ] {
        assert_eq!(one("a.html", html).0, "dialog-without-dialog", "{html}");
    }
}

/// A part a script puts in later is not missing: an empty custom element
/// that is not LO-TEK's, as the `<astro-island>` of a `client:only` island,
/// and a React Suspense boundary not yet shown, whose opening comment is
/// `$?`, `$~` or `$!`. The components say nothing about either
/// (`awaitsContent` in `host-element.ts`), and the check says the same, in
/// every reading. An icon font's empty `<i>`, an empty `<span>` and an empty
/// element in SVG are never filled, and the part is still missing.
#[test]
fn a_part_still_to_come_is_not_missing() {
    let island =
        "<astro-island uid=\"Z1\" component-url=\"/DateIsland.js\" client=\"only\"></astro-island>";
    let label = "<label class=\"lt-label\">Deliver by</label>";
    let help = "<p class=\"lt-help-text\">A day's warning.</p>";
    for file in ["page", "a.html", "a.twig"] {
        clean(file, &format!("<lt-field>{label}{island}{help}</lt-field>"));
        clean(
            file,
            &format!("<lt-field>{label}<div class=\"slot\">{island}</div></lt-field>"),
        );
        for marker in ["$?", "$~", "$!"] {
            clean(
                file,
                &format!("<lt-field>{label}<!--{marker}--><template id=\"B:0\"></template><!--/$-->{help}</lt-field>"),
            );
        }
        for tag in ["lt-dialog", "lt-popover", "lt-session-timeout"] {
            clean(file, &format!("<{tag}><p>Soon</p>{island}</{tag}>"));
        }
        clean(
            file,
            &format!("<lt-popover><button type=\"button\">Actions</button>{island}</lt-popover>"),
        );
    }
    // A boundary that has been shown is `$`, and its content is all there is.
    assert_eq!(
        one(
            "page",
            &format!("<lt-field>{label}<!--$--><span>Soon</span><!--/$--></lt-field>")
        )
        .0,
        "field-without-control"
    );
    for (inner, rule) in [
        ("<i class=\"icon\"></i>", "field-without-control"),
        ("<span></span>", "field-without-control"),
        ("<lt-rows></lt-rows>", "field-without-control"),
        (
            "<svg aria-hidden=\"true\"><font-face></font-face></svg>",
            "field-without-control",
        ),
        (
            "<astro-island>Loading</astro-island>",
            "field-without-control",
        ),
        (
            "<astro-island><span></span></astro-island>",
            "field-without-control",
        ),
        (
            "<template><astro-island></astro-island></template>",
            "field-without-control",
        ),
    ] {
        let field = format!("<lt-field>{label}{inner}</lt-field>");
        assert_eq!(one("page", &field).0, rule, "{field}");
    }
    assert_eq!(
        one(
            "page",
            "<lt-dialog><span class=\"spacer\"></span><h2>Confirm</h2></lt-dialog>"
        )
        .0,
        "dialog-without-dialog"
    );
    // The comment is the framework's only in the host's own markup: in a
    // value or a script it is text.
    assert_eq!(
        one(
            "page",
            &format!("<lt-field>{label}<p title=\"<!--$?-->\">Soon</p></lt-field>")
        )
        .0,
        "field-without-control"
    );
}

/// Whether an element is empty is `textContent.trim()` in the component, so
/// the check decodes the character references and takes away what
/// JavaScript's `trim()` takes away, and nothing else: `&nbsp;`, `&#32;` and
/// U+3000 are blank, U+0085 is text.
#[test]
fn a_place_still_to_come_is_empty_as_trim_sees_it() {
    let label = "<label class=\"lt-label\">Deliver by</label>";
    for blank in [
        "&nbsp;", "&#32;", "&#x20;", "&ensp;", "\u{3000}", "\u{feff}", " \n\t",
    ] {
        clean(
            "page",
            &format!("<lt-field>{label}<my-x>{blank}</my-x></lt-field>"),
        );
    }
    for text in ["\u{85}", "&#133;", "&hellip;", "x"] {
        let field = format!("<lt-field>{label}<my-x>{text}</my-x></lt-field>");
        assert_eq!(one("page", &field).0, "field-without-control", "{field}");
    }
}

/// An error text without text says nothing yet, and blank is what `trim()`
/// takes away there too: U+FEFF is blank and U+0085 is text, which Rust's
/// `char::is_whitespace` judges the other way round.
#[test]
fn an_error_text_is_empty_as_trim_sees_it() {
    let page = |text: &str| {
        format!("<input id=\"due\" aria-describedby=\"due-error\"><p class=\"lt-error-text\" id=\"due-error\">{text}</p>")
    };
    for blank in ["", "&nbsp;", "\u{3000}", "\u{feff}", "&#xFEFF;"] {
        clean("page", &page(blank));
    }
    // Spaces by a name with a digit in it, and one of two characters.
    for blank in ["&emsp13;", "&emsp14;", "&ThickSpace;", "&ensp;&emsp13;"] {
        clean("page", &page(blank));
    }
    // A name is read as it is written: HTML has no `&thickspace;` or
    // `&NBSP;`, and shows them as text.
    for text in [
        "\u{85}",
        "Write a date",
        "&thickspace;",
        "&NBSP;",
        "&EMSP13;",
    ] {
        assert_eq!(
            one("page", &page(text)).0,
            "error-without-invalid",
            "{text:?}"
        );
    }
}

/// A number from 128 to 159 is read as windows-1252, as HTML reads it, and
/// one that is no character (0, a surrogate, above U+10FFFF) as U+FFFD:
/// `&#133;` is "…" and `&#150;` is "–", where the code points themselves are
/// control characters. The five numbers windows-1252 leaves out stay as they
/// are.
#[test]
fn a_number_is_read_as_html_reads_it() {
    let page = |reference: &str, id: &str| {
        format!("<input aria-label=\"Due\" aria-describedby=\"{reference}\"><p id=\"{id}\">Write a date</p>")
    };
    for (reference, id) in [
        ("note&#133;", "note\u{2026}"),
        ("note&#x85;", "note\u{2026}"),
        ("note&#150;", "note\u{2013}"),
        ("note&#128;", "note\u{20ac}"),
        ("note&#159;", "note\u{178}"),
        ("note&#129;", "note\u{81}"),
        ("note&#157;", "note\u{9d}"),
        // What is no character is U+FFFD.
        ("note&#0;", "note\u{fffd}"),
        ("note&#xD800;", "note\u{fffd}"),
        ("note&#x110000;", "note\u{fffd}"),
        ("note&#99999999999999999999;", "note\u{fffd}"),
        // The few names HTML also has in capitals.
        ("a&AMP;b", "a&b"),
    ] {
        clean("page", &page(reference, id));
    }
    assert_eq!(
        one("page", &page("note&#133;", "note\u{85}")).0,
        "id-not-found"
    );
}

/// What the component sees in a real DOM decides: an element in an SVG
/// `<foreignObject>` or a MathML `<mi>` is HTML, what is in a `<noscript>`
/// is text with scripting on, and `--!>` ends a comment.
#[test]
fn a_place_still_to_come_is_what_the_browser_parses() {
    let label = "<label class=\"lt-label\">Deliver by</label>";
    for inner in [
        "<svg><foreignObject><my-x></my-x></foreignObject></svg>",
        "<svg><g><foreignObject><div><my-x></my-x></div></foreignObject></g></svg>",
        "<math><mi><my-x></my-x></mi></math>",
        "<!--$?--!><template id=\"B:0\"></template><!--/$-->",
    ] {
        clean("page", &format!("<lt-field>{label}{inner}</lt-field>"));
    }
    for inner in [
        "<noscript><my-x></my-x></noscript>",
        "<noscript><!--$?--><template></template><!--/$--></noscript>",
        "<svg><foreignObject><svg><my-x></my-x></svg></foreignObject></svg>",
        "<svg><mi><my-x></my-x></mi></svg>",
    ] {
        let field = format!("<lt-field>{label}{inner}</lt-field>");
        assert_eq!(one("page", &field).0, "field-without-control", "{field}");
    }
}

/// In a template too, React's comment counts only where it is a comment, not
/// in a value or a script.
#[test]
fn a_boundary_in_a_template_is_a_comment_of_its_own() {
    let label = "<label class=\"lt-label\">X</label>";
    for file in ["page", "a.html"] {
        for inner in [
            "<p title=\"<!--$?-->\">x</p>",
            "<script>const a = \"<!--$?-->\"</script>",
        ] {
            let field = format!("<lt-field>{label}{inner}</lt-field>");
            assert_eq!(
                one(file, &field).0,
                "field-without-control",
                "{file}: {field}"
            );
        }
    }
}

/// `lt.sessionTimeout()` writes `aria-describedby` on the dialog since
/// 0.52.0, pointing at `session.description`. A page that leaves the
/// description out has an id that is not there, which is an error as
/// before, and the message names the part to write, not only the id.
#[test]
fn a_session_timeout_without_its_description_is_told_what_to_write() {
    let page = |description: &str| {
        format!("<lt-session-timeout class=\"lt-session-timeout\" data-ignore-morph><dialog class=\"lt-session-timeout__dialog\" role=\"alertdialog\" aria-labelledby=\"session-title\" aria-describedby=\"session-title-description\"><h2 class=\"lt-session-timeout__title\" id=\"session-title\">Your session is ending</h2><p class=\"lt-session-timeout__text\">Your session ends in <span class=\"lt-session-timeout__count\" aria-hidden=\"true\"></span>.</p><span class=\"lt-sr-only\" role=\"status\"></span>{description}<form class=\"lt-session-timeout__actions\" method=\"dialog\"><button class=\"lt-button\" value=\"extend\">Stay connected</button><button class=\"lt-button\" data-variant=\"secondary\" value=\"logout\">Log out</button></form></dialog></lt-session-timeout>")
    };
    let all = found("page", &page(""));
    assert_eq!(all.len(), 1, "{all:?}");
    let f = &all[0];
    assert_eq!(f.rule, "id-not-found");
    assert_eq!(f.severity, lotek_core::types::Severity::Error);
    for words in [
        "aria-describedby=\"session-title-description\"",
        "<lt-session-timeout>",
        "<span class=\"lt-session-timeout__description\" id=\"session-title-description\" hidden></span>",
        "session.description",
    ] {
        assert!(f.message.contains(words), "{words}: {}", f.message);
    }
    clean(
        "page",
        &page("<span class=\"lt-session-timeout__description\" id=\"session-title-description\" hidden></span>"),
    );
    // Another dialog keeps the message about any description.
    let other = found(
        "page",
        "<dialog aria-label=\"Archive\" aria-describedby=\"gone\"><p>Archive?</p></dialog>",
    );
    assert!(
        other
            .iter()
            .all(|f| !f.message.contains("lt-session-timeout")),
        "{other:?}"
    );
}

/// The session timeout's hint is for its description only: the id the
/// builder writes, `<titleId>-description`, or any id while the dialog has
/// no description. Another id in the same `aria-describedby`, and a dialog
/// in the warning that is not its own, keep the message about any
/// description.
#[test]
fn the_session_timeout_hint_is_for_its_description() {
    let timeout = |describedby: &str, inside: &str| {
        format!("<lt-session-timeout><dialog class=\"lt-session-timeout__dialog\" role=\"alertdialog\" aria-labelledby=\"session-title\" aria-describedby=\"{describedby}\"><h2 class=\"lt-session-timeout__title\" id=\"session-title\">Your session is ending</h2>{inside}<form method=\"dialog\"><button class=\"lt-button\" value=\"extend\">Stay connected</button></form></dialog></lt-session-timeout>")
    };
    let hinted = |page: &str| -> Vec<bool> {
        found("page", page)
            .iter()
            .filter(|f| f.rule == "id-not-found")
            .map(|f| f.message.contains("lt-session-timeout__description"))
            .collect()
    };
    let description = "<span class=\"lt-session-timeout__description\" id=\"sd\" hidden></span>";
    // The description is there, and the other id is the author's own text.
    assert_eq!(hinted(&timeout("own-text sd", description)), [false]);
    // The id the builder writes is missing, beside the author's.
    assert_eq!(
        hinted(&timeout("own-text session-title-description", "")),
        [false, true]
    );
    // No description at all: any missing id may be the one meant for it.
    assert_eq!(hinted(&timeout("sd", "")), [true]);
    // A dialog inside the warning's dialog is not the warning's.
    let nested = timeout(
        "sd",
        &format!("{description}<dialog aria-label=\"Help\" aria-describedby=\"gone\"></dialog>"),
    );
    assert_eq!(hinted(&nested), [false]);
}

/// r3-4: `lt.term()`, `Lt.term()` and the recipes write
/// `aria-expanded="false"` on the word from the start, since Safari exposes no
/// state for an `aria-expanded` that only a script writes, and VoiceOver then
/// says neither collapsed nor expanded. A word written by hand without it is a
/// warning, in a template and on a page.
#[test]
fn a_term_word_without_aria_expanded_is_a_warning() {
    let entry = "<dl><div class=\"lt-term__entry\" id=\"t\"><dt>Act of God</dt><dd>Not covered.</dd></div></dl>";
    let old = format!("<p>An <lt-term><a class=\"lt-term\" href=\"#t\" aria-details=\"t\">act of God</a></lt-term>.</p>{entry}");
    for file in ["page", "a.html", "a.tsx", "a.astro", "a.vue"] {
        let all = found(file, &old);
        assert_eq!(all.len(), 1, "{file}: {all:?}");
        let f = &all[0];
        assert_eq!(f.rule, "term-without-expanded", "{file}");
        assert_eq!(f.severity, lotek_core::types::Severity::Warning);
        assert!(
            f.message.contains("aria-expanded=\"false\""),
            "{}",
            f.message
        );
        assert!(f.message.contains("Safari"), "{}", f.message);
        assert!(f.link.ends_with("/components/term/"), "{}", f.link);
        let fix = f.fix.as_ref().expect("a fix");
        assert_eq!(fix.edits.len(), 1);
        let text = utf16(&written(file, &old));
        let e = &fix.edits[0];
        let mut fixed = text[..e.start].to_vec();
        fixed.extend(utf16(&e.text));
        fixed.extend(&text[e.end..]);
        assert_eq!(
            found(file, &lossy(&fixed)[..]).len(),
            0,
            "{file}: {}",
            lossy(&fixed)
        );
    }
    // A template without the glossary is reported too: the link is all it needs.
    assert_eq!(
        one("a.html", "<lt-term><a href=\"#t\">act of God</a></lt-term>").0,
        "term-without-expanded"
    );

    // What the builder and the recipes write, and what a template binds.
    let new = old.replace(
        "aria-details=\"t\"",
        "aria-details=\"t\" aria-expanded=\"false\"",
    );
    for file in ["page", "a.html"] {
        clean(file, &new);
    }
    for (file, word) in [
        ("a.tsx", "<a {...signal.word}>act of God</a>"),
        (
            "a.tsx",
            "<a className=\"lt-term\" href=\"#t\" aria-expanded={open}>act of God</a>",
        ),
        ("a.astro", "<a {...term.word}>act of God</a>"),
        ("a.vue", "<a v-bind=\"term.word\">act of God</a>"),
        (
            "a.vue",
            "<a href=\"#t\" :aria-expanded=\"open\">act of God</a>",
        ),
        (
            "a.html",
            "<a href=\"#t\" th:aria-expanded=\"${open}\">act of God</a>",
        ),
        (
            "a.html",
            "<a href=\"#t\" th:attr=\"aria-expanded=${open}\">act of God</a>",
        ),
        (
            "a.html",
            "<a href=\"#t\" [attr.aria-expanded]=\"open\">act of God</a>",
        ),
        (
            "a.html",
            "<a href=\"#t\" data-attr:aria-expanded=\"$open\">act of God</a>",
        ),
        (
            "a.html",
            "<a href=\"#t\" data-attr-aria-expanded=\"$open\">act of God</a>",
        ),
        (
            "a.html",
            "<a href=\"#t\" data-th-aria-expanded=\"${open}\">act of God</a>",
        ),
        (
            "a.html",
            "<a href=\"#t\" data-th-attr=\"aria-expanded=${open}\">act of God</a>",
        ),
        (
            "a.html",
            "<a href=\"#t\" aria-expanded=\"@open\">act of God</a>",
        ),
        (
            "a.html",
            "<a href=\"#t\" aria-expanded=\"{{ .Open }}\">act of God</a>",
        ),
        ("a.html", "<a href=\"#{{ .Id }}\">act of God</a>"),
        ("a.html", "<a href=\"{{ .Href }}\">act of God</a>"),
    ] {
        clean(file, &format!("<lt-term>{word}</lt-term>"));
    }

    // A link that points at something that is not an entry expands nothing,
    // and the component takes aria-expanded away: term-without-entry says what
    // is wrong.
    let dt = "<lt-term><a href=\"#t\">act of God</a></lt-term><dl><div><dt id=\"t\">Act</dt><dd>Not.</dd></div></dl>";
    assert_eq!(one("page", dt).0, "term-without-entry");
    clean("a.html", dt);
    assert_eq!(
        one("page", "<lt-term><a href=\"#t\">act of God</a></lt-term>").0,
        "term-without-entry"
    );
    // A link with the class and no <lt-term> has no card to expand.
    clean(
        "a.html",
        "<a class=\"lt-term\" href=\"#t\" aria-details=\"t\">act of God</a>",
    );
}

/// A field another file puts in the page, with Thymeleaf's `th:replace` or
/// `th:insert`, is that file's to wire. The label beside it is not reported
/// as unwired: what takes the tag's place is not known here.
#[test]
fn a_field_from_another_file_is_not_reported_as_unwired() {
    for attribute in [
        "th:replace=\"~{fragments :: email}\"",
        "th:insert=\"~{fragments :: email}\"",
        "data-th-replace=\"~{fragments :: email}\"",
    ] {
        for file in ["page", "form.html"] {
            clean(
                file,
                &format!("<lt-field><label class=\"lt-label\">Email</label><input class=\"lt-input\" {attribute}></lt-field>"),
            );
        }
    }
}

#[test]
fn a_class_in_a_template_is_read_as_html_reads_it() {
    // Chromium: a reference is read in the value, and the classes are split
    // on HTML's whitespace, `&#9;`, `&#10;`, `&#12;`, `&#13;` and `&#32;`,
    // and not on a vertical tab or a no-break space.
    clean(
        "a.html",
        r#"<p class="lt-paragraph&#32;lt-error&#45;text">x</p>"#,
    );
    for space in ["&#9;", "&#10;", "&#12;", "&#13;", "&#32;", "&#x20;"] {
        let text = format!(r#"<p class="lt-paragraph{space}lt-paragrap">x</p>"#);
        assert_eq!(
            one("a.html", &text),
            ("unknown-class".into(), "lt-paragrap".into())
        );
    }
    for joined in ["&#11;", "&#160;"] {
        let text = format!(r#"<p class="lt-paragraph{joined}lt-paragraph">x</p>"#);
        assert_eq!(one("a.html", &text).0, "unknown-class", "{joined}");
    }
}

#[test]
fn ids_in_a_long_loop_are_read_in_a_time_that_grows_with_the_text() {
    // Each id in the loop read the whole body of the loop again, and looked
    // through every region of the text: 16,000 of them in one `{{range}}`
    // took 18 s (third disproof, 2026-12-29).
    let vocabulary = vocabulary();
    let mut slow = Vec::new();
    for (name, open, close) in [
        ("a loop", "{{range .Items}}", "{{end}}"),
        (
            "a loop with a break",
            "{{range .Items}}",
            "{{if .Last}}{{break}}{{end}}{{end}}",
        ),
        ("a loop in Jinja", "{% for x in y %}", "{% endfor %}"),
    ] {
        let growth = growth(&vocabulary, Reading::Template, &|n| {
            let items: String = (0..n)
                .map(|i| format!("<li id=\"a{i}\">x</li>\n"))
                .collect();
            format!("<button type=\"button\">Go</button>\n{open}\n{items}{close}")
        });
        if growth >= 20.0 {
            slow.push(format!(
                "{name}: eight times the text took {growth:.1} times as long"
            ));
        }
    }
    assert!(slow.is_empty(), "{}", slow.join("\n"));
}

#[test]
fn tabs_in_many_conditions_are_read_in_a_time_that_grows_with_the_text() {
    // Each node of a host looked through every region of the text to see
    // whether it was kept for elsewhere: 64,000 tabs in conditions took
    // 13 s (fourth disproof, 2026-12-29).
    let growth = growth_from(
        &vocabulary(),
        Reading::Template,
        &|n| {
            let tabs: String = (0..n)
                .map(|i| format!("{{% if a{i} %}}<li><a href=\"#p{i}\">P</a></li>{{% endif %}}\n"))
                .collect();
            format!("<lt-tabs><ul class=\"lt-tabs__list\" aria-label=\"T\">\n{tabs}</ul></lt-tabs>")
        },
        1500,
    );
    assert!(
        growth < 20.0,
        "eight times the text took {growth:.1} times as long"
    );
}

/// In SVG and MathML a `<script>` or a `<style>` holds markup, as the
/// browser reads it, and the classes in it are checked; outside them, and in
/// a `<foreignObject>`, it is raw text (blind tester c, 2026-12-17). A
/// compiler's language keeps its own rules.
#[test]
fn a_script_or_a_style_in_svg_holds_markup() {
    for name in ["script", "style"] {
        let text = format!(r#"<main><svg><{name}><p class="lt-buton">x</p></{name}></svg></main>"#);
        assert_eq!(
            marks("page", &text),
            vec![("unknown-class".to_string(), "lt-buton".to_string())],
            "{text}"
        );
        for raw in [
            format!(r#"<main><{name}><p class="lt-buton">x</p></{name}></main>"#),
            format!(
                r#"<main><svg><foreignObject><{name}><p class="lt-buton">x</p></{name}></foreignObject></svg></main>"#
            ),
            format!(r#"<main><svg></svg><{name}><p class="lt-buton">x</p></{name}></main>"#),
        ] {
            clean("page", &raw);
        }
    }
}

/// A template keeps every script and style sheet as text, in SVG too: the
/// `<svg>` the page's reading follows can be in a template comment, in one
/// branch of a condition or in another file, and the script after it then
/// read as markup (disproof 2026-12-31). So can CDATA in an SVG script,
/// which is text in the browser.
#[test]
fn a_template_keeps_a_script_in_svg_as_text() {
    let script = r#"<script>const badge = (tone) => '<span class="lt-badge lt-badge--' + tone + '">x</span>';</script>"#;
    for (file, before) in [
        (
            "a.gohtml",
            "{{/* Replaced the inline <svg> with an image */}}",
        ),
        ("a.html.j2", "{# The old logo was an inline <svg> #}"),
        ("a.cshtml", "@* The old logo was an inline <svg> *@"),
        ("a.hbs", "{{!-- The old logo was an inline <svg> --}}"),
        (
            "a.gohtml",
            r##"{{ if .Large }}<svg width="48">{{ else }}<svg width="24">{{ end }}<use href="#logo"/></svg>"##,
        ),
        (
            "a.html",
            r#"<th:block th:if="${big}"><svg width="48"></th:block>"#,
        ),
        ("a.html", r#"<svg width="24"><desc>Logo</desc>"#),
    ] {
        clean(file, &format!("{before}{script}"));
    }
    let cdata = r#"<svg viewBox="0 0 10 10" aria-hidden="true"><script><![CDATA[ const badge = (tone) => '<span class="lt-badge lt-badge--' + tone + '">x</span>'; ]]></script><rect width="10" height="10"/></svg>"#;
    clean("a.html", cdata);
    clean("page", &format!("<main>{cdata}</main>"));
}

#[test]
fn scripts_in_svg_side_by_side_are_read_in_a_time_that_grows_with_the_text() {
    // A `<script/>` closes itself in SVG, and each one searched to the next
    // `</script>` or to the end of the page again (disproof 2026-12-31).
    let vocabulary = vocabulary();
    for name in ["script", "style"] {
        let text = |n: usize| {
            format!(
                "<main><svg>{}</svg></main>",
                format!(r#"<{name} href="a.js"/>"#).repeat(n)
            )
        };
        let ratio = growth_from(&vocabulary, Reading::Page, &text, 1000);
        assert!(
            ratio < 24.0,
            "{name}: eight times as many took {ratio:.1} times as long"
        );
    }
}

/// `<style-guide>` and `<script-loader>` are custom elements, and the
/// template hid the rest of the file up to the next `</style>` or
/// `</script>` as if they were a style sheet or a script (disproof
/// 2026-12-31).
#[test]
fn an_element_whose_name_begins_with_script_or_style_is_markup() {
    for name in [
        "style-guide",
        "script-loader",
        "style.guide-x",
        "scriptä-x",
        "script·x-y",
    ] {
        for file in ["a.html", "page"] {
            let text = format!(r#"<main><{name}><p class="lt-buton">x</p></{name}></main>"#);
            assert_eq!(
                marks(file, &text),
                vec![("unknown-class".to_string(), "lt-buton".to_string())],
                "{file}: {text}"
            );
        }
    }
}

/// The field round such an element found its control, which the template
/// had hidden as a style sheet (disproof 2026-12-31).
#[test]
fn a_field_round_such_an_element_finds_its_control() {
    for name in ["style-guide", "style.guide-x", "styleé-x"] {
        clean(
            "a.html",
            &format!(
                r#"<main><form><lt-field><label class="lt-label" for="e">E</label><{name}></{name}><input class="lt-input" id="e"></lt-field></form></main>"#
            ),
        );
    }
}

/// `<style>` or `<script>` in an attribute's value is text, and a template
/// hid the rest of the file from it: a field whose placeholder named the tag
/// found no control (disproof 2026-12-31).
#[test]
fn a_script_or_a_style_in_a_value_is_text() {
    for value in ["<style> or <link>", "<script>", "a <STYLE x>"] {
        let text = format!(
            r#"<main><form><lt-field><label class="lt-label" for="e">E</label><input class="lt-input" id="e" placeholder="{value}"></lt-field><p class="lt-buton">x</p></form></main>"#
        );
        for file in ["a.html", "page"] {
            assert_eq!(
                marks(file, &text),
                vec![("unknown-class".to_string(), "lt-buton".to_string())],
                "{file}: {text}"
            );
        }
    }
}

/// A NUL in a `<textarea>` is U+FFFD there, as in a `<title>`, where a text
/// drops it: the field's value names a link round it, as the browser
/// names it (blind tester c, 2026-12-17).
#[test]
fn a_nul_in_a_text_area_is_its_value() {
    let rules = |text: &str| -> Vec<String> {
        found("page", text)
            .iter()
            .map(|f| f.rule.to_string())
            .collect()
    };
    assert_eq!(
        rules("<main><a href=\"/x\"><textarea>\0</textarea></a></main>"),
        rules("<main><a href=\"/x\"><textarea>a</textarea></a></main>"),
    );
}
