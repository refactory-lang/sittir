//! A node of the arena named by its id renders through the object render
//! (`render_node_parts`) as the arena's own render of it renders it: a
//! record a read left, a parsed leaf in one, and a built record, and a node
//! in the facet the holder it has no site in chose for it.
#![cfg(feature = "arena")]

use sittir_core::arena::side::{RunEntry, SideRecord};
use sittir_core::arena::{coordinate_cell, Address, ArenaChunks, ArenaError, ArenaRead, BuiltWriter, Cell, ListCell, RecordCells, RecordShape, RecordSink};
use sittir_core::engine::{Engine, EngineGrammar, ReadSources, SourceRecords};
use sittir_core::prepare::RenderContext;
use sittir_core::slot::{ChangedEdges, NodeCoordinate};
use sittir_core::types::{KindId, NodeId, NodeIndex, Span, TreeId};
use sittir_core::SlotValue;
use sittir_python::render::node::AnyNode;
use sittir_python::render::{render_node_parts, EXEC_STATEMENT, IDENTIFIER, STRING, STRING_END, STRING_START};
use sittir_python::PythonGrammar;

type Store = sittir_core::trivia_store::TriviaStore<<PythonGrammar as EngineGrammar>::Trivia>;

fn parsed(source: &str) -> (Engine<PythonGrammar>, Address) {
    let mut engine = Engine::new(PythonGrammar, sittir_python::render::options::defaults()).expect("an engine");
    let root = engine.parse_records::<AnyNode>(source).expect("a parse").root.expect("a root");
    (engine, root)
}

fn shape_of(built: &ArenaChunks, at: Address) -> RecordShape {
    <AnyNode as RecordCells>::shape(built.header_kind(at, PythonGrammar::KIND_BITS).expect("a kind")).expect("a shape")
}

/// The records under the record at `root`, in address order.
fn records_under(built: &ArenaChunks, root: Address) -> Vec<Address> {
    let (mut pending, mut found) = (vec![root], Vec::new());
    while let Some(at) = pending.pop() {
        found.push(at);
        let side = SideRecord::read(built, Address(built.words(at, 2).expect("a header")[1])).expect("a side record");
        pending.extend(side.run.iter().filter_map(|entry| if let RunEntry::Record { at, .. } = *entry { Some(at) } else { None }));
    }
    found.sort_by_key(|at| at.0);
    found
}

/// The records of `kind` under the record at `root`, in address order.
fn records_of(built: &ArenaChunks, root: Address, kind: KindId) -> Vec<Address> {
    records_under(built, root).into_iter().filter(|&at| built.header_kind(at, PythonGrammar::KIND_BITS).expect("a kind") == kind).collect()
}

/// The node `value`, item `item` of the cell at `word` of the record at
/// `holder`, as a coordinate named by its id.
fn held(built: &ArenaChunks, holder: Address, word: u32, item: u32, value: Cell) -> NodeCoordinate {
    let (kind, span, name) = match value {
        Cell::ParsedLeaf { kind, span, .. } => (kind, span, NodeId::leaf(holder.0, word, item)),
        Cell::Child { kind, at, .. } => (kind, record_span(built, at), NodeId::record(at.0)),
        other => panic!("a cell holding {other:?}"),
    };
    named(kind, span, name)
}

fn named(kind: KindId, span: Span, name: NodeId) -> NodeCoordinate {
    NodeCoordinate { kind: Some(kind), ..NodeCoordinate::new(TreeId(0), NodeIndex(0), NodeIndex(0), span) }.named(Some(name))
}

fn record_span(built: &ArenaChunks, at: Address) -> Span {
    SideRecord::read(built, Address(built.words(at, 2).expect("a header")[1])).expect("a side record").at.expect("a parsed record's row").span
}

/// The first parsed leaf of `kind` a record under the record at `root`
/// holds in a cell of one, as a coordinate named by its id.
fn leaf_of(built: &ArenaChunks, root: Address, kind: KindId) -> NodeCoordinate {
    records_under(built, root)
        .into_iter()
        .find_map(|holder| {
            let shape = shape_of(built, holder);
            let words = built.words(holder, shape.words).expect("a record");
            shape.cells.iter().filter(|cell| cell.run.is_none()).find_map(|&cell| match Cell::decode_parsed(&words[cell.word as usize..(cell.word + cell.width) as usize], cell, holder, built, PythonGrammar::KIND_BITS).expect("a cell") {
                leaf @ Cell::ParsedLeaf { kind: found, .. } if found == kind => Some(held(built, holder, cell.word, 0, leaf)),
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

fn linked(chunks: &mut ArenaChunks, store: &Store, coordinate: &NodeCoordinate) -> u32 {
    let mut unlinked = |_: &NodeCoordinate| Err(ArenaError::Unwritable("a node no link names"));
    coordinate_cell(&mut RecordSink::built(chunks, store, &mut unlinked), coordinate).expect("a link").0
}

/// A built string whose delimiters link the parsed delimiters of the string
/// at `delimiters` and whose contents link the parsed contents of the
/// string at `contents`.
fn spliced_string(chunks: &mut ArenaChunks, store: &Store, delimiters: Address, contents: Address) -> Address {
    let shape = shape_of(chunks, delimiters);
    let mut words = vec![0; shape.built_words as usize];
    words[0] = BuiltWriter::new(chunks).header(STRING, 0).expect("a header");
    for &cell in shape.cells {
        if let Some(width) = cell.run {
            let word = chunks.words(contents, shape.words).expect("a record")[cell.word as usize];
            let arena: &ArenaChunks = chunks;
            let items: Vec<Cell> = ListCell::of_word(sittir_core::arena::CellWord(word), arena).expect("a list").items(arena, width).expect("items").map(|item| Cell::decode_parsed(item, cell, contents, arena, PythonGrammar::KIND_BITS).expect("an item")).collect();
            let cells: Vec<u32> = items.into_iter().enumerate().map(|(item, value)| linked(chunks, store, &held(chunks, contents, cell.word, u32::try_from(item).expect("an item"), value))).collect();
            words[cell.built as usize] = BuiltWriter::new(chunks).run(&cells).expect("a run").0;
            continue;
        }
        let arena: &ArenaChunks = chunks;
        let parsed = Cell::decode_parsed(&arena.words(delimiters, shape.words).expect("a record")[cell.word as usize..(cell.word + cell.width) as usize], cell, delimiters, arena, PythonGrammar::KIND_BITS).expect("a cell");
        if !matches!(parsed, Cell::Absent) {
            words[cell.built as usize] = linked(chunks, store, &held(chunks, delimiters, cell.word, 0, parsed));
        }
    }
    BuiltWriter::new(chunks).record(&words, true).expect("a built record")
}

/// `coordinate` rendered as the root of the object render, through a table
/// that reads the engine's arena.
fn object_render(engine: &Engine<PythonGrammar>, coordinate: NodeCoordinate) -> Result<String, String> {
    let options = engine.options().clone();
    let built = engine.written().built();
    let records = SourceRecords::new(engine, &built, |_| Ok(()));
    let read = ReadSources::over(&records);
    render_node_parts(SlotValue::Coord(coordinate), &RenderContext::new(&options, &read)).map(|(_, text)| text).map_err(|e| e.to_string())
}

/// The record at `at` as the arena's own render renders it (`arena_render_at`'s route).
fn arena_render(engine: &Engine<PythonGrammar>, at: Address) -> Result<String, String> {
    let options = engine.options().clone();
    engine.render_at(&engine.written().built(), at, ChangedEdges::default(), &options, false, |_| Ok(())).map_err(|e| e.to_string())
}

#[test]
fn a_record_a_read_left_named_by_its_id_renders_through_the_object_render_as_the_arena_renders_it() {
    for (source, kind, expected) in [("x = r'a'\n", STRING, "r'a'"), ("exec r'a'\n", EXEC_STATEMENT, "exec r'a'"), ("x = 'b{c}'\n", STRING, "'b{c}'"), ("x = f'{y}'\n", STRING, "f'{y}'")] {
        let (engine, root) = parsed(source);
        let at = records_of(&engine.written().built(), root, kind)[0];
        let coordinate = named(kind, record_span(&engine.written().built(), at), NodeId::record(at.0));
        assert_eq!(arena_render(&engine, at).as_deref(), Ok(expected), "{source:?}");
        assert_eq!(object_render(&engine, coordinate).as_deref(), Ok(expected), "{source:?}");
    }
}

#[test]
fn a_parsed_leaf_named_by_its_id_renders_its_source() {
    let (engine, root) = parsed("x = r'a'\n");
    let leaf = leaf_of(&engine.written().built(), root, IDENTIFIER);
    assert_eq!(object_render(&engine, leaf).as_deref(), Ok("x"));
}

#[test]
fn a_delimiter_named_by_its_id_renders_its_source_or_the_facet_its_holder_gave_it() {
    let (engine, root) = parsed("x = r'a'\n");
    let (start, end) = (record_of(&engine.written().built(), root, STRING_START), record_of(&engine.written().built(), root, STRING_END));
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
        let (engine, root) = parsed(source);
        let strings = records_of(&engine.written().built(), root, STRING);
        let store = engine.written().clone();
        let at = spliced_string(&mut engine.written().built_mut(), &store, strings[0], strings[1]);
        assert_eq!(arena_render(&engine, at).as_deref(), Ok(expected), "{source:?}");
        assert_eq!(object_render(&engine, named(STRING, Span { start: 0, end: 0 }, NodeId::record(at.0))).as_deref(), Ok(expected), "{source:?}");
    }
}
