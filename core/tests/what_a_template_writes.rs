//! What a template language can change in a host, and what it cannot.
//!
//! The check says nothing where the template decides the markup, and that
//! went too far in three ways (blind tester, 2026-12-17):
//!
//! - Template syntax in any attribute value silenced every rule for the
//!   host: `th:text="${name}"` on a `<div>` hid a field without a control,
//!   though Thymeleaf's `th:text` writes only text.
//! - An include of one part, as Thymeleaf's `th:replace`, Go's
//!   `{{ template }}` or Razor's `<partial>`, silenced the faults in the parts
//!   written out beside it. Another file can give a part that is missing,
//!   but it cannot take back a label written out with the wrong `for`.
//! - Razor's `<component type=… />` renders markup from another file, and a
//!   field with one was reported as having no control.
//!
//! And `<lt-suggestion>` without a field was never reported, though the
//! component warns "found no field".

// The helpers unwrap too, as the tests may (see clippy.toml).
#![allow(clippy::unwrap_used, clippy::expect_used)]

use lotek_core::text::utf16;
use lotek_core::types::{Finding, Reading, Vocabulary};
use lotek_core::{diagnose, manifest};

fn vocabulary() -> Vocabulary {
    let path = concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../interfaces/manifest/manifest.json"
    );
    manifest::from_json(&std::fs::read_to_string(path).unwrap()).unwrap()
}

fn found(file: &str, text: &str) -> Vec<Finding> {
    let reading = if file == "page" {
        Reading::Page
    } else {
        Reading::of(file)
    };
    diagnose(&utf16(text), &vocabulary(), None, reading)
}

fn rules(file: &str, text: &str) -> Vec<&'static str> {
    found(file, text).iter().map(|f| f.rule).collect()
}

fn reports(file: &str, text: &str, rule: &str) {
    let all = rules(file, text);
    assert!(
        all.contains(&rule),
        "{file}: {text}\nwanted {rule}, got {all:?}"
    );
}

fn clean(file: &str, text: &str) {
    let all = found(file, text);
    assert!(all.is_empty(), "{file}: {text}\n{all:?}");
}

/// Thymeleaf's `th:text` writes text, escaped, and `th:if` and `th:each`
/// only leave out or repeat what is written. None of them can give a field
/// its control, or a suggestion its list. Template syntax in a value, as
/// Go's `class="{{ .Class }}"`, cannot either.
#[test]
fn template_syntax_in_a_value_does_not_hide_a_missing_part() {
    for attribute in [
        "th:text=\"${name}\"",
        "data-th-text=\"${name}\"",
        "th:if=\"${show}\"",
        "th:unless=\"${hide}\"",
        "th:each=\"x : ${xs}\"",
        "th:title=\"${hint}\"",
        "title=\"{{ .Hint }}\"",
        "class=\"{{ .Class }}\"",
        "data-note=\"@Model.Note\"",
    ] {
        reports(
            "a.html",
            &format!("<lt-field><label>Name</label><div {attribute}></div></lt-field>"),
            "field-without-control",
        );
    }
    reports(
        "a.html",
        "<lt-field><label th:text=\"${label}\">Name</label></lt-field>",
        "field-without-control",
    );
    reports(
        "a.html",
        "<lt-suggestion><label class=\"lt-label\" for=\"c\">City</label><input class=\"lt-input\" id=\"c\"><p th:text=\"${hint}\">h</p></lt-suggestion>",
        "suggestion-without-list",
    );
    reports(
        "a.cshtml",
        "<lt-field><label>Name</label><span title=\"@Model.Hint\"></span></lt-field>",
        "field-without-control",
    );
}

/// What can put markup in still counts: `th:utext` writes HTML as it is, a
/// class from the template can make an element the list, and an expression
/// in the text can be markup, as Go's `template.HTML` and Razor's
/// `IHtmlContent` are written unescaped.
#[test]
fn what_can_give_markup_still_counts() {
    for (file, html) in [
        ("a.html", "<lt-field><label>Name</label><div th:utext=\"${input}\"></div></lt-field>"),
        ("a.html", "<lt-field><label>Name</label><div data-th-utext=\"${input}\"></div></lt-field>"),
        ("a.html", "<lt-field><label>Name</label>{{ .Input }}</lt-field>"),
        ("a.cshtml", "<lt-field><label>Name</label><span>@Model.Input</span></lt-field>"),
        ("a.html", "<lt-suggestion><label for=\"c\">City</label><input id=\"c\"><ul th:class=\"${list}\"></ul></lt-suggestion>"),
        ("a.html", "<lt-suggestion><label for=\"c\">City</label><input id=\"c\"><ul class=\"{{ .List }}\"></ul></lt-suggestion>"),
    ] {
        clean(file, html);
    }
}

/// A condition or a loop on a part still decides: of two error texts, one
/// with `th:if` and one with `th:unless`, only one is on the page.
#[test]
fn a_condition_on_a_part_still_decides() {
    reports(
        "a.html",
        "<lt-field><label for=\"a\">N</label><input id=\"a\"><p class=\"lt-error-text\">One</p><p class=\"lt-error-text\">Two</p></lt-field>",
        "part-repeated",
    );
    for (yes, no) in [
        ("th:if=\"${a}\"", "th:unless=\"${a}\""),
        ("data-th-if=\"${a}\"", "data-th-unless=\"${a}\""),
        ("th:case=\"'a'\"", "th:case=\"*\""),
    ] {
        clean(
            "a.html",
            &format!("<lt-field><label for=\"a\">N</label><input id=\"a\"><p class=\"lt-error-text\" {yes}>One</p><p class=\"lt-error-text\" {no}>Two</p></lt-field>"),
        );
    }
    // Each control is judged as written: the label points at only one of
    // them, and the other is on the page without it when `x` is true. See
    // `a_condition_or_a_loop_does_not_hide_a_fault_in_what_it_holds`.
}

/// An include beside the parts written out can give a part that is
/// missing, but it does not change the label and the field written out: a
/// label whose `for` names another id is still not wired to the field.
#[test]
fn an_include_does_not_hide_a_fault_in_what_is_written() {
    let written = "<label for=\"a\">N</label><input class=\"lt-input\" id=\"b\">";
    for (file, include) in [
        ("a.html", "<div th:replace=\"~{f :: help}\"></div>"),
        ("a.html", "<div th:insert=\"~{f :: help}\"></div>"),
        ("a.html", "<div data-th-replace=\"~{f :: help}\"></div>"),
        ("a.html", "<div layout:insert=\"~{f :: help}\"></div>"),
        ("a.html", "<div th:utext=\"${help}\"></div>"),
        ("a.html", "{{ template \"help\" . }}"),
        ("a.html", "{{- template \"help\" . -}}"),
        ("a.html", "{{ partial \"help.html\" . }}"),
        ("a.html", "{{> help}}"),
        ("a.html", "{% include \"help.html\" %}"),
        ("a.html", "{%- include 'help.html' -%}"),
        ("a.html", "{% render 'help' %}"),
        ("a.html", "<%= render \"help\" %>"),
        ("a.html", "<%- include('help') %>"),
        ("a.html", "<?php include 'help.php'; ?>"),
        ("a.html", "@template.fragments.help()"),
        ("a.cshtml", "<partial name=\"_Help\" />"),
        (
            "a.cshtml",
            "<component type=\"typeof(Help)\" render-mode=\"Static\" />",
        ),
        ("a.cshtml", "@await Html.PartialAsync(\"_Help\")"),
        ("a.cshtml", "@Html.Partial(\"_Help\")"),
        ("a.cshtml", "@await Component.InvokeAsync(\"Help\")"),
        ("a.blade.php", "@include('help')"),
    ] {
        reports(
            file,
            &format!("<lt-field>{written}{include}</lt-field>"),
            "control-without-wiring",
        );
    }
    // A part written twice is written twice, whatever the include adds.
    reports(
        "a.html",
        "<lt-field><label for=\"a\">N</label><input id=\"a\"><p class=\"lt-error-text\">One</p><p class=\"lt-error-text\">Two</p>{{ template \"help\" . }}</lt-field>",
        "part-repeated",
    );
}

/// What an include can give is not missing: the control, the list, the
/// label, or the field for the codes.
#[test]
fn an_include_still_gives_a_missing_part() {
    for (file, html) in [
        ("a.html", "<lt-field><label>Name</label>{{ template \"input\" . }}</lt-field>"),
        ("a.html", "<lt-field><label>Name</label>{% include \"input.html\" %}</lt-field>"),
        ("a.html", "<lt-suggestion><label for=\"c\">City</label><input id=\"c\">{{ template \"list\" . }}</lt-suggestion>"),
        ("a.cshtml", "<lt-field><label>Name</label><component type=\"typeof(NameInput)\" render-mode=\"Static\" /></lt-field>"),
        ("a.cshtml", "<lt-field><label>Name</label>@await Html.PartialAsync(\"_NameInput\")</lt-field>"),
        ("a.html", "<lt-suggestion><input id=\"c\" name=\"c\"><ul class=\"lt-suggestion__list\"><li data-value=\"1\">One</li></ul><div th:replace=\"~{f :: label}\"></div></lt-suggestion>"),
        ("a.html", "<lt-suggestion><label for=\"c\">City</label><input id=\"c\" name=\"c\"><ul class=\"lt-suggestion__list\"><li data-value=\"1\">One</li></ul>{{ template \"code\" . }}</lt-suggestion>"),
    ] {
        clean(file, html);
    }
}

/// A part that is itself a placeholder for another file's markup is not
/// what the page gets: a label with `th:replace`, or a field inside an
/// element whose content `th:insert` or `th:utext` replaces. `th:text`
/// replaces it with text, which gives no field: see
/// `an_include_in_place_of_a_part_does_not_hide_the_others`.
#[test]
fn a_placeholder_part_is_not_judged() {
    for html in [
        "<lt-field><label for=\"a\" th:replace=\"~{f :: label}\">N</label><input id=\"b\"></lt-field>",
        "<lt-field><label for=\"a\">N</label><div th:insert=\"~{f :: input}\"><input id=\"b\"></div></lt-field>",
        "<lt-field><label for=\"a\">N</label><div th:utext=\"${x}\"><input id=\"b\"></div></lt-field>",
    ] {
        clean("a.html", html);
    }
}

/// `<lt-suggestion>` without an `<input>` or a `[role="combobox"]` gives
/// the component nothing to listen to, and it says "found no field". It is
/// silent when the host is empty, or a script puts a part in later.
#[test]
fn a_suggestion_without_a_field_is_found() {
    let without = "<lt-suggestion><label class=\"lt-label\">City</label><ul class=\"lt-suggestion__list\"><li>Oslo</li></ul></lt-suggestion>";
    for file in ["page", "a.html", "a.cshtml", "a.vue", "a.tsx"] {
        reports(file, without, "suggestion-without-field");
    }
    let message = found("page", without)
        .into_iter()
        .find(|f| f.rule == "suggestion-without-field")
        .unwrap()
        .message;
    assert!(message.contains("found no field"), "{message}");
    reports(
        "page",
        "<lt-suggestion><label>City</label><input type=\"hidden\" name=\"c\"><ul class=\"lt-suggestion__list\"><li>Oslo</li></ul></lt-suggestion>",
        "suggestion-without-field",
    );
    for (file, html) in [
        ("page", "<lt-suggestion></lt-suggestion>"),
        ("page", "<lt-suggestion><label>City</label><astro-island></astro-island></lt-suggestion>"),
        ("page", "<lt-suggestion><label for=\"c\">City</label><div role=\"combobox\" id=\"c\" tabindex=\"0\"></div><ul class=\"lt-suggestion__list\"><li>Oslo</li></ul><div role=\"status\"></div></lt-suggestion>"),
        ("a.html", "<lt-suggestion><label>City</label>{{ template \"input\" . }}<ul class=\"lt-suggestion__list\"><li>Oslo</li></ul></lt-suggestion>"),
        ("a.html", "<lt-suggestion><label>City</label><div th:replace=\"~{f :: input}\"></div><ul class=\"lt-suggestion__list\"><li>Oslo</li></ul></lt-suggestion>"),
        ("a.html", "<lt-suggestion><label>City</label><div {{ .Attrs }}></div><ul class=\"lt-suggestion__list\"><li>Oslo</li></ul></lt-suggestion>"),
        ("a.tsx", "<lt-suggestion><label>City</label><CityInput /><ul className=\"lt-suggestion__list\"><li>Oslo</li></ul></lt-suggestion>"),
        ("a.vue", "<lt-suggestion><label>City</label><div v-bind=\"field\"></div><ul class=\"lt-suggestion__list\"><li>Oslo</li></ul></lt-suggestion>"),
    ] {
        let all = rules(file, html);
        assert!(
            !all.contains(&"suggestion-without-field"),
            "{file}: {html}\n{all:?}"
        );
    }
}

/// Thymeleaf's `th:field` gives the field its `id` and `name` from the
/// form's object, as Razor's `asp-for` does: a label whose `for` names the
/// field is wired on the page.
#[test]
fn th_field_gives_the_id() {
    for attribute in ["th:field=\"*{email}\"", "data-th-field=\"*{email}\""] {
        clean(
            "a.html",
            &format!("<lt-field><label for=\"email\">Email</label><input {attribute}><p class=\"lt-help-text\" th:text=\"${{hint}}\">Hint</p></lt-field>"),
        );
    }
    clean(
        "a.html",
        "<lt-suggestion><label for=\"city\">City</label><input th:field=\"*{city}\"><input class=\"lt-suggestion__value\" type=\"hidden\" th:field=\"*{code}\"><ul class=\"lt-suggestion__list\"><li data-value=\"1\" th:text=\"${c}\">Oslo</li></ul><div role=\"status\"></div></lt-suggestion>",
    );
}

/// A label whose `for` the template writes points at what only the server
/// knows. Template syntax in the value silenced the whole host before, and
/// now only this.
#[test]
fn a_label_for_from_the_template_is_not_judged() {
    for (file, value) in [
        ("a.html", "{{ .ID }}"),
        ("a.html", "${id}"),
        ("a.html", "<?= $id ?>"),
        ("a.html", "<%= id %>"),
        ("a.cshtml", "@Model.Id"),
        ("a.html", "{id}"),
    ] {
        clean(
            file,
            &format!("<lt-field><label for=\"{value}\">N</label><input id=\"email\"></lt-field>"),
        );
    }
}

/// An expression in a value or in a text writes that value or that text,
/// in Go, Jinja and Razor as in Thymeleaf, and an expression can only add
/// to what is written out beside it (blind tester, second round,
/// 2026-12-18). `value="{{.Email}}"` on the field, a label written as
/// `{{.Label}}` or a help text as `{{.Hint}}` silenced the label with the
/// wrong `for` beside them.
#[test]
fn an_expression_in_a_value_or_a_text_does_not_hide_what_is_written() {
    let label = "<label class=\"lt-label\" for=\"e-mail\">E</label>";
    let input = "<input class=\"lt-input\" id=\"email\" name=\"email\"";
    for (file, html) in [
        ("a.tmpl", format!("<lt-field>{label}{input} value=\"{{{{.Email}}}}\"></lt-field>")),
        ("a.tmpl", format!("<lt-field>{label}{input} placeholder=\"{{{{.Hint}}}}\"></lt-field>")),
        ("a.tmpl", format!("<lt-field><label class=\"lt-label\" for=\"e-mail\" title=\"{{{{.Hint}}}}\">E</label>{input}></lt-field>")),
        ("a.tmpl", format!("<lt-field><label class=\"lt-label\" for=\"e-mail\">{{{{.Label}}}}</label>{input}></lt-field>")),
        ("a.tmpl", format!("<lt-field>{label}{input}><p class=\"lt-help-text\">{{{{.Hint}}}}</p></lt-field>")),
        ("a.html", format!("<lt-field>{label}{input} value=\"{{{{ form.email }}}}\"></lt-field>")),
        ("a.html", format!("<lt-field>{label}{input} th:value=\"${{x}}\"></lt-field>")),
        ("a.cshtml", format!("<lt-field>{label}{input} value=\"@Model.Email\" /></lt-field>")),
        ("a.cshtml", format!("<lt-field>{label}{input} /><p class=\"lt-help-text\">@Model.Hint</p></lt-field>")),
        ("a.html", format!("<lt-field>{label}{input}><p class=\"lt-help-text\"><?= $hint ?></p></lt-field>")),
    ] {
        reports(file, &html, "control-without-wiring");
    }
    // A missing part is not where a text is: a help text, a paragraph.
    reports(
        "a.tmpl",
        "<lt-field><label class=\"lt-label\">E</label><p class=\"lt-help-text\">{{.Hint}}</p></lt-field>",
        "field-without-control",
    );
    for (file, html) in [
        ("a.tmpl", "<lt-popover><button class=\"lt-button\" type=\"button\" popovertarget=\"h\">?</button><div class=\"lt-popover\" popover><p>{{.X}}</p></div></lt-popover>"),
        ("a.tmpl", "<lt-popover><button class=\"lt-button\" type=\"button\" popovertarget=\"h\">?</button><div class=\"lt-popover\" popover title=\"{{.X}}\"><p>x</p></div></lt-popover>"),
        ("a.cshtml", "<lt-popover><button class=\"lt-button\" type=\"button\" popovertarget=\"h\">?</button><div class=\"lt-popover\" popover=\"auto\"><p>@Model.PlanHelp</p></div></lt-popover>"),
    ] {
        reports(file, html, "panel-without-id");
    }
    for (file, html) in [
        ("a.tmpl", "<lt-tabs><ul class=\"lt-tabs__list\"><li><a href=\"#a\">A</a></li></ul><section class=\"lt-tabs__panel\" id=\"a\"><p>{{.X}}</p></section></lt-tabs>"),
        ("a.cshtml", "<lt-tabs><ul class=\"lt-tabs__list\"><li><a href=\"#a\">A</a></li></ul><section class=\"lt-tabs__panel\" id=\"a\"><p>@Model.X</p></section></lt-tabs>"),
        ("a.html", "<lt-dialog><dialog class=\"lt-dialog\" id=\"c\"><div class=\"lt-dialog__body\"><p>Cancel {{ name }}?</p></div></dialog></lt-dialog>"),
    ] {
        reports(file, html, "without-name");
    }
}

/// An expression where a part can stand can still be the part: Go's
/// `template.HTML`, WTForms' `{{ form.email }}` and Razor's `IHtmlContent`
/// write markup.
#[test]
fn an_expression_where_a_part_can_stand_can_be_it() {
    for (file, html) in [
        ("a.tmpl", "<lt-field><label class=\"lt-label\">E</label>{{.Input}}</lt-field>"),
        ("a.html", "<lt-field><label class=\"lt-label\">E</label>{{ form.email(class=\"lt-input\") }}</lt-field>"),
        ("a.html", "<lt-field><label class=\"lt-label\">E {{ form.email }}</label></lt-field>"),
        ("a.cshtml", "<lt-field><label class=\"lt-label\">E</label>@Html.TextBoxFor(m => m.Email)</lt-field>"),
        ("a.tmpl", "<lt-suggestion><label for=\"c\">C</label><input id=\"c\">{{.List}}</lt-suggestion>"),
        ("a.tmpl", "<lt-field><input class=\"lt-input\" id=\"e\">{{.Label}}</lt-field>"),
    ] {
        clean(file, html);
    }
}

/// An include gives what can stand where it is. One in a tab panel cannot
/// give the tab list its name, written out without one beside it.
#[test]
fn an_include_gives_only_what_can_stand_where_it_is() {
    let list = "<ul class=\"lt-tabs__list\"><li><a href=\"#a\">A</a></li></ul>";
    for (file, include) in [
        ("a.tmpl", "{{template \"x\" .}}"),
        ("a.html", "{% include \"x.html\" %}"),
        ("a.html", "<div th:replace=\"~{f :: x}\"></div>"),
        ("a.cshtml", "<partial name=\"_X\" />"),
    ] {
        reports(
            file,
            &format!("<lt-tabs>{list}<section class=\"lt-tabs__panel\" id=\"a\">{include}</section></lt-tabs>"),
            "without-name",
        );
    }
    // What the template writes in the heading the host points at can be
    // its name: PHP's `<?= ?>` is a comment to the browser, and no text.
    clean(
        "a.html",
        "<lt-error-summary aria-labelledby=\"t\"><h2 id=\"t\"><?= $title ?></h2><ul class=\"lt-list\"><li><a href=\"#a\">A</a></li></ul></lt-error-summary>",
    );
    // A field without a label beside an include can get one from it.
    for (file, include) in [
        ("a.tmpl", "{{template \"label\" .}}"),
        ("a.cshtml", "<partial name=\"_Label\" />"),
        ("a.html", "<div th:replace=\"~{f :: label}\"></div>"),
    ] {
        clean(
            file,
            &format!("<lt-field><input class=\"lt-input\" id=\"e\">{include}</lt-field>"),
        );
    }
}

/// A written id wins over the one `th:field` and `asp-for` would give:
/// Spring and ASP.NET Core keep an attribute written on the tag
/// (`TagHelperOutputExtensions.MergeAttributes` does not override one).
#[test]
fn a_written_id_wins_over_the_model() {
    reports(
        "a.html",
        "<lt-field><label class=\"lt-label\" for=\"fullName\">N</label><input class=\"lt-input\" type=\"text\" id=\"full-name\" th:field=\"*{fullName}\"></lt-field>",
        "control-without-wiring",
    );
    reports(
        "a.cshtml",
        "<lt-field><label class=\"lt-label\" for=\"Email\">E</label><input asp-for=\"Email\" id=\"email-address\" class=\"lt-input\" /></lt-field>",
        "control-without-wiring",
    );
    clean(
        "a.html",
        "<lt-field><label class=\"lt-label\" for=\"full-name\">N</label><input class=\"lt-input\" type=\"text\" id=\"full-name\" th:field=\"*{fullName}\"></lt-field>",
    );
}

/// `asp-for` on a `bool` writes `type="checkbox"`: without a written type,
/// the type is the model's, and a class that needs one is not judged.
/// `th:field` writes no type, so there the written one counts.
#[test]
fn asp_for_can_give_the_type() {
    clean(
        "a.cshtml",
        "<input asp-for=\"Newsletter\" class=\"lt-checkbox\" />",
    );
    reports(
        "a.cshtml",
        "<input asp-for=\"Newsletter\" type=\"text\" class=\"lt-checkbox\" />",
        "class-on-wrong-tag",
    );
    reports(
        "a.html",
        "<input th:field=\"*{newsletter}\" class=\"lt-checkbox\" />",
        "class-on-wrong-tag",
    );
}

/// Template syntax in a tag, outside the values, writes attributes or the
/// name itself, and decides the element: `<lt-tabs${inner}>` in a string
/// can be another tabs, which owns the tab list in it.
#[test]
fn template_syntax_in_a_tag_decides_the_element() {
    clean(
        "a.html",
        "<lt-tabs><ul class=\"lt-tabs__list\" aria-label=\"Outer\"><li><a href=\"#ya\">YA</a></li></ul><section class=\"lt-tabs__panel\" id=\"ya\"><lt-tabs${inner}><ul class=\"lt-tabs__list\" aria-label=\"Inner\"><li><a href=\"#ia\">IA</a></li></ul><section class=\"lt-tabs__panel\" id=\"ia\">Inner</section></lt-tabs></section></lt-tabs>",
    );
}

/// Template syntax in a start tag, after a blank, writes attributes, and only
/// those it can write are unknown: `{{if .Required}} required{{end}}` writes
/// `required`, Jinja's `{{ 'hidden' if not error }}` `hidden`, Razor's
/// `@(Model.Required ? "required" : "")` `required`, and Thymeleaf's
/// `th:attr="data-required=…"` `data-required`. None of them can give the
/// field an id or the label a `for`, or the dialog a name (blind tester,
/// third round, 2026-12-18).
#[test]
fn template_syntax_in_a_tag_writes_only_the_attributes_it_names() {
    let label = "<label class=\"lt-label\" for=\"mail\">E-mail</label>";
    let input = "<input class=\"lt-input\" id=\"email\" name=\"email\"";
    for (file, html) in [
        ("a.tmpl", format!("<lt-field>{label}{input}{{{{if .Required}}}} required{{{{end}}}}></lt-field>")),
        ("a.html", format!("<lt-field>{label}{input}><p class=\"lt-error-text\" {{{{ 'hidden' if not error }}}}>{{{{ error }}}}</p></lt-field>")),
        ("a.tmpl", format!("<lt-field>{label}{input}><p class=\"lt-error-text\" {{{{if not .E}}}}hidden{{{{end}}}}>{{{{.E}}}}</p></lt-field>")),
        ("a.cshtml", format!("<lt-field>{label}{input} @(Model.Required ? \"required\" : \"\") /></lt-field>")),
        ("a.html", format!("<lt-field><label class=\"lt-label\" for=\"mail\" th:attr=\"data-required=${{required}} ? 'symbol'\">E-mail</label>{input}></lt-field>")),
    ] {
        reports(file, &html, "control-without-wiring");
    }
    let dialog = |host: &str, attributes: &str| {
        format!("<lt-dialog{host}><dialog class=\"lt-dialog\"{attributes}><div class=\"lt-dialog__body\"><p>Delete {{{{.Name}}}}?</p></div><form method=\"dialog\" class=\"lt-dialog__footer\"><button class=\"lt-button\" value=\"keep\">Keep</button></form></dialog></lt-dialog>")
    };
    for (file, html) in [
        (
            "a.tmpl",
            dialog("{{if .Open}} open{{end}}", "{{if .Open}} open{{end}}"),
        ),
        (
            "a.html",
            dialog(" open", " open th:classappend=\"${danger} ? 'is-danger'\""),
        ),
        ("a.html", dialog(" open", " th:open=\"${open}\"")),
        ("a.html", dialog(" open", " open th:class=\"${c}\"")),
    ] {
        reports(file, &html, "without-name");
    }
    reports(
        "a.tmpl",
        "<lt-tabs><ul class=\"lt-tabs__list\"><li><a href=\"#a\">A</a></li><li><a href=\"#b\">B</a></li></ul><section class=\"lt-tabs__panel\" id=\"a\">A</section><section class=\"lt-tabs__panel\" id=\"b\"{{if .H}} hidden{{end}}>B</section></lt-tabs>",
        "without-name",
    );
    // What can write any attribute, or the one a rule reads, still counts.
    for (file, html) in [
        ("a.tmpl", format!("<lt-field>{label}<input class=\"lt-input\" id=\"email\" {{{{ .Attrs }}}}></lt-field>")),
        ("a.html", format!("<lt-field>{label}<input class=\"lt-input\" id=\"email\" {{{{ 'id=mail' if x }}}}></lt-field>")),
        ("a.html", format!("<lt-field><label class=\"lt-label\" th:attr=\"for=${{id}}\">E-mail</label>{input}></lt-field>")),
        ("a.tmpl", format!("<lt-field>{label}{input} aria-invalid=\"true\"><p class=\"lt-error-text\" id=\"e\" {{{{if .H}}}}hidden{{{{end}}}}>E</p></lt-field>").replace("for=\"mail\"", "for=\"email\"")),
        ("a.html", dialog(" open", " th:attr=\"aria-label=${title}\"")),
        ("a.html", dialog(" open", " th:aria-label=\"${title}\"")),
    ] {
        clean(file, &html);
    }
}

/// An include on an element puts that element's content in, as one inside
/// it does, and gives nothing beside it: `th:insert` or `th:replace` on a
/// tab panel cannot name the tab list.
#[test]
fn an_include_on_an_element_fills_only_that_element() {
    for attribute in ["th:insert", "th:replace", "data-th-insert", "th:include"] {
        reports(
            "a.html",
            &format!("<lt-tabs><ul class=\"lt-tabs__list\"><li><a href=\"#p\">P</a></li><li><a href=\"#s\">S</a></li></ul><section class=\"lt-tabs__panel\" id=\"p\" {attribute}=\"~{{f :: p}}\"></section><section class=\"lt-tabs__panel\" id=\"s\"><h2>S</h2></section></lt-tabs>"),
            "without-name",
        );
    }
}

/// Razor's anchor tag helper writes `href` from `asp-action`,
/// `asp-controller`, `asp-page` and the rest, as `th:href` does.
#[test]
fn the_anchor_tag_helper_gives_the_href() {
    for attributes in [
        "asp-controller=\"Users\" asp-action=\"Index\"",
        "asp-page=\"/Orders/Index\"",
        "asp-area=\"Admin\" asp-page=\"/Index\"",
        "asp-route=\"orders\"",
        "asp-route-id=\"7\" asp-action=\"Edit\"",
        "asp-page-handler=\"Export\"",
        "asp-fragment=\"top\"",
    ] {
        clean(
            "a.cshtml",
            &format!("<nav aria-label=\"Admin\"><a class=\"lt-link\" {attributes}>Users</a></nav>"),
        );
    }
    reports(
        "a.cshtml",
        "<nav aria-label=\"Admin\"><a class=\"lt-link\">Users</a></nav>",
        "class-on-wrong-tag",
    );
}

/// A condition or a loop only decides whether what it holds is on the
/// page; what it holds is read as markup (the owner, 2026-12-29). `th:if`,
/// `th:each`, `v-if`, `sec:authorize`, `{{if}}`, `{% for %}`, `@if` and
/// `{cond && …}` turned off every finding in the component, also those
/// about the parts written out beside them or inside them.
#[test]
fn a_condition_or_a_loop_does_not_hide_a_fault_in_what_it_holds() {
    let label = "<label for=\"a\">N</label>";
    for (file, html) in [
        ("a.html", format!("<lt-field>{label}<input id=\"b\"><p class=\"lt-help-text\" th:if=\"${{x}}\">h</p></lt-field>")),
        ("a.html", format!("<lt-field>{label}<input id=\"b\"><ul><li th:each=\"x : ${{xs}}\">h</li></ul></lt-field>")),
        ("a.html", format!("<lt-field>{label}<input id=\"b\" th:if=\"${{x}}\"></lt-field>")),
        ("a.html", format!("<lt-field>{label}<input id=\"b\"><p class=\"lt-help-text\" sec:authorize=\"isAuthenticated()\">h</p></lt-field>")),
        ("a.vue", format!("<template><lt-field>{label}<input id=\"b\"><p class=\"lt-help-text\" v-if=\"x\">h</p></lt-field></template>")),
        ("a.tmpl", format!("<lt-field>{label}<input id=\"b\">{{{{if .E}}}}<p class=\"lt-error-text\">{{{{.E}}}}</p>{{{{end}}}}</lt-field>")),
        ("a.tmpl", format!("<lt-field>{{{{if .E}}}}{label}<input id=\"b\">{{{{end}}}}</lt-field>")),
        ("a.html", format!("<lt-field>{label}<input id=\"b\">{{% if e %}}<p class=\"lt-error-text\">{{{{ e }}}}</p>{{% endif %}}</lt-field>")),
        ("a.html", format!("<lt-field>{label}<input id=\"b\">{{% for e in es %}}<p class=\"lt-error-text\">{{{{ e }}}}</p>{{% endfor %}}</lt-field>")),
        ("a.cshtml", format!("<lt-field>{label}<input id=\"b\" />@if (Model.E != null) {{ <p class=\"lt-error-text\">@Model.E</p> }}</lt-field>")),
        ("a.blade.php", format!("<lt-field>{label}<input id=\"b\">@if ($e)<p class=\"lt-error-text\">{{{{ $e }}}}</p>@endif</lt-field>")),
        ("a.tsx", "<lt-field><label htmlFor=\"a\">N</label><input id=\"b\" />{error && <p className=\"lt-error-text\">{error}</p>}</lt-field>".to_string()),
        ("a.svelte", format!("<lt-field>{label}<input id=\"b\">{{#if e}}<p class=\"lt-error-text\">{{e}}</p>{{/if}}</lt-field>")),
    ] {
        reports(file, &html, "control-without-wiring");
    }
    // A control whose label points elsewhere is reported in each branch.
    reports(
        "a.html",
        "<lt-field><label for=\"a\">N</label><input id=\"b\" th:if=\"${x}\"><input id=\"a\" th:unless=\"${x}\"></lt-field>",
        "control-without-wiring",
    );
    // What is in one branch and what is in another are never there together.
    for (file, html) in [
        ("a.tmpl", "<lt-field><label for=\"a\">N</label><input id=\"a\">{{if .E}}<p class=\"lt-error-text\">One</p>{{else}}<p class=\"lt-error-text\">Two</p>{{end}}</lt-field>"),
        ("a.html", "<lt-field><label for=\"a\">N</label><input id=\"a\">{% if e %}<p class=\"lt-error-text\">One</p>{% else %}<p class=\"lt-error-text\">Two</p>{% endif %}</lt-field>"),
        ("a.cshtml", "<lt-field><label for=\"a\">N</label><input id=\"a\" />@if (x) { <p class=\"lt-error-text\">One</p> } else { <p class=\"lt-error-text\">Two</p> }</lt-field>"),
        ("a.tsx", "<lt-field><label htmlFor=\"a\">N</label><input id=\"a\" />{e ? <p className=\"lt-error-text\">One</p> : <p className=\"lt-error-text\">Two</p>}</lt-field>"),
        ("a.svelte", "<lt-field><label for=\"a\">N</label><input id=\"a\">{#if e}<p class=\"lt-error-text\">One</p>{:else}<p class=\"lt-error-text\">Two</p>{/if}</lt-field>"),
        ("a.tmpl", "<lt-field><label for=\"a\">N</label>{{if .Long}}<textarea id=\"a\"></textarea>{{else}}<input id=\"a\">{{end}}</lt-field>"),
        ("a.tmpl", "<lt-field><label for=\"a\">N</label><input id=\"a\">{{range .Es}}<p class=\"lt-error-text\">{{.}}</p>{{end}}</lt-field>"),
    ] {
        clean(file, html);
    }
    // A part written out and one in a condition are two when it holds; two
    // in the same branch are two whenever it holds.
    for (file, html) in [
        ("a.tmpl", "<lt-field><label for=\"a\">N</label><input id=\"a\"><p class=\"lt-error-text\">One</p>{{if .E}}<p class=\"lt-error-text\">Two</p>{{end}}</lt-field>"),
        ("a.tmpl", "<lt-field><label for=\"a\">N</label><input id=\"a\">{{if .E}}<p class=\"lt-error-text\">One</p><p class=\"lt-error-text\">Two</p>{{end}}</lt-field>"),
        ("a.html", "<lt-field><label for=\"a\">N</label><input id=\"a\"><p class=\"lt-error-text\">One</p><p class=\"lt-error-text\" th:if=\"${e}\">Two</p></lt-field>"),
    ] {
        reports(file, html, "part-repeated");
    }
    // A spread can make a field hidden, and no part.
    clean(
        "a.tsx",
        "<lt-suggestion ref={ref}><label {...s.label}>B</label><input {...s.control} name=\"t\" /><input {...s.value} name=\"b\" /><ul {...s.list}><li>A</li></ul></lt-suggestion>",
    );
    // The body of a condition is read as markup: no control is no control.
    reports(
        "a.tmpl",
        "<lt-field><label>N</label>{{if .E}}<p class=\"lt-error-text\">{{.E}}</p>{{end}}</lt-field>",
        "field-without-control",
    );
}

/// Two error texts in a field are two in every language the core reads,
/// in JSX with `className` too; and Razor's `@{ … }` is code that writes
/// no markup unless it calls something that does.
#[test]
fn two_error_texts_are_found_in_every_language() {
    let two = |class: &str, for_: &str, close: &str| {
        format!("<lt-field><label {for_}=\"a\">N</label><input id=\"a\"{close}><p {class}=\"lt-error-text\">One</p><p {class}=\"lt-error-text\">Two</p></lt-field>")
    };
    for (file, html) in [
        ("a.html", two("class", "for", "")),
        ("a.tmpl", two("class", "for", "")),
        ("a.vue", format!("<template>{}</template>", two("class", "for", ""))),
        ("a.svelte", two("class", "for", "")),
        ("a.astro", two("class", "for", "")),
        ("a.tsx", two("className", "htmlFor", " /")),
        ("a.tsx", "<lt-field><label htmlFor=\"a\">N</label><input id=\"a\" /><p className=\"lt-error-text\">{a}</p><p className=\"lt-error-text\">{b}</p></lt-field>".to_string()),
        ("a.cshtml", two("class", "for", " /")),
        ("a.cshtml", format!("@{{ var x = 1; }}{}", two("class", "for", " /"))),
        ("a.cshtml", two("class", "for", " /").replace("<lt-field>", "<lt-field>@{ var e = Model.Error; }")),
        ("a.html", "<lt-field><label for=\"a\">N</label><input id=\"a\"><p class=\"lt-error-text\" th:text=\"${a}\">One</p><p class=\"lt-error-text\" th:text=\"${b}\">Two</p></lt-field>".to_string()),
    ] {
        reports(file, &html, "part-repeated");
    }
    // A code block silences only what it can give: not a label with the
    // wrong for beside it, but a missing control when it renders a partial.
    reports(
        "a.cshtml",
        "<lt-field>@{ var x = 1; }<label for=\"a\">N</label><input id=\"b\" /></lt-field>",
        "control-without-wiring",
    );
    reports(
        "a.cshtml",
        "<lt-field>@{ var x = 1; }<label>N</label></lt-field>",
        "field-without-control",
    );
    clean(
        "a.cshtml",
        "<lt-field>@{ Html.RenderPartial(\"_Input\"); }<label>N</label></lt-field>",
    );
}

/// An include in place of one part takes the place of that part, and
/// gives nothing else: the faults in the parts written out beside it are
/// still found.
#[test]
fn an_include_in_place_of_a_part_does_not_hide_the_others() {
    for (file, html) in [
        ("a.html", "<lt-field><label for=\"a\">N</label><input id=\"b\"><p class=\"lt-help-text\" th:replace=\"~{f :: help}\">h</p></lt-field>"),
        ("a.html", "<lt-field><label for=\"a\">N</label><input id=\"b\"><p class=\"lt-help-text\" th:insert=\"~{f :: help}\">h</p></lt-field>"),
        ("a.html", "<lt-field><label for=\"a\">N</label><input id=\"b\"><p class=\"lt-error-text\" data-th-replace=\"~{f :: error}\">e</p></lt-field>"),
    ] {
        reports(file, html, "control-without-wiring");
    }
    // `th:text` writes text in place of what is in the element: a field
    // written there is not on the page, and no markup comes in its place.
    reports(
        "a.html",
        "<lt-field><label for=\"a\">N</label><div th:text=\"${x}\"><input id=\"b\"></div></lt-field>",
        "field-without-control",
    );
}

/// A label that wraps its field, with `for` at another id: `for` wins, and
/// the field has no label, as the component warns.
#[test]
fn a_label_around_its_field_with_for_at_another_id() {
    for (file, html) in [
        ("a.html", "<lt-field><label for=\"x\">N <input id=\"a\"></label></lt-field>"),
        ("a.html", "<lt-field><label for=\"x\">N <input></label></lt-field>"),
        // `for=""` labels nothing, round the field too (Chromium 153).
        ("a.html", "<lt-field><label for=\"\">N <input id=\"a\"></label></lt-field>"),
        ("page", "<lt-field><label for=\"x\">N <input id=\"a\"></label></lt-field><input id=\"x\" aria-label=\"X\">"),
    ] {
        reports(file, html, "control-without-wiring");
    }
    let message = found(
        "a.html",
        "<lt-field><label for=\"x\">N <input id=\"a\"></label></lt-field>",
    )
    .into_iter()
    .find(|f| f.rule == "control-without-wiring")
    .unwrap()
    .message;
    assert!(message.contains("wraps the field"), "{message}");
    for (file, html) in [
        (
            "a.html",
            "<lt-field><label for=\"a\">N <input id=\"a\"></label></lt-field>",
        ),
        (
            "a.html",
            "<lt-field><label for=\"&#97;\">N <input id=\"a\"></label></lt-field>",
        ),
        (
            "a.html",
            "<lt-field><label for=\"{{ .ID }}\">N <input id=\"a\"></label></lt-field>",
        ),
        (
            "a.html",
            "<lt-field><label :for=\"id\">N <input id=\"a\"></label></lt-field>",
        ),
        (
            "a.html",
            "<lt-field><label for=\"x\">N <input :id=\"id\"></label></lt-field>",
        ),
    ] {
        let all = rules(file, html);
        assert!(
            !all.contains(&"control-without-wiring"),
            "{file}: {html}\n{all:?}"
        );
    }
}

/// `asp-for` and `th:field` write the field's id from the model's name,
/// and a label's `for` can be compared with it. ASP.NET Core replaces a
/// dot and a bracket with `_`; Thymeleaf takes the brackets out and gives a
/// checkbox and a radio button a number.
#[test]
fn the_id_from_the_model_is_compared_with_for() {
    for (file, html) in [
        ("a.cshtml", "<lt-field><label for=\"Address.Street\">S</label><input asp-for=\"Address.Street\" /></lt-field>"),
        ("a.cshtml", "<lt-field><label for=\"Street\">S</label><input asp-for=\"Address.Street\" /></lt-field>"),
        ("a.cshtml", "<lt-field><label for=\"Items[0].Name\">S</label><input asp-for=\"Items[0].Name\" /></lt-field>"),
        ("a.html", "<lt-field><label for=\"newsletter\">N</label><input type=\"checkbox\" th:field=\"*{newsletter}\"></lt-field>"),
        ("a.html", "<lt-field><label for=\"email1\">E</label><input type=\"email\" th:field=\"*{email}\"></lt-field>"),
        ("a.html", "<lt-field><label for=\"address_street\">S</label><input th:field=\"*{address.street}\"></lt-field>"),
    ] {
        reports(file, html, "control-without-wiring");
    }
    for (file, html) in [
        ("a.cshtml", "<lt-field><label for=\"Address_Street\">S</label><input asp-for=\"Address.Street\" /></lt-field>"),
        ("a.cshtml", "<lt-field><label for=\"Email\">E</label><input asp-for=\"@Model.Email\" /></lt-field>"),
        // A prefix from an editor template comes before the name.
        ("a.cshtml", "<lt-field><label for=\"Billing_Street\">S</label><input asp-for=\"Street\" /></lt-field>"),
        ("a.cshtml", "<lt-field><label for=\"Items_0__Name\">S</label><input asp-for=\"Items[0].Name\" /></lt-field>"),
        ("a.cshtml", "<lt-field><label for=\"x\">S</label><input asp-for=\"Items[i].Name\" /></lt-field>"),
        ("a.cshtml", "<lt-field><label asp-for=\"Email\"></label><input asp-for=\"Email\" /></lt-field>"),
        ("a.html", "<lt-field><label for=\"newsletter1\">N</label><input type=\"checkbox\" th:field=\"*{newsletter}\"></lt-field>"),
        ("a.html", "<lt-field><label for=\"newsletter2\">N</label><input type=\"radio\" th:field=\"*{newsletter}\" value=\"b\"></lt-field>"),
        ("a.html", "<lt-field><label for=\"email\">E</label><input type=\"email\" th:field=\"*{email}\"></lt-field>"),
        ("a.html", "<lt-field><label for=\"items0.name\">E</label><input th:field=\"*{items[0].name}\"></lt-field>"),
        ("a.html", "<lt-field><label for=\"x\">E</label><input th:field=\"*{__${p}__}\"></lt-field>"),
        ("a.html", "<lt-field><label th:for=\"${#ids.prev('newsletter')}\">N</label><input type=\"checkbox\" th:field=\"*{newsletter}\"></lt-field>"),
    ] {
        clean(file, html);
    }
}

/// `<lt-field>` with no label, and `<lt-tabs>` with no tabs, as the
/// components warn "found no <label>" and "found no tabs". In a template
/// only where nothing can give the part.
#[test]
fn a_field_without_a_label_and_tabs_without_tabs() {
    // In a template, a field in a <form> or a <div>, which no label from
    // another file can be round.
    for (file, field) in [
        (
            "page",
            "<lt-field><input class=\"lt-input\" placeholder=\"E-mail\"></lt-field>",
        ),
        (
            "a.html",
            "<form><lt-field><input class=\"lt-input\"></lt-field></form>",
        ),
        (
            "a.tmpl",
            "<div>{{if .A}}<lt-field><input class=\"lt-input\" name=\"a\"></lt-field>{{end}}</div>",
        ),
    ] {
        reports(file, field, "field-without-label");
    }
    for file in ["page", "a.html"] {
        reports(
            file,
            "<lt-tabs><section class=\"lt-tabs__panel\" id=\"a\">A</section></lt-tabs>",
            "tabs-without-tabs",
        );
        reports(file, "<lt-tabs><ul class=\"lt-tabs__list\"><li>A</li></ul><section class=\"lt-tabs__panel\" id=\"a\">A</section></lt-tabs>", "tabs-without-tabs");
    }
    reports(
        "page",
        "<lt-field><input class=\"lt-input\" id=\"e\" title=\"E-mail\"></lt-field>",
        "field-without-label",
    );
    let message = found(
        "page",
        "<lt-field><input class=\"lt-input\" placeholder=\"E\"></lt-field>",
    )
    .into_iter()
    .find(|f| f.rule == "field-without-label")
    .unwrap()
    .message;
    assert!(message.contains("found no <label>"), "{message}");
    for (file, html) in [
        ("page", "<lt-field><input class=\"lt-input\" id=\"e\"></lt-field><label for=\"e\">E</label>"),
        ("page", "<label>E <lt-field><input class=\"lt-input\"></lt-field></label>"),
        ("page", "<lt-field><input class=\"lt-input\" aria-label=\"E\"></lt-field>"),
        ("page", "<lt-field><input class=\"lt-input\" aria-labelledby=\"h\"></lt-field>"),
        ("page", "<lt-field></lt-field>"),
        ("page", "<lt-tabs></lt-tabs>"),
        ("page", "<lt-tabs><astro-island></astro-island></lt-tabs>"),
        ("page", "<lt-tabs><ul class=\"lt-tabs__list\"><li><a href=\"#a\">A</a></li></ul><section class=\"lt-tabs__panel\" id=\"a\">A</section></lt-tabs>"),
        ("page", "<lt-tabs><div role=\"tablist\"><a role=\"tab\" href=\"#a\">A</a></div><section role=\"tabpanel\" id=\"a\">A</section></lt-tabs>"),
        // In a template the label can be in another file, and point at the
        // id, or be round a fragment that is only the field.
        ("a.html", "<form><lt-field><input class=\"lt-input\" id=\"e\"></lt-field></form>"),
        ("a.html", "<lt-field><input class=\"lt-input\"></lt-field>"),
        ("a.html", "<span><lt-field><input class=\"lt-input\"></lt-field></span>"),
        // A field without a name at all is without-name's on a page.
        ("page", "<lt-field><input class=\"lt-input\"></lt-field>"),
        ("a.html", "<form><lt-field><input class=\"lt-input\" :id=\"id\"></lt-field></form>"),
        ("a.html", "<form><lt-field><input class=\"lt-input\" th:field=\"*{e}\"></lt-field></form>"),
        ("a.html", "<form><lt-field><input class=\"lt-input\">{{ template \"label\" . }}</lt-field></form>"),
        ("a.html", "<form><lt-field><input class=\"lt-input\" {{ .Attrs }}></lt-field></form>"),
        ("a.vue", "<template><form><lt-field><input class=\"lt-input\" v-bind=\"attrs\"></lt-field></form></template>"),
        ("a.tsx", "<form><lt-field><input className=\"lt-input\" {...field.control} /></lt-field></form>"),
        ("a.html", "<lt-tabs>{{ template \"list\" . }}<section class=\"lt-tabs__panel\" id=\"a\">A</section></lt-tabs>"),
        ("a.html", "<lt-tabs><ul class=\"lt-tabs__list\"><li th:each=\"t : ${ts}\"><a th:href=\"@{'#' + ${t.id}}\">A</a></li></ul></lt-tabs>"),
        ("a.html", "<lt-tabs><ul class=\"lt-tabs__list\"><li><a href=\"{{ .Href }}\">A</a></li></ul></lt-tabs>"),
    ] {
        let all = rules(file, html);
        assert!(
            !all.contains(&"field-without-label") && !all.contains(&"tabs-without-tabs"),
            "{file}: {html}\n{all:?}"
        );
    }
}

/// An id written as it is in a loop is on every element the loop writes,
/// and two elements with the same id are the page's fault. Read where the
/// text has LO-TEK's markup, as the other rules on the tree are.
#[test]
fn an_id_written_in_a_loop_is_repeated() {
    for (file, html) in [
        ("a.tmpl", "{{range .Items}}<lt-field><label for=\"qty\">Q</label><input id=\"qty\"></lt-field>{{end}}"),
        ("a.html", "{% for e in errors %}<p class=\"lt-error-text\" id=\"email-error\">{{ e }}</p>{% endfor %}"),
        ("a.html", "<ul><li th:each=\"x : ${xs}\"><input class=\"lt-input\" id=\"qty\" th:value=\"${x}\"></li></ul>"),
        ("a.vue", "<template><ul><li v-for=\"x in xs\" :key=\"x\"><input class=\"lt-input\" id=\"qty\"></li></ul></template>"),
        ("a.cshtml", "@foreach (var x in Model.Items) { <input class=\"lt-input\" id=\"qty\" /> }"),
    ] {
        reports(file, html, "duplicate-id");
    }
    for (file, html) in [
        ("a.tmpl", "{{range .Items}}<input class=\"lt-input\" id=\"qty-{{.ID}}\">{{end}}"),
        ("a.tmpl", "{{range .Fields}}{{if eq .Name \"email\"}}<input class=\"lt-input\" id=\"email\">{{end}}{{end}}"),
        ("a.html", "<ul><li th:each=\"x : ${xs}\"><input class=\"lt-input\" th:id=\"${x.id}\" id=\"qty\"></li></ul>"),
        ("a.html", "{% for x in xs %}{% if loop.first %}<input class=\"lt-input\" id=\"qty\">{% endif %}{% endfor %}"),
        ("a.tmpl", "{{if .A}}<input class=\"lt-input\" id=\"qty\">{{end}}"),
        ("a.html", "<template x-for=\"x in xs\"><input class=\"lt-input\" id=\"qty\"></template>"),
    ] {
        let all = rules(file, html);
        assert!(!all.contains(&"duplicate-id"), "{file}: {html}\n{all:?}");
    }
}

fn without(file: &str, html: &str, rule: &str) {
    let all = rules(file, html);
    assert!(!all.contains(&rule), "{file}: {html}\n{all:?}");
}

/// What a disproof found the first reading of conditions and loops got
/// wrong (2026-12-29): a branch it read as on the page beside another,
/// markup that is not on the page at all, and a loop that does not repeat.
#[test]
fn a_branch_or_a_definition_is_not_on_the_page_beside_the_rest() {
    let field = |inside: &str| {
        format!("<lt-field><label for=\"a\">N</label><input id=\"a\">{inside}</lt-field>")
    };
    let id = "<input class=\"lt-input\" id=\"qty\">";
    // The else of a loop runs only when there is nothing to loop over.
    for (file, html) in [
        (
            "a.tmpl",
            format!("{{{{range .Xs}}}}<p>x</p>{{{{else}}}}{id}{{{{end}}}}"),
        ),
        (
            "a.hbs",
            format!("{{{{#each xs}}}}<p>x</p>{{{{else}}}}{id}{{{{/each}}}}"),
        ),
        (
            "a.html",
            format!("{{% for x in xs %}}<p>x</p>{{% else %}}{id}{{% endfor %}}"),
        ),
        (
            "a.html",
            format!("{{% for x in xs %}}<p>x</p>{{% empty %}}{id}{{% endfor %}}"),
        ),
        (
            "a.blade.php",
            format!("@forelse($xs as $x)<p>x</p>@empty{id}@endforelse"),
        ),
        (
            "a.svelte",
            format!("{{#each xs as x}}<p>x</p>{{:else}}{id}{{/each}}"),
        ),
        ("a.jte", format!("@for(var x : xs)<p>x</p>@else{id}@endfor")),
        (
            "a.html",
            format!("@for (x of xs; track x) {{ <p>x</p> }} @empty {{ {id} }}"),
        ),
        (
            "a.html",
            format!("<ul><li th:each=\"f : ${{fs}}\" th:if=\"${{f.name == 'e'}}\">{id}</li></ul>"),
        ),
        ("a.erb", format!("<% content_for :side do %>{id}<% end %>")),
    ] {
        without(file, &html, "duplicate-id");
    }
    let one = "<p class=\"lt-error-text\">One</p>";
    let two = "<p class=\"lt-error-text\">Two</p>";
    for (file, html) in [
        ("a.cshtml", field(&format!("@switch (Model.K) {{ case 1: {one} break; case 2: {two} break; }}"))),
        ("a.html", field("<p class=\"lt-error-text\" th:errors=\"*{a}\">x</p><p class=\"lt-error-text\" th:remove=\"all\">Mock</p>")),
        ("a.html", field(&format!("<div th:remove=\"body\">{one}</div>{two}"))),
        ("a.html", field(&format!("<p class=\"lt-error-text\" *ngIf=\"e; else none\">One</p><ng-template #none>{two}</ng-template>"))),
        ("a.svelte", field(&format!("{one}{{#snippet x()}}{two}{{/snippet}}"))),
        ("a.hbs", field(&format!("{one}{{{{#*inline \"x\"}}}}{two}{{{{/inline}}}}"))),
        ("a.html", field(&format!("{one}{{% capture x %}}{two}{{% endcapture %}}"))),
        ("a.html", field(&format!("{one}{{% macro x() %}}{two}{{% endmacro %}}"))),
        ("a.tmpl", field(&format!("{one}{{{{define \"x\"}}}}{two}{{{{end}}}}"))),
        ("a.jsp", field(&format!("<c:choose><c:when test=\"${{a}}\">{one}</c:when><c:otherwise>{two}</c:otherwise></c:choose>"))),
        ("a.erb", field(&format!("<%- if a -%>{one}<%- else -%>{two}<%- end -%>"))),
        ("a.html", field(&format!("<th:block th:if=\"${{x}}\">{one}</th:block><th:block th:unless=\"${{x}}\">{two}</th:block>"))),
    ] {
        without(file, &html, "part-repeated");
    }
    // The mock-up is not on the page, so the label points at nothing.
    let mock = "<lt-field><label for=\"a\">N</label><input id=\"a\" th:remove=\"all\"><input id=\"b\" th:field=\"*{b}\"></lt-field>";
    assert_eq!(rules("a.html", mock), ["control-without-wiring"]);
    // A mock tab is not on the page, and has no panel to point at.
    for html in [
        "<lt-tabs><ul class=\"lt-tabs__list\" aria-label=\"S\" th:remove=\"all-but-first\"><li th:each=\"t : ${tabs}\"><a th:href=\"|#${t.id}|\">A</a></li><li><a href=\"#mock\">Mock</a></li></ul><section th:each=\"t : ${tabs}\" th:id=\"${t.id}\">P</section></lt-tabs>",
        "<lt-tabs><ul class=\"lt-tabs__list\" aria-label=\"S\"><li><a href=\"#a\">A</a></li><li th:remove=\"all\"><a href=\"#mock\">Mock</a></li></ul><section id=\"a\">P</section></lt-tabs>",
    ] {
        clean("a.html", html);
    }
    // A condition in a branch can be on the page with the branch.
    for (file, html) in [
        ("a.tmpl", field(&format!("{{{{if .A}}}}{one}{{{{if .B}}}}{two}{{{{end}}}}{{{{end}}}}"))),
        ("a.html", field(&format!("<div th:if=\"${{a}}\">{one}<p class=\"lt-error-text\" th:if=\"${{b}}\">Two</p></div>"))),
        ("a.html", field(&format!("@if (a) {{ <p class=\"lt-help-text\">h</p> }} @else {{ <p class=\"lt-help-text\">i</p> }}{one}{two}"))),
    ] {
        reports(file, &html, "part-repeated");
    }
}

/// A condition gives no part, in any language: only what writes markup can.
#[test]
fn a_condition_gives_no_part_in_any_language() {
    for (file, html) in [
        ("a.hbs", "<lt-field>{{#if e}}<p class=\"lt-error-text\">{{e}}</p>{{/if}}<label>N</label></lt-field>"),
        ("a.erb", "<lt-field><% if e %><p class=\"lt-error-text\"><%= e %></p><% end %><label>N</label></lt-field>"),
        ("a.php", "<lt-field><?php if ($e): ?><p class=\"lt-error-text\"><?= $e ?></p><?php endif; ?><label>N</label></lt-field>"),
        ("a.jsp", "<lt-field><% if (e != null) { %><p class=\"lt-error-text\">E</p><% } %><label>N</label></lt-field>"),
        ("a.svelte", "<lt-field>{#if e}<p class=\"lt-error-text\">E</p>{:else}<p>x</p>{/if}<label>N</label></lt-field>"),
    ] {
        reports(file, html, "field-without-control");
    }
}

/// What can give a field its label, in a template: an include, a tag from a
/// library, HTML from a binding, or syntax that writes the field's
/// attributes.
#[test]
fn what_can_give_a_label_silences_a_field_without_one() {
    for (file, html) in [
        ("a.html", "<form><lt-field><th:block th:replace=\"~{f :: label}\"></th:block><input class=\"lt-input\"></lt-field></form>"),
        ("a.html", "<form><lt-field><th:block th:insert=\"~{f :: label}\"></th:block><input class=\"lt-input\"></lt-field></form>"),
        ("a.cshtml", "<form><lt-field><vc:label></vc:label><input class=\"lt-input\" /></lt-field></form>"),
        ("a.blade.php", "<form><lt-field><livewire:label /><input class=\"lt-input\" /></lt-field></form>"),
        ("a.jsp", "<form><lt-field><form:label path=\"email\">E</form:label><input class=\"lt-input\"></lt-field></form>"),
        ("a.xhtml", "<form><lt-field><h:outputLabel for=\"e\" value=\"E\"/><input class=\"lt-input\"></lt-field></form>"),
        ("a.tmpl", "<form><lt-field>{{block \"label\" .}}{{end}}<input class=\"lt-input\"></lt-field></form>"),
        ("a.html", "<form><lt-field>{{ block(\"label\") }}<input class=\"lt-input\"></lt-field></form>"),
        ("a.vue", "<template><form><lt-field><div v-html=\"label\"></div><input class=\"lt-input\"></lt-field></form></template>"),
        ("a.html", "<form><lt-field><div [innerHTML]=\"label\"></div><input class=\"lt-input\"></lt-field></form>"),
        ("a.html", "<form><lt-field><div x-html=\"label\"></div><input class=\"lt-input\"></lt-field></form>"),
        ("a.html", "<form><lt-field><div hx-get=\"/label\" hx-trigger=\"load\"></div><input class=\"lt-input\"></lt-field></form>"),
        ("a.html", "<form><lt-field><div data-on-load=\"@get('/label')\"></div><input class=\"lt-input\"></lt-field></form>"),
        ("a.php", "<form><lt-field><input class=\"lt-input\" <?php echo $attrs; ?>></lt-field></form>"),
        ("a.erb", "<form><lt-field><input class=\"lt-input\" <%= tag.attributes(aria: {label: \"x\"}) %>></lt-field></form>"),
        ("a.blade.php", "<form><lt-field><input {{ $attributes->class(['lt-input']) }} /></lt-field></form>"),
        ("a.html", "<form><lt-field th:replace=\"~{f :: field}\"><input class=\"lt-input\"></lt-field></form>"),
        ("a.html", "<form><div th:replace=\"~{f :: field}\"><lt-field><input class=\"lt-input\"></lt-field></div></form>"),
        ("a.html", "<form><lt-field><input class=\"lt-input\" [ariaLabel]=\"x\"></lt-field></form>"),
    ] {
        without(file, html, "field-without-label");
    }
}

/// A label written with `asp-for` gets the `for` the tag helper writes.
#[test]
fn a_label_with_asp_for_is_compared_with_its_field() {
    reports(
        "a.cshtml",
        "<lt-field><label asp-for=\"Name\"></label><input asp-for=\"Email\" /></lt-field>",
        "control-without-wiring",
    );
    clean(
        "a.cshtml",
        "<lt-field><label asp-for=\"Email\"></label><input asp-for=\"Email\" /></lt-field>",
    );
}

/// What a second disproof found (2026-12-29): a binding or a value in a
/// tag is no syntax that can write `aria-label`, and a statement that
/// writes in a condition is no bare condition.
#[test]
fn only_what_stands_for_attributes_or_only_opens_is_read_so() {
    for (file, html) in [
        ("a.tsx", "<form><lt-field><input className=\"lt-input\" onChange={f} /></lt-field></form>"),
        ("a.vue", "<template><form><lt-field><input class=\"lt-input\" @input=\"f\"></lt-field></form></template>"),
        ("a.svelte", "<form><lt-field><input class=\"lt-input\" value={x}></lt-field></form>"),
        ("a.html", "<form><lt-field><input class=\"lt-input\" @input=\"f\"></lt-field></form>"),
    ] {
        reports(file, html, "field-without-label");
    }
    for (file, html) in [
        ("a.php", "<form><lt-field><?php if ($l) { echo $label; } ?><input class=\"lt-input\"></lt-field></form>"),
        ("a.php", "<form><lt-field><?php foreach ($ls as $l) echo $l; ?><input class=\"lt-input\"></lt-field></form>"),
        ("a.jsp", "<form><lt-field><% if (l) { out.print(label); } %><input class=\"lt-input\"></lt-field></form>"),
        ("a.erb", "<form><lt-field><% if l then concat(label) end %><input class=\"lt-input\"></lt-field></form>"),
        ("a.ejs", "<form><lt-field><%- endLabel %><input class=\"lt-input\"></lt-field></form>"),
        ("a.jsx", "<form><lt-field><input className=\"lt-input\" {...attrs} /></lt-field></form>"),
        ("a.html", "<form><lt-field><th:block\tth:replace = \"~{f :: label}\"></th:block><input class=\"lt-input\"></lt-field></form>"),
    ] {
        without(file, html, "field-without-label");
    }
    // On the page the server sent, the browser shows what is written.
    for html in [
        "<lt-field><label class=\"lt-label\" for=\"a\">N</label><input class=\"lt-input\" id=\"a\"><p class=\"lt-error-text\">a</p><p class=\"lt-error-text\" th:remove=\"all\">b</p></lt-field>",
        "<lt-field><label class=\"lt-label\" for=\"a\">N</label><input class=\"lt-input\" id=\"a\"><ng-template><p class=\"lt-error-text\">a</p></ng-template><p class=\"lt-error-text\">b</p></lt-field>",
    ] {
        reports("page", html, "part-repeated");
    }
}

/// Razor reads `@` as code wherever it stands in a value, unless a letter
/// or a digit comes before it, as in an e-mail address, and Svelte reads
/// `{…}` wherever it stands: `id="row-@item.Id"` and `id="row-{i}"` differ
/// in each pass, and `href="#@t.Id"` points at a panel the template names
/// (third disproof, 2026-12-29).
#[test]
fn an_expression_inside_a_value_is_the_templates() {
    for (file, html) in [
        ("a.svelte", "<button type=\"button\">Go</button><ul>\n{#each items as item, i}\n  <li id=\"row-{i}\">{item.name}</li>\n{/each}\n</ul>"),
        ("a.svelte", "{#each items as item (item.id)}<lt-field><label for=\"q-{item.id}\">Q</label><input id=\"q-{item.id}\" class=\"lt-input\"></lt-field>{/each}"),
        ("a.cshtml", "<button type=\"button\">Go</button><ul>\n@foreach (var item in Model.Items)\n{\n<li id=\"row-@item.Id\">@item.Name</li>\n}\n</ul>"),
        ("a.cshtml", "<button type=\"button\">Go</button><ul>\n@for (var i = 0; i < Model.Items.Count; i++)\n{\n<li id=\"row-@i\">x</li>\n}\n</ul>"),
    ] {
        without(file, html, "duplicate-id");
    }
    let tabs = |links: &str| {
        format!(
            "<lt-tabs><ul class=\"lt-tabs__list\" aria-label=\"Parts\">{links}</ul><section id=\"a\" class=\"lt-tabs__panel\">A</section></lt-tabs>"
        )
    };
    for (file, links) in [
        (
            "a.cshtml",
            "\n@foreach (var t in Model.Tabs) { <li><a href=\"#@t.Id\">@t.Name</a></li> }\n",
        ),
        (
            "a.cshtml",
            "\n@if (Model.Show) { <li><a href=\"#@Model.Tab\">Tab</a></li> }\n",
        ),
        ("a.cshtml", "<li><a href=\"#@Model.Tab\">Tab</a></li>"),
        (
            "a.svelte",
            "{#each tabs as t}<li><a href=\"#{t.id}\">{t.name}</a></li>{/each}",
        ),
        (
            "a.svelte",
            "{#if show}<li><a href=\"#{tab}\">Tab</a></li>{/if}",
        ),
        ("a.svelte", "<li><a href=\"#{tab}\">Tab</a></li>"),
    ] {
        without(file, &tabs(links), "tab-link-without-panel");
    }
    // An e-mail address is text to Razor, and `@@` is an `@`: the id is
    // the same in every pass.
    for id in ["a@b", "row-@@i"] {
        reports(
            "a.cshtml",
            &format!("<button type=\"button\">Go</button><ul>\n@foreach (var i in Model.Items)\n{{\n<li id=\"{id}\">x</li>\n}}\n</ul>"),
            "duplicate-id",
        );
    }
    reports(
        "a.cshtml",
        &tabs("<li><a href=\"#b@c\">Tab</a></li>"),
        "tab-link-without-panel",
    );
}

/// An include or an expression in an `<li>` of the tab list can write the
/// tab's link: an `<li>` holds flow content, and whether an expression is
/// markup depends on its value (Django's `SafeString`, Go's `template.HTML`,
/// Rails' `html_safe`), not on its syntax. Markup htmx or Datastar loads
/// into the host can be the tabs too (third disproof, 2026-12-29).
#[test]
fn a_tab_link_can_come_from_the_template_in_a_list_item() {
    let tabs = |list: &str| {
        format!(
            "<lt-tabs>\n<ul class=\"lt-tabs__list\" aria-label=\"Parts\">\n{list}\n</ul>\n<section id=\"a\" class=\"lt-tabs__panel\">A</section>\n</lt-tabs>"
        )
    };
    for (file, list) in [
        (
            "a.blade.php",
            "@foreach ($tabs as $t)<li>{!! $t->link !!}</li>@endforeach",
        ),
        (
            "a.blade.php",
            "@foreach ($tabs as $t)<li>@include(\"tab\", [\"t\" => $t])</li>@endforeach",
        ),
        (
            "a.html",
            "<% if x %><li><%= link_to \"A\", \"#a\" %></li><% end %>",
        ),
        ("a.html", "<li><%= link_to \"A\", \"#a\" %></li>"),
        ("a.html", "{{range .Tabs}}<li>{{.Link}}</li>{{end}}"),
        (
            "a.html",
            "{{range .Tabs}}<li>{{template \"tab\" .}}</li>{{end}}",
        ),
        ("a.html", "{{#each tabs}}<li>{{{link}}}</li>{{/each}}"),
        (
            "a.html",
            "{% for t in tabs %}<li>{{ t.link|safe }}</li>{% endfor %}",
        ),
        (
            "a.html",
            "{% for t in tabs %}<li>{% include \"tab.html\" %}</li>{% endfor %}",
        ),
        ("a.html", "<li>{{ tab_link|safe }}</li>"),
        (
            "a.html",
            "<?php foreach ($tabs as $t): ?><li><?= $t->link ?></li><?php endforeach; ?>",
        ),
        (
            "a.cshtml",
            "@foreach (var t in Model.Tabs) { <li>@Html.Raw(t.Link)</li> }",
        ),
        ("a.html", "{% if x %}<li>{{ link|raw }}</li>{% endif %}"),
        ("a.html", "<li>{{ link|raw }}</li>"),
        (
            "a.kte",
            "@for(t in tabs)<li>@template.tab(t = t)</li>@endfor",
        ),
        (
            "a.html",
            "<li hx-get=\"/tabs\" hx-trigger=\"load\" hx-swap=\"outerHTML\"></li>",
        ),
        ("a.html", "<div hx-get=\"/tabs\" hx-trigger=\"load\"></div>"),
        ("a.html", "<li data-on-load=\"@get('/tabs')\"></li>"),
        ("a.html", "<div data-init=\"@get('/tabs')\"></div>"),
    ] {
        without(file, &tabs(list), "tabs-without-tabs");
    }
    // A text in the list, or an expression in a link, which is its text.
    for list in ["<li>Parts</li>", "<li><a>{{ name }}</a></li>"] {
        reports("a.html", &tabs(list), "tabs-without-tabs");
    }
}

/// A label an expression writes in a `<p>` beside the field cannot reach a
/// control without an id: the finding says that nothing is wired, and not
/// that there is no label (third disproof, 2026-12-29).
#[test]
fn a_label_from_the_template_beside_a_control_without_an_id_is_not_wired() {
    for html in [
        "<div><lt-field><p>{{ form.email.label_tag }}</p><input class=\"lt-input\" name=\"email\" aria-describedby=\"h\"><p class=\"lt-help-text\" id=\"h\">Help</p></lt-field></div>",
        "<div><lt-field><p>{% include \"label.html\" %}</p><input class=\"lt-input\" name=\"email\"></lt-field></div>",
    ] {
        let all = found("a.html", html);
        let wiring: Vec<_> = all.iter().filter(|f| f.rule == "control-without-wiring").collect();
        assert!(
            wiring.len() == 1 && wiring[0].message.contains("no id"),
            "{html}\n{all:?}"
        );
        assert!(!all.iter().any(|f| f.rule == "field-without-label"), "{html}\n{all:?}");
    }
    // With an id, the label the template writes can point at it, and what
    // stands right in the field can be a label round the control.
    for html in [
        "<div><lt-field><p>{{ form.email.label_tag }}</p><input class=\"lt-input\" id=\"id_email\" name=\"email\"></lt-field></div>",
        "<div><lt-field>{% call label(\"Email\") %}<input class=\"lt-input\">{% endcall %}</lt-field></div>",
        "<div><lt-field>{{#label \"Email\"}}<input class=\"lt-input\">{{/label}}</lt-field></div>",
        "<div><lt-field>{{ open_label|safe }}<input class=\"lt-input\">{{ close_label|safe }}</lt-field></div>",
        "<div><lt-field><p>{{ x|safe }}</p>{% include \"label.html\" %}<input class=\"lt-input\"></lt-field></div>",
    ] {
        without("a.html", html, "control-without-wiring");
    }
}

/// A wrapper that renders no element leaves the label directly in the
/// field, where label.css styles it: Vue's `<template>` with a directive,
/// Angular's `<ng-container>`, and `<Fragment>` and `<>` in Astro and JSX
/// (third disproof, 2026-12-29).
#[test]
fn a_label_in_a_wrapper_that_renders_no_element_is_directly_in_the_field() {
    for (file, html) in [
        ("a.vue", "<template>\n<lt-field>\n<template v-if=\"showLabel\"><label for=\"name\">Name</label></template>\n<input id=\"name\" class=\"lt-input\">\n</lt-field>\n</template>"),
        ("a.vue", "<template>\n<lt-field>\n<template v-for=\"l in labels\" :key=\"l\"><label for=\"name\">{{ l }}</label></template>\n<input id=\"name\" class=\"lt-input\">\n</lt-field>\n</template>"),
        ("a.vue", "<template>\n<lt-field>\n<template v-if=\"a\"><label for=\"n\">A</label></template>\n<template v-else-if=\"b\"><label for=\"n\">B</label></template>\n<template v-else><label for=\"n\" class=\"lt-label\">C</label></template>\n<input id=\"n\" class=\"lt-input\">\n</lt-field>\n</template>"),
        ("a.vue", "<template>\n<lt-field>\n<template v-if=\"long\"><label for=\"bio\">Bio</label><textarea id=\"bio\" class=\"lt-textarea\"></textarea></template>\n<template v-else><label for=\"name\">Name</label><input id=\"name\" class=\"lt-input\"></template>\n</lt-field>\n</template>"),
        ("a.vue", "<template>\n<MyForm>\n<template v-slot:email>\n<lt-field>\n<template v-if=\"x\"><label for=\"a\">A</label></template>\n<input id=\"a\" class=\"lt-input\">\n</lt-field>\n</template>\n</MyForm>\n</template>"),
        ("a.html", "<lt-field>\n<ng-container *ngIf=\"showLabel\"><label for=\"name\">Name</label></ng-container>\n<input id=\"name\" class=\"lt-input\">\n</lt-field>"),
        ("a.html", "<lt-field>\n<ng-container><label for=\"name\">Name</label></ng-container>\n<input id=\"name\" class=\"lt-input\">\n</lt-field>"),
        ("a.html", "<lt-field>\n<ng-container *ngIf=\"long; else short\"><label for=\"bio\">Bio</label><textarea id=\"bio\" class=\"lt-textarea\"></textarea></ng-container>\n<ng-template #short><label for=\"name\">Name</label><input id=\"name\" class=\"lt-input\"></ng-template>\n</lt-field>"),
        ("a.astro", "---\nconst { show } = Astro.props\n---\n<lt-field>\n{show && <Fragment><label for=\"name\">Name</label></Fragment>}\n<input id=\"name\" class=\"lt-input\" />\n</lt-field>"),
        ("a.astro", "---\n---\n<lt-field>\n<Fragment><label for=\"name\">Name</label></Fragment>\n<input id=\"name\" class=\"lt-input\" />\n</lt-field>"),
        ("a.jsx", "export const F = ({ show }) => (\n<lt-field>\n{show && <Fragment><label htmlFor=\"name\">Name</label></Fragment>}\n<input id=\"name\" className=\"lt-input\" />\n</lt-field>\n)"),
        ("a.jsx", "export const F = () => (\n<lt-field>\n<Fragment><label htmlFor=\"name\">Name</label></Fragment>\n<input id=\"name\" className=\"lt-input\" />\n</lt-field>\n)"),
        ("a.jsx", "export const F = () => (\n<lt-field>\n<React.Fragment><label htmlFor=\"name\">Name</label></React.Fragment>\n<input id=\"name\" className=\"lt-input\" />\n</lt-field>\n)"),
        ("a.jsx", "export const F = () => (\n<lt-field>\n<><label htmlFor=\"name\">Name</label></>\n<input id=\"name\" className=\"lt-input\" />\n</lt-field>\n)"),
    ] {
        without(file, html, "label-without-class");
    }
    // An element is one: the label is further in.
    for (file, html) in [
        ("a.vue", "<template>\n<lt-field>\n<div v-if=\"x\"><label for=\"a\">A</label></div>\n<input id=\"a\" class=\"lt-input\">\n</lt-field>\n</template>"),
        ("page", "<lt-field><ng-container><label for=\"a\">A</label></ng-container><input id=\"a\" class=\"lt-input\"></lt-field>"),
    ] {
        reports(file, html, "label-without-class");
    }
}

/// What the review of the merged branch found (2026-12-29): a block `set`
/// keeps its markup for later and writes nothing where it stands, a link
/// Angular's router or an ASP.NET tag helper writes is a tab, and
/// Thymeleaf numbers the id only for the exact `type="checkbox"` and
/// `type="radio"`.
#[test]
fn what_a_template_keeps_or_writes_itself_is_not_a_fault() {
    clean(
        "a.html",
        "<lt-tabs><ul class=\"lt-tabs__list\" aria-label=\"Parts\">{% set x %}<li><a href=\"#b\">B</a></li>{% endset %}<li><a href=\"#a\">A</a></li></ul><section id=\"a\" class=\"lt-tabs__panel\">A</section></lt-tabs>",
    );
    clean(
        "a.html",
        "<lt-tabs><ul class=\"lt-tabs__list\" aria-label=\"Parts\">@for (t of tabs; track t.id) { <li><a [routerLink]=\"[]\" [fragment]=\"t.id\">{{ t.name }}</a></li> }</ul><section id=\"a\" class=\"lt-tabs__panel\">A</section></lt-tabs>",
    );
    clean(
        "a.cshtml",
        "<lt-tabs><ul class=\"lt-tabs__list\" aria-label=\"Parts\">@foreach (var t in Model.Tabs) { <li><a asp-fragment=\"@t.Id\">@t.Name</a></li> }</ul><section id=\"a\" class=\"lt-tabs__panel\">A</section></lt-tabs>",
    );
    // Documented: Thymeleaf compares the type as written, with `equals`
    // (AbstractSpringFieldTagProcessor.matchesDiscriminator, 3.1-master,
    // https://github.com/thymeleaf/thymeleaf/blob/3.1-master/lib/thymeleaf-spring6/src/main/java/org/thymeleaf/spring6/processor/AbstractSpringFieldTagProcessor.java),
    // so `CHECKBOX` is not numbered.
    clean(
        "a.html",
        "<lt-field><label for=\"n\">N</label><input type=\"CHECKBOX\" th:field=\"*{n}\"></lt-field>",
    );
}

/// `<ng-template [ngIf]>` is what Angular makes of `*ngIf`, and is written
/// where it stands; a bare `<ng-template>` is kept for elsewhere.
/// Documented: "Angular expands the asterisk syntax into an <ng-template>",
/// https://angular.dev/guide/directives/structural-directives
#[test]
fn an_ng_template_with_a_structural_directive_is_written_where_it_stands() {
    clean(
        "a.html",
        "<div><lt-field><ng-template [ngIf]=\"x\"><label>Name <input class=\"lt-input\"></label></ng-template></lt-field></div>",
    );
    reports(
        "a.html",
        "<div><lt-field><label for=\"a\">A</label><input id=\"a\" class=\"lt-input\" aria-describedby=\"e f\"><ng-template [ngIf]=\"x\"><p class=\"lt-error-text\" id=\"e\">E</p><p class=\"lt-error-text\" id=\"f\">F</p></ng-template></lt-field></div>",
        "part-repeated",
    );
}

/// An expression inside a value is Svelte's `{…}` and Razor's `@`, and only
/// there: Vue's docs say "Mustaches cannot be used inside HTML attributes",
/// a quoted value is a string in Astro and JSX, and a page has no template
/// (fourth disproof, 2026-12-29); a text whose language its name does not
/// say, Angular's too, is left to the template. A router or a tag helper writes
/// `href` only on a link.
#[test]
fn an_expression_inside_a_value_is_only_svelte_and_razor() {
    let tabs = "<lt-tabs><ul class=\"lt-tabs__list\" aria-label=\"S\"><li><a href=\"#p-{one}\">One</a></li></ul><div class=\"lt-tabs__panel\" id=\"p-one\">One</div></lt-tabs>";
    for file in ["page", "a.vue", "a.astro", "a.jsx"] {
        reports(file, tabs, "tab-link-without-panel");
    }
    // A text whose language its name does not say can be Svelte or Razor.
    for file in ["a.html", "a.razor"] {
        without(file, tabs, "tab-link-without-panel");
    }
    for (file, label) in [
        ("page", "<label class=\"lt-label\" for=\"q-{1}\">Q</label><input id=\"q\" name=\"q\">"),
        ("page", "<label class=\"lt-label\" for=\"user-@home\">H</label><input id=\"user\" name=\"h\">"),
        ("a.vue", "<label class=\"lt-label\" for=\"email-{uid}\">E</label><input id=\"email\" name=\"e\">"),
    ] {
        reports(
            file,
            &format!("<main><lt-field>{label}</lt-field></main>"),
            "control-without-wiring",
        );
    }
    // A label that is not the first directly in the field has no look from
    // label.css, and `field-{x}` is text outside Svelte.
    let label = "<lt-field><div><label class=\"field-{x}\" for=\"q\">Q</label></div><input class=\"lt-input\" id=\"q\" name=\"q\"></lt-field>";
    for file in ["page", "a.vue", "a.astro"] {
        reports(file, label, "label-without-class");
    }
    without("a.svelte", label, "label-without-class");
    reports(
        "a.vue",
        "<template><button type=\"button\">Go</button><ul><li v-for=\"item in items\" :key=\"item.id\" id=\"row-{item.id}\">{{ item.name }}</li></ul></template>",
        "duplicate-id",
    );
    for (file, button) in [
        (
            "a.component.html",
            "<button routerLink=\"/a\" role=\"tab\">A</button>",
        ),
        (
            "a.cshtml",
            "<button asp-page-handler=\"A\" role=\"tab\">A</button>",
        ),
    ] {
        reports(
            file,
            &format!("<lt-tabs><ul class=\"lt-tabs__list\" aria-label=\"T\"><li>{button}</li></ul><div class=\"lt-tabs__panel\" id=\"a\">A</div></lt-tabs>"),
            "tab-without-link",
        );
    }
}

/// What the fifth disproof found the narrower rule reporting (2026-12-29):
/// the rules outside the wiring read an expression inside a value as
/// before, Angular's router still writes a link's `href`, and a Blazor
/// component, `.razor`, is read as a template where `@` can be code.
#[test]
fn the_rules_outside_the_wiring_read_an_expression_inside_a_value_as_before() {
    for (file, html) in [
        ("a.component.html", "<a class=\"lt-link\" routerLink=\"/home\">Home</a>"),
        ("a.component.html", "<a class=\"lt-button\" [routerLink]=\"['/a', id]\">New</a>"),
        ("a.svelte", "<lt-tabs activation=\"auto{suffix}\"><ul class=\"lt-tabs__list\" aria-label=\"U\"><li><a href=\"#b\">B</a></li></ul><div class=\"lt-tabs__panel\" id=\"b\">B</div></lt-tabs>"),
        ("a.svelte", "<h2 class=\"lt-heading\" data-size=\"x{s}\">h</h2>"),
        ("a.cshtml", "<div class=\"lt-card lt-card--@Model.Tone\">x</div>"),
        ("a.razor", "<lt-tabs><ul class=\"lt-tabs__list\" aria-label=\"Parts\">\n@foreach (var t in Model.Tabs) { <li><a href=\"#@t.Id\">@t.Name</a></li> }\n</ul><section id=\"a\" class=\"lt-tabs__panel\">A</section></lt-tabs>"),
        ("a.razor", "<ul>\n@foreach (var item in Model.Items)\n{\n<li id=\"row-@item.Id\">@item.Name</li>\n}\n</ul><button type=\"button\">Go</button>"),
        ("a.razor", "<lt-field><label class=\"lt-label\" for=\"q-@Model.Id\">Q</label><input class=\"lt-input\" id=\"q\" name=\"q\"></lt-field>"),
    ] {
        clean(file, html);
    }
    for (file, value) in [
        ("a.svelte", "bottom-{align}"),
        ("a.cshtml", "bottom-@Model.Align"),
    ] {
        without(
            file,
            &format!("<lt-popover placement=\"{value}\"><button type=\"button\" class=\"lt-button\">Menu</button><div class=\"lt-popover__panel\">x</div></lt-popover>"),
            "invalid-value",
        );
    }
}
