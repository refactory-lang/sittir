//! A node of the arena named by its id renders through the object render
//! (`render_node_parts`) as the arena's own render of it renders it: a
//! record a read left, a parsed leaf in one, and a built record, and a node
//! in the facet the holder it has no site in chose for it.
#![cfg(feature = "arena")]

use semmetree_core::arena::{Address, ArenaChunks, ArenaRead, Cell, CellWord, RecordCells, RecordShape};
use semmetree_core::engine::{Engine, EngineGrammar, ReadSources, SourceRecords};
use semmetree_core::prepare::RenderContext;
use semmetree_core::slot::{ChangedEdges, NodeCoordinate};
use semmetree_core::types::{KindId, NodeId, NodeIndex, Span, TreeId};
use semmetree_core::SlotValue;
use semmetree_python::render::node::AnyNode;
use semmetree_python::render::{render_node_parts, EXEC_STATEMENT, IDENTIFIER, STRING, STRING_END, STRING_START};
use semmetree_python::PythonGrammar;
use semmetree_parity_tests::{coordinate_of, PlacedCell, Rebuilt};

type Store = semmetree_core::trivia_store::TriviaStore<<PythonGrammar as EngineGrammar>::Trivia>;

fn parsed(source: &str) -> (Engine<PythonGrammar>, Address) {
    let mut engine = Engine::new(PythonGrammar, semmetree_python::render::options::defaults()).expect("an engine");
    let root = engine.parse_records::<AnyNode>(source).expect("a parse").root.expect("a root");
    (engine, root)
}

fn shape_of(built: &ArenaChunks, at: Address) -> RecordShape {
    <AnyNode as RecordCells>::shape(built.header_kind(at).expect("a kind")).expect("a shape")
}

/// The records under the record at `root`, in address order.
fn records_under(built: &ArenaChunks, root: Address) -> Vec<Address> {
    let mut found = semmetree_parity_tests::records_under(built, root, semmetree_python::render::AnyNode::shape);
    found.sort_by_key(|at| at.0);
    found
}

/// The records of `kind` under the record at `root`, in address order.
fn records_of(built: &ArenaChunks, root: Address, kind: KindId) -> Vec<Address> {
    records_under(built, root).into_iter().filter(|&at| built.header_kind(at).expect("a kind") == kind).collect()
}

fn named(kind: KindId, span: Span, name: NodeId) -> NodeCoordinate {
    NodeCoordinate { kind: Some(kind), ..NodeCoordinate::new(TreeId(0), NodeIndex(0), NodeIndex(0), span) }.named(Some(name))
}

fn record_span(built: &ArenaChunks, at: Address) -> Span {
    semmetree_core::arena::record_bytes(built, semmetree_core::arena::Holder::NONE, at).expect("a parsed record's span").span
}

/// The first parsed leaf of `kind` a record under the record at `root`
/// holds in a cell of one, as a coordinate named by its id.
fn leaf_of(built: &ArenaChunks, root: Address, kind: KindId) -> NodeCoordinate {
    records_under(built, root)
        .into_iter()
        .find_map(|holder| {
            let shape = shape_of(built, holder);
            let words = built.words(holder, shape.words).expect("a record");
            shape.cells.iter().filter(|cell| !cell.run).find_map(|&cell| match Cell::decode(CellWord(words[cell.word as usize]), built).expect("a cell") {
                leaf @ Cell::Leaf { kind: found, .. } if found == kind => Some(coordinate_of(built, holder, cell.word, 0, leaf)),
                _ => None,
            })
        })
        .expect("a leaf of the kind")
}

/// The first record of `kind` under the record at `root`, as a coordinate
/// named by its id.
fn record_of(built: &ArenaChunks, root: Address, kind: KindId) -> NodeCoordinate {
    let at = records_of(built, root, kind)[0];
    named(kind, record_span(built, at), NodeId::record(at.0))
}

/// A built string whose delimiters place the parsed delimiters of the
/// string at `delimiters` and whose contents place the parsed contents of
/// the string at `contents`.
fn spliced_string(chunks: &mut ArenaChunks, store: &Store, delimiters: Address, contents: Address) -> Address {
    let shape = shape_of(chunks, contents);
    let cell = *shape.cells.iter().find(|cell| cell.run).expect("a list cell");
    let arena: &ArenaChunks = chunks;
    let items = semmetree_parity_tests::slot_cells(arena, arena.words(contents, shape.words).expect("a record"), cell)
        .into_iter()
        .enumerate()
        .map(|(item, value)| PlacedCell::Node(coordinate_of(arena, contents, cell.word, u32::try_from(item).expect("an item"), Cell::decode(value, arena).expect("an item"))))
        .collect();
    Rebuilt::of(arena, delimiters, AnyNode::shape, Some(items)).written(chunks, store)
}

/// `coordinate` rendered as the root of the object render, through a table
/// that reads the engine's arena.
fn object_render(engine: &Engine<PythonGrammar>, coordinate: NodeCoordinate) -> Result<String, String> {
    let options = engine.options().clone();
    let built = engine.built();
    let records = SourceRecords::new(engine, built, |_| Ok(()));
    let read = ReadSources::over(&records);
    render_node_parts(SlotValue::Coord(coordinate), &RenderContext::new(&options, &read)).map(|(_, text)| semmetree_parity_tests::rendered_text(text)).map_err(|e| e.to_string())
}

/// The record at `at` as the arena's own render renders it (`arena_render_at`'s route).
fn arena_render(engine: &Engine<PythonGrammar>, at: Address) -> Result<String, String> {
    let options = engine.options().clone();
    engine.render_at(engine.built(), at, None, ChangedEdges::default(), &options, false, |_| Ok(())).map(semmetree_parity_tests::rendered_text).map_err(|e| e.to_string())
}

#[test]
fn a_record_a_read_left_named_by_its_id_renders_through_the_object_render_as_the_arena_renders_it() {
    for (source, kind, expected) in [("x = r'a'\n", STRING, "r'a'"), ("exec r'a'\n", EXEC_STATEMENT, "exec r'a'"), ("x = 'b{c}'\n", STRING, "'b{c}'"), ("x = f'{y}'\n", STRING, "f'{y}'")] {
        let (engine, root) = parsed(source);
        let at = records_of(engine.built(), root, kind)[0];
        let coordinate = named(kind, record_span(engine.built(), at), NodeId::record(at.0));
        assert_eq!(arena_render(&engine, at).as_deref(), Ok(expected), "{source:?}");
        assert_eq!(object_render(&engine, coordinate).as_deref(), Ok(expected), "{source:?}");
    }
}

#[test]
fn a_parsed_leaf_named_by_its_id_renders_its_source() {
    let (engine, root) = parsed("x = r'a'\n");
    let leaf = leaf_of(engine.built(), root, IDENTIFIER);
    assert_eq!(object_render(&engine, leaf).as_deref(), Ok("x"));
}

#[test]
fn a_delimiter_named_by_its_id_renders_its_source_or_the_facet_its_holder_gave_it() {
    let (engine, root) = parsed("x = r'a'\n");
    let (start, end) = (record_of(engine.built(), root, STRING_START), record_of(engine.built(), root, STRING_END));
    assert_eq!(object_render(&engine, start.clone()).as_deref(), Ok("r'"));
    assert_eq!(object_render(&engine, end.clone()).as_deref(), Ok("'"));
    let faceted = |mut coordinate: NodeCoordinate| {
        coordinate.set_facet(Some("\"".to_owned()));
        coordinate
    };
    assert_eq!(object_render(&engine, faceted(start)).as_deref(), Ok("r\""));
    assert_eq!(object_render(&engine, faceted(end)).as_deref(), Ok("\""));
}

#[test]
fn a_built_record_named_by_its_id_renders_through_the_object_render_as_the_arena_renders_it() {
    for (source, expected) in [("a = 'p'\nb = \"q'r\"\n", "\"q'r\""), ("a = \"p\"\nb = 'q\"r'\n", "'q\"r'"), ("a = 'p'\nb = 'q'\n", "'q'")] {
        let (mut engine, root) = parsed(source);
        let strings = records_of(engine.built(), root, STRING);
        let (built, store) = engine.writing();
        let at = spliced_string(built, store, strings[0], strings[1]);
        assert_eq!(arena_render(&engine, at).as_deref(), Ok(expected), "{source:?}");
        assert_eq!(object_render(&engine, named(STRING, Span { start: 0, end: 0 }, NodeId::record(at.0))).as_deref(), Ok(expected), "{source:?}");
    }
}
