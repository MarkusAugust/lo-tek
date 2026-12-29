//! The wiring the template must write itself, for the components to work
//! without JavaScript and survive an update from the server.
//!
//! The components never write an id on what the user interacts with: the
//! field, the tabs and the panels. Datastar and idiomorph recognise an
//! element by its id, and an element with an id the server did not send is
//! replaced at the next update, together with focus and what the user typed.
//! What the field needs to have a name without JavaScript, `for` and `id` or
//! the label around the field, is therefore the template's job. The rules
//! here report when it is missing, in markup mode as in page mode, with the
//! same words the components use in the console.
//!
//! Which parts must have an id from the server is in the manifest as
//! `stableId` on the part, so a new part in the metadata is checked without
//! a line here. Each component's own rules, like the tabs and the suggestion
//! list, are under its element name.
//!
//! The rules stay silent where the template decides the value: a bound id
//! (`:id`, `v-bind:id`, `x-bind:id`, `data-attr:id`, `[id]`, `th:id`) or an
//! id with template syntax in it. Then only the server knows what ends up on
//! the page. A loop or an `if` in the host, or a `v-if` on a part, decides
//! only whether what it holds is there, and what it holds is judged as
//! written; a rule about two parts at once asks whether they are there
//! together (the owner, 2026-12-29). Beside an include
//! or an expression, as `th:replace`, `{{ template }}` or `{{ .Input }}`,
//! only the rules about a part that is missing are silent: it can give the
//! part, but not change the label or the field written out. Template syntax
//! in another value of a node, as `value="{{ .Email }}"`, is that value.

use std::collections::HashMap;

use crate::diagnose::{
    attribute, binds, class_from_elsewhere, expression_in_value, flag_as_written, is_spread,
    is_templated, is_templated_value, may_write_on, spread,
};
use crate::parts::{host_content, is_any_part, matches, parse, templated_host};
use crate::references::{decode, fragment, has_class, non_empty, value, within, Node};
use crate::text::*;
use crate::types::*;

const CONTROLS: &[&str] = &["input", "textarea", "select"];

/// What the node says about its id.
enum Id {
    /// No id, and no binding that gives one.
    Missing,
    /// A binding or template syntax gives the id on the page, and only the server knows what.
    Unknown,
    /// An id written out directly.
    Given(Utf16),
    /// The id `asp-for` or `th:field` writes, from the model's name.
    Model(ModelId),
}

/// The id a framework writes on a field from the name in the model, where
/// the name is written out: `asp-for="Address.Street"` or
/// `th:field="*{newsletter}"`.
struct ModelId {
    /// The attribute, as written.
    attribute: &'static str,
    /// The id it writes, or for a Thymeleaf checkbox and radio button the
    /// id before its number.
    id: String,
    /// Whether a number follows: Thymeleaf counts each checkbox and radio
    /// button of the field.
    numbered: bool,
}

impl ModelId {
    /// Whether `for` points at the id. ASP.NET Core puts the prefix of an
    /// editor template, `ViewData.TemplateInfo.HtmlFieldPrefix`, before the
    /// name, which the template does not show.
    fn wired(&self, target: &str) -> bool {
        if self.numbered {
            return target
                .strip_prefix(&self.id)
                .is_some_and(|n| !n.is_empty() && n.chars().all(|c| c.is_ascii_digit()));
        }
        target == self.id
            || (self.attribute == "asp-for" && target.ends_with(&format!("_{}", self.id)))
    }

    /// What the message says the framework writes.
    fn written(&self) -> String {
        if self.numbered {
            format!("id=\"{}1\", or another number,", self.id)
        } else {
            format!("id=\"{}\"", self.id)
        }
    }
}

/// A name in a model, as the frameworks take it: names with dots between
/// them, and an index of digits, as `Items[0].Name`. An index from a
/// variable, as `Items[i]`, is only known on the server.
fn model_path(path: &str) -> bool {
    let mut rest = path;
    let mut first = true;
    while !rest.is_empty() {
        if let Some(r) = rest.strip_prefix('[') {
            let Some((digits, r)) = r.split_once(']') else {
                return false;
            };
            if first || digits.is_empty() || !digits.chars().all(|c| c.is_ascii_digit()) {
                return false;
            }
            rest = r;
        } else {
            let r = if first {
                rest
            } else if let Some(r) = rest.strip_prefix('.') {
                r
            } else {
                return false;
            };
            let len = r
                .find(|c: char| !(c.is_ascii_alphanumeric() || c == '_'))
                .unwrap_or(r.len());
            if len == 0 || r.starts_with(|c: char| c.is_ascii_digit()) {
                return false;
            }
            rest = &r[len..];
        }
        first = false;
    }
    !first
}

/// The id `asp-for` or `th:field` writes on the node, when it can be known.
///
/// ASP.NET Core takes the expression's name, without a leading `Model.`,
/// and `TagBuilder.CreateSanitizedId` replaces each character other than a
/// letter, a digit, `-`, `_` and `:` with `IdAttributeDotReplacement`, `_`
/// unless the app sets another, and a first character that is not a letter
/// with `z`. Documented:
/// https://github.com/dotnet/aspnetcore/blob/main/src/Mvc/Mvc.ViewFeatures/src/Rendering/TagBuilder.cs
///
/// Thymeleaf takes the brackets out of the name (`FieldUtils.idFromName`),
/// and on a checkbox and a radio button adds a number it counts for each
/// id in the page, from 1 (`AbstractSpringFieldTagProcessor.computeId` with
/// `sequence`, which `SpringInputCheckboxFieldTagProcessor` and
/// `SpringInputRadioFieldTagProcessor` ask for). Documented:
/// https://github.com/thymeleaf/thymeleaf/blob/3.1-master/lib/thymeleaf-spring6/src/main/java/org/thymeleaf/spring6/processor/AbstractSpringFieldTagProcessor.java
/// and
/// https://github.com/thymeleaf/thymeleaf/blob/3.1-master/lib/thymeleaf-spring6/src/main/java/org/thymeleaf/spring6/util/FieldUtils.java
fn model_id(node: &Node) -> Option<ModelId> {
    if let Some(v) = plain_value(node, "asp-for") {
        let text = lossy(trimmed(v));
        let text = text.strip_prefix('@').unwrap_or(&text);
        let name = text.strip_prefix("Model.").unwrap_or(text);
        if !model_path(name) {
            return None;
        }
        let id: String = name
            .chars()
            .enumerate()
            .map(|(k, c)| match c {
                c if k == 0 && !c.is_ascii_alphabetic() => 'z',
                c if c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | ':') => c,
                _ => '_',
            })
            .collect();
        return Some(ModelId {
            attribute: "asp-for",
            id,
            numbered: false,
        });
    }
    let (attribute, v) = ["th:field", "data-th-field"]
        .into_iter()
        .find_map(|a| plain_value(node, a).map(|v| (a, v)))?;
    let text = lossy(trimmed(v));
    let name = text.strip_prefix("*{")?.strip_suffix('}')?.trim();
    if !model_path(name) {
        return None;
    }
    let kind = match plain_value(node, "type") {
        Some(t) if is_templated_value(t) => return None,
        Some(t) => lossy(trimmed(t)),
        None => String::new(),
    };
    // Thymeleaf picks the processor that writes the id by the type as it is
    // written, with `equals`, so `type="CHECKBOX"` gets none, and no id.
    // Documented: `matchesDiscriminator` in AbstractSpringFieldTagProcessor,
    // https://github.com/thymeleaf/thymeleaf/blob/3.1-master/lib/thymeleaf-spring6/src/main/java/org/thymeleaf/spring6/processor/AbstractSpringFieldTagProcessor.java
    if node.name == "input" && kind != kind.to_ascii_lowercase() {
        return None;
    }
    if decided(node, &["type"], Reading::Template) {
        return None;
    }
    Some(ModelId {
        attribute: if attribute == "th:field" {
            "th:field"
        } else {
            "data-th-field"
        },
        id: name.replace(['[', ']'], ""),
        numbered: node.name == "input" && (kind == "checkbox" || kind == "radio"),
    })
}

/// Whether the attribute is bound by a framework, like `:for`, `v-bind:id`,
/// `data-attr:id`, `[id]`, `[attr.for]` or `th:id`, as [`binds`] knows them.
/// Then the binding gives the value on the page, and only the server knows
/// what it will be.
fn bound(node: &Node, name: &str) -> bool {
    node.attributes.iter().any(|a| binds(a, name))
}

/// Whether a spread may give `name`: one that stands after the attribute
/// written out, or with none written out, since in JSX, Astro, Svelte, Vue
/// and Razor the later one wins. Datastar's `data-attr` and Alpine's
/// `x-bind` set it once the script runs, wherever they stand.
fn spread_may_give(node: &Node, name: &str) -> bool {
    if node
        .attributes
        .iter()
        .any(|a| equals(&a.name, "data-attr") || equals(&a.name, "x-bind"))
    {
        return true;
    }
    let last = node
        .attributes
        .iter()
        .rposition(|a| is_spread(a) || may_write_on(node, a, name));
    let written = node.attributes.iter().rposition(|a| equals(&a.name, name));
    last.is_some_and(|s| written.is_none_or(|w| s > w))
}

/// Whether the server writes the field's `id` and `name` from the model,
/// without the attribute saying so: Razor's `asp-for`, and Thymeleaf's
/// `th:field`, which once went unseen beside any `${…}` in the host, since
/// that silenced every rule there.
fn from_the_model(node: &Node) -> bool {
    ["asp-for", "th:field", "data-th-field"]
        .iter()
        .any(|a| value(node, a).is_some())
}

/// Whether a template renders the element as no element, only what is in
/// it: Vue's `<template>` with a directive ("The final rendered result will
/// not include the `<template>` element", documented:
/// vuejs.org/guide/essentials/conditional.html), Angular's `<ng-container>`
/// ("without adding new elements to the DOM", documented:
/// angular.dev/api/core/ng-container), React's `<Fragment>` and `<>` ("lets
/// you group elements without a wrapper node", documented:
/// react.dev/reference/react/Fragment), and Astro's `<Fragment>` ("to avoid
/// wrapper elements", documented: docs.astro.build/en/reference/astro-syntax/).
/// Not on the page the server sent, where each is an element.
fn renders_no_element(node: &Node) -> bool {
    let name = node.name.as_str();
    // Angular's `<ng-template>` neither: Angular writes only its content,
    // where a directive asks for it (angular.dev/guide/templates/ng-template).
    if ["ng-container", "ng-template", "fragment", "react.fragment"]
        .iter()
        .any(|w| name.eq_ignore_ascii_case(w))
    {
        return true;
    }
    name == "template"
        && node
            .attributes
            .iter()
            .any(|a| starts_at(&a.name, 0, "v-") || a.name.first() == Some(&(b'#' as u16)))
}

fn id_of(node: &Node, reading: Reading) -> Id {
    // `asp-for` and `th:field` give both `id` and `name`, unless an `id` is
    // written: Spring and ASP.NET Core keep an attribute written on the tag
    // (`TagHelperOutputExtensions.MergeAttributes` does not override one).
    // A spread such as `{...field.control}` can give the id.
    let model = from_the_model(node) && value(node, "id").is_none();
    if bound(node, "id") || spread_may_give(node, "id") {
        return Id::Unknown;
    }
    if model {
        return model_id(node).map_or(Id::Unknown, Id::Model);
    }
    match value(node, "id").and_then(|a| a.value.clone()) {
        Some(v) if expression_in_value(&v, reading) => Id::Unknown,
        Some(v) if !trimmed(&v).is_empty() => Id::Given(v),
        _ => Id::Missing,
    }
}

/// Whether the template decides one of `names` on the node: template syntax
/// in place of an attribute that can write one of them ([`writes`]), a
/// binding of one of them, template syntax in its value, or a spread that
/// may give it. Template syntax in another
/// value, as `value="{{.Email}}"` on a field, writes only that value, and
/// once silenced every rule about the node (blind tester, 2026-12-18).
fn decided(node: &Node, names: &[&str], reading: Reading) -> bool {
    node.attributes.iter().any(|a| {
        names.iter().any(|&name| may_write_on(node, a, name))
            || names.iter().any(|&name| {
                binds(a, name)
                    || (equals(&a.name, name)
                        && a.value
                            .as_deref()
                            .is_some_and(|v| expression_in_value(v, reading)))
            })
    }) || names.iter().any(|&name| spread_may_give(node, name))
}

/// Whether the node itself has template syntax in an attribute or a value.
fn templated_node(node: &Node) -> bool {
    node.attributes
        .iter()
        .any(|a| is_templated(&a.name) || a.value.as_deref().is_some_and(is_templated))
}

/// Whether the tag has template syntax where an attribute would stand,
/// which can write any attribute: `<input <?php echo $attrs; ?>>`,
/// `<input <%= attrs %>>`, Blade's `{{ $attributes }}`, a spread in JSX,
/// `{...attrs}`, or Razor's `@attributes`. A binding, as Vue's `@input="f"`,
/// and a value in braces, as JSX's `onChange={f}`, write only their own.
fn syntax_in_tag(source: &[u16], node: &Node) -> bool {
    let tag = &source[node.name_end.min(node.end)..node.end];
    let mut quote: Option<u16> = None;
    let mut braces = 0usize;
    let mut blank_before = true;
    for (k, &c) in tag.iter().enumerate() {
        let starts = blank_before && quote.is_none() && braces == 0;
        blank_before = false;
        match quote {
            Some(q) if c == q => {
                quote = None;
                continue;
            }
            Some(_) => continue,
            None => {}
        }
        if braces > 0 {
            if c == b'{' as u16 {
                braces += 1;
            } else if c == b'}' as u16 {
                braces -= 1;
            }
            continue;
        }
        let next = tag.get(k + 1).copied().unwrap_or(0);
        if starts {
            if c == b'{' as u16
                || (c == LT && (next == b'?' as u16 || next == b'%' as u16))
                || (c == b'$' as u16 && next == b'{' as u16)
            {
                return true;
            }
            if c == b'@' as u16 {
                // `@attributes`, and not `@input="f"`.
                let mut e = k + 1;
                while tag.get(e).is_some_and(|&c| {
                    is_name_char(c) || c == b'.' as u16 || c == b':' as u16 || c == b'_' as u16
                }) {
                    e += 1;
                }
                while tag.get(e).is_some_and(|&c| is_space(c)) {
                    e += 1;
                }
                if tag.get(e) != Some(&EQUALS) {
                    return true;
                }
            }
        }
        if c == b'"' as u16 || c == b'\'' as u16 {
            quote = Some(c);
        } else if c == b'{' as u16 {
            braces = 1;
        }
        blank_before = is_space(c);
    }
    false
}

/// Whether the attribute is there in some form, bound or written out.
fn has_attribute(node: &Node, name: &str) -> bool {
    attribute(&node.attributes, name).is_some()
}

/// The value as written, only when the attribute is written out directly.
fn plain_value<'a>(node: &'a Node, name: &str) -> Option<&'a Utf16> {
    value(node, name).and_then(|a| a.value.as_ref())
}

fn finding(
    rule: &'static str,
    node: &Node,
    link: &str,
    message: String,
    fix: Option<Fix>,
) -> Finding {
    Finding {
        start: node.name_start,
        end: node.name_end,
        severity: Severity::Warning,
        link: link.to_string(),
        message,
        fix,
        rule,
    }
}

/// A valid id made from `name`: letters, digits, hyphen and underscore, with
/// a letter first. `items[0].email` and `country[]` are not.
fn id_from_name(name: &[u16]) -> Option<String> {
    let text = lossy(name);
    let mut chars = text.chars();
    let first = chars.next()?;
    if !first.is_ascii_alphabetic() {
        return None;
    }
    if !chars.all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
        return None;
    }
    Some(text)
}

/// What is in the text, read once per page.
struct Page<'a> {
    nodes: &'a [Node],
    /// Every id on the page, decoded, and the node that has it.
    ids: HashMap<Utf16, usize>,
    /// The values of every `<label for>` on the page, decoded, and the
    /// first label with each, as `querySelector` finds it.
    label_for: HashMap<Utf16, usize>,
}

impl<'a> Page<'a> {
    fn new(nodes: &'a [Node]) -> Self {
        let mut ids = HashMap::new();
        let mut label_for = HashMap::new();
        for (n, node) in nodes.iter().enumerate() {
            if let Some(id) = non_empty(node, "id") {
                ids.entry(decode(id)).or_insert(n);
            }
            if node.name == "label" {
                if let Some(target) = non_empty(node, "for") {
                    label_for.entry(decode(target)).or_insert(n);
                } else if let Some(model) = model_id(node).filter(|_| value(node, "for").is_none())
                {
                    // `asp-for` on a label writes `for` with the id it
                    // writes on the field.
                    label_for.entry(utf16(&model.id)).or_insert(n);
                }
            }
        }
        Page {
            nodes,
            ids,
            label_for,
        }
    }

    fn has_id(&self, id: &[u16]) -> bool {
        self.ids.contains_key(&decode(id))
    }
}

/// Each host of the element on the page, with its parts, apart from a host
/// the template decides. A host another file puts markup in is judged on
/// what is written out: the rules about a part that is missing say nothing
/// in it, since the include can give the part.
fn each_host(
    source: &[u16],
    page: &Page,
    element: &Element,
    reading: Reading,
    mut f: impl FnMut(&Host),
) {
    if !contains_str(source, &element.tag) {
        return;
    }
    let page_mode = reading.page();
    let nodes = page.nodes;
    let is_host = |n: &Node| n.name == element.tag;
    let parsed: Vec<Option<Vec<_>>> = element.parts.iter().map(|p| parse(&p.selector)).collect();
    for h in (0..nodes.len()).filter(|&h| is_host(&nodes[h])) {
        let Some((own, range)) = host_content(source, nodes, h, &is_host) else {
            continue;
        };
        if decided(&nodes[h], &[], reading) {
            continue;
        }
        let template = templated_host(
            source,
            nodes,
            &own,
            &range,
            &is_any_part(nodes, h, &parsed),
            page_mode,
        );
        if template.decides {
            continue;
        }
        let fills = template.can_give_a_part();
        // What another file takes the place of is not on the page, and nor
        // is what is kept to be written elsewhere.
        let apart = template.apart_spans();
        let own: Vec<usize> = own
            .into_iter()
            .filter(|&n| {
                !template.is_placeholder(n) && !crate::parts::in_spans(&apart, nodes[n].name_start)
            })
            .collect();
        f(&Host {
            source,
            page,
            element,
            h,
            own: &own,
            parsed: &parsed,
            page_mode,
            reading,
            fills,
            template: &template,
        });
    }
}

pub(crate) fn check_wiring(
    source: &[u16],
    vocabulary: &Vocabulary,
    nodes: &[Node],
    reading: Reading,
) -> Vec<Finding> {
    let page_mode = reading.page();
    let page = Page::new(nodes);
    let mut out = Vec::new();
    for element in &vocabulary.elements {
        each_host(source, &page, element, reading, |host| {
            out.extend(host.stable_ids());
            match host.tag() {
                "lt-tabs" => out.extend(host.tabs()),
                "lt-suggestion" => out.extend(host.suggestion()),
                "lt-field" => {
                    out.extend(host.label_missing());
                    out.extend(host.field());
                    out.extend(host.disabled_control());
                    out.extend(host.label_class());
                }
                "lt-term" => out.extend(host.term()),
                _ => {}
            }
        });
    }
    out.extend(text_in_label(&page, vocabulary));
    if !page_mode {
        out.extend(generated_ids(&page, vocabulary));
    }
    out
}

/// The label of each `<lt-field>` that has a control, as the component finds
/// it in the browser, and whether the field has `optional`: its first own
/// label part, or else the first `<label for>` that names the control's id.
/// The component marks that label with `lt-label`, and with `data-optional`
/// when the field has `optional`. A host the template decides is left out.
pub(crate) fn field_labels(
    source: &[u16],
    vocabulary: &Vocabulary,
    nodes: &[Node],
) -> HashMap<usize, bool> {
    let mut out = HashMap::new();
    let Some(element) = vocabulary.elements.iter().find(|e| e.tag == "lt-field") else {
        return out;
    };
    let page = Page::new(nodes);
    each_host(source, &page, element, Reading::Page, |host| {
        let label = host.field_label();
        // A bound value can be false, and Astro, Svelte, JSX and Razor then
        // leave the attribute out.
        let optional = value(&nodes[host.h], "optional")
            .is_some_and(|a| a.value.as_deref().is_none_or(|v| !is_templated_value(v)));
        if let Some(l) = label {
            out.insert(l, optional);
        }
    });
    out
}

/// One host with its parts, as they are in the manifest.
struct Host<'a> {
    source: &'a [u16],
    page: &'a Page<'a>,
    element: &'a Element,
    h: usize,
    own: &'a [usize],
    parsed: &'a [Option<Vec<crate::parts::Complex>>],
    page_mode: bool,
    /// How the text is read, which says where a value can hold an
    /// expression ([`expression_in_value`]).
    reading: Reading,
    /// Whether another file puts markup in the host, which can give a part
    /// that is not written out.
    fills: bool,
    /// Where the template may leave out or repeat the markup in the host.
    template: &'a crate::parts::Template,
}

impl Host<'_> {
    fn nodes(&self) -> &[Node] {
        self.page.nodes
    }

    /// Whether the template decides the value, in this reading.
    fn templated(&self, v: &[u16]) -> bool {
        expression_in_value(v, self.reading)
    }

    fn tag(&self) -> &str {
        &self.element.tag
    }

    fn link(&self) -> &str {
        &self.element.link
    }

    /// The nodes in the host that are the part with the name, in order.
    fn part(&self, name: &str) -> Vec<usize> {
        let Some(k) = self.element.parts.iter().position(|p| p.name == name) else {
            return Vec::new();
        };
        let Some(list) = &self.parsed[k] else {
            return Vec::new();
        };
        self.own
            .iter()
            .copied()
            .filter(|&n| matches(self.nodes(), n, self.h, list))
            .collect()
    }

    fn first(&self, name: &str) -> Option<usize> {
        self.part(name).into_iter().next()
    }

    fn own_named(&self, name: &str) -> Vec<usize> {
        self.own
            .iter()
            .copied()
            .filter(|&n| self.nodes()[n].name == name)
            .collect()
    }

    /// The parts with `stableId`: a control without wiring, and a panel without an id.
    fn stable_ids(&self) -> Vec<Finding> {
        let mut out = Vec::new();
        for (k, part) in self.element.parts.iter().enumerate() {
            if !part.stable_id {
                continue;
            }
            let Some(list) = &self.parsed[k] else {
                continue;
            };
            // The component takes the first. One the template may leave out
            // can be the first, and so can the next, up to one that is
            // always there: each is judged as written.
            let hits: Vec<usize> = self
                .own
                .iter()
                .copied()
                .filter(|&n| matches(self.nodes(), n, self.h, list))
                .collect();
            let last = hits
                .iter()
                .position(|&n| !self.template.maybe(&self.nodes()[n]))
                .unwrap_or(hits.len().saturating_sub(1));
            for &n in hits.iter().take(last + 1) {
                out.extend(self.stable_id(n, part));
            }
        }
        out
    }

    fn stable_id(&self, n: usize, part: &Part) -> Option<Finding> {
        {
            let node = &self.nodes()[n];
            if decided(node, &["id"], self.reading) {
                return None;
            }
            if CONTROLS.contains(&node.name.as_str()) {
                return self.control(n);
            } else if matches!(id_of(node, self.reading), Id::Missing) {
                return Some(finding(
                    "panel-without-id",
                    node,
                    self.link(),
                    format!(
                        "<{}> has the part \"{}\" without an id. {}",
                        self.tag(),
                        part.name,
                        // The message is plain text; the code font is for the hover box.
                        part.description.replace('`', "")
                    ),
                    None,
                ));
            }
        }
        None
    }

    /// `control-without-wiring`: the label neither points at the field with
    /// `for` nor is around it.
    fn control(&self, n: usize) -> Option<Finding> {
        let nodes = self.nodes();
        let control = &nodes[n];
        if has_attribute(control, "aria-label") || has_attribute(control, "aria-labelledby") {
            return None;
        }
        // A label around the field labels it, unless its `for` points at
        // another id: `for` wins, also when it points at nothing, and
        // `for=""` too (HTML's "labeled control", and Chromium 153).
        if let Some(l) = crate::references::ancestors(nodes, n)
            .skip(1)
            .find(|&a| nodes[a].name == "label")
        {
            return self.wrapped(n, l);
        }
        let labels = self.own_named("label");
        // A component around the control can be its label, and where no
        // label is written, any component in the host can, or an include.
        let in_component = crate::references::ancestors(nodes, n)
            .take_while(|&a| a != self.h)
            .any(|a| is_component(&nodes[a].name));
        let elsewhere = self
            .own
            .iter()
            .any(|&o| is_filled_elsewhere(&nodes[o].name));
        if in_component || (labels.is_empty() && elsewhere) {
            return None;
        }
        if labels.is_empty() && self.fills {
            // A label the template writes in an element beside the control,
            // as Django's `{{ form.email.label_tag }}` in a `<p>`, can only
            // point at it with `for`, and a control without an id cannot be
            // pointed at: nothing is wired (third disproof, 2026-12-29).
            // What stands right in the host, as Jinja's `{% call %}` or a
            // block helper of Handlebars, can be a label round the control.
            let beside = self.template.fills.iter().all(|&(at, _)| {
                self.own.iter().any(|&m| {
                    let m = &nodes[m];
                    m.end < at
                        && at < m.close
                        && !(m.end < control.name_start && control.name_start < m.close)
                })
            });
            let unnamed = beside
                && matches!(id_of(control, self.reading), Id::Missing)
                && !self.page_mode
                && !self.own.iter().any(|&o| is_component(&nodes[o].name))
                && !spread_may_give(control, "aria-label")
                && !spread_may_give(control, "aria-labelledby")
                && !decided(
                    control,
                    &["aria-label", "aria-labelledby", "id"],
                    self.reading,
                )
                && !self.label_may_come_from_outside(control);
            if !unnamed {
                return None;
            }
            return Some(finding(
                "control-without-wiring",
                control,
                self.link(),
                format!(
                    "<{name}> has no id, so no <label for> can point at it: neither a label the template writes in the field nor one outside it is wired, and no <label> is around it. Without the wiring the field has no name without JavaScript, and the component does not write the id. Give the field a fixed id based on what the field is for, for example id=\"country\", and write the same in for on the label, or put the label around the field.",
                    name = control.name
                ),
                None,
            ));
        }
        // A label with a bound `for`, like `:for`, an `asp-for` that is no
        // plain path in the model, one with template syntax in it, like
        // `for="{{ .ID }}"`, or a spread, points at something only the
        // server knows.
        if labels.iter().any(|&l| {
            bound(&nodes[l], "for")
                || (value(&nodes[l], "asp-for").is_some()
                    && value(&nodes[l], "for").is_none()
                    && model_id(&nodes[l]).is_none())
                || plain_value(&nodes[l], "for").is_some_and(|v| self.templated(v))
                || spread_may_give(&nodes[l], "for")
        }) {
            return None;
        }
        // Without any label at all, `without-name` reports the control in
        // <lt-field>, and on a whole page in <lt-suggestion>. In a piece of a
        // page `without-name` cannot tell, and the suggestion field is
        // reported here.
        if labels.is_empty() && (self.tag() == "lt-field" || self.page_mode) {
            return None;
        }
        let id = match id_of(control, self.reading) {
            Id::Unknown => return None,
            Id::Given(id) => Some(id),
            Id::Missing => None,
            Id::Model(model) => {
                if self
                    .page
                    .label_for
                    .keys()
                    .any(|target| model.wired(&lossy(target)))
                {
                    return None;
                }
                return Some(finding(
                    "control-without-wiring",
                    control,
                    self.link(),
                    format!(
                        "The label is not wired to <{name}>: {attribute} writes {written} on it, and no <label for> points at that id. Without the wiring the field has no name without JavaScript, and a click on the label does not move focus to it. {how}",
                        name = control.name,
                        attribute = model.attribute,
                        written = model.written(),
                        how = if model.numbered {
                            format!("Write th:for=\"${{#ids.prev('{}')}}\" on a label after the field, or #ids.next before it, as Thymeleaf counts the number.", model.id)
                        } else if model.attribute == "asp-for" {
                            format!("Write for=\"{}\" on the label, or asp-for on the label, which writes it.", model.id)
                        } else {
                            format!("Write for=\"{}\" on the label.", model.id)
                        },
                    ),
                    None,
                ));
            }
        };
        if let Some(id) = &id {
            if self.page.label_for.contains_key(&decode(id)) {
                return None;
            }
        }
        let what = format!("<{}>", control.name);
        let message = if labels.is_empty() {
            format!(
                "The field has no label wired to it: no <label for> points at {what}, and no <label> is around it. Without the wiring the field has no name without JavaScript. Give the field a fixed id based on what the field is for, for example id=\"country\", and write the same in for on a <label>, or put the label around the field."
            )
        } else {
            format!(
                "The label is not wired to {what}. Without the wiring the field has no name without JavaScript, and a click on the label does not move focus to it. Give the field a fixed id based on what the field is for, for example id=\"country\", and write the same in for on the label, or put the label around the field."
            )
        };
        let fix = self.link_fix(n, &labels, id.is_none());
        Some(finding(
            "control-without-wiring",
            control,
            self.link(),
            message,
            fix,
        ))
    }

    /// A label around the control `n`, at `l`: wired, unless its `for`
    /// points at another id than the control's, which the component warns
    /// of too.
    fn wrapped(&self, n: usize, l: usize) -> Option<Finding> {
        let nodes = self.nodes();
        let control = &nodes[n];
        let label = &nodes[l];
        if bound(label, "for")
            || spread_may_give(label, "for")
            || decided(label, &["for"], self.reading)
        {
            return None;
        }
        let written = value(label, "for")?;
        let target = written.value.clone().unwrap_or_default();
        if self.templated(&target) {
            return None;
        }
        let target = decode(&target);
        let wired = match id_of(control, self.reading) {
            Id::Unknown => return None,
            Id::Given(id) => decode(&id) == target,
            Id::Missing => false,
            Id::Model(model) => model.wired(&lossy(&target)),
        };
        if wired {
            return None;
        }
        Some(finding(
            "control-without-wiring",
            control,
            self.link(),
            format!(
                "The <label> wraps the field, but its for points to a different id than the field's, and for wins, so a screen reader announces <{}> without a name. Remove for, or give the field the same id.",
                control.name
            ),
            Some(Fix::one(
                "Remove for from the label".to_string(),
                written.space_start,
                written.value_end,
                String::new(),
                true,
            )),
        ))
    }

    /// "Give the field the id "name"": `id` on the control and `for` on the
    /// label, only when `name` can be an id, nothing else has it, the control
    /// has no id already, and the label in the host has no `for`.
    fn link_fix(&self, n: usize, labels: &[usize], without_id: bool) -> Option<Fix> {
        if !without_id {
            return None;
        }
        let nodes = self.nodes();
        let control = &nodes[n];
        let name = plain_value(control, "name")?;
        if is_templated_value(name) {
            return None;
        }
        let id = id_from_name(name)?;
        if self.page.has_id(&utf16(&id)) {
            return None;
        }
        let &l = labels.first()?;
        let label = &nodes[l];
        if value(label, "for").is_some() || templated_node(label) {
            return None;
        }
        let mut edits = vec![
            Edit {
                start: control.name_end,
                end: control.name_end,
                text: format!(" id=\"{id}\""),
            },
            Edit {
                start: label.name_end,
                end: label.name_end,
                text: format!(" for=\"{id}\""),
            },
        ];
        edits.sort_by_key(|e| e.start);
        Some(Fix {
            title: format!("Give the field the id \"{id}\""),
            edits,
            preferred: true,
        })
    }

    /// The tabs: every link has a panel, and a tab is a link. The name of the
    /// tab list is `without-name`'s.
    fn tabs(&self) -> Vec<Finding> {
        let nodes = self.nodes();
        let mut out = Vec::new();
        for n in self.part("tab") {
            let tab = &nodes[n];
            if decided(tab, &["href"], self.reading) {
                continue;
            }
            let Some(href) = plain_value(tab, "href") else {
                continue;
            };
            if self.templated(href) {
                continue;
            }
            // Like the browser: the fragment as written, and otherwise
            // decoded, so `#s%C3%B8knaden` finds `id="søknaden"`.
            let target = &href[1..];
            // An include in the tabs can give the panel.
            if target.is_empty()
                || self.fills
                || self.page.has_id(target)
                || self.page.ids.contains_key(&fragment(target))
            {
                continue;
            }
            out.push(finding(
                "tab-link-without-panel",
                tab,
                self.link(),
                format!(
                    "<{}> has a tab without a panel: the link points at #{}, and no element has that id. Write an id on every .lt-tabs__panel, the same one the link points at. The tab can be selected without anything being shown.",
                    self.tag(),
                    lossy(target)
                ),
                None,
            ));
        }

        if let Some(l) = self.first("list") {
            let list = &nodes[l];
            // What the server has called a tab in the tab list, but is not a
            // link to a panel.
            for &n in self.own {
                let node = &nodes[n];
                if !within(nodes, n, |m| std::ptr::eq(m, list)) || n == l {
                    continue;
                }
                let is_tab = plain_value(node, "role")
                    .is_some_and(|v| equals(&lowercase(trimmed(v)), "tab"));
                if !is_tab || decided(node, &["role", "href"], self.reading) {
                    continue;
                }
                let is_link = node.name == "a"
                    && plain_value(node, "href")
                        .is_some_and(|v| v.first() == Some(&(b'#' as u16)) || self.templated(v));
                if is_link {
                    continue;
                }
                out.push(finding(
                    "tab-without-link",
                    node,
                    self.link(),
                    format!(
                        "<{}> has a tab without href: role=\"tab\" is on <{}>, which is not a link to a panel. The tabs are links, like <a href=\"#attachments\">, so they work without JavaScript. The component does not touch what is not a link.",
                        self.tag(),
                        node.name
                    ),
                    None,
                ));
            }
        }
        out
    }

    /// The word in `<lt-term>` points at a glossary entry: a `<div>` in a
    /// `<dl>` with a `<dt>` and a `<dd>`. Only on a whole page: in a template
    /// the glossary can be in another file.
    ///
    /// The word that points at an entry has `aria-expanded` in the markup, in
    /// a template too, since the link is in the same file as the host. Safari
    /// exposes no state for one that only the component writes. A word whose
    /// target is found and is not an entry expands nothing, and the component
    /// takes the attribute away; `term-without-entry` says what is wrong then.
    fn term(&self) -> Vec<Finding> {
        let nodes = self.nodes();
        let Some(w) = self.first("word") else {
            return Vec::new();
        };
        let word = &nodes[w];
        if decided(word, &["href", "aria-expanded"], self.reading) {
            return Vec::new();
        }
        let Some(href) = plain_value(word, "href") else {
            return Vec::new();
        };
        if href.len() < 2 || self.templated(href) {
            return Vec::new();
        }
        // Like the browser: the fragment as written, and otherwise decoded.
        let target = &href[1..];
        let found = self
            .page
            .ids
            .get(&decode(target))
            .or_else(|| self.page.ids.get(&fragment(target)));
        let message = match found {
            Some(&e) if is_entry(nodes, e) => return self.term_expanded(word),
            // In a template, or beside an include, the entry can be in
            // another file.
            None if !self.page_mode || self.fills => return self.term_expanded(word),
            _ if !self.page_mode => return Vec::new(),
            None => format!(
                "<{}> points at #{}, and no element has that id. Give the glossary entry the id; until then the word is a plain link, and no card opens.",
                self.tag(),
                lossy(target)
            ),
            Some(&e) => format!(
                "<{}> points at #{}, which is <{}> and not a glossary entry. The entry is a <div> in a <dl> with a <dt> and a <dd>: put the id on the <div>. Until then the word is a plain link, and no card opens.",
                self.tag(),
                lossy(target),
                nodes[e].name
            ),
        };
        vec![finding(
            "term-without-entry",
            word,
            self.link(),
            message,
            None,
        )]
    }

    /// `term-without-expanded`: the word has no `aria-expanded`, written out
    /// or bound, and no spread that may give it, as `{...term.word}`.
    fn term_expanded(&self, word: &Node) -> Vec<Finding> {
        if has_attribute(word, "aria-expanded") || spread_may_give(word, "aria-expanded") {
            return Vec::new();
        }
        vec![finding(
            "term-without-expanded",
            word,
            self.link(),
            format!(
                "The word in <{}> has no aria-expanded. Write aria-expanded=\"false\" on the link, as lt.term() and Lt.term() do, and the component keeps it up to date. Safari exposes no state for an aria-expanded that only a script writes, and VoiceOver then says neither collapsed nor expanded on the word.",
                self.tag()
            ),
            Some(Fix::one(
                "Write aria-expanded=\"false\" on the word".to_string(),
                word.name_end,
                word.name_end,
                " aria-expanded=\"false\"".to_string(),
                true,
            )),
        )]
    }

    /// The suggestion list: `data-value` on the options and `.lt-suggestion__value` belong together.
    fn suggestion(&self) -> Vec<Finding> {
        let nodes = self.nodes();
        let options = self.part("option");
        if options.is_empty() {
            return Vec::new();
        }
        let with_value: Vec<usize> = options
            .iter()
            .copied()
            .filter(|&n| has_attribute(&nodes[n], "data-value"))
            .collect();
        let field = self.first("value");
        // Without `name`, the field sends nothing with the form: the app
        // reads the choice from the event, as when several can be chosen, and
        // keeps the codes itself.
        let sends = self.first("control").is_some_and(|c| {
            attribute(&nodes[c].attributes, "name").is_some() || from_the_model(&nodes[c])
        });
        match (with_value.first(), field) {
            (Some(_), None) if !sends => Vec::new(),
            // An include can give the field, or the options with data-value.
            _ if self.fills => Vec::new(),
            (Some(&n), None) => vec![finding(
                "value-without-field",
                &nodes[n],
                self.link(),
                format!(
                    "<{}> has options with data-value, but no .lt-suggestion__value. The code the user picks is then not sent with the form, only the text in the field. Write <input type=\"hidden\" class=\"lt-suggestion__value\" name=\"…\"> in the field, so the component fills it.",
                    self.tag()
                ),
                None,
            )],
            (None, Some(f)) => vec![finding(
                "value-without-field",
                &nodes[f],
                self.link(),
                format!(
                    "<{}> has an .lt-suggestion__value, but no options with data-value. The component then writes the text of the chosen option in it, so the form gets no code. Give every option a data-value with the code it stands for.",
                    self.tag()
                ),
                None,
            )],
            _ => Vec::new(),
        }
    }

    /// The label of an `<lt-field>` with a control, as the component finds it:
    /// its own label part, or else the first `<label for>` that names the
    /// control's id.
    fn field_label(&self) -> Option<usize> {
        let c = self.first("control")?;
        self.first("label").or_else(|| {
            let id = non_empty(&self.nodes()[c], "id")?;
            self.page.label_for.get(&decode(id)).copied()
        })
    }

    /// `label-without-class`: the field's label, without `lt-label`, where
    /// `label.css` cannot give it the look before the component is
    /// registered: it styles only the first `<label>` directly in the field.
    fn label_class(&self) -> Option<Finding> {
        let nodes = self.nodes();
        let l = self.field_label()?;
        let label = &nodes[l];
        if has_class(label, |c| equals(c, "lt-label"))
            || class_from_elsewhere(&label.attributes)
            || value(label, "class")
                .and_then(|a| a.value.as_deref())
                .is_some_and(is_templated_value)
        {
            return None;
        }
        // The first <label> directly in an <lt-field> has the look from
        // label.css, also when another field finds it by `for`. A wrapper
        // that renders no element leaves it directly in the field.
        let parent = |m: usize| {
            std::iter::successors(nodes[m].parent, |&p| nodes[p].parent)
                .find(|&p| self.page_mode || !renders_no_element(&nodes[p]))
        };
        let first_in_its_field = parent(l).is_some_and(|p| {
            nodes[p].name == "lt-field"
                && (p + 1..nodes[p].last + 1)
                    .find(|&m| nodes[m].name == "label" && parent(m) == Some(p))
                    == Some(l)
        });
        if first_in_its_field {
            return None;
        }
        Some(finding(
            "label-without-class",
            label,
            self.link(),
            "The field's <label> gets the look of .lt-label only when <lt-field> is registered. label.css gives it to the first <label> directly in the field before that, and this one is further in or outside it, so the form moves when the script arrives. Write class=\"lt-label\" on it.".to_string(),
            None,
        ))
    }

    /// `disabled-not-on-control`: `disabled` on the field, and not on its
    /// control. The component writes it on the control when it is
    /// registered; until then the field can be used.
    fn disabled_control(&self) -> Option<Finding> {
        let nodes = self.nodes();
        let host = &nodes[self.h];
        // A value other than none, its name or `true`: bound, or one
        // `boolean-with-value` tells to remove.
        let disabled = value(host, "disabled")?;
        if disabled
            .value
            .as_deref()
            .is_some_and(|v| !flag_as_written(&disabled.name, v))
        {
            return None;
        }
        // The template decides it: syntax in the tag, a spread, or a binding
        // next to the written attribute.
        let end = host.end;
        if is_templated(&self.source[host.name_end..end])
            || spread(&host.attributes)
            || bound(host, "disabled")
        {
            return None;
        }
        // The control has disabled, written or bound, or may get it from a
        // shorthand or spread or Blade's `@disabled(…)`. A disabled <fieldset> disables it
        // without the script.
        let c = self.first("control")?;
        let control = &nodes[c];
        if attribute(&control.attributes, "disabled").is_some()
            || spread(&control.attributes)
            || control
                .attributes
                .iter()
                .any(|a| starts_at(&a.name, 0, "@disabled"))
            || within(nodes, c, |m| {
                m.name == "fieldset" && value(m, "disabled").is_some()
            })
        {
            return None;
        }
        Some(finding(
            "disabled-not-on-control",
            host,
            self.link(),
            format!(
                "<lt-field> has disabled, but <{}> does not. The component writes disabled on the control when it is registered, so until the script has run the field can be used. Write disabled on the control as well.",
                control.name
            ),
            None,
        ))
    }

    /// `field-without-label`: `<lt-field>` has a control and no label, as
    /// the component warns "found no <label>": none of its own, none whose
    /// `for` names the control's id, none around it, and no `aria-label` or
    /// `aria-labelledby`. A `title` or a `placeholder` gives the field a
    /// name, but not the label the component wires.
    ///
    /// On a whole page a field that has no name at all is `without-name`'s,
    /// and only one with a name from `title` or `placeholder` is reported
    /// here. In a template the label can be in another file: it is reported
    /// only when nothing can give one. The control has no id for a label to
    /// point at, nothing in the host can put a label in, and the host stands
    /// in an element a label cannot be round, as a `<div>` or a `<form>`,
    /// since a label's content is phrasing content: in a fragment written
    /// alone, a label in another file could be round it.
    /// Whether a label from another file, or markup the server or a script
    /// loads, can still name the control in a template.
    fn label_may_come_from_outside(&self, control: &Node) -> bool {
        let nodes = self.nodes();
        // Where a label from another file cannot be round the host.
        const FLOW: &[&str] = &[
            "div",
            "form",
            "fieldset",
            "section",
            "article",
            "aside",
            "main",
            "nav",
            "header",
            "footer",
            "li",
            "ul",
            "ol",
            "dl",
            "dd",
            "dt",
            "table",
            "td",
            "th",
            "tr",
            "tbody",
            "thead",
            "tfoot",
            "p",
            "details",
            "dialog",
            "body",
            "blockquote",
            "figure",
            "lt-popover",
            "lt-dialog",
        ];
        let enclosed = crate::references::ancestors(nodes, self.h)
            .skip(1)
            .any(|a| FLOW.contains(&nodes[a].name.as_str()));
        // Another file in place of the host or round it, as
        // `th:replace`; markup the server or a script loads into the
        // host, as htmx's `hx-trigger="load"` or Datastar's
        // `data-on-load`; and syntax in the control's tag, which can
        // write its `aria-label`, as `<?php echo $attrs; ?>` or Blade's
        // `{{ $attributes }}`, or a binding of it, as Angular's
        // `[ariaLabel]` (disproof, 2026-12-29).
        let replaced = crate::references::ancestors(nodes, self.h)
            .any(|a| crate::parts::fills_from_elsewhere(&nodes[a].name, &nodes[a].attributes));
        let loads = self
            .own
            .iter()
            .any(|&o| crate::parts::loads_markup(&nodes[o]));
        let bound = control.attributes.iter().any(|a| {
            let name: String = lossy(&a.name)
                .chars()
                .filter(char::is_ascii_alphabetic)
                .collect::<String>()
                .to_ascii_lowercase();
            name.contains("arialabel")
        });
        !enclosed || replaced || loads || bound || syntax_in_tag(self.source, control)
    }

    fn label_missing(&self) -> Option<Finding> {
        let nodes = self.nodes();
        let c = self.first("control")?;
        let control = &nodes[c];
        if self.first("label").is_some()
            || has_attribute(control, "aria-label")
            || has_attribute(control, "aria-labelledby")
            || spread_may_give(control, "aria-label")
            || spread_may_give(control, "aria-labelledby")
            || decided(
                control,
                &["aria-label", "aria-labelledby", "id"],
                self.reading,
            )
            || crate::references::ancestors(nodes, c)
                .skip(1)
                .any(|a| nodes[a].name == "label")
            || self.fills
            || self
                .own
                .iter()
                .any(|&o| is_filled_elsewhere(&nodes[o].name) || is_component(&nodes[o].name))
        {
            return None;
        }
        match id_of(control, self.reading) {
            Id::Given(id) if self.page.label_for.contains_key(&decode(&id)) => return None,
            Id::Given(_) | Id::Unknown | Id::Model(_) if !self.page_mode => return None,
            Id::Unknown | Id::Model(_) => return None,
            _ => {}
        }
        if self.page_mode {
            let named =
                |name: &str| non_empty(control, name).is_some_and(|v| !trimmed(v).is_empty());
            if !named("title") && !named("placeholder") {
                return None;
            }
        } else if self.label_may_come_from_outside(control) {
            return None;
        }
        Some(finding(
            "field-without-label",
            &nodes[self.h],
            self.link(),
            format!(
                "<lt-field> found no <label>, so <{}> has no label and a screen reader announces it without a name. If the label is outside <lt-field>, its for must point to the field's id. Write a <label> in the field, as lt.field() gives it; a title or a placeholder is no label.",
                control.name
            ),
            None,
        ))
    }

    /// The field: a hidden error text and `aria-invalid="true"` contradict each other.
    fn field(&self) -> Vec<Finding> {
        let nodes = self.nodes();
        let (Some(e), Some(c)) = (self.first("error"), self.first("control")) else {
            return Vec::new();
        };
        let error = &nodes[e];
        let control = &nodes[c];
        // A boolean attribute has no value; it is either there or not.
        let hidden = value(error, "hidden").is_some();
        let invalid = plain_value(control, "aria-invalid")
            .is_some_and(|v| equals(&lowercase(trimmed(v)), "true"));
        // Only when the two are on the page together: not one in each
        // branch of a condition.
        if !hidden
            || !invalid
            || decided(error, &["hidden"], self.reading)
            || decided(control, &["aria-invalid"], self.reading)
            || !self.template.together(error, control)
        {
            return Vec::new();
        }
        vec![finding(
            "error-text-contradicts",
            error,
            self.link(),
            format!(
                "The error text has hidden, but <{}> has aria-invalid=\"true\". The component treats the field as invalid when the error text is visible or aria-invalid is there, so the two contradict each other: the screen reader says \"invalid\" without the user seeing why. Remove one of them.",
                control.name
            ),
            None,
        )]
    }
}

/// `text-in-label`: the help text or the error text is inside `<label>`.
fn text_in_label(page: &Page, vocabulary: &Vocabulary) -> Vec<Finding> {
    let link = vocabulary
        .elements
        .iter()
        .find(|e| e.tag == "lt-field")
        .map_or("", |e| e.link.as_str());
    let mut out = Vec::new();
    for (n, node) in page.nodes.iter().enumerate() {
        let help = has_class(node, |c| equals(c, "lt-help-text"));
        let error = !help && has_class(node, |c| equals(c, "lt-error-text"));
        if !help && !error {
            continue;
        }
        if !within(page.nodes, n, |m| m.name == "label") {
            continue;
        }
        let what = if help {
            "The help text"
        } else {
            "The error text"
        };
        out.push(finding(
            "text-in-label",
            node,
            link,
            format!(
                "{what} is inside <label>, and becomes part of the field's name. The screen reader reads it as the name of the field, and aria-describedby points at something inside the name. Move it out of the <label>, next to the field."
            ),
            None,
        ));
    }
    out
}

/// `duplicate-id` in a template: an id written as it is in the body of a
/// loop is written again on every pass, and as soon as the loop writes two
/// the page has two elements with the same id, of which a `<label for>` or
/// an `aria-describedby` finds only the first. Only where the element is
/// directly in the body: a condition in the loop, as
/// `{{if eq .Name "email"}}`, can pick one pass, and so can a loop that
/// takes only the first, or one with `break`. Not in JSX's `{items.map(…)}`,
/// whose callback is code.
pub(crate) fn loop_ids(source: &[u16], nodes: &[Node], reading: Reading) -> Vec<Finding> {
    // Only a text with a word for a loop in it, read once: the regions of
    // a whole text look at each of its nodes.
    let loops = ["range", "for", "each", "while", "ngfor", "map("];
    if !nodes.iter().any(|n| value(n, "id").is_some())
        || !loops.iter().any(|w| contains_ci(source, w))
    {
        return Vec::new();
    }
    let template = crate::parts::templated_text(source, nodes);
    if !template
        .regions
        .iter()
        .any(|r| r.opens == crate::diagnose::Opens::Loop)
    {
        return Vec::new();
    }
    let regions = &template.regions;
    // The regions in the order they begin, and those round the place the
    // sweep has come to, by size, with a heap of where they end: each node
    // finds the smallest round it without looking at every region, and the
    // body of each loop is read once (third disproof, 2026-12-29: once per
    // id, 16,000 ids in one loop took 18 s).
    let mut by_start: Vec<usize> = (0..regions.len()).collect();
    by_start.sort_by_key(|&r| regions[r].from);
    let mut next = 0;
    let mut active: std::collections::BTreeSet<(usize, usize)> = std::collections::BTreeSet::new();
    let mut ending: std::collections::BinaryHeap<std::cmp::Reverse<(usize, usize)>> =
        std::collections::BinaryHeap::new();
    let mut takes_one: Vec<Option<bool>> = vec![None; regions.len()];
    let mut out = Vec::new();
    for node in nodes.iter().filter(|n| !n.in_template) {
        let at = node.name_start;
        while next < by_start.len() && regions[by_start[next]].from <= at {
            let r = by_start[next];
            active.insert((regions[r].to - regions[r].from, r));
            ending.push(std::cmp::Reverse((regions[r].to, r)));
            next += 1;
        }
        while let Some(&std::cmp::Reverse((to, r))) = ending.peek() {
            if to > at {
                break;
            }
            ending.pop();
            active.remove(&(regions[r].to - regions[r].from, r));
        }
        let Id::Given(id) = id_of(node, reading) else {
            continue;
        };
        // The smallest regions round the node: all of them a loop.
        let Some(&(smallest, _)) = active.first() else {
            continue;
        };
        let innermost: Vec<usize> = active
            .iter()
            .take_while(|&&(size, _)| size == smallest)
            .map(|&(_, r)| r)
            .collect();
        if !innermost
            .iter()
            .all(|&r| regions[r].opens == crate::diagnose::Opens::Loop && regions[r].together)
        {
            continue;
        }
        let r = innermost[0];
        // A loop that may write its body only once.
        let once = *takes_one[r].get_or_insert_with(|| {
            let body = lossy(&source[regions[r].from..regions[r].to]);
            let head: String = body.chars().take(200).collect::<String>().to_lowercase();
            body.contains("break")
                || ["first", "limit", "slice", "take", "[:1]", "[0:1]", "last"]
                    .iter()
                    .any(|w| head.contains(w))
        });
        if once {
            continue;
        }
        let Some(a) = value(node, "id") else {
            continue;
        };
        out.push(Finding {
            start: a.value_start,
            end: a.value_start + a.value.as_ref().map_or(0, Vec::len),
            severity: Severity::Warning,
            link: "https://lo-tek.sobernetics.no/markup-and-behaviour/".to_string(),
            message: format!(
                "id=\"{}\" is written as it is in a loop, so every pass writes it again, and as soon as the loop writes two the page has two elements with the same id: a <label for> or an aria-describedby finds only the first. Write the id with something from each pass in it, as the template's own value for that item.",
                lossy(&id)
            ),
            fix: None,
            rule: "duplicate-id",
        });
    }
    out
}

/// `id-from-component`: an id the component created itself in the browser,
/// copied into the template from DevTools. Only in markup mode: on a rendered
/// page it is correct.
fn generated_ids(page: &Page, vocabulary: &Vocabulary) -> Vec<Finding> {
    let mut out = Vec::new();
    for node in page.nodes {
        let Some((a, id)) = value(node, "id").and_then(|a| a.non_empty_value().map(|v| (a, v)))
        else {
            continue;
        };
        let text = lossy(id);
        let Some(link) = creator(&text, vocabulary) else {
            continue;
        };
        out.push(Finding {
            start: a.value_start,
            end: a.value_start + id.len(),
            severity: Severity::Warning,
            link: link.to_string(),
            message: format!(
                "id=\"{text}\" is an id the component created itself in the browser, and looks copied from DevTools. The component creates a new one on every page load, so nothing can point at this one. Write your own id, based on what the element is for, or leave it empty."
            ),
            fix: None,
            rule: "id-from-component",
        });
    }
    out
}

/// The page of the element that created the id, when one did. Which ids an
/// element creates with `uniqueId` in `host-element.ts` is in the manifest,
/// as `generatedIds`, and here is the form they have: the prefix, a hyphen
/// and seven characters. The id `createFieldId` gives a control has another
/// form, a counter and six characters, and is not in the list: it is known
/// here, as the field's.
fn creator<'a>(id: &str, vocabulary: &'a Vocabulary) -> Option<&'a str> {
    let base36 = |s: &str, len: usize| {
        s.len() == len
            && s.chars()
                .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit())
    };
    if let Some(rest) = id.strip_prefix("lt-field-") {
        // `createFieldId`: `lt-field-<counter>-<six characters>`.
        if let Some((count, tail)) = rest.split_once('-') {
            if !count.is_empty() && count.chars().all(|c| c.is_ascii_digit()) && base36(tail, 6) {
                return Some(
                    vocabulary
                        .elements
                        .iter()
                        .find(|e| e.tag == "lt-field")
                        .map_or("", |e| e.link.as_str()),
                );
            }
        }
    }
    vocabulary
        .elements
        .iter()
        .find(|e| {
            e.generated_ids.iter().any(|prefix| {
                id.strip_prefix(prefix.as_str())
                    .and_then(|rest| rest.strip_prefix('-'))
                    .is_some_and(|tail| base36(tail, 7))
            })
        })
        .map(|e| e.link.as_str())
}

/// A glossary entry, as `<lt-term>` recognises one: a `<div>` in a `<dl>`,
/// with a `<dt>` and a `<dd>` of its own.
fn is_entry(nodes: &[Node], n: usize) -> bool {
    let node = &nodes[n];
    if node.name != "div" || !node.parent.is_some_and(|p| nodes[p].name == "dl") {
        return false;
    }
    // The children come right after the entry in document order: read only
    // its own subtree, not the whole page once for every term.
    let mut dt = false;
    let mut dd = false;
    for (m, child) in nodes.iter().enumerate().skip(n + 1) {
        if !within(nodes, m, |a| std::ptr::eq(a, node)) {
            break;
        }
        if child.parent == Some(n) {
            dt |= child.name == "dt";
            dd |= child.name == "dd";
        }
    }
    dt && dd
}
