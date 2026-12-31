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
//! not count. A loop, an `if`/`else`, a `v-if`, a `th:if` or an expression
//! in `{…}` decides only whether what it holds is there: two parts, one in
//! each branch, are one on the page, but one written out and one in a
//! condition, or two in the same branch, are two ([`Template::together`]).
//! An include, as `th:replace` or `{{ template }}`, can only add one.
//!
//! The selectors are read by a small selector reader with exactly what the
//! manifest uses: tag, class, attribute with `=`, `^=` and the `i` flag,
//! `:not()` with a compound selector, `:scope`, child (`>`), descendant and
//! comma. A selector it does not understand is skipped rather than giving a
//! finding it cannot stand behind.

use std::collections::HashSet;

use crate::diagnose::{has_own_class, is_templated_value, template_blocks, Nest, Opens};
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

/// The attributes a selector asks about, `class` for a class: what a spread
/// or a binding can give a node, so that only the page says whether it is
/// the part.
fn asked(list: &[Complex]) -> Vec<String> {
    fn of(t: &Test, out: &mut Vec<String>) {
        match t {
            Test::Class(_) => out.push("class".into()),
            Test::Attribute(name, _) => out.push(name.clone()),
            Test::Not(inner) => inner.iter().for_each(|t| of(t, out)),
            Test::Tag(_) | Test::Scope => {}
        }
    }
    let mut out = Vec::new();
    for c in list {
        for t in c.compounds.iter().flatten() {
            of(t, &mut out);
        }
    }
    out.sort();
    out.dedup();
    out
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
/// still wrong. A condition or a loop only decides whether what it holds is
/// on the page, and how many times: what it holds is read as markup, and a
/// rule about one part judges it as written (the owner, 2026-12-29). Read as
/// deciding the whole host, a `th:if` on a help text, or `{{if .E}}` round
/// an error text, silenced the label with the wrong `for` beside it (blind
/// testers, 2026-12-17 and 2026-12-18). Only a rule about two parts at once,
/// as two error texts, asks whether they are on the page together
/// ([`Template::together`]).
#[derive(Clone, Debug, Default)]
pub(crate) struct Template {
    /// Whether the template decides the element itself: syntax where the
    /// name of an element is, as `<lt-tabs${inner}>`, which can be another
    /// host. Then no rule judges the host.
    pub decides: bool,
    /// Where markup from another file or an expression can come, in the
    /// source, and whether it stands in a text, as a paragraph, a button, a
    /// heading or a help text, where it is a text and no part.
    pub fills: Vec<(usize, Within)>,
    /// The parts another file takes the place of, as a label with
    /// `th:replace`: what is written there is a placeholder.
    pub replaced: Vec<usize>,
    /// The nodes that are not on the page, as ranges of indices: what
    /// `th:replace` takes the place of, and what is in an element whose
    /// content `th:insert`, `th:utext` or `th:text` replaces.
    pub placeholders: Vec<(usize, usize)>,
    /// Where markup may be left out or repeated, in the source.
    pub regions: Vec<Region>,
}

/// A part of a host where the template decides whether markup is there:
/// the body of a loop, a branch of a condition, or code.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct Region {
    pub from: usize,
    pub to: usize,
    pub opens: Opens,
    /// Whether what is in it is on the page together, as in a branch of a
    /// condition or the body of a loop. Not in code, as `{a ? <b/> : <c/>}`,
    /// nor where the end is not found.
    pub together: bool,
}

/// Where what the template puts in stands, which decides what it can be.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub(crate) enum Within {
    /// Where any part can stand.
    Markup,
    /// In a paragraph or a list item, which hold the link of a tab list or
    /// the label of a field, but no heading: a `<p>` ends before one. An
    /// include or an expression there can write those parts, since whether
    /// an expression is markup depends on its value, as Django's
    /// `SafeString`, Go's `template.HTML` and Rails' `html_safe` are, and
    /// not on its syntax (third disproof, 2026-12-29).
    Paragraph,
    /// In a text, as a button, a link, a heading or a help text, where it
    /// is a text or an icon and no part.
    Text,
}

impl Template {
    /// Whether what the template puts in can be a part that is missing.
    pub(crate) fn can_give_a_part(&self) -> bool {
        self.fills.iter().any(|&(_, within)| within != Within::Text)
    }

    /// Whether what the template puts in can be a heading, which no
    /// paragraph holds.
    pub(crate) fn can_give_a_heading(&self) -> bool {
        self.fills
            .iter()
            .any(|&(_, within)| within == Within::Markup)
    }

    /// Whether markup can come inside the node, and give it a name: any in
    /// an element named by its content, and outside a text or a paragraph
    /// in any other.
    pub(crate) fn fills_in(&self, node: &Node, by_content: bool) -> bool {
        self.fills.iter().any(|&(at, within)| {
            node.end <= at
                && at < node.close.max(node.end + 1)
                && (by_content || within == Within::Markup)
        })
    }

    /// Whether the node is not on the page, but stands for what another file
    /// or an expression puts there.
    pub(crate) fn is_placeholder(&self, n: usize) -> bool {
        self.placeholders.iter().any(|&(a, b)| a <= n && n <= b)
    }

    /// Whether the template may leave the node out or repeat it.
    pub(crate) fn maybe(&self, node: &Node) -> bool {
        self.regions
            .iter()
            .any(|r| r.from <= node.name_start && node.name_start < r.to)
    }

    /// The regions the node is in, from the outermost, as indices in
    /// `regions`.
    pub(crate) fn chain(&self, node: &Node) -> Vec<usize> {
        let mut out: Vec<usize> = (0..self.regions.len())
            .filter(|&r| {
                self.regions[r].from <= node.name_start && node.name_start < self.regions[r].to
            })
            .collect();
        out.sort_by_key(|&r| {
            (
                std::cmp::Reverse(self.regions[r].to - self.regions[r].from),
                r,
            )
        });
        out
    }

    /// Whether two nodes in these chains of regions are on the page
    /// together whenever both can be: every region round one is round the
    /// other too, and the smallest region round both keeps what it holds
    /// together, as a branch or the body of a loop. One written out and one
    /// in a condition are, and so are one in a branch and one in a condition
    /// in that branch, but not one in each branch. Nothing in a region kept
    /// to be written elsewhere is.
    pub(crate) fn together_in(&self, a: &[usize], b: &[usize]) -> bool {
        if a.iter()
            .chain(b)
            .any(|&r| self.regions[r].opens == Opens::Apart)
        {
            return false;
        }
        let (short, long) = if a.len() <= b.len() { (a, b) } else { (b, a) };
        long[..short.len()] == *short && short.last().is_none_or(|&r| self.regions[r].together)
    }

    /// The stretches of text kept to be written elsewhere, as a macro, Go's
    /// `{{define}}` or a block `set`, sorted and joined, for [`in_spans`]:
    /// a node then finds whether it is on the page where it stands without
    /// looking at every region.
    pub(crate) fn apart_spans(&self) -> Vec<(usize, usize)> {
        let mut spans: Vec<(usize, usize)> = self
            .regions
            .iter()
            .filter(|r| r.opens == Opens::Apart)
            .map(|r| (r.from, r.to))
            .collect();
        spans.sort_unstable();
        let mut out: Vec<(usize, usize)> = Vec::with_capacity(spans.len());
        for (from, to) in spans {
            match out.last_mut() {
                Some(last) if from <= last.1 => last.1 = last.1.max(to),
                _ => out.push((from, to)),
            }
        }
        out
    }

    /// Whether the two nodes are on the page together whenever both can be,
    /// as [`Template::together_in`] says.
    pub(crate) fn together(&self, a: &Node, b: &Node) -> bool {
        self.together_in(&self.chain(a), &self.chain(b))
    }
}

/// Where each `{` in the content closes, counting the braces in between,
/// found in one pass: `{a ? <b /> : <c />}` in JSX and Astro, and a block in
/// Razor. Looked for from each brace, an unclosed `@if (x) {` read the rest
/// of the text once for every `@` (disproof, 2026-12-29).
fn brace_ends(content: &[u16]) -> std::collections::HashMap<usize, usize> {
    let mut out = std::collections::HashMap::new();
    let mut open = Vec::new();
    for (k, &c) in content.iter().enumerate() {
        if c == b'{' as u16 {
            open.push(k);
        } else if c == b'}' as u16 {
            if let Some(o) = open.pop() {
                out.insert(o, k);
            }
        }
    }
    out
}

/// The branches of a Razor statement written with braces, as
/// `@if (x) { … } else if (y) { … } else { … }`, `@foreach (…) { … }` or
/// `@{ … }`, from the `@` at `at`: each brace and where it closes. Empty
/// when it is not written with braces, as Blade's `@if($x) … @endif`, or a
/// brace does not close. Angular's `@if (x) { … } @else { … }` and
/// `@for (…) { … } @empty { … }` are read the same way.
fn razor_branches(
    content: &[u16],
    ends: &std::collections::HashMap<usize, usize>,
    at: usize,
) -> Vec<(usize, usize)> {
    let skip_spaces = |mut i: usize| {
        while content.get(i).is_some_and(|&c| is_space(c)) {
            i += 1;
        }
        i
    };
    // The word, and the parenthesis after it.
    let after_parenthesis = |mut i: usize| {
        while content
            .get(i)
            .is_some_and(|&c| c < 128 && (c as u8).is_ascii_alphanumeric())
        {
            i += 1;
        }
        i = skip_spaces(i);
        if content.get(i) == Some(&(b'(' as u16)) {
            let mut depth = 0usize;
            while let Some(&c) = content.get(i) {
                if c == b'(' as u16 {
                    depth += 1;
                } else if c == b')' as u16 {
                    depth -= 1;
                    if depth == 0 {
                        return Some(skip_spaces(i + 1));
                    }
                }
                i += 1;
            }
            return None;
        }
        Some(i)
    };
    let mut out = Vec::new();
    let Some(mut i) = after_parenthesis(at + 1) else {
        return out;
    };
    loop {
        let opens =
            content.get(i) == Some(&(b'{' as u16)) && content.get(i + 1) != Some(&(b'{' as u16));
        if !opens {
            return out;
        }
        let Some(&close) = ends.get(&i) else {
            return Vec::new();
        };
        out.push((i, close + 1));
        let mut next = skip_spaces(close + 1);
        if content.get(next) == Some(&(b'@' as u16)) {
            next += 1;
        }
        let word: String = lossy(&content[next..(next + 7).min(content.len())])
            .chars()
            .take_while(char::is_ascii_alphabetic)
            .collect();
        if !matches!(word.as_str(), "else" | "catch" | "finally" | "empty") {
            return out;
        }
        match after_parenthesis(next) {
            // `else if (y) {`: the word after `else`, and its parenthesis.
            Some(j) if content.get(j) != Some(&(b'{' as u16)) => match after_parenthesis(j) {
                Some(k) => i = k,
                None => return out,
            },
            Some(j) => i = j,
            None => return out,
        }
    }
}

/// Whether Razor's `@{ … }` at `at` writes markup another file or a call
/// gives: a partial, a component, `Html.Raw`, or `@:`. Markup written in it
/// is read as nodes. Other code writes nothing (blind tester, 2026-12-18).
fn razor_code_adds(content: &[u16], from: usize, to: usize) -> bool {
    let code = lossy(&content[from..to]);
    [
        "Render",
        "Partial",
        "Html.",
        "Component",
        "Write",
        "@:",
        "await",
    ]
    .iter()
    .any(|w| code.contains(w))
}

/// The elements whose content is a text, where what the template puts in is
/// a text or an icon and no part: the help and error texts too.
fn is_text(node: &Node) -> bool {
    matches!(
        node.name.as_str(),
        "button"
            | "a"
            | "h1"
            | "h2"
            | "h3"
            | "h4"
            | "h5"
            | "h6"
            | "option"
            | "legend"
            | "caption"
            | "title"
    ) || has_class(node, |c| {
        equals(c, "lt-help-text") || equals(c, "lt-error-text")
    })
}

/// Where in the host the node's content is, for what the template puts in
/// it: a text ([`is_text`]), a paragraph or a list item, or anywhere.
fn within_node(node: &Node) -> Within {
    if is_text(node) {
        Within::Text
    } else if matches!(node.name.as_str(), "p" | "li") {
        Within::Paragraph
    } else {
        Within::Markup
    }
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
/// Thymeleaf's conditions and loop, and Spring Security's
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
    "data-th-if",
    "data-th-unless",
    "data-th-each",
    "data-th-switch",
    "data-th-case",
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
/// written in it: a fragment, HTML from `th:utext`, written unescaped, the
/// content page's fragment in a layout, or HTML from a binding, as Vue's
/// `v-html`, Alpine's `x-html` and Angular's `[innerHTML]`.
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
    "v-html",
    "x-html",
    "[innerhtml]",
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

/// Whether the node loads markup from the server as soon as the page is
/// there, which can be any part of the host it is in: htmx's
/// `hx-trigger="load"`, and Datastar's `data-on-load` and `data-init`.
pub(crate) fn loads_markup(node: &Node) -> bool {
    node.attributes.iter().any(|a| {
        let name = lossy(&a.name).to_ascii_lowercase();
        (name == "hx-trigger" && a.value.as_ref().is_some_and(|v| contains_ci(v, "load")))
            || name.starts_with("data-on-load")
            || name.starts_with("data-on:load")
            || name.starts_with("data-init")
    })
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

/// A tag with a prefix, as `<th:block th:if="…">`, `<c:forEach>` or
/// `<form:label>`: a name HTML does not know, so no element in the tree,
/// which the template engine reads. Where it begins and ends, its name in
/// small letters, and its text.
#[derive(Debug)]
struct Prefixed {
    start: usize,
    end: usize,
    name: String,
    tag: String,
}

/// What a tag with a prefix does to what it holds.
enum Does {
    /// Leaves it out or repeats it, as `<th:block th:each>` or `<c:if>`.
    Holds(Opens, bool),
    /// Writes markup, as a tag from a library, `<form:label>`.
    Writes,
    /// Writes markup in place of what it holds, as `<th:block th:replace>`.
    WritesInstead,
    /// Takes away what it holds, as `<th:block th:remove="all">`.
    Hides,
    Nothing,
}

impl Prefixed {
    fn has(&self, attributes: &[&str]) -> bool {
        attributes
            .iter()
            .any(|a| self.tag.contains(&format!(" {a}=")) || self.tag.contains(&format!("\n{a}=")))
    }

    fn does(&self) -> Does {
        let loops = self.has(&["th:each"]);
        let conditions = self.has(&["th:if", "th:unless", "th:case"]);
        match self.name.as_str() {
            "th:block" if self.has(&["th:replace", "th:insert", "th:include", "th:utext"]) => {
                Does::WritesInstead
            }
            "th:block" if self.has(&["th:text"]) || removes(&self.tag) => Does::Hides,
            "th:block" if loops => Does::Holds(Opens::Loop, !conditions),
            "th:block" if conditions => Does::Holds(Opens::Condition, true),
            "th:block" | "c:choose" | "c:param" | "c:catch" | "c:remove" | "c:redirect"
            | "fmt:setlocale" | "fmt:setbundle" | "fmt:param" => Does::Nothing,
            "c:if" | "c:when" | "c:otherwise" | "sec:authorize" => {
                Does::Holds(Opens::Condition, true)
            }
            "c:foreach" | "c:fortokens" | "ui:repeat" => Does::Holds(Opens::Loop, true),
            "c:set" => Does::Holds(Opens::Apart, false),
            _ => Does::Writes,
        }
    }
}

/// The text of a tag with each run of blanks as one space, and none round
/// an `=`, so that `th:if = "…"` and a tab before it read as ` th:if="…"`.
fn spaced(tag: &str) -> String {
    let words: Vec<&str> = tag.split_whitespace().collect();
    words.join(" ").replace(" =", "=").replace("= ", "=")
}

/// Whether the text of a tag has `th:remove` with a value that takes away
/// what the tag holds: `all`, `body` or `all-but-first`, which Thymeleaf's
/// natural templates write round a mock-up.
fn removes(tag: &str) -> bool {
    ["all", "body", "all-but-first"].iter().any(|v| {
        tag.contains(&format!("th:remove=\"{v}\"")) || tag.contains(&format!("th:remove='{v}'"))
    })
}

/// The tags with a prefix in `content`, which begins at `offset` in the
/// source: each one that ends, in `done`, with where its end tag ends, or
/// where it ends itself when it closes with `/>`. Those still open stay in
/// `open`, since a host's text is cut by the hosts in it.
fn prefixed_tags(
    content: &[u16],
    offset: usize,
    open: &mut Vec<Prefixed>,
    done: &mut Vec<(Prefixed, Option<usize>)>,
) {
    let mut i = 0;
    while i + 3 < content.len() {
        if content[i] != LT {
            i += 1;
            continue;
        }
        let closing = content[i + 1] == SLASH;
        let from = i + 1 + usize::from(closing);
        let mut j = from;
        while content.get(j).is_some_and(|&c| is_name_char(c)) {
            j += 1;
        }
        let prefixed = j > from
            && is_ascii_letter(content[from])
            && content.get(j) == Some(&(b':' as u16))
            && content.get(j + 1).is_some_and(|&c| is_ascii_letter(c));
        if !prefixed {
            i += 1;
            continue;
        }
        j += 1;
        while content
            .get(j)
            .is_some_and(|&c| is_name_char(c) || c == b'.' as u16 || c == b'_' as u16)
        {
            j += 1;
        }
        let name = lossy(&content[from..j]).to_ascii_lowercase();
        let Some(gt) = find_unit(content, j, GT) else {
            return;
        };
        if closing {
            if let Some(k) = open.iter().rposition(|t| t.name == name) {
                let tag = open.remove(k);
                // What opened in it and did not end, ends with it.
                done.extend(open.drain(k..).map(|t| (t, None)));
                done.push((tag, Some(offset + gt + 1)));
            }
        } else {
            let tag = Prefixed {
                start: offset + i,
                end: offset + gt,
                name,
                tag: spaced(&lossy(&content[i..gt])),
            };
            if content[gt - 1] == SLASH {
                let end = tag.end;
                done.push((tag, Some(end)));
            } else {
                open.push(tag);
            }
        }
        i = gt + 1;
    }
}

/// The directives that repeat their element: Vue's, Angular's and
/// Thymeleaf's loops. The others in [`DIRECTIVES`] leave it out or keep it.
const LOOPS: &[&str] = &["v-for", "*ngfor", "th:each", "data-th-each"];

/// Whether `at` is in one of the sorted, joined `spans`.
pub(crate) fn in_spans(spans: &[(usize, usize)], at: usize) -> bool {
    let i = spans.partition_point(|&(from, _)| from <= at);
    i > 0 && at < spans[i - 1].1
}

/// What the template does to the markup in the host `h`: what the syntax in
/// its own text does, and what the Thymeleaf attributes, Razor's
/// `<partial>` and the directives on its own nodes do.
/// `is_part` says whether a node is one of the host's parts.
///
/// A condition or a loop, in the text or as a directive on a node, gives a
/// region: what is in it is read as markup, and may be left out or
/// repeated. Markup from another file fills, beside what is written out;
/// what it goes in or takes the place of is a placeholder, and not on the
/// page: a label with `th:replace` is a placeholder for another file's
/// label, and a field in an element with `th:insert` or `th:text` is not
/// there.
pub(crate) fn templated_host(
    source: &[u16],
    nodes: &[Node],
    own: &[usize],
    text: &[(usize, usize)],
    is_part: &dyn Fn(usize) -> bool,
    page: bool,
) -> Template {
    let mut out = Template::default();
    // Where what stands at `at` is: in a text of the host, in a paragraph
    // or a list item, or neither.
    let texts: Vec<(usize, Within)> = own
        .iter()
        .map(|&m| (m, within_node(&nodes[m])))
        .filter(|&(_, w)| w != Within::Markup)
        .collect();
    let labels: Vec<usize> = own
        .iter()
        .copied()
        .filter(|&m| nodes[m].name == "label")
        .collect();
    let in_text = |at: usize| {
        texts
            .iter()
            .filter(|&&(m, _)| nodes[m].end < at && at < nodes[m].close)
            .map(|&(_, w)| w)
            .max()
            .unwrap_or(Within::Markup)
    };
    let (Some(&(first, _)), Some(&(_, last))) = (text.first(), text.last()) else {
        return out;
    };
    // The syntax that nests, to be matched below in the order of the text.
    let mut nesting: Vec<(usize, Nest)> = Vec::new();
    // The tags with a prefix, as `<th:block>` or `<c:if>`, which are no
    // elements in HTML and are read here, open across the texts.
    let mut prefixed: Vec<Prefixed> = Vec::new();
    let mut done: Vec<(Prefixed, Option<usize>)> = Vec::new();
    for &(a, b) in text {
        let content = &source[a..b];
        let ends = brace_ends(content);
        // The braces of Razor's statements, which are no expressions, and
        // where each statement is, from its `@` to its last brace.
        let mut razor_braces: Vec<usize> = Vec::new();
        let mut statements: Vec<(usize, usize)> = Vec::new();
        let mut unclosed = false;
        for block in template_blocks(content) {
            let at = a + block.at;
            let mut adds = block.adds;
            if block.nest == Nest::Element {
                out.decides = true;
            }
            // Razor's and Angular's statements are written with braces, and
            // each brace is a branch, or the body of a loop. A branch after
            // the first, as `} @else {` or Angular's `@case`, is read with
            // the statement it is in.
            let is_razor = content[block.at] == b'@' as u16 && block.decides;
            if is_razor
                && block.nest == Nest::Mid
                && statements
                    .iter()
                    .any(|&(f, t)| f < block.at && block.at < t)
            {
                continue;
            }
            let branches = if is_razor {
                razor_branches(content, &ends, block.at)
            } else {
                Vec::new()
            };
            if let (Nest::Open(opens), Some(&(_, end))) = (block.nest, branches.last()) {
                let code = content.get(block.at + 1) == Some(&(b'{' as u16));
                // Only one case of a switch runs, and C#'s `case 1:` is no
                // brace of its own.
                let switch =
                    lossy(&content[block.at + 1..(block.at + 7).min(content.len())]) == "switch";
                if code {
                    let (from, to) = branches[0];
                    adds = razor_code_adds(content, from, to);
                }
                statements.push((block.at, end));
                for (k, &(from, to)) in branches.iter().enumerate() {
                    razor_braces.push(from);
                    out.regions.push(Region {
                        from: a + from,
                        to: a + to,
                        // `@empty` after a loop runs once, when it has
                        // nothing to loop over.
                        opens: if k > 0 && opens == Opens::Loop {
                            Opens::Condition
                        } else {
                            opens
                        },
                        together: !code && !switch && opens != Opens::Code,
                    });
                }
            } else if block.decides {
                nesting.push((at, block.nest));
            }
            if adds {
                out.fills.push((at, in_text(at)));
            }
        }
        // An expression in JSX or Astro can be a condition, `{open && <p />}`,
        // or a loop, `{items.map(…)}`: code, whose markup may be left out or
        // repeated. In a label it is its text, as `has_unknown_markup` reads
        // it. Svelte's blocks nest as the others do.
        for at in expressions(content) {
            if razor_braces.contains(&at) {
                continue;
            }
            let next = content.get(at + 1).copied().unwrap_or(0);
            if next == b'#' as u16 {
                continue;
            }
            if next == b':' as u16 {
                nesting.push((a + at, Nest::Mid));
                continue;
            }
            if next == b'/' as u16 && content.get(at + 2) != Some(&(b'*' as u16)) {
                nesting.push((a + at, Nest::Close));
                continue;
            }
            let closes = ends.get(&at);
            let end = closes.map_or(last, |e| a + e + 1);
            let absolute = a + at;
            let in_label = labels
                .iter()
                .any(|&m| nodes[m].end < absolute && absolute < nodes[m].close);
            // What follows a brace that never closes is one region, from
            // the first, as in `matched_regions`.
            let known = closes.is_some() || !unclosed;
            unclosed |= closes.is_none();
            if known && content[at..(end - a).min(content.len())].contains(&LT) {
                let looped = lossy(&content[at..(end - a).min(content.len())]).contains(".map(");
                out.regions.push(Region {
                    from: absolute,
                    to: end,
                    opens: if looped { Opens::Loop } else { Opens::Code },
                    together: false,
                });
            }
            let within = if in_label {
                Within::Text
            } else {
                in_text(absolute)
            };
            out.fills.push((absolute, within));
        }
        // On the page the server sent, no tag has a prefix left.
        if !page {
            prefixed_tags(content, a, &mut prefixed, &mut done);
        }
    }
    done.extend(prefixed.into_iter().map(|tag| (tag, None)));
    for (tag, close) in done {
        let to = close.unwrap_or(last);
        let within = |n: &usize| tag.end < nodes[*n].name_start && nodes[*n].name_start < to;
        let mut inside = own.iter().copied().filter(within);
        let inner = inside
            .next()
            .map(|first| (first, inside.next_back().unwrap_or(first)));
        match tag.does() {
            Does::Holds(opens, together) => out.regions.push(Region {
                from: tag.start,
                to,
                opens,
                together: together && close.is_some(),
            }),
            Does::Writes => out.fills.push((tag.start, in_text(tag.start))),
            Does::WritesInstead => {
                out.fills.push((tag.start, in_text(tag.start)));
                out.placeholders.extend(inner);
            }
            Does::Hides => out.placeholders.extend(inner),
            Does::Nothing => {}
        }
    }
    out.regions.extend(matched_regions(&nesting, first, last));
    // On the page the server sent, a macro or a snippet is text, and its
    // markup is there.
    if page {
        for r in &mut out.regions {
            if r.opens == Opens::Apart {
                r.opens = Opens::Code;
            }
        }
    }
    for &n in own {
        let node = &nodes[n];
        let attributes = &node.attributes;
        let to = node.after.max(node.end + 1);
        // A loop with a condition on the same element, as `th:each` with
        // `th:if`, writes only the passes the condition lets through.
        let looped = has_any(attributes, LOOPS);
        let directives = attributes
            .iter()
            .filter(|a| DIRECTIVES.iter().any(|d| equals(&a.name, d)))
            .count();
        if directives > 0 {
            out.regions.push(Region {
                from: node.name_start,
                to,
                opens: if looped {
                    Opens::Loop
                } else {
                    Opens::Condition
                },
                together: !looped || directives == 1,
            });
        }
        // Angular writes what is in an `<ng-template>` only where it is
        // asked for, as the else of `*ngIf`. With a structural directive,
        // which is what Angular makes of `*ngIf`, `*ngFor` and `*ngSwitchCase`,
        // it is written where it stands, as a condition or a loop.
        if node.name == "ng-template" && !page {
            let directive = |names: &[&str]| {
                attributes
                    .iter()
                    .any(|a| names.iter().any(|name| equals(&lowercase(&a.name), name)))
            };
            let opens = if directive(&["[ngforof]"]) {
                Opens::Loop
            } else if directive(&["[ngif]", "[ngswitchcase]", "ngswitchdefault"]) {
                Opens::Condition
            } else {
                Opens::Apart
            };
            out.regions.push(Region {
                from: node.name_start,
                to,
                opens,
                together: opens != Opens::Apart,
            });
        }
        // `th:remove` takes away the mock-up of a natural template: the
        // element and what is in it, only what is in it, or all but its
        // first child. Its value from an expression may do either.
        match attributes
            .iter()
            .filter(|_| !page)
            .find(|a| equals(&a.name, "th:remove") || equals(&a.name, "data-th-remove"))
            .and_then(|a| a.value.as_ref())
            .map(|v| lossy(v).trim().to_ascii_lowercase())
            .as_deref()
        {
            Some("all") => out.placeholders.push((n, node.last)),
            Some("body") if node.last > n => out.placeholders.push((n + 1, node.last)),
            Some("all-but-first") if node.last > n => {
                let second = nodes[n + 1].last + 1;
                if second <= node.last {
                    out.placeholders.push((second, node.last));
                }
            }
            Some("tag" | "none" | "all-but-first" | "body") | None => {}
            Some(_) => out.regions.push(Region {
                from: node.name_start,
                to,
                opens: Opens::Condition,
                together: true,
            }),
        }
        // Markup in the element, as `th:insert` puts it, is its content, as
        // an include inside it would be (blind tester, 2026-12-18); in an
        // element that has none, as `<input>`, it can only take its place.
        let inside = has_any(attributes, FILLED_INSIDE) && !VOID.contains(&node.name.as_str());
        let instead = node.name == "partial"
            || has_any(attributes, REPLACED)
            || (has_any(attributes, FILLED_INSIDE) && !inside);
        let text_inside = has_any(attributes, TEXT_INSIDE) && !VOID.contains(&node.name.as_str());
        if instead {
            out.placeholders.push((n, node.last));
            if is_part(n) {
                out.replaced.push(n);
            }
            out.fills.push((node.name_start, in_text(node.name_start)));
        } else if inside || text_inside {
            if node.last > n {
                out.placeholders.push((n + 1, node.last));
            }
            if inside {
                out.fills
                    .push((node.end, within_node(node).max(in_text(node.end))));
            }
        }
    }
    out
}

/// What the template does to the markup of the whole text, as
/// [`templated_host`] reads a host's: the regions it may leave out or
/// repeat, outside any `<template>`.
pub(crate) fn templated_text(source: &[u16], nodes: &[Node]) -> Template {
    let own: Vec<usize> = (0..nodes.len())
        .filter(|&n| !nodes[n].in_template)
        .collect();
    templated_host(source, nodes, &own, &[(0, source.len())], &|_| false, false)
}

/// The regions the syntax that nests gives, matched as the languages nest
/// it, from the host's text between `first` and `last`. A branch runs from
/// where it opens to the next branch or the end; a loop's body to its end.
/// From the first that opens and never closes to the end of the host, the
/// markup is not known to be together. A branch or an end with nothing open in the
/// host belongs to a condition round the host, and everything in the host
/// may then be left out.
fn matched_regions(nesting: &[(usize, Nest)], first: usize, last: usize) -> Vec<Region> {
    let mut out = Vec::new();
    // What is open: where its branch began, and what it is.
    let mut open: Vec<(usize, Opens)> = Vec::new();
    let mut outside = false;
    // The blocks of the text come before Svelte's `{:else}` and `{/if}`.
    let mut nesting = nesting.to_vec();
    nesting.sort_by_key(|&(at, _)| at);
    for (at, nest) in nesting {
        match nest {
            Nest::Open(opens) => open.push((at, opens)),
            Nest::Mid => match open.last_mut() {
                Some((from, opens)) => {
                    out.push(Region {
                        from: *from,
                        to: at,
                        opens: *opens,
                        together: !matches!(*opens, Opens::Code | Opens::Apart),
                    });
                    *from = at;
                    // The else of a loop runs once, when there is nothing to
                    // loop over: Go's `{{else}}` after `{{range}}`, Django's
                    // `{% empty %}`, Blade's `@empty`.
                    if *opens == Opens::Loop {
                        *opens = Opens::Condition;
                    }
                }
                None => outside = true,
            },
            Nest::Close => match open.pop() {
                Some((from, opens)) => out.push(Region {
                    from,
                    to: at,
                    opens,
                    together: !matches!(opens, Opens::Code | Opens::Apart),
                }),
                None => outside = true,
            },
            Nest::Flat | Nest::Element => {}
        }
    }
    // From the first that does not close, nothing is known: one region,
    // and not one in each of thousands (disproof, 2026-12-29).
    if let Some(&(from, _)) = open.first() {
        out.push(Region {
            from,
            to: last,
            opens: Opens::Code,
            together: false,
        });
    }
    if outside {
        out.push(Region {
            from: first,
            to: last,
            opens: Opens::Code,
            together: false,
        });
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

pub(crate) fn check_parts(
    source: &[u16],
    vocabulary: &Vocabulary,
    nodes: &[Node],
    page: bool,
) -> Vec<Finding> {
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
            let template = templated_host(
                source,
                nodes,
                &own,
                &range,
                &is_any_part(nodes, h, &parsed),
                page,
            );
            if template.decides {
                continue;
            }
            for (k, part) in host.parts.iter().enumerate() {
                if !part.unique {
                    continue;
                }
                let Some(list) = &parsed[k] else {
                    continue;
                };
                // Not a node a spread or a binding may make another, as
                // `<input {...suggestion.value}>`, which gives type="hidden".
                let names = asked(list);
                let names: Vec<&str> = names.iter().map(String::as_str).collect();
                let hits: Vec<usize> = own
                    .iter()
                    .copied()
                    .filter(|&n| {
                        !template.is_placeholder(n)
                            && matches(nodes, n, h, list)
                            && !crate::diagnose::may_be_given(&nodes[n], &names)
                    })
                    .collect();
                // A part is a second one when it is on the page together with
                // one before it: of two in one branch, or one written out and
                // one in a condition, but not of one in each branch. The
                // chains of regions before it are kept, and each prefix of
                // them, so that the regions are gone through once for each
                // part, and not once for each two (disproof, 2026-12-29).
                // A prefix is known by its length and its last region.
                let key = |c: &[usize]| (c.len(), c.last().copied());
                let mut before: HashSet<(usize, Option<usize>)> = HashSet::new();
                let mut prefixes: HashSet<(usize, Option<usize>)> = HashSet::new();
                for &n in &hits {
                    let node = &nodes[n];
                    let chain = template.chain(node);
                    let keeps =
                        |c: &[usize]| c.last().is_none_or(|&r| template.regions[r].together);
                    let apart = chain
                        .iter()
                        .any(|&r| template.regions[r].opens == Opens::Apart);
                    let second = !apart
                        && ((0..=chain.len())
                            .any(|l| before.contains(&key(&chain[..l])) && keeps(&chain[..l]))
                            || (prefixes.contains(&key(&chain)) && keeps(&chain)));
                    if !apart {
                        for l in 0..=chain.len() {
                            prefixes.insert(key(&chain[..l]));
                        }
                        before.insert(key(&chain));
                    }
                    if !second {
                        continue;
                    }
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
    fn parts_in_branches_are_gone_through_in_a_time_that_grows_with_their_square() {
        // Each part was held against every part before it, and each time
        // against every region: the cube of their number, so that 4000
        // error texts in `{{if}}…{{else}}…{{end}}` in one field took minutes.
        // And each `@if (x) {` that never closes gave a region to the end,
        // inside each other (disproof, 2026-12-29).
        let v = crate::manifest::for_tests();
        for (file, piece) in [
            ("a.tmpl", "{{if .A}}<p class=\"lt-error-text\">a</p>{{else}}<p class=\"lt-error-text\">b</p>{{end}}"),
            ("a.cshtml", "@if (a) { <p class=\"lt-error-text\">a</p> } else { <p class=\"lt-error-text\">b</p> }"),
            ("a.cshtml", "@if (a) { <p class=\"lt-error-text\">a</p>"),
            ("a.tsx", "{a ? <p className=\"lt-error-text\">a</p> : <p className=\"lt-error-text\">b</p>}"),
        ] {
            let time = |n: usize| {
                let source = utf16(&format!("<lt-field>{}</lt-field>", piece.repeat(n)));
                let nodes = crate::references::tree(&source, Reading::of(file));
                let started = std::time::Instant::now();
                std::hint::black_box(check_parts(&source, &v, &nodes, false));
                started.elapsed()
            };
            let (mut once, mut eight_times) = (std::time::Duration::MAX, std::time::Duration::MAX);
            for _ in 0..2 {
                once = once.min(time(100)).min(time(100));
                eight_times = eight_times.min(time(800));
            }
            let growth = eight_times.as_secs_f64() / once.as_secs_f64();
            assert!(
                growth < 150.0,
                "{file}: eight times the parts took {growth:.1} times as long: {once:?} and {eight_times:?}"
            );
        }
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
            false,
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
            false,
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
