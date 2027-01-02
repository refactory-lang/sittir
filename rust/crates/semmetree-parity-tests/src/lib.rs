//! Shared helpers for the parity-test integration tests. The actual
//! assertions live in `tests/parity.rs` — cargo's convention for
//! integration tests means each `tests/*.rs` is compiled as its own
//! binary. Helpers that multiple test files would share go here.
//!
//! Keeping `lib.rs` minimal so `cargo check -p semmetree-parity-tests` on
//! its own compiles fast; the per-grammar test cases pull the heavy
//! dependencies (`semmetree-{lang}`, `tree-sitter-{lang}`) only
//! when the integration-test binary builds.

use semmetree_core::engine::Backing as _;
use semmetree_core::tree_sitter;
use serde::Deserialize;

/// A generated crate's `render_node_parts`: the source a node's render read
/// and the bytes it wrote.
pub type NativeRender<N> = fn(semmetree_core::SlotValue<N>, &semmetree_core::prepare::RenderContext<'_>) -> Result<(semmetree_core::types::Source, Vec<u8>), semmetree_core::render::RenderError>;

/// A render's bytes as a `String`.
///
/// # Panics
///
/// When the bytes are not UTF-8: a render of UTF-8 text writes UTF-8.
#[must_use]
pub fn rendered_text(bytes: Vec<u8>) -> String {
    String::from_utf8(bytes).expect("a render of UTF-8 text writes UTF-8")
}

/// A parsed tree's source, as the `str` the tree owns.
///
/// # Panics
///
/// Never: a parsed tree holds its source as a `str`.
#[must_use]
pub fn source_str<G: semmetree_core::engine::EngineGrammar>(tree: &semmetree_core::engine::ParsedTree<G>) -> &str {
    tree.source().as_str().expect("a parsed tree owns its source as a str")
}

/// One entry in a grammar's `test-fixtures.json`. Discriminated by the
/// `kind` tag (`"render"` / `"roundtrip"`) — matches the shape emitted
/// by `packages/codegen/src/emitters/parity-fixtures.ts`.
#[derive(Debug, Deserialize)]
#[serde(tag = "kind")]
pub enum ParityFixture {
    #[serde(rename = "render")]
    Render {
        grammar: String,
        /// Kept opaque: the harness asserts round-trip fixtures only, so a
        /// render input is carried through without being read as a node.
        input: serde_json::Value,
        #[serde(rename = "expectedOutput")]
        expected_output: String,
    },

    #[serde(rename = "roundtrip")]
    RoundTrip(RoundTripFixture),
}

/// A round-trip entry: a source, the kind it is read as, and the reparse
/// the render must come back to.
#[derive(Debug, Deserialize)]
pub struct RoundTripFixture {
    pub grammar: String,
    #[serde(rename = "sourceIn")]
    pub source_in: String,
    pub pattern: String,
    pub edits: Vec<serde_json::Value>,
    #[serde(rename = "expectedSourceOut")]
    pub expected_source_out: String,
    #[serde(rename = "expectedReparseTree")]
    pub expected_reparse_tree: String,
    /// Rendered fragment wrapped in a supertype/direct-kind reparse
    /// context so tree-sitter can parse it standalone. Produced by
    /// the TS validator's `wrapForReparse` at capture time. The
    /// parity harness parses THIS text, not the bare rendered
    /// fragment (bare fragments like `"pub"` alone fail parse).
    #[serde(rename = "wrappedText", default)]
    pub wrapped_text: String,
    /// Byte offset within `wrapped_text` where the rendered
    /// fragment was spliced. The harness locates the subtree at
    /// this offset to compare against `expected_reparse_tree`.
    #[serde(rename = "wrappedOffset", default)]
    pub wrapped_offset: u32,
}

/// Load the fixture corpus for a grammar from disk. Path is relative
/// to the workspace root so `cargo test -p semmetree-parity-tests` finds
/// it regardless of the caller's cwd.
///
/// # Panics
///
/// If the grammar's `test-fixtures.json` is missing or malformed; codegen
/// writes it.
#[must_use]
pub fn load_fixtures(grammar: &str) -> Vec<ParityFixture> {
    let path = format!(
        "{}/../semmetree-{}/test-fixtures.json",
        env!("CARGO_MANIFEST_DIR"),
        grammar,
    );
    let json = std::fs::read_to_string(&path).unwrap_or_else(|e| {
        panic!("failed to read {path}: {e}. Run `npx tsx packages/codegen/src/cli.ts --grammar {grammar} --all --output packages/{grammar}/src` to regenerate.")
    });
    serde_json::from_str(&json)
        .unwrap_or_else(|e| panic!("failed to parse fixtures for {grammar}: {e}"))
}

/// Every distinct round-trip fixture source of the grammar `grammar`.
///
/// # Panics
///
/// If the grammar's fixtures cannot be loaded (`load_fixtures`).
#[must_use]
pub fn fixture_sources(grammar: &str) -> Vec<String> {
    let mut sources: Vec<String> = load_fixtures(grammar)
        .into_iter()
        .filter_map(|fixture| match fixture {
            ParityFixture::RoundTrip(fixture) => Some(fixture.source_in),
            ParityFixture::Render { .. } => None,
        })
        .collect();
    sources.sort_unstable();
    sources.dedup();
    sources
}

/// A file with an `ERROR` node and a `MISSING` token, by grammar.
#[must_use]
pub fn with_errors(name: &str) -> &'static str {
    match name {
        "python" => "def f(:\n    pass\nx = )\n",
        "regex" => "a{2,|(a))",
        "rust" => "fn f( {\n    let x = ;\n    g(1\n}\n",
        "scm" => "(a !)\n(a field: )\n",
        "typescript" => "if (a { b(); }\nlet x = ;\n",
        "csharp" => "class C {\n    void M( {\n        int x = ;\n    }\n}\n",
        "go" => "package p\n\nfunc f( {\n\tx := \n\tg(1\n}\n",
        "java" => "class C {\n    void m( {\n        int x = ;\n    }\n}\n",
        _ => unreachable!("one of the eight grammars"),
    }
}

/// Nested python blocks, which open and close levels by `INDENT` and
/// `DEDENT`, and typescript statements ended by automatic semicolons.
#[must_use]
pub fn with_layout(name: &str) -> Option<&'static str> {
    match name {
        "python" => Some("class C:\n    def f(self):\n        if x:\n            for y in z:\n                pass\n        return 1\n\n\ndef g():\n    while a:\n        b()\n    else:\n        c()\n"),
        "typescript" => Some("let a = 1\nlet b = a\nfoo()\nconst c = () => {\n  return b\n}\nclass K {\n  x = 1\n  y\n}\n"),
        _ => None,
    }
}

/// Identifiers and strings with characters outside ASCII.
#[must_use]
fn non_ascii(name: &str) -> Option<&'static str> {
    match name {
        "python" => Some("名前 = \"héllo wörld\"  # ✓ комментарий\ndef größe(π):\n    return f\"{π} ✓\"\n"),
        "rust" => Some("fn größe(π: f64) -> &'static str {\n    // ✓ комментарий\n    \"ñ ✓\"\n}\n"),
        "typescript" => Some("const π = \"ünïcödé\";\nlet 变量 = `${π} ✓`; // комментарий\n"),
        "regex" => Some("ü+[à-ÿ]✓"),
        "scm" => Some("((identifier) @名前 (#eq? @名前 \"ñ ✓\"))\n"),
        "csharp" => Some("class Größe {\n    // ✓ комментарий\n    string π = \"ñ ✓\";\n}\n"),
        "go" => Some("package p\n\n// ✓ комментарий\nvar größe = \"ñ ✓\"\n"),
        "java" => Some("class Größe {\n    // ✓ комментарий\n    String π = \"ñ ✓\";\n}\n"),
        _ => None,
    }
}

/// Every source a read of `name` is checked over: its round-trip fixtures,
/// a file with errors, one with layout tokens, and one outside ASCII.
///
/// # Panics
///
/// If the grammar's fixtures cannot be loaded (`load_fixtures`).
#[must_use]
pub fn read_fixtures(name: &str) -> Vec<String> {
    let mut sources = fixture_sources(name);
    sources.extend([Some(with_errors(name)), with_layout(name), non_ascii(name)].into_iter().flatten().map(str::to_owned));
    sources
}

/// Lists whose separators differ from one another.
pub const MIXED_LISTS: [&str; 3] = ["type T = { a: string, b: number; c: boolean; d: string }\n", "type T = { a: string; b: number, c: boolean }\n", "type T = {\n  a: string // c\n  b: number\n}\n"];

/// For `name`, sources that put a qualified type at the edge of each holder
/// whose boundary arm names a union member by its own kind.
#[must_use]
pub fn member_edge_sources(name: &str) -> &'static [&'static str] {
    match name {
        "rust" => &["fn f<T: std::fmt::Debug>() {}\n", "fn f(x: (a::B, c::D)) {}\n"],
        "typescript" => &["class C implements a.B {}\n", "class C implements a.B, c.D {}\n", "type T = [a.B, c.D];\n"],
        _ => &[],
    }
}

/// The sources an edge chain of `name` is compared over: its read fixtures
/// and, for typescript, the lists above.
///
/// # Panics
///
/// If the grammar's fixtures cannot be loaded (`load_fixtures`).
#[must_use]
pub fn edge_sources(name: &str) -> Vec<String> {
    let mut sources = read_fixtures(name);
    sources.extend(member_edge_sources(name).iter().map(|source| (*source).to_owned()));
    if name == "typescript" {
        sources.extend(MIXED_LISTS.iter().map(|source| (*source).to_owned()));
    }
    sources
}

/// Sources a grammar's parser recovers from, each holding an `ERROR` or a
/// `MISSING` node.
#[must_use]
pub fn malformed_sources(name: &str) -> &'static [&'static str] {
    match name {
        "python" => &["def f(:\n    if a\n        return 1\n  x = 2\n", "class C:\npass\n", "x = (1,\n    2\ny = [\n", "if a:\n        b\n    c\n", "def f():\r\n    return (1,\r\n"],
        "rust" => &["fn f() { let x = ; }\nstruct S { a: }\nimpl", "use a::{b,;\n", "fn f(a: u8, ,) -> {}\n", "fn f() {\r\n    let x = (1,\r\n"],
        "typescript" => &["class C { m( { }\n", "let = ;\nfunction (", "x = {a: ,}\n", "type T = { a: string, , b: };\n", "if (a) {\r\n  b(\r\n"],
        "regex" => &["(a|", "[a-", "a{,2}}", "(?<n"],
        "scm" => &["(a (b)", "(a field:\n", "@@ ", "[(a) (b)\n"],
        _ => &[],
    }
}

/// Java creations that write constructor type arguments before the
/// annotations on the created type, the order of JLS 15.9: one annotation,
/// two in each order, an anonymous class body and a qualified creation.
/// javac accepts each.
pub const JAVA_CREATIONS: [&str; 5] = [
    "class A { A(){ new <B> @C D(); } }\n",
    "class A { A() { new <B> @C @E D(); } }\n",
    "class A { A() { new <B> @E @C D() {}; } }\n",
    "class A { void m(A a) { a.new <B> @C Inner(); } }\n",
    "class A { A() { new <B> D(); new @C D(); } }\n",
];

/// A grammar's edge sources (`edge_sources`) and its malformed ones
/// (`malformed_sources`), each once.
///
/// # Panics
///
/// As `edge_sources`.
#[must_use]
pub fn edge_and_malformed_sources(name: &str) -> Vec<String> {
    let mut sources = edge_sources(name);
    sources.extend(malformed_sources(name).iter().map(|source| (*source).to_owned()));
    let mut seen = std::collections::HashSet::new();
    sources.retain(|source| seen.insert(source.clone()));
    sources
}

/// The cells the slot `cell` of a record whose words are `words` holds: its
/// one cell, or each item's cell of the list its cell names, none for an
/// empty list.
///
/// # Panics
///
/// On a list cell or run the arena refuses.
#[cfg(feature = "arena")]
#[must_use]
pub fn slot_cells(arena: &dyn semmetree_core::arena::ArenaRead, words: &[u32], cell: semmetree_core::arena::CellShape) -> Vec<semmetree_core::arena::CellWord> {
    use semmetree_core::arena::{CellWord, ListCell};
    let held = CellWord(words[cell.word as usize]);
    if !cell.run {
        return vec![held];
    }
    ListCell::of_word(held, arena).expect("a list").cells(arena).expect("its items").collect()
}

/// The children the cells of the parsed record at `at` name, in its
/// cells' order, list items in turn: `shape` lays out a record of each
/// kind. None for a record of a kind with no shape.
///
/// # Panics
///
/// On a record or cell the arena refuses.
#[cfg(feature = "arena")]
#[must_use]
pub fn cell_children(arena: &dyn semmetree_core::arena::ArenaRead, at: semmetree_core::arena::Address, shape: fn(semmetree_core::types::KindId) -> Option<semmetree_core::arena::RecordShape>) -> Vec<semmetree_core::arena::Address> {
    use semmetree_core::arena::{header_of, Cell};
    let Some(shape) = shape(header_of(arena.words(at, 1).expect("a header")[0]).0) else { return Vec::new() };
    let words = arena.words(at, shape.words).expect("a record");
    let mut children = Vec::new();
    for &cell in shape.cells {
        for value in slot_cells(arena, words, cell) {
            if let Cell::Child { at: child, .. } = Cell::decode(value, arena).expect("a cell") {
                children.push(child);
            }
        }
    }
    children
}

/// The node `value`, item `item` of the cell at `word` of the record a read
/// left at `holder`, as a coordinate named by its id: a leaf by its site, a
/// record by its address.
///
/// # Panics
///
/// On a cell holding neither, or a `TextRef` or side record the arena
/// refuses.
#[cfg(feature = "arena")]
#[must_use]
pub fn coordinate_of(arena: &dyn semmetree_core::arena::ArenaRead, holder: semmetree_core::arena::Address, word: u32, item: u32, value: semmetree_core::arena::Cell) -> semmetree_core::slot::NodeCoordinate {
    use semmetree_core::arena::side::SideRecord;
    use semmetree_core::arena::{text_span, Address, Cell};
    use semmetree_core::slot::NodeCoordinate;
    use semmetree_core::types::{NodeId, NodeIndex, TreeId};
    let (kind, span, name) = match value {
        Cell::Leaf { kind, text, .. } => (kind, text_span(arena.text_ref_at(text).expect("a TextRef")).expect("a read's slice"), NodeId::leaf(holder.0, word, item)),
        Cell::Child { kind, at, .. } => {
            let side = SideRecord::read(arena, Address(arena.words(at, 2).expect("a header")[1])).expect("a side record");
            (kind, side.at.and_then(text_span).expect("a parsed record's span"), NodeId::record(at.0))
        }
        other => panic!("a cell holding {other:?}"),
    };
    NodeCoordinate { kind: Some(kind), ..NodeCoordinate::new(TreeId(0), NodeIndex(0), NodeIndex(0), span) }.named(Some(name))
}

/// A cell of a record built from the nodes of a read: a node placed by its
/// coordinate, or a record rebuilt.
#[cfg(feature = "arena")]
pub enum PlacedCell {
    Node(semmetree_core::slot::NodeCoordinate),
    Rebuilt(Rebuilt),
}

#[cfg(feature = "arena")]
impl<T: Clone> semmetree_core::arena::WriteCell<T> for PlacedCell {
    fn write_cell(&self, sink: &mut semmetree_core::arena::RecordSink<'_, T>) -> Result<semmetree_core::arena::CellWord, semmetree_core::arena::ArenaError> {
        match self {
            Self::Node(coordinate) => semmetree_core::arena::coordinate_cell(sink, coordinate),
            Self::Rebuilt(record) => record.write(sink),
        }
    }
}

/// A built record of `kind`, `words` wide, holding at each word of `singles`
/// the node placed there and at the word of `list` the run of its items,
/// written through the record writer with each slot named by its word, so
/// a read's leaf's sides move to its site as a placement moves them.
#[cfg(feature = "arena")]
pub struct Rebuilt {
    pub kind: semmetree_core::types::KindId,
    pub words: u32,
    pub singles: Vec<(u32, semmetree_core::slot::NodeCoordinate)>,
    pub list: Option<(u32, Vec<PlacedCell>)>,
}

#[cfg(feature = "arena")]
impl Rebuilt {
    /// The record of the kind of the record a read left at `at`, placing
    /// what each of its single cells holds, its list cell holding `list`'s
    /// items, or nothing for none.
    ///
    /// # Panics
    ///
    /// On a kind with no shape, or a record or cell the arena refuses.
    #[must_use]
    pub fn of(arena: &dyn semmetree_core::arena::ArenaRead, at: semmetree_core::arena::Address, shape: fn(semmetree_core::types::KindId) -> Option<semmetree_core::arena::RecordShape>, list: Option<Vec<PlacedCell>>) -> Self {
        use semmetree_core::arena::{header_of, Cell, CellWord};
        let kind = header_of(arena.words(at, 1).expect("a header")[0]).0;
        let shape = shape(kind).expect("a shape");
        let words = arena.words(at, shape.words).expect("a record");
        let singles = shape
            .cells
            .iter()
            .filter(|cell| !cell.run)
            .filter_map(|cell| match Cell::decode(CellWord(words[cell.word as usize]), arena).expect("a cell") {
                Cell::Absent => None,
                value => Some((cell.word, coordinate_of(arena, at, cell.word, 0, value))),
            })
            .collect();
        let list = list.map(|items| (shape.cells.iter().find(|cell| cell.run).expect("a list cell").word, items));
        Self { kind, words: shape.words, singles, list }
    }

    /// Writes the record into `sink` and answers its holder's cell.
    ///
    /// # Errors
    ///
    /// What the record writer refuses.
    pub fn write<T: Clone>(&self, sink: &mut semmetree_core::arena::RecordSink<'_, T>) -> Result<semmetree_core::arena::CellWord, semmetree_core::arena::ArenaError> {
        use semmetree_core::arena::{write_list, write_record, write_slot};
        write_record(sink, self.kind, self.words, None, |slot, item| slot.parse().ok().map(|word| (word, item)), |sink, words, _| {
            for (word, coordinate) in &self.singles {
                words[*word as usize] = write_slot(sink, &PlacedCell::Node(coordinate.clone()), &word.to_string())?.0;
            }
            if let Some((word, items)) = &self.list {
                words[*word as usize] = write_list(sink, items, &word.to_string())?.0;
            }
            Ok(())
        })
    }

    /// Writes the record as a root into `chunks`, its sides kept in `store`,
    /// and answers its address.
    ///
    /// # Panics
    ///
    /// On a node the record writer refuses.
    pub fn written<T: Clone + semmetree_core::arena::WriteCell<T>>(&self, chunks: &mut semmetree_core::arena::ArenaChunks, store: &semmetree_core::trivia_store::TriviaStore<T>) -> semmetree_core::arena::Address {
        use semmetree_core::arena::{ArenaError, Cell, RecordSink};
        let mut unlinked = |_: &semmetree_core::slot::NodeCoordinate| Err(ArenaError::Unwritable("a node no read left"));
        let cell = self.write(&mut RecordSink::built(chunks, store, &mut unlinked)).expect("a built record");
        let Cell::Child { at, .. } = Cell::decode(cell, &*chunks).expect("a cell") else { panic!("a built record") };
        at
    }
}

/// The records under the parsed record at `root`, it among them: each one a
/// cell of its holder names and each one a side holds.
///
/// # Panics
///
/// On a record, cell or run the arena refuses.
#[cfg(feature = "arena")]
#[must_use]
pub fn records_under(arena: &dyn semmetree_core::arena::ArenaRead, root: semmetree_core::arena::Address, shape: fn(semmetree_core::types::KindId) -> Option<semmetree_core::arena::RecordShape>) -> Vec<semmetree_core::arena::Address> {
    let mut records = Vec::new();
    let mut pending = vec![root];
    let mut seen = std::collections::HashSet::new();
    while let Some(at) = pending.pop() {
        if !seen.insert(at) {
            continue;
        }
        records.push(at);
        pending.extend(cell_children(arena, at, shape));
        pending.extend(row_records(arena, at));
    }
    records
}

/// Lets go of the tree `parsed` left, as its handle does: its root, and the
/// read's own side record, which no record names.
///
/// # Panics
///
/// On a release the arena refuses.
#[cfg(feature = "arena")]
pub fn release_parsed<G: semmetree_core::engine::EngineGrammar>(engine: &mut semmetree_core::engine::Engine<G>, parsed: &semmetree_core::engine::ParsedRecords) {
    use semmetree_core::arena::count::Held;
    let built = engine.built_mut();
    if let Some(root) = parsed.root {
        built.release(Held::Record(root), true).expect("the root's release");
        built.release(Held::Side(parsed.read), false).expect("the release of the read's own side record");
    }
}

/// The read `parsed` as its holder names it, and the record it left for its
/// root; none for a source whose root has no record.
#[cfg(feature = "arena")]
#[must_use]
pub fn rooted(parsed: &semmetree_core::engine::ParsedRecords) -> Option<(semmetree_core::arena::ReadIdentity, semmetree_core::arena::Address)> {
    parsed.root.map(|root| (parsed.identity(), root))
}

/// The records the live read `read` left in `built`, the node of the record
/// at `record` the first the call names.
///
/// # Errors
///
/// What reading them refuses.
///
/// # Panics
///
/// For a record the read did not leave.
#[cfg(feature = "arena")]
pub fn records_of<'a, G: semmetree_core::arena::RecordGrammar>(
    engine: &'a semmetree_core::engine::Engine<G>,
    built: &'a semmetree_core::arena::ArenaChunks,
    read: semmetree_core::arena::ReadIdentity,
    record: semmetree_core::arena::Address,
) -> Result<semmetree_core::engine::Records<'a, G>, semmetree_core::arena::ArenaError> {
    semmetree_core::engine::Records::in_read(engine, built, read, record, None).map(|records| records.expect("a record its read left"))
}

/// The bytes the live read `read` was read from, as a navigation of its
/// records reads them.
///
/// # Panics
///
/// On a read the arena refuses.
#[cfg(feature = "arena")]
#[must_use]
pub fn source_bytes(arena: &dyn semmetree_core::arena::ArenaRead, read: semmetree_core::arena::ReadIdentity) -> semmetree_core::arena::NamedBytes<'_> {
    let source = semmetree_core::arena::read_source(arena, read.at).expect("the read's source");
    semmetree_core::arena::NamedBytes::of(arena, source, Some(read.at)).expect("the source's text")
}

/// Where the record at `at`, which the live read `read` left, stood in its
/// source.
///
/// # Panics
///
/// On a record the arena refuses, and one the read did not leave.
#[cfg(feature = "arena")]
#[must_use]
pub fn stood(arena: &dyn semmetree_core::arena::ArenaRead, read: semmetree_core::arena::ReadIdentity, at: semmetree_core::arena::Address) -> semmetree_core::types::Span {
    let bytes = semmetree_core::arena::record_bytes(arena, semmetree_core::arena::Holder::NONE, at).expect("a parsed record's bytes");
    source_bytes(arena, read).place(arena, at, bytes).expect("its place").expect("a place in the source")
}

/// Where the leaf whose `TextRef` is at `text`, which the live read `read`
/// left, stood in its source.
///
/// # Panics
///
/// On a `TextRef` the arena refuses, and one the read did not leave.
#[cfg(feature = "arena")]
#[must_use]
pub fn leaf_stood(arena: &dyn semmetree_core::arena::ArenaRead, read: semmetree_core::arena::ReadIdentity, text: semmetree_core::arena::Address) -> semmetree_core::types::Span {
    let bytes = semmetree_core::arena::leaf_bytes(arena, semmetree_core::arena::Holder::NONE, text).expect("a leaf's bytes");
    source_bytes(arena, read).place(arena, text, bytes).expect("its place").expect("a place in the source")
}

/// The records the sides under the parsed record at `root` hold, its extras
/// and `ERROR`s, by their bytes in the source.
///
/// # Panics
///
/// On a record, cell or row the arena refuses.
#[cfg(feature = "arena")]
#[must_use]
pub fn side_records(arena: &dyn semmetree_core::arena::ArenaRead, read: semmetree_core::arena::ReadIdentity, root: semmetree_core::arena::Address, shape: fn(semmetree_core::types::KindId) -> Option<semmetree_core::arena::RecordShape>) -> std::collections::BTreeMap<(u32, u32), semmetree_core::arena::Address> {
    records_under(arena, root, shape)
        .into_iter()
        .flat_map(|at| row_records(arena, at))
        .map(|at| {
            let span = stood(arena, read, at);
            ((span.start, span.end), at)
        })
        .collect()
}

/// The records the rows of the record at `at` hold, in order.
#[cfg(feature = "arena")]
fn row_records(arena: &dyn semmetree_core::arena::ArenaRead, at: semmetree_core::arena::Address) -> Vec<semmetree_core::arena::Address> {
    use semmetree_core::arena::{Cell, ListCell, RowFields};
    let (_, _, rows) = RowFields::of_record(arena, at).expect("its rows");
    let mut found = Vec::new();
    for row in rows.iter().flat_map(RowFields::cells).filter(|row| row.0 != 0) {
        let entries = ListCell::of_word(row, arena).and_then(|row| row.cells(arena)).expect("a row's entries");
        found.extend(entries.filter_map(|entry| if let Ok(Cell::Child { at, .. }) = Cell::decode(entry, arena) { Some(at) } else { None }));
    }
    found
}

/// A named token a holder's render body writes, which navigation does not
/// list: the holder's kind, the token's, and a source holding the pair.
#[derive(Debug, Clone, Copy)]
pub struct NamedFixedPair {
    pub holder: &'static str,
    pub token: &'static str,
    pub source: &'static str,
}

const fn pair(holder: &'static str, token: &'static str, source: &'static str) -> NamedFixedPair {
    NamedFixedPair { holder, token, source }
}

/// Each pair of a holder and the named fixed token its body writes, by
/// grammar.
#[must_use]
pub fn named_fixed_pairs(name: &str) -> &'static [NamedFixedPair] {
    const RUST: [NamedFixedPair; 7] = [
        pair("self_parameter", "self", "impl S { fn f(&self) {} }\n"),
        pair("pointer_type_mutable", "mutable_specifier", "type T = *mut u8;\n"),
        pair("reference_expression_mutable", "mutable_specifier", "fn f() { let x = &mut a; }\n"),
        pair("reference_expression_raw_mutable", "mutable_specifier", "fn f() { let x = &raw mut a; }\n"),
        pair("extern_crate_declaration", "crate", "extern crate a;\n"),
        pair("mut_pattern", "mutable_specifier", "fn f() { let g = move |mut e| e; }\n"),
        pair("receiver_parameter_declaration", "self", "impl S { fn f(self: Box<Self>) {} }\n"),
    ];
    const TYPESCRIPT: [NamedFixedPair; 5] = [
        pair("object_type_content", "automatic_semicolon", "type T = {\n  a: string\n  b: number\n};\n"),
        pair("method_definition_getter", "formal_parameters", "class C { get a() { return 1; } }\n"),
        pair("receiver_parameter_declaration", "this", "function f(this: T) {}\n"),
        pair("abstract_method_signature_getter", "formal_parameters", "abstract class C { abstract get a(): number; }\n"),
        pair("method_signature_getter", "formal_parameters", "interface I { get a(): number; }\n"),
    ];
    const PYTHON: [NamedFixedPair; 3] = [pair("_simple_statements", "newline", "x = 1\n"), pair("block", "newline", "if a:\n    b\n"), pair("decorator_plain", "newline", "@a\ndef f(): pass\n")];
    match name {
        "rust" => &RUST,
        "typescript" => &TYPESCRIPT,
        "python" => &PYTHON,
        _ => &[],
    }
}

/// A source for each kind that writes a flag after a cell, whose cells are
/// not in document order.
#[must_use]
pub fn out_of_order_units(name: &str) -> Vec<&'static str> {
    match name {
        "rust" => vec!["pub static mut X: u8 = 1;\n", "pub unsafe trait T {}\n", "impl S { fn f(&'a mut self) {} }\n", "type T = &'a mut U;\n"],
        "typescript" => vec![
            "a?.[0];\n",
            "class C { constructor(@d public override readonly a: T = 1) {} }\n",
            "class C { constructor(@d public override readonly a?: T) {} }\n",
            "type T = typeof a?.[0];\n",
            "interface I { public static override readonly a?: T }\n",
            "type T = { -readonly [a: string]: U };\n",
            "type T = { -readonly [K in U]: V };\n",
            "class C { set a(@d public override readonly b: T) {} }\n",
            "class C { public static override readonly async *a?<T>(b): U {} }\n",
            "class C { public static override get a(): T { return 1; } }\n",
            "class C { public static override set a(b) {} }\n",
            "declare class C { public static override readonly async *a?<T>(b): U; }\n",
            "declare class C { public static override get a(): T; }\n",
            "declare class C { public static override set a(b); }\n",
            "abstract class C { public abstract override *a?<T>(b): U; }\n",
            "abstract class C { public abstract override get a(): T; }\n",
            "abstract class C { public abstract override set a(b); }\n",
            "class C { @d declare public static override readonly abstract a?: T = 1; }\n",
            "class C { @d public static abstract override accessor a: T = 1; }\n",
            "class C { m(@d public override readonly this: T = 1) {} }\n",
        ],
        "python" => vec!["f\"{a=!r:b}\"\n"],
        "regex" => vec!["[^-a-]", "a{1,2}?"],
        "scm" => vec!["((a) .)\n"],
        _ => Vec::new(),
    }
}

/// Every node of `tree` no extra or `ERROR` holds, in preorder.
pub fn read_kids<G: semmetree_core::engine::EngineGrammar, B: semmetree_core::engine::Backing<G>>(tree: &B) -> Vec<semmetree_core::nodes::Kid> {
    use semmetree_core::nodes::{Step, Visit};
    let mut kids = Vec::new();
    semmetree_core::nodes::Nodes::walk(&mut tree.nodes(), semmetree_core::types::NodeIndex::ROOT, &mut |step, kid| {
        if kid.entry() {
            return Visit::Pass;
        }
        if step == Step::Meet {
            kids.push(*kid);
        }
        Visit::Enter
    });
    let mut nodes = tree.nodes();
    kids.retain(|kid| !semmetree_core::nodes::Nodes::is_unit(&mut nodes, kid.index));
    kids
}

/// Each node with a place in the source that `records` lists, beside the same
/// node of `tree`, the root by being the root, at the span a record's root
/// holds: its whole source. A record holds the kind its node stamps, so a
/// tree node is matched by that kind.
///
/// # Panics
///
/// When the tree holds no such node.
#[must_use]
pub fn same_nodes<G: semmetree_core::engine::EngineGrammar, B: semmetree_core::engine::Backing<G>>(tree: &semmetree_core::engine::ParsedTree<G>, records: &B) -> Vec<(semmetree_core::nodes::Kid, semmetree_core::nodes::Kid)> {
    let ctx = tree.read_ctx();
    let mut of_tree = read_kids::<G, _>(tree).into_iter();
    read_kids::<G, _>(records)
        .into_iter()
        .map(|kid| {
            let same = if kid.index == semmetree_core::types::NodeIndex::ROOT { of_tree.next().map(|root| semmetree_core::nodes::Kid { start: kid.start, end: kid.end, ..root }) } else { of_tree.by_ref().find(|other| (ctx.stamped_kind(other.grammar, other.display), other.start, other.end) == (kid.display, kid.start, kid.end)) };
            (same.unwrap_or_else(|| panic!("the tree holds no node for {kid:?}")), kid)
        })
        .collect()
}

/// Each node `records` lists beside the same node of `tree`, by their
/// indices, as `same_nodes` matches them, leaving out a node `tree` holds
/// none for.
#[must_use]
pub fn tree_nodes<G: semmetree_core::engine::EngineGrammar, B: semmetree_core::engine::Backing<G>>(tree: &semmetree_core::engine::ParsedTree<G>, records: &B) -> std::collections::HashMap<semmetree_core::types::NodeIndex, semmetree_core::types::NodeIndex> {
    let ctx = tree.read_ctx();
    let of_tree = read_kids::<G, _>(tree);
    let mut from = 0;
    read_kids::<G, _>(records)
        .into_iter()
        .filter_map(|kid| {
            let at = if kid.index == semmetree_core::types::NodeIndex::ROOT { Some(0) } else { of_tree[from..].iter().position(|other| (ctx.stamped_kind(other.grammar, other.display), other.start, other.end) == (kid.display, kid.start, kid.end)).map(|at| from + at) }?;
            from = at + 1;
            Some((kid.index, of_tree[at].index))
        })
        .collect()
}

/// An edge chain a read's records give otherwise than the position walk of
/// the tree they were read from: the source, the side, and both chains.
#[cfg(feature = "arena")]
#[derive(Debug)]
pub struct DifferingChain {
    pub source: String,
    pub side: semmetree_core::options::Side,
    pub in_source: Vec<semmetree_core::render::EdgeLevel>,
    pub from_body: Vec<semmetree_core::render::EdgeLevel>,
}

/// What comparing a read's edge chains found: the levels of the chains
/// that are equal or place the same, the chains that differ but place the
/// same marks, seams and line holds, the chains listed, which end, in the
/// source, in a list's separator other than the list's resolved separator,
/// and the chains reordered, which end, in the source, in another of one
/// holder's set flags than the one its body writes first: a record keeps a
/// flag as a bit, not where it stood among its holder's flags.
#[cfg(feature = "arena")]
#[derive(Debug, Default)]
pub struct EdgeChains {
    pub compared: Vec<semmetree_core::render::EdgeLevel>,
    pub same_placed: Vec<DifferingChain>,
    pub listed: Vec<DifferingChain>,
    pub reordered: Vec<DifferingChain>,
}

#[cfg(feature = "arena")]
impl EdgeChains {
    /// The source of each chain that differs, placing the same, listed or
    /// reordered.
    pub fn differing(&self) -> impl Iterator<Item = &str> {
        self.same_placed.iter().chain(&self.listed).chain(&self.reordered).map(|chain| chain.source.as_str())
    }
}

/// One thing an edge chain makes a render place.
#[cfg(feature = "arena")]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Placed {
    Mark(semmetree_core::options::BoundaryMark),
    TokenSeam(semmetree_core::layout_kinds::LayoutKinds),
    LineHold(semmetree_core::options::KindFlags),
}

/// What `levels` at the `side` edge of a slice place, in order: each pair's
/// boundary marks but a depth move, and after it each level's token seam and
/// line hold.
#[cfg(feature = "arena")]
fn placed(options: &semmetree_core::options::ResolvedOptions, table: &semmetree_core::render::WhitespaceTable, levels: &[semmetree_core::render::EdgeLevel], side: semmetree_core::options::Side) -> Vec<Placed> {
    use semmetree_core::options::{BoundaryMark, KindFlags, ResolvedOptions, Side};
    let mut out = Vec::new();
    if side == Side::After {
        out.extend(levels.iter().filter_map(|level| [level.stamp, level.display, level.grammar].into_iter().find_map(|kind| options.token_seam(kind))).map(Placed::TokenSeam));
    }
    let mut pairs: Vec<_> = levels.windows(2).collect();
    if side == Side::After {
        pairs.reverse();
    }
    for pair in pairs {
        let Some(arms) = options.boundary_arms(pair[0].stamp, side) else { continue };
        out.extend(ResolvedOptions::boundary_marks(arms, pair[1].stamp, pair[1].field).iter().filter(|mark| match **mark {
            BoundaryMark::Site(site) | BoundaryMark::Flank(site) => ![table.indent, table.dedent].contains(&options.site_arm(site).arm),
            BoundaryMark::Seam(_) => true,
        }).map(|mark| Placed::Mark(*mark)));
    }
    if side == Side::After {
        for (at, level) in levels.iter().enumerate() {
            let kind = if at == 0 { level.stamp } else { level.grammar };
            out.extend([KindFlags::LINE_TERMINATED, KindFlags::LINE_BREAK_TERMINATED].into_iter().find(|&flag| options.kind_has(kind, flag)).map(Placed::LineHold));
        }
    }
    out
}

/// Whether `from_body` ends in another of its holder's flags than
/// `in_source` does, every level above it the same.
#[cfg(feature = "arena")]
fn another_set_flag<G: semmetree_core::engine::EngineGrammar>(in_source: &[semmetree_core::render::EdgeLevel], from_body: &[semmetree_core::render::EdgeLevel]) -> bool {
    use semmetree_core::arena::BodySlot;
    let (Some((last, above)), Some((written, written_above))) = (in_source.split_last(), from_body.split_last()) else { return false };
    let Some(shape) = above.last().filter(|_| above == written_above).and_then(|holder| <G as semmetree_core::engine::EngineGrammar>::shape(holder.grammar)) else { return false };
    let flag = |level: &semmetree_core::render::EdgeLevel| shape.order.iter().any(|part| matches!(*part, BodySlot::Flag { kind, tokens, .. } if kind == level.grammar || tokens.contains(&level.grammar)));
    last.grammar != written.grammar && flag(last) && flag(written)
}

/// The levels at the `side` edge of `kid` found by position alone.
#[cfg(feature = "arena")]
fn levels_by_position<G: semmetree_core::engine::EngineGrammar + Copy, B: semmetree_core::engine::Backing<G>>(grammar: G, tree: &B, kid: &semmetree_core::nodes::Kid, side: semmetree_core::options::Side) -> Vec<semmetree_core::render::EdgeLevel> {
    let ctx = tree.read_ctx();
    let mut nodes = tree.nodes();
    let mut levels = vec![semmetree_core::render::EdgeLevel { stamp: ctx.stamped_kind(kid.grammar, kid.display), grammar: kid.grammar, display: kid.display, field: None }];
    semmetree_core::nodes::for_each_edge_part(&mut nodes, kid, side, &|grammar, display| ctx.stamped_kind(grammar, display), &|nodes, holder, child| semmetree_core::engine::unit_under(grammar, nodes, holder, child).0, &|_| None, &mut |level| levels.push(level));
    levels
}

/// Each named node's edge chains on both sides, from a read's records,
/// against the same node's chains by position in the tree it was read from,
/// each level there at the kind its node stamps, the one a record holds.
///
/// # Panics
///
/// When a chain differs other than by ending in a separator of a list at
/// its holder's edge and places something the position walk's does not.
#[cfg(feature = "arena")]
pub fn edge_chains<G: semmetree_core::arena::RecordGrammar + Copy, N: semmetree_core::arena::HydrateNode>(name: &str, grammar: G, options: fn() -> semmetree_core::options::ResolvedOptions, sources: &[String]) -> EdgeChains {
    use semmetree_core::arena::EdgePart;
    use semmetree_core::engine::{Engine, EngineGrammar};
    use semmetree_core::options::Side;
    use semmetree_core::render::SourceTable as _;
    let read_options = options();
    let mut chains = EdgeChains::default();
    for source in sources {
        let tree = parsed(grammar, options(), source);
        let mut engine = Engine::new(grammar, options()).expect("an engine");
        let Some((read, root)) = crate::rooted(&engine.parse_records::<N>(source).expect("a read")) else { continue };
        let built = engine.built();
        let Ok(records) = crate::records_of(&engine, built, read, root) else { continue };
        let seating = records.seating();
        for (same, kid) in same_nodes::<G, _>(&tree, &records) {
            let Some(id) = records.node_names().and_then(|names| names.name(kid.index)) else { continue };
            for side in [Side::Before, Side::After] {
                let in_source: Vec<_> = levels_by_position(grammar, &tree, &same, side).into_iter().map(|level| semmetree_core::render::EdgeLevel { grammar: level.stamp, display: level.stamp, ..level }).collect();
                let mut from_body = Vec::new();
                seating.for_each_edge_level(semmetree_core::slot::NodeIdOrCoordinate::of(id), side, &mut |level| from_body.push(level));
                if from_body == in_source {
                    chains.compared.extend(in_source);
                    continue;
                }
                if another_set_flag::<G>(&in_source, &from_body) {
                    chains.reordered.push(DifferingChain { source: source.clone(), side, in_source, from_body });
                    continue;
                }
                let (last, above) = in_source.split_last().expect("a chain holds its node");
                let at_a_list = above.last().and_then(|holder| <G as EngineGrammar>::shape(holder.grammar)).is_some_and(|shape| shape.edges[side as usize].iter().any(|part| matches!(part, EdgePart::List { .. })));
                if !(at_a_list && from_body.starts_with(above) && from_body.get(above.len()).is_none_or(|next| next.grammar != last.grammar)) {
                    let table = grammar.whitespace().0;
                    assert_eq!(placed(&read_options, table, &from_body, side), placed(&read_options, table, &in_source, side), "{name} {source:?}: {side:?} edge of {kid:?}:\n  in source {in_source:?}\n  from body {from_body:?}");
                    chains.compared.extend_from_slice(&in_source);
                    chains.same_placed.push(DifferingChain { source: source.clone(), side, in_source, from_body });
                    continue;
                }
                chains.listed.push(DifferingChain { source: source.clone(), side, in_source, from_body });
            }
        }
    }
    chains
}

/// What `$check` answers for each of the five grammars, by name: called
/// with the grammar's name, the grammar, and its default options.
#[macro_export]
macro_rules! each_grammar {
    ($check:ident) => {
        [
            ("python", $check("python", ::semmetree_python::PythonGrammar, ::semmetree_python::render::options::defaults)),
            ("regex", $check("regex", ::semmetree_regex::RegexGrammar, ::semmetree_regex::render::options::defaults)),
            ("rust", $check("rust", ::semmetree_rust::RustGrammar, ::semmetree_rust::render::options::defaults)),
            ("scm", $check("scm", ::semmetree_scm::ScmGrammar, ::semmetree_scm::render::options::defaults)),
            ("typescript", $check("typescript", ::semmetree_typescript::TypeScriptGrammar, ::semmetree_typescript::render::options::defaults)),
        ]
    };
}

/// What `$check` answers for each of the five grammars, by name, called as
/// `each_grammar!` calls it and given the type of the grammar's nodes, which
/// a read into records takes.
#[macro_export]
macro_rules! each_grammar_read {
    ($check:ident) => {
        [
            ("python", $check::<_, ::semmetree_python::render::AnyNode>("python", ::semmetree_python::PythonGrammar, ::semmetree_python::render::options::defaults)),
            ("regex", $check::<_, ::semmetree_regex::render::AnyNode>("regex", ::semmetree_regex::RegexGrammar, ::semmetree_regex::render::options::defaults)),
            ("rust", $check::<_, ::semmetree_rust::render::AnyNode>("rust", ::semmetree_rust::RustGrammar, ::semmetree_rust::render::options::defaults)),
            ("scm", $check::<_, ::semmetree_scm::render::AnyNode>("scm", ::semmetree_scm::ScmGrammar, ::semmetree_scm::render::options::defaults)),
            ("typescript", $check::<_, ::semmetree_typescript::render::AnyNode>("typescript", ::semmetree_typescript::TypeScriptGrammar, ::semmetree_typescript::render::options::defaults)),
        ]
    };
}

/// `each_grammar_read!`, and the three grammars it leaves out.
#[macro_export]
macro_rules! every_grammar_read {
    ($check:ident) => {{
        let [python, regex, rust, scm, typescript] = $crate::each_grammar_read!($check);
        [
            python,
            regex,
            rust,
            scm,
            typescript,
            ("csharp", $check::<_, ::semmetree_csharp::render::AnyNode>("csharp", ::semmetree_csharp::CsharpGrammar, ::semmetree_csharp::render::options::defaults)),
            ("go", $check::<_, ::semmetree_go::render::AnyNode>("go", ::semmetree_go::GoGrammar, ::semmetree_go::render::options::defaults)),
            ("java", $check::<_, ::semmetree_java::render::AnyNode>("java", ::semmetree_java::JavaGrammar, ::semmetree_java::render::options::defaults)),
        ]
    }};
}

/// `tree` read whole into plain data that names no tree: each node with its
/// span measured from the source's start, and each side's extras and
/// `ERROR`s as their text.
///
/// # Errors
///
/// A node the read refuses.
pub fn plain_read<G: semmetree_core::engine::EngineGrammar, N: semmetree_core::read::ReadNode>(tree: &semmetree_core::engine::ParsedTree<G>) -> Result<N, semmetree_core::read::ReadError> {
    let seating = tree.seating();
    let mut ctx = seating.ctx().snapshot(semmetree_core::read::SnapshotCtx::new(tree.lines(), Some(0), semmetree_core::types::NodeIndex::ROOT));
    semmetree_core::read::read_at::<N>(&mut seating.cursor(semmetree_core::types::NodeIndex::ROOT), &mut ctx, semmetree_core::types::NodeIndex::ROOT, semmetree_core::read::Depth::All)
}

/// `$source` parsed by `$krate`'s `$grammar` under its default options, read
/// whole seating its sides, and rendered with every node that has a record
/// from its template (`ThroughTemplates`), through the table of live trees a
/// render reads (`ReadSources`).
#[macro_export]
macro_rules! edited_rendered {
    ($krate:ident, $grammar:expr, $source:expr) => {{
        let mut engine = ::semmetree_core::engine::Engine::new($grammar, $krate::render::options::defaults()).expect("an engine");
        let tree = engine.parse($source, ::semmetree_core::engine::claim_tree_id().expect("a tree id")).expect("a parse");
        let root: $krate::render::AnyNode = {
            let seating = tree.seating();
            ::semmetree_core::read::read_at(&mut seating.cursor(::semmetree_core::types::NodeIndex::ROOT), &mut seating.ctx(), ::semmetree_core::types::NodeIndex::ROOT, ::semmetree_core::read::Depth::All).expect("a root")
        };
        let options = engine.options().clone();
        let trees = ::std::collections::HashMap::from([(tree.tree_id(), tree)]);
        let sources = ::semmetree_core::engine::ReadSources::new(&trees);
        let through = ::semmetree_core::render::ThroughTemplates(&sources);
        let ctx = ::semmetree_core::prepare::RenderContext::new(&options, &through);
        $crate::rendered_text($krate::render::render_node_parts(::semmetree_core::SlotValue::Node(root), &ctx).expect("a render").1)
    }};
}

/// Each `$source` renders as it reads with every node rendered from its
/// template (`edited_rendered`), or, given as `$source => $expected`,
/// renders as `$expected`.
#[macro_export]
macro_rules! renders_as_read {
    ($krate:ident, $grammar:expr, $($source:expr => $expected:expr),+ $(,)?) => {
        for (source, expected) in [$(($source, $expected)),+] {
            assert_eq!($crate::edited_rendered!($krate, $grammar, source), expected, "{source:?}");
        }
    };
    ($krate:ident, $grammar:expr, $($source:expr),+ $(,)?) => {
        for source in [$($source),+] {
            assert_eq!($crate::edited_rendered!($krate, $grammar, source), source);
        }
    };
}

/// A fresh parse of `source` by an engine of its own, so no cache one read
/// fills answers another.
///
/// # Panics
///
/// When the engine cannot be built or the source does not parse.
#[must_use]
pub fn parsed<G: semmetree_core::engine::EngineGrammar>(grammar: G, options: semmetree_core::options::ResolvedOptions, source: &str) -> semmetree_core::engine::ParsedTree<G> {
    let mut engine = semmetree_core::engine::Engine::new(grammar, options).expect("an engine");
    engine.parse(source, semmetree_core::engine::claim_tree_id().expect("a tree id")).expect("a parse")
}

/// A tree's trivia with every layout owner placed (`Placement::place_all`), and
/// the sides its tables hold.
pub struct PlacedTrivia {
    pub placement: semmetree_core::trivia_table::Placement,
    sides: std::collections::BTreeMap<(semmetree_core::types::NodeIndex, semmetree_core::trivia_table::TriviaSide), Vec<semmetree_core::trivia_table::Assigned>>,
}

impl PlacedTrivia {
    /// The trivia of `tree`, parsed from `source` in `grammar`.
    #[must_use]
    pub fn of<G: semmetree_core::engine::EngineGrammar>(tree: &tree_sitter::Tree, source: &str, grammar: G) -> Self {
        let placement = semmetree_core::trivia_table::Placement::new(grammar.surface_kinds());
        let routes = |nodes: &mut dyn semmetree_core::nodes::Nodes<'_>, at: &semmetree_core::nodes::Kid| grammar.slot_routes(nodes, at);
        placement.place_all(semmetree_core::trivia_table::Source { nodes: &mut semmetree_core::nodes::TreeNodes::new(tree, source.as_bytes(), &semmetree_core::layout::LayoutWorkCounter::default()), routes: &routes, separates: &|list: &semmetree_core::nodes::Kid, child: &semmetree_core::nodes::Kid| grammar.separates(list, child) });
        let sides = placement.tables().flat_map(|table| table.sides().map(|(key, entries)| (key, entries.to_vec())).collect::<Vec<_>>()).collect();
        Self { placement, sides }
    }

    /// The entries placing every layout owner gives `side` of the node at
    /// `index`, in source order.
    #[must_use]
    pub fn side(&self, index: semmetree_core::types::NodeIndex, side: semmetree_core::trivia_table::TriviaSide) -> &[semmetree_core::trivia_table::Assigned] {
        self.sides.get(&(index, side)).map_or(&[], Vec::as_slice)
    }

    /// The entries no side takes, in source order.
    #[must_use]
    pub fn unowned(&self) -> Vec<semmetree_core::types::NodeIndex> {
        self.placement.unowned()
    }

}

/// A fresh parse of the rust `source` under the default options (`parsed`).
///
/// # Panics
///
/// When the engine cannot be built or the source does not parse.
#[must_use]
pub fn parsed_rust(source: &str) -> semmetree_core::engine::ParsedTree<semmetree_rust::RustGrammar> {
    parsed(semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults(), source)
}

/// `levels` rust tuple types, each holding the one before it: `((u8,),)`.
#[must_use]
pub fn tuple_chain(levels: usize) -> String {
    format!("type T = {}u8{};\n", "(".repeat(levels), ",)".repeat(levels))
}

/// `tuple_chain`'s chain with each token on a line of its own, so every
/// level's gaps break the line.
#[must_use]
pub fn multiline_tuple_chain(levels: usize) -> String {
    format!("type T = {}u8{};\n", "(\n".repeat(levels), ",\n)".repeat(levels))
}

/// `levels` rust blocks, each holding the one before it, each brace on a
/// line of its own: every level is a stretch its template indents.
#[must_use]
pub fn block_chain(levels: usize) -> String {
    format!("fn f() {}{}\n", "{\n".repeat(levels), "}\n".repeat(levels))
}

/// `levels` rust blocks, each holding the one before it, all opened on one
/// line indented `levels` spaces, after two functions indented two spaces
/// so the source's unit stays two spaces: every block's first token lies
/// on that line.
#[must_use]
pub fn indented_block_line(levels: usize) -> String {
    format!("fn a() {{\n  a;\n}}\nfn b() {{\n  b;\n}}\nfn f() {{\n{}{}\n{}\n}}\n", " ".repeat(levels), "{".repeat(levels), "}".repeat(levels))
}

/// `levels` rust blocks, each holding the one before it, all opened on one
/// line indented `levels` spaces, the source's one indentation step: its
/// unit is `levels` spaces wide, and every block's line in a render from
/// its templates is indented in it.
#[must_use]
pub fn wide_unit_blocks(levels: usize) -> String {
    format!("fn f(){{\n{}{}\nx\n{}\n}}\n", " ".repeat(levels), "{".repeat(levels), "}".repeat(levels))
}

/// `levels` blocks each opened with a multi-line comment on one line indented `levels` spaces, so the indentation unit is as wide as the chain is deep.
#[must_use]
pub fn wide_unit_comments(levels: usize) -> String {
    format!("fn f() {{\n{}{}{}\n}}\n", " ".repeat(levels), "{/* a\nb */".repeat(levels), "}".repeat(levels))
}

/// `levels` rust `!` operators, each applied to the one after it:
/// `!!true`. Every level is a layout owner of its own, so a snapshot places
/// each on its own read.
#[must_use]
pub fn unary_chain(levels: usize) -> String {
    format!("const X: bool = {}true;\n", "!".repeat(levels))
}

/// A rust tuple type of `members` `u8`s on one line: a flat list of unit
/// kinds, which a record writes with no anchor of its own.
#[must_use]
pub fn flat_tuple(members: usize) -> String {
    format!("type T = ({});\n", "u8, ".repeat(members))
}

/// What `f` answers, run on a thread whose 64 MiB stack every read these
/// tests make of a deep tree fits on, a 64,000-level chain included.
///
/// # Panics
///
/// When the thread cannot be spawned, or `f` panics.
pub fn on_deep_stack<T: Send + 'static>(f: impl FnOnce() -> T + Send + 'static) -> T {
    std::thread::Builder::new().stack_size(64 * 1024 * 1024).spawn(f).expect("a thread").join().expect("no panic")
}

/// A source of the shared-arena transport probe's inputs, by file name.
///
/// # Panics
///
/// When the input cannot be read.
#[must_use]
pub fn probe_input(name: &str) -> String {
    let path = format!("{}/../../../docs/superpowers/probes/2026-10-01-shared-arena/transport/inputs/{name}", env!("CARGO_MANIFEST_DIR"));
    std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("{path}: {e}"))
}

/// An engine that read a tree's source and kept no tree, the read as its
/// holder names it, the record the read left for the root, and the record
/// it left for each of the tree's nodes that has one, by the node's index in
/// the tree.
#[cfg(feature = "arena")]
pub struct OverRead<G: semmetree_core::arena::RecordGrammar> {
    pub engine: semmetree_core::engine::Engine<G>,
    pub read: semmetree_core::arena::ReadIdentity,
    pub root: semmetree_core::arena::Address,
    pub records: std::collections::HashMap<semmetree_core::types::NodeIndex, semmetree_core::arena::Address>,
    /// The tree's nodes the read holds as units, by index.
    pub units: Vec<semmetree_core::types::NodeIndex>,
}

/// The tokens of `node`, in source order, less its extras and what an
/// `ERROR` holds.
#[cfg(feature = "arena")]
fn unit_tokens<'s>(node: tree_sitter::Node<'_>, source: &'s str, tokens: &mut Vec<&'s str>) {
    if node.is_extra() || node.is_error() {
        return;
    }
    if node.child_count() == 0 {
        let text = &source[semmetree_core::types::Span::of(&node).range()];
        if !text.is_empty() {
            tokens.push(text);
        }
        return;
    }
    let mut cursor = node.walk();
    for child in node.children(&mut cursor) {
        unit_tokens(child, source, tokens);
    }
}

/// How many bytes `tokens` take at the start of `written`, with nothing but
/// whitespace between them.
#[cfg(feature = "arena")]
fn tokens_at(written: &[u8], tokens: &[&str]) -> Option<usize> {
    let mut at = 0;
    for (place, token) in tokens.iter().enumerate() {
        if place > 0 {
            while written.get(at).is_some_and(u8::is_ascii_whitespace) {
                at += 1;
            }
        }
        if !written[at..].starts_with(token.as_bytes()) {
            return None;
        }
        at += token.len();
    }
    Some(at)
}

#[cfg(feature = "arena")]
impl<G: semmetree_core::arena::RecordGrammar> OverRead<G> {
    /// An engine of `grammar` under `options` that read `tree`'s source.
    ///
    /// # Panics
    ///
    /// When the read refuses, or leaves its root no record.
    pub fn of<N: semmetree_core::read::ReadNode + semmetree_core::arena::HydrateNode + semmetree_core::arena::RecordCells>(grammar: G, options: &semmetree_core::options::ResolvedOptions, tree: &semmetree_core::engine::ParsedTree<G>) -> Self {
        use semmetree_core::nodes::Nodes;
        use semmetree_core::types::{NodeId, NodeIndex};
        let mut engine = semmetree_core::engine::Engine::new(grammar, options.clone()).expect("an engine");
        let parsed = engine.parse_records::<N>(source_str(tree)).expect("a parse");
        let (read, root) = (parsed.identity(), parsed.root.expect("a root"));
        let mut units = Vec::new();
        let records = {
            let built = engine.built();
            let over = crate::records_of(&engine, built, read, root).expect("a tree over the records");
            let semmetree_core::nodes::Navigation::Runs(mut ours) = over.nodes() else { unreachable!("records are navigated by their cells") };
            let mut theirs = tree.nodes();
            let mut records = std::collections::HashMap::new();
            let entries = side_records(built, read, root, N::shape);
            let mut pending = vec![(NodeIndex::ROOT, NodeIndex::ROOT)];
            while let Some((run, row)) = pending.pop() {
                if let Some(at) = over.name_at(run).and_then(NodeId::as_record).map(semmetree_core::arena::Address) {
                    records.insert(row, at);
                }
                if ours.is_unit(run) {
                    units.push(row);
                    continue;
                }
                let aligned = semmetree_core::arena::aligned_kids(grammar, &mut ours, run, &mut theirs, row);
                assert_eq!(aligned.apart.map(|kid| (G::kind_name(kid.grammar), kid.start, kid.end, kid.named)), None, "{:?}: the tree holds each child the records list, under {}", tree.source(), G::kind_name(theirs.kid(row).grammar));
                pending.extend(aligned.held.iter().map(|(one, same)| (one.index, same.index)));
                for kid in aligned.unlisted.iter().filter(|kid| kid.entry()) {
                    if let Some(&at) = entries.get(&(kid.start, kid.end)) {
                        pending.push((ours.index_of(at).expect("an entry's record"), kid.index));
                    }
                }
            }
            records
        };
        Self { engine, read, root, records, units }
    }

    /// Whether `written` is `spelled` less what lies between the tokens of a
    /// unit of several tokens this read holds. A unit has no inside, so a
    /// rebuilt holder writes its tokens alone.
    #[must_use]
    pub fn apart_only_inside_a_unit(&self, tree: &semmetree_core::engine::ParsedTree<G>, spelled: &str, written: &str) -> bool {
        let source = source_str(tree);
        let units: Vec<(&str, Vec<&str>)> = self
            .units
            .iter()
            .filter_map(|&index| {
                let node = semmetree_core::engine::node_at_index(tree.tree(), index)?;
                let mut tokens = Vec::new();
                unit_tokens(node, source, &mut tokens);
                (tokens.len() > 1).then(|| (&source[semmetree_core::types::Span::of(&node).range()], tokens))
            })
            .collect();
        let (spelled, written) = (spelled.as_bytes(), written.as_bytes());
        let (mut one, mut other) = (0, 0);
        while one < spelled.len() {
            let unit = units.iter().find_map(|(text, tokens)| spelled[one..].starts_with(text.as_bytes()).then(|| tokens_at(&written[other..], tokens).map(|width| (text.len(), width))).flatten());
            if let Some((taken, width)) = unit {
                one += taken;
                other += width;
            } else if written.get(other) == Some(&spelled[one]) {
                one += 1;
                other += 1;
            } else {
                return false;
            }
        }
        other == written.len()
    }

    /// The name of the record the read left the tree's node at `index`.
    #[must_use]
    pub fn name(&self, index: semmetree_core::types::NodeIndex) -> Option<semmetree_core::types::NodeId> {
        self.records.get(&index).map(|at| semmetree_core::types::NodeId::record(at.0))
    }

    /// The record at `at` rendered as a render root whose `changed` edges
    /// have no neighbour, from the engine's arena alone, each record under
    /// it from its template when `templates`.
    ///
    /// # Errors
    ///
    /// What the render refuses.
    pub fn render_at(&self, at: semmetree_core::arena::Address, changed: semmetree_core::slot::ChangedEdges, options: &semmetree_core::options::ResolvedOptions, templates: bool) -> Result<String, semmetree_core::render::RenderError> {
        let built = self.engine.built();
        self.engine.render_at(built, at, None, changed, options, templates, |_| Ok(())).map(rendered_text)
    }

    /// `node`, read from the tree, written into the engine's arena, its
    /// cells naming the records the read left, and rendered from that arena
    /// alone.
    ///
    /// # Panics
    ///
    /// When the write or the render refuses.
    pub fn render<N: semmetree_core::arena::WriteCell<G::Trivia>>(&mut self, node: &N, options: &semmetree_core::options::ResolvedOptions) -> String {
        use semmetree_core::arena::{Cell, Linked, RecordSink};
        let at = {
            let mut link = |coord: &semmetree_core::slot::NodeCoordinate| self.records.get(&coord.index).map(|&at| Linked::Record(at)).ok_or(semmetree_core::arena::ArenaError::Unwritable("a child with no record"));
            let (built, store) = self.engine.writing();
            let word = node.write_cell(&mut RecordSink::built(built, store, &mut link)).expect("a built record");
            match Cell::decode(word, &*built) {
                Ok(Cell::Child { at, .. }) => at,
                other => panic!("a built root: {other:?}"),
            }
        };
        self.render_at(at, semmetree_core::slot::ChangedEdges::default(), options, false).expect("a record render")
    }
}

/// Whether `arena` is `object` less spaces beside a `'`. A bare `'` in a rust
/// token tree is the one token object storage spaces where a built node
/// writes it tight, and that space is a lexical error (`rustc` E0762).
#[must_use]
pub fn apart_only_beside_a_quote(object: &str, arena: &str) -> bool {
    let (object, arena) = (object.as_bytes(), arena.as_bytes());
    let (mut one, mut other) = (0, 0);
    while one < object.len() {
        if other < arena.len() && object[one] == arena[other] {
            one += 1;
            other += 1;
        } else if object[one] == b' ' && (object.get(one + 1) == Some(&b'\'') || one > 0 && object[one - 1] == b'\'') {
            one += 1;
        } else {
            return false;
        }
    }
    other == arena.len()
}
