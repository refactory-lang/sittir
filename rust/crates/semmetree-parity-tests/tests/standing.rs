//! Where a record's sides, and its values with a text of their own, stand in
//! the record's bytes: `standing` finds each by its text, and the positions
//! its read kept say the same, as they do of a side with a token of the
//! holder in it.
#![cfg(feature = "arena")]

use std::collections::BTreeMap;

use semmetree_core::arena::site::CellSite;
use semmetree_core::arena::standing::{standing, Part, Stands};
use semmetree_core::arena::{leaf_bytes, record_bytes, slots_into, Address, ArenaRead, Cell, CellWord, HydrateNode, ListCell, NodeSite, ReadIdentity, RecordCells, RecordGrammar, RowFields};
use semmetree_core::engine::Engine;
use semmetree_core::options::ResolvedOptions;
use semmetree_core::types::{narrow, Span};
use semmetree_parity_tests::{edge_and_malformed_sources, fixture_sources, stood};

/// Each part by its site: the bytes it stands over, or the stretches of a side
/// that a token of the holder divides.
type Found = BTreeMap<(Option<CellSite>, Part), Vec<Span>>;

/// What the positions of the read `read` say of the records under one root.
struct Positions<'a, N> {
    source: &'a str,
    arena: &'a dyn ArenaRead,
    read: ReadIdentity,
    node: std::marker::PhantomData<N>,
}

impl<N: RecordCells> Positions<'_, N> {
    fn entries(&self, row: Option<CellWord>) -> Vec<Span> {
        let Some(row) = row.filter(|row| row.0 != 0) else { return Vec::new() };
        let entries = ListCell::of_word(row, self.arena).expect("a row").cells(self.arena).expect("its entries");
        entries
            .filter_map(|entry| match Cell::decode(entry, self.arena).expect("an entry") {
                Cell::Child { at, .. } => Some(stood(self.arena, self.read, at)),
                Cell::Unit { .. } => None,
                other => panic!("a read's side holds {other:?}"),
            })
            .collect()
    }

    fn over(&self, row: Option<CellWord>) -> Option<Span> {
        self.entries(row).into_iter().reduce(|one, other| Span { start: one.start.min(other.start), end: one.end.max(other.end) })
    }

    /// Where the side `row` of a value over `value` stands: from its first
    /// entry to its last, or, where a token stands among them or between them
    /// and the value, each stretch without one, the one next to the value up
    /// to it.
    fn side(&self, row: Option<CellWord>, value: Option<Span>, before: bool) -> Vec<Span> {
        let entries = self.entries(row);
        let edge = value.map(|value| if before { value.start } else { value.end }).map(|edge| Span { start: edge, end: edge });
        let mut spans: Vec<Span> = if entries.is_empty() { Vec::new() } else { entries.iter().copied().chain(edge).collect() };
        spans.sort_unstable_by_key(|span| (span.start, span.end));
        let mut found: Vec<Span> = Vec::new();
        for span in spans {
            match found.last_mut() {
                Some(last) if self.source.get(last.end as usize..span.start as usize).is_none_or(|between| between.trim().is_empty()) => last.end = last.end.max(span.end),
                _ => found.push(span),
            }
        }
        if found.len() > 1 { found } else { self.over(row).into_iter().collect() }
    }

    fn rows(&self, at: Address) -> RowFields {
        RowFields::of_record(self.arena, at).expect("a record").2.unwrap_or_default()
    }

    /// Each value of the record at `at`: its site, where it stood, its record
    /// if it has one, and whether it has a text of its own.
    fn values(&self, at: Address) -> Vec<(CellSite, Option<Span>, Option<Address>, bool)> {
        let holder = record_bytes(self.arena, semmetree_core::arena::Holder::NONE, at).expect("its bytes").entry;
        let mut values = Vec::new();
        slots_into(self.arena, (N::shape, |_| true), at, &mut |node| {
            values.push(match node.site {
                NodeSite::Record(child) => {
                    let step = self.site_of(at, child);
                    (step, Some(stood(self.arena, self.read, child)), Some(child), record_bytes(self.arena, semmetree_core::arena::Holder::NONE, child)?.entry != holder)
                }
                NodeSite::Leaf(site) => {
                    let cell = CellSite { word: site.word, item: site.item.0 };
                    let text = self.leaf_at(at, cell);
                    (cell, Some(semmetree_parity_tests::leaf_stood(self.arena, self.read, text)), None, leaf_bytes(self.arena, semmetree_core::arena::Holder::NONE, text)?.entry != holder)
                }
                NodeSite::Unit(site) => (CellSite { word: site.word, item: site.item.0 }, None, None, false),
                NodeSite::Flag { word, bit, .. } => (CellSite { word, item: u32::from(bit) }, None, None, false),
                NodeSite::Count { word, item, .. } => (CellSite { word, item }, None, None, false),
            });
            Ok(true)
        })
        .expect("its slots");
        values
    }

    fn cells(&self, at: Address) -> Vec<(CellSite, Cell)> {
        let Some(shape) = N::shape(self.arena.header_kind(at).expect("its kind")) else { return Vec::new() };
        let words = self.arena.words(at, shape.words).expect("its words");
        let mut cells = Vec::new();
        for cell in shape.cells {
            let held = CellWord(words[cell.word as usize]);
            if !cell.run {
                cells.push((CellSite { word: cell.word, item: 0 }, Cell::decode(held, self.arena).expect("a cell")));
            } else if held.0 != 0 {
                let items = ListCell::of_word(held, self.arena).expect("a list").cells(self.arena).expect("its items");
                cells.extend(items.enumerate().map(|(item, word)| (CellSite { word: cell.word, item: narrow(item) }, Cell::decode(word, self.arena).expect("an item"))));
            }
        }
        cells
    }

    fn site_of(&self, holder: Address, child: Address) -> CellSite {
        self.cells(holder).into_iter().find_map(|(site, cell)| matches!(cell, Cell::Child { at, .. } if at == child).then_some(site)).expect("the cell naming a child")
    }

    fn leaf_at(&self, holder: Address, site: CellSite) -> Address {
        self.cells(holder).into_iter().find_map(|(at, cell)| if let Cell::Leaf { text, .. } = cell { (at == site).then_some(text) } else { None }).expect("the cell naming a leaf")
    }

    /// The outermost byte, before or after, of what the template of the
    /// record at `at` writes.
    fn written(&self, at: Address, before: bool) -> u32 {
        let own = stood(self.arena, self.read, at);
        let edge = |span: Span| if before { span.start } else { span.end };
        let far = |one: u32, other: u32| if before { one.min(other) } else { one.max(other) };
        let rows = self.rows(at);
        let side = if before { semmetree_core::trivia_table::TriviaSide::Leading } else { semmetree_core::trivia_table::TriviaSide::Trailing };
        let mut most = edge(own);
        for (site, span, record, _) in self.values(at) {
            if span.is_some_and(|span| span.start == span.end || edge(span) != edge(own)) {
                continue;
            }
            let row = record.map_or_else(|| rows.at_site(site.word, site.item, side), |child| self.rows(child).side_row(side));
            most = self.over(row).map_or(most, |span| far(most, edge(span)));
            most = record.map_or(most, |child| far(most, self.written(child, before)));
        }
        most
    }

    /// Where each side of the record at `at` and of its leaves, units and
    /// keywords stood, and each value with a text of its own, with its sides.
    fn parts(&self, at: Address) -> Found {
        use semmetree_core::trivia_table::TriviaSide::{Leading, Trailing};
        let rows = self.rows(at);
        let mut found = Found::new();
        let mut keep = |site, part, spans: Vec<Span>| {
            if !spans.is_empty() {
                found.insert((site, part), spans);
            }
        };
        let written = Some(Span { start: self.written(at, true), end: self.written(at, false) });
        keep(None, Part::Leading, self.side(rows.leading, written, true));
        keep(None, Part::Trailing, self.side(rows.trailing, written, false));
        for (site, span, record, own) in self.values(at) {
            let sides = record.map(|child| self.rows(child));
            if record.is_some() && !own {
                continue;
            }
            keep(Some(site), Part::Leading, self.side(sides.as_ref().map_or_else(|| rows.at_site(site.word, site.item, Leading), |rows| rows.leading), span, true));
            keep(Some(site), Part::Trailing, self.side(sides.as_ref().map_or_else(|| rows.at_site(site.word, site.item, Trailing), |rows| rows.trailing), span, false));
            if own {
                keep(Some(site), Part::Value, span.into_iter().collect());
            }
        }
        found
    }
}

/// How many records, and parts of them, were compared in `sources`, and
/// where `standing` and the read's positions differ.
fn compared<G: RecordGrammar + Copy, N: HydrateNode + RecordCells>(grammar: G, options: fn() -> ResolvedOptions, sources: &[String]) -> (usize, usize, Vec<String>) {
    let (mut records, mut parts, mut differing) = (0, 0, Vec::new());
    for source in sources {
        let mut engine = Engine::new(grammar, options()).expect("an engine");
        let Some((read, root)) = engine.parse_records::<N>(source).ok().as_ref().and_then(semmetree_parity_tests::rooted) else { continue };
        let built = engine.built();
        let positions = Positions::<N> { source, arena: built, read, node: std::marker::PhantomData };
        for at in semmetree_parity_tests::records_under(built, root, N::shape) {
            records += 1;
            let own = record_bytes(built, semmetree_core::arena::Holder::NONE, at).expect("its bytes").span;
            let shift = i64::from(stood(built, read, at).start) - i64::from(own.start);
            let moved = |byte: u32| u32::try_from(i64::from(byte) + shift).expect("a byte of the source");
            let expected = positions.parts(at);
            parts += expected.len();
            let written = Span { start: positions.written(at, true), end: positions.written(at, false) };
            let kind = G::kind_name(built.header_kind(at).expect("its kind"));
            match standing(built, (N::shape, |_| true), at, true) {
                Ok(found) => {
                    let mut of = Found::new();
                    for &Stands { site, part, span } in &found.parts {
                        of.entry((site, part)).or_default().push(Span { start: moved(span.start), end: moved(span.end) });
                    }
                    let writes = Span { start: moved(found.written.start), end: moved(found.written.end) };
                    if of != expected || writes != written {
                        differing.push(format!("{kind} at {}: found {writes:?} {of:?}, stood {written:?} {expected:?}, in {source:?}", at.0));
                    }
                }
                Err(refused) => differing.push(format!("{kind} at {}: {refused}, stood {written:?} {expected:?}, in {source:?}", at.0)),
            }
        }
    }
    (records, parts, differing)
}

/// `source` with each comment of a kind that has one line spelled as every
/// other of its form is, so a comment's text no longer tells it from the ones
/// beside it.
fn alike<G: RecordGrammar + Copy, N: HydrateNode + RecordCells>(grammar: G, options: fn() -> ResolvedOptions, source: &str) -> Option<String> {
    let mut engine = Engine::new(grammar, options()).expect("an engine");
    let (read, root) = engine.parse_records::<N>(source).ok().as_ref().and_then(semmetree_parity_tests::rooted)?;
    let built = engine.built();
    let positions = Positions::<N> { source, arena: built, read, node: std::marker::PhantomData };
    let mut comments = Vec::new();
    for at in semmetree_parity_tests::records_under(built, root, N::shape) {
        for row in positions.rows(at).cells().filter(|row| row.0 != 0) {
            for entry in ListCell::of_word(row, built).expect("a row").cells(built).expect("its entries") {
                let Cell::Child { at, .. } = Cell::decode(entry, built).expect("an entry") else { continue };
                let span = stood(built, read, at);
                let text = &source[span.range()];
                let spelled = if text.starts_with("/*") && text.ends_with("*/") { "/*x*/" } else if text.starts_with("//") { "//x" } else if text.starts_with('#') { "#x" } else if text.starts_with(';') { ";x" } else { continue };
                comments.push((span, format!("{spelled}{}", if text.ends_with('\n') { "\n" } else { "" })));
            }
        }
    }
    comments.sort_by_key(|(span, _)| span.start);
    let mut spelled = String::new();
    let mut from = 0;
    for (span, text) in comments {
        if span.start as usize >= from {
            spelled.push_str(&source[from..span.start as usize]);
            spelled.push_str(&text);
            from = span.end as usize;
        }
    }
    (from > 0).then(|| spelled + &source[from..])
}

fn check<G: RecordGrammar + Copy, N: HydrateNode + RecordCells>(name: &str, grammar: G, options: fn() -> ResolvedOptions, more: &[&str]) {
    let mut sources = if ["go", "csharp", "java"].contains(&name) { fixture_sources(name) } else { edge_and_malformed_sources(name) };
    sources.extend(more.iter().map(|source| (*source).to_owned()));
    let same: Vec<String> = sources.iter().filter_map(|source| alike::<G, N>(grammar, options, source)).collect();
    for (of, sources) in [("as written", &sources), ("with every comment spelled alike", &same)] {
        let (records, parts, differing) = compared::<G, N>(grammar, options, sources);
        println!("{name}, {of}: {} sources, {records} records, {parts} parts, {} differ", sources.len(), differing.len());
        assert!(records > 0 || sources.is_empty(), "{name}: no record compared");
        assert!(differing.is_empty(), "{name}, {of}: {} records differ of {records}:\n  {}", differing.len(), differing.iter().take(6).map(|line| line.chars().take(900).collect::<String>()).collect::<Vec<_>>().join("\n  "));
    }
}

const RUST: &[&str] = &[
    "/*x*/ pub /*x*/ fn /*x*/ f /*x*/ ( /*x*/ a /*x*/ : /*x*/ u8 /*x*/ , /*x*/ ) /*x*/ { /*x*/ ; /*x*/ } /*x*/\n",
    "/*x*/ pub(/*x*/ crate /*x*/) /*x*/ struct /*x*/ A /*x*/ ; /*x*/\n",
    "fn f() { /*x*/ return /*x*/ ; /*x*/ () /*x*/ ; /*x*/ [/*x*/ 1 /*x*/ , /*x*/ 2 /*x*/] /*x*/ }\n",
    "/*x*/ ; /*x*/ ; /*x*/\n",
    "// c",
];

#[test]
fn a_rust_side_stands_where_its_read_met_it() {
    check::<_, semmetree_rust::render::AnyNode>("rust", semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults, RUST);
}

#[test]
fn a_typescript_side_stands_where_its_read_met_it() {
    check::<_, semmetree_typescript::render::AnyNode>("typescript", semmetree_typescript::TypeScriptGrammar, semmetree_typescript::render::options::defaults, &["/*x*/ export /*x*/ default /*x*/ class /*x*/ { /*x*/ static /*x*/ a /*x*/ ; /*x*/ } /*x*/\n"]);
}

#[test]
fn a_python_side_stands_where_its_read_met_it() {
    check::<_, semmetree_python::render::AnyNode>("python", semmetree_python::PythonGrammar, semmetree_python::render::options::defaults, &["x = rb\"a\" bf\"b\" # x\n# x\ny = f\"{bf'c'}\" # x\n"]);
}

#[test]
fn a_regex_side_stands_where_its_read_met_it() {
    check::<_, semmetree_regex::render::AnyNode>("regex", semmetree_regex::RegexGrammar, semmetree_regex::render::options::defaults, &[]);
}

#[test]
fn a_scm_side_stands_where_its_read_met_it() {
    check::<_, semmetree_scm::render::AnyNode>("scm", semmetree_scm::ScmGrammar, semmetree_scm::render::options::defaults, &[]);
}

#[test]
fn a_go_side_stands_where_its_read_met_it() {
    check::<_, semmetree_go::render::AnyNode>("go", semmetree_go::GoGrammar, semmetree_go::render::options::defaults, &[]);
}

#[test]
fn a_csharp_side_stands_where_its_read_met_it() {
    check::<_, semmetree_csharp::render::AnyNode>("csharp", semmetree_csharp::CsharpGrammar, semmetree_csharp::render::options::defaults, &["for ( /*x*/; /*x*/; /*x*/ a, /*x*/ b /*x*/) { }\n", "#line  1   // c\nclass C { /*x*/ public /*x*/ static /*x*/ int /*x*/ a /*x*/ ; }\n"]);
}

#[test]
fn a_java_side_stands_where_its_read_met_it() {
    check::<_, semmetree_java::render::AnyNode>("java", semmetree_java::JavaGrammar, semmetree_java::render::options::defaults, &["/*x*/ public /*x*/ class /*x*/ A /*x*/ { /*x*/ static /*x*/ int /*x*/ a /*x*/ ; /*x*/ }\n"]);
}
