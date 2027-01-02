//! A source sets a list item apart only inside a holder whose bytes hold a
//! blank line, so a lookup routes the children of no other holder to find
//! the items set apart. A holder whose only blank line lies inside one of
//! its children is routed and sets none of its own items apart.

use semmetree_core::engine::Backing as _;
use semmetree_core::engine::{claim_tree_id, Engine, EngineGrammar};
use semmetree_core::layout_kinds::LayoutKinds;
use semmetree_core::nodes::Nodes;
use semmetree_core::slot::SlotValue;
use semmetree_core::trivia::TriviaSeam;
use semmetree_core::trivia_table::TriviaSide;
use semmetree_core::types::{NodeIndex, Span};
use semmetree_parity_tests::fixture_sources;

/// The items `name`'s fixtures set apart, each checked to lie in a holder
/// whose bytes hold a blank line.
fn items_set_apart<G: EngineGrammar + Copy>(grammar: G, options: fn() -> semmetree_core::options::ResolvedOptions, name: &str) -> usize {
    let mut apart = 0;
    for source in fixture_sources(name) {
        let lines = semmetree_core::points::LineTable::with_blank_rows(source.as_bytes());
        let mut engine = Engine::new(grammar, options()).expect("an engine");
        let Ok(tree) = engine.parse(&source, claim_tree_id().expect("a tree id")) else { continue };
        let mut nodes = tree.nodes();
        let mut pending = vec![NodeIndex::ROOT];
        while let Some(index) = pending.pop() {
            let holder = nodes.kid(index);
            pending.extend(nodes.kids(index).iter().map(|kid| kid.index));
            let Some(routed) = grammar.slot_routes(&mut nodes, &holder) else { continue };
            let span = Span { start: holder.start, end: holder.end };
            for (item, set_apart) in semmetree_core::list_slots::list_items(&routed, source.as_bytes()) {
                if set_apart.is_some() {
                    apart += 1;
                    assert_eq!(lines.holds_blank_line(span), Some(true), "{name}: item {item:?} of the holder at {span:?} in {source:?}");
                }
            }
        }
    }
    apart
}

#[test]
fn every_item_a_source_sets_apart_lies_in_a_holder_that_holds_a_blank_line() {
    let counts = [
        items_set_apart(semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults, "rust"),
        items_set_apart(semmetree_python::PythonGrammar, semmetree_python::render::options::defaults, "python"),
        items_set_apart(semmetree_typescript::TypeScriptGrammar, semmetree_typescript::render::options::defaults, "typescript"),
        items_set_apart(semmetree_scm::ScmGrammar, semmetree_scm::render::options::defaults, "scm"),
        items_set_apart(semmetree_regex::RegexGrammar, semmetree_regex::render::options::defaults, "regex"),
    ];
    assert!(counts.iter().sum::<usize>() > 0, "the fixtures set items apart: {counts:?}");
}

/// The kind and text of each node of the rust `source` whose trailing side,
/// as the tree's lookup gives it, ends with a blank line, in document order.
fn followed_by_a_blank_line(source: &str) -> Vec<(&'static str, &str)> {
    let grammar = semmetree_rust::RustGrammar;
    let mut engine = Engine::new(grammar, semmetree_rust::render::options::defaults()).expect("an engine");
    let tree = engine.parse(source, claim_tree_id().expect("a tree id")).expect("a parse");
    let mut nodes = tree.nodes();
    let (mut pending, mut led) = (vec![NodeIndex::ROOT], Vec::new());
    while let Some(index) = pending.pop() {
        let kid = nodes.kid(index);
        pending.extend(nodes.kids(index).iter().map(|kid| kid.index));
        let trailing = tree.trivia_side(index, TriviaSide::Trailing);
        if trailing.last().is_some_and(|entry| matches!(entry.value(), Some(SlotValue::Node(member)) if member.seam_gap() == Some(LayoutKinds::BLANKLINE))) {
            led.push((kid.start, semmetree_rust::RustGrammar::kind_name(kid.grammar), &source[kid.start as usize..kid.end as usize]));
        }
    }
    led.sort_unstable();
    led.into_iter().map(|(_, kind, text)| (kind, text)).collect()
}

#[test]
fn a_holder_whose_blank_line_lies_in_a_nested_child_sets_none_of_its_own_items_apart() {
    assert_eq!(followed_by_a_blank_line("fn f() {\n    a;\n\n    b;\n}\nfn g() {}\n"), [("expression_statement", "a;")]);
    assert_eq!(followed_by_a_blank_line("fn f() {\n    a;\n\n    b;\n}\n\nfn g() {}\n"), [("function_item", "fn f() {\n    a;\n\n    b;\n}"), ("expression_statement", "a;")]);
}
