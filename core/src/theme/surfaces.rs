//! That the colours in an area with `data-surface` hold.
//!
//! The rules are in `tokens.css`, written by `interfaces/scripts/surfaces.ts`,
//! and they are `var()` and `color-mix()` of the theme's own colours. So they
//! are read from the file as it ships, and computed with every theme the
//! generator can make. Nobody in the core calls this: the browser does the
//! arithmetic.

use super::color::{contrast_ratio, parse_hex, Rgb};
use super::contract::{build_matrix, contract, role_to_css, Appearance};
use super::tests::{brands_with, APPEARANCES, HUES, NEUTRALS};

const AREAS: [&str; 4] = ["accent", "brand1", "brand2", "brand3"];

type Declarations = Vec<(String, String)>;

/// The declarations of the rule whose selector begins with `start`.
fn rule(css: &str, start: &str) -> Declarations {
    let at = css
        .find(start)
        .unwrap_or_else(|| panic!("tokens.css has no rule {start}"));
    let body = css[at..].split_once('{').unwrap().1;
    let body = body.split_once('}').unwrap().0;
    body.split(';')
        .filter_map(|d| d.split_once(':'))
        .map(|(n, v)| {
            let value: Vec<&str> = v.split_whitespace().collect();
            (n.trim().to_string(), value.join(" "))
        })
        .collect()
}

/// The rules in `tokens.css`.
struct Rules {
    /// What every area has in common.
    roles: Declarations,
    /// The three colours each area is written from.
    areas: Vec<(&'static str, Declarations)>,
}

fn rules() -> Rules {
    let css = crate::package_file("src/tokens/tokens.css");
    Rules {
        roles: rule(&css, "    :is(\n        [data-surface=\"accent\"]"),
        areas: AREAS
            .iter()
            .map(|a| (*a, rule(&css, &format!("    [data-surface=\"{a}\"] {{"))))
            .collect(),
    }
}

/// One area in one theme.
struct Area<'a> {
    rules: &'a Rules,
    area: &'a Declarations,
    theme: &'a [(String, String)],
}

impl Area<'_> {
    fn declared<'d>(&self, from: &'d [(String, String)], name: &str) -> &'d str {
        from.iter()
            .find(|(n, _)| n == name)
            .map(|(_, v)| v.as_str())
            .unwrap_or_else(|| panic!("{name} is not declared"))
    }

    /// The value as the browser computes it.
    fn value(&self, value: &str) -> Rgb {
        if let Some(name) = value.strip_prefix("var(").and_then(|v| v.strip_suffix(')')) {
            return if let Some(kept) = name.strip_prefix("--lt-theme-") {
                parse_hex(self.declared(self.theme, &format!("--lt-color-{kept}"))).unwrap()
            } else if name.starts_with("--lt-surface-") {
                self.value(self.declared(self.area, name))
            } else {
                self.value(self.declared(&self.rules.roles, name))
            };
        }
        let parts: Vec<&str> = value
            .strip_prefix("color-mix( in srgb, ")
            .and_then(|v| v.strip_suffix(" )"))
            .unwrap_or_else(|| panic!("cannot compute {value}"))
            .split(", ")
            .collect();
        let (first, share) = parts[0].split_once(' ').unwrap();
        let share = share.strip_suffix('%').unwrap().parse::<f64>().unwrap() / 100.0;
        let (a, b) = (self.value(first), self.value(parts[1]));
        let mixed = |a: f64, b: f64| a * share + b * (1.0 - share);
        Rgb {
            r: mixed(a.r, b.r),
            g: mixed(a.g, b.g),
            b: mixed(a.b, b.b),
        }
    }

    fn role(&self, family: &str, role: &str) -> Rgb {
        let name = format!("--lt-color-{family}-{}", role_to_css(role));
        self.value(self.declared(&self.rules.roles, &name))
    }
}

/// Every pair the components put on top of each other, with the ratio and the
/// requirement: the contract's promises for every family, and the pairs across
/// the families.
fn pairs(area: &Area) -> Vec<(String, f64, f64)> {
    let contract = contract();
    let (text, graphic) = (contract.text_requirement, contract.graphic_requirement);
    let mut out = Vec::new();
    let mut pair = |what: String, a: Rgb, b: Rgb, required: f64| {
        out.push((what, contrast_ratio(a, b), required));
    };
    for family in &contract.families {
        for promise in &contract.promises {
            let on = if promise.own { family } else { "neutral" };
            pair(
                format!("{family}: {}", promise.name),
                area.role(family, &promise.foreground),
                area.role(on, &promise.background),
                promise.required,
            );
        }
        // An alert, a badge and a chosen row of the app's own: the body text
        // and the ring on a surface of any family.
        for role in ["text", "textStrong", "textSubtle"] {
            pair(
                format!("neutral {role} on the surface of {family}"),
                area.role("neutral", role),
                area.role(family, "surface"),
                text,
            );
        }
        for on in ["surface", "canvas"] {
            let of = if on == "canvas" { "neutral" } else { family };
            pair(
                format!("the focus ring on {on} of {of}"),
                area.role("accent", "borderStrong"),
                area.role(of, on),
                graphic,
            );
        }
        // Read on the fill, and `border` is a promise only against the page.
        pair(
            format!("the strong border of {family} on the page"),
            area.role(family, "borderStrong"),
            area.role("neutral", "canvas"),
            graphic,
        );
    }
    // A link in a row that is chosen or under the mouse.
    pair(
        "a link on the surface of the accent".into(),
        area.role("accent", "text"),
        area.role("accent", "surface"),
        text,
    );
    out
}

fn broken(brands: &[(String, String)], rules: &Rules, appearance: Appearance) -> Vec<String> {
    let theme = build_matrix(brands, appearance).unwrap().tokens;
    rules
        .areas
        .iter()
        .flat_map(|(name, area)| {
            pairs(&Area {
                rules,
                area,
                theme: &theme,
            })
            .into_iter()
            .filter(|(_, ratio, required)| ratio < required)
            .map(|(what, ratio, required)| {
                format!("{name} {appearance:?}: {what} is {ratio:.2}, not {required}")
            })
            .collect::<Vec<_>>()
        })
        .collect()
}

#[test]
fn every_role_has_a_value_in_an_area() {
    let rules = rules();
    let names: Vec<&str> = rules.roles.iter().map(|(n, _)| n.as_str()).collect();
    for (token, _) in build_matrix(&contract().brands, Appearance::Light)
        .unwrap()
        .tokens
    {
        assert!(names.contains(&token.as_str()), "{token}");
    }
}

#[test]
fn loteks_own_theme_holds_in_every_area() {
    let rules = rules();
    for appearance in APPEARANCES {
        let broken = broken(&contract().brands, &rules, appearance);
        assert!(broken.is_empty(), "{}", broken.join("\n"));
    }
}

/// The area in one hue and everything else in another, for every pair of hues,
/// and every neutral: an area is of one family, and what is on it of any.
#[test]
fn every_theme_the_generator_makes_holds_in_every_area() {
    let rules = rules();
    let mut found = Vec::new();
    let mut checked = 0;
    for appearance in APPEARANCES {
        for (n, area) in HUES.iter().enumerate() {
            for (m, other) in HUES.iter().enumerate() {
                let brands = brands_with(&[
                    ("accent", area),
                    ("brand1", other),
                    ("brand2", area),
                    ("brand3", HUES[(n + m) % HUES.len()]),
                    ("visited", other),
                    ("danger", other),
                    ("warning", area),
                    ("success", other),
                    ("neutral", NEUTRALS[(n + m) % NEUTRALS.len()]),
                ]);
                found.extend(broken(&brands, &rules, appearance));
                checked += 1;
            }
        }
    }
    assert_eq!(checked, 2 * HUES.len() * HUES.len());
    assert!(found.is_empty(), "{}:\n{}", found.len(), found.join("\n"));
}

/// What a state looks like: the button under the mouse is another colour than
/// at rest, and a control that is off is fainter than one that is on, and can
/// still be read.
#[test]
fn the_states_can_be_told_apart() {
    let rules = rules();
    for appearance in APPEARANCES {
        for hue in HUES {
            let brands = brands_with(&[
                ("accent", hue),
                ("brand1", hue),
                ("brand2", hue),
                ("brand3", hue),
            ]);
            let theme = build_matrix(&brands, appearance).unwrap().tokens;
            for (name, area) in &rules.areas {
                let area = Area {
                    rules: &rules,
                    area,
                    theme: &theme,
                };
                let hover =
                    contrast_ratio(area.role("accent", "fill"), area.role("accent", "text"));
                let off = contrast_ratio(
                    area.role("disabled", "text"),
                    area.role("disabled", "surface"),
                );
                let on =
                    contrast_ratio(area.role("accent", "content"), area.role("accent", "fill"));
                assert!(hover > 1.1, "{name} {hue} {appearance:?}: {hover:.2}");
                assert!(
                    off > 3.0 && off < on,
                    "{name} {hue} {appearance:?}: {off:.2}"
                );
            }
        }
    }
}
