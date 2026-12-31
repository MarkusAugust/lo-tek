//! `without-name`: an element a screen reader must be given a name for, and
//! is not.
//!
//! Which elements must have a name is not decided here. WAI-ARIA decides it
//! by role ("Accessible Name Required", in the role table in
//! `accessibility.rs`), and LO-TEK where its components demand more, or give
//! the name themselves (`name` on an element or a part in the manifest). The
//! name is computed by the same model `check-accessibility-tree.ts` compares
//! with the browsers, here on the markup as it is written
//! ([`Markup`](crate::accessibility::Markup)). The rule reports only a name
//! the markup certainly does not give: where a binding, a template or another
//! part of the page could give one, the model says it cannot tell, and the
//! rule says nothing.
//!
//! The rule looks at LO-TEK's own: an element or a class from the manifest,
//! and what is inside a component. It also looks at every `<button>` and
//! `<a href>`, with or without LO-TEK's classes: a button with only an icon is
//! the commonest way to lose a name.

use std::collections::HashSet;

use crate::accessibility::{name_required, Markup, MarkupNames, Name};
use crate::parts::{host_content, is_any_part, matches, parse, templated_host, Template};
use crate::references::{class_names, has_class, value, Node, HOW};
use crate::text::*;
use crate::types::*;

const ICON_LINK: &str = "https://lo-tek.sobernetics.no/components/icon/";

/// Elements whose content is never what names them, so one that is empty
/// is not waiting to be filled: its name must be there now. A text area's
/// content is its value, and a select's its options.
const NEVER_FILLED: &[&str] = &["progress", "textarea", "select"];

/// The roles of the fields: their name is a label.
const FIELDS: &[&str] = &[
    "checkbox",
    "combobox",
    "listbox",
    "radio",
    "searchbox",
    "slider",
    "spinbutton",
    "switch",
    "textbox",
];

/// `source` is the text as `without_hidden` gives it, and on a whole page
/// `original` the text it was made from: the names are computed from that,
/// as the browser reads it, with a text area's text and the attribute values
/// that `page_source` blanks.
pub(crate) fn check_names(
    source: &[u16],
    original: Option<&[u16]>,
    vocabulary: &Vocabulary,
    nodes: &[Node],
    reading: Reading,
) -> Vec<Finding> {
    let mut attributes: Vec<String> = vocabulary
        .elements
        .iter()
        .flat_map(|e| e.attributes.iter().map(|(n, _)| n.clone()))
        .chain(
            vocabulary
                .classes
                .iter()
                .flat_map(|c| c.attributes.iter().map(|(n, _)| n.clone())),
        )
        .collect();
    attributes.sort();
    attributes.dedup();
    let names = MarkupNames::new(
        original.unwrap_or(source),
        original.unwrap_or(source),
        Markup {
            reading,
            elements: vocabulary.elements.iter().map(|e| e.tag.clone()).collect(),
            attributes,
        },
    );
    let index = |n: usize| names.at(nodes[n].name_start);
    let mut out = Vec::new();
    // The elements LO-TEK's own demands cover, so WAI-ARIA's do not report
    // them a second time.
    let mut done: HashSet<usize> = HashSet::new();
    // Where another file or an expression puts markup in a host, and the
    // hosts where it can be a part, for WAI-ARIA's rule below.
    let mut fills: Vec<(usize, crate::parts::Within)> = Vec::new();
    let mut giving: HashSet<usize> = HashSet::new();
    // The parts another file takes the place of, as a tab panel with
    // `th:replace`: what is written there is a placeholder, and not judged.
    let mut placeholders: Vec<(usize, usize)> = Vec::new();
    let placeholder = |placeholders: &[(usize, usize)], n: usize| {
        placeholders.iter().any(|&(a, b)| a <= n && n <= b)
    };

    let kinds = vocabulary
        .elements
        .iter()
        .map(|e| Kind {
            name: &e.tag,
            element: true,
            link: &e.link,
            parts: &e.parts,
            named: e.named.as_ref(),
        })
        .chain(vocabulary.classes.iter().map(|c| Kind {
            name: &c.name,
            element: false,
            link: &c.link,
            parts: &c.parts,
            named: c.named.as_ref(),
        }));
    for kind in kinds {
        let duties: Vec<(Option<usize>, &Named)> = kind
            .named
            .map(|n| (None, n))
            .into_iter()
            .chain(
                kind.parts
                    .iter()
                    .enumerate()
                    .filter_map(|(k, p)| p.named.as_ref().map(|n| (Some(k), n))),
            )
            .collect();
        if duties.is_empty() || !contains_ci(source, kind.name) {
            continue;
        }
        let is_host = |n: &Node| {
            if kind.element {
                n.name == kind.name
            } else {
                has_class(n, |c| equals(c, kind.name))
            }
        };
        let parsed: Vec<_> = kind.parts.iter().map(|p| parse(&p.selector)).collect();
        for h in (0..nodes.len()).filter(|&h| is_host(&nodes[h])) {
            let own = host_content(source, nodes, h, &is_host);
            let mut template = Template::default();
            if let Some((own, range)) = &own {
                template = templated_host(
                    source,
                    nodes,
                    own,
                    range,
                    &is_any_part(nodes, h, &parsed),
                    reading.page(),
                );
                // The template decides the element itself: no rule judges
                // it, WAI-ARIA's below neither. A condition or a loop only
                // decides whether what it holds is there.
                if template.decides {
                    done.insert(h);
                    done.extend(own.iter().copied());
                    continue;
                }
                fills.extend(template.fills.iter().copied());
                placeholders.extend(template.placeholders.iter().copied());
                if template.can_give_a_part() {
                    giving.insert(h);
                }
            }
            let own = own.map(|(own, _)| own).unwrap_or_default();
            let part = |k: usize| -> Vec<usize> {
                match &parsed[k] {
                    Some(list) => own
                        .iter()
                        .copied()
                        .filter(|&n| matches(nodes, n, h, list))
                        .collect(),
                    None => Vec::new(),
                }
            };
            for (k, named) in &duties {
                let targets = match k {
                    None => vec![h],
                    Some(k) => part(*k),
                };
                for n in targets {
                    let Some(i) = index(n) else { continue };
                    done.insert(n);
                    if named.component {
                        continue;
                    }
                    if names.aria_hidden(i) || names.name(i) != Name::Missing {
                        continue;
                    }
                    if named_elsewhere(&template, nodes, n, names.role(i).unwrap_or("generic"))
                        || template.is_placeholder(n)
                    {
                        continue;
                    }
                    // The class on a plain <div>, as `lt-toggle-group` round
                    // the options in a <fieldset>: the fieldset is the group,
                    // and WAI-ARIA allows no name on a generic element.
                    if k.is_none() && !kind.element && names.role(i) == Ok("generic") {
                        continue;
                    }
                    // Empty: the content comes later, like an error summary
                    // the server fills when the form fails.
                    if names.empty(i) && !NEVER_FILLED.contains(&nodes[n].name.as_str()) {
                        continue;
                    }
                    let from = named
                        .after
                        .as_ref()
                        .and_then(|from| kind.parts.iter().position(|p| &p.name == from));
                    if let Some(f) = from {
                        // The part names it when it has a name, or is empty
                        // and filled later.
                        let gives = part(f).into_iter().next().is_some_and(|s| {
                            let id = value(&nodes[s], "id")
                                .and_then(|a| a.non_empty_value())
                                .is_some();
                            index(s).is_some_and(|j| names.referenced(j) != Name::Missing)
                                && (!named.id || id)
                        });
                        // So can what another file puts in the host, but not
                        // in a button, a link, a label or a paragraph, where
                        // it is an icon or a text and no heading.
                        let in_text =
                            |m: &Node| matches!(m.name.as_str(), "button" | "a" | "label" | "p");
                        let filled = !reading.page()
                            && (template.can_give_a_heading()
                                || own.iter().any(|&o| {
                                    is_filled_elsewhere(&nodes[o].name)
                                        && !within(nodes, o, in_text)
                                }));
                        if gives || filled {
                            continue;
                        }
                    }
                    let role = names.role(i).unwrap_or("generic");
                    out.push(finding(
                        source,
                        icon_inside(nodes, n),
                        &nodes[n],
                        role,
                        Some((&kind, *k, from)),
                        named,
                        kind.link,
                        names.labelled(i),
                    ));
                }
            }
        }
    }

    let hosts: Vec<&str> = vocabulary.elements.iter().map(|e| e.tag.as_str()).collect();
    fills.sort_unstable();
    for (n, node) in nodes.iter().enumerate() {
        // A copy the browser makes of a link or a formatting element closed
        // in the wrong place holds what comes after it, and is not where its
        // tag is: `<p><a href="/t">Terms</p><input>` copies the link around
        // the field. The link written is read, and `duplicate-id` tells of
        // the copy when it has an id.
        if done.contains(&n) || node.copy_of.is_some() {
            continue;
        }
        let class = own_class(vocabulary, node);
        let ours = has_class(node, |c| starts_at(c, 0, "lt-"))
            || hosts.contains(&node.name.as_str())
            || within(nodes, n, |m| hosts.contains(&m.name.as_str()))
            || node.name == "button"
            || (node.name == "a" && value(node, "href").is_some());
        if !ours {
            continue;
        }
        // In a piece of a page, the <lt-dialog> that names it after its heading
        // can be in another piece.
        if !reading.page()
            && node.name == "dialog"
            && nodes
                .iter()
                .enumerate()
                .any(|(h, m)| is_heading(&m.name) && within(nodes, h, |m| std::ptr::eq(m, node)))
        {
            continue;
        }
        let Some(i) = index(n) else { continue };
        if names.aria_hidden(i) {
            continue;
        }
        let Ok(role) = names.role(i) else { continue };
        if !name_required(role) {
            continue;
        }
        // Empty: filled later, by the server or a script, as a dialog or a
        // region a patch fills, whose name may come with the content. Not
        // an element that never has content to fill: a <progress> has only
        // fallback content, which is not rendered and never names it.
        // (<meter> is the same, but the core maps no role to the element
        // yet, so it never gets here.)
        if names.empty(i) && !NEVER_FILLED.contains(&node.name.as_str()) {
            continue;
        }
        if names.name(i) != Name::Missing {
            continue;
        }
        // The host the node is in: the nearest one, as the parts are.
        let host = std::iter::successors(Some(n), |&m| nodes[m].parent)
            .find(|&m| hosts.contains(&nodes[m].name.as_str()));
        let within = &fills[fills.partition_point(|&(at, _)| at <= node.end)..];
        let template = Template {
            decides: false,
            replaced: Vec::new(),
            placeholders: Vec::new(),
            regions: Vec::new(),
            fills: within
                .iter()
                .take_while(|&&(at, _)| at < node.close)
                .copied()
                .collect(),
        };
        if placeholder(&placeholders, n) {
            continue;
        }
        if named_elsewhere(&template, nodes, n, role)
            || (host.is_some_and(|h| giving.contains(&h)) && labelable(node, role))
        {
            continue;
        }
        let link = class
            .map(|c| c.link.clone())
            .or_else(|| {
                nearest_host(nodes, n, &hosts)
                    .and_then(|t| vocabulary.elements.iter().find(|e| e.tag == t))
                    .map(|e| e.link.clone())
            })
            .unwrap_or_else(|| ICON_LINK.to_string());
        out.push(finding(
            source,
            icon_inside(nodes, n),
            node,
            role,
            None,
            &Named {
                after: None,
                id: false,
                component: false,
            },
            &link,
            names.labelled(i),
        ));
    }
    out
}

/// The roles named by their content, in WAI-ARIA's table.
const BY_CONTENT: &[&str] = &[
    "button",
    "cell",
    "checkbox",
    "columnheader",
    "gridcell",
    "heading",
    "link",
    "menuitem",
    "menuitemcheckbox",
    "menuitemradio",
    "option",
    "radio",
    "row",
    "rowheader",
    "switch",
    "tab",
    "tooltip",
    "treeitem",
];

/// Whether what the template puts in a host can give the node its name:
/// markup in it, where the node is named by its content or what comes is
/// not in a text, or, for a field, a label anywhere a part can stand. An
/// include in a tab panel cannot name the tab list beside it (blind tester,
/// 2026-12-18).
fn named_elsewhere(template: &Template, nodes: &[Node], n: usize, role: &str) -> bool {
    let node = &nodes[n];
    template.fills_in(node, BY_CONTENT.contains(&role))
        || (labelable(node, role) && template.can_give_a_part())
        || labelled_by(nodes, n)
            .iter()
            .any(|&m| template.fills_in(&nodes[m], true))
}

/// The elements the node's `aria-labelledby` points at, by the id written.
fn labelled_by(nodes: &[Node], n: usize) -> Vec<usize> {
    let Some(ids) = value(&nodes[n], "aria-labelledby").and_then(|a| a.value.as_deref()) else {
        return Vec::new();
    };
    let ids: Vec<&[u16]> = words(ids).into_iter().map(|(_, w)| w).collect();
    (0..nodes.len())
        .filter(|&m| {
            value(&nodes[m], "id")
                .and_then(|a| a.value.as_deref())
                .is_some_and(|id| ids.contains(&id))
        })
        .collect()
}

/// Whether a `<label>` can name the node.
fn labelable(node: &Node, role: &str) -> bool {
    FIELDS.contains(&role) || matches!(node.name.as_str(), "input" | "select" | "textarea")
}

fn is_heading(name: &str) -> bool {
    matches!(name, "h1" | "h2" | "h3" | "h4" | "h5" | "h6")
}

/// An element or a class from the manifest, as a host of parts.
struct Kind<'a> {
    name: &'a str,
    element: bool,
    link: &'a str,
    parts: &'a [Part],
    named: Option<&'a Named>,
}

/// The node itself or an ancestor that meets the condition, not counting the node.
fn within(nodes: &[Node], n: usize, test: impl Fn(&Node) -> bool) -> bool {
    let mut p = nodes[n].parent;
    while let Some(i) = p {
        if test(&nodes[i]) {
            return true;
        }
        p = nodes[i].parent;
    }
    false
}

fn nearest_host<'a>(nodes: &'a [Node], n: usize, hosts: &[&str]) -> Option<&'a str> {
    let mut p = Some(n);
    while let Some(i) = p {
        if hosts.contains(&nodes[i].name.as_str()) {
            return Some(&nodes[i].name);
        }
        p = nodes[i].parent;
    }
    None
}

/// The first of LO-TEK's classes on the node.
fn own_class<'a>(vocabulary: &'a Vocabulary, node: &Node) -> Option<&'a Class> {
    let classes = value(node, "class").and_then(|a| a.value.as_deref())?;
    class_names(classes)
        .iter()
        .find_map(|(_, _, c)| vocabulary.classes.iter().find(|k| equals(c, &k.name)))
}

/// What goes after an inserted label: the line break and the space before
/// the tag, when the tag starts its line, and nothing when it does not.
fn indent_before(source: &[u16], at: usize) -> String {
    let line = (0..at)
        .rev()
        .find(|&k| source[k] == b'\n' as u16 || source[k] == b'\r' as u16);
    match line {
        Some(line) if source[line + 1..at].iter().all(|&c| is_space(c)) => lossy(&source[line..at]),
        _ => String::new(),
    }
}

/// Whether there is an icon in the node: an `<svg>`, an `<img>` or `lt-icon`.
fn icon_inside(nodes: &[Node], n: usize) -> bool {
    // The nodes in it are those after it up to its last: looked up through
    // the parents of each, a dialog nested a thousand deep took the cube.
    (n + 1..=nodes[n].last).any(|m| {
        matches!(nodes[m].name.as_str(), "svg" | "img")
            || has_class(&nodes[m], |c| equals(c, "lt-icon"))
    })
}

#[allow(clippy::too_many_arguments)]
fn finding(
    source: &[u16],
    has_icon: bool,
    node: &Node,
    role: &str,
    part: Option<(&Kind, Option<usize>, Option<usize>)>,
    named: &Named,
    link: &str,
    labelled: bool,
) -> Finding {
    let tag = node.name.as_str();
    let aria_label = |text: &str| {
        Some(Fix::one(
            "Give it a name with aria-label".into(),
            node.name_end,
            node.name_end,
            format!(" aria-label=\"{text}\""),
            true,
        ))
    };
    // A file field is a button in the tree (HTML-AAM 3.5.64), but a void
    // <input> with nothing inside to name it: its advice is a field's.
    let file = tag == "input"
        && value(node, "type")
            .and_then(|a| a.non_empty_value())
            .is_some_and(|t| lossy(t).trim().eq_ignore_ascii_case("file"));
    let field = (FIELDS.contains(&role) || file) && matches!(tag, "input" | "select" | "textarea");
    let label_for = |id: &str| {
        let start = node.name_start - 1;
        let indent = indent_before(source, start);
        Fix::one(
            "Add a label".into(),
            start,
            start,
            format!("<label for=\"{id}\">Label</label>{indent}"),
            true,
        )
    };
    let icon = has_icon;
    let (message, fix) = if let (Some((kind, k, from)), false) = (part, field) {
        let host = if kind.element {
            format!("<{}>", kind.name)
        } else {
            format!("<{tag}> with {}", kind.name)
        };
        let from = from.map(|f| kind.parts[f].name.as_str());
        match k {
            None if role == "group" => (
                format!(
                    "{host} is a group without a name: no <legend>, and no aria-label or aria-labelledby. A screen reader reads the options without saying what they choose between. Give it a <legend>; it can be hidden with lt-sr-only."
                ),
                None,
            ),
            Some(k) if kind.name == "lt-tabs" && kind.parts[k].name == "list" => (
                format!(
                    "{host} has a tab list without a name. Write aria-label on .lt-tabs__list, like aria-label=\"Case sections\", or aria-labelledby pointing at a heading. Without a name the screen reader only says \"tab list\"."
                ),
                Some(Fix::one(
                    "Give the tab list a name with aria-label".into(),
                    node.name_end,
                    node.name_end,
                    " aria-label=\"Case sections\"".into(),
                    true,
                )),
            ),
            None if named.id => (
                format!(
                    "{host} has no name: no aria-label or aria-labelledby, and no {} with an id for the component to point aria-labelledby at. It takes focus as an alert a screen reader cannot name. Give the heading an id and the box aria-labelledby pointing at it, as lt.errorSummary({{ id }}) does.",
                    from.unwrap_or("heading")
                ),
                None,
            ),
            _ => (
                format!(
                    "<{tag}> in {host} has no name: no aria-labelledby, no aria-label{}. A screen reader announces it as \"{role}\" without saying what it is about. {}",
                    from.map_or(String::new(), |f| format!(
                        ", and no {f} with text for the component to name it after"
                    )),
                    if let Some(f) = from {
                        format!("Give it a {f}, or aria-label.")
                    } else {
                        "Give it aria-label, or aria-labelledby pointing at a heading.".to_string()
                    }
                ),
                aria_label("Describe it"),
            ),
        }
    } else if field && labelled {
        (
            format!(
                "<{tag}> has a <label> that gives it no name: the label is empty, or its text is hidden from a screen reader, which announces the field without a name. Write what the field is for in the label, as <label for=\"email\">Email</label>. In JSX, Vue, Svelte and Astro a <label … /> with a slash is closed, and empty."
            ),
            None,
        )
    } else if field {
        let id = value(node, "id").and_then(|a| a.non_empty_value());
        (
            format!(
                "<{tag}> has no label: no <label for> pointing at it, no <label> around it, and no aria-label or aria-labelledby. A screen reader announces the field without a name. {HOW}"
            ),
            id.map(|id| label_for(&lossy(id))),
        )
    } else if tag == "progress" {
        let id = value(node, "id").and_then(|a| a.non_empty_value());
        (
            format!(
                "<{tag}> has no name: no <label for> pointing at it, no <label> around it, and no aria-label, aria-labelledby or title. A screen reader reads how far it has got without saying what it is about. Give it aria-label, or an id and a <label for> pointing at it."
            ),
            match id {
                Some(id) => Some(label_for(&lossy(id))),
                None => aria_label("Describe it"),
            },
        )
    } else if matches!(role, "button" | "link") && icon {
        (
            format!(
                "<{tag}> has only an icon in it and no name: no text, and no aria-label, aria-labelledby or title. A screen reader announces it as \"{role}\" without saying what it does. Give it an aria-label, or a text in an element with the class lt-sr-only."
            ),
            aria_label("Describe the action"),
        )
    } else if matches!(role, "button" | "link") {
        (
            format!(
                "<{tag}> has no name: no text, and no aria-label, aria-labelledby or title. A screen reader announces it as \"{role}\" without saying what it does. Give it an aria-label, or a text in an element with the class lt-sr-only next to the icon."
            ),
            aria_label("Describe the action"),
        )
    } else if role == "table" {
        (
            format!(
                "<{tag}> has no name: no <caption>, aria-label or aria-labelledby. A screen reader announces it as \"table\" without saying what is in it. Give it a <caption>."
            ),
            None,
        )
    } else if role == "img" {
        (
            format!(
                "<{tag}> has no text alternative. A screen reader announces it as \"image\", or reads the file name. Give it alt, or alt=\"\" when it is only decoration."
            ),
            None,
        )
    } else {
        (
            format!(
                "<{tag}> is a {role} without a name: no aria-label or aria-labelledby{}. A screen reader announces it as \"{role}\" without saying what it is. Give it aria-label, or aria-labelledby pointing at a heading.",
                if MarkupNames::from_content(role) {
                    ", and no text"
                } else {
                    ""
                }
            ),
            aria_label("Describe it"),
        )
    };
    Finding {
        start: node.name_start,
        end: node.name_end,
        severity: Severity::Error,
        link: link.to_string(),
        message,
        fix,
        rule: "without-name",
    }
}

#[cfg(test)]
mod tests {
    use crate::text::utf16;
    use crate::{diagnose_markup, diagnose_page, manifest};

    fn rules(found: Vec<crate::types::Finding>) -> Vec<String> {
        found
            .into_iter()
            .filter(|f| f.rule == "without-name")
            .map(|f| f.message)
            .collect()
    }

    fn markup(html: &str) -> Vec<String> {
        rules(diagnose_markup(&utf16(html), &manifest::for_tests()))
    }

    fn page(html: &str) -> Vec<String> {
        rules(diagnose_page(&utf16(html), &manifest::for_tests()))
    }

    /// The pages among `cases` that give `without-name` where they should
    /// not, or none where they should.
    fn wrong(cases: &[(&str, bool)], read: fn(&str) -> Vec<String>) -> Vec<String> {
        cases
            .iter()
            .filter(|(html, reported)| read(html).is_empty() == *reported)
            .map(|(html, reported)| {
                format!("{html}: expected reported={reported}, got {:?}", read(html))
            })
            .collect()
    }

    /// A `data-*` attribute can be a library's key for a text it writes, as
    /// `data-i18n`, but only into an element with nothing in it (the
    /// owner's rule, 2026-12-29): beside an icon it says nothing, as
    /// Bootstrap's `data-bs-toggle`.
    #[test]
    fn a_data_attribute_gives_no_name_to_an_element_with_content() {
        let svg = r#"<svg class="lt-icon" aria-hidden="true"><path d="M0 0"/></svg>"#;
        let cases = [
            (
                format!(r#"<button data-bs-toggle="dropdown">{svg}</button>"#),
                true,
            ),
            (
                format!(r#"<a href="/x" data-turbo="false">{svg}</a>"#),
                true,
            ),
            (
                format!(r#"<button data-i18n="[aria-label]slett">{svg}</button>"#),
                true,
            ),
            (
                format!(r#"<button><span data-i18n="slett"> </span>{svg}</button>"#),
                true,
            ),
            (r#"<button data-i18n="save"></button>"#.to_string(), false),
            (
                format!(r#"<button>{svg}<span data-i18n="slett"></span></button>"#),
                false,
            ),
            (
                format!(r#"<button><span data-text="$name"></span>{svg}</button>"#),
                false,
            ),
        ];
        let cases: Vec<(&str, bool)> = cases.iter().map(|(h, r)| (h.as_str(), *r)).collect();
        let wrong = [wrong(&cases, markup), wrong(&cases, page)].concat();
        assert!(wrong.is_empty(), "\n{}", wrong.join("\n"));
    }

    /// A value from the template in a `data-*` attribute follows the same
    /// rule, and a `<dialog>` has no exception (the owner, 2026-12-29): it
    /// silences only an element with nothing in it.
    #[test]
    fn a_template_value_in_a_data_attribute_is_any_data_attribute() {
        let svg = r#"<svg class="lt-icon" aria-hidden="true"><path d="M0 0"/></svg>"#;
        let dialog = |attribute: &str, content: &str| {
            format!(
                r#"<lt-dialog><dialog class="lt-dialog" id="c" {attribute}>{content}</dialog></lt-dialog>"#
            )
        };
        let body = r#"<div class="lt-dialog__body"><p>Cancel?</p></div>"#;
        let cases = [
            (format!(r#"<button data-x="${{o}}">{svg}</button>"#), true),
            (
                format!(r#"<button data-x="{{{{ .O }}}}">{svg}</button>"#),
                true,
            ),
            (dialog(r#"data-x="${o}""#, body), true),
            (dialog(r#"data-x="{{ .O }}""#, body), true),
            (r#"<button data-x="${o}"></button>"#.to_string(), false),
            (dialog(r#"data-x="${o}""#, ""), false),
        ];
        let cases: Vec<(&str, bool)> = cases.iter().map(|(h, r)| (h.as_str(), *r)).collect();
        let wrong = wrong(&cases, markup);
        assert!(wrong.is_empty(), "\n{}", wrong.join("\n"));
    }

    /// The names are computed from the page as written, not with a value
    /// that holds a `<` blanked: `id="a<b"` is the id `for="a&lt;b"` names.
    #[test]
    fn a_label_reaches_an_id_with_a_less_than_sign() {
        let html = r#"<label for="a&lt;b">Name</label><input class="lt-input" id="a<b">"#;
        assert!(page(html).is_empty(), "{:?}", page(html));
    }

    /// The name of a text area or a select is its label, never its content,
    /// so one with nothing in it is not waiting to be named.
    #[test]
    fn an_empty_text_area_or_select_needs_its_label() {
        let cases = [
            (r#"<textarea class="lt-textarea"></textarea>"#, true),
            (r#"<select class="lt-select"></select>"#, true),
            (r#"<textarea class="lt-textarea" id="t"></textarea>"#, true),
            (
                r#"<label for="t">Note</label><textarea class="lt-textarea" id="t"></textarea>"#,
                false,
            ),
            (
                r#"<textarea class="lt-textarea" aria-label="Note"></textarea>"#,
                false,
            ),
            (
                r#"<label>Country <select class="lt-select"></select></label>"#,
                false,
            ),
        ];
        let wrong = wrong(&cases, page);
        assert!(wrong.is_empty(), "\n{}", wrong.join("\n"));
    }

    /// What Chromium names a link with only an `<embed>`, an `<object>` or
    /// a field in it (its accessibility tree, 2026-12-29): an embed or an
    /// object by its `aria-label` or `title`, never by its content, and a
    /// text field by its value, or its own name when it has no value.
    #[test]
    fn a_link_with_an_embed_an_object_or_a_text_area_is_named_as_chromium_names_it() {
        let cases = [
            (r#"<a href="/x"><embed src="a.svg"></a>"#, true),
            (r#"<a href="/x"><embed src="a.svg" title="Map"></a>"#, false),
            (
                r#"<a href="/x"><embed src="a.svg" aria-label="Map"></a>"#,
                false,
            ),
            (
                r#"<a href="/x"><object data="a.svg">Map</object></a>"#,
                true,
            ),
            (
                r#"<a href="/x"><object data="a.svg"><img src="a.png" alt="Map"></object></a>"#,
                true,
            ),
            (
                r#"<a href="/x"><object data="a.svg" title="Map"></object></a>"#,
                false,
            ),
            (r#"<a href="/x"><textarea>Note</textarea></a>"#, false),
            (r#"<a href="/x"><textarea>&amp;</textarea></a>"#, false),
            (r#"<a href="/x"><textarea></textarea></a>"#, true),
            (r#"<a href="/x"><textarea>   </textarea></a>"#, true),
            (
                r#"<a href="/x"><textarea placeholder="Note"></textarea></a>"#,
                false,
            ),
            (
                r#"<a href="/x"><textarea aria-label="Note"></textarea></a>"#,
                false,
            ),
            (r#"<a href="/x"><input placeholder="Note"></a>"#, false),
            (r#"<a href="/x"><textarea hidden>Note</textarea></a>"#, true),
        ];
        let wrong = wrong(&cases, page);
        assert!(wrong.is_empty(), "\n{}", wrong.join("\n"));
    }

    /// Content hidden by its `style` is not in the name, and `hidden` with a
    /// `display` from the style is shown, as in Chromium's tree
    /// (2026-12-29). Chromium names the button "Delete" from what is visible
    /// in an element that is not, where AccName leaves it all out, and the
    /// check says nothing.
    #[test]
    fn content_hidden_by_its_style_gives_no_name() {
        let svg = r#"<svg class="lt-icon" aria-hidden="true"></svg>"#;
        let cases = [
            (
                format!(r#"<button>{svg}<span style="display:none">Delete</span></button>"#),
                true,
            ),
            (
                format!(r#"<button>{svg}<span style="Visibility: hidden">Delete</span></button>"#),
                true,
            ),
            (
                format!(
                    r#"<button>{svg}<span hidden style="display:inline">Delete</span></button>"#
                ),
                false,
            ),
            (
                format!(
                    r#"<button>{svg}<span style="visibility:hidden"><b style="visibility:visible">Delete</b></span></button>"#
                ),
                false,
            ),
            (
                format!(
                    r#"<button>{svg}<span style="content:'display:none'">Delete</span></button>"#
                ),
                false,
            ),
        ];
        let cases: Vec<(&str, bool)> = cases.iter().map(|(h, r)| (h.as_str(), *r)).collect();
        let wrong = wrong(&cases, page);
        assert!(wrong.is_empty(), "\n{}", wrong.join("\n"));
    }

    #[test]
    fn a_field_with_an_empty_label_is_told_the_label_is_empty() {
        // In Vue and JSX `<label for="x"/>` is an empty label, and the field
        // is named by it with nothing (blind tester, 2026-12-18): the message
        // said that no label pointed at the field.
        let vue = |html: &str| {
            crate::diagnose(
                &utf16(html),
                &manifest::for_tests(),
                None,
                crate::types::Reading::Vue,
            )
        };
        for found in [
            vue(
                r#"<template><label class="lt-label" for="x"/><input class="lt-input" id="x"></template>"#,
            ),
            crate::diagnose_page(
                &utf16(
                    r#"<label class="lt-label" for="x"></label><input class="lt-input" id="x">"#,
                ),
                &manifest::for_tests(),
            ),
        ] {
            let found: Vec<_> = found
                .into_iter()
                .filter(|f| f.rule == "without-name")
                .collect();
            assert_eq!(found.len(), 1, "{found:?}");
            assert!(
                found[0]
                    .message
                    .contains("has a <label> that gives it no name"),
                "{found:?}"
            );
            assert!(!found[0].message.contains("no <label for>"), "{found:?}");
            assert!(found[0].fix.is_none(), "{found:?}");
        }
    }

    #[test]
    fn the_tab_list_needs_a_name_from_lo_tek() {
        let tabs = |list: &str| {
            markup(&format!(
                r##"<lt-tabs><ul class="lt-tabs__list"{list}><li><a href="#a">A</a></li></ul><section id="a" class="lt-tabs__panel">x</section></lt-tabs>"##
            ))
        };
        let found = tabs("");
        assert_eq!(found.len(), 1, "{found:?}");
        assert!(found[0].contains("tab list without a name"), "{found:?}");
        assert!(tabs(r#" aria-label="Case sections""#).is_empty());
        assert!(tabs(r#" aria-label="${label}""#).is_empty());
        // A heading elsewhere on the page can be what it points at.
        assert!(tabs(r#" aria-labelledby="t""#).is_empty());
    }

    #[test]
    fn a_toggle_group_is_named_by_its_fieldset() {
        let option =
            r#"<label class="lt-toggle-group__option"><input type="radio" name="l"> One</label>"#;
        let shown = |legend: &str| {
            markup(&format!(
                r#"<fieldset class="lt-fieldset">{legend}<div class="lt-toggle-group">{option}</div></fieldset>"#
            ))
        };
        assert!(shown(r#"<legend class="lt-legend">Lease length</legend>"#).is_empty());
        // Once, for the fieldset, and not for the <div> in it as well.
        let found = shown("");
        assert_eq!(found.len(), 1, "{found:?}");
        assert!(found[0].contains("lt-fieldset"), "{found:?}");
        let found = markup(&format!(
            r#"<fieldset class="lt-toggle-group">{option}</fieldset>"#
        ));
        assert_eq!(found.len(), 1, "{found:?}");
        assert!(found[0].contains("no <legend>"), "{found:?}");
        // A role makes the <div> a group of its own, which needs a name.
        assert_eq!(
            markup(&format!(
                r#"<div class="lt-toggle-group" role="group">{option}</div>"#
            ))
            .len(),
            1
        );
    }

    #[test]
    fn the_dialog_is_named_after_its_heading_by_the_component() {
        let host = |inner: &str| markup(&format!("<lt-dialog>{inner}</lt-dialog>"));
        assert!(host(r#"<dialog class="lt-dialog"><h2>Delete?</h2></dialog>"#).is_empty());
        let found = host(r#"<dialog class="lt-dialog"><p>Delete?</p></dialog>"#);
        assert_eq!(found.len(), 1, "{found:?}");
        assert!(found[0].contains("no title with text"), "{found:?}");
        // Without the host nothing names it, and WAI-ARIA demands a name. In a
        // piece of a page, the host can be in another piece.
        assert_eq!(
            page(r#"<dialog class="lt-dialog"><h2>Delete?</h2></dialog>"#).len(),
            1
        );
        assert!(markup(
            r#"<dialog class="lt-dialog" aria-labelledby="t"><h2 id="t">Delete?</h2></dialog>"#
        )
        .is_empty());
    }

    #[test]
    fn the_error_summary_needs_a_heading_with_an_id() {
        let summary = |inner: &str| {
            markup(&format!(
                "<lt-error-summary hidden>{inner}<ul><li><a href=\"#e\">Enter an email</a></li></ul></lt-error-summary>"
            ))
        };
        assert!(markup("<lt-error-summary hidden></lt-error-summary>").is_empty());
        let found = summary("<h2>There is a problem</h2>");
        assert_eq!(found.len(), 1, "{found:?}");
        assert!(found[0].contains("with an id"), "{found:?}");
        assert!(summary(r#"<h2 id="errors-title">There is a problem</h2>"#).is_empty());
    }

    #[test]
    fn a_field_needs_a_label() {
        let whole = page(r#"<input class="lt-input">"#);
        assert_eq!(whole.len(), 1, "{whole:?}");
        assert!(whole[0].contains("has no label"));
        // In a piece of a page the label can be in another piece, with `for`
        // or around the template that includes it.
        assert!(markup(r#"<input class="lt-input" id="email">"#).is_empty());
        assert!(markup(r#"<input class="lt-checkbox" type="checkbox">"#).is_empty());
        assert_eq!(page(r#"<input class="lt-input" id="email">"#).len(), 1);
        for named in [
            r#"<label for="email">Email</label><input class="lt-input" id="email">"#,
            r#"<label>Email <input class="lt-input"></label>"#,
            r#"<input class="lt-input" aria-label="Email">"#,
            r#"<input class="lt-input" placeholder="Email">"#,
            r#"<input class="lt-input" type="hidden">"#,
            r#"<input class="lt-input" id="${id}">"#,
            r#"<label for="email" x-text="label"></label><input class="lt-input" id="email">"#,
        ] {
            assert!(page(named).is_empty(), "{named}: {:?}", page(named));
        }
        // A field without LO-TEK's classes is not the rule's business.
        assert!(page(r#"<input id="email">"#).is_empty());
    }

    #[test]
    fn the_fix_puts_a_label_before_the_field() {
        let html = "<lt-field>\n  <input class=\"lt-input\" id=\"email\">\n</lt-field>";
        let found = diagnose_page(&utf16(html), &manifest::for_tests());
        let fix = found
            .iter()
            .find(|f| f.rule == "without-name")
            .and_then(|f| f.fix.as_ref())
            .expect("a fix");
        assert_eq!(fix.edits[0].text, "<label for=\"email\">Label</label>\n  ");
    }

    #[test]
    fn svg_is_named_by_its_title() {
        assert!(markup(
            r#"<button><svg class="lt-icon"><title>Delete</title><path d="M0 0"/></svg></button>"#
        )
        .is_empty());
        assert_eq!(
            markup(
                r#"<button><svg class="lt-icon"><desc>Delete</desc><path d="M0 0"/></svg></button>"#
            )
            .len(),
            1
        );
    }

    #[test]
    fn what_the_markup_does_not_show_is_not_reported() {
        for html in [
            // Hidden for good.
            r#"<button aria-hidden="true"><svg class="lt-icon"></svg></button>"#,
            // A table without LO-TEK's class.
            "<table><tr><td>x</td></tr></table>",
            // A link without href is no link.
            r#"<a class="lt-link"><svg></svg></a>"#,
            // Filled later.
            r#"<a class="lt-link" href="/x"></a>"#,
        ] {
            assert!(markup(html).is_empty(), "{html}: {:?}", markup(html));
        }
    }

    #[test]
    fn what_a_component_or_template_may_name_is_not_reported() {
        for html in [
            // The template decides the markup in the host.
            r#"<lt-dialog><dialog class="lt-dialog">{% include 'title.html' %}<p>x</p></dialog></lt-dialog>"#,
            r#"<lt-dialog><dialog class="lt-dialog">${title("Delete?")}<p>x</p></dialog></lt-dialog>"#,
            // Also when the template writes all of it.
            r#"<lt-error-summary>${summary}</lt-error-summary>"#,
            r#"<lt-error-summary>{{ template "summary" . }}</lt-error-summary>"#,
            // Template text where the caption would be.
            r#"<table class="lt-table">${caption}<tr><td>x</td></tr></table>"#,
            r#"<table class="lt-table">{{ template "caption" . }}<tr><td>x</td></tr></table>"#,
            r#"<table class="lt-table">{caption}<tr><td>x</td></tr></table>"#,
            // A framework's component renders what it likes.
            r#"<button class="lt-button"><svg class="lt-icon" aria-hidden="true"></svg><Label /></button>"#,
            r#"<a href="/"><Picture src={logo} alt="Home" /></a>"#,
            // The components name these themselves.
            r#"<lt-suggestion><label for="t">Breaker</label><input id="t" role="combobox"><ul class="lt-suggestion__list" role="listbox"><li role="option">Crowbar</li></ul></lt-suggestion>"#,
            r##"<lt-tabs><ul class="lt-tabs__list" aria-label="Parts"><li><a href="#a">A</a></li></ul><section id="a" class="lt-tabs__panel" role="tabpanel">x</section></lt-tabs>"##,
            // <lt-field> writes `for` from the id.
            r#"<lt-field><label>Email</label><input class="lt-input" id="email"></lt-field>"#,
            // SVG-AAM: a title names any element in an svg.
            r#"<button><svg><g><title>Delete</title><path d="M0 0"/></g></svg></button>"#,
        ] {
            assert!(page(html).is_empty(), "{html}: {:?}", page(html));
        }
    }

    #[test]
    fn a_long_form_is_read_in_time() {
        // The search for a name was once cubic in the rows of a long form.
        // An absolute limit fails on a loaded machine, so the same form is
        // read at two sizes, eight times apart, and the time may grow with
        // the rows but not much faster. Linear work grew 7 to 10.5 times,
        // alone and in the whole suite. A cubic regression fails the limit
        // of 20 once its extra time is 3 % of the small form's; a quadratic
        // one only once it is half of it, and at a quarter it passed two
        // times of three. So the test holds the cubic search off for
        // certain, and a quadratic one only when it is large.
        let form = |n: usize| {
            let rows: String = (0..n)
                .map(|i| format!(r#"<tr><td><label class="lt-label">Status {i}</label></td><td><button class="lt-button">Edit</button></td></tr>"#))
                .collect();
            utf16(&format!("<table><caption>Cases</caption>{rows}</table>"))
        };
        // Only the check is timed: the manifest and the text are read once.
        let vocabulary = manifest::for_tests();
        let time = |source: &[u16]| {
            let started = std::time::Instant::now();
            diagnose_page(source, &vocabulary);
            started.elapsed()
        };
        let (small, large) = (form(200), form(1600));
        // The runs take turns, so a spike of load lands on both sizes alike,
        // and the fastest of each counts. A slow small run lowers the ratio
        // and can only hide a regression, so the small form, which is cheap,
        // is read more often, and its fastest run is the more accurate.
        let (mut once, mut eight_times) = (std::time::Duration::MAX, std::time::Duration::MAX);
        for _ in 0..2 {
            once = once.min(time(&small)).min(time(&small));
            eight_times = eight_times.min(time(&large));
        }
        once = once.min(time(&small));
        let growth = eight_times.as_secs_f64() / once.as_secs_f64();
        assert!(
            growth < 20.0,
            "eight times the rows took {growth:.1} times as long: {once:?} and {eight_times:?}"
        );
    }

    #[test]
    fn lo_tek_tables_and_images_need_names() {
        let table = markup(r#"<table class="lt-table"><tr><td>x</td></tr></table>"#);
        assert_eq!(table.len(), 1, "{table:?}");
        assert!(table[0].contains("<caption>"));
        assert!(markup(
            r#"<table class="lt-table"><caption>Cases</caption><tr><td>x</td></tr></table>"#
        )
        .is_empty());
        assert!(markup(r#"<button><img src="x.png"></button>"#)
            .iter()
            .any(|m| m.contains("<button>")));
    }
}
