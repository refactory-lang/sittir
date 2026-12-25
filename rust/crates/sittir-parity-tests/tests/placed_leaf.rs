//! A read's leaf placed in a built record (`coordinate_cell`) is named by
//! its own `TextRef`, and the sides it holds are copied to its site in the
//! built record, so nothing holds its read: a write on the read's leaf
//! after the placement stays the read's.
#![cfg(feature = "arena")]

use sittir_core::arena::{header_of, text_span, write_record, write_slot, Address, ArenaChunks, ArenaError, ArenaRead, Cell, HydrateNode, RecordCells, RecordGrammar, RecordSink, WriteCell};
use sittir_core::engine::{Engine, EngineGrammar};
use sittir_core::options::ResolvedOptions;
use sittir_core::slot::{NodeCoordinate, SlotValue};
use sittir_core::trivia_store::{Place, Site};
use sittir_core::types::{ItemIndex, KindId, NodeId, NodeIndex, Span, TreeId};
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

/// Every parsed leaf of `name`'s fixtures placed at word 2 of a built
/// record that is named otherwise than by its own `TextRef`, or whose sides
/// at its site there are not the ones it holds in its read; the leaves
/// placed with a side; and the leaves placed.
fn placed_leaves<G: RecordGrammar + EngineGrammar + Copy, N: HydrateNode + RecordCells + WriteCell<G::Trivia>>(name: &str, grammar: G, options: fn() -> ResolvedOptions) -> (Vec<String>, usize, usize) {
    let mut differ = Vec::new();
    let mut sided_in_all = 0;
    let mut placed = 0;
    for source in read_fixtures(name) {
        let mut engine = Engine::new(grammar, options()).expect("an engine");
        let Some(root) = engine.parse_records::<N>(&source).unwrap_or_else(|refusal| panic!("{name} {source:?}: a read: {refusal}")).root else { continue };
        let leaves: Vec<(NodeCoordinate, Address, KindId)> = {
            let built = engine.written().built();
            sittir_parity_tests::records_under(&*built, root, N::shape)
                .into_iter()
                .flat_map(|holder| cells_of::<N>(&*built, holder).into_iter().map(move |(word, item, cell)| (holder, word, item, cell)))
                .filter_map(|(holder, word, item, cell)| match cell {
                    Cell::Leaf { kind, text, .. } => {
                        let span = leaf_span(&*built, text);
                        let name = NodeId::leaf(holder.0, word, item);
                        Some((NodeCoordinate { kind: Some(kind), ..NodeCoordinate::new(TreeId(0), NodeIndex(0), NodeIndex(0), span) }.named(Some(name)), text, kind))
                    }
                    _ => None,
                })
                .collect()
        };
        let store = engine.written().clone();
        let mut chunks = engine.written().built_mut();
        for (coordinate, own_text, held_kind) in leaves {
            let leaf = coordinate.name().expect("a name");
            let sides = store.sides(Place::Node(leaf), &*chunks).expect("the leaf's sides").unwrap_or_default();
            let sided = [&sides.leading, &sides.trailing].into_iter().any(|side| side.as_ref().is_some_and(|entries| !entries.is_empty()));
            let kind = header_of(chunks.words(Address(leaf.address()), 1).expect("a header")[0]).0;
            let value = SlotValue::<N>::Coord(coordinate.clone());
            let mut unlinked = |_: &NodeCoordinate| Err(ArenaError::Unwritable("a node no link names"));
            let record = write_record(&mut RecordSink::built(&mut chunks, &store, &mut unlinked), kind, 3, None, |_, item| Some((2, item)), |sink, words, _| {
                words[2] = write_slot(sink, &value, "_placed")?.0;
                Ok(())
            })
            .expect("a built record placing the leaf");
            let arena: &ArenaChunks = &chunks;
            let Cell::Child { at, .. } = Cell::decode(record, arena).expect("a cell") else { panic!("a built record") };
            let wrote = (coordinate.kind.expect("a kind"), coordinate.span, leaf);
            placed += 1;
            sided_in_all += usize::from(sided);
            let own = arena.text_ref_at(own_text).expect("the parsed leaf's TextRef");
            match Cell::decode(sittir_core::arena::CellWord(arena.words(at, 3).expect("its words")[2]), arena).expect("a cell") {
                Cell::Leaf { kind, text, .. } if kind == held_kind && text != own_text && arena.text_ref_at(text) == Ok(own) => {}
                cell => differ.push(format!("{name} {wrote:?}: named by {cell:?}, its own TextRef {own_text:?} of {held_kind:?}")),
            }
            let copied = store.sides(Place::site(Site { holder: at, word: 2, item: ItemIndex(0) }), arena).expect("the site's sides").unwrap_or_default();
            let nonempty = |side: &Option<Vec<_>>| side.clone().filter(|entries: &Vec<_>| !entries.is_empty());
            if (nonempty(&copied.leading), nonempty(&copied.trailing)) != (nonempty(&sides.leading), nonempty(&sides.trailing)) {
                let count = |side: &Option<Vec<_>>| side.as_ref().map_or(0, Vec::len);
                differ.push(format!("{name} {wrote:?}: sides at its site of {} and {} entries, in its read of {} and {}", count(&copied.leading), count(&copied.trailing), count(&sides.leading), count(&sides.trailing)));
            }
        }
    }
    (differ, sided_in_all, placed)
}

#[test]
fn a_placed_leaf_is_named_by_a_copy_of_its_text_ref_and_its_sides_are_copied_to_its_site() {
    let checked = [
        ("python", placed_leaves::<sittir_python::PythonGrammar, sittir_python::render::AnyNode>("python", sittir_python::PythonGrammar, sittir_python::render::options::defaults)),
        ("regex", placed_leaves::<sittir_regex::RegexGrammar, sittir_regex::render::AnyNode>("regex", sittir_regex::RegexGrammar, sittir_regex::render::options::defaults)),
        ("rust", placed_leaves::<sittir_rust::RustGrammar, sittir_rust::render::AnyNode>("rust", sittir_rust::RustGrammar, sittir_rust::render::options::defaults)),
        ("scm", placed_leaves::<sittir_scm::ScmGrammar, sittir_scm::render::AnyNode>("scm", sittir_scm::ScmGrammar, sittir_scm::render::options::defaults)),
        ("typescript", placed_leaves::<sittir_typescript::TypeScriptGrammar, sittir_typescript::render::AnyNode>("typescript", sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults)),
    ];
    let mut sided_in_all = 0;
    for (name, (differ, sided, placed)) in checked {
        assert!(placed > 0, "{name}: its fixtures place leaves");
        assert!(differ.is_empty(), "{name}: leaves placed otherwise than by a copy of their TextRef with their sides at their site:\n  {}", differ.join("\n  "));
        sided_in_all += sided;
    }
    assert!(sided_in_all > 0, "the fixtures place leaves with a side");
}
