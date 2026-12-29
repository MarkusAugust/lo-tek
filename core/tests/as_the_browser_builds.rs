//! A whole page built into elements as Chromium builds it. Each case is a
//! page where `lotek check` and the browser disagreed about an id or a text
//! (blind tester, 2026-12-17): the check read the tags as they were written,
//! and the browser closes an element another tag ends, copies a formatting
//! element closed in the wrong place, reads no markup in a `<title>` or an
//! `<xmp>`, and reads markup in a `<script>` in SVG. What the browser does
//! was read from Chromium with `document.getElementById`, `label.control`
//! and `textContent`, on these pages as written here.

// The helpers unwrap too, as the tests may (see clippy.toml).
#![allow(clippy::unwrap_used, clippy::expect_used)]

use lotek_core::text::utf16;
use lotek_core::types::{Reading, Vocabulary};
use lotek_core::{diagnose, manifest};

fn vocabulary() -> Vocabulary {
    let path = concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../interfaces/manifest/manifest.json"
    );
    manifest::from_json(&std::fs::read_to_string(path).unwrap()).unwrap()
}

const RULES: &[&str] = &[
    "duplicate-id",
    "id-not-found",
    "text-not-wired",
    "for-points-nowhere",
    "unknown-class",
];

/// The rules about ids, texts and classes that a page gives.
fn rules(body: &str) -> Vec<&'static str> {
    let page = format!(
        "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>x</title></head><body>{body}</body></html>"
    );
    let mut out: Vec<&'static str> = diagnose(&utf16(&page), &vocabulary(), None, Reading::Page)
        .into_iter()
        .map(|f| f.rule)
        .filter(|r| RULES.contains(r))
        .collect();
    out.sort_unstable();
    out
}

fn check(cases: &[(&str, &str, &[&str])]) {
    let mut wrong = Vec::new();
    for (name, body, expected) in cases {
        let got = rules(body);
        if got != *expected {
            wrong.push(format!("{name}: expected {expected:?}, got {got:?}"));
        }
    }
    assert!(wrong.is_empty(), "\n{}", wrong.join("\n"));
}

#[test]
fn a_title_xmp_iframe_or_plaintext_holds_no_markup() {
    check(&[
        (
            "title in body",
            "<title><p id=a>x</p></title><p id=a>1</p>",
            &[],
        ),
        ("xmp", "<xmp><p id=a>x</p></xmp><p id=a>1</p>", &[]),
        ("iframe", "<iframe><p id=a>x</p></iframe><p id=a>1</p>", &[]),
        (
            "noembed",
            "<noembed><p id=a>x</p></noembed><p id=a>1</p>",
            &[],
        ),
        (
            "noframes",
            "<noframes><p id=a>x</p></noframes><p id=a>1</p>",
            &[],
        ),
        (
            "plaintext, to the end of the page",
            "<p id=a>1</p><plaintext><p id=a>x</p><input aria-describedby=zz>",
            &[],
        ),
        (
            "an xmp closes the paragraph of an error text",
            r#"<p class="lt-error-text"><xmp>x</xmp></p>"#,
            &[],
        ),
        (
            "an error text with an xmp, which is text",
            r#"<div class="lt-error-text"><xmp>x</xmp></div>"#,
            &["text-not-wired"],
        ),
        (
            "an error text with a NUL in a text area, which is U+FFFD there",
            "<div class=\"lt-error-text\"><textarea>\u{0}</textarea></div>",
            &["text-not-wired"],
        ),
        (
            "an error text with a title, which is text",
            r#"<div class="lt-error-text"><title>x</title></div>"#,
            &["text-not-wired"],
        ),
    ]);
}

#[test]
fn a_raw_text_ends_at_its_end_tag_with_attributes_too() {
    // Chromium: an end tag is one after its name and a blank, `/` or `>`,
    // with or without attributes, in any case.
    const TWO: &str = "<p id=a>1</p><p id=a>2</p>";
    // A class misspelt after it, which the check of classes reads.
    const CLASS: &str = r#"<p class="lt-paragrap">x</p>"#;
    let cases = [
        format!("<title>x</title x>{TWO}"),
        format!("<textarea>x</textarea/>{TWO}"),
        format!("<xmp>x</xmp\t>{TWO}"),
        format!(r#"<iframe>x</IFRAME foo="a>b">{TWO}"#),
        format!("<noembed>x</noembed\n>{TWO}"),
        format!("<xmp>x</xmpy>{TWO}"),
        format!("<style>p{{}}</style x>{CLASS}"),
        format!("<style>p{{}}</style/>{CLASS}"),
        format!("<script>var a</script x>{CLASS}"),
    ];
    check(&[
        ("an attribute", &cases[0], &["duplicate-id"]),
        ("a slash", &cases[1], &["duplicate-id"]),
        ("a tab", &cases[2], &["duplicate-id"]),
        ("capitals and a > in a value", &cases[3], &["duplicate-id"]),
        ("a line break", &cases[4], &["duplicate-id"]),
        ("another name", &cases[5], &[]),
        ("a style with an attribute", &cases[6], &["unknown-class"]),
        ("a style with a slash", &cases[7], &["unknown-class"]),
        ("a script with an attribute", &cases[8], &["unknown-class"]),
    ]);
}

#[test]
fn a_script_ends_where_the_browser_ends_it() {
    check(&[
        (
            "a script in a comment in a script",
            "<script><!-- <script> </script> <p id=a>x</p> </script><p id=a>y</p>",
            &[],
        ),
        (
            "a comment that is not closed",
            "<script><!-- </script><p id=a>x</p><p id=a>y</p>",
            &["duplicate-id"],
        ),
        (
            "a comment that is closed",
            "<script><!-- x --> </script><p id=a>x</p><p id=a>y</p>",
            &["duplicate-id"],
        ),
    ]);
}

#[test]
fn a_script_or_style_in_svg_holds_markup() {
    check(&[
        (
            "script, with a tag that leaves SVG",
            "<svg><script><p id=a></script></svg><p id=a>1</p>",
            &["duplicate-id"],
        ),
        (
            "style, with a tag that leaves SVG",
            "<svg><style><p id=a></style></svg><p id=a>1</p>",
            &["duplicate-id"],
        ),
        (
            "script, with an SVG element",
            "<svg><script><g id=a></g></script></svg><p id=a>1</p>",
            &["duplicate-id"],
        ),
        (
            "title in SVG, with HTML in it",
            "<svg><title><b id=a>x</b></title></svg><p id=a>1</p>",
            &["duplicate-id"],
        ),
    ]);
}

#[test]
fn an_element_is_closed_where_the_browser_closes_it() {
    check(&[
        (
            "a div closes a paragraph",
            r#"<p class="lt-error-text"><div>x</div>"#,
            &[],
        ),
        (
            "a paragraph closes a paragraph",
            r#"<p class="lt-error-text"><p>x</p>"#,
            &[],
        ),
        (
            "an item closes an item",
            r#"<ul><li class="lt-error-text"><li>x</ul>"#,
            &[],
        ),
        (
            "a description closes a term",
            r#"<dl><dt class="lt-error-text"><dd>x</dl>"#,
            &[],
        ),
        (
            "a heading closes a heading",
            r#"<h1 class="lt-error-text"><h2>x</h2>"#,
            &[],
        ),
        (
            "a cell closes a cell",
            r#"<table><tr><td class="lt-error-text"><td>x</table>"#,
            &[],
        ),
        (
            "</p> in a button closes no paragraph outside it",
            r#"<p class="lt-error-text"><button></p>x</button>"#,
            &["text-not-wired"],
        ),
        (
            "</span> does not close a div in it",
            r#"<span class="lt-error-text"><div></span>x</div>"#,
            &["text-not-wired"],
        ),
        (
            "</body> closes nothing",
            r#"<div class="lt-error-text"></body>x"#,
            &["text-not-wired"],
        ),
    ]);
}

#[test]
fn a_form_or_select_in_another_is_left_out() {
    check(&[
        (
            "a select in a select",
            "<select><option id=a><select id=a></select>",
            &[],
        ),
        (
            "a form in a form",
            "<form id=a><form id=a></form></form>",
            &[],
        ),
        (
            "an input in a select is kept",
            "<select><option>a<input id=a></select><p id=a></p>",
            &["duplicate-id"],
        ),
    ]);
}

#[test]
fn a_formatting_element_closed_in_the_wrong_place_is_copied() {
    check(&[
        (
            "b around a paragraph",
            "<b id=x><p>1</b>2</p>",
            &["duplicate-id"],
        ),
        (
            "b opened again in the next paragraph",
            "<p><b id=x>foo<p>bar",
            &["duplicate-id"],
        ),
        (
            "a around a div",
            "<a id=x href=#x>one<div>two</a>three</div>",
            &["duplicate-id"],
        ),
        (
            "i opened again before a label",
            "<p><i id=l>x<p><label for=a>y</label><input id=a>",
            &["duplicate-id"],
        ),
        // Chromium has the id three times in each, and the check says so
        // once, at the tag that is copied.
        (
            "b around two divs",
            "<b id=x><div><div>1</b>",
            &["duplicate-id"],
        ),
        (
            "b in three paragraphs",
            "<p><b id=x>foo<p>bar<p>baz",
            &["duplicate-id"],
        ),
        (
            "b after a comment",
            "<p><b id=x>foo</p><!-- c --><p>bar",
            &["duplicate-id"],
        ),
        (
            "b before a space",
            "<p><b id=x>foo</p> <p>bar",
            &["duplicate-id"],
        ),
        (
            "a opened again",
            "<p><a id=a href=#a>x<p>y",
            &["duplicate-id"],
        ),
        ("b closed", "<p><b id=x>foo</b></p><p>bar", &[]),
        ("b never closed", "<p><b id=x>foo</p>", &[]),
        ("a in a", "<a id=a href=#a><a id=b href=#b></a></a>", &[]),
        ("b in a table", "<table><b id=x><tr><td>1</table>", &[]),
    ]);
}

#[test]
fn a_class_is_read_as_html_reads_it() {
    check(&[
        (
            "a class written with a reference",
            r#"<p class="lt-error&#45;text">y</p>"#,
            &["text-not-wired"],
        ),
        (
            "classes split by a reference to a space",
            r#"<p class="lt-paragraph&#32;lt-error-text">y</p>"#,
            &["text-not-wired"],
        ),
        (
            "a class misspelt behind a reference",
            r#"<p class="lt-paragraph&#32;lt-paragrap">y</p>"#,
            &["unknown-class"],
        ),
        (
            "a vertical tab does not split classes",
            "<p class=\"a\u{b}lt-error-text\">x</p>",
            &[],
        ),
    ]);
}

#[test]
fn an_attribute_that_names_one_id_names_the_whole_value() {
    check(&[
        (
            "for with only spaces",
            r#"<label for="   ">x</label><input id=a>"#,
            &["id-not-found"],
        ),
        (
            "popovertarget with only spaces",
            r#"<button popovertarget="  ">b</button>"#,
            &["id-not-found"],
        ),
        (
            "commandfor at nothing",
            "<button commandfor=d command=show-modal>o</button>",
            &["id-not-found"],
        ),
        (
            "commandfor at a dialog",
            "<button commandfor=d command=show-modal>o</button><dialog id=d></dialog>",
            &[],
        ),
    ]);
}

#[test]
fn a_label_points_only_at_what_it_can_label() {
    check(&[
        (
            "a hidden input",
            "<label for=a>x</label><input type=hidden id=a>",
            &["for-points-nowhere"],
        ),
        (
            "an input in SVG",
            "<label for=a>x</label><svg><input id=a></svg>",
            &["for-points-nowhere"],
        ),
        (
            "an input in a foreignObject",
            "<label for=a>x</label><svg><foreignObject><input id=a></foreignObject></svg>",
            &[],
        ),
        // A custom element can be labelled when it is form-associated, which
        // the markup does not say. Chromium labels none that is not defined.
        (
            "a custom element",
            "<label for=a>x</label><my-el id=a></my-el>",
            &[],
        ),
    ]);
}

#[test]
fn an_id_reaches_the_first_element_that_has_it() {
    check(&[(
        "the error text is the second with its id",
        r#"<input aria-describedby=e><p id=e></p><p class="lt-error-text" id=e>x</p>"#,
        &["duplicate-id", "text-not-wired"],
    )]);
}

/// A page must work without JavaScript, and then `<noscript>` holds markup:
/// an id in it is on the page. With scripting, Chromium reads it as text.
#[test]
fn noscript_is_read_as_without_scripting() {
    check(&[(
        "an id in noscript and beside it",
        "<noscript><p id=a>x</p></noscript><p id=a>1</p>",
        &["duplicate-id"],
    )]);
}

/// What HTML forbids is read from the tags as they are written, though the
/// browser leaves out the inner `<form>` and closes the outer `<a>`.
#[test]
fn the_markup_itself_is_read_as_written() {
    let page = |body: &str| {
        let page = format!("<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>x</title></head><body>{body}</body></html>");
        diagnose(&utf16(&page), &vocabulary(), None, Reading::Page)
            .into_iter()
            .filter(|f| f.rule == "invalid-nesting")
            .count()
    };
    assert_eq!(page("<form><form></form></form>"), 1);
    assert_eq!(page("<a href=#a>a<a href=#b>b</a></a>"), 1);
    assert_eq!(page("<button>a<button>b</button></button>"), 1);
}

#[test]
fn whitespace_opens_a_formatting_element_again_and_a_comment_does_not() {
    check(&[
        (
            "a line break after",
            "<div><b id=x>a</div>\n",
            &["duplicate-id"],
        ),
        ("a comment after", "<div><b id=x>a</div><!-- c -->", &[]),
        (
            "a table closes the paragraph",
            "<p><b id=x>a<table></table>b",
            &["duplicate-id"],
        ),
        // The standard copies only the three nearest the <div>: not <i>.
        (
            "five deep",
            "<b id=a><i id=b><u id=c><s id=d><em id=e><div>x</b>",
            &[
                "duplicate-id",
                "duplicate-id",
                "duplicate-id",
                "duplicate-id",
            ],
        ),
    ]);
}

#[test]
fn a_live_region_is_what_the_browser_reads_as_one() {
    check(&[
        (
            "role in capitals",
            "<p class=lt-error-text role=Alert>Failed</p>",
            &[],
        ),
        (
            "a role with a fallback",
            r#"<p class=lt-error-text role="status note">Failed</p>"#,
            &[],
        ),
        (
            "aria-live off",
            "<p class=lt-error-text aria-live=off>Enter a name</p>",
            &["text-not-wired"],
        ),
        (
            "aria-live empty",
            r#"<p class=lt-error-text aria-live="">Enter a name</p>"#,
            &["text-not-wired"],
        ),
        ("a log", "<p class=lt-error-text role=log>Failed</p>", &[]),
        (
            "an output",
            "<output class=lt-error-text>Failed</output>",
            &[],
        ),
        (
            "an alert turned off",
            "<p class=lt-error-text role=alert aria-live=off>Failed</p>",
            &["text-not-wired"],
        ),
        (
            "an alert with an empty aria-live",
            r#"<p class=lt-error-text role=alert aria-live="">Failed</p>"#,
            &[],
        ),
    ]);
}

#[test]
fn a_closed_details_shows_its_summary() {
    check(&[
        (
            "in the summary",
            "<input aria-label=f><details><summary><span class=lt-error-text>x</span></summary></details>",
            &["text-not-wired"],
        ),
        (
            "in the body",
            "<input aria-label=f><details><summary>s</summary><span class=lt-error-text>x</span></details>",
            &[],
        ),
        (
            "in a second summary",
            "<input aria-label=f><details><summary>s</summary><summary><span class=lt-error-text>x</span></summary></details>",
            &[],
        ),
    ]);
}

fn rule_messages(body: &str, rule: &str) -> Vec<String> {
    let page = format!("<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>x</title></head><body>{body}</body></html>");
    diagnose(&utf16(&page), &vocabulary(), None, Reading::Page)
        .into_iter()
        .filter(|f| f.rule == rule)
        .map(|f| f.message)
        .collect()
}

#[test]
fn a_link_in_svg_is_not_a_link_in_html() {
    assert!(rule_messages(
        r##"<button><svg><a href="#y"><circle r="4" /></a></svg>Go</button>"##,
        "invalid-nesting"
    )
    .is_empty());
    let both = rule_messages("<a href=#a>a<a href=#b>b</a></a>", "invalid-nesting");
    assert_eq!(both.len(), 1);
    assert!(both[0].contains("closes the first <a>"), "{both:?}");
}

/// The copy of a link closed in the wrong place holds the field after it,
/// and the link written has its name.
#[test]
fn a_copy_of_a_link_is_not_named_again() {
    assert!(rule_messages(
        "<p><a href=/t>Terms</p><input aria-label=x>",
        "without-name"
    )
    .is_empty());
}

/// Found in review: what a first version of the tree got wrong.
#[test]
fn a_tag_in_a_select_closes_nothing_outside_it() {
    check(&[
        (
            "an <hr> between options",
            r#"<p><lt-field><label for="size" class="lt-label">Size</label><select id="size" class="lt-select"><option>Small</option><hr><option>Large</option></select><span class="lt-help-text">Pick the size.</span></lt-field></p>"#,
            &[],
        ),
        (
            "a <div> in an option",
            r#"<p><lt-field><label for="size" class="lt-label">Size</label><select id="size" class="lt-select"><option><div>Small</div></option></select><span class="lt-help-text">Pick the size.</span></lt-field></p>"#,
            &[],
        ),
        (
            "a form left out closes no paragraph",
            r#"<form><p class="lt-error-text"><form>b</p></form>"#,
            &["text-not-wired"],
        ),
    ]);
}

#[test]
fn an_svg_never_closed_ends_with_the_element_round_it() {
    check(&[(
        "a script after it",
        r#"<button class="lt-button" aria-label="Close"><svg viewBox="0 0 1 1"><path d="M0 0h1"/></button><template id="row"><label for="qty">Quantity</label><input id="qty"></template><script> const html = '<label for="missing">x</label>'; </script>"#,
        &[],
    )]);
}

#[test]
fn a_class_on_a_copy_and_its_host_does_not_stop_the_check() {
    for class in [
        "lt-checkbox-row",
        "lt-fieldset",
        "lt-table",
        "lt-search-row",
    ] {
        rules(&format!(
            r#"<p><b class="{class}">x<p class="{class}">y</p><p><a class="{class}">x<p class="{class}">y</p>"#
        ));
    }
}

#[test]
fn a_copy_leaves_the_other_names_alone() {
    let found = rule_messages(
        r#"<p><b><i><u><s><em><strong>a <button class="lt-button"><svg viewBox="0 0 1 1"></svg></button>
<p>b</p>"#,
        "without-name",
    );
    assert_eq!(found.len(), 1, "{found:?}");
}

#[test]
fn a_component_closes_an_iframe_with_a_slash() {
    for (file, reading) in [
        ("F.svelte", Reading::Svelte),
        ("F.astro", Reading::Astro),
        ("F.vue", Reading::Vue),
    ] {
        let body = r#"<iframe src="/map" title="Map" /><button class="lt-button"><svg viewBox="0 0 1 1"></svg></button>"#;
        let text = if reading == Reading::Vue {
            format!("<template>{body}</template>")
        } else {
            body.to_string()
        };
        let found: Vec<_> = diagnose(&utf16(&text), &vocabulary(), None, reading)
            .into_iter()
            .filter(|f| f.rule == "without-name")
            .collect();
        assert_eq!(found.len(), 1, "{file}: {found:?}");
    }
}

#[test]
fn a_field_in_a_copy_of_a_link_is_reported() {
    let found = rule_messages(
        r#"<p><a href="/terms" class="lt-link">Terms</p><label class="lt-label" for="cw">Name</label><input class="lt-input" id="cw">"#,
        "invalid-nesting",
    );
    assert_eq!(found.len(), 2, "{found:?}");
    assert!(found[0].contains("copy of <a>"), "{found:?}");
}

/// `<?xml …?>` before the doctype, as XHTML has, is a comment to HTML, and
/// the page is not in quirks mode: a `<table>` closes the `<p>`.
#[test]
fn a_doctype_after_an_xml_declaration_is_read() {
    let page = r#"<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" lang="en"><head><title>x</title></head><body><p><b id="lb">Bold <table><tr><td>x</td></tr></table> after</b></p></body></html>"#;
    let found: Vec<_> = diagnose(&utf16(page), &vocabulary(), None, Reading::Page)
        .into_iter()
        .filter(|f| f.rule == "duplicate-id")
        .collect();
    assert_eq!(found.len(), 1, "{found:?}");
}

/// `<a name="top" />` in XHTML is not closed in HTML, and the browser
/// closes it at the next link: what comes after is not in it.
#[test]
fn an_anchor_the_browser_closes_holds_nothing_after_it() {
    let found = rule_messages(
        r#"<a id="top" />
<div><a href="/home">Home</a></div>
<button>Go</button>"#,
        "invalid-nesting",
    );
    assert_eq!(found.len(), 1, "{found:?}");
    assert!(found[0].contains("<a> is inside <a>"), "{found:?}");
}

#[test]
fn every_end_tag_the_browser_implies_is_implied() {
    // Each page as Chromium 148 builds it (2026-12-29): the error text is
    // empty when a tag that closes it comes first, and has the text when
    // none does.
    let cases: &[(&str, &[&str])] = &[
        (
            r#"<select><option class="lt-error-text"><option>x</select>"#,
            &[],
        ),
        (
            r#"<select><option class="lt-error-text"><optgroup label=g><option>x</select>"#,
            &[],
        ),
        (
            r#"<select><optgroup class="lt-error-text" label=g><option>a<optgroup label=h><option>x</select>"#,
            &["text-not-wired"],
        ),
        (r#"<dl><dd class="lt-error-text"><dt>x</dl>"#, &[]),
        (
            r#"<table><tr><td class="lt-error-text"><tr><td>x</table>"#,
            &[],
        ),
        (r#"<table><tr><td class="lt-error-text"><th>x</table>"#, &[]),
        (
            r#"<table><tr class="lt-error-text"><tbody><tr><td>x</table>"#,
            &[],
        ),
        (r#"<table><tr class="lt-error-text"><tr><td>x</table>"#, &[]),
        (
            r#"<table><thead class="lt-error-text"><tbody><tr><td>x</table>"#,
            &[],
        ),
        (
            r#"<table><tbody class="lt-error-text"><tfoot><tr><td>x</table>"#,
            &[],
        ),
        (
            r#"<table><caption class="lt-error-text"><tr><td>x</table>"#,
            &[],
        ),
        (
            r#"<table><colgroup class="lt-error-text"><tr><td>x</table>"#,
            &[],
        ),
        (r#"<p class="lt-error-text"><table><tr><td>x</table>"#, &[]),
        (r#"<p class="lt-error-text"><li>x"#, &[]),
        (r#"<p class="lt-error-text"><ul><li>x</ul>"#, &[]),
        (r#"<p class="lt-error-text"><h2>x</h2>"#, &[]),
        (r#"<p class="lt-error-text"><section>x</section>"#, &[]),
        (r#"<p class="lt-error-text"><dialog>x</dialog>"#, &[]),
        (r#"<p class="lt-error-text"><details>x</details>"#, &[]),
        (r#"<p class="lt-error-text"><search>x</search>"#, &[]),
        (r#"<p class="lt-error-text"><hr>x"#, &[]),
        (r#"<p class="lt-error-text"><pre>x</pre>"#, &[]),
        (r#"<p class="lt-error-text"><form>x</form>"#, &[]),
        (r#"<p class="lt-error-text"><fieldset>x</fieldset>"#, &[]),
        (
            r#"<p class="lt-error-text"><span>x</span>"#,
            &["text-not-wired"],
        ),
        (r#"<button class="lt-error-text"><button>x</button>"#, &[]),
        (r#"<a class="lt-error-text" href=#><a href=#>x</a>"#, &[]),
        (
            r#"<ul><li class="lt-error-text"><ul><li>x</ul></ul>"#,
            &["text-not-wired"],
        ),
        (
            r#"<ul><li class="lt-error-text"><div><li>x</div></ul>"#,
            &[],
        ),
        (
            r#"<dl><dt class="lt-error-text"><div><dd>x</div></dl>"#,
            &[],
        ),
        (r#"<h1 class="lt-error-text"><p>x</p>"#, &["text-not-wired"]),
        (r#"<h1 class="lt-error-text"></h2>x"#, &[]),
        (r#"<ruby><rb class="lt-error-text"><rt>x</ruby>"#, &[]),
        (r#"<ruby><rt class="lt-error-text"><rp>x</ruby>"#, &[]),
        (r#"<p class="lt-error-text"><xmp>x</xmp>"#, &[]),
        (r#"<p class="lt-error-text"><plaintext>x"#, &[]),
        (r#"<p class="lt-error-text"><listing>x</listing>"#, &[]),
        (r#"<p class="lt-error-text"><main>x</main>"#, &[]),
        (r#"<p class="lt-error-text"><menu>x</menu>"#, &[]),
        (
            r#"<p class="lt-error-text"><select><option>x</select>"#,
            &["text-not-wired"],
        ),
        (
            r#"<p class="lt-error-text"><button>x</button>"#,
            &["text-not-wired"],
        ),
        (
            r#"<ruby><rtc class="lt-error-text"><rt>x</ruby>"#,
            &["text-not-wired"],
        ),
        (r#"<ruby><rtc class="lt-error-text"><rb>x</ruby>"#, &[]),
        (r#"<ruby><p class="lt-error-text"><rt>x</ruby>"#, &[]),
        // Outside a table the browser leaves the column group out.
        (r#"<colgroup class="lt-error-text"><p>x"#, &[]),
    ];
    let named: Vec<(&str, &str, &[&str])> = cases.iter().map(|&(b, e)| (b, b, e)).collect();
    check(&named);
}
