//! A read's diagnostics come in its parse's order, kept by its records read
//! as its tree has them, and its records render its source from their source
//! with no text written for a token the parser inserted: nested errors in
//! Rust's `($)`, a Rust root that is an `ERROR`, a missing token, and C#'s
//! `#line 1 // c` with its final line break, whose directive writes its
//! comment once.
#![cfg(feature = "arena")]

use semmetree_core::arena::{HydrateNode, RecordCells, RecordGrammar};
use semmetree_core::engine::{Backing as _, Engine};
use semmetree_core::nodes::Nodes as _;
use semmetree_core::options::ResolvedOptions;
use semmetree_core::slot::ChangedEdges;
use semmetree_core::types::{NodeIndex, Span};
use semmetree_core::{ErrorRegion, ErrorRegionKind};
use semmetree_parity_tests::{parsed, rendered_text};

/// `source` read by a grammar: its error regions through its tree and as
/// its records read keeps them (`ParsedRecords::errors`, what a read into
/// records answers for its errors), whether its tree's root is an `ERROR`,
/// and its records rendered from their source and through the templates.
struct Read {
    tree: Vec<ErrorRegion>,
    kept: Vec<ErrorRegion>,
    root_is_error: bool,
    from_source: Result<String, String>,
    through_templates: Result<String, String>,
}

fn read<G: RecordGrammar + Copy, N: HydrateNode + RecordCells>(grammar: G, options: fn() -> ResolvedOptions, source: &str) -> Read {
    let tree = parsed(grammar, options(), source);
    let mut engine = Engine::new(grammar, options()).expect("an engine");
    let resolved = engine.options().clone();
    let records = engine.parse_records::<N>(source).expect("a read");
    let root = records.root.expect("a root record");
    let built = engine.built();
    let render = |templates| engine.render_at(built, root, None, ChangedEdges::default(), &resolved, templates, |_| Ok(())).map(rendered_text).map_err(|why| format!("{why:?}"));
    let root_is_error = tree.nodes().kid(NodeIndex::ROOT).error();
    Read { tree: tree.error_regions(), kept: records.errors, root_is_error, from_source: render(false), through_templates: render(true) }
}

fn rust(source: &str) -> Read {
    read::<_, semmetree_rust::render::AnyNode>(semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults, source)
}

/// The read keeps its tree's regions, in source order, and its records
/// render its source from their source.
fn assert_kept(name: &str, source: &str, read: &Read) {
    assert_eq!(read.kept, read.tree, "{name}: the records read keeps its tree's regions");
    assert!(read.tree.windows(2).all(|pair| pair[0].span.start <= pair[1].span.start), "{name}: its regions in source order: {:?}", read.tree);
    assert_eq!(read.from_source.as_deref(), Ok(source), "{name}: its records render its source");
}

#[test]
fn nested_errors_are_one_region_kept_as_the_tree_has_it() {
    let source = "($)";
    let read = rust(source);
    assert_eq!(read.tree, [ErrorRegion { kind: ErrorRegionKind::Error, span: Span { start: 0, end: 3 } }]);
    assert_kept(source, source, &read);
}

#[test]
fn an_error_root_keeps_its_region_and_renders_its_source() {
    let arms = "{\n  (a, ..) => a,\n  B(..) => c,\n  D{f: |x| x, ..} => g\n}";
    for (name, before) in [("an error root", ""), ("an error root behind a blank", "\n\n  ")] {
        let source = format!("{before}{arms}");
        let read = rust(&source);
        assert!(read.root_is_error, "{name}: the root is an ERROR");
        let start = semmetree_core::types::narrow(before.len());
        assert_eq!(read.tree, [ErrorRegion { kind: ErrorRegionKind::Error, span: Span { start, end: start + 56 } }]);
        assert_kept(name, &source, &read);
    }
}

#[test]
fn a_missing_token_is_a_region_and_writes_no_text() {
    let source = "fn f() { let x = 1 }\n";
    let read = rust(source);
    assert!(matches!(read.tree.as_slice(), [ErrorRegion { kind: ErrorRegionKind::Missing { .. }, span: Span { start: 18, end: 18 } }]), "{:?}", read.tree);
    assert_kept("a missing token", source, &read);
}

#[test]
fn a_line_directive_writes_its_comment_once() {
    let source = "#line 1 // c\n";
    let read = read::<_, semmetree_csharp::render::AnyNode>(semmetree_csharp::CsharpGrammar, semmetree_csharp::render::options::defaults, source);
    assert!(read.tree.is_empty(), "{:?}", read.tree);
    assert_kept("a line directive", source, &read);
    assert_eq!(read.through_templates.as_deref().map(|written| written.matches("// c").count()), Ok(1), "through the templates: {:?}", read.through_templates);
}
