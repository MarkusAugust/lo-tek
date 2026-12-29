//! `invalid-nesting`: an element where HTML does not allow it.
//!
//! Only what the HTML standard forbids, never a choice of LO-TEK's: a
//! developer may write any valid HTML. The content models (documented):
//! a form has "no form element descendants" (4.10.3); a link has "no
//! interactive content descendant, a element descendant, or descendant
//! with the tabindex attribute specified" (4.5.1), and a button the same
//! without the `a` (4.10.6). The interactive elements are those of
//! 3.2.5.2.7.
//!
//! The source is read as written, not as a template renders it. Where a
//! template condition stands between the two elements, as an `<a>` in each
//! branch of an if and an else, only one may be written, and the rule says
//! nothing.
//!
//! The manifest says the same about a form to a design tool, as `forbids`
//! on a hole in an anatomy (`generate-manifest.ts`), and
//! `check-design-tool.ts` holds the two to each other.

use crate::diagnose::is_templated_content;
use crate::references::{value, Node};
use crate::text::{contains_str, equals, lowercase};
use crate::types::*;

const LINK: &str = "https://lo-tek.sobernetics.no/markup-and-behaviour/";

/// The attributes and blocks that leave an element out in a template
/// language: Thymeleaf, Vue, Angular, Alpine and Svelte. Not one that only
/// hides it, as `v-show` or `data-show`: the element is still there.
const CONDITIONS: &[&str] = &[
    "th:if",
    "th:unless",
    "th:switch",
    "v-if",
    "v-else",
    "*ngif",
    "x-if",
    "{#if",
    "{:else",
];

/// Interactive content, 3.2.5.2.7 in the HTML standard.
fn interactive(node: &Node) -> bool {
    // An `<a>` in SVG is SVG's, and none of HTML's interactive content.
    if node.foreign {
        return false;
    }
    match node.name.as_str() {
        "a" => value(node, "href").is_some(),
        "audio" | "video" => value(node, "controls").is_some(),
        "img" => value(node, "usemap").is_some(),
        "input" => value(node, "type")
            .and_then(|a| a.value.as_deref())
            .is_none_or(|t| !equals(&lowercase(t), "hidden")),
        "button" | "details" | "embed" | "iframe" | "label" | "select" | "textarea" => true,
        _ => false,
    }
}

/// What is around a node, carried down from its parent: whether it is in a
/// `<template>`, and the nearest form, link and button.
#[derive(Clone, Copy, Default)]
struct Around {
    template: bool,
    form: Option<usize>,
    link: Option<usize>,
    button: Option<usize>,
}

fn finding(node: &Node, message: String) -> Finding {
    Finding {
        start: node.name_start,
        end: node.name_end,
        severity: Severity::Error,
        link: LINK.into(),
        message,
        fix: None,
        rule: "invalid-nesting",
    }
}

pub(crate) fn check_nesting(source: &[u16], nodes: &[Node]) -> Vec<Finding> {
    nesting(source, nodes, false, None)
}

/// On a page, the tags as written in `written`, and only where the browser
/// builds the nesting too, in `built`: `<a name="top" />` in XHTML is an
/// `<a>` the browser closes at the next `<a>` or block, and every field after
/// it was reported as in a link. An `<a>` in an `<a>`, a `<button>` in a
/// `<button>` and a `<form>` in a `<form>` are reported as written, since the
/// browser builds none of them.
pub(crate) fn check_nesting_on_page(
    source: &[u16],
    written: &[Node],
    built: &[Node],
) -> Vec<Finding> {
    nesting(source, written, false, Some(built))
}

/// What a copy the browser makes puts inside a link or a button: a page
/// built as the browser builds it, with only the findings where the outer
/// element is a copy. `<p><a href="/terms">Terms</p><input>` has the field
/// in a copy of the link, though no tag puts it there.
pub(crate) fn check_nesting_in_copies(source: &[u16], nodes: &[Node]) -> Vec<Finding> {
    nesting(source, nodes, true, None)
}

fn nesting(source: &[u16], nodes: &[Node], copies: bool, built: Option<&[Node]>) -> Vec<Finding> {
    // The element the browser builds for each tag written, by where its
    // name starts.
    let at: std::collections::HashMap<usize, usize> = built
        .map(|b| {
            b.iter()
                .enumerate()
                .filter(|(_, n)| n.copy_of.is_none())
                .map(|(i, n)| (n.name_start, i))
                .collect()
        })
        .unwrap_or_default();
    let builds = |inner: usize, outer: usize| {
        let Some(built) = built else { return true };
        let Some(&i) = at.get(&nodes[inner].name_start) else {
            return false;
        };
        let start = nodes[outer].name_start;
        let mut p = built[i].parent;
        while let Some(k) = p {
            if built[k].name_start == start {
                return true;
            }
            p = built[k].parent;
        }
        false
    };
    // Whether a template condition stands between the outer and the inner.
    let conditional = |outer: usize, inner: usize| {
        let (o, i) = (&nodes[outer], &nodes[inner]);
        // A condition on either tag, or anywhere between them.
        let to = i.end + 1;
        let tags = lowercase(&source[o.name_start..to]);
        // Template syntax only after the outer tag, so a value it binds, as
        // href="{{url}}", is not taken for a condition.
        let from = o.end + 1;
        let between = &source[from.min(i.name_start)..i.name_start];
        CONDITIONS.iter().any(|c| contains_str(&tags, c)) || is_templated_content(between)
    };
    let mut findings = Vec::new();
    // The nodes come in document order, a parent before its children, so
    // one pass carries what is around each.
    let mut around: Vec<Around> = Vec::with_capacity(nodes.len());
    for (n, node) in nodes.iter().enumerate() {
        let outer = node.parent.map(|p| around[p]).unwrap_or_default();
        let tag = node.name.as_str();
        let mut here = Around {
            template: outer.template || tag == "template",
            ..outer
        };
        match tag {
            _ if node.foreign => {}
            "form" => here.form = Some(n),
            "a" => here.link = Some(n),
            "button" => here.button = Some(n),
            _ => {}
        }
        around.push(here);
        // What is inside a <template> is not in the document.
        if outer.template {
            continue;
        }
        if tag == "form" {
            if !copies && outer.form.is_some_and(|f| !conditional(f, n)) {
                findings.push(finding(
                    node,
                    "<form> is inside another <form>, which HTML does not allow: the browser drops the inner <form>, and its fields send with the outer one.".into(),
                ));
            }
            continue;
        }
        let focusable = interactive(node) || value(node, "tabindex").is_some();
        // A link takes no other link either, with href or without.
        let link = outer
            .link
            .filter(|_| focusable || (tag == "a" && !node.foreign));
        let button = outer.button.filter(|_| focusable);
        // The nearest of the two: the later in document order.
        let Some(container) = link.max(button) else {
            continue;
        };
        if conditional(container, n) || copies != nodes[container].copy_of.is_some() {
            continue;
        }
        let outer = &nodes[container].name;
        let same = tag == outer && (tag == "a" || tag == "button");
        if !same && !builds(n, container) {
            continue;
        }
        // The browser does not build these: a second <a> or <button> closes
        // the first, and what follows it is outside.
        let message = if copies {
            format!("<{tag}> is inside a copy of <{outer}>: the <{outer}> before it is not closed in the element it was opened in, and the browser opens a copy of it round what comes next. The {tag} is then inside a link or a button, and a screen reader announces only the outer. Close the <{outer}> where it ends.")
        } else if same {
            format!("<{tag}> is inside <{outer}>, which HTML does not allow: the browser closes the first <{outer}> where the second begins, and what comes after is no longer in it. Put it next to the <{outer}>.")
        } else {
            format!("<{tag}> is inside <{outer}>, and nothing interactive may be inside a link or a button: the browser cannot tell which one is clicked, and a screen reader announces only the outer. Put it next to the <{outer}>.")
        };
        findings.push(finding(node, message));
    }
    findings
}

#[cfg(test)]
mod tests {
    use crate::text::utf16;
    use crate::{diagnose_markup, diagnose_page, manifest};

    fn nested(html: &str, page: bool) -> usize {
        let found = if page {
            diagnose_page(&utf16(html), &manifest::for_tests())
        } else {
            diagnose_markup(&utf16(html), &manifest::for_tests())
        };
        found.iter().filter(|f| f.rule == "invalid-nesting").count()
    }

    /// A `<foreignObject>` in SVG holds HTML, and a field in it is in the
    /// button or link around the SVG, in a template as on a page. An
    /// `<input>` in SVG itself is SVG's, and none of HTML's fields.
    #[test]
    fn html_in_a_foreign_object_is_inside_the_button_round_the_svg() {
        for (html, expected) in [
            (
                r#"<button><svg><foreignObject><input aria-label="Name"></foreignObject></svg>Go</button>"#,
                1,
            ),
            (
                r#"<a href="/x"><svg><foreignObject><button>Go</button></foreignObject></svg></a>"#,
                1,
            ),
            (
                r#"<button><svg><foreignObject><div><select aria-label="Size"></select></div></foreignObject></svg></button>"#,
                1,
            ),
            (r#"<button><svg><input></svg>Go</button>"#, 0),
            (
                r#"<button><svg><foreignObject><svg><input></svg></foreignObject></svg>Go</button>"#,
                0,
            ),
        ] {
            for page in [false, true] {
                assert_eq!(nested(html, page), expected, "{html}, page: {page}");
            }
        }
    }
}
