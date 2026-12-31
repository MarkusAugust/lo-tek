//! The elements of a text, built from its tags: which element each tag opens
//! in, and which elements a tag closes.
//!
//! A whole page is built as the HTML standard's tree construction builds it,
//! which Chromium follows (13.2.6, "Tree construction"). The check read the
//! tags as they were written, and disagreed with the browser on valid HTML
//! and on broken HTML both (blind tester, 2026-12-17):
//! - `<p class="lt-error-text"><div>x</div>`: the `<div>` closes the
//!   paragraph, which is then empty, and the check counted "x" as its text.
//! - `<span><div></span>x</div>`: `</span>` closes nothing, since a `<div>`
//!   is open in it, and the check closed both.
//! - `<p><b id="x">a<p>b`: the browser opens a copy of the `<b>` in the
//!   second paragraph, with the same id, and the check saw one.
//! - `<form>` in a `<form>`, and `<select>` in a `<select>`, are left out.
//! - In SVG and MathML a `<p>` or a `<div>` ends the SVG, and a `<title>` or
//!   a `<foreignObject>` holds HTML.
//! - `<table><caption class="lt-error-text"><tr><td>x`: the `<tr>` closes
//!   the caption, as it closes a column group, and an `<rt>` closes an
//!   `<rb>`. Each end tag the browser implies was asked of Chromium on
//!   2026-12-29, in `tests/as_the_browser_builds.rs`.
//!
//! What is not built: the insertion modes of a table (a misplaced element is
//! moved before the table there), `<head>` and `<frameset>`. An element is
//! where its tags are in those cases, as before. Built near enough for the
//! ids and the texts, and not node for node: the copies the adoption agency
//! makes are counted and not built, and the special element moves into the
//! element round the formatting one (the browser puts it in the copies of
//! those between); `</form>` closes what is open in the form, where the
//! browser only takes the form off; and `<title>` in MathML or `<mi>` in
//! SVG count as letting HTML in, as they do in the other language.
//!
//! A template, and a component a compiler reads, are built from the tags as
//! written. A template can open an element in one branch of an `{{if}}` and
//! close it after the `{{end}}`, and the browser then gets one of the two;
//! read with these rules, an element left open in one branch swallowed the
//! rest of the file.

use crate::diagnose::{read_attributes, ReadAttribute, TagEnds};
use crate::references::{integration_point, name_of, self_closing, tag_at, Item, Node, VOID};
use crate::text::*;
use crate::types::Reading;

/// The elements the standard calls special (13.2.4.2). An end tag for
/// another element stops at one: `</span>` closes nothing while a `<div>` in
/// the `<span>` is open.
const SPECIAL: &[&str] = &[
    "address",
    "applet",
    "area",
    "article",
    "aside",
    "base",
    "basefont",
    "bgsound",
    "blockquote",
    "body",
    "br",
    "button",
    "caption",
    "center",
    "col",
    "colgroup",
    "dd",
    "details",
    "dir",
    "div",
    "dl",
    "dt",
    "embed",
    "fieldset",
    "figcaption",
    "figure",
    "footer",
    "form",
    "frame",
    "frameset",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "head",
    "header",
    "hgroup",
    "hr",
    "html",
    "iframe",
    "img",
    "input",
    "keygen",
    "li",
    "link",
    "listing",
    "main",
    "marquee",
    "menu",
    "meta",
    "nav",
    "noembed",
    "noframes",
    "noscript",
    "object",
    "ol",
    "p",
    "param",
    "plaintext",
    "pre",
    "script",
    "search",
    "section",
    "select",
    "source",
    "style",
    "summary",
    "table",
    "tbody",
    "td",
    "template",
    "textarea",
    "tfoot",
    "th",
    "thead",
    "title",
    "tr",
    "track",
    "ul",
    "wbr",
    "xmp",
];

/// The elements in SVG and MathML that are special too: those HTML or text
/// can be written in.
fn foreign_special(name: &str) -> bool {
    matches!(
        name,
        "mi" | "mo" | "mn" | "ms" | "mtext" | "annotation-xml" | "foreignobject" | "desc" | "title"
    )
}

/// A start tag of one of these closes a `<p>` that is open, in "button
/// scope". `<table>` does too, except on a page without `<!doctype html>`.
const CLOSES_P: &[&str] = &[
    "address",
    "article",
    "aside",
    "blockquote",
    "center",
    "details",
    "dialog",
    "dir",
    "div",
    "dl",
    "fieldset",
    "figcaption",
    "figure",
    "footer",
    "form",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "header",
    "hgroup",
    "hr",
    "listing",
    "main",
    "menu",
    "nav",
    "ol",
    "p",
    "plaintext",
    "pre",
    "search",
    "section",
    "summary",
    "table",
    "ul",
    "xmp",
    "li",
    "dd",
    "dt",
];

const HEADINGS: &[&str] = &["h1", "h2", "h3", "h4", "h5", "h6"];

/// The formatting elements: closed in the wrong place, they are copied, and
/// the copy has the same attributes, the id too.
const FORMATTING: &[&str] = &[
    "a", "b", "big", "code", "em", "font", "i", "nobr", "s", "small", "strike", "strong", "tt", "u",
];

/// Elements that end the formatting elements opened outside them: one opened
/// before is not copied into them.
const MARKERS: &[&str] = &[
    "applet", "caption", "marquee", "object", "td", "th", "template",
];

/// End tags that close their element only when it is open in scope, and are
/// left out when it is not.
const BLOCKS: &[&str] = &[
    "address",
    "applet",
    "article",
    "aside",
    "blockquote",
    "button",
    "caption",
    "center",
    "colgroup",
    "details",
    "dialog",
    "dir",
    "div",
    "dl",
    "fieldset",
    "figcaption",
    "figure",
    "footer",
    "header",
    "hgroup",
    "listing",
    "main",
    "marquee",
    "menu",
    "nav",
    "object",
    "ol",
    "pre",
    "search",
    "section",
    "select",
    "summary",
    "table",
    "tbody",
    "td",
    "template",
    "tfoot",
    "th",
    "thead",
    "tr",
    "ul",
];

/// Start tags that do not open the formatting elements again first: those
/// that end a paragraph, those of a table, and those of the head.
const NOT_REOPENING: &[&str] = &[
    "address",
    "article",
    "aside",
    "base",
    "basefont",
    "bgsound",
    "blockquote",
    "body",
    "caption",
    "center",
    "col",
    "colgroup",
    "dd",
    "details",
    "dialog",
    "dir",
    "div",
    "dl",
    "dt",
    "fieldset",
    "figcaption",
    "figure",
    "footer",
    "form",
    "frame",
    "frameset",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "head",
    "header",
    "hgroup",
    "hr",
    "html",
    "iframe",
    "li",
    "link",
    "listing",
    "main",
    "menu",
    "meta",
    "nav",
    "noembed",
    "noframes",
    "ol",
    "p",
    "plaintext",
    "pre",
    "script",
    "search",
    "section",
    "style",
    "summary",
    "table",
    "tbody",
    "td",
    "template",
    "textarea",
    "tfoot",
    "th",
    "thead",
    "title",
    "tr",
    "ul",
];

/// Start tags that end SVG and MathML: the browser closes the elements there
/// and reads the tag as HTML (13.2.6.5). `<font>` too, with `color`, `face`
/// or `size`.
pub(crate) const BREAKOUT: &[&str] = &[
    "b",
    "big",
    "blockquote",
    "body",
    "br",
    "center",
    "code",
    "dd",
    "div",
    "dl",
    "dt",
    "em",
    "embed",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "head",
    "hr",
    "i",
    "img",
    "li",
    "listing",
    "menu",
    "meta",
    "nobr",
    "ol",
    "p",
    "pre",
    "ruby",
    "s",
    "small",
    "span",
    "strong",
    "strike",
    "sub",
    "sup",
    "table",
    "tt",
    "u",
    "ul",
    "var",
];

/// Whether a start tag ends SVG and MathML, see [`BREAKOUT`].
pub(crate) fn breaks_out(name: &str, attributes: &[ReadAttribute]) -> bool {
    BREAKOUT.contains(&name)
        || (name == "font"
            && attributes
                .iter()
                .any(|a| ["color", "face", "size"].iter().any(|n| equals(&a.name, n))))
}

/// The value of `encoding`, which says whether an `<annotation-xml>` holds
/// HTML.
fn encoding(attributes: &[ReadAttribute]) -> String {
    attributes
        .iter()
        .find(|a| equals(&a.name, "encoding"))
        .and_then(|a| a.value.as_deref())
        .map(|v| lossy(&lowercase(v)))
        .unwrap_or_default()
}

#[derive(Clone, Copy, PartialEq)]
enum Scope {
    Default,
    ListItem,
    Button,
    Table,
}

struct Builder<'a> {
    source: &'a [u16],
    /// On a page, the text `source` was made from by `page_source`, which
    /// blanks comments and the doctype: a text of whitespace is told apart
    /// from a comment there, and the doctype read.
    original: Option<&'a [u16]>,
    /// Built as the browser builds a page, see the top of this file.
    page: bool,
    /// A page without `<!doctype html>`, where `<table>` does not close a
    /// `<p>`.
    quirks: bool,
    nodes: Vec<Node>,
    items: Vec<Item>,
    stack: Vec<usize>,
    /// The formatting elements open or still to be opened again, and `None`
    /// for a marker, as the standard's list of active formatting elements.
    formatting: Vec<Option<usize>>,
    /// The `<form>` open, outside a `<template>`: a second one is left out.
    form: Option<usize>,
    /// How many copies are made still: see [`Builder::reopen`].
    copies_left: usize,
    /// Whether each node is open, and how many of each name in HTML are:
    /// looking through the open elements for each start tag was the square
    /// of how deep they nest, 14 seconds for 40,000 `<div>` left open.
    is_open: Vec<bool>,
    counts: std::collections::HashMap<String, usize>,
    /// A hash of the name and attributes of each formatting element, for
    /// [`Builder::noahs_ark`].
    keys: Vec<u64>,
}

impl Builder<'_> {
    fn set_key(&mut self, n: usize, key: u64) {
        if self.keys.len() <= n {
            self.keys.resize(n + 1, 0);
        }
        self.keys[n] = key;
    }

    fn push_open(&mut self, n: usize) {
        self.stack.push(n);
        if self.is_open.len() <= n {
            self.is_open.resize(n + 1, false);
        }
        self.is_open[n] = true;
        if !self.nodes[n].foreign {
            *self.counts.entry(self.nodes[n].name.clone()).or_default() += 1;
        }
    }

    /// Takes the open elements from `from` to `to` in the stack off it.
    fn take_off(&mut self, from: usize, to: usize) -> Vec<usize> {
        let taken: Vec<usize> = self.stack.drain(from..to).collect();
        for &n in &taken {
            self.is_open[n] = false;
            if !self.nodes[n].foreign {
                if let Some(c) = self.counts.get_mut(&self.nodes[n].name) {
                    *c -= 1;
                }
            }
        }
        taken
    }

    /// Whether an element of any of the names is open in HTML.
    fn any_open(&self, names: &[&str]) -> bool {
        names
            .iter()
            .any(|n| self.counts.get(*n).is_some_and(|&c| c > 0))
    }

    /// Whether the element at `k` in the stack is outside an open
    /// `<select>`: a tag in the select does not close it. `<hr>` and `<div>`
    /// may stand in a select, and closed a `<p>` round it.
    fn outside_select(&self, k: usize) -> bool {
        self.any_open(&["select"])
            && self.stack[k + 1..]
                .iter()
                .any(|&n| self.html(n, &["select"]))
    }

    fn html(&self, n: usize, names: &[&str]) -> bool {
        !self.nodes[n].foreign && names.contains(&self.nodes[n].name.as_str())
    }

    fn is_special(&self, n: usize) -> bool {
        let node = &self.nodes[n];
        if node.foreign {
            foreign_special(&node.name)
        } else {
            SPECIAL.contains(&node.name.as_str())
        }
    }

    /// Where in the open elements the nearest that passes `test` is, when it
    /// is open in `scope`: no element that ends the scope is open inside it.
    fn in_scope(&self, test: impl Fn(usize) -> bool, scope: Scope) -> Option<usize> {
        for (k, &n) in self.stack.iter().enumerate().rev() {
            if test(n) {
                return Some(k);
            }
            let node = &self.nodes[n];
            let name = node.name.as_str();
            let ends = match scope {
                Scope::Table => !node.foreign && matches!(name, "html" | "table" | "template"),
                _ => {
                    (node.foreign && foreign_special(name))
                        || (!node.foreign
                            && (matches!(
                                name,
                                "applet"
                                    | "caption"
                                    | "html"
                                    | "table"
                                    | "td"
                                    | "th"
                                    | "marquee"
                                    | "object"
                                    | "template"
                            ) || (scope == Scope::ListItem && matches!(name, "ol" | "ul"))
                                || (scope == Scope::Button && name == "button")))
                }
            };
            if ends {
                return None;
            }
        }
        None
    }

    fn open(&self, names: &'static [&'static str], scope: Scope) -> Option<usize> {
        if !self.any_open(names) {
            return None;
        }
        self.in_scope(|n| self.html(n, names), scope)
    }

    /// Closes the open elements from `at` in the stack up. Their content
    /// ends at `close`, and the first ends at `after`.
    fn close_from(&mut self, at: usize, close: usize, after: usize) {
        let last = self.nodes.len() - 1;
        for (k, &open) in self.stack[at..].iter().enumerate() {
            let node = &mut self.nodes[open];
            node.last = last;
            node.close = close;
            node.after = if k == 0 { after } else { close };
        }
        let closed = self.take_off(at, self.stack.len());
        if self.page && closed.iter().any(|&n| self.html(n, MARKERS)) {
            // The formatting elements opened in a cell are not opened again
            // after it.
            while let Some(entry) = self.formatting.pop() {
                if entry.is_none() {
                    break;
                }
            }
        }
    }

    /// Closes a `<p>` open in button scope, before a tag at `lt`.
    fn close_p(&mut self, lt: usize) {
        if let Some(k) = self.open(&["p"], Scope::Button) {
            if !self.outside_select(k) {
                self.close_from(k, lt, lt);
            }
        }
    }

    /// Closes the nearest open `<li>`, or `<dd>` and `<dt>`, that no other
    /// special element than an `<address>`, a `<div>` or a `<p>` is open in.
    fn close_item(&mut self, names: &'static [&'static str], lt: usize) {
        if !self.any_open(names) {
            return;
        }
        for k in (0..self.stack.len()).rev() {
            let n = self.stack[k];
            if self.html(n, names) {
                if !self.outside_select(k) {
                    self.close_from(k, lt, lt);
                }
                return;
            }
            if self.is_special(n) && !self.html(n, &["address", "div", "p"]) {
                return;
            }
        }
    }

    fn template_open(&self) -> bool {
        self.any_open(&["template"])
    }

    /// Before a formatting element is added: of three already there with
    /// its name and attributes since the last marker, the first is dropped,
    /// as the standard's "Noah's Ark" clause says. Without it,
    /// `<b><b><b>…` with a hundred tags was copied a hundred times at every
    /// paragraph.
    fn noahs_ark(&mut self, n: usize) {
        use std::hash::{Hash, Hasher};
        let mut pairs: Vec<(&Utf16, &Option<Utf16>)> = self.nodes[n]
            .attributes
            .iter()
            .map(|a| (&a.name, &a.value))
            .collect();
        pairs.sort();
        let mut hasher = std::collections::hash_map::DefaultHasher::new();
        (&self.nodes[n].name, pairs).hash(&mut hasher);
        let key = hasher.finish();
        self.set_key(n, key);
        let same = |a: &Node, b: &Node| {
            a.name == b.name
                && a.attributes.len() == b.attributes.len()
                && a.attributes.iter().all(|x| {
                    b.attributes
                        .iter()
                        .any(|y| x.name == y.name && x.value == y.value)
                })
        };
        let alike: Vec<usize> = self
            .formatting
            .iter()
            .rev()
            .take_while(|e| e.is_some())
            .flatten()
            .copied()
            .filter(|&m| self.keys.get(m) == Some(&key))
            .filter(|&m| same(&self.nodes[m], &self.nodes[n]))
            .collect();
        if alike.len() >= 3 {
            let earliest = alike[alike.len() - 1];
            self.formatting.retain(|&e| e != Some(earliest));
        }
    }

    /// Opens again the formatting elements that were closed while they were
    /// still in effect, each as a copy of the one written: `<p><b id="x">a<p>b`
    /// has a `<b id="x">` in each paragraph.
    ///
    /// No more copies are made than the page has characters. The browser
    /// makes them all, and 1000 `<b>` before 1000 `<p>`, 22 kB, were a
    /// million elements and two seconds; a real page has far fewer.
    ///
    /// A copy points at the tag written for its name and attributes, and its
    /// content begins at `at`, where it is made.
    fn reopen(&mut self, at: usize) {
        let Some(&Some(last)) = self.formatting.last() else {
            return;
        };
        if self.copies_left == 0 || self.is_open.get(last) == Some(&true) {
            return;
        }
        let mut from = self.formatting.len() - 1;
        while from > 0 {
            match self.formatting[from - 1] {
                Some(n) if self.is_open.get(n) != Some(&true) => from -= 1,
                _ => break,
            }
        }
        for k in from..self.formatting.len() {
            let Some(original) = self.formatting[k] else {
                continue;
            };
            let parent = self.stack.last().copied();
            let o = &self.nodes[original];
            let copy = Node {
                name: o.name.clone(),
                name_start: o.name_start,
                name_end: o.name_end,
                end: at.saturating_sub(1).max(o.end),
                last: self.nodes.len(),
                close: self.source.len(),
                after: self.source.len(),
                in_template: o.in_template,
                attributes: o.attributes.clone(),
                parent,
                foreign: false,
                copies: 0,
                copy_of: Some(o.copy_of.unwrap_or(original)),
            };
            self.nodes.push(copy);
            let index = self.nodes.len() - 1;
            if let Some(&key) = self.keys.get(original) {
                self.set_key(index, key);
            }
            self.items.push(Item::Element(index));
            self.push_open(index);
            self.formatting[k] = Some(index);
            self.copies_left = self.copies_left.saturating_sub(1);
        }
    }

    /// The end tag of a formatting element, `name`, at `lt`: the standard's
    /// adoption agency algorithm, as far as the elements and their ids go.
    /// When a special element is open in the formatting element, as a `<p>`
    /// in `<b><p>1</b>`, the formatting element is closed before it, the
    /// special element is moved out of it, and the browser puts a copy of
    /// the formatting element in it, one for each special element open
    /// there. The copies are counted in `copies`, for the ids they repeat,
    /// and not built: what was in the special element stays where it was.
    /// Whether the end tag was handled; when not, it is read as any other.
    fn adopt(&mut self, name: &str, lt: usize, after: usize) -> bool {
        let Some(f) = self
            .formatting
            .iter()
            .rev()
            .take_while(|e| e.is_some())
            .flatten()
            .copied()
            .find(|&n| self.nodes[n].name == name)
        else {
            return false;
        };
        let Some(at) = self.stack.iter().rposition(|&n| n == f) else {
            self.formatting.retain(|&e| e != Some(f));
            return true;
        };
        if self.in_scope(|n| n == f, Scope::Default).is_none() {
            return true;
        }
        self.formatting.retain(|&e| e != Some(f));
        let Some(block_at) = (at + 1..self.stack.len()).find(|&k| self.is_special(self.stack[k]))
        else {
            self.close_from(at, lt, after);
            return true;
        };
        let block = self.stack[block_at];
        let blocks = self.stack[block_at..]
            .iter()
            .filter(|&&n| self.is_special(n))
            .take(8)
            .count();
        self.nodes[f].copies += blocks;
        let between: Vec<usize> = self.stack[at + 1..block_at].to_vec();
        // Of the formatting elements between, only the three nearest the
        // special element are copied: the standard drops the rest.
        for &m in between.iter().rev().take(3) {
            if self.formatting.contains(&Some(m)) {
                self.nodes[m].copies += 1;
            }
        }
        // The formatting element, and what is open between it and the
        // special element, end before the special element, which moves into
        // the element they were in.
        let close = self.nodes[block].name_start.saturating_sub(1);
        for &m in &self.stack[at..block_at] {
            let node = &mut self.nodes[m];
            node.last = block - 1;
            node.close = close;
            node.after = close;
        }
        self.nodes[block].parent = at.checked_sub(1).map(|k| self.stack[k]);
        self.take_off(at, block_at);
        let between: std::collections::HashSet<usize> = between.into_iter().collect();
        self.formatting
            .retain(|e| e.is_none_or(|n| !between.contains(&n)));
        true
    }

    /// What a start tag does before its element is made on a page, and
    /// whether it is made at all.
    fn before_start(&mut self, name: &str, lt: usize) -> bool {
        // Left out before it closes anything.
        if name == "form" && self.form.is_some() && !self.template_open() {
            return false;
        }
        if CLOSES_P.contains(&name) && !(name == "table" && self.quirks) {
            self.close_p(lt);
        }
        // A tag of the table closes a caption, and anything but a <col> a
        // column group (13.2.6.4.11 and 13.2.6.4.12).
        if matches!(
            name,
            "caption" | "col" | "colgroup" | "tbody" | "td" | "tfoot" | "th" | "thead" | "tr"
        ) {
            if let Some(k) = self.open(&["caption"], Scope::Table) {
                self.close_from(k, lt, lt);
            }
        }
        if !matches!(name, "col" | "template")
            && self
                .stack
                .last()
                .is_some_and(|&top| self.html(top, &["colgroup"]))
        {
            self.close_from(self.stack.len() - 1, lt, lt);
        }
        match name {
            "html" | "body" if self.any_open(&[name]) => return false,
            "head" if self.any_open(&["body"]) => return false,
            "body" => {
                if let Some(k) = self
                    .any_open(&["head"])
                    .then(|| self.stack.iter().position(|&n| self.html(n, &["head"])))
                    .flatten()
                {
                    self.close_from(k, lt, lt);
                }
            }
            _ if HEADINGS.contains(&name) => {
                if self
                    .stack
                    .last()
                    .is_some_and(|&top| self.html(top, HEADINGS))
                {
                    self.close_from(self.stack.len() - 1, lt, lt);
                }
            }
            "li" => self.close_item(&["li"], lt),
            "dd" | "dt" => self.close_item(&["dd", "dt"], lt),
            "button" => {
                if let Some(k) = self.open(&["button"], Scope::Default) {
                    if !self.outside_select(k) {
                        self.close_from(k, lt, lt);
                    }
                }
            }
            // An <hr> in a select ends the option or group it is in.
            "hr" if self.any_open(&["select"]) => {
                for closes in ["option", "optgroup"] {
                    if self
                        .stack
                        .last()
                        .is_some_and(|&top| self.html(top, &[closes]))
                    {
                        self.close_from(self.stack.len() - 1, lt, lt);
                    }
                }
            }
            "a" => {
                let open = self
                    .formatting
                    .iter()
                    .rev()
                    .take_while(|e| e.is_some())
                    .flatten()
                    .copied()
                    .find(|&n| self.nodes[n].name == "a");
                if let Some(a) = open {
                    self.adopt("a", lt, lt);
                    self.formatting.retain(|&e| e != Some(a));
                    if let Some(k) = self.stack.iter().position(|&n| n == a) {
                        self.close_from(k, lt, lt);
                    }
                }
            }
            "nobr" => {
                self.reopen(lt);
                if self.open(&["nobr"], Scope::Default).is_some() {
                    self.adopt("nobr", lt, lt);
                }
            }
            "select" => {
                if let Some(k) = self.open(&["select"], Scope::Default) {
                    self.close_from(k, lt, lt);
                    return false;
                }
            }
            "option" | "optgroup" => {
                if self
                    .stack
                    .last()
                    .is_some_and(|&top| self.html(top, &["option"]))
                {
                    self.close_from(self.stack.len() - 1, lt, lt);
                }
            }
            // In a <ruby>, the end tags HTML implies (13.2.6.3), and that of
            // an <rtc> only before an <rb> or another <rtc>.
            "rb" | "rtc" | "rp" | "rt" if self.open(&["ruby"], Scope::Default).is_some() => {
                const IMPLIED: &[&str] = &[
                    "dd", "dt", "li", "optgroup", "option", "p", "rb", "rp", "rt", "rtc",
                ];
                let implied = if matches!(name, "rb" | "rtc") {
                    IMPLIED
                } else {
                    &IMPLIED[..IMPLIED.len() - 1]
                };
                while self
                    .stack
                    .last()
                    .is_some_and(|&top| self.html(top, implied))
                {
                    self.close_from(self.stack.len() - 1, lt, lt);
                }
            }
            "td" | "th" => {
                if let Some(k) = self.open(&["td", "th"], Scope::Table) {
                    self.close_from(k, lt, lt);
                }
            }
            "tr" => {
                if let Some(k) = self.open(&["tr"], Scope::Table) {
                    self.close_from(k, lt, lt);
                }
            }
            "tbody" | "thead" | "tfoot" => {
                if let Some(k) = self.open(&["tbody", "thead", "tfoot"], Scope::Table) {
                    self.close_from(k, lt, lt);
                }
            }
            _ => {}
        }
        if !NOT_REOPENING.contains(&name) {
            self.reopen(lt);
        }
        true
    }

    /// An end tag on a page, at `lt`, that ends at `end`.
    fn end_tag(&mut self, name: &str, lt: usize, end: usize) {
        // In SVG and MathML an end tag closes the nearest element of its
        // name among those open there, and is read as HTML past them.
        if let Some(&top) = self.stack.last() {
            if self.nodes[top].foreign {
                let mut k = self.stack.len() - 1;
                loop {
                    let n = self.stack[k];
                    if !self.nodes[n].foreign {
                        break;
                    }
                    if self.nodes[n].name == name {
                        self.close_from(k, lt, end + 1);
                        return;
                    }
                    if k == 0 {
                        return;
                    }
                    k -= 1;
                }
            }
        }
        let found = match name {
            // The page goes on after them, in the body.
            "html" | "body" | "br" => return,
            "p" => self.open(&["p"], Scope::Button),
            "li" => self.open(&["li"], Scope::ListItem),
            "dd" => self.open(&["dd"], Scope::Default),
            "dt" => self.open(&["dt"], Scope::Default),
            _ if HEADINGS.contains(&name) => self.open(HEADINGS, Scope::Default),
            "form" if !self.template_open() => {
                let form = self.form.take();
                form.and_then(|f| self.in_scope(|n| n == f, Scope::Default))
            }
            "form" => self.open(&["form"], Scope::Default),
            "table" | "tbody" | "thead" | "tfoot" | "tr" | "td" | "th" | "caption" | "colgroup"
            | "template" => self.in_scope(|n| self.html(n, &[name]), Scope::Table),
            _ if BLOCKS.contains(&name) => self.in_scope(|n| self.html(n, &[name]), Scope::Default),
            _ if FORMATTING.contains(&name) && self.adopt(name, lt, end + 1) => return,
            _ => {
                // Any other closes the nearest element of its name, unless
                // a special element is open in it.
                let mut found = None;
                for k in (0..self.stack.len()).rev() {
                    let n = self.stack[k];
                    if self.html(n, &[name]) {
                        found = Some(k);
                        break;
                    }
                    if self.is_special(n) {
                        break;
                    }
                }
                found
            }
        };
        if let Some(k) = found {
            self.close_from(k, lt, end + 1);
        }
    }

    /// An end tag in a template or a component: it closes the nearest
    /// element of its name, and every element opened in it.
    fn end_as_written(&mut self, name: &str, lt: usize, end: usize) {
        if let Some(at) = self.stack.iter().rposition(|&n| self.nodes[n].name == name) {
            self.close_from(at, lt, end + 1);
        }
    }

    /// Whether a start tag `name` is read in SVG or MathML: the current
    /// element is there, and lets no HTML in.
    fn in_foreign(&self, name: &str) -> bool {
        self.stack.last().is_some_and(|&top| {
            let node = &self.nodes[top];
            node.foreign
                && !integration_point(&node.name, &encoding(&node.attributes))
                && !(node.name == "annotation-xml" && name == "svg")
        })
    }

    fn text(&mut self, start: usize, end: usize) {
        // Text opens the formatting elements again, whitespace too, and a
        // comment does not: `<div><b id="x">a</div>` and a line break after
        // it has the `<b>` twice. Not in a raw text element, in SVG or
        // MathML, in a template, or as whitespace in a table.
        let at = self.stack.last().map(|&n| &self.nodes[n]);
        let quiet = at.is_some_and(|n| {
            n.foreign
                || n.in_template
                || matches!(
                    n.name.as_str(),
                    "script"
                        | "style"
                        | "textarea"
                        | "template"
                        | "title"
                        | "xmp"
                        | "iframe"
                        | "noembed"
                        | "noframes"
                        | "plaintext"
                )
        });
        let table = at.is_some_and(|n| {
            !n.foreign
                && matches!(
                    n.name.as_str(),
                    "table" | "tbody" | "thead" | "tfoot" | "tr"
                )
        });
        let written = self.source[start..end].iter().any(|&c| !is_space(c));
        let space = !table && self.original.is_some_and(|o| characters(o, start, end));
        if self.page && !quiet && (written || space) {
            self.reopen(start);
        }
        self.items.push(Item::Text {
            parent: self.stack.last().copied(),
            start,
            end,
        });
    }
}

/// The elements as [`crate::references::tree`] reads them, and the text
/// between them. The one reading of a page's structure in the core: the
/// checks use the elements, and the accessibility tree the text as well.
pub(crate) fn walk(source: &[u16], reading: Reading) -> (Vec<Node>, Vec<Item>) {
    build(source, None, reading, reading.page())
}

/// [`walk`] on a page that `page_source` made from `original`, see
/// [`Builder::original`].
pub(crate) fn walk_page(page: &[u16], original: &[u16]) -> (Vec<Node>, Vec<Item>) {
    build(page, Some(original), Reading::Page, true)
}

/// The elements as the tags are written, also on a page: `<form>` in a
/// `<form>` is there, though the browser leaves it out. For a rule about the
/// markup itself, as `invalid-nesting`.
pub(crate) fn walk_as_written(source: &[u16], reading: Reading) -> (Vec<Node>, Vec<Item>) {
    build(source, None, reading, false)
}

fn build(
    source: &[u16],
    original: Option<&[u16]>,
    reading: Reading,
    page: bool,
) -> (Vec<Node>, Vec<Item>) {
    let mut b = Builder {
        source,
        original,
        page,
        quirks: page && !has_doctype(original.unwrap_or(source)),
        nodes: Vec::new(),
        items: Vec::new(),
        stack: Vec::new(),
        formatting: Vec::new(),
        form: None,
        copies_left: source.len(),
        is_open: Vec::new(),
        counts: std::collections::HashMap::new(),
        keys: Vec::new(),
    };
    let mut text_start = 0;
    let mut ends = TagEnds::default();
    let mut i = 0;
    while i < source.len() {
        let Some((closer, name_start, name_end)) = tag_at(source, i) else {
            i += 1;
            continue;
        };
        let Some(end) = ends.at(source, name_end) else {
            break;
        };
        if i > text_start {
            b.text(text_start, i);
        }
        let lt = i;
        text_start = end + 1;
        i = end + 1;
        let name = name_of(&source[name_start..name_end], reading);
        if closer {
            if page {
                b.end_tag(&name, lt, end);
            } else {
                b.end_as_written(&name, lt, end);
            }
            continue;
        }
        let tag = &source[name_end..end];
        // A compiler closes every tag with a slash, also right after an
        // attribute: `<button {...props}/>`.
        let self_closes = self_closing(tag) || (reading.compiled() && tag.last() == Some(&SLASH));
        let mut attributes = read_attributes(
            if self_closes {
                &tag[..tag.len() - 1]
            } else {
                tag
            },
            name_end,
        );
        // React writes `htmlFor` as `for` and `className` as `class`: the
        // parts are found by their class, and two error texts written with
        // `className` were not two (blind tester, 2026-12-18).
        if reading == Reading::Jsx {
            for a in &mut attributes {
                if equals(&a.name, "htmlfor") {
                    a.name = utf16("for");
                } else if equals(&a.name, "classname") {
                    a.name = utf16("class");
                }
            }
        }
        // In SVG or MathML: the element, or one it is in. Kept for each
        // node, since looking through the open elements for each was the
        // square of how deep they nest.
        let foreign = if page {
            let mut foreign = b.in_foreign(&name);
            if foreign && breaks_out(&name, &attributes) {
                while let Some(&top) = b.stack.last() {
                    if !b.nodes[top].foreign
                        || integration_point(
                            &b.nodes[top].name,
                            &encoding(&b.nodes[top].attributes),
                        )
                    {
                        break;
                    }
                    b.close_from(b.stack.len() - 1, lt, lt);
                }
                foreign = false;
            }
            if !foreign {
                if name == "svg" || name == "math" {
                    b.reopen(lt);
                    foreign = true;
                } else if !b.before_start(&name, lt) {
                    continue;
                }
            }
            foreign
        } else {
            // A `<foreignObject>`, or another element that lets HTML in,
            // holds HTML in a template too: an `<input>` there is a field.
            name == "svg" || name == "math" || b.in_foreign(&name)
        };
        let parent = b.stack.last().copied();
        let in_template = parent.is_some_and(|p| {
            b.nodes[p].in_template || (b.nodes[p].name == "template" && !b.nodes[p].foreign)
        });
        b.nodes.push(Node {
            name_start,
            name_end,
            end,
            last: b.nodes.len(),
            close: source.len(),
            after: source.len(),
            in_template,
            attributes,
            parent,
            foreign,
            copies: 0,
            copy_of: None,
            name,
        });
        let index = b.nodes.len() - 1;
        b.items.push(Item::Element(index));
        let node_name = b.nodes[index].name.clone();
        let node_name = node_name.as_str();
        if page && !foreign {
            if FORMATTING.contains(&node_name) {
                b.noahs_ark(index);
                b.formatting.push(Some(index));
            } else if MARKERS.contains(&node_name) {
                b.formatting.push(None);
            } else if node_name == "form" && !b.template_open() {
                b.form = Some(index);
            }
        }
        // A browser closes a tag with a slash only in SVG and MathML.
        let empty = VOID.contains(&node_name) && !foreign
            || (self_closes && (foreign || reading.compiled()))
            || (!page && VOID.contains(&node_name));
        if empty {
            // Nothing in it: its content ends where it does.
            b.nodes[index].close = end + 1;
            b.nodes[index].after = end + 1;
        } else {
            b.push_open(index);
        }
    }
    // What is still open holds everything after it.
    let last = b.nodes.len().saturating_sub(1);
    for &open in &b.stack {
        b.nodes[open].last = last;
    }
    if source.len() > text_start {
        b.text(text_start, source.len());
    }
    (b.nodes, b.items)
}

/// Whether there are characters in `t[start..end]` other than comments.
fn characters(t: &[u16], start: usize, end: usize) -> bool {
    let mut i = start;
    while i < end {
        match crate::text::comment_at(t, i) {
            Some(after) => i = after,
            None => return true,
        }
    }
    false
}

/// Whether a page begins with `<!doctype`, after whitespace and comments,
/// which a page without is read in quirks mode. `<?xml …?>` before it, as
/// XHTML has, is a comment to HTML.
fn has_doctype(t: &[u16]) -> bool {
    let mut i = 0;
    loop {
        while i < t.len() && (is_space(t[i]) || t[i] == 0xFEFF) {
            i += 1;
        }
        if starts_at_ci(t, i, "<!doctype") {
            return true;
        }
        match crate::text::comment_at(t, i) {
            Some(end) => i = end,
            None => return false,
        }
    }
}
