//! A read's leaf placed in a built record (`coordinate_cell`) is named by
//! its own `TextRef` when no side of it holds an entry, so nothing holds its
//! read; a leaf with a side is named by a link record, which names it by its
//! holder and its site there and keeps the kind and span its holder's cell
//! gives at that site.
#![cfg(feature = "arena")]

use sittir_core::arena::{coordinate_cell, header_of, text_span, Address, ArenaChunks, ArenaError, ArenaRead, Cell, HydrateNode, RecordCells, RecordGrammar, RecordSink};
use sittir_core::engine::{Engine, EngineGrammar};
use sittir_core::options::ResolvedOptions;
use sittir_core::slot::NodeCoordinate;
use sittir_core::trivia_store::Place;
use sittir_core::types::{KindId, NodeId, NodeIndex, Span, TreeId};
use sittir_parity_tests::read_fixtures;

/// Each cell of the record at `holder`, by word and item.
fn cells_of<N: RecordCells>(arena: &dyn ArenaRead, holder: Address) -> Vec<(u32, u32, Cell)> {
    let kind = header_of(arena.words(holder, 1).expect("a header")[0]).0;
    let shape = N::shape(kind).unwrap_or_else(|| panic!("the record at {holder:?} names {kind:?}, a kind with no record shape"));
    let words = arena.words(holder, shape.words).expect("a record");
    let mut cells = Vec::new();
    for &cell in shape.cells {
        for (item, value) in (0..).zip(sittir_parity_tests::slot_cells(arena, words, cell)) {
            cells.push((cell.word, item, Cell::decode(value, arena).expect("a cell")));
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
fn recovered<N: RecordCells>(arena: &dyn ArenaRead, name: NodeId) -> (KindId, Span) {
    let [word, item] = name.site().expect("a leaf's site");
    match cells_of::<N>(arena, Address(name.address())).into_iter().find(|&(at, index, _)| at == word && index == item) {
        Some((_, _, Cell::Leaf { kind, text, .. })) => (kind, leaf_span(arena, text)),
        other => panic!("{name:?} names {other:?}"),
    }
}

/// Every parsed leaf of `name`'s fixtures placed as a built record's cell
/// places it that is named otherwise than its sides say: a leaf with no side
/// by anything but its own `TextRef`, a leaf with a side by anything but a
/// link that gives back the kind, span and name it was written with and its
/// holder's cell's kind and span; the leaves linked; and the leaves named by
/// their `TextRef`.
fn placed_leaves<G: RecordGrammar + EngineGrammar + Copy, N: HydrateNode + RecordCells>(name: &str, grammar: G, options: fn() -> ResolvedOptions) -> (Vec<String>, usize, usize) {
    let mut differ = Vec::new();
    let mut linked = 0;
    let mut named_by_text = 0;
    for source in read_fixtures(name) {
        let mut engine = Engine::new(grammar, options()).expect("an engine");
        let Some(root) = engine.parse_records::<N>(&source).unwrap_or_else(|refusal| panic!("{name} {source:?}: a read: {refusal}")).root else { continue };
        let leaves: Vec<(NodeCoordinate, Address, (KindId, Span))> = {
            let built = engine.written().built();
            sittir_parity_tests::records_under(&*built, root, N::shape)
                .into_iter()
                .flat_map(|holder| cells_of::<N>(&*built, holder).into_iter().map(move |(word, item, cell)| (holder, word, item, cell)))
                .filter_map(|(holder, word, item, cell)| match cell {
                    Cell::Leaf { kind, text, .. } => {
                        let span = leaf_span(&*built, text);
                        let name = NodeId::leaf(holder.0, word, item);
                        Some((NodeCoordinate { kind: Some(kind), ..NodeCoordinate::new(TreeId(0), NodeIndex(0), NodeIndex(0), span) }.named(Some(name)), text, recovered::<N>(&*built, name)))
                    }
                    _ => None,
                })
                .collect()
        };
        let store = engine.written().clone();
        let mut chunks = engine.written().built_mut();
        for (coordinate, own_text, (held_kind, held_span)) in leaves {
            let leaf = coordinate.name().expect("a name");
            let sides = store.sides(Place::Node(leaf), &*chunks).expect("the leaf's sides").unwrap_or_default();
            let sided = [&sides.leading, &sides.trailing].into_iter().any(|side| side.as_ref().is_some_and(|entries| !entries.is_empty()));
            let mut unlinked = |_: &NodeCoordinate| Err(ArenaError::Unwritable("a node no link names"));
            let word = coordinate_cell(&mut RecordSink::built(&mut chunks, &store, &mut unlinked), &coordinate).expect("a placed leaf");
            let arena: &ArenaChunks = &chunks;
            let wrote = (coordinate.kind.expect("a kind"), coordinate.span, leaf);
            match (Cell::decode(word, arena).expect("a cell"), sided) {
                (Cell::Leaf { kind, text, .. }, false) => {
                    named_by_text += 1;
                    if (kind, text) != (held_kind, own_text) {
                        differ.push(format!("{name} {wrote:?}: named by the TextRef {text:?} of {kind:?}, its own {own_text:?} of {held_kind:?}"));
                    }
                }
                (Cell::ReadLeaf { kind, name: linked_name, span, .. }, true) => {
                    linked += 1;
                    if (kind, span, linked_name) != wrote || (held_kind, held_span) != (kind, span) {
                        differ.push(format!("{name} {wrote:?}: link gives {kind:?} {span:?} {linked_name:?}, holder's cell {held_kind:?} {held_span:?}"));
                    }
                }
                (cell, sided) => differ.push(format!("{name} {wrote:?}: a leaf {} named by {cell:?}", if sided { "with a side" } else { "with no side" })),
            }
        }
    }
    (differ, linked, named_by_text)
}

#[test]
fn a_placed_leaf_is_named_by_its_text_ref_unless_a_side_of_it_holds_an_entry_and_a_link_keeps_the_kind_and_span_its_holder_gives() {
    let checked = [
        ("python", placed_leaves::<sittir_python::PythonGrammar, sittir_python::render::AnyNode>("python", sittir_python::PythonGrammar, sittir_python::render::options::defaults)),
        ("regex", placed_leaves::<sittir_regex::RegexGrammar, sittir_regex::render::AnyNode>("regex", sittir_regex::RegexGrammar, sittir_regex::render::options::defaults)),
        ("rust", placed_leaves::<sittir_rust::RustGrammar, sittir_rust::render::AnyNode>("rust", sittir_rust::RustGrammar, sittir_rust::render::options::defaults)),
        ("scm", placed_leaves::<sittir_scm::ScmGrammar, sittir_scm::render::AnyNode>("scm", sittir_scm::ScmGrammar, sittir_scm::render::options::defaults)),
        ("typescript", placed_leaves::<sittir_typescript::TypeScriptGrammar, sittir_typescript::render::AnyNode>("typescript", sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults)),
    ];
    let mut linked_in_all = 0;
    for (name, (differ, linked, named_by_text)) in checked {
        assert!(named_by_text > 0, "{name}: its fixtures place leaves with no side");
        assert!(differ.is_empty(), "{name}: leaves named otherwise than their sides say:\n  {}", differ.join("\n  "));
        linked_in_all += linked;
    }
    assert!(linked_in_all > 0, "the fixtures place leaves with a side");
}
