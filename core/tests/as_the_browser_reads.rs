//! A whole page read as Chromium reads it. Each case is a page where
//! `lotek check` and the browser disagreed about an id or a text: a false
//! finding on valid HTML, or a broken reference nothing found (blind tester,
//! 2026-12-17). What the browser does was read from Chromium with
//! `document.getElementById`, the attribute split on ASCII whitespace, and
//! `textContent`.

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

/// The rules about ids and texts that a page gives.
fn rules(body: &str) -> Vec<&'static str> {
    let page = format!(
        "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>x</title></head><body>{body}</body></html>"
    );
    let mut out: Vec<&'static str> = diagnose(&utf16(&page), &vocabulary(), None, Reading::Page)
        .into_iter()
        .map(|f| f.rule)
        .filter(|r| ["duplicate-id", "id-not-found", "text-not-wired"].contains(r))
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

const FIELD: &str = r#"<label class="lt-label" for="f">F</label><input class="lt-input" id="f">"#;

#[test]
fn every_named_reference_in_html_is_read() {
    check(&[
        (
            "&copy; in for, © in id",
            r#"<label class="lt-label" for="c&copy;">A</label><input class="lt-input" id="c&#169;">"#,
            &[],
        ),
        (
            "&copy; in for, written out in id",
            r#"<label class="lt-label" for="c&copy;">A</label><input class="lt-input" id="c&amp;copy;">"#,
            &["id-not-found"],
        ),
        (
            "&AElig; against &#198;",
            r#"<label class="lt-label" for="b&AElig;">B</label><input class="lt-input" id="b&#198;">"#,
            &[],
        ),
        (
            "a name of 31 letters",
            r#"<label class="lt-label" for="c&CounterClockwiseContourIntegral;">A</label><input class="lt-input" id="c&#8755;">"#,
            &[],
        ),
        (
            "a name that gives two characters",
            r#"<label class="lt-label" for="c&NotEqualTilde;">A</label><input class="lt-input" id="c&#8770;&#824;">"#,
            &[],
        ),
        (
            "&Amp; is no reference",
            r#"<label class="lt-label" for="a&Amp;">A</label><input class="lt-input" id="a&amp;Amp;">"#,
            &[],
        ),
        (
            "two ids written differently are one",
            &format!(r#"{FIELD}<span id="a&copy;">x</span><span id="a&#169;">y</span>"#),
            &["duplicate-id"],
        ),
    ]);
}

#[test]
fn a_reference_without_a_semicolon_is_read_as_html_reads_it() {
    check(&[
        (
            "&#65 is A",
            r#"<label class="lt-label" for="a&#65">A</label><input class="lt-input" id="aA">"#,
            &[],
        ),
        (
            "&#65 is not the text &#65",
            r#"<label class="lt-label" for="a&#65">A</label><input class="lt-input" id="a&amp;#65">"#,
            &["id-not-found"],
        ),
        (
            "&#x41 is A",
            r#"<label class="lt-label" for="a&#x41">A</label><input class="lt-input" id="aA">"#,
            &[],
        ),
        (
            "&amp without a semicolon",
            r#"<label class="lt-label" for="x&amp">A</label><input class="lt-input" id="x&#38;">"#,
            &[],
        ),
        (
            "two ids, one without a semicolon",
            &format!(r#"{FIELD}<span id="a&#65">x</span><span id="aA">y</span>"#),
            &["duplicate-id"],
        ),
        (
            "&not followed by a letter stays text in an attribute",
            r#"<label class="lt-label" for="a&notit">A</label><input class="lt-input" id="a&amp;notit">"#,
            &[],
        ),
        (
            "&not followed by = stays text in an attribute",
            r#"<label class="lt-label" for="a&not=">A</label><input class="lt-input" id="a&amp;not=">"#,
            &[],
        ),
        (
            "&not followed by a space is ¬",
            r#"<label class="lt-label" for="a&not b">A</label><input class="lt-input" id="a&#172; b">"#,
            &[],
        ),
        (
            "the longest name wins: &notin; is ∉",
            r#"<label class="lt-label" for="a&notin;">A</label><input class="lt-input" id="a&#8713;">"#,
            &[],
        ),
        (
            "&nbsp without a semicolon at the end of an id",
            r#"<label class="lt-label" for="a&nbsp">A</label><input class="lt-input" id="a&#160;">"#,
            &[],
        ),
    ]);
}

#[test]
fn a_less_than_sign_in_a_value_is_part_of_it() {
    check(&[
        (
            "two different ids with <",
            r#"<input class="lt-input" aria-label="a" id="a<b"><input class="lt-input" aria-label="b" id="c<d">"#,
            &[],
        ),
        (
            "for and id that differ after <",
            r#"<label class="lt-label" for="a<x">A</label><input class="lt-input" id="a<b">"#,
            &["id-not-found"],
        ),
        (
            "&#60; against <",
            r#"<label class="lt-label" for="a&#60;">A</label><input class="lt-input" id="a<">"#,
            &[],
        ),
        (
            "a tag in a value",
            r#"<label class="lt-label" for="a<b>">A</label><input class="lt-input" id="a<b>">"#,
            &[],
        ),
    ]);
}

#[test]
fn an_id_list_is_split_after_its_references_are_read() {
    check(&[
        (
            "&#9; ends an id in aria-describedby",
            r#"<label class="lt-label" for="f">F</label><input class="lt-input" id="f" aria-describedby="h&#9;"><p class="lt-help-text" id="h">Help</p>"#,
            &[],
        ),
        (
            "&#9; is no part of the id",
            r#"<label class="lt-label" for="f">F</label><input class="lt-input" id="f" aria-describedby="h&#9;"><p class="lt-help-text" id="h&#9;">Help</p>"#,
            &["id-not-found", "text-not-wired"],
        ),
        (
            "&NewLine; ends an id in aria-labelledby",
            r#"<input class="lt-input" aria-labelledby="n&NewLine;"><span id="n&#10;">Name</span>"#,
            &["id-not-found"],
        ),
        (
            "&#32; between two ids",
            r#"<label class="lt-label" for="f">F</label><input class="lt-input" id="f" aria-describedby="h&#32;e"><p class="lt-help-text" id="h">Help</p><p class="lt-error-text" id="e">Wrong</p>"#,
            &[],
        ),
    ]);
}

#[test]
fn a_literal_nul_is_read_as_html_reads_it() {
    check(&[
        (
            "NUL in an id is U+FFFD",
            "<label class=\"lt-label\" for=\"a&#xFFFD;\">A</label><input class=\"lt-input\" id=\"a\u{0}\">",
            &[],
        ),
        (
            "NUL in a text is no text",
            &format!("{FIELD}<p class=\"lt-error-text\">\u{0}</p>"),
            &[],
        ),
    ]);
}

#[test]
fn an_error_text_is_empty_as_text_content_sees_it() {
    check(&[
        (
            "&#32 is a space",
            &format!(r#"{FIELD}<p class="lt-error-text">&#32</p>"#),
            &[],
        ),
        (
            "&#xa0 is a space",
            &format!(r#"{FIELD}<p class="lt-error-text">&#xa0</p>"#),
            &[],
        ),
        (
            "&nbsp is a space",
            &format!(r#"{FIELD}<p class="lt-error-text">&nbsp</p>"#),
            &[],
        ),
        (
            "a processing instruction is a comment",
            &format!(r#"{FIELD}<p class="lt-error-text"><?x?></p>"#),
            &[],
        ),
        (
            "CDATA outside SVG is a comment",
            &format!(r#"{FIELD}<p class="lt-error-text"><![CDATA[x]]></p>"#),
            &[],
        ),
        (
            "<!x> is a comment",
            &format!(r#"{FIELD}<p class="lt-error-text"><!x></p>"#),
            &[],
        ),
        (
            "</ x> is a comment",
            &format!(r#"{FIELD}<p class="lt-error-text"></ x></p>"#),
            &[],
        ),
        (
            "a bogus comment ends at the first >",
            &format!(r#"{FIELD}<p class="lt-error-text"><![CDATA[a>b]]></p>"#),
            &["text-not-wired"],
        ),
        (
            "the text of a script counts, as textContent has it",
            &format!(r#"{FIELD}<p class="lt-error-text"><script>x</script></p>"#),
            &["text-not-wired"],
        ),
        (
            "the text of a style sheet counts",
            &format!(r#"{FIELD}<p class="lt-error-text"><style>x</style></p>"#),
            &["text-not-wired"],
        ),
        (
            "a template's content does not",
            &format!(r#"{FIELD}<p class="lt-error-text"><template>x</template></p>"#),
            &[],
        ),
        (
            "&lt; is text",
            &format!(r#"{FIELD}<p class="lt-error-text">&lt;</p>"#),
            &["text-not-wired"],
        ),
    ]);
}

#[test]
fn a_template_in_a_template_is_not_on_the_page() {
    check(&[
        (
            "an id in a template in a template",
            &format!(
                r#"{FIELD}<template><template><p id="a"></p></template><p id="a"></p></template><p id="a"></p>"#
            ),
            &[],
        ),
        (
            "an id after the template is on the page",
            &format!(
                r#"{FIELD}<template><template></template></template><p id="a"></p><p id="a"></p>"#
            ),
            &["duplicate-id"],
        ),
    ]);
}
