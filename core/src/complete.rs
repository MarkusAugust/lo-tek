//! What an editor suggests while the template is written, and what it says
//! about a class under the pointer.
//!
//! The same vocabulary the check reads, asked from the other side: not "is
//! this class one of ours" but "which classes are there to write here".
//! The language server answers `textDocument/completion` and
//! `textDocument/hover` with what these give.

use crate::text::lossy;
use crate::types::*;

/// How far back and forth to read for the tag the cursor is in. A tag is
/// shorter, and the answer does not grow with the file.
const WINDOW: usize = 4000;

/// The tag the cursor is in.
struct Tag {
    /// From `<` to the cursor.
    before: Vec<char>,
    /// From the cursor to `>`, empty when the tag is not closed within the window.
    after: Vec<char>,
}

/// Where the tag that begins before `from` ends, or `None` when it is not
/// closed. `>` in a quoted value, and in `<?…?>` and `<%…%>`, does not end it.
fn tag_end(text: &[char], from: usize) -> Option<usize> {
    let mut quote: Option<char> = None;
    let mut i = from;
    while i < text.len() {
        let c = text[i];
        if let Some(q) = quote {
            if c == q {
                quote = None;
            }
        } else if c == '"' || c == '\'' {
            quote = Some(c);
        } else if c == '<' && matches!(text.get(i + 1), Some('?' | '%')) {
            let closer = text[i + 1];
            let end = (i + 2..text.len().saturating_sub(1))
                .find(|&j| text[j] == closer && text[j + 1] == '>')?;
            i = end + 1;
        } else if c == '>' {
            return Some(i);
        }
        i += 1;
    }
    None
}

/// The quote the text ends inside, if any.
fn open_quote(text: &[char]) -> Option<char> {
    let mut quote = None;
    for &c in text {
        match quote {
            Some(q) if c == q => quote = None,
            Some(_) => {}
            None if c == '"' || c == '\'' => quote = Some(c),
            None => {}
        }
    }
    quote
}

fn tag_at(text: &[u16], offset: usize) -> Option<Tag> {
    let offset = offset.min(text.len());
    let window: Vec<char> = lossy(&text[offset.saturating_sub(WINDOW)..offset])
        .chars()
        .collect();
    let start = window.iter().rposition(|&c| c == '<')?;
    let before = window[start..].to_vec();
    // A `>` inside a value, like `x-show="n > 0"`, does not end the tag.
    if tag_end(&before, 1).is_some() {
        return None;
    }
    let rest: Vec<char> = lossy(&text[offset..(offset + WINDOW).min(text.len())])
        .chars()
        .collect();
    // If the cursor is inside a value, that value is closed first; otherwise
    // the parity flips and a `"` in a later tag is read as an opening.
    let end = match open_quote(&before) {
        Some(quote) => rest
            .iter()
            .position(|&c| c == quote)
            .and_then(|from| tag_end(&rest, from + 1)),
        None => tag_end(&rest, 0),
    };
    let after = end.map_or_else(Vec::new, |end| rest[..end].to_vec());
    Some(Tag { before, after })
}

/// Skips whitespace, an equals sign and whitespace from `at`, and says
/// where the value begins.
fn after_equals(text: &[char], mut at: usize) -> Option<usize> {
    while text.get(at).is_some_and(|c| c.is_whitespace()) {
        at += 1;
    }
    if text.get(at) != Some(&'=') {
        return None;
    }
    at += 1;
    while text.get(at).is_some_and(|c| c.is_whitespace()) {
        at += 1;
    }
    Some(at)
}

/// Where `class` or `:class` stands as an attribute name of its own, and
/// where the name ends. `bound` asks for the one with the colon.
fn class_names(text: &[char], bound: Option<bool>) -> impl Iterator<Item = usize> + '_ {
    const NAME: [char; 5] = ['c', 'l', 'a', 's', 's'];
    (0..text.len()).filter_map(move |i| {
        if i > 0 && !text[i - 1].is_whitespace() {
            return None;
        }
        let colon = text[i] == ':';
        if bound.is_some_and(|b| b != colon) {
            return None;
        }
        let at = i + usize::from(colon);
        let name = text.get(at..at + NAME.len())?;
        name.iter()
            .zip(NAME)
            .all(|(c, n)| c.to_ascii_lowercase() == n)
            .then_some(at + NAME.len())
    })
}

/// Whether the cursor is inside the value of `class`, and then whether it
/// is the bound one, `:class`.
fn class_value(tag: &Tag) -> Option<bool> {
    let text = &tag.before;
    class_names(text, None).find_map(|end| {
        let at = after_equals(text, end)?;
        let rest = &text[at..];
        let open = match rest.first() {
            Some(&q @ ('"' | '\'')) => !rest[1..].contains(&q),
            _ => !rest
                .iter()
                .any(|c| c.is_whitespace() || matches!(c, '"' | '\'' | '>')),
        };
        open.then(|| end > 5 && text[end - 6] == ':')
    })
}

/// The classes on the tag, before and after the cursor. `class` takes
/// precedence over `:class`.
fn classes_in(tag: &Tag) -> Vec<String> {
    let text: Vec<char> = tag.before.iter().chain(&tag.after).copied().collect();
    let value = |bound: bool| {
        class_names(&text, Some(bound)).find_map(|end| {
            let rest = &text[after_equals(&text, end)?..];
            match rest.first() {
                Some(&q @ ('"' | '\'')) => {
                    let close = rest[1..].iter().position(|&c| c == q)?;
                    Some(rest[1..=close].to_vec())
                }
                _ => {
                    let end = rest
                        .iter()
                        .position(|c| c.is_whitespace() || matches!(c, '"' | '\'' | '>'))
                        .unwrap_or(rest.len());
                    (end > 0).then(|| rest[..end].to_vec())
                }
            }
        })
    };
    value(false)
        .or_else(|| value(true))
        .map(|v| {
            v.iter()
                .collect::<String>()
                .split_whitespace()
                .map(str::to_string)
                .collect()
        })
        .unwrap_or_default()
}

/// The attribute whose value the cursor is in, in lower case: a name, an
/// equals sign, and then nothing that ends a value before the cursor.
fn value_of(tag: &Tag) -> Option<String> {
    let text = &tag.before;
    let in_name = |c: char| c.is_ascii_alphanumeric() || matches!(c, '_' | ':' | '-');
    (0..text.len()).find_map(|i| {
        if !text[i].is_ascii_alphabetic() {
            return None;
        }
        let mut end = i + 1;
        while text.get(end).is_some_and(|&c| in_name(c)) {
            end += 1;
        }
        let mut at = after_equals(text, end)?;
        if matches!(text.get(at), Some('"' | '\'')) {
            at += 1;
        }
        text[at..]
            .iter()
            .all(|c| !matches!(c, '"' | '\'' | '>'))
            .then(|| text[i..end].iter().collect::<String>().to_lowercase())
    })
}

/// The `<lt-…>` element the tag is, in lower case, once its name is written.
fn element_of(tag: &Tag) -> Option<String> {
    let name: String = tag.before[1..]
        .iter()
        .take_while(|c| c.is_ascii_alphanumeric() || **c == '-')
        .collect();
    let ended = tag
        .before
        .get(1 + name.chars().count())
        .is_some_and(|c| c.is_whitespace() || *c == '/');
    let name = name.to_lowercase();
    (ended && name.len() > 3 && name.starts_with("lt-")).then_some(name)
}

/// The word the cursor is in or beside, as UTF-16 indices: letters, digits,
/// `_` and `-`.
fn word_at(text: &[u16], offset: usize) -> (usize, usize) {
    let in_word = |u: u16| {
        char::from_u32(u32::from(u))
            .is_some_and(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
    };
    let offset = offset.min(text.len());
    let mut start = offset;
    while start > 0 && in_word(text[start - 1]) {
        start -= 1;
    }
    let mut end = offset;
    while end < text.len() && in_word(text[end]) {
        end += 1;
    }
    (start, end)
}

/// What an editor shows about a class: the component, what it is, the
/// attributes it takes and the link, as Markdown.
fn class_documentation(class: &Class) -> String {
    let takes: Vec<String> = class
        .attributes
        .iter()
        .map(|(name, a)| {
            if a.flag {
                format!("`{name}`: flag, takes effect by being present")
            } else {
                let default = a
                    .default_value
                    .as_ref()
                    .map_or_else(String::new, |d| format!(" ({d} without the attribute)"));
                format!("`{name}`: {}{default}", a.values.join(", "))
            }
        })
        .collect();
    let takes = if takes.is_empty() {
        String::new()
    } else {
        format!("{}\n\n", takes.join("  \n"))
    };
    // A manifest written by hand may say nothing about what the class is.
    let description = if class.description.is_empty() {
        String::new()
    } else {
        format!(" · {}", class.description)
    };
    format!(
        "**{}**{description}\n\n{takes}[Documentation]({})",
        class.title, class.link
    )
}

/// What an editor shows about an element, as Markdown.
fn element_documentation(element: &Element) -> String {
    let description = if element.description.is_empty() {
        String::new()
    } else {
        format!(" · {}", element.description)
    };
    format!(
        "**`<{}>`**{description}\n\n[Documentation]({})",
        element.tag, element.link
    )
}

/// What an attribute of an element takes, in a few words.
fn takes(attribute: &Attribute) -> String {
    match attribute {
        Attribute::Flag => "flag".to_string(),
        Attribute::Text => "text".to_string(),
        Attribute::Number => "number".to_string(),
        Attribute::Values(values) => values.join(" | "),
    }
}

/// What an editor shows about an attribute of an element, as Markdown, or
/// `None` when the manifest says nothing about it.
fn attribute_documentation(element: &Element, name: &str) -> Option<String> {
    element
        .attribute_descriptions
        .iter()
        .find(|(n, _)| n == name)
        .map(|(_, description)| description.clone())
}

/// What there is to write where the cursor is, at the UTF-16 index
/// `offset`. `html` is a file in a language the editor has a service of its
/// own in for the `<lt-…>` elements and their attributes, as VS Code has for
/// HTML and Handlebars from `html-data.json`: there they are left out.
pub fn complete(
    text: &[u16],
    offset: usize,
    html: bool,
    vocabulary: &Vocabulary,
) -> Vec<Suggestion> {
    let Some(tag) = tag_at(text, offset) else {
        return Vec::new();
    };
    let (start, end) = word_at(text, offset);
    if let Some(bound) = class_value(&tag) {
        // `:class` holds an expression, not a list of classes: there only
        // the classes the word before the cursor begins, and none before a
        // name is begun.
        let begun = String::from_utf16_lossy(&text[start..offset.clamp(start, end)]);
        return vocabulary
            .classes
            .iter()
            .filter(|class| !bound || (!begun.is_empty() && class.name.starts_with(&begun)))
            .map(|class| Suggestion {
                label: class.name.clone(),
                kind: SuggestionKind::Class,
                detail: Some(class.title.clone()),
                documentation: Some(class_documentation(class)),
                start,
                end,
            })
            .collect();
    }
    let suggestion = |label: &str, kind, detail: String| Suggestion {
        label: label.to_string(),
        kind,
        detail: Some(detail),
        documentation: None,
        start,
        end,
    };
    let element = (!html)
        .then(|| element_of(&tag))
        .flatten()
        .and_then(|name| vocabulary.elements.iter().find(|e| e.tag == name));

    // The values of an attribute: one a class on the tag takes, or one an
    // `<lt-…>` element takes outside HTML.
    if let Some(attribute) = value_of(&tag) {
        let mut found = Vec::new();
        for name in classes_in(&tag) {
            let Some(class) = vocabulary.classes.iter().find(|c| c.name == name) else {
                continue;
            };
            // A flag has no values to suggest.
            let Some((_, takes)) = class
                .attributes
                .iter()
                .find(|(a, takes)| *a == attribute && !takes.flag)
            else {
                continue;
            };
            for value in &takes.values {
                found.push(suggestion(
                    value,
                    SuggestionKind::Value,
                    format!("{attribute} on {}", class.title),
                ));
            }
            if let Some(default) = &takes.default_value {
                found.push(suggestion(
                    default,
                    SuggestionKind::Value,
                    format!("default: the same as no {attribute}"),
                ));
            }
        }
        if let Some(element) = element {
            if let Some((_, Attribute::Values(values))) =
                element.attributes.iter().find(|(a, _)| *a == attribute)
            {
                for value in values {
                    found.push(suggestion(
                        value,
                        SuggestionKind::Value,
                        format!("{attribute} on <{}>", element.tag),
                    ));
                }
            }
        }
        // In HTML the editor has them from `html-data.json`.
        if !html {
            for known in vocabulary.attributes.iter().filter(|a| a.name == attribute) {
                for value in &known.values {
                    found.push(suggestion(
                        value,
                        SuggestionKind::Value,
                        format!("{attribute} on any element"),
                    ));
                }
            }
        }
        return found;
    }

    // Outside HTML there is no HTML service, so the elements and their
    // attributes are completed here.
    if html {
        return Vec::new();
    }
    let writing_element = tag.before.len() >= 4
        && tag.before[1..4]
            .iter()
            .map(char::to_ascii_lowercase)
            .eq("lt-".chars())
        && tag.before[4..]
            .iter()
            .all(|c| c.is_ascii_alphanumeric() || *c == '-');
    if writing_element {
        return vocabulary
            .elements
            .iter()
            .map(|element| Suggestion {
                label: element.tag.clone(),
                kind: SuggestionKind::Element,
                detail: None,
                documentation: Some(element_documentation(element)),
                start,
                end,
            })
            .collect();
    }
    // Attribute names: the cursor is in the tag, outside quotes.
    if open_quote(&tag.before).is_some() {
        return Vec::new();
    }
    // The ones any element can have, once a name is begun: there are tags
    // enough where none of them is wanted.
    let begun = lossy(&text[start..offset.clamp(start, end)]);
    let global = vocabulary
        .attributes
        .iter()
        .filter(|a| begun.starts_with("data-") && a.name.starts_with(&begun))
        .map(|a| Suggestion {
            documentation: Some(a.description.clone()),
            ..suggestion(&a.name, SuggestionKind::Attribute, a.values.join(" | "))
        });
    let own = element.map_or(Vec::new(), |element| {
        element
            .attributes
            .iter()
            .map(|(name, attribute)| Suggestion {
                documentation: attribute_documentation(element, name),
                ..suggestion(name, SuggestionKind::Attribute, takes(attribute))
            })
            .collect()
    });
    own.into_iter().chain(global).collect()
}

/// What there is to say about the word at the UTF-16 index `offset`: an
/// `lt-` class in a class attribute, and, unless `html` says the editor has a
/// service of its own for them, as in [`complete`], an `<lt-…>` element by
/// its tags and an attribute of one.
pub fn hover(text: &[u16], offset: usize, html: bool, vocabulary: &Vocabulary) -> Option<Hover> {
    let (start, end) = word_at(text, offset);
    let word = lossy(&text[start..end]);
    let tag = tag_at(text, start)?;
    let said = |text| Hover { text, start, end };
    // Only in a class attribute: "use lt-button here" in running text is text.
    if class_value(&tag).is_some() {
        let class = vocabulary.classes.iter().find(|c| c.name == word)?;
        return Some(said(class_documentation(class)));
    }
    if html {
        return None;
    }
    let element = |name: &str| {
        let name = name.to_lowercase();
        vocabulary.elements.iter().find(|e| e.tag == name)
    };
    // The name of a tag, opening or closing.
    if matches!(tag.before[..], ['<'] | ['<', '/']) {
        return Some(said(element_documentation(element(&word)?)));
    }
    // The name of an attribute: in the tag, outside the values.
    if value_of(&tag).is_some() || open_quote(&tag.before).is_some() {
        return None;
    }
    let name = word.to_lowercase();
    if let Some(global) = vocabulary.attributes.iter().find(|a| a.name == name) {
        return Some(said(format!(
            "**`{name}`** · {}\n\n`{name}`: {}\n\n[Documentation]({})",
            global.description,
            global.values.join(" | "),
            global.link
        )));
    }
    let element = element(&element_of(&tag)?)?;
    let (_, attribute) = element.attributes.iter().find(|(a, _)| *a == name)?;
    let description =
        attribute_documentation(element, &name).map_or_else(String::new, |d| format!(" · {d}"));
    Some(said(format!(
        "**`{name}`** on `<{}>`{description}\n\n`{name}`: {}\n\n[Documentation]({})",
        element.tag,
        takes(attribute),
        element.link
    )))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::manifest;
    use crate::text::utf16;

    /// Two classes and one element, as small as a manifest gets.
    fn small() -> Vocabulary {
        manifest::from_json(
            r#"{"schemaVersion": 1, "version": "0", "elements": {
              "lt-x": {"description": "A box that opens.", "link": "https://example.test/x/", "attributes": {
                "open": {"type": "flag", "description": "The box is open."}, "placement": {"type": "values", "values": ["top", "bottom"]}, "label": {"type": "text"}}}},
              "classes": {
              "lt-box": {"title": "Box", "description": "Holds things.", "link": "https://example.test/box/", "attributes": {
                "data-variant": {"values": ["quiet", "loud"], "default": "plain"},
                "data-wide": {"flag": true}}},
              "lt-line": {"title": "Line", "description": "Divides.", "link": "https://example.test/line/", "attributes": {}}},
              "attributes": {"data-surface": {"description": "Fills.", "values": ["warm", "cold"], "link": "https://example.test/surface/"}}}"#,
        )
        .unwrap()
    }

    /// The suggestions where `|` stands in the markup.
    fn at(marked: &str, html: bool) -> Vec<Suggestion> {
        let offset = utf16(marked.split('|').next().unwrap()).len();
        complete(&utf16(&marked.replace('|', "")), offset, html, &small())
    }

    fn labels(found: &[Suggestion]) -> Vec<&str> {
        found.iter().map(|s| s.label.as_str()).collect()
    }

    #[test]
    fn the_classes_inside_a_class_attribute() {
        let found = at(r#"<div class="lt-|"></div>"#, true);
        assert_eq!(labels(&found), ["lt-box", "lt-line"]);
        let box_ = &found[0];
        assert_eq!(box_.kind, SuggestionKind::Class);
        assert_eq!(box_.detail.as_deref(), Some("Box"));
        assert_eq!(
            box_.documentation.as_deref(),
            Some("**Box** · Holds things.\n\n`data-variant`: quiet, loud (plain without the attribute)  \n`data-wide`: flag, takes effect by being present\n\n[Documentation](https://example.test/box/)")
        );
        assert_eq!(
            found[1].documentation.as_deref(),
            Some("**Line** · Divides.\n\n[Documentation](https://example.test/line/)")
        );
        // The word under the cursor is what the suggestion replaces.
        assert_eq!((box_.start, box_.end), (12, 15));
    }

    #[test]
    fn a_class_attribute_in_any_writing() {
        for markup in [
            "<div class='lt-|'>",
            "<div class=lt-|",
            r#"<div :class="lt-|">"#,
            r#"<div id="a" CLASS = "lt-line lt-|"#,
            "<div\n  class=\"|\"",
        ] {
            assert_eq!(labels(&at(markup, true)), ["lt-box", "lt-line"], "{markup}");
        }
    }

    #[test]
    fn a_bound_class_attribute_gives_the_classes_a_begun_name_begins() {
        // `:class` takes an expression, where a variable, an operator or a
        // key of an object stands as often as a class. A list of every
        // class at each of them is in the way, so a name has to be begun.
        for (markup, classes) in [
            (r#"<div :class="lt-b|">"#, &["lt-box"][..]),
            (r#"<div :class="['lt-l|"#, &["lt-line"]),
            (
                r#"<div :class="{ 'lt-box': on, 'lt-li|': off }">"#,
                &["lt-line"],
            ),
            // Only the prefix is a begun name, of every class.
            (r#"<div :class="lt-|">"#, &["lt-box", "lt-line"]),
            (r#"<div :class="l|">"#, &["lt-box", "lt-line"]),
            // What stands before the cursor decides, not the whole word.
            (r#"<div :class="lt-b|ine">"#, &["lt-box"]),
            (r#"<div :class="lt-box|">"#, &["lt-box"]),
            // Nothing begun, and a word that begins no class.
            (r#"<div :class="|">"#, &[]),
            (r#"<div :class="active ? |"#, &[]),
            (r#"<div :class="['|lt-box']">"#, &[]),
            (r#"<div :class="isAc|"#, &[]),
            (r#"<div :class="lt-boxes|">"#, &[]),
            (r#"<div :class="LT-B|">"#, &[]),
        ] {
            for html in [true, false] {
                assert_eq!(labels(&at(markup, html)), classes, "{markup}");
            }
        }
        // The whole word is what a suggestion replaces, as in `class`.
        let found = at(r#"<div :class="['lt-b|ine']">"#, true);
        assert_eq!((found[0].start, found[0].end), (15, 22));
        assert_eq!(found[0].kind, SuggestionKind::Class);
        assert_eq!(found[0].detail.as_deref(), Some("Box"));
    }

    #[test]
    fn the_attribute_the_cursor_is_in_decides_which_rule_holds() {
        // A tag may have both. In `class` every class is suggested, begun
        // or not, and in `:class` beside it only what the word begins.
        assert_eq!(
            labels(&at(r#"<div :class="on" class="lt-b|">"#, true)),
            ["lt-box", "lt-line"]
        );
        assert_eq!(
            labels(&at(r#"<div :class="on" class="|">"#, true)),
            ["lt-box", "lt-line"]
        );
        assert_eq!(
            labels(&at(r#"<div class="lt-line" :class="lt-b|">"#, true)),
            ["lt-box"]
        );
        assert!(at(r#"<div class="lt-line" :class="|">"#, true).is_empty());
    }

    #[test]
    fn nothing_outside_a_tag_or_after_it_closed() {
        for markup in [
            "lt-|",
            r#"<div class="lt-box">lt-|"#,
            r#"<p x-show="n > 0">class="|"#,
            r#"<div data-class="lt-|">"#,
        ] {
            assert!(at(markup, true).is_empty(), "{markup}");
        }
    }

    #[test]
    fn a_greater_than_inside_a_value_does_not_end_the_tag() {
        let found = at(r#"<div x-show="n > 0" class="|">"#, true);
        assert_eq!(labels(&found), ["lt-box", "lt-line"]);
    }

    fn with_details(found: &[Suggestion]) -> Vec<(&str, &str)> {
        found
            .iter()
            .map(|s| (s.label.as_str(), s.detail.as_deref().unwrap_or("")))
            .collect()
    }

    #[test]
    fn the_values_an_attribute_takes_from_a_class_on_the_tag() {
        let found = at(r#"<div class="lt-line lt-box" data-variant="|">"#, true);
        assert_eq!(
            with_details(&found),
            [
                ("quiet", "data-variant on Box"),
                ("loud", "data-variant on Box"),
                ("plain", "default: the same as no data-variant"),
            ]
        );
        assert!(found.iter().all(|s| s.kind == SuggestionKind::Value));
        assert!(found.iter().all(|s| s.documentation.is_none()));
    }

    #[test]
    fn the_class_may_stand_after_the_cursor_and_be_bound() {
        for markup in [
            r#"<div data-variant="qu|" class="lt-box">"#,
            r#"<div DATA-VARIANT='|' :class="lt-box">"#,
            r#"<div data-variant=| class=lt-box>"#,
        ] {
            assert_eq!(
                labels(&at(markup, true)),
                ["quiet", "loud", "plain"],
                "{markup}"
            );
        }
        // The written-out class wins over the bound one.
        let both = r#"<div :class="lt-box" class="lt-line" data-variant="|">"#;
        assert!(at(both, true).is_empty());
    }

    #[test]
    fn no_values_for_a_flag_or_an_attribute_no_class_on_the_tag_takes() {
        for markup in [
            r#"<div class="lt-box" data-wide="|">"#,
            r#"<div class="lt-line" data-variant="|">"#,
            r#"<div class="lt-box" data-size="|">"#,
            r#"<div data-variant="|">"#,
        ] {
            assert!(at(markup, true).is_empty(), "{markup}");
        }
    }

    #[test]
    fn the_values_of_an_element_outside_html() {
        let markup = r#"<lt-x placement="|">"#;
        assert_eq!(
            with_details(&at(markup, false)),
            [
                ("top", "placement on <lt-x>"),
                ("bottom", "placement on <lt-x>")
            ]
        );
        assert!(at(markup, true).is_empty());
        assert!(at(r#"<lt-x label="|">"#, false).is_empty());
        assert!(at(r#"<LT-X PLACEMENT="|">"#, false).len() == 2);
    }

    #[test]
    fn an_attribute_any_element_can_have_outside_html() {
        let values = r#"<p class="lt-box" data-surface="|">"#;
        assert_eq!(
            with_details(&at(values, false)),
            [
                ("warm", "data-surface on any element"),
                ("cold", "data-surface on any element")
            ]
        );
        for markup in ["<p data-|", "<p data-sur|face>", "<lt-x data-s|>"] {
            let found = at(markup, false);
            let name = found.last().unwrap();
            assert_eq!(name.label, "data-surface", "{markup}");
            assert_eq!(name.detail.as_deref(), Some("warm | cold"), "{markup}");
            assert_eq!(name.documentation.as_deref(), Some("Fills."), "{markup}");
        }
        // In HTML the editor's own service has both, from html-data.json.
        assert!(at(values, true).is_empty());
        assert!(at("<p data-|", true).is_empty());
        // Nobody who has begun nothing, or something else, asked for it.
        assert!(at("<p |", false).is_empty());
        assert!(at("<p data-t|", false).is_empty());
    }

    #[test]
    fn the_elements_outside_html_once_their_prefix_is_written() {
        let found = at("<section><lt-|", false);
        assert_eq!(labels(&found), ["lt-x"]);
        assert_eq!(found[0].kind, SuggestionKind::Element);
        assert_eq!(found[0].detail, None);
        assert_eq!(
            found[0].documentation.as_deref(),
            Some("**`<lt-x>`** · A box that opens.\n\n[Documentation](https://example.test/x/)")
        );
        assert_eq!(labels(&at("<LT-x|", false)), ["lt-x"]);
        // In HTML the editor's own service completes them, from html-data.json.
        assert!(at("<lt-|", true).is_empty());
        assert!(at("<l|", false).is_empty());
        assert!(at("<div lt-|", false).is_empty());
    }

    #[test]
    fn the_attributes_of_an_element_outside_html() {
        for markup in [
            "<lt-x |",
            r#"<lt-x open placement="top" la|"#,
            "<lt-x\n  |>",
        ] {
            let found = at(markup, false);
            assert_eq!(
                with_details(&found),
                [
                    ("open", "flag"),
                    ("placement", "top | bottom"),
                    ("label", "text")
                ],
                "{markup}"
            );
            assert!(found.iter().all(|s| s.kind == SuggestionKind::Attribute));
            assert_eq!(found[0].documentation.as_deref(), Some("The box is open."));
            // The manifest says nothing about this one.
            assert_eq!(found[1].documentation, None);
        }
        assert!(at("<lt-x |", true).is_empty());
        assert!(at("<lt-unknown |", false).is_empty());
        assert!(at("<div |", false).is_empty());
        // The name is not finished, so it is an element still being written.
        assert_eq!(labels(&at("<lt-x|", false)), ["lt-x"]);
    }

    fn hover_at(marked: &str) -> Option<Hover> {
        let offset = utf16(marked.split('|').next().unwrap()).len();
        hover(&utf16(&marked.replace('|', "")), offset, false, &small())
    }

    #[test]
    fn an_element_and_its_attributes_say_what_they_are_outside_html() {
        let element =
            "**`<lt-x>`** · A box that opens.\n\n[Documentation](https://example.test/x/)";
        for (markup, start) in [("<p></p><l|t-x>", 8), ("<lt-x></lt-x|>", 8), ("<LT-X|>", 1)] {
            let found = hover_at(markup).expect(markup);
            assert_eq!(
                (found.text.as_str(), found.start, found.end),
                (element, start, start + 4)
            );
        }
        let found = hover_at(r#"<lt-x placement="top" op|en>"#).unwrap();
        assert_eq!(
            found.text,
            "**`open`** on `<lt-x>` · The box is open.\n\n`open`: flag\n\n[Documentation](https://example.test/x/)"
        );
        assert_eq!((found.start, found.end), (22, 26));
        assert_eq!(
            hover_at("<lt-x\n  |placement>").unwrap().text,
            "**`placement`** on `<lt-x>`\n\n`placement`: top | bottom\n\n[Documentation](https://example.test/x/)"
        );
        // Where the editor says it itself, the core leaves them out, and
        // still says what a class is.
        let in_html = |text: &str, offset| hover(&utf16(text), offset, true, &small());
        assert!(in_html("<lt-x open>", 3).is_none());
        assert!(in_html("<lt-x open>", 8).is_none());
        assert!(in_html(r#"<lt-x class="lt-box">"#, 15).is_some());
    }

    #[test]
    fn a_class_in_a_class_attribute_says_what_it_is() {
        let found = hover_at(r#"<div class="lt-line lt-b|ox">"#).unwrap();
        assert_eq!(
            found.text,
            "**Box** · Holds things.\n\n`data-variant`: quiet, loud (plain without the attribute)  \n`data-wide`: flag, takes effect by being present\n\n[Documentation](https://example.test/box/)"
        );
        assert_eq!((found.start, found.end), (20, 26));
        // At either end of the word too.
        assert!(hover_at(r#"<div class="|lt-box">"#).is_some());
        assert!(hover_at(r#"<div class="lt-box|">"#).is_some());
    }

    #[test]
    fn nothing_is_said_about_other_words() {
        for markup in [
            // "Use lt-box here" in running text is text.
            "<p>Use lt-b|ox here</p>",
            r#"<div title="lt-b|ox">"#,
            r#"<div class="lt-unk|nown">"#,
            r#"<div cl|ass="lt-box">"#,
            // An element and an attribute only where they are one.
            "<p>Use lt-|x here</p>",
            r#"<lt-x label="op|en">"#,
            "<lt-x label=op|en>",
            "<div op|en>",
            "<lt-x un|known>",
            "<lt-y|>",
        ] {
            assert!(hover_at(markup).is_none(), "{markup}");
        }
    }

    #[test]
    fn a_class_the_manifest_does_not_describe_is_said_by_its_title_alone() {
        let vocabulary = manifest::from_json(
            r#"{"schemaVersion": 1, "version": "0", "elements": {}, "classes": {
              "app-box": {"title": "Box", "link": "https://example.test/box/", "attributes": {}}}}"#,
        )
        .unwrap();
        let found = hover(&utf16(r#"<div class="app-box">"#), 14, false, &vocabulary).unwrap();
        assert_eq!(
            found.text,
            "**Box**\n\n[Documentation](https://example.test/box/)"
        );
    }
}
