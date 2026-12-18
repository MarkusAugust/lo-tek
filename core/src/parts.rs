//! `part-repeated`: a part with `unique` that appears more than once.
//!
//! The rule is driven by `parts` in the manifest, both for the elements and
//! for the classes, so a new part in the metadata is checked without a line
//! here. It only reports the parts with `unique`: where a second part of the
//! same kind is an error, like an `<lt-field>` with two controls, where only
//! the first is wired. A part without `unique` can appear several times and
//! be ordinary content. `<lt-popover>` finds the button by `aria-controls`
//! pointing at the panel, otherwise the first one outside the panel, and the
//! buttons in the panel belong to the menu. Each component's own rule for
//! which one is the right one lives in the component, not here.
//!
//! A match belongs to the nearest host: a field inside a field belongs to
//! the inner field, like `part.closest(host.localName) === host` in the
//! components. What is inside a `<template>` is not in the document and does
//! not count. When the template decides the markup in the host, the rule
//! says nothing: a loop, an `if`/`else`, a `v-if`, a `th:if` or an
//! expression in `{…}` can give two parts in the source and one on the page.
//! An include, as `th:replace` or `{{ template }}`, can only add one.
//!
//! The selectors are read by a small selector reader with exactly what the
//! manifest uses: tag, class, attribute with `=`, `^=` and the `i` flag,
//! `:not()` with a compound selector, `:scope`, child (`>`), descendant and
//! comma. A selector it does not understand is skipped rather than giving a
//! finding it cannot stand behind.

use crate::diagnose::{has_own_class, is_templated_value, template_blocks};
use crate::references::{class_names, has_class, value, Node, VOID};
use crate::styles::Styles;
use crate::text::*;
use crate::types::*;

#[derive(Debug, PartialEq)]
enum Test {
    Tag(String),
    Class(String),
    /// The name, and the value with the operator and whether it is compared ignoring case.
    Attribute(String, Option<(Operator, String, bool)>),
    Not(Vec<Test>),
    Scope,
}

#[derive(Debug, PartialEq, Clone, Copy)]
enum Operator {
    Equals,
    Prefix,
}

#[derive(Debug, PartialEq, Clone, Copy)]
enum Combinator {
    Descendant,
    Child,
}

/// A selector without commas: the compound selectors from the left, and the
/// combinator before each of them after the first.
#[derive(Debug, PartialEq)]
pub(crate) struct Complex {
    compounds: Vec<Vec<Test>>,
    combinators: Vec<Combinator>,
}

fn is_ident(c: char) -> bool {
    c.is_ascii_alphanumeric() || c == '-' || c == '_'
}

struct Reader {
    chars: Vec<char>,
    i: usize,
}

impl Reader {
    fn new(text: &str) -> Self {
        Reader {
            chars: text.chars().collect(),
            i: 0,
        }
    }
    fn peek(&self) -> Option<char> {
        self.chars.get(self.i).copied()
    }
    fn eat(&mut self, c: char) -> bool {
        if self.peek() == Some(c) {
            self.i += 1;
            true
        } else {
            false
        }
    }
    fn spaces(&mut self) -> bool {
        let from = self.i;
        while self.peek().is_some_and(char::is_whitespace) {
            self.i += 1;
        }
        self.i > from
    }
    fn ident(&mut self) -> Option<String> {
        let from = self.i;
        while self.peek().is_some_and(is_ident) {
            self.i += 1;
        }
        (self.i > from).then(|| self.chars[from..self.i].iter().collect())
    }
    fn starts(&self, word: &str) -> bool {
        word.chars()
            .enumerate()
            .all(|(k, c)| self.chars.get(self.i + k) == Some(&c))
    }
    fn quoted(&mut self) -> Option<String> {
        let quote = self.peek().filter(|&c| c == '"' || c == '\'')?;
        self.i += 1;
        let from = self.i;
        while self.peek().is_some_and(|c| c != quote) {
            self.i += 1;
        }
        let value: String = self.chars[from..self.i].iter().collect();
        self.eat(quote).then_some(value)
    }

    /// `[name]`, `[name='v']`, `[name^='v']` and `[name="v" i]`.
    fn attribute(&mut self) -> Option<Test> {
        self.spaces();
        let name = self.ident()?.to_ascii_lowercase();
        self.spaces();
        if self.eat(']') {
            return Some(Test::Attribute(name, None));
        }
        let operator = if self.eat('=') {
            Operator::Equals
        } else if self.eat('^') && self.eat('=') {
            Operator::Prefix
        } else {
            return None;
        };
        self.spaces();
        let wanted = match self.quoted() {
            Some(v) => v,
            None => self.ident()?,
        };
        self.spaces();
        let insensitive = self.eat('i') || self.eat('I');
        self.spaces();
        self.eat(']')
            .then_some(Test::Attribute(name, Some((operator, wanted, insensitive))))
    }

    /// A compound selector: everything up to a space, `>`, `,` or `)`.
    fn compound(&mut self) -> Option<Vec<Test>> {
        let mut tests = Vec::new();
        loop {
            match self.peek() {
                Some('.') => {
                    self.i += 1;
                    tests.push(Test::Class(self.ident()?));
                }
                Some('[') => {
                    self.i += 1;
                    tests.push(self.attribute()?);
                }
                Some(':') if self.starts(":scope") => {
                    self.i += ":scope".len();
                    tests.push(Test::Scope);
                }
                Some(':') if self.starts(":not(") => {
                    self.i += ":not(".len();
                    self.spaces();
                    let inner = self.compound()?;
                    self.spaces();
                    if !self.eat(')') || inner.is_empty() {
                        return None;
                    }
                    tests.push(Test::Not(inner));
                }
                Some(c) if is_ident(c) && tests.is_empty() => {
                    tests.push(Test::Tag(self.ident()?.to_ascii_lowercase()));
                }
                _ => break,
            }
        }
        Some(tests)
    }

    fn complex(&mut self) -> Option<Complex> {
        let mut compounds = Vec::new();
        let mut combinators = Vec::new();
        self.spaces();
        // `> li` is relative to the host, like `:scope > li`.
        if self.eat('>') {
            compounds.push(vec![Test::Scope]);
            combinators.push(Combinator::Child);
            self.spaces();
        }
        loop {
            let compound = self.compound()?;
            if compound.is_empty() {
                return None;
            }
            compounds.push(compound);
            let spaced = self.spaces();
            match self.peek() {
                None | Some(',') => break,
                Some('>') => {
                    self.i += 1;
                    self.spaces();
                    combinators.push(Combinator::Child);
                }
                Some(_) if spaced => combinators.push(Combinator::Descendant),
                Some(_) => return None,
            }
        }
        Some(Complex {
            compounds,
            combinators,
        })
    }
}

/// The selector list, or `None` when it has something the matcher does not know.
pub(crate) fn parse(selector: &str) -> Option<Vec<Complex>> {
    let mut reader = Reader::new(selector);
    let mut out = Vec::new();
    loop {
        out.push(reader.complex()?);
        reader.spaces();
        if reader.peek().is_none() {
            return Some(out);
        }
        if !reader.eat(',') {
            return None;
        }
    }
}

fn has_class_exact(node: &Node, class: &str) -> bool {
    value(node, "class")
        .and_then(|a| a.value.as_deref())
        .is_some_and(|v| {
            class_names(v)
                .iter()
                .any(|(_, _, w)| equals_exact(w, class))
        })
}

fn equals_exact(t: &[u16], s: &str) -> bool {
    t.iter().copied().eq(s.encode_utf16())
}

fn test(nodes: &[Node], n: usize, host: usize, t: &Test) -> bool {
    let node = &nodes[n];
    match t {
        Test::Tag(name) => node.name == *name,
        Test::Class(name) => has_class_exact(node, name),
        Test::Scope => n == host,
        Test::Not(inner) => !inner.iter().all(|t| test(nodes, n, host, t)),
        Test::Attribute(name, wanted) => {
            let Some(a) = value(node, name) else {
                return false;
            };
            let Some((operator, wanted, insensitive)) = wanted else {
                return true;
            };
            let have = a.value.clone().unwrap_or_default();
            // HTML compares some values ignoring case, so `type="HIDDEN"` is
            // hidden for the browser too.
            let insensitive = *insensitive || name == "type" || name == "method";
            let (have, wanted) = if insensitive {
                (lowercase(&have), utf16(&wanted.to_ascii_lowercase()))
            } else {
                (have, utf16(wanted))
            };
            match operator {
                Operator::Equals => have == wanted,
                Operator::Prefix => have.starts_with(&wanted),
            }
        }
    }
}

fn compound_matches(nodes: &[Node], n: usize, host: usize, tests: &[Test]) -> bool {
    tests.iter().all(|t| test(nodes, n, host, t))
}

/// Whether node `n` matches the first `k` compound selectors, with the last one on `n`.
fn matches_at(nodes: &[Node], n: usize, host: usize, c: &Complex, k: usize) -> bool {
    if !compound_matches(nodes, n, host, &c.compounds[k]) {
        return false;
    }
    if k == 0 {
        return true;
    }
    match c.combinators[k - 1] {
        Combinator::Child => nodes[n]
            .parent
            .is_some_and(|p| matches_at(nodes, p, host, c, k - 1)),
        Combinator::Descendant => {
            let mut a = nodes[n].parent;
            while let Some(p) = a {
                if matches_at(nodes, p, host, c, k - 1) {
                    return true;
                }
                a = nodes[p].parent;
            }
            false
        }
    }
}

pub(crate) fn matches(nodes: &[Node], n: usize, host: usize, list: &[Complex]) -> bool {
    list.iter()
        .any(|c| matches_at(nodes, n, host, c, c.compounds.len() - 1))
}

/// What the template does to the markup in a host.
///
/// What adds and what decides are not the same. An include or an
/// expression can give a part that is missing, where a part can stand, so a
/// rule about a missing part says nothing beside one; but it cannot take
/// back what is written out beside it, so a label with the wrong `for` is
/// still wrong. A condition, a loop or code can leave out or repeat what is
/// written out, and then no rule about it judges the host. Read as one, an
/// include of the help text, or an expression in a value, silenced the
/// faults in the label and the field written out beside it (blind testers,
/// 2026-12-17 and 2026-12-18).
#[derive(Clone, Debug, Default)]
pub(crate) struct Template {
    /// Whether the template decides what is written out.
    pub decides: bool,
    /// Where markup from another file or an expression can come, in the
    /// source, and whether it stands in a text, as a paragraph, a button, a
    /// heading or a help text, where it is a text and no part.
    pub fills: Vec<(usize, bool)>,
    /// The parts another file takes the place of, as a label with
    /// `th:replace`: what is written there is a placeholder.
    pub replaced: Vec<usize>,
}

impl Template {
    /// Whether the template decides what is written out, or takes the
    /// place of a part.
    pub(crate) fn decides_a_part(&self) -> bool {
        self.decides || !self.replaced.is_empty()
    }

    /// Whether what the template puts in can be a part that is missing.
    pub(crate) fn can_give_a_part(&self) -> bool {
        self.fills.iter().any(|&(_, in_text)| !in_text)
    }

    /// Whether markup can come inside the node, and give it a name: any in
    /// an element named by its content, and outside a text in any other.
    pub(crate) fn fills_in(&self, node: &Node, by_content: bool) -> bool {
        self.fills.iter().any(|&(at, in_text)| {
            node.end <= at && at < node.close.max(node.end + 1) && (by_content || !in_text)
        })
    }
}

/// The elements whose content is a text, where what the template puts in is
/// a text or an icon and no part: the help and error texts too.
fn is_text(node: &Node) -> bool {
    matches!(
        node.name.as_str(),
        "p" | "button"
            | "a"
            | "h1"
            | "h2"
            | "h3"
            | "h4"
            | "h5"
            | "h6"
            | "option"
            | "li"
            | "legend"
            | "caption"
            | "title"
    ) || has_class(node, |c| {
        equals(c, "lt-help-text") || equals(c, "lt-error-text")
    })
}

/// Where an expression in `{…}` stands in the text outside the tags, as in
/// Astro and JSX. A `{` in an attribute value, like `count-one="{n} match"`
/// or `data-signals="{…}"`, is not one, nor one that begins `{{` or `{%`,
/// which [`template_blocks`] reads.
fn expressions(content: &[u16]) -> Vec<usize> {
    let mut out = Vec::new();
    let mut in_tag = false;
    let mut quote: Option<u16> = None;
    let mut i = 0;
    while i < content.len() {
        let c = content[i];
        match quote {
            Some(q) if c == q => quote = None,
            Some(_) => {}
            None if in_tag && (c == DOUBLE_QUOTE || c == SINGLE_QUOTE) => quote = Some(c),
            None if c == LT => in_tag = true,
            None if c == GT => in_tag = false,
            None if !in_tag && c == b'{' as u16 => {
                let close = match content.get(i + 1) {
                    Some(&n) if n == b'{' as u16 => "}}",
                    Some(&n) if n == b'%' as u16 => "%}",
                    _ => {
                        out.push(i);
                        i += 1;
                        continue;
                    }
                };
                match find_at(content, i + 2, close) {
                    Some(end) => i = end + 1,
                    None => break,
                }
            }
            None => {}
        }
        i += 1;
    }
    out
}

/// Whether the content has template syntax that can make the page differ
/// from the source.
fn has_syntax(content: &[u16]) -> bool {
    !template_blocks(content).is_empty() || !expressions(content).is_empty()
}

/// The attributes that leave out or repeat an element: in Vue and Angular,
/// Thymeleaf's conditions, loop and `th:remove`, and Spring Security's
/// `sec:authorize`. Alpine's `x-if` and `x-for` go on a `<template>`, which
/// does not count.
const DIRECTIVES: &[&str] = &[
    "v-if",
    "v-else",
    "v-else-if",
    "v-for",
    "*ngif",
    "*ngfor",
    "th:if",
    "th:unless",
    "th:each",
    "th:switch",
    "th:case",
    "th:remove",
    "data-th-if",
    "data-th-unless",
    "data-th-each",
    "data-th-switch",
    "data-th-case",
    "data-th-remove",
    "sec:authorize",
    "data-sec-authorize",
];

/// The attributes that put another file's markup in place of the element, in
/// Thymeleaf and its Layout Dialect. Razor's `<partial>` does it as an
/// element.
const REPLACED: &[&str] = &[
    "th:replace",
    "data-th-replace",
    "layout:replace",
    "data-layout-replace",
];

/// The attributes that put markup in the element in place of what is
/// written in it: a fragment, HTML from `th:utext`, written unescaped, or
/// the content page's fragment in a layout.
const FILLED_INSIDE: &[&str] = &[
    "th:insert",
    "th:include",
    "th:utext",
    "data-th-insert",
    "data-th-include",
    "data-th-utext",
    "layout:insert",
    "data-layout-insert",
    "layout:fragment",
    "data-layout-fragment",
];

/// The attributes that put text in the element in place of what is written
/// in it, escaped: they give no element.
const TEXT_INSIDE: &[&str] = &["th:text", "data-th-text"];

fn has_any(attributes: &[crate::diagnose::ReadAttribute], names: &[&str]) -> bool {
    attributes
        .iter()
        .any(|a| names.iter().any(|d| equals(&a.name, d)))
}

/// Whether a tag in a template puts another file's markup in the page:
/// Razor's `<partial>`, or an attribute named in [`REPLACED`] or
/// [`FILLED_INSIDE`]. Only the names count: a title that mentions
/// `th:replace` puts nothing in. For the rules that read a host's text.
pub(crate) fn fills_from_elsewhere(
    name: &str,
    attributes: &[crate::diagnose::ReadAttribute],
) -> bool {
    name == "partial" || has_any(attributes, REPLACED) || has_any(attributes, FILLED_INSIDE)
}

/// A host: an element or a class with parts.
struct Host<'a> {
    name: String,
    /// Whether the host is a web component, which uses the first part, or a class.
    element: bool,
    link: &'a str,
    parts: &'a [Part],
    /// Whether a node is a host of the same kind.
    is: Box<dyn Fn(&Node) -> bool + 'a>,
}

/// The first sentence of the description, without the code marks.
fn first_sentence(description: &str) -> String {
    let plain = description.replace('`', "");
    match plain.find(". ") {
        Some(end) => plain[..=end].to_string(),
        None => plain,
    }
}

/// The text of a host that is its own, as ranges of the source in order.
pub(crate) type OwnText = Vec<(usize, usize)>;

/// The nodes that belong to the host `h`, and its own text.
///
/// The nodes are the descendants whose nearest host of the same kind is `h`,
/// apart from what is inside a `<template>`: a field inside a field belongs
/// to the inner field, like `part.closest(host.localName) === host` in the
/// components. The text runs from the end of the opening tag to the closing
/// tag that closes it, matched by nesting, and leaves out what is in a host
/// of the same kind inside it, as the nodes do; the opening tag of that host
/// stays, since it is one of the nodes. It is given as ranges of the source,
/// in order. Each host read its text to its end, through the hosts in it, so
/// fields that never close, each in the one before, took the square of
/// their number. `None` when the host is empty: when there is nothing in it
/// but text, and no template to write the rest.
pub(crate) fn host_content(
    source: &[u16],
    nodes: &[Node],
    h: usize,
    is_host: &dyn Fn(&Node) -> bool,
) -> Option<(Vec<usize>, OwnText)> {
    // The nodes in the host whose nearest host it is, outside a <template>.
    // Another host in it is its own, and what is in that host or in a
    // <template> is passed over at once: each host looked at every node in
    // it, and up from each, so thousands of fields in fields took the cube.
    let mut own = Vec::new();
    let last = nodes[h].last;
    let in_a_template = nodes[h].in_template;
    let mut n = h + 1;
    while n <= last {
        if !in_a_template {
            own.push(n);
        }
        n = if is_host(&nodes[n]) || nodes[n].name == "template" {
            nodes[n].last + 1
        } else {
            n + 1
        };
    }
    let mut text = Vec::new();
    let mut from = nodes[h].end + 1;
    for &m in own.iter().filter(|&&m| is_host(&nodes[m])) {
        text.push((from, nodes[m].end + 1));
        from = nodes[m].after.max(nodes[m].end + 1);
    }
    text.push((from, nodes[h].close.max(from)));
    if own.is_empty() && !text.iter().any(|&(a, b)| has_syntax(&source[a..b])) {
        return None;
    }
    Some((own, text))
}

/// The text of the comments React's streaming writes before a Suspense
/// boundary whose content is still to come: pending (`$?`), waiting to be
/// shown (`$~`), and left for the browser to render (`$!`). Once shown, the
/// comment is `$`. The same list as `REACT_BOUNDARY_TO_COME` in
/// `host-element.ts`.
const REACT_BOUNDARY_TO_COME: [&str; 3] = ["$?", "$~", "$!"];

/// Where a comment in `text` opens a React Suspense boundary that is still
/// to come, in order. The comments are found as `without_hidden` finds
/// them, and `text` is the text before they were blanked, with the same
/// length: `page_source_with_comments`, in which a comment in a value, a
/// script or a `<template>` is text and is already gone, in every reading.
pub(crate) fn boundaries_to_come(text: &[u16]) -> Vec<usize> {
    let mut found = Vec::new();
    let mut i = 0;
    while let Some(start) = find_at(text, i, "<!--") {
        let (data, end) = comment_end(text, start);
        if REACT_BOUNDARY_TO_COME
            .iter()
            .any(|c| data - start - 4 == c.len() && starts_at(text, start + 4, c))
        {
            found.push(start);
        }
        i = end.max(start + 1);
    }
    found
}

/// The places in a page where a script puts a part a moment later, which a
/// component does not report as missing: `awaitsContent` in
/// `host-element.ts`, the same rule, kept in step by the test "the check
/// says what the component says about a part still to come" in
/// `messages.browser.test.ts`. Two places are known by what the framework
/// writes, and nothing else counts, since an empty `<i>` for an icon font or
/// a spacer is never filled:
///
/// - an empty custom element that is not LO-TEK's, as the `<astro-island>`
///   of a `client:only` island: a name with a hyphen that does not begin
///   with `lt-`, outside SVG and MathML or in a `<foreignObject>` in them,
///   with no element and no text in it. No text is `textContent.trim()`:
///   the references decoded, and blank by what `trim()` takes away, which
///   has U+FEFF and not U+0085.
///   The component also asks for no open shadow root, which the markup does
///   not show; a declarative one is a `<template>` in it, and it is not
///   empty then.
/// - a React Suspense boundary that has not been shown, by its comment in
///   [`boundaries_to_come`].
///
/// What is in a `<template>` in the host is not on the page and does not
/// count, nor what is in a `<noscript>`, which is text with scripting on.
/// Read once for the tree, so each host is a look-up: the hosts asked for
/// each node in them, and fields nested deep took the square.
pub(crate) struct ToCome {
    /// How many places there are among the nodes before each index.
    before: Vec<usize>,
    /// The boundaries, outside any `<template>` and `<noscript>`.
    boundaries: Vec<usize>,
}

impl ToCome {
    pub(crate) fn new(source: &[u16], nodes: &[Node], boundaries: &[usize]) -> Self {
        // In SVG or MathML, unless an element where HTML comes back in
        // stands nearer: `<foreignObject>`, `<desc>` and `<title>` in SVG,
        // the text elements in MathML, and `<annotation-xml>` with HTML.
        let foreign = |n: usize| {
            let mut back: Option<&str> = None;
            for a in crate::references::ancestors(nodes, n).skip(1) {
                match nodes[a].name.as_str() {
                    "svg" => return !matches!(back, Some("svg")),
                    "math" => return !matches!(back, Some("math")),
                    "foreignobject" | "desc" | "title" if back.is_none() => back = Some("svg"),
                    "mi" | "mo" | "mn" | "ms" | "mtext" if back.is_none() => back = Some("math"),
                    "annotation-xml"
                        if back.is_none()
                            && value(&nodes[a], "encoding")
                                .and_then(|v| v.value.as_deref())
                                .is_some_and(|v| {
                                    equals(&lowercase(v), "text/html")
                                        || equals(&lowercase(v), "application/xhtml+xml")
                                }) =>
                    {
                        back = Some("math")
                    }
                    _ => {}
                }
            }
            false
        };
        // With scripting on, what is in a `<noscript>` is text.
        let noscript =
            |n: usize| crate::references::ancestors(nodes, n).any(|a| nodes[a].name == "noscript");
        let place = |n: usize| {
            let node = &nodes[n];
            node.name.contains('-')
                && !node.name.starts_with("lt-")
                && !node.in_template
                && node.last == n
                && crate::references::decode_text(
                    &source[node.end + 1..node.close.max(node.end + 1)],
                )
                .iter()
                .all(|&c| is_space(c))
                && !foreign(n)
                && !noscript(n)
        };
        let mut before = Vec::with_capacity(nodes.len() + 1);
        before.push(0);
        for n in 0..nodes.len() {
            before.push(before[n] + usize::from(place(n)));
        }
        let text_only: Vec<&Node> = nodes
            .iter()
            .filter(|n| n.name == "template" || n.name == "noscript")
            .collect();
        let boundaries = boundaries
            .iter()
            .copied()
            .filter(|&b| !text_only.iter().any(|t| b > t.end && b < t.close))
            .collect();
        ToCome { before, boundaries }
    }

    /// Whether the host `h` holds a place where a part is still to come,
    /// anywhere in it, as the component looks through all of its content.
    pub(crate) fn in_host(&self, nodes: &[Node], h: usize) -> bool {
        let host = &nodes[h];
        if self.before[host.last + 1] > self.before[h + 1] {
            return true;
        }
        let first = self.boundaries.partition_point(|&b| b <= host.end);
        self.boundaries.get(first).is_some_and(|&b| b < host.close)
    }
}

/// What the template does to the markup in the host `h`: what the syntax in
/// its own text does, and what the Thymeleaf attributes, Razor's
/// `<partial>` and the directives on its own nodes do.
/// `is_part` says whether a node is one of the host's parts.
///
/// A condition or a loop on a node decides. Markup from another file fills,
/// beside what is written out, and decides as well when it goes in a part or
/// in place of one, or a part is in what it takes the place of: a label with
/// `th:replace` is a placeholder for another file's label, and a field in an
/// element with `th:insert` or `th:text` is not on the page.
pub(crate) fn templated_host(
    source: &[u16],
    nodes: &[Node],
    own: &[usize],
    text: &[(usize, usize)],
    is_part: &dyn Fn(usize) -> bool,
) -> Template {
    let mut out = Template::default();
    // Whether what stands at `at` is in a text of the host.
    let in_text = |at: usize| {
        own.iter()
            .any(|&m| nodes[m].end < at && at < nodes[m].close && is_text(&nodes[m]))
    };
    for &(a, b) in text {
        let content = &source[a..b];
        for block in template_blocks(content) {
            out.decides |= block.decides;
            if block.adds {
                out.fills.push((a + block.at, in_text(a + block.at)));
            }
        }
        // An expression in JSX or Astro can be a condition: `{open && <p />}`.
        // In a label it is its text, as `has_unknown_markup` reads it.
        for at in expressions(content) {
            let at = a + at;
            let in_label = own
                .iter()
                .any(|&m| nodes[m].end < at && at < nodes[m].close && nodes[m].name == "label");
            out.decides = true;
            out.fills.push((at, in_label || in_text(at)));
        }
    }
    for &n in own {
        let node = &nodes[n];
        let attributes = &node.attributes;
        if has_any(attributes, DIRECTIVES) {
            out.decides = true;
        }
        // Markup in the element, as `th:insert` puts it, is its content, as
        // an include inside it would be (blind tester, 2026-12-18); in an
        // element that has none, as `<input>`, it can only take its place.
        let inside = has_any(attributes, FILLED_INSIDE) && !VOID.contains(&node.name.as_str());
        let instead = node.name == "partial"
            || has_any(attributes, REPLACED)
            || (has_any(attributes, FILLED_INSIDE) && !inside);
        if !inside && !instead && !has_any(attributes, TEXT_INSIDE) {
            continue;
        }
        // What is written in it is a placeholder, and a part there is not
        // what the page gets.
        if own.iter().any(|&m| m > n && m <= node.last && is_part(m)) {
            out.decides = true;
        }
        if instead {
            if is_part(n) {
                out.replaced.push(n);
            }
            out.fills.push((node.name_start, in_text(node.name_start)));
        } else if inside {
            out.fills
                .push((node.end, is_text(node) || in_text(node.end)));
        }
    }
    out
}

/// Whether the node is one of the parts, by their selectors as [`parse`]
/// read them.
pub(crate) fn is_any_part<'a>(
    nodes: &'a [Node],
    host: usize,
    parsed: &'a [Option<Vec<Complex>>],
) -> impl Fn(usize) -> bool + 'a {
    move |n| {
        parsed
            .iter()
            .flatten()
            .any(|list| matches(nodes, n, host, list))
    }
}

pub(crate) fn check_parts(source: &[u16], vocabulary: &Vocabulary, nodes: &[Node]) -> Vec<Finding> {
    // Only the hosts that have a part with `unique` can give a finding, and
    // only those that appear in the text.
    let unique = |parts: &[Part]| parts.iter().any(|p| p.unique);
    let present = |name: &str| contains_str(source, name);
    let elements: Vec<&Element> = vocabulary
        .elements
        .iter()
        .filter(|e| unique(&e.parts) && present(&e.tag))
        .collect();
    let classes: Vec<&Class> = vocabulary
        .classes
        .iter()
        .filter(|c| unique(&c.parts) && present(&c.name))
        .collect();
    if elements.is_empty() && classes.is_empty() {
        return Vec::new();
    }
    let mut hosts: Vec<Host> = Vec::new();
    for e in elements {
        let tag = e.tag.clone();
        hosts.push(Host {
            name: format!("<{}>", e.tag),
            element: true,
            link: &e.link,
            parts: &e.parts,
            is: Box::new(move |n: &Node| n.name == tag),
        });
    }
    for c in classes {
        let name = c.name.clone();
        hosts.push(Host {
            name: c.name.clone(),
            element: false,
            link: &c.link,
            parts: &c.parts,
            is: Box::new(move |n: &Node| has_class_exact(n, &name)),
        });
    }

    let mut out = Vec::new();
    let mut reported = std::collections::HashSet::new();
    for host in &hosts {
        let parsed: Vec<Option<Vec<Complex>>> =
            host.parts.iter().map(|p| parse(&p.selector)).collect();
        for h in (0..nodes.len()).filter(|&h| (host.is)(&nodes[h])) {
            let Some((own, range)) = host_content(source, nodes, h, &*host.is) else {
                continue;
            };
            // An include adds, and never takes away a part written out.
            if templated_host(source, nodes, &own, &range, &is_any_part(nodes, h, &parsed))
                .decides_a_part()
            {
                continue;
            }
            for (k, part) in host.parts.iter().enumerate() {
                if !part.unique {
                    continue;
                }
                let Some(list) = &parsed[k] else {
                    continue;
                };
                let hits: Vec<usize> = own
                    .iter()
                    .copied()
                    .filter(|&n| matches(nodes, n, h, list))
                    .collect();
                for &n in hits.iter().skip(1) {
                    let node = &nodes[n];
                    // Nested hosts with the same part, like the class and the
                    // element in `<lt-session-timeout>`, report the same node
                    // only once.
                    if !reported.insert(node.name_start) {
                        continue;
                    }
                    out.push(Finding {
                        start: node.name_start,
                        end: node.name_end,
                        severity: Severity::Warning,
                        link: host.link.to_string(),
                        message: format!(
                            "{} has the part \"{}\" more than once. {} {}",
                            host.name,
                            part.name,
                            if host.element {
                                "The web component only uses the first one, and this one is left out."
                            } else {
                                "It must appear once."
                            },
                            first_sentence(&part.description)
                        )
                        .trim_end()
                        .to_string(),
                        fix: None,
                        rule: "part-repeated",
                    });
                }
            }
        }
    }
    out
}

/// `invalid-class-value` on a part: a value the stylesheet does not have, for
/// an attribute it reads on the part itself, as `data-align="right"` on a
/// cell in `lt-table`.
///
/// A class of the app's own on the part can be what reads the value. A class
/// on the host or a row cannot be told from one that styles the table, as
/// `w-full` does, so only the style sheets, when they are given, can say that
/// something reads the value there: a selector that asks for it.
pub(crate) fn check_part_values(
    source: &[u16],
    vocabulary: &Vocabulary,
    nodes: &[Node],
    styles: Option<&Styles>,
) -> Vec<Finding> {
    let mut out = Vec::new();
    for class in &vocabulary.classes {
        if class.parts.iter().all(|p| p.attributes.is_empty()) || !contains_str(source, &class.name)
        {
            continue;
        }
        let is_host = |n: &Node| has_class_exact(n, &class.name);
        for h in (0..nodes.len()).filter(|&h| is_host(&nodes[h])) {
            let Some((own, _)) = host_content(source, nodes, h, &is_host) else {
                continue;
            };
            for part in class.parts.iter().filter(|p| !p.attributes.is_empty()) {
                let Some(list) = parse(&part.selector) else {
                    continue;
                };
                for &n in own.iter().filter(|&&n| matches(nodes, n, h, &list)) {
                    if has_own_class(&nodes[n].attributes) {
                        continue;
                    }
                    for (name, takes) in &part.attributes {
                        let Some(a) = value(&nodes[n], name) else {
                            continue;
                        };
                        let Some(written) = a.non_empty_value() else {
                            continue;
                        };
                        let read_by_the_page = || {
                            styles.is_some_and(|s| {
                                s.values.contains(&(name.clone(), Some(lossy(written))))
                            })
                        };
                        if is_templated_value(written)
                            || takes
                                .values
                                .iter()
                                .chain(&takes.default_value)
                                .any(|v| equals(written, v))
                            || read_by_the_page()
                        {
                            continue;
                        }
                        let default = match &takes.default_value {
                            Some(d) => format!(", and {d} without the attribute"),
                            None => String::new(),
                        };
                        out.push(Finding {
                            start: a.start,
                            end: a.value_end,
                            severity: Severity::Warning,
                            link: class.link.clone(),
                            message: format!(
                                "{name} cannot be \"{}\" on <{}> in {}. Valid values: {}{default}.",
                                lossy(written),
                                nodes[n].name,
                                class.name,
                                takes.values.join(", ")
                            ),
                            fix: None,
                            rule: "invalid-class-value",
                        });
                    }
                }
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_hosts_in_hosts_are_gone_through_in_a_time_that_grows_with_their_square() {
        // Each host looked at every node in it, and up from each to the
        // host: for fields that never close, each in the one before, the
        // cube of their number. Now each host goes through what is its own
        // and passes over what is in the hosts in it. Its text is still read
        // to its end, which takes in the hosts in it: the square. Eight times
        // the hosts take about 64 times as long; the cube took 300 and more.
        let time = |n: usize| {
            let source = utf16(&"<lt-field>".repeat(n));
            let nodes = crate::references::tree(&source, Reading::Template);
            let is_host = |node: &Node| node.name == "lt-field";
            let started = std::time::Instant::now();
            for h in 0..nodes.len() {
                std::hint::black_box(host_content(&source, &nodes, h, &is_host));
            }
            started.elapsed()
        };
        let (mut once, mut eight_times) = (std::time::Duration::MAX, std::time::Duration::MAX);
        for _ in 0..2 {
            once = once.min(time(500)).min(time(500));
            eight_times = eight_times.min(time(4000));
        }
        let growth = eight_times.as_secs_f64() / once.as_secs_f64();
        assert!(
            growth < 150.0,
            "eight times the hosts took {growth:.1} times as long: {once:?} and {eight_times:?}"
        );
    }

    #[test]
    fn reads_every_selector_in_the_manifest() {
        let v = crate::manifest::for_tests();
        let selectors: Vec<&str> = v
            .elements
            .iter()
            .flat_map(|e| e.parts.iter())
            .chain(v.classes.iter().flat_map(|c| c.parts.iter()))
            .map(|p| p.selector.as_str())
            .collect();
        assert!(
            selectors.len() > 50,
            "found only {} selectors",
            selectors.len()
        );
        for s in selectors {
            assert!(parse(s).is_some(), "does not understand \"{s}\"");
        }
    }

    #[test]
    fn refuses_what_it_does_not_know() {
        for s in ["a ~ b", "a + b", "a:hover", "[a$='x']", ":is(a)", "a >", ""] {
            assert!(parse(s).is_none(), "should have refused \"{s}\"");
        }
    }

    fn rules(html: &str) -> Vec<String> {
        let v = crate::manifest::for_tests();
        check_parts(
            &utf16(html),
            &v,
            &crate::references::tree(&utf16(html), Reading::Template),
        )
        .into_iter()
        .map(|f| f.message)
        .collect()
    }

    #[test]
    fn two_controls_in_a_field() {
        let found = rules(r#"<lt-field><label>Navn</label><input><input></lt-field>"#);
        assert_eq!(found.len(), 1, "{found:?}");
        assert!(found[0].starts_with("<lt-field> has the part \"control\""));
    }

    #[test]
    fn a_field_inside_a_field_is_its_own() {
        assert!(rules(r#"<lt-field><label>A</label><input><lt-field><label>B</label><input></lt-field></lt-field>"#).is_empty());
    }

    #[test]
    fn only_unique_parts_are_reported() {
        // The buttons in the panel belong to the menu, and a split button is correct.
        assert!(rules(r#"<lt-popover><button>Lagre</button><button aria-controls="m">v</button><ul class="lt-popover" id="m"><li><button>A</button></li></ul></lt-popover>"#).is_empty());
        // Several headings in a dialog are content.
        assert!(rules(r#"<lt-dialog><dialog aria-label="Innstillinger"><h2>Lyd</h2><h2>Bilde</h2></dialog></lt-dialog>"#).is_empty());
        // Each help text in its own field in a fieldset.
        assert!(rules(r#"<fieldset class="lt-fieldset"><legend class="lt-legend">Adresse</legend><label>Gate</label><input><p class="lt-help-text">A</p><label>Postnummer</label><input><p class="lt-help-text">B</p></fieldset>"#).is_empty());
        assert_eq!(
            rules(r#"<lt-dialog><dialog></dialog><dialog></dialog></lt-dialog>"#).len(),
            1
        );
    }

    #[test]
    fn a_nested_host_reports_a_node_once() {
        // In the manifest no two nested hosts have the same part with
        // `unique`. Here the class in the dialog gets it too, so the two overlap.
        let mut v = (*crate::manifest::for_tests()).clone();
        for c in v
            .classes
            .iter_mut()
            .filter(|c| c.name == "lt-session-timeout__dialog")
        {
            for p in c.parts.iter_mut().filter(|p| p.name == "text") {
                p.unique = true;
            }
        }
        let html = r#"<lt-session-timeout class="lt-session-timeout"><dialog class="lt-session-timeout__dialog"><p class="lt-session-timeout__text">A</p><p class="lt-session-timeout__text">B</p></dialog></lt-session-timeout>"#;
        let found = check_parts(
            &utf16(html),
            &v,
            &crate::references::tree(&utf16(html), Reading::Template),
        );
        assert_eq!(found.len(), 1, "{found:?}");
    }

    #[test]
    fn what_a_template_hides_or_decides_does_not_count() {
        assert!(rules(
            r#"<lt-field><label>A</label><input><template><input></template></lt-field>"#
        )
        .is_empty());
        assert!(
            rules(r#"<lt-field><label>A</label>{lang ? <textarea /> : <input />}</lt-field>"#)
                .is_empty()
        );
        assert!(rules(r#"<lt-field><label>A</label><input v-if="kort"><textarea v-else></textarea></lt-field>"#).is_empty());
    }

    #[test]
    fn braces_and_words_that_are_not_templates_do_not_silence_it() {
        // `{n}` in an attribute value on the host, `nav-form` which looks like
        // `v-for`, an email address that looks like `@if`, and an expression
        // after the closing tag.
        let html = r#"<lt-suggestion count-one="{n} hits"><input class="nav-form" data-on:input="$n > 0 && go({a: 1})"><input><p>kontakt@ifi.uio.no</p></lt-suggestion>
<lt-field><label>A</label><input><input></lt-field>
{error && <p>Error</p>}"#;
        assert_eq!(rules(html).len(), 2, "{:?}", rules(html));
    }

    #[test]
    fn a_spinner_is_not_a_second_status() {
        assert!(rules(r#"<lt-suggestion><label>A</label><input><ul class="lt-suggestion__list"></ul><span role="status"></span><span class="lt-spinner" role="status" aria-label="Henter"></span></lt-suggestion>"#).is_empty());
    }

    #[test]
    fn type_is_compared_without_case() {
        assert!(rules(r#"<lt-field><input type="HIDDEN" name="x"><input type="checkbox" name="y"><label>A</label></lt-field>"#).is_empty());
    }

    #[test]
    fn says_nothing_when_a_template_decides() {
        assert!(rules("<lt-field><label>A</label>{{if .Lang}}<textarea></textarea>{{else}}<input>{{end}}</lt-field>").is_empty());
    }

    #[test]
    fn classes_have_parts_too() {
        assert_eq!(rules(r#"<table class="lt-table"><caption>A</caption><caption>B</caption><thead></thead><tbody></tbody></table>"#).len(), 1);
        assert!(rules(r#"<div class="lt-card"><h3 class="lt-card__title">A</h3><div class="lt-card"><h3 class="lt-card__title">B</h3></div></div>"#).is_empty());
    }
}
