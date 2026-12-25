//! A parsed record's side record keeps its node facts only where its slot
//! cannot state them: a record that is aliased, an extra, holds an error or
//! a missing node, abuts the next token, or lies under an extra or an
//! `ERROR`; one whose header's kind is not its facts' kind, whose field is
//! not its slot's, or that is not named; and one no slot holds, as the root.
//! Every other record's kind is its header's, its field its slot's, and it
//! is named whatever its slot shows its kind as: a record or leaf a slot
//! holds is a named node in the tree it was read from. What the navigation
//! readers answer is `navigation_parity`'s.
#![cfg(feature = "arena")]

use sittir_core::arena::side::SideRecord;
use sittir_core::arena::{header_of, Address, ArenaRead, Cell, HydrateNode, RecordCells, RecordGrammar};
use sittir_core::engine::{Backing as _, Engine, EngineGrammar, Records};
use sittir_core::nodes::Nodes as _;
use sittir_core::options::ResolvedOptions;
use sittir_core::types::KindId;
use sittir_parity_tests::{edge_and_malformed_sources, fixture_sources, parsed, records_under, tree_nodes, JAVA_CREATIONS};
use std::collections::BTreeMap;

fn side_of(arena: &dyn ArenaRead, at: Address) -> SideRecord {
    SideRecord::read(arena, Address(arena.words(at, 2).expect("a header")[1])).expect("a side record")
}

fn kind_of(arena: &dyn ArenaRead, at: Address) -> KindId {
    header_of(arena.words(at, 1).expect("a header")[0]).0
}

/// Whether the record at `at` lies under an extra or an `ERROR`, or is one.
fn within(arena: &dyn ArenaRead, at: Address) -> bool {
    let mut above = Some(at);
    while let Some(record) = above {
        let side = side_of(arena, record);
        if kind_of(arena, record) == KindId::ERROR || side.held_by_error || side.node.is_some_and(|facts| facts.extra) {
            return true;
        }
        above = side.parent;
    }
    false
}

/// On each of `sources` read by the grammar `name`: each record a cell
/// names that keeps node facts its slot and its kind state.
fn facts_against_slots<G: RecordGrammar + Copy, N: HydrateNode + RecordCells, S: AsRef<str>>(name: &str, grammar: G, options: fn() -> ResolvedOptions, sources: &[S]) -> Vec<String> {
    let mut found = Vec::new();
    for source in sources {
        let source = source.as_ref();
        let mut engine = Engine::new(grammar, options()).expect("an engine");
        let (parsed, _) = engine.parse_placed::<N>(source).expect("a read");
        let Some(root) = parsed.root else { continue };
        let built = engine.written().built();
        let arena: &dyn ArenaRead = &*built;
        for holder in records_under(arena, root, N::shape) {
            let holder_kind = kind_of(arena, holder);
            let shape = N::shape(holder_kind).unwrap_or_else(|| panic!("{name}: the record at {holder:?} names {holder_kind:?}, a kind with no record shape"));
            for cell in shape.cells {
                let words = arena.words(holder, shape.words).expect("a record");
                for value in sittir_parity_tests::slot_cells(arena, words, *cell) {
                    let Ok(Cell::Child { at, .. }) = Cell::decode(value, arena) else { continue };
                    let side = side_of(arena, at);
                    let Some(facts) = side.node else { continue };
                    let kind = kind_of(arena, at);
                    let stated = facts.alias.is_none() && !(facts.extra || facts.missing || facts.holds_error || facts.abuts_next) && facts.kind == kind && facts.field == cell.field && facts.named;
                    if stated && !within(arena, at) {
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
    let mut found = facts_against_slots::<_, sittir_rust::render::AnyNode, _>("rust", sittir_rust::RustGrammar, sittir_rust::render::options::defaults, &edge_and_malformed_sources("rust"));
    found.extend(facts_against_slots::<_, sittir_typescript::render::AnyNode, _>("typescript", sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults, &edge_and_malformed_sources("typescript")));
    found.extend(facts_against_slots::<_, sittir_python::render::AnyNode, _>("python", sittir_python::PythonGrammar, sittir_python::render::options::defaults, &edge_and_malformed_sources("python")));
    found.extend(facts_against_slots::<_, sittir_regex::render::AnyNode, _>("regex", sittir_regex::RegexGrammar, sittir_regex::render::options::defaults, &edge_and_malformed_sources("regex")));
    found.extend(facts_against_slots::<_, sittir_scm::render::AnyNode, _>("scm", sittir_scm::ScmGrammar, sittir_scm::render::options::defaults, &edge_and_malformed_sources("scm")));
    found.extend(facts_against_slots::<_, sittir_java::render::AnyNode, _>("java", sittir_java::JavaGrammar, sittir_java::render::options::defaults, &JAVA_CREATIONS));
    assert!(found.is_empty(), "{} records keep facts their slot states:\n  {}", found.len(), found.iter().take(20).cloned().collect::<Vec<_>>().join("\n  "));
}

#[test]
fn a_well_formed_read_keeps_node_facts_for_its_root_alone() {
    let mut engine = Engine::new(sittir_rust::RustGrammar, sittir_rust::render::options::defaults()).expect("an engine");
    let root = engine.parse_records::<sittir_rust::render::AnyNode>("fn f(a: u8) -> u8 { a + 1 }\n").expect("a parse").root.expect("a root");
    let built = engine.written().built();
    let arena: &dyn ArenaRead = &*built;
    let records = records_under(arena, root, sittir_rust::render::AnyNode::shape);
    let kept: Vec<&str> = records.iter().filter(|&&at| side_of(arena, at).node.is_some()).map(|&at| sittir_rust::RustGrammar::kind_name(kind_of(arena, at))).collect();
    assert!(records.len() > 4, "the read's records: {records:?}");
    assert_eq!(kept, ["source_file"], "the records keeping node facts");
}

/// On each of `sources` read by the grammar `name`: each node its records
/// list that the tree read from the same source names otherwise, named or
/// not (`tree_nodes`), how many nodes were compared, and how many of them
/// are named though their kind is no named kind, by that kind.
fn named_against_tree<G: RecordGrammar + Copy, N: HydrateNode + RecordCells, S: AsRef<str>>(name: &str, grammar: G, options: fn() -> ResolvedOptions, sources: &[S]) -> (Vec<String>, usize, BTreeMap<&'static str, usize>) {
    let (mut found, mut compared, mut unnamed_kinds) = (Vec::new(), 0, BTreeMap::new());
    for source in sources {
        let source = source.as_ref();
        let mut engine = Engine::new(grammar, options()).expect("an engine");
        let Some(root) = engine.parse_records::<N>(source).ok().and_then(|read| read.root) else { continue };
        let built = engine.written().built();
        let records = Records::over(&engine, &built, root).expect("a tree over the records");
        let tree = parsed(grammar, options(), source);
        let (mut of_records, mut of_tree) = (records.nodes(), tree.nodes());
        for (index, in_tree) in tree_nodes(&tree, &records) {
            let (kid, same) = (of_records.kid(index), of_tree.kid(in_tree));
            compared += 1;
            if kid.named && !G::named_kind(kid.display) {
                *unnamed_kinds.entry(G::kind_name(kid.display)).or_default() += 1;
            }
            if kid.named != same.named {
                found.push(format!("{name}: a {} the records name {} and the tree {}, in {:?}", G::kind_name(kid.display), kid.named, same.named, source.chars().take(60).collect::<String>()));
            }
        }
    }
    (found, compared, unnamed_kinds)
}

/// A record or leaf is named as the tree it was read from names it, its
/// side record or row keeping no fact for the flag: the nodes of a hidden
/// kind a slot holds, such as Python's `_simple_statements`, whose slot
/// shows their kind unnamed, among them. On every fixture of the eight
/// grammars, malformed sources included where a grammar has them, and
/// Java's creations.
#[test]
fn a_record_or_leaf_is_named_as_the_tree_names_it() {
    let mut java = fixture_sources("java");
    java.extend(JAVA_CREATIONS.iter().map(|source| (*source).to_owned()));
    let mut found = Vec::new();
    let mut compared = Vec::new();
    for (name, (more, count, unnamed_kinds)) in [
        ("rust", named_against_tree::<_, sittir_rust::render::AnyNode, _>("rust", sittir_rust::RustGrammar, sittir_rust::render::options::defaults, &edge_and_malformed_sources("rust"))),
        ("typescript", named_against_tree::<_, sittir_typescript::render::AnyNode, _>("typescript", sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults, &edge_and_malformed_sources("typescript"))),
        ("python", named_against_tree::<_, sittir_python::render::AnyNode, _>("python", sittir_python::PythonGrammar, sittir_python::render::options::defaults, &edge_and_malformed_sources("python"))),
        ("regex", named_against_tree::<_, sittir_regex::render::AnyNode, _>("regex", sittir_regex::RegexGrammar, sittir_regex::render::options::defaults, &edge_and_malformed_sources("regex"))),
        ("scm", named_against_tree::<_, sittir_scm::render::AnyNode, _>("scm", sittir_scm::ScmGrammar, sittir_scm::render::options::defaults, &edge_and_malformed_sources("scm"))),
        ("go", named_against_tree::<_, sittir_go::render::AnyNode, _>("go", sittir_go::GoGrammar, sittir_go::render::options::defaults, &fixture_sources("go"))),
        ("csharp", named_against_tree::<_, sittir_csharp::render::AnyNode, _>("csharp", sittir_csharp::CsharpGrammar, sittir_csharp::render::options::defaults, &fixture_sources("csharp"))),
        ("java", named_against_tree::<_, sittir_java::render::AnyNode, _>("java", sittir_java::JavaGrammar, sittir_java::render::options::defaults, &java)),
    ] {
        found.extend(more);
        compared.push((name, count, unnamed_kinds));
    }
    println!("nodes compared, and those named though their kind is no named kind, by kind, by grammar: {compared:?}");
    assert!(compared.iter().all(|(_, count, _)| *count > 0), "nodes compared: {compared:?}");
    assert!(found.is_empty(), "{} nodes the records name otherwise than the tree, of {compared:?}:\n  {}", found.len(), found.iter().take(20).cloned().collect::<Vec<_>>().join("\n  "));
}
