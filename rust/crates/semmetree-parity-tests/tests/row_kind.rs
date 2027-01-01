//! The kind a parsed leaf's cell holds is the kind its row holds, and so is
//! the kind a `MISSING` unit's cell holds: a read stamps one kind per node,
//! and every reader takes it from the row (`Engine::backer_parity`).
#![cfg(feature = "arena")]

use semmetree_core::arena::{HydrateNode, RecordCells, RecordGrammar};
use semmetree_core::engine::Engine;
use semmetree_core::options::ResolvedOptions;
use semmetree_parity_tests::{read_fixtures, with_errors};

fn rows_hold_cell_kinds<G: RecordGrammar + Copy, N: HydrateNode + RecordCells>(name: &str, grammar: G, options: fn() -> ResolvedOptions) -> u32 {
    let mut compared = 0;
    for source in read_fixtures(name).into_iter().chain([with_errors(name).to_owned()]) {
        let parity = Engine::new(grammar, options()).expect("an engine").backer_parity::<N>(&source).unwrap_or_else(|refusal| panic!("{name} {source:?}: a read: {refusal}"));
        assert_eq!((parity.differing, parity.first), (0, None), "{name} {source:?}: a cell holds a kind other than its row's: {parity:?}");
        compared += parity.nodes;
    }
    compared
}

#[test]
fn every_cell_holds_the_kind_of_its_row() {
    let compared = [
        rows_hold_cell_kinds::<_, ::semmetree_python::render::AnyNode>("python", ::semmetree_python::PythonGrammar, ::semmetree_python::render::options::defaults),
        rows_hold_cell_kinds::<_, ::semmetree_regex::render::AnyNode>("regex", ::semmetree_regex::RegexGrammar, ::semmetree_regex::render::options::defaults),
        rows_hold_cell_kinds::<_, ::semmetree_rust::render::AnyNode>("rust", ::semmetree_rust::RustGrammar, ::semmetree_rust::render::options::defaults),
        rows_hold_cell_kinds::<_, ::semmetree_scm::render::AnyNode>("scm", ::semmetree_scm::ScmGrammar, ::semmetree_scm::render::options::defaults),
        rows_hold_cell_kinds::<_, ::semmetree_typescript::render::AnyNode>("typescript", ::semmetree_typescript::TypeScriptGrammar, ::semmetree_typescript::render::options::defaults),
    ];
    assert!(compared.iter().all(|&nodes| nodes > 0), "every grammar compared some node: {compared:?}");
}
