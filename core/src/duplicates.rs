//! `duplicate-attribute`: an attribute that is on the element already.
//!
//! The HTML standard calls it a parse error, and the browser keeps the first
//! and drops the rest (documented: 13.2.5.33, "duplicate-attribute"). A second
//! `class` is how it happens: the classes in it are gone, and nothing says so.
//! Only an attribute with another value than the first is reported.
//!
//! In Astro the second one does not show in the source: a spread is written
//! beside the attributes (tried in 7.4.7), so `{...lt.list()}` and `class`
//! give two. A spread of a call to a builder function is known to have a
//! class; what any other spread has, the source does not say. In JSX, Svelte
//! and Vue a spread and an attribute become one.

use crate::diagnose::ReadAttribute;
use crate::references::Node;
use crate::text::*;
use crate::types::*;

const LINK: &str = "https://lo-tek.sobernetics.no/markup-and-behaviour/";
const ASTRO_LINK: &str = "https://lo-tek.sobernetics.no/frameworks/#a-class-of-your-own-in-astro";

/// Whether the template decides which of the attributes are written, as in
/// `{{if .Wide}} class="a" {{else}} class="b" {{end}}`: there is syntax from
/// a template language among them. In Blade and Razor that is a name with
/// `@` and no value, where `@click="…"` in Vue has one.
fn decided_by_template(attributes: &[ReadAttribute]) -> bool {
    attributes.iter().any(|a| match a.name.first() {
        // `{{if .Wide}}`, `{% if wide %}` and `{#if wide}`, but not the
        // `{...props}` or `{id}` of Astro and Svelte.
        Some(&c) if c == b'{' as u16 => ["{{", "{%", "{#"].iter().any(|m| starts_at(&a.name, 0, m)),
        Some(&c) if c == b'@' as u16 && a.value.is_none() => true,
        _ => a
            .name
            .iter()
            .any(|&c| c < 0x80 && b"%$?<(,|".contains(&(c as u8))),
    })
}

/// The builder function a spread calls, as `lt.list` in `{...lt.list()}`.
/// Not `{...lt.dialog(…).header}`, which is a part of the answer. Read from
/// the source, since the name of an attribute is in lower case.
fn builder(source: &[u16], a: &ReadAttribute) -> Option<String> {
    let written = lossy(&source[a.start..a.end]);
    let call = written
        .strip_prefix('{')?
        .strip_suffix('}')?
        .trim()
        .strip_prefix("...")?
        .trim();
    let (function, arguments) = call.split_once('(')?;
    let plain = function
        .strip_prefix("lt.")?
        .chars()
        .all(|c| c.is_ascii_alphanumeric());
    // The parenthesis after the name closes last, and nothing comes after it.
    let mut depth = 1;
    for (i, c) in arguments.char_indices() {
        match c {
            '(' => depth += 1,
            ')' => depth -= 1,
            _ => {}
        }
        if depth == 0 {
            return (plain && i + 1 == arguments.len()).then(|| function.to_string());
        }
    }
    None
}

pub(crate) fn check_duplicates(source: &[u16], nodes: &[Node], reading: Reading) -> Vec<Finding> {
    let mut out = Vec::new();
    // React takes the last of two, and TypeScript stops at them.
    if reading == Reading::Jsx {
        return out;
    }
    for node in nodes {
        // A copy the browser makes has the attributes of the one written,
        // which is read already.
        if node.copy_of.is_some()
            || is_component(&node.name)
            || decided_by_template(&node.attributes)
        {
            continue;
        }
        let mut finding = |a: &ReadAttribute, link: &str, message: String| {
            out.push(Finding {
                start: a.start,
                end: a.value_end,
                severity: Severity::Error,
                link: link.into(),
                message,
                fix: None,
                rule: "duplicate-attribute",
            });
        };
        let tag = &node.name;
        // What gives the element its class in Astro, which makes one of
        // `class` and `class:list`, and not of either and a spread.
        let mut given: Option<String> = None;
        for (i, a) in node.attributes.iter().enumerate() {
            let name = lossy(&a.name);
            // Svelte calls every handler of an event, and every action.
            if reading == Reading::Svelte && (name.starts_with("on:") || name.starts_with("use:")) {
                continue;
            }
            // Only where both have a value: `<T extends A | B | C>` in a
            // script reads like a tag too. With the same value nothing is
            // lost, as when a template writes the `type="button"` a set from
            // a builder function has.
            if a.value.is_some()
                && node.attributes[..i]
                    .iter()
                    .find(|b| b.name == a.name)
                    .is_some_and(|b| b.value.is_some() && b.value != a.value)
            {
                finding(a, LINK, format!("{name} is on <{tag}> twice, which HTML does not allow: the browser keeps the first, and this one does nothing. Write one, with everything in it."));
                continue;
            }
            if reading != Reading::Astro {
                continue;
            }
            let function = builder(source, a);
            let this = match &function {
                Some(function) => format!("{function}()"),
                None if name == "class" || name == "class:list" => name,
                None => continue,
            };
            match &given {
                Some(first) if function.is_some() || first.ends_with("()") => {
                    finding(a, ASTRO_LINK, format!("Both {first} and {this} give <{tag}> a class. Astro writes two class attributes, and the browser keeps only the first. Spread one set with both classes in it: {{...{{ ...set, class: `${{set.class}} mine` }}}}."));
                }
                Some(_) => {}
                None => given = Some(this),
            }
        }
    }
    out
}
