//! A link record names a node a read left with no record of its own, by
//! its holder and its site there, and keeps the kind and span its holder's
//! cell gives at that site.
#![cfg(feature = "arena")]

use sittir_core::arena::side::{RunEntry, SideRecord};
use sittir_core::arena::{coordinate_cell, header_of, text_span, Address, ArenaChunks, ArenaError, ArenaRead, Cell, CellWord, HydrateNode, ListCell, RecordCells, RecordGrammar, RecordSink};
use sittir_core::engine::{Engine, EngineGrammar};
use sittir_core::options::ResolvedOptions;
use sittir_core::slot::NodeCoordinate;
use sittir_core::types::{KindId, NodeId, NodeIndex, Span, TreeId};
use sittir_parity_tests::read_fixtures;

/// The records under `root`, its own first.
fn records_under(arena: &dyn ArenaRead, root: Address) -> Vec<Address> {
    let mut records = Vec::new();
    let mut pending = vec![root];
    while let Some(at) = pending.pop() {
        records.push(at);
        let side = SideRecord::read(arena, Address(arena.words(at, 2).expect("a header")[1])).expect("a side record");
        pending.extend(side.run.iter().filter_map(|entry| if let RunEntry::Record { at } = *entry { Some(at) } else { None }));
    }
    records
}

/// Each cell of the record at `holder`, by word and item.
fn cells_of<N: RecordCells>(arena: &dyn ArenaRead, holder: Address, bits: u32) -> Vec<(u32, u32, Cell)> {
    let kind = header_of(arena.words(holder, 1).expect("a header")[0], bits).0;
    let shape = N::shape(kind).unwrap_or_else(|| panic!("the record at {holder:?} names {kind:?}, a kind with no record shape"));
    let words = arena.words(holder, shape.words).expect("a record");
    let mut cells = Vec::new();
    for &cell in shape.cells {
        match cell.run {
            None => cells.push((cell.word, 0, Cell::decode(CellWord(words[cell.word as usize]), arena, bits).expect("a cell"))),
            Some(_) if words[cell.word as usize] == 0 => {}
            Some(width) => {
                let items = ListCell::of_word(CellWord(words[cell.word as usize]), arena).expect("a list").items(arena, width).expect("items");
                for (item, value) in (0..).zip(items) {
                    cells.push((cell.word, item, Cell::decode(CellWord(value[0]), arena, bits).expect("an item")));
                }
            }
        }
    }
    cells
}

/// The byte span a read's leaf's `TextRef` at `text` names in its source.
fn leaf_span(arena: &dyn ArenaRead, text: Address) -> Span {
    text_span(arena.text_ref_at(text).expect("a TextRef")).expect("a read's slice")
}

/// The kind and span of the node `name` names, from its holder's cell at
/// its site.
fn recovered<N: RecordCells>(arena: &dyn ArenaRead, name: NodeId, bits: u32) -> (KindId, Span) {
    let [word, item] = name.site().expect("a leaf's site");
    match cells_of::<N>(arena, Address(name.address()), bits).into_iter().find(|&(at, index, _)| at == word && index == item) {
        Some((_, _, Cell::Leaf { kind, text, .. })) => (kind, leaf_span(arena, text)),
        other => panic!("{name:?} names {other:?}"),
    }
}

/// Every parsed leaf of `name`'s fixtures linked as a built record's cell
/// links it whose link does not give back the kind, span and name it was
/// written with, or whose holder's cell gives another kind or span; and the
/// leaves linked.
fn linked_leaves<G: RecordGrammar + EngineGrammar + Copy, N: HydrateNode + RecordCells>(name: &str, grammar: G, options: fn() -> ResolvedOptions) -> (Vec<String>, usize) {
    let mut differ = Vec::new();
    let mut linked = 0;
    for source in read_fixtures(name) {
        let mut engine = Engine::new(grammar, options()).expect("an engine");
        let Some(root) = engine.parse_records::<N>(&source).unwrap_or_else(|refusal| panic!("{name} {source:?}: a read: {refusal}")).root else { continue };
        let bits = G::KIND_BITS;
        let leaves: Vec<(NodeCoordinate, (KindId, Span))> = {
            let built = engine.written().built();
            records_under(&*built, root)
                .into_iter()
                .flat_map(|holder| cells_of::<N>(&*built, holder, bits).into_iter().map(move |(word, item, cell)| (holder, word, item, cell)))
                .filter_map(|(holder, word, item, cell)| match cell {
                    Cell::Leaf { kind, text, .. } => {
                        let span = leaf_span(&*built, text);
                        let name = NodeId::leaf(holder.0, word, item);
                        Some((NodeCoordinate { kind: Some(kind), ..NodeCoordinate::new(TreeId(0), NodeIndex(0), NodeIndex(0), span) }.named(Some(name)), recovered::<N>(&*built, name, bits)))
                    }
                    _ => None,
                })
                .collect()
        };
        let store = engine.written().clone();
        let mut chunks = engine.written().built_mut();
        for (coordinate, (held_kind, held_span)) in leaves {
            let mut unlinked = |_: &NodeCoordinate| Err(ArenaError::Unwritable("a node no link names"));
            let word = coordinate_cell(&mut RecordSink::built(&mut chunks, &store, &mut unlinked), &coordinate).expect("a link");
            let arena: &ArenaChunks = &chunks;
            let Cell::ReadLeaf { kind, name: linked_name, span, .. } = Cell::decode(word, arena, bits).expect("a link record") else { panic!("{coordinate:?} links no leaf") };
            linked += 1;
            let wrote = (coordinate.kind.expect("a kind"), coordinate.span, coordinate.name().expect("a name"));
            if (kind, span, linked_name) != wrote || (held_kind, held_span) != (kind, span) {
                differ.push(format!("{name} {wrote:?}: link gives {kind:?} {span:?} {linked_name:?}, holder's cell {held_kind:?} {held_span:?}"));
            }
        }
    }
    (differ, linked)
}

#[test]
fn a_link_keeps_the_kind_and_span_its_holder_gives() {
    let checked = [
        ("python", linked_leaves::<sittir_python::PythonGrammar, sittir_python::render::AnyNode>("python", sittir_python::PythonGrammar, sittir_python::render::options::defaults)),
        ("regex", linked_leaves::<sittir_regex::RegexGrammar, sittir_regex::render::AnyNode>("regex", sittir_regex::RegexGrammar, sittir_regex::render::options::defaults)),
        ("rust", linked_leaves::<sittir_rust::RustGrammar, sittir_rust::render::AnyNode>("rust", sittir_rust::RustGrammar, sittir_rust::render::options::defaults)),
        ("scm", linked_leaves::<sittir_scm::ScmGrammar, sittir_scm::render::AnyNode>("scm", sittir_scm::ScmGrammar, sittir_scm::render::options::defaults)),
        ("typescript", linked_leaves::<sittir_typescript::TypeScriptGrammar, sittir_typescript::render::AnyNode>("typescript", sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults)),
    ];
    for (name, (differ, linked)) in checked {
        assert!(linked > 0, "{name}: its fixtures link leaves");
        assert!(differ.is_empty(), "{name}: links whose kind or span is not their holder's cell's:\n  {}", differ.join("\n  "));
    }
}
