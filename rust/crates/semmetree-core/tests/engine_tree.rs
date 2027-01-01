//! The tree queries the engine answers outside a read: the regions of a
//! source that did not parse, and a list's last child.

use semmetree_core::engine::node_at_index;
use semmetree_core::layout::LayoutWorkCounter;
use semmetree_core::nodes::{Nodes, TreeNodes};
use semmetree_core::read::{descendant_count, kind_named};
use semmetree_core::tree_sitter;
use semmetree_core::types::{NodeIndex, Span};
use semmetree_core::{ErrorHolder, ErrorRegion, ErrorRegionKind};

fn parse_tree(language: &tree_sitter::Language, source: &str) -> tree_sitter::Tree {
    let mut parser = tree_sitter::Parser::new();
    parser.set_language(language).expect("set language");
    parser.parse(source, None).expect("parse succeeds")
}

#[test]
fn a_clean_parse_has_no_error_regions() {
    assert_eq!(regions_of(&tree_sitter_python::LANGUAGE.into(), "def f():\n    pass\nx = 1\n"), [] as [semmetree_core::ErrorRegion; 0]);
}

fn regions_of(language: &tree_sitter::Language, source: &str) -> Vec<ErrorRegion> {
    semmetree_core::error_regions(&mut TreeNodes::new(&parse_tree(language, source), source.as_bytes(), &LayoutWorkCounter::default()))
}

fn region(kind: ErrorRegionKind, start: u32, end: u32) -> ErrorRegion {
    ErrorRegion { kind, span: Span { start, end } }
}

fn missing(language: &tree_sitter::Language, holder: &str, held: (u32, u32), at: u32) -> ErrorRegion {
    let holder = ErrorHolder { span: Span { start: held.0, end: held.1 }, kind: kind_named(language, holder, true) };
    region(ErrorRegionKind::Missing { holder }, at, at)
}

#[test]
fn a_token_the_parser_inserted_is_an_empty_missing_region_naming_the_node_it_was_inserted_into() {
    let python = tree_sitter_python::LANGUAGE.into();
    assert_eq!(regions_of(&python, "def f(:\n    pass\nx = 1\n"), vec![missing(&python, "parameters", (5, 6), 6)]);
    let rust = tree_sitter_rust::LANGUAGE.into();
    assert_eq!(regions_of(&rust, "fn f() { let x = 1 }\n"), vec![missing(&rust, "let_declaration", (9, 18), 18)]);
}

#[test]
fn source_error_recovery_skipped_is_an_error_region() {
    assert_eq!(
        regions_of(&tree_sitter_rust::LANGUAGE.into(), "fn f() { let = 1; }\n"),
        vec![region(ErrorRegionKind::Error, 13, 14)]
    );
}

#[test]
fn an_error_inside_an_error_is_part_of_the_outer_region() {
    assert_eq!(
        regions_of(&tree_sitter_python::LANGUAGE.into(), "x = )\ny = (\n"),
        vec![region(ErrorRegionKind::Error, 0, 11)]
    );
}

/// Every node of a parse with a `MISSING` token and an `ERROR`, read back to
/// front and then front to back, answers whether it is `MISSING` and whether
/// it holds an error through the tree backer as the tree does.
#[test]
fn tree_nodes_answer_missing_and_error_holding_as_the_tree_does() {
    let source = "def f(:\n    pass\nx = )\n";
    let tree = parse_tree(&tree_sitter_python::LANGUAGE.into(), source);
    let work = LayoutWorkCounter::default();
    let mut nodes = TreeNodes::new(&tree, source.as_bytes(), &work);
    let count = descendant_count(&tree.root_node());
    let (mut missing, mut holding) = (0, 0);
    for index in (0..count).rev().chain(0..count) {
        let at = NodeIndex::new(index);
        let node = node_at_index(&tree, at).expect("a node at every index");
        assert_eq!(nodes.missing(at), node.is_missing(), "whether {index} is MISSING");
        assert_eq!(nodes.holds_error(at), node.has_error() || node.is_error(), "whether {index} holds an error");
        missing += u32::from(node.is_missing());
        holding += u32::from(node.has_error() && !node.is_error() && !node.is_missing());
    }
    assert!(missing > 0 && holding > 0, "a MISSING token ({missing}) and nodes holding an error below them ({holding})");
}

/// A lone `ERROR` token, the bytes the lexer could not read, holds an error
/// through the tree backer, itself included, as every `ERROR` does, though
/// the tree charges its error to the `ERROR` around it (`Node::has_error`).
#[test]
fn a_lone_error_token_holds_an_error() {
    let source = "x = 1 $ 2\n";
    let tree = parse_tree(&tree_sitter_python::LANGUAGE.into(), source);
    let work = LayoutWorkCounter::default();
    let mut nodes = TreeNodes::new(&tree, source.as_bytes(), &work);
    let lone: Vec<u32> = (0..descendant_count(&tree.root_node()))
        .filter(|&index| node_at_index(&tree, NodeIndex::new(index)).is_some_and(|node| node.is_error() && !node.has_error()))
        .collect();
    assert!(!lone.is_empty(), "a lone ERROR token");
    for index in lone {
        assert!(nodes.holds_error(NodeIndex::new(index)), "the lone ERROR token at {index} holds an error");
    }
}

