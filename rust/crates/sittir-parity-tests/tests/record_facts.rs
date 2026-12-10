//! A parsed record's side record keeps its node facts only where its slot
//! cannot state them: a record that is aliased, an extra, holds an error or
//! a missing node, abuts the next token, or lies under an extra or an
//! `ERROR`; one whose header's kind is not its facts' kind, whose field is
//! not its slot's, or whose named flag is not its kind's; and one no slot
//! holds, as the root. Every other record's kind is its header's, its field
//! its slot's and its named flag its kind's. What the navigation readers
//! answer is `navigation_parity`'s.
#![cfg(feature = "arena")]

use sittir_core::arena::side::SideRecord;
use sittir_core::arena::{header_of, Address, ArenaRead, Cell, CellWord, HydrateNode, ListCell, RecordCells, RecordGrammar};
use sittir_core::engine::{Engine, EngineGrammar};
use sittir_core::options::ResolvedOptions;
use sittir_core::types::KindId;
use sittir_parity_tests::{edge_and_malformed_sources, records_under};

fn side_of(arena: &dyn ArenaRead, at: Address) -> SideRecord {
    SideRecord::read(arena, Address(arena.words(at, 2).expect("a header")[1])).expect("a side record")
}

fn kind_of<G: RecordGrammar>(arena: &dyn ArenaRead, at: Address) -> KindId {
    header_of(arena.words(at, 1).expect("a header")[0], G::KIND_BITS).0
}

/// Whether the record at `at` lies under an extra or an `ERROR`, or is one.
fn within<G: RecordGrammar>(arena: &dyn ArenaRead, at: Address) -> bool {
    let mut above = Some(at);
    while let Some(record) = above {
        let side = side_of(arena, record);
        if kind_of::<G>(arena, record) == KindId::ERROR || side.held_by_error || side.node.is_some_and(|facts| facts.extra) {
            return true;
        }
        above = side.parent;
    }
    false
}

/// On every fixture of the grammar `name`: each record a cell names that
/// keeps node facts its slot and its kind state.
fn facts_against_slots<G: RecordGrammar + Copy, N: HydrateNode + RecordCells>(name: &str, grammar: G, options: fn() -> ResolvedOptions) -> Vec<String> {
    let mut found = Vec::new();
    for source in edge_and_malformed_sources(name) {
        let mut engine = Engine::new(grammar, options()).expect("an engine");
        let (parsed, _) = engine.parse_placed::<N>(&source).expect("a read");
        let Some(root) = parsed.root else { continue };
        let built = engine.written().built();
        let arena: &dyn ArenaRead = &*built;
        for holder in records_under(arena, root, N::shape, G::KIND_BITS) {
            let holder_kind = kind_of::<G>(arena, holder);
            let shape = N::shape(holder_kind).unwrap_or_else(|| panic!("{name}: the record at {holder:?} names {holder_kind:?}, a kind with no record shape"));
            for cell in shape.cells {
                let held = arena.words(holder, shape.words).expect("a record")[cell.word as usize];
                let items: Vec<u32> = match cell.run {
                    None => vec![held],
                    Some(_) if held == 0 => Vec::new(),
                    Some(width) => ListCell::of_word(CellWord(held), arena).expect("a list").items(arena, width).expect("its items").map(|item| item[0]).collect(),
                };
                for value in items {
                    let Ok(Cell::Child { at, .. }) = Cell::decode(CellWord(value), arena, G::KIND_BITS) else { continue };
                    let side = side_of(arena, at);
                    let Some(facts) = side.node else { continue };
                    let kind = kind_of::<G>(arena, at);
                    let stated = facts.alias.is_none() && !(facts.extra || facts.missing || facts.holds_error || facts.abuts_next) && facts.kind == kind && facts.field == cell.field && facts.named == G::named_kind(kind);
                    if stated && !within::<G>(arena, at) {
                        found.push(format!("{name}: a record of {} in the {} of a {} keeps node facts its slot and its kind state, in {:?}", G::kind_name(kind), cell.key, G::kind_name(holder_kind), source.chars().take(60).collect::<String>()));
                    }
                }
            }
        }
    }
    found
}

#[test]
fn a_record_keeps_node_facts_only_where_its_slot_cannot_state_them() {
    let mut found = facts_against_slots::<_, sittir_rust::render::AnyNode>("rust", sittir_rust::RustGrammar, sittir_rust::render::options::defaults);
    found.extend(facts_against_slots::<_, sittir_typescript::render::AnyNode>("typescript", sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults));
    found.extend(facts_against_slots::<_, sittir_python::render::AnyNode>("python", sittir_python::PythonGrammar, sittir_python::render::options::defaults));
    found.extend(facts_against_slots::<_, sittir_regex::render::AnyNode>("regex", sittir_regex::RegexGrammar, sittir_regex::render::options::defaults));
    found.extend(facts_against_slots::<_, sittir_scm::render::AnyNode>("scm", sittir_scm::ScmGrammar, sittir_scm::render::options::defaults));
    assert!(found.is_empty(), "{} records keep facts their slot states:\n  {}", found.len(), found.iter().take(20).cloned().collect::<Vec<_>>().join("\n  "));
}

#[test]
fn a_well_formed_read_keeps_node_facts_for_its_root_alone() {
    let mut engine = Engine::new(sittir_rust::RustGrammar, sittir_rust::render::options::defaults()).expect("an engine");
    let root = engine.parse_records::<sittir_rust::render::AnyNode>("fn f(a: u8) -> u8 { a + 1 }\n").expect("a parse").root.expect("a root");
    let built = engine.written().built();
    let arena: &dyn ArenaRead = &*built;
    let records = records_under(arena, root, sittir_rust::render::AnyNode::shape, sittir_rust::RustGrammar::KIND_BITS);
    let kept: Vec<&str> = records.iter().filter(|&&at| side_of(arena, at).node.is_some()).map(|&at| sittir_rust::RustGrammar::kind_name(kind_of::<sittir_rust::RustGrammar>(arena, at))).collect();
    assert!(records.len() > 4, "the read's records: {records:?}");
    assert_eq!(kept, ["source_file"], "the records keeping node facts");
}
