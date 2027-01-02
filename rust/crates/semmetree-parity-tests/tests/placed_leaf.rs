//! A read's leaf placed in a built record (`coordinate_cell`) is named by
//! its own `TextRef`, and the sides it holds are copied to its site in the
//! built record, so nothing holds its read: a write on the read's leaf
//! after the placement stays the read's.
#![cfg(feature = "arena")]

use semmetree_core::arena::{header_of, write_record, write_slot, Address, ArenaChunks, ArenaError, ArenaRead, Cell, HydrateNode, RecordCells, RecordGrammar, RecordSink, WriteCell};
use semmetree_core::engine::{Engine, EngineGrammar};
use semmetree_core::options::ResolvedOptions;
use semmetree_core::slot::{NodeCoordinate, SlotValue};
use semmetree_core::trivia_store::{Place, Site};
use semmetree_core::types::{ItemIndex, KindId, NodeId, NodeIndex, TreeId};
use semmetree_parity_tests::read_fixtures;

/// Each cell of the record at `holder`, by word and item.
fn cells_of<N: RecordCells>(arena: &dyn ArenaRead, holder: Address) -> Vec<(u32, u32, Cell)> {
    let kind = header_of(arena.words(holder, 1).expect("a header")[0]).0;
    let shape = N::shape(kind).unwrap_or_else(|| panic!("the record at {holder:?} names {kind:?}, a kind with no record shape"));
    let words = arena.words(holder, shape.words).expect("a record");
    let mut cells = Vec::new();
    for &cell in shape.cells {
        for (item, value) in (0..).zip(semmetree_parity_tests::slot_cells(arena, words, cell)) {
            cells.push((cell.word, item, Cell::decode(value, arena).expect("a cell")));
        }
    }
    cells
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
        let Some((read, root)) = semmetree_parity_tests::rooted(&engine.parse_records::<N>(&source).unwrap_or_else(|refusal| panic!("{name} {source:?}: a read: {refusal}"))) else { continue };
        let leaves: Vec<(NodeCoordinate, Address, KindId)> = {
            let built = engine.built();
            semmetree_parity_tests::records_under(built, root, N::shape)
                .into_iter()
                .flat_map(|holder| cells_of::<N>(built, holder).into_iter().map(move |(word, item, cell)| (holder, word, item, cell)))
                .filter_map(|(holder, word, item, cell)| match cell {
                    Cell::Leaf { kind, text, .. } => {
                        let span = semmetree_parity_tests::leaf_stood(built, read, text);
                        let name = NodeId::leaf(holder.0, word, item);
                        Some((NodeCoordinate { kind: Some(kind), ..NodeCoordinate::new(TreeId(0), NodeIndex(0), NodeIndex(0), span) }.named(Some(name)), text, kind))
                    }
                    _ => None,
                })
                .collect()
        };
        let (chunks, store) = engine.writing();
        for (coordinate, own_text, held_kind) in leaves {
            let leaf = coordinate.name().expect("a name");
            let sides = store.sides(Place::Node(leaf), &*chunks).expect("the leaf's sides").unwrap_or_default();
            let sided = [&sides.leading, &sides.trailing].into_iter().any(|side| side.as_ref().is_some_and(|entries| !entries.is_empty()));
            let kind = header_of(chunks.words(Address(leaf.address()), 1).expect("a header")[0]).0;
            let value = SlotValue::<N>::Coord(coordinate.clone());
            let mut unlinked = |_: &NodeCoordinate| Err(ArenaError::Unwritable("a node no link names"));
            let record = write_record(&mut RecordSink::built(chunks, store, &mut unlinked), kind, 3, None, |_, item| Some((2, item)), |sink, words, _| {
                words[2] = write_slot(sink, &value, "_placed")?.0;
                Ok(())
            })
            .expect("a built record placing the leaf");
            let arena: &ArenaChunks = chunks;
            let Cell::Child { at, .. } = Cell::decode(record, arena).expect("a cell") else { panic!("a built record") };
            let wrote = (coordinate.kind.expect("a kind"), coordinate.span, leaf);
            placed += 1;
            sided_in_all += usize::from(sided);
            let own = arena.text_ref_at(own_text).expect("the parsed leaf's TextRef");
            match Cell::decode(semmetree_core::arena::CellWord(arena.words(at, 3).expect("its words")[2]), arena).expect("a cell") {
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
        ("python", placed_leaves::<semmetree_python::PythonGrammar, semmetree_python::render::AnyNode>("python", semmetree_python::PythonGrammar, semmetree_python::render::options::defaults)),
        ("regex", placed_leaves::<semmetree_regex::RegexGrammar, semmetree_regex::render::AnyNode>("regex", semmetree_regex::RegexGrammar, semmetree_regex::render::options::defaults)),
        ("rust", placed_leaves::<semmetree_rust::RustGrammar, semmetree_rust::render::AnyNode>("rust", semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults)),
        ("scm", placed_leaves::<semmetree_scm::ScmGrammar, semmetree_scm::render::AnyNode>("scm", semmetree_scm::ScmGrammar, semmetree_scm::render::options::defaults)),
        ("typescript", placed_leaves::<semmetree_typescript::TypeScriptGrammar, semmetree_typescript::render::AnyNode>("typescript", semmetree_typescript::TypeScriptGrammar, semmetree_typescript::render::options::defaults)),
    ];
    let mut sided_in_all = 0;
    for (name, (differ, sided, placed)) in checked {
        assert!(placed > 0, "{name}: its fixtures place leaves");
        assert!(differ.is_empty(), "{name}: leaves placed otherwise than by a copy of their TextRef with their sides at their site:\n  {}", differ.join("\n  "));
        sided_in_all += sided;
    }
    assert!(sided_in_all > 0, "the fixtures place leaves with a side");
}
