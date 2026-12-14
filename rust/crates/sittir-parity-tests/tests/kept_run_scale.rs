//! A walk of a read whose records keep their runs, and a render of one
//! through its source's records, decode run entries in proportion to the
//! nodes: a record that keeps its run keeps every row, its cells in the
//! run's order, so the row a cell names lies just ahead of where the
//! listing stands (`RunNodes::row_ahead`). Each source is read at two sizes,
//! and the larger may decode at most twice the smaller's entries and a few
//! more.
#![cfg(feature = "arena")]

use sittir_core::arena::side::{run_entries_decoded, SideRecord};
use sittir_core::arena::{text_span, Address, ArenaRead, HydrateNode, RecordCells, RecordGrammar};
use sittir_core::engine::{Backing as _, Engine, ReadSources, SourceRecords};
use sittir_core::nodes::{Nodes as _, Visit};
use sittir_core::options::ResolvedOptions;
use sittir_core::slot::NodeCoordinate;
use sittir_core::types::{NodeId, NodeIndex, TreeId};

/// The entries the larger read may decode past twice the smaller's.
const SLACK: u64 = 16;

/// The run entries a walk of every node of `source`'s read decodes.
fn walked<G: RecordGrammar + Copy, N: HydrateNode + RecordCells>(grammar: G, options: fn() -> ResolvedOptions, source: &str) -> u64 {
    let mut engine = Engine::new(grammar, options()).expect("an engine");
    let root = engine.parse_records::<N>(source).expect("a parse").root.expect("a root");
    let built = engine.written().built();
    let tree = sittir_core::engine::Records::over(&engine, &built, root).expect("the records from the root's");
    let before = run_entries_decoded();
    tree.nodes().walk(NodeIndex::ROOT, &mut |_, _| Visit::Enter);
    run_entries_decoded() - before
}

/// The run entries a render of `source`'s read decodes, rendered from its
/// root's record through the records the read left of the source.
fn rendered(source: &str) -> u64 {
    let mut engine = Engine::new(sittir_python::PythonGrammar, sittir_python::render::options::defaults()).expect("an engine");
    let root = engine.parse_records::<sittir_python::render::AnyNode>(source).expect("a parse").root.expect("a root");
    let options = engine.options().clone();
    let built = engine.written().built();
    let arena: &dyn ArenaRead = &*built;
    let span = SideRecord::read(arena, Address(arena.words(root, 2).expect("a header")[1])).expect("a side record").at.and_then(text_span).expect("a parsed record's span");
    let coordinate = NodeCoordinate { kind: Some(arena.header_kind(root).expect("a kind")), ..NodeCoordinate::new(TreeId(0), NodeIndex(0), NodeIndex(0), span) }.named(Some(NodeId::record(root.0)));
    let records = SourceRecords::new(&engine, &built, |_| Ok(()));
    let read = ReadSources::over(&records);
    let before = run_entries_decoded();
    sittir_python::render::render_node_parts(sittir_core::SlotValue::Coord(coordinate), &sittir_core::prepare::RenderContext::new(&options, &read)).expect("a render");
    run_entries_decoded() - before
}

/// `a0, a1, …` to `n` names.
fn names(n: usize) -> String {
    (0..n).map(|item| format!("a{item}")).collect::<Vec<_>>().join(", ")
}

/// Asserts the entries `decoded` decodes for each of `sources`' two sizes
/// grow no faster than the sizes.
fn in_proportion(grammar: &str, decoded: impl Fn(&str) -> u64, sources: impl Fn(usize) -> Vec<String>) {
    for (small, large) in sources(100).iter().zip(sources(200)) {
        let (small_decoded, large_decoded) = (decoded(small), decoded(&large));
        assert!(large_decoded <= 2 * small_decoded + SLACK, "{grammar} {:?}: {small_decoded} entries at 100, {large_decoded} at 200", &large[..large.len().min(24)]);
    }
}

#[test]
fn a_walk_of_records_that_keep_their_runs_decodes_entries_in_proportion_to_their_nodes() {
    in_proportion("python", |source| walked::<_, sittir_python::render::AnyNode>(sittir_python::PythonGrammar, sittir_python::render::options::defaults, source), |n| {
        vec![format!("x = [{}, $]\n", names(n)), format!("f({}, $)\n", names(n)), format!("x = [{}\n", names(n))]
    });
    in_proportion("typescript", |source| walked::<_, sittir_typescript::render::AnyNode>(sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults, source), |n| {
        vec![format!("let x = [{}, #];\n", names(n)), format!("f({}, #);\n", names(n)), format!("let x = [{}\n", names(n))]
    });
    in_proportion("rust", |source| walked::<_, sittir_rust::render::AnyNode>(sittir_rust::RustGrammar, sittir_rust::render::options::defaults, source), |n| {
        vec![format!("fn f() {{ let x = [{}, $]; }}\n", names(n)), format!("fn f() {{ g({}, $); }}\n", names(n))]
    });
}

#[test]
fn a_render_of_a_block_that_keeps_its_run_decodes_entries_in_proportion_to_its_statements() {
    in_proportion("python", rendered, |n| vec![format!("def f():\n{}", "    pass  # c\n".repeat(n)), format!("def f():\n{}    $\n", "    pass\n".repeat(n))]);
}
