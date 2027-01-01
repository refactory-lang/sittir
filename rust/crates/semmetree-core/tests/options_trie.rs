use semmetree_core::KindId;
use semmetree_core::types::{Delimiter, FlankId, SiteId};
use semmetree_core::options::{AddressNode, OptionSites, OptionTables, Options, ResolvedOptions, SiteRef, SiteSpec};
use semmetree_core::slot::SeamArm;
use semmetree_core::spacing::SeamStrength;

static ADDRESSES: &[AddressNode] = &[AddressNode::Branch {
    key: "a",
    path: "(a)",
    children: &[
        AddressNode::Spacing { key: "x", sites: &[SiteRef { site: SiteId(0), path: "(a)/x" }, SiteRef { site: SiteId(1), path: "(a)/y:/x" }] },
        AddressNode::Spacing { key: "z", sites: &[SiteRef { site: SiteId(1), path: "(a)/z" }] },
        AddressNode::Delimiter { key: "d", sites: &[SiteRef { site: FlankId(0), path: "(a)/d" }] },
    ],
}];

fn allowed(site: SiteId) -> &'static [KindId] {
    if site == SiteId(0) { &[KindId(1), KindId(7), KindId(9), KindId(20), KindId(21)] } else { &[KindId(1), KindId(7), KindId(20), KindId(21)] }
}

fn delimiter_allowed(_site: FlankId) -> Delimiter {
    Delimiter::TRAILING
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct Sites;

impl OptionSites for Sites {
    const TABLES: OptionTables = OptionTables {
        addresses: ADDRESSES,
        allowed,
        delimiter_allowed,
        depth_sites: &[("a", &[SiteId(0), SiteId(1)])],
        indent: KindId(20),
        dedent: KindId(21),
        indent_chars: " \t",
        newline_arms: &["\n", "\r\n", "\r"],
        width: false,
    };
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct WidthSites;

impl OptionSites for WidthSites {
    const TABLES: OptionTables = OptionTables { width: true, ..Sites::TABLES };
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct NoIndentSites;

impl OptionSites for NoIndentSites {
    const TABLES: OptionTables = OptionTables { indent_chars: "", ..Sites::TABLES };
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct NoLayoutSites;

impl OptionSites for NoLayoutSites {
    const TABLES: OptionTables = OptionTables { indent_chars: "", newline_arms: &[], ..Sites::TABLES };
}

static SITES: &[SiteSpec] = &[SiteSpec { default_arm: KindId(1), strength: SeamStrength::Fallback }, SiteSpec { default_arm: KindId(1), strength: SeamStrength::Fallback }];

fn base() -> ResolvedOptions {
    ResolvedOptions { spacing: ResolvedOptions::default_spacing(SITES), delimiter: vec![Delimiter::NONE], sites: SITES, ..ResolvedOptions::default() }
}

fn resolve(json: &str) -> Result<ResolvedOptions, String> {
    let serde_json::Value::Object(obj) = serde_json::from_str(json).unwrap() else { panic!("not an object") };
    Options::<Sites>::read(&obj)?.resolve(&base())
}

#[test]
fn a_leaf_sets_every_site_it_names() {
    let table = resolve(r#"{ "a": { "x": 7 } }"#).unwrap();
    assert_eq!(table.spacing, vec![SeamArm { arm: KindId(7), strength: SeamStrength::Named }; 2]);
    assert_eq!(table.delimiter, vec![Delimiter::NONE]);
}

#[test]
fn a_value_set_to_the_default_arm_is_still_named() {
    let table = resolve(r#"{ "a": { "x": 1 } }"#).unwrap();
    assert_eq!(table.spacing, vec![SeamArm { arm: KindId(1), strength: SeamStrength::Named }; 2]);
    assert_eq!(resolve("{}").unwrap().spacing, vec![SeamArm { arm: KindId(1), strength: SeamStrength::Fallback }; 2]);
}

#[test]
fn indent_and_delimiter_resolve_beside_spacing() {
    let table = resolve(r#"{ "layout": { "indent": "\t" }, "a": { "d": 2 } }"#).unwrap();
    assert_eq!(table.indent, "\t");
    assert_eq!(table.delimiter, vec![Delimiter::TRAILING]);
}

#[test]
fn an_indent_unit_is_one_or_more_admitted_characters() {
    assert_eq!(resolve(r#"{ "layout": { "indent": "\t \t" } }"#).unwrap().indent, "\t \t");
    let refused = |unit: &str| Err(format!("options: indent {unit:?} is not a unit of [' ', '\\t'] (one or more of them)"));
    assert_eq!(resolve(r#"{ "layout": { "indent": "x" } }"#), refused("x"));
    assert_eq!(resolve(r#"{ "layout": { "indent": " \n" } }"#), refused(" \n"));
    assert_eq!(resolve(r#"{ "layout": { "indent": "" } }"#), refused(""));
}

#[test]
fn indent_is_no_option_where_no_character_is_admitted() {
    let read = |json: &str| {
        let serde_json::Value::Object(obj) = serde_json::from_str(json).unwrap() else { panic!("not an object") };
        Options::<NoIndentSites>::read(&obj).map(|_| ())
    };
    assert_eq!(read(r#"{ "layout": { "indent": "\t" } }"#), Err("options: unknown key layout/indent".to_string()));
    assert_eq!(read(r#"{ "layout": { "newline": "\n" } }"#), Ok(()));
}

#[test]
fn indent_is_not_read_at_the_top_level() {
    assert_eq!(resolve(r#"{ "indent": "\t" }"#), Err("options: unknown key indent".to_string()));
}

#[test]
fn layout_is_no_option_where_neither_indent_nor_newline_is_admitted() {
    let serde_json::Value::Object(obj) = serde_json::from_str(r#"{ "layout": {} }"#).unwrap() else { panic!("not an object") };
    assert_eq!(Options::<NoLayoutSites>::read(&obj).map(|_| ()), Err("options: unknown key layout".to_string()));
}

#[test]
fn a_layout_key_outside_indent_and_newline_is_refused() {
    assert_eq!(resolve(r#"{ "layout": { "width": 80 } }"#), Err("options: unknown key layout/width".to_string()));
}

#[test]
fn newline_defaults_to_the_preferred_arm_and_resolves_each_admitted_arm() {
    assert_eq!(resolve("{}").unwrap().newline, "\n");
    for arm in ["\n", "\r\n", "\r"] {
        let json = format!(r#"{{ "layout": {{ "newline": {arm:?} }} }}"#);
        assert_eq!(resolve(&json).unwrap().newline, arm);
    }
}

#[test]
fn a_newline_outside_the_arms_is_refused_naming_them() {
    assert_eq!(
        resolve(r#"{ "layout": { "newline": "\t" } }"#),
        Err(r#"options: newline "\t" is not one of ['\n', '\r\n', '\r']"#.to_string())
    );
}

#[test]
fn layout_holds_indent_and_newline_together() {
    let table = resolve(r#"{ "layout": { "indent": "\t", "newline": "\r\n" } }"#).unwrap();
    assert_eq!((table.indent.as_str(), table.newline.as_str()), ("\t", "\r\n"));
}

#[test]
fn an_unknown_key_is_refused_with_its_branch_path() {
    assert_eq!(resolve(r#"{ "a": { "y": 1 } }"#), Err("options: (a)/y names no site".to_string()));
    assert_eq!(resolve(r#"{ "b": 1 }"#), Err("options: unknown key b".to_string()));
}

#[test]
fn a_value_a_site_does_not_admit_is_refused_with_its_path() {
    assert_eq!(resolve(r#"{ "a": { "x": 4 } }"#), Err("options: (a)/x does not admit kind id 4 (allowed: [1, 7, 9, 20, 21])".to_string()));
    assert_eq!(resolve(r#"{ "a": { "d": 1 } }"#), Err("options: (a)/d does not admit delimiter 1 (allowed bits: 2)".to_string()));
}

#[test]
fn each_site_a_leaf_names_checks_its_own_arms() {
    assert_eq!(resolve(r#"{ "a": { "x": 9 } }"#), Err("options: (a)/y:/x does not admit kind id 9 (allowed: [1, 7, 20, 21])".to_string()));
}

#[test]
fn a_value_that_is_not_a_whole_kind_id_is_refused() {
    assert_eq!(resolve(r#"{ "a": { "x": 1.5 } }"#), Err("options: x must be a kind id, not 1.5".to_string()));
}

#[test]
fn a_dedent_with_no_open_indent_is_refused() {
    assert_eq!(resolve(r#"{ "a": { "x": 21 } }"#), Err("options: a dedents an indent it never opened".to_string()));
}

#[test]
fn an_unbalanced_indent_is_refused() {
    assert_eq!(resolve(r#"{ "a": { "x": 20 } }"#), Err("options: a opens an indent it never dedents".to_string()));
}

#[test]
fn no_options_leaves_the_base() {
    assert_eq!(resolve("{}"), Ok(base()));
}

#[test]
fn resolve_records_each_site_the_options_object_names() {
    let named = resolve(r#"{ "a": { "z": 1 } }"#).unwrap();
    assert!(named.is_named(SiteId(1)), "a default arm the caller names is named");
    assert!(!named.is_named(SiteId(0)));
    let defaults = resolve("{}").unwrap();
    assert!(!defaults.is_named(SiteId(0)) && !defaults.is_named(SiteId(1)));
    assert!(!base().is_named(SiteId(0)));
}

#[test]
fn width_is_read_as_a_positive_column_count_where_the_grammar_admits_it() {
    let resolve = |json: &str| {
        let serde_json::Value::Object(obj) = serde_json::from_str(json).unwrap() else { panic!("not an object") };
        Options::<WidthSites>::read(&obj)?.resolve(&base()).map(|table| table.width)
    };
    assert_eq!(resolve("{}"), Ok(None));
    assert_eq!(resolve(r#"{ "layout": { "width": 80 } }"#), Ok(Some(80)));
    let refused = Err("options: layout/width is not a positive column count".to_string());
    assert_eq!(resolve(r#"{ "layout": { "width": 0 } }"#), refused);
}
