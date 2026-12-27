//! A snapshot seats each node's sides as the tree's own lookup seats each
//! alone.

use sittir_core::engine::Backing as _;
use sittir_core::engine::EngineGrammar;
use sittir_core::options::ResolvedOptions;
use sittir_core::types::NodeIndex;
use sittir_parity_tests::{load_fixtures, on_deep_stack, parsed, ParityFixture};

/// Each distinct source the grammar's round-trip fixtures read.
fn sources(grammar: &str) -> std::collections::BTreeSet<String> {
    load_fixtures(grammar)
        .into_iter()
        .filter_map(|fixture| match fixture {
            ParityFixture::RoundTrip(fixture) => Some(fixture.source_in),
            ParityFixture::Render { .. } => None,
        })
        .collect()
}

/// How many nodes of `grammar`'s fixture sources snapshot as with their
/// sides seated alone, by lookups of one fresh seating, each measured from
/// the source's start, each side of a fresh parse, so no cache one measure
/// fills answers the other. Nodes an `ERROR` holds, and those a snapshot
/// refuses, are passed over.
fn agree<G: EngineGrammar>(name: &str, grammar: G, options: fn() -> ResolvedOptions) -> usize {
    let parse = |source: &str| parsed(grammar, options(), source);
    let mut agreed = 0;
    for source in sources(name) {
        let count = sittir_core::read::descendant_count(&parse(&source).tree().root_node());
        for index in (0..count).map(NodeIndex::new) {
            let tree = parse(&source);
            if tree.read_error(index).is_some() {
                continue;
            }
            let Some(Ok(snapped)) = tree.snapshot_layouts(index, Some(0)) else {
                continue;
            };
            let tree = parse(&source);
            let seating = tree.seating();
            let alone = tree.snapshot_layouts_seated(index, Some(0), &seating).expect("a node").expect("the node snapshots with its sides seated alone");
            assert_eq!(snapped, alone, "{name} {source:?} at {index:?}");
            agreed += 1;
        }
    }
    agreed
}

#[test]
fn every_python_node_snapshots_as_its_sides_seated_alone() {
    assert_ne!(on_deep_stack(|| agree("python", sittir_python::PythonGrammar, sittir_python::render::options::defaults)), 0);
}

#[test]
fn every_regex_node_snapshots_as_its_sides_seated_alone() {
    assert_ne!(on_deep_stack(|| agree("regex", sittir_regex::RegexGrammar, sittir_regex::render::options::defaults)), 0);
}

#[test]
fn every_rust_node_snapshots_as_its_sides_seated_alone() {
    assert_ne!(on_deep_stack(|| agree("rust", sittir_rust::RustGrammar, sittir_rust::render::options::defaults)), 0);
}

#[test]
fn every_scm_node_snapshots_as_its_sides_seated_alone() {
    assert_ne!(on_deep_stack(|| agree("scm", sittir_scm::ScmGrammar, sittir_scm::render::options::defaults)), 0);
}

#[test]
fn every_typescript_node_snapshots_as_its_sides_seated_alone() {
    assert_ne!(on_deep_stack(|| agree("typescript", sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults)), 0);
}


/// How many nodes a read's records and the tree they were read from
/// snapshot alike, each with its span, its sides, and the sides of its units
/// and flags, on each of `sources` that reads without an `ERROR`; and each
/// that differs. The tree gives a keyword a presence slot keeps a row too,
/// which no reader of a snapshot asks for.
#[cfg(feature = "arena")]
fn records_agree<G: sittir_core::arena::RecordGrammar + Copy, N: sittir_core::arena::HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions, sources: impl IntoIterator<Item = String>) -> (usize, Vec<String>) {
    use sittir_core::engine::Engine;
    use sittir_core::nodes::Nodes as _;
    let (mut agreed, mut apart) = (0, Vec::new());
    for source in sources {
        let tree = parsed(grammar, options(), &source);
        if tree.tree().root_node().has_error() {
            continue;
        }
        let mut engine = Engine::new(grammar, options()).expect("an engine");
        let Some((read, root)) = sittir_parity_tests::rooted(&engine.parse_records::<N>(&source).expect("a read")) else { continue };
        let built = engine.written().built();
        let records = sittir_parity_tests::records_of(&engine, &built, read, root).expect("records");
        let rows = |of: Option<Result<sittir_core::layout::SnapshotLayouts<G::Trivia>, sittir_core::read::ReadError>>| {
            of.expect("a root")
                .expect("a snapshot")
                .into_iter()
                .map(|(index, mut layout)| {
                    layout.units.sort_by(|a, b| (&a.slot, a.item).cmp(&(&b.slot, b.item)));
                    (index, layout)
                })
                .collect::<std::collections::BTreeMap<_, _>>()
        };
        let mut of_tree = rows(tree.snapshot_layouts(NodeIndex::ROOT, Some(0)));
        let same = sittir_parity_tests::tree_nodes(&tree, &records);
        let mut nodes = tree.nodes();
        for (index, layout) in rows(records.snapshot_layouts(NodeIndex::ROOT, Some(0))) {
            let held = same.get(&index).and_then(|at| of_tree.remove(at));
            if held.as_ref() == Some(&layout) {
                agreed += 1;
            } else {
                apart.push(format!("{name} {source:?}: at {index:?}\n  tree {held:?}\n  records {layout:?}"));
            }
        }
        for index in of_tree.into_keys() {
            let kid = nodes.kid(index);
            let holder = nodes.parent(index).expect("a row under the root");
            let holder = nodes.kid(holder);
            if grammar.slot_routes(&mut nodes, &holder).is_none_or(|routed| routed.presence(index).is_none()) {
                apart.push(format!("{name} {source:?}: the records give no row for {kid:?}"));
            }
        }
    }
    (agreed, apart)
}

/// `source` with a comment at each of its spaces.
#[cfg(feature = "arena")]
fn commented(source: &str) -> String {
    source.replace(' ', " /*c*/ ")
}

#[cfg(feature = "arena")]
#[test]
fn a_read_s_records_snapshot_as_the_tree_they_were_read_from() {
    let found = on_deep_stack(|| {
        let both = |name| sources(name).into_iter().flat_map(|source| [commented(&source), source]).collect::<Vec<_>>();
        [
            records_agree::<_, sittir_rust::render::AnyNode>("rust", sittir_rust::RustGrammar, sittir_rust::render::options::defaults, both("rust")),
            records_agree::<_, sittir_typescript::render::AnyNode>("typescript", sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults, both("typescript")),
            records_agree::<_, sittir_python::render::AnyNode>("python", sittir_python::PythonGrammar, sittir_python::render::options::defaults, sources("python")),
        ]
    });
    for (agreed, apart) in &found {
        assert_ne!(*agreed, 0);
        assert!(apart.is_empty(), "{} nodes snapshot apart, {agreed} alike:\n{}", apart.len(), apart.iter().take(12).cloned().collect::<Vec<_>>().join("\n"));
    }
}
