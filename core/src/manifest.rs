//! The vocabulary from the manifest.
//!
//! The core carries no manifest of its own. The host gives it one, with
//! `load_manifest_raw`, and checks against the manifest the project actually
//! has installed, or one that includes a taken-over component. Without a
//! manifest the core checks nothing, and says so.

use std::cell::RefCell;
use std::rc::Rc;

use crate::json::{parse, Json};
use crate::types::*;

/// The manifest format the package is written in.
pub const SCHEMA_VERSION: u32 = 2;

/// The manifest formats this core reads. Version 2 added fields and took none
/// away, so a manifest or a fragment of version 1 is read as it always was,
/// and the two can be merged.
pub const UNDERSTOOD: [u32; 2] = [1, 2];

/// The schema version of a manifest or a fragment, or why it cannot be read.
fn schema_version(root: &Json, what: &str, advice: &str) -> Result<u32, String> {
    let version = field(root, "schemaVersion", what)?
        .as_f64()
        .ok_or("schemaVersion must be a number.")? as u32;
    if !UNDERSTOOD.contains(&version) {
        return Err(format!(
            "{what} has schemaVersion {version}, and this core understands 1 and 2.{advice}"
        ));
    }
    Ok(version)
}

thread_local! {
    static CURRENT: RefCell<Option<Rc<Vocabulary>>> = const { RefCell::new(None) };
}

/// The vocabulary the host has given, if it has given one.
pub fn current() -> Option<Rc<Vocabulary>> {
    CURRENT.with(|c| c.borrow().clone())
}

/// Replaces the vocabulary.
pub fn set_current(vocabulary: Vocabulary) {
    CURRENT.with(|c| *c.borrow_mut() = Some(Rc::new(vocabulary)));
}

/// The manifest in the package, for the tests.
#[cfg(test)]
pub fn for_tests() -> Rc<Vocabulary> {
    Rc::new(from_json(&test_text()).expect("the manifest in the package must be readable"))
}

#[cfg(test)]
pub fn test_text() -> String {
    crate::package_file("manifest/manifest.json")
}

fn text(value: &Json, path: &str) -> Result<String, String> {
    value
        .as_str()
        .map(str::to_string)
        .ok_or_else(|| format!("{path} must be text."))
}

fn texts(value: &Json, path: &str) -> Result<Vec<String>, String> {
    value
        .as_array()
        .ok_or_else(|| format!("{path} must be an array."))?
        .iter()
        .enumerate()
        .map(|(i, v)| text(v, &format!("{path}[{i}]")))
        .collect()
}

fn field<'a>(value: &'a Json, key: &str, path: &str) -> Result<&'a Json, String> {
    value
        .get(key)
        .ok_or_else(|| format!("{path} is missing \"{key}\"."))
}

fn entries<'a>(value: &'a Json, path: &str) -> Result<&'a [(String, Json)], String> {
    value
        .as_object()
        .ok_or_else(|| format!("{path} must be an object."))
}

/// `attributes` on a class or a part: `{name: {values, default?}}`, or
/// `{name: {flag: true}}`.
fn class_attributes(value: &Json, path: &str) -> Result<Vec<(String, ClassAttribute)>, String> {
    entries(value, &format!("{path}.attributes"))?
        .iter()
        .map(|(name, attribute)| {
            let at = format!("{path}.attributes.{name}");
            let flag = matches!(attribute.get("flag"), Some(Json::Bool(true)));
            Ok((
                name.clone(),
                ClassAttribute {
                    values: if flag {
                        Vec::new()
                    } else {
                        texts(field(attribute, "values", &at)?, &at)?
                    },
                    default_value: attribute.get("default").map(|d| text(d, &at)).transpose()?,
                    flag,
                },
            ))
        })
        .collect()
}

/// The parts in `parts`, when present. A manifest without them, like an older
/// fragment from `lotek takeover`, has none.
fn parts(value: &Json, path: &str) -> Result<Vec<Part>, String> {
    let Some(parts) = value.get("parts") else {
        return Ok(Vec::new());
    };
    let path = format!("{path}.parts");
    entries(parts, &path)?
        .iter()
        .map(|(name, part)| {
            let at = format!("{path}.{name}");
            Ok(Part {
                name: name.clone(),
                selector: text(field(part, "selector", &at)?, &at)?,
                description: part
                    .get("description")
                    .and_then(Json::as_str)
                    .unwrap_or("")
                    .to_string(),
                multiple: matches!(part.get("multiple"), Some(Json::Bool(true))),
                unique: matches!(part.get("unique"), Some(Json::Bool(true))),
                stable_id: matches!(part.get("stableId"), Some(Json::Bool(true))),
                named: named(part, &at)?,
                attributes: part
                    .get("attributes")
                    .map(|a| class_attributes(a, &at))
                    .transpose()?
                    .unwrap_or_default(),
            })
        })
        .collect()
}

/// `name` on an element or a part: `{}`, or `{"after": part, "id": true}`.
fn named(value: &Json, path: &str) -> Result<Option<Named>, String> {
    let Some(name) = value.get("name") else {
        return Ok(None);
    };
    let path = format!("{path}.name");
    entries(name, &path)?;
    Ok(Some(Named {
        after: name
            .get("after")
            .map(|f| text(f, &format!("{path}.after")))
            .transpose()?,
        id: matches!(name.get("id"), Some(Json::Bool(true))),
        component: matches!(name.get("component"), Some(Json::Bool(true))),
    }))
}

/// `texts` on an element: `{key: {text, replacedBy}}`.
fn default_texts(value: &Json, path: &str) -> Result<Vec<DefaultText>, String> {
    let Some(written) = value.get("texts") else {
        return Ok(Vec::new());
    };
    let path = format!("{path}.texts");
    entries(written, &path)?
        .iter()
        .map(|(key, t)| {
            let at = format!("{path}.{key}");
            Ok(DefaultText {
                key: key.clone(),
                text: text(field(t, "text", &at)?, &format!("{at}.text"))?,
                replaced_by: texts(field(t, "replacedBy", &at)?, &format!("{at}.replacedBy"))?,
            })
        })
        .collect()
}

/// `texts` on a class: `[{variable, text, attribute, value?, unless?, siblingsBefore?}]`.
fn css_texts(value: &Json, path: &str) -> Result<Vec<CssText>, String> {
    let Some(list) = value.get("texts") else {
        return Ok(Vec::new());
    };
    let path = format!("{path}.texts");
    list.as_array()
        .ok_or_else(|| format!("{path} must be an array."))?
        .iter()
        .enumerate()
        .map(|(i, t)| {
            let at = format!("{path}[{i}]");
            let get = |key: &str| text(field(t, key, &at)?, &format!("{at}.{key}"));
            Ok(CssText {
                variable: get("variable")?,
                text: get("text")?,
                attribute: get("attribute")?,
                value: t
                    .get("value")
                    .map(|v| text(v, &format!("{at}.value")))
                    .transpose()?,
                unless: t
                    .get("unless")
                    .map(|u| texts(u, &format!("{at}.unless")))
                    .transpose()?
                    .unwrap_or_default(),
                siblings_before: matches!(t.get("siblingsBefore"), Some(Json::Bool(true))),
            })
        })
        .collect()
}

/// `tags` on a class: `[{tag, attributes?, requires?}]`.
fn tags(value: &Json, path: &str) -> Result<Vec<Tag>, String> {
    let Some(list) = value.get("tags") else {
        return Ok(Vec::new());
    };
    let path = format!("{path}.tags");
    list.as_array()
        .ok_or_else(|| format!("{path} must be an array."))?
        .iter()
        .enumerate()
        .map(|(i, t)| {
            let at = format!("{path}[{i}]");
            Ok(Tag {
                tag: text(field(t, "tag", &at)?, &format!("{at}.tag"))?,
                attributes: match t.get("attributes") {
                    None => Vec::new(),
                    Some(a) => entries(a, &format!("{at}.attributes"))?
                        .iter()
                        .map(|(name, values)| {
                            let path = format!("{at}.attributes.{name}");
                            let values = texts(values, &path)?;
                            // A tag no value satisfies could never be right,
                            // and the message names the first value.
                            if values.is_empty() {
                                return Err(format!("{path} must list at least one value."));
                            }
                            Ok((name.clone(), values))
                        })
                        .collect::<Result<_, String>>()?,
                },
                requires: t
                    .get("requires")
                    .map(|r| texts(r, &format!("{at}.requires")))
                    .transpose()?
                    .unwrap_or_default(),
            })
        })
        .collect()
}

/// Every `after` names a part of the same element.
fn check_named(parts: &[Part], own: Option<&Named>, path: &str) -> Result<(), String> {
    let names = parts
        .iter()
        .filter_map(|p| {
            p.named
                .as_ref()
                .map(|n| (format!("{path}.parts.{}", p.name), n))
        })
        .chain(own.map(|n| (path.to_string(), n)));
    for (at, n) in names {
        if let Some(from) = &n.after {
            if !parts.iter().any(|p| &p.name == from) {
                return Err(format!(
                    "{at}.name.after is \"{from}\", which is not one of its parts."
                ));
            }
        }
    }
    Ok(())
}

/// The attributes in `removed`, when present: the name and the note on what
/// to use instead.
fn removed(value: &Json, path: &str) -> Result<Vec<(String, String)>, String> {
    let Some(removed) = value.get("removed") else {
        return Ok(Vec::new());
    };
    let path = format!("{path}.removed");
    entries(removed, &path)?
        .iter()
        .map(|(name, note)| Ok((name.clone(), text(note, &format!("{path}.{name}"))?)))
        .collect()
}

/// Reads a manifest. The error message says what is wrong and where.
pub fn from_json(source: &str) -> Result<Vocabulary, String> {
    from_value(&parse(source)?)
}

/// The manifest with the fragments added.
///
/// A fragment has the same shape as the manifest, with the elements and
/// classes of one taken-over component, and is written by `lotek takeover`
/// next to the copy. A name that already exists is replaced.
pub fn with_fragments(base: &str, fragments: &[&str]) -> Result<Vocabulary, String> {
    from_value(&merged(base, fragments)?)
}

/// The manifest with the fragments added, as JSON.
pub fn merged(base: &str, fragments: &[&str]) -> Result<Json, String> {
    let mut root = parse(base)?;
    for fragment in fragments {
        let fragment = parse(fragment)?;
        schema_version(&fragment, "The fragment", "")?;
        for section in ["elements", "classes"] {
            let Some(added) = fragment.get(section) else {
                continue;
            };
            let added = entries(added, section)?.to_vec();
            let Json::Object(root_entries) = &mut root else {
                return Err("The manifest must be an object.".into());
            };
            let Some((_, Json::Object(existing))) =
                root_entries.iter_mut().find(|(k, _)| k == section)
            else {
                return Err(format!("The manifest is missing \"{section}\"."));
            };
            for (name, value) in added {
                match existing.iter_mut().find(|(k, _)| *k == name) {
                    Some(entry) => entry.1 = value,
                    None => existing.push((name, value)),
                }
            }
        }
    }
    Ok(root)
}

fn from_value(root: &Json) -> Result<Vocabulary, String> {
    let schema_version = schema_version(
        root,
        "The manifest",
        " Update the core and the manifest to the same version of LO-TEK.",
    )?;
    let version = text(field(root, "version", "The manifest")?, "version")?;

    let mut elements = Vec::new();
    for (tag, element) in entries(field(root, "elements", "The manifest")?, "elements")? {
        let path = format!("elements.{tag}");
        let mut attributes = Vec::new();
        let mut attribute_descriptions = Vec::new();
        for (name, attribute) in entries(
            field(element, "attributes", &path)?,
            &format!("{path}.attributes"),
        )? {
            let attribute_path = format!("{path}.attributes.{name}");
            let kind = text(field(attribute, "type", &attribute_path)?, &attribute_path)?;
            let parsed = match kind.as_str() {
                "flag" => Attribute::Flag,
                "text" => Attribute::Text,
                "number" => Attribute::Number,
                "values" => Attribute::Values(texts(
                    field(attribute, "values", &attribute_path)?,
                    &attribute_path,
                )?),
                other => {
                    return Err(format!(
                        "{attribute_path} has the unknown type \"{other}\"."
                    ))
                }
            };
            attributes.push((name.clone(), parsed));
            if let Some(description) = attribute.get("description") {
                attribute_descriptions.push((name.clone(), text(description, &attribute_path)?));
            }
        }
        let element_parts = parts(element, &path)?;
        let element_named = named(element, &path)?;
        check_named(&element_parts, element_named.as_ref(), &path)?;
        elements.push(Element {
            tag: tag.clone(),
            description: element
                .get("description")
                .map(|d| text(d, &path))
                .transpose()?
                .unwrap_or_default(),
            link: text(field(element, "link", &path)?, &path)?,
            attributes,
            attribute_descriptions,
            parts: element_parts,
            removed: removed(element, &path)?,
            named: element_named,
            texts: default_texts(element, &path)?,
            generated_ids: element
                .get("generatedIds")
                .map(|ids| texts(ids, &format!("{path}.generatedIds")))
                .transpose()?
                .unwrap_or_default(),
        });
    }

    let mut classes = Vec::new();
    for (name, class) in entries(field(root, "classes", "The manifest")?, "classes")? {
        let path = format!("classes.{name}");
        classes.push(Class {
            name: name.clone(),
            title: text(field(class, "title", &path)?, &path)?,
            description: class
                .get("description")
                .map(|d| text(d, &format!("{path}.description")))
                .transpose()?
                .unwrap_or_default(),
            link: text(field(class, "link", &path)?, &path)?,
            attributes: class_attributes(field(class, "attributes", &path)?, &path)?,
            removed: removed(class, &path)?,
            parts: {
                let class_parts = parts(class, &path)?;
                check_named(&class_parts, named(class, &path)?.as_ref(), &path)?;
                class_parts
            },
            named: named(class, &path)?,
            texts: css_texts(class, &path)?,
            tags: tags(class, &path)?,
        });
    }

    let mut attributes = Vec::new();
    if let Some(global) = root.get("attributes") {
        for (name, attribute) in entries(global, "attributes")? {
            let path = format!("attributes.{name}");
            attributes.push(GlobalAttribute {
                name: name.clone(),
                description: text(field(attribute, "description", &path)?, &path)?,
                values: texts(field(attribute, "values", &path)?, &path)?,
                link: text(field(attribute, "link", &path)?, &path)?,
            });
        }
    }

    Ok(Vocabulary {
        version,
        schema_version,
        elements,
        classes,
        attributes,
        text_language: root
            .get("textLanguage")
            .map(|l| text(l, "textLanguage"))
            .transpose()?,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn adds_a_fragment_to_the_manifest() {
        let base = test_text();
        let v = with_fragments(&base, &[r#"{"schemaVersion": 1, "version": "0", "elements": {"app-dialog": {"link": "", "attributes": {}}}, "classes": {"app-button": {"title": "Button", "link": "", "attributes": {}}}}"#]).unwrap();
        assert!(v.classes.iter().any(|c| c.name == "app-button"));
        assert!(
            v.classes.iter().any(|c| c.name == "lt-button"),
            "LO-TEK's own classes stay"
        );
        assert!(v.elements.iter().any(|e| e.tag == "app-dialog"));
    }

    /// A manifest or a fragment with nothing in it but its version.
    fn smallest(schema_version: u32, classes: &str) -> String {
        format!(
            r#"{{"schemaVersion": {schema_version}, "version": "0", "elements": {{}}, "classes": {{{classes}}}}}"#
        )
    }

    /// Whether a refusal names the version it got and both it understands.
    fn names_the_versions(error: &str, got: u32) -> bool {
        let Some((before, after)) = error.split_once(&format!("schemaVersion {got}")) else {
            return false;
        };
        let rest = format!("{before}{after}");
        rest.contains('1') && rest.contains('2')
    }

    #[test]
    fn reads_schema_version_1_and_2() {
        for schema_version in [1, 2] {
            let manifest = from_json(&smallest(schema_version, ""))
                .unwrap_or_else(|e| panic!("schemaVersion {schema_version}: {e}"));
            assert_eq!(manifest.schema_version, schema_version);
        }
    }

    #[test]
    fn a_fragment_of_one_version_goes_onto_a_manifest_of_the_other() {
        const BUTTON: &str = r#""app-button": {"title": "Button", "link": "", "attributes": {}}"#;
        const CARD: &str = r#""lt-card": {"title": "Card", "link": "", "attributes": {}}"#;
        for (base, fragment) in [(1, 2), (2, 1), (1, 1), (2, 2)] {
            let merged = with_fragments(&smallest(base, CARD), &[&smallest(fragment, BUTTON)])
                .unwrap_or_else(|e| panic!("a version {fragment} fragment on version {base}: {e}"));
            let names: Vec<&str> = merged.classes.iter().map(|c| c.name.as_str()).collect();
            assert!(
                names.contains(&"lt-card") && names.contains(&"app-button"),
                "a version {fragment} fragment on version {base}: {names:?}"
            );
        }
    }

    #[test]
    fn rejects_a_fragment_of_a_schema_version_it_does_not_understand() {
        for schema_version in [0, 3] {
            let error = with_fragments(&smallest(2, ""), &[&smallest(schema_version, "")])
                .err()
                .unwrap_or_else(|| {
                    panic!("a fragment with schemaVersion {schema_version} was taken")
                });
            assert!(error.contains("fragment"), "{error}");
            assert!(names_the_versions(&error, schema_version), "{error}");
        }
    }

    #[test]
    fn reads_the_manifest_in_the_package() {
        let v = for_tests();
        assert!(v.elements.iter().any(|e| e.tag == "lt-field"));
        assert!(v.classes.iter().any(|c| c.name == "lt-button"));
    }

    #[test]
    fn reads_stable_id_and_removed() {
        let v = from_json(
            r#"{"schemaVersion": 1, "version": "0", "elements": {"lt-x": {"link": "", "attributes": {}, "parts": {"control": {"selector": "input", "stableId": true}, "help": {"selector": "p"}}, "removed": {"invalid": "Use a visible error text."}}}, "classes": {}}"#,
        )
        .unwrap();
        let element = &v.elements[0];
        assert!(element.parts[0].stable_id);
        assert!(!element.parts[1].stable_id);
        assert_eq!(
            element.removed,
            vec![(
                "invalid".to_string(),
                "Use a visible error text.".to_string()
            )]
        );

        let error = from_json(
            r#"{"schemaVersion": 1, "version": "0", "elements": {"lt-x": {"link": "", "attributes": {}, "removed": {"invalid": 1}}}, "classes": {}}"#,
        )
        .unwrap_err();
        assert!(error.contains("elements.lt-x.removed.invalid"), "{error}");
    }

    #[test]
    fn rejects_another_schema_version() {
        // The sentence names the version it got and both this core
        // understands, so the reader knows which side is the old one.
        for schema_version in [0, 3] {
            let error = from_json(&smallest(schema_version, ""))
                .err()
                .unwrap_or_else(|| panic!("schemaVersion {schema_version} was taken"));
            assert!(names_the_versions(&error, schema_version), "{error}");
        }
    }

    #[test]
    fn the_manifest_in_the_package_has_schema_version_2() {
        assert_eq!(for_tests().schema_version, 2);
    }

    #[test]
    fn says_where_a_manifest_is_wrong() {
        let error = from_json(
            r#"{"schemaVersion": 1, "version": "0", "elements": {"lt-x": {"link": "", "attributes": {"a": {"type": "shade"}}}}, "classes": {}}"#,
        )
        .unwrap_err();
        assert!(error.contains("elements.lt-x.attributes.a"), "{error}");
    }
}
