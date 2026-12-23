//! A parsed record keeps a row only for a node its cells cannot state. A
//! record that holds an error, a missing node, a trivia row or a row inside a
//! row keeps every row, as an extra and an `ERROR` and every record under one
//! do. In any other record a
//! leaf a cell names has no row: its kind and span are its `TextRef`'s, its
//! field and named flag its slot's, and whether it abuts the next token its
//! span's in the source (`NodeFacts::abuts_next_in`), except where those
//! differ from the leaf's facts, as an aliased leaf's grammar kind, which its
//! `TextRef` does not hold. What the navigation readers answer is
//! `navigation_parity`'s.
#![cfg(feature = "arena")]

use sittir_core::arena::side::{NodeFacts, RunEntry, SideRecord};
use sittir_core::arena::site::CellSite;
use sittir_core::arena::{header_of, Address, ArenaRead, Cell, HydrateNode, RecordCells, RecordGrammar};
use sittir_core::engine::Engine;
use sittir_core::options::ResolvedOptions;
use sittir_core::types::KindId;
use sittir_parity_tests::{edge_and_malformed_sources, records_under, JAVA_CREATIONS};

fn side_of(arena: &dyn ArenaRead, at: Address) -> SideRecord {
    SideRecord::read(arena, Address(arena.words(at, 2).expect("a header")[1])).expect("a side record")
}

/// On each of `sources` read by the grammar `name`: each row a record keeps
/// that its cell states, in a record holding no error, missing node, trivia
/// row or row inside a row, under no extra or `ERROR`; and each leaf no row
/// describes in a record that does or lies under one.
fn rows_against_cells<G: RecordGrammar + Copy, N: HydrateNode + RecordCells, S: AsRef<str>>(name: &str, grammar: G, options: fn() -> ResolvedOptions, sources: &[S]) -> Vec<String> {
    let mut found = Vec::new();
    for source in sources {
        let source = source.as_ref();
        let mut engine = Engine::new(grammar, options()).expect("an engine");
        let (parsed, _) = engine.parse_placed::<N>(source).expect("a read");
        let Some(root) = parsed.root else { continue };
        let built = engine.written().built();
        let arena: &dyn ArenaRead = &*built;
        let at = |text: &str| format!("in {:?}", text.chars().take(60).collect::<String>());
        for holder in records_under(arena, root, N::shape) {
            let kind = header_of(arena.words(holder, 1).expect("a header")[0]).0;
            let shape = N::shape(kind).unwrap_or_else(|| panic!("{name}: the record at {holder:?} names {kind:?}, a kind with no record shape"));
            let side = side_of(arena, holder);
            let mut keeps_every_row = kind == KindId::ERROR || side.held_by_error || side.node.is_some_and(|facts| facts.extra || facts.holds_error);
            let mut above = side.parent;
            while let Some(parent) = above.filter(|_| !keeps_every_row) {
                let up = side_of(arena, parent);
                keeps_every_row = header_of(arena.words(parent, 1).expect("a header")[0]).0 == KindId::ERROR || up.node.is_some_and(|facts| facts.extra);
                above = up.parent;
            }
            let (mut word, mut inside, mut rows) = (0, Vec::new(), Vec::new());
            for entry in &side.run {
                let start = word;
                word += entry.words();
                if let RunEntry::Row { facts, span, inner, site } = *entry {
                    keeps_every_row |= facts.missing || facts.holds_error || facts.extra || site.is_none() || inside.iter().any(|&(from, to)| (from..to).contains(&start));
                    inside.push((word, word + inner));
                    rows.push((facts, span, site));
                }
            }
            if keeps_every_row {
                for cell in shape.cells {
                    let words = arena.words(holder, shape.words).expect("a record");
                    for (item, value) in (0..).zip(sittir_parity_tests::slot_cells(arena, words, *cell)) {
                        let site = CellSite { word: cell.word, item };
                        let leaf = matches!(Cell::decode(value, arena).expect("a cell"), Cell::Leaf { .. });
                        if leaf && side.at_site != Some(site) && !rows.iter().any(|&(_, _, described)| described == Some(site)) {
                            found.push(format!("{name}: a record of {} that keeps its rows names a leaf in its {} at item {item} that no row describes, {}", G::kind_name(kind), cell.key, at(source)));
                        }
                    }
                }
                continue;
            }
            for (facts, span, site) in rows {
                let Some(cell) = site.and_then(|site| shape.cells.iter().find(|cell| cell.word == site.word)) else { continue };
                let stamped = facts.stamped_kind();
                if facts.alias.is_none() && facts.field == cell.field && facts.named == cell.shows_named(stamped, G::named_kind) && facts.abuts_next == NodeFacts::abuts_next_in(source.as_bytes(), span, stamped, G::WHITESPACE) {
                    found.push(format!("{name}: a record of {} keeps the row of the {} {} in its {} at {}..{}, {}", G::kind_name(kind), G::kind_name(stamped), &source[span.range()], cell.key, span.start, span.end, at(source)));
                }
            }
        }
    }
    found
}

#[test]
fn a_record_keeps_a_row_only_for_a_node_its_cells_cannot_state() {
    let mut found = rows_against_cells::<_, sittir_rust::render::AnyNode, _>("rust", sittir_rust::RustGrammar, sittir_rust::render::options::defaults, &edge_and_malformed_sources("rust"));
    found.extend(rows_against_cells::<_, sittir_typescript::render::AnyNode, _>("typescript", sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults, &edge_and_malformed_sources("typescript")));
    found.extend(rows_against_cells::<_, sittir_python::render::AnyNode, _>("python", sittir_python::PythonGrammar, sittir_python::render::options::defaults, &edge_and_malformed_sources("python")));
    found.extend(rows_against_cells::<_, sittir_regex::render::AnyNode, _>("regex", sittir_regex::RegexGrammar, sittir_regex::render::options::defaults, &edge_and_malformed_sources("regex")));
    found.extend(rows_against_cells::<_, sittir_scm::render::AnyNode, _>("scm", sittir_scm::ScmGrammar, sittir_scm::render::options::defaults, &edge_and_malformed_sources("scm")));
    found.extend(rows_against_cells::<_, sittir_java::render::AnyNode, _>("java", sittir_java::JavaGrammar, sittir_java::render::options::defaults, &JAVA_CREATIONS));
    assert!(found.is_empty(), "{} rows against their cells:\n  {}", found.len(), found.iter().take(20).cloned().collect::<Vec<_>>().join("\n  "));
}

/// Each record a read of `source` left that keeps a run, by its kind's name
/// and its run's length, and how many records the read left.
fn runs_kept<G: RecordGrammar + Copy, N: HydrateNode + RecordCells>(grammar: G, options: fn() -> ResolvedOptions, source: &str) -> (Vec<String>, usize) {
    let mut engine = Engine::new(grammar, options()).expect("an engine");
    let root = engine.parse_records::<N>(source).expect("a parse").root.expect("a root");
    let built = engine.written().built();
    let arena: &dyn ArenaRead = &*built;
    let records = records_under(arena, root, N::shape);
    let kept = records.iter().map(|&at| (header_of(arena.words(at, 1).expect("a header")[0]).0, side_of(arena, at).run.len())).filter(|&(_, run)| run > 0).map(|(kind, run)| format!("{} with {run} entries", G::kind_name(kind))).collect();
    (kept, records.len())
}

#[test]
fn a_well_formed_read_whose_leaves_are_none_aliased_keeps_no_run() {
    let (kept, records) = runs_kept::<_, sittir_rust::render::AnyNode>(sittir_rust::RustGrammar, sittir_rust::render::options::defaults, "fn f(a: u8) -> u8 { a + 1 }\n");
    assert!(records > 4, "the read left {records} records");
    assert!(kept.is_empty(), "records keeping a run: {kept:?}");
}

/// A Java creation's cells name its children in the order the source writes
/// them, so no record of its read keeps a run to restore that order.
#[test]
fn a_java_creation_keeps_no_run() {
    for source in JAVA_CREATIONS {
        let (kept, _) = runs_kept::<_, sittir_java::render::AnyNode>(sittir_java::JavaGrammar, sittir_java::render::options::defaults, source);
        assert!(kept.is_empty(), "records keeping a run in {source:?}: {kept:?}");
    }
}
