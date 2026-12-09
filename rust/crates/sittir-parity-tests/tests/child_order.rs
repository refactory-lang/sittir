//! A parsed record's children in document order come from its cells, in its
//! render body's order, and from its run, which keeps the children no cell
//! names and the rows: so its run names no child one of its cells names, on
//! every fixture of every grammar, malformed sources included. What the
//! navigation readers answer over the children is `navigation_parity`'s.
#![cfg(feature = "arena")]

use sittir_core::arena::side::{RunEntry, SideRecord};
use sittir_core::arena::{header_of, Address, ArenaRead, HydrateNode, RecordCells, RecordGrammar};
use sittir_core::engine::Engine;
use sittir_core::options::ResolvedOptions;
use sittir_parity_tests::{cell_children, edge_and_malformed_sources, records_under};

/// Each run entry, on every fixture of the grammar `name`, that names a
/// child one of its holder's cells names.
fn runs_naming_cell_children<G: RecordGrammar + Copy, N: HydrateNode + RecordCells>(name: &str, grammar: G, options: fn() -> ResolvedOptions) -> Vec<String> {
    let mut found = Vec::new();
    for source in edge_and_malformed_sources(name) {
        let mut engine = Engine::new(grammar, options()).expect("an engine");
        let (parsed, _) = engine.parse_placed::<N>(&source).expect("a read");
        let Some(root) = parsed.root else { continue };
        let built = engine.written().built();
        let arena: &dyn ArenaRead = &*built;
        for holder in records_under(arena, root, N::shape, G::KIND_BITS) {
            let named = cell_children(arena, holder, N::shape, G::KIND_BITS);
            let side = SideRecord::read(arena, Address(arena.words(holder, 2).expect("a header")[1])).expect("a side record");
            for entry in &side.run {
                if let RunEntry::Record { at } = *entry {
                    if named.contains(&at) {
                        let kind = header_of(arena.words(holder, 1).expect("a header")[0], G::KIND_BITS).0;
                        found.push(format!("{name}: a record of {kind:?} names the child at {at:?} in its run and a cell, in {:?}", source.chars().take(60).collect::<String>()));
                    }
                }
            }
        }
    }
    found
}

#[test]
fn a_record_s_run_names_no_child_its_cells_name() {
    let mut found = runs_naming_cell_children::<_, sittir_rust::render::AnyNode>("rust", sittir_rust::RustGrammar, sittir_rust::render::options::defaults);
    found.extend(runs_naming_cell_children::<_, sittir_typescript::render::AnyNode>("typescript", sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults));
    found.extend(runs_naming_cell_children::<_, sittir_python::render::AnyNode>("python", sittir_python::PythonGrammar, sittir_python::render::options::defaults));
    found.extend(runs_naming_cell_children::<_, sittir_regex::render::AnyNode>("regex", sittir_regex::RegexGrammar, sittir_regex::render::options::defaults));
    found.extend(runs_naming_cell_children::<_, sittir_scm::render::AnyNode>("scm", sittir_scm::ScmGrammar, sittir_scm::render::options::defaults));
    assert!(found.is_empty(), "{} run entries name a child a cell names; the first: {}", found.len(), found.first().map_or("", String::as_str));
}
