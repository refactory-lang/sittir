//! What the readers that walk a read's records answer, recorded before any
//! row they read goes: edge levels, depth moves, list delimiters and
//! separators, line starts, placed sides, query results as (kind, span)
//! sequences with their units, and each node's field and named flag, on
//! every fixture of every grammar, malformed sources included.
//!
//! Each answer is read through the reader's own API and written as text
//! naming kinds and fields, never words, so it survives a change of the
//! records' representation. Each source's answers are committed as one digest
//! per reader (`navigation_parity.tsv`); a reader that answers otherwise names
//! its source and prints its answer. `NAVIGATION_PARITY_DUMP=<dir>` writes
//! every answer as text, so two commits' answers can be diffed.
//! `NAVIGATION_PARITY_RECORD=1` rewrites the committed digests, which only a
//! change of the fixtures or of what a reader is meant to answer may do.
//!
//! Each node's field is its parent cell's slot's, and its named flag follows
//! from the slot and its kind; a node for which they do not is listed in
//! `navigation_parity.exceptions.txt`, a fact the cells cannot state. A slot
//! whose row the run does not hold is listed as a lost lookup, never skipped,
//! and each line names its source and its place in that source's walk, so a
//! second occurrence of one mismatch is a line of its own. The audit also
//! records how many holders it visited in each source, so a change that
//! stops it reaching a holder changes the answer instead of passing quietly.
//! The placed reader also records each node's stored sides as the run-walking
//! reader returns them, so a comment lost between the read and the store
//! changes it.
#![cfg(feature = "arena")]

use sittir_core::arena::side::{RunEntry, SideRecord};
use sittir_core::arena::site::CellSite;
use sittir_core::arena::{header_of, Address, ArenaRead, Cell, CellWord, HydrateNode, ListCell, RecordCells, RecordGrammar};
use sittir_core::engine::{Backing, Descendant, Engine, EngineGrammar, Records};
use sittir_core::nodes::{Kid, Nodes, Step, Visit};
use sittir_core::options::{ResolvedOptions, Side};
use sittir_core::read::SideEntry;
use sittir_core::trivia_table::TriviaSide;
use sittir_core::render::SourceTable as _;
use sittir_core::slot::NodeIdOrCoordinate;
use sittir_core::tree_sitter::Language;
use sittir_core::types::{KindId, NodeIndex};
use sittir_parity_tests::edge_sources;
use std::collections::BTreeMap;
use std::fmt::Write as _;
use std::path::PathBuf;

const READERS: [&str; 8] = ["nodes", "edges", "depth", "lists", "lines", "placed", "queries", "node-facts"];

fn digest(text: &str) -> u64 {
    text.bytes().fold(0xcbf2_9ce4_8422_2325_u64, |hash, byte| (hash ^ u64::from(byte)).wrapping_mul(0x0100_0000_01b3))
}

fn expected_path(file: &str) -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests").join(file)
}

fn malformed_sources(name: &str) -> &'static [&'static str] {
    match name {
        "python" => &["def f(:\n    if a\n        return 1\n  x = 2\n", "class C:\npass\n", "x = (1,\n    2\ny = [\n", "if a:\n        b\n    c\n", "def f():\r\n    return (1,\r\n"],
        "rust" => &["fn f() { let x = ; }\nstruct S { a: }\nimpl", "use a::{b,;\n", "fn f(a: u8, ,) -> {}\n", "fn f() {\r\n    let x = (1,\r\n"],
        "typescript" => &["class C { m( { }\n", "let = ;\nfunction (", "x = {a: ,}\n", "type T = { a: string, , b: };\n", "if (a) {\r\n  b(\r\n"],
        "regex" => &["(a|", "[a-", "a{,2}}", "(?<n"],
        "scm" => &["(a (b)", "(a field:\n", "@@ ", "[(a) (b)\n"],
        _ => &[],
    }
}

fn sources_of(name: &str) -> Vec<String> {
    let mut sources = edge_sources(name);
    sources.extend(malformed_sources(name).iter().map(|source| (*source).to_owned()));
    let mut seen = std::collections::HashSet::new();
    sources.retain(|source| seen.insert(source.clone()));
    sources
}

fn kind_text<G: EngineGrammar>(kind: KindId) -> String {
    G::kind_name(kind).to_owned()
}

fn field_text(language: &Language, field: Option<sittir_core::types::FieldId>) -> String {
    field.and_then(|field| sittir_core::read::field_name(language, field)).unwrap_or("-").to_owned()
}

fn span_text(start: u32, end: u32) -> String {
    format!("{start}..{end}")
}

fn kid_text<G: EngineGrammar>(language: &Language, kid: &Kid, stamped: KindId) -> String {
    let display = if stamped == kid.grammar { String::new() } else { format!("/{}", kind_text::<G>(stamped)) };
    format!("{}{display} {} field={} named={} extra={}", kind_text::<G>(kid.grammar), span_text(kid.start, kid.end), field_text(language, kid.field), kid.named, kid.extra)
}

type Answers = BTreeMap<&'static str, String>;

fn refused(answers: &mut Answers, why: &str) {
    for reader in READERS {
        answers.insert(reader, format!("refused: {why}\n"));
    }
}

fn answers_of<G: RecordGrammar + Copy, N: HydrateNode + RecordCells>(name: &str, grammar: G, options: fn() -> ResolvedOptions, language: &Language, source: &str) -> (Answers, Vec<String>) {
    let mut answers = Answers::new();
    let mut exceptions = Vec::new();
    let mut engine = Engine::new(grammar, options()).expect("an engine");
    let (parsed, placed) = match engine.parse_placed::<N>(source) {
        Ok(read) => read,
        Err(why) => {
            refused(&mut answers, &why);
            return (answers, exceptions);
        }
    };
    let Some(root) = parsed.root else {
        refused(&mut answers, "no root record");
        return (answers, exceptions);
    };
    let built = engine.written().built();
    let records = match Records::over(&engine, &built, root) {
        Ok(records) => records,
        Err(why) => {
            refused(&mut answers, &format!("{why:?}"));
            return (answers, exceptions);
        }
    };
    let ctx = records.read_ctx();
    let seating = records.seating();
    let mut nodes = records.nodes();

    let mut walked: Vec<(usize, Kid)> = Vec::new();
    let mut depth = 0_usize;
    Nodes::walk(&mut nodes, NodeIndex::ROOT, &mut |step, kid| {
        match step {
            Step::Meet => {
                walked.push((depth, *kid));
                depth += 1;
            }
            Step::Leave => depth -= 1,
        }
        Visit::Enter
    });

    let id_of = |index: NodeIndex| records.node_names().and_then(|names| names.name(index));
    let (mut text_nodes, mut edges, mut depths, mut lists, mut lines, mut queries) = (String::new(), String::new(), String::new(), String::new(), String::new(), String::new());
    for &(level, kid) in &walked {
        let stamped = ctx.stamped_kind(kid.grammar, kid.display);
        let (missing, holds_error) = (nodes.missing(kid.index), nodes.holds_error(kid.index));
        let _ = writeln!(text_nodes, "{}{} count={} missing={missing} error={holds_error} unit={}", "  ".repeat(level), kid_text::<G>(language, &kid, stamped), kid.count, nodes.is_unit(kid.index));
        let at = format!("{}{}", "  ".repeat(level), kind_text::<G>(stamped));
        if let Some(id) = id_of(kid.index) {
            let place = NodeIdOrCoordinate::of(id);
            for side in [Side::Before, Side::After] {
                let mut levels = Vec::new();
                seating.for_each_edge_level(place, side, &mut |one| levels.push(format!("{}{}{}", kind_text::<G>(one.stamp), if one.grammar == one.stamp && one.display == one.stamp { String::new() } else { format!("[grammar={} display={}]", kind_text::<G>(one.grammar), kind_text::<G>(one.display)) }, if one.field.is_some() { format!("@{}", field_text(language, one.field)) } else { String::new() })));
                let _ = writeln!(edges, "{at} {} {side:?}: {}", span_text(kid.start, kid.end), levels.join(" > "));
            }
            let _ = writeln!(edges, "{at} spelled end {:?}", seating.spelled_end_kind(place).map(kind_text::<G>));
            let _ = writeln!(depths, "{at} {}", seating.depth_move(place));
            let _ = writeln!(lines, "{at} {:?}", seating.line_starts_inside_tokens(place));
        }
        let layouts: Vec<String> = records
            .slot_layouts(kid.index)
            .iter()
            .map(|layout| format!("{}[before={:?} after={:?} separator={:?}]", layout.slot, layout.before.map(kind_text::<G>), layout.after.map(kind_text::<G>), layout.separator.map(kind_text::<G>)))
            .collect();
        let _ = writeln!(lists, "{at} separator={:?} delimiter={:?} layouts={}", records.slot_separator(kid.index).map(kind_text::<G>), grammar.delimiter(&mut nodes, &kid), layouts.join(" "));
        for levels in [Some(1), None].into_iter().filter(|levels| levels.is_some() || kid.index == NodeIndex::ROOT) {
            let found = records.descendants_under(&mut nodes, kid.index, &[], None, None, u32::MAX, levels);
            let found: Vec<String> = match found {
                Ok((found, _)) => found
                    .into_iter()
                    .map(|item| match item {
                        Descendant::Node(one) => format!("{} {}", kind_text::<G>(ctx.stamped_kind(one.grammar, one.display)), span_text(one.start, one.end)),
                        Descendant::Unit(kind) => format!("{} unit", kind_text::<G>(kind)),
                    })
                    .collect(),
                Err(why) => vec![format!("refused: {why}")],
            };
            let _ = writeln!(queries, "{at} depth={levels:?}: {}", found.join(", "));
        }
    }
    answers.insert("nodes", text_nodes);
    answers.insert("edges", edges);
    answers.insert("depth", depths);
    answers.insert("lists", lists);
    answers.insert("lines", lines);
    answers.insert("queries", queries);

    let mut sites: BTreeMap<String, String> = BTreeMap::new();
    let mut placed_text = String::new();
    {
        let runs = match records.nodes() {
            sittir_core::nodes::Navigation::Runs(runs) => runs,
            sittir_core::nodes::Navigation::Tree(_) => unreachable!("records are navigated by their runs"),
        };
        for &(_, kid) in &walked {
            if let Some(site) = runs.site(kid.index) {
                sites.insert(format!("{site:?}"), format!("{} {}", kind_text::<G>(ctx.stamped_kind(kid.grammar, kid.display)), if nodes.is_unit(kid.index) { "unit".to_owned() } else { span_text(kid.start, kid.end) }));
            }
        }
    }
    for one in &placed {
        let holder = sites.get(&format!("{:?}", one.site)).cloned().unwrap_or_else(|| "no node".to_owned());
        let _ = writeln!(placed_text, "{holder} {:?} {} {}", one.side, kind_text::<G>(one.kind), span_text(one.span.start, one.span.end));
    }
    for &(level, kid) in &walked {
        for side in [TriviaSide::Leading, TriviaSide::Trailing, TriviaSide::Inner] {
            let entries: Vec<String> = records
                .side_entries(kid.index, side, false)
                .iter()
                .map(|entry| match entry {
                    SideEntry::Source { kind, span, .. } => format!("source {} {}", kind_text::<G>(*kind), span_text(span.start, span.end)),
                    SideEntry::Layout(_) => "layout".to_owned(),
                    SideEntry::Written(_) => "written".to_owned(),
                })
                .collect();
            if !entries.is_empty() {
                let _ = writeln!(placed_text, "{}{} {side:?} held: {}", "  ".repeat(level), kind_text::<G>(ctx.stamped_kind(kid.grammar, kid.display)), entries.join(", "));
            }
        }
    }
    answers.insert("placed", placed_text);

    let (found, holders) = field_and_named_exceptions::<G, N>(name, language, &*built, root, &walked, &records);
    exceptions.extend(found);
    answers.insert("node-facts", format!("holders visited: {holders}\n{}", exceptions.join("\n")));
    (answers, exceptions)
}

fn side_of(arena: &dyn ArenaRead, at: Address) -> SideRecord {
    SideRecord::read(arena, Address(arena.words(at, 2).expect("a header")[1])).expect("a side record")
}

fn records_under(arena: &dyn ArenaRead, root: Address) -> Vec<Address> {
    let mut records = Vec::new();
    let mut pending = vec![root];
    while let Some(at) = pending.pop() {
        records.push(at);
        pending.extend(side_of(arena, at).run.iter().filter_map(|entry| if let RunEntry::Record { at } = *entry { Some(at) } else { None }));
    }
    records
}

/// Each child a record's cells name, with the slot's field and whether the
/// slot shows the child's kind as named, beside the facts the run holds for
/// that child.
fn field_and_named_exceptions<G: RecordGrammar + Copy, N: HydrateNode + RecordCells>(name: &str, language: &Language, arena: &dyn ArenaRead, root: Address, _walked: &[(usize, Kid)], _records: &Records<'_, G>) -> (Vec<String>, usize) {
    let bits = G::KIND_BITS;
    let named = G::named_kind;
    let mut found = Vec::new();
    let mut visited = 0;
    for holder in records_under(arena, root) {
        let kind = header_of(arena.words(holder, 1).expect("a header")[0], bits).0;
        let shape = N::shape(kind).unwrap_or_else(|| panic!("{name}: the record at {holder:?} names {kind:?}, a kind with no record shape"));
        visited += 1;
        let words = arena.words(holder, shape.words).expect("a record");
        let side = side_of(arena, holder);
        let mut at_word = 0;
        let rows: Vec<(u32, RunEntry)> = side
            .run
            .iter()
            .map(|entry| {
                let here = at_word;
                at_word += entry.words();
                (here, *entry)
            })
            .collect();
        for cell in shape.cells {
            let held = &words[cell.word as usize..(cell.word + cell.width) as usize];
            let values: Vec<&[u32]> = match cell.run {
                None => vec![held],
                Some(_) if held[0] == 0 => Vec::new(),
                Some(width) => ListCell::of_word(CellWord(held[0]), arena).expect("a list").items(arena, width).expect("its items").collect(),
            };
            for (item, value) in (0..).zip(values) {
                let site = CellSite { word: cell.word, item };
                let facts = match Cell::decode(CellWord(value[0]), arena, bits).expect("a cell") {
                    Cell::Child { at, .. } => side_of(arena, at).node,
                    held @ (Cell::Leaf { .. } | Cell::Unit { .. }) if side.at_site != Some(site) => {
                        let looked = rows.iter().find_map(|(_, entry)| match entry {
                            RunEntry::Row { facts, site: Some(described), .. } if *described == site => Some(*facts),
                            _ => None,
                        });
                        if looked.is_none() && matches!(held, Cell::Leaf { .. }) {
                            found.push(format!("{name}: a {}: its slot {} holds a leaf at item {item} and the run holds no row for its site (a lost lookup)", kind_text::<G>(KindId(kind.0)), cell.key));
                        }
                        looked
                    }
                    _ => None,
                };
                let Some(facts) = facts else { continue };
                let stamped = facts.stamped_kind();
                let expected_named = named(stamped) || (cell.listed)(stamped, named);
                if facts.field != cell.field || facts.named != expected_named {
                    found.push(format!(
                        "{name}: {} in a {}: the node says field={} named={}, its slot {} says field={} named={}",
                        kind_text::<G>(stamped),
                        kind_text::<G>(KindId(kind.0)),
                        field_text(language, facts.field),
                        facts.named,
                        cell.key,
                        field_text(language, cell.field),
                        expected_named
                    ));
                }
            }
        }
    }
    (found, visited)
}

struct Grammar {
    name: &'static str,
    language: Language,
    answer: fn(&str, &Language, &str) -> (Answers, Vec<String>),
}

fn grammars() -> Vec<Grammar> {
    fn rust(name: &str, language: &Language, source: &str) -> (Answers, Vec<String>) {
        answers_of::<_, sittir_rust::render::AnyNode>(name, sittir_rust::RustGrammar, sittir_rust::render::options::defaults, language, source)
    }
    fn typescript(name: &str, language: &Language, source: &str) -> (Answers, Vec<String>) {
        answers_of::<_, sittir_typescript::render::AnyNode>(name, sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults, language, source)
    }
    fn python(name: &str, language: &Language, source: &str) -> (Answers, Vec<String>) {
        answers_of::<_, sittir_python::render::AnyNode>(name, sittir_python::PythonGrammar, sittir_python::render::options::defaults, language, source)
    }
    fn regex(name: &str, language: &Language, source: &str) -> (Answers, Vec<String>) {
        answers_of::<_, sittir_regex::render::AnyNode>(name, sittir_regex::RegexGrammar, sittir_regex::render::options::defaults, language, source)
    }
    fn scm(name: &str, language: &Language, source: &str) -> (Answers, Vec<String>) {
        answers_of::<_, sittir_scm::render::AnyNode>(name, sittir_scm::ScmGrammar, sittir_scm::render::options::defaults, language, source)
    }
    vec![
        Grammar { name: "python", language: sittir_python::language(), answer: python },
        Grammar { name: "regex", language: sittir_regex::language(), answer: regex },
        Grammar { name: "rust", language: sittir_rust::language(), answer: rust },
        Grammar { name: "scm", language: sittir_scm::language(), answer: scm },
        Grammar { name: "typescript", language: sittir_typescript::language(), answer: typescript },
    ]
}

/// One line for each source (its text's digest, and the digest of all its
/// readers' answers), and one for each grammar's reader (the digest of that
/// reader's answers over its sources), so a change names its reader and its
/// source.
fn recorded() -> (String, Vec<String>, BTreeMap<String, String>) {
    let (mut sources, mut readers, mut exceptions, mut texts) = (String::new(), String::new(), Vec::new(), BTreeMap::new());
    let dump = std::env::var_os("NAVIGATION_PARITY_DUMP").map(PathBuf::from);
    for grammar in grammars() {
        let mut rolled = [0_u64; READERS.len()];
        for source in sources_of(grammar.name) {
            let (answers, found) = (grammar.answer)(grammar.name, &grammar.language, &source);
            let key = digest(&source);
            exceptions.extend(found.into_iter().enumerate().map(|(occurrence, line)| format!("{} {key:016x} #{occurrence}: {line}", grammar.name)));
            texts.insert(format!("{}\t{key:016x}", grammar.name), format!("{source:?}"));
            let mut all = String::new();
            for (at, reader) in READERS.iter().enumerate() {
                let answer = &answers[reader];
                let _ = write!(all, "{:016x}", digest(answer));
                rolled[at] = digest(&format!("{:016x}{key:016x}{:016x}", rolled[at], digest(answer)));
                if let Some(dir) = &dump {
                    std::fs::create_dir_all(dir).expect("a dump directory");
                    std::fs::write(dir.join(format!("{}-{key:016x}-{reader}.txt", grammar.name)), format!("{source:?}\n{answer}")).expect("a dump file");
                }
            }
            let _ = writeln!(sources, "{}\t{key:016x}\t{:016x}", grammar.name, digest(&all));
        }
        for (at, reader) in READERS.iter().enumerate() {
            let _ = writeln!(readers, "{}\t{reader}\t{:016x}", grammar.name, rolled[at]);
        }
    }
    (format!("{readers}{sources}"), exceptions, texts)
}

/// A digest table by key. A line that is not grammar, reader or source, and a
/// 16-digit digest, and a key held twice, are refused: either would let a
/// wrong digest sit beside the right one.
fn by_key(text: &str) -> Result<BTreeMap<String, String>, String> {
    let mut table = BTreeMap::new();
    for line in text.lines() {
        let parts: Vec<&str> = line.split('\t').collect();
        let [grammar, what, digest] = parts[..] else { return Err(format!("not three fields: {line:?}")) };
        if digest.len() != 16 || !digest.bytes().all(|byte| byte.is_ascii_hexdigit()) {
            return Err(format!("not a 16-digit digest: {line:?}"));
        }
        if table.insert(format!("{grammar}\t{what}"), digest.to_owned()).is_some() {
            return Err(format!("a key held twice: {grammar}\t{what}"));
        }
    }
    Ok(table)
}

#[test]
fn the_edge_record_names_the_grammar_and_display_kinds_where_an_alias_parts_them() {
    for grammar in grammars().into_iter().filter(|grammar| ["python", "rust", "typescript"].contains(&grammar.name)) {
        let parted = sources_of(grammar.name).iter().filter(|source| (grammar.answer)(grammar.name, &grammar.language, source).0["edges"].contains("[grammar=")).count();
        assert!(parted > 0, "{}: no fixture has an edge level whose grammar or display kind differs from its stamped kind, so the edge record cannot show a reader returning the stamped kind in all three", grammar.name);
    }
}

#[test]
fn a_digest_table_refuses_a_duplicate_key_and_a_malformed_line() {
    assert!(by_key("rust\tnodes\t0123456789abcdef\nrust\tedges\t0123456789abcdef\n").is_ok());
    assert!(by_key("rust\tnodes\t0123456789abcdef\nrust\tnodes\tfedcba9876543210\n").is_err_and(|why| why.contains("held twice")));
    assert!(by_key("rust\tnodes\t0123\n").is_err());
    assert!(by_key("rust\t0123456789abcdef\n").is_err());
}

#[test]
fn the_readers_answer_on_every_fixture_as_recorded() {
    let (lines, exceptions, texts) = recorded();
    let exceptions = exceptions.iter().fold(String::new(), |mut out, line| {
        out.push_str(line);
        out.push('\n');
        out
    });
    if std::env::var_os("NAVIGATION_PARITY_RECORD").is_some() {
        std::fs::write(expected_path("navigation_parity.tsv"), &lines).expect("the digests");
        std::fs::write(expected_path("navigation_parity.exceptions.txt"), &exceptions).expect("the exceptions");
        return;
    }
    let held = std::fs::read_to_string(expected_path("navigation_parity.tsv")).expect("the committed digests");
    let (held_by, now_by) = (by_key(&held).expect("the committed digests"), by_key(&lines).expect("the digests read now"));
    let mut differ = Vec::new();
    for (at, now) in &now_by {
        let about = texts.get(at).map_or_else(|| at.clone(), |source| format!("{at} {}", source.chars().take(70).collect::<String>()));
        match held_by.get(at) {
            Some(before) if before == now => {}
            Some(_) => differ.push(format!("answers otherwise: {about}")),
            None => differ.push(format!("no recorded answer: {about}")),
        }
    }
    differ.extend(held_by.keys().filter(|at| !now_by.contains_key(*at)).map(|at| format!("recorded, not read now: {at}")));
    differ.sort_by_key(|line| line.split('\t').nth(1).is_none_or(|second| second.len() == 16 && second.bytes().all(|byte| byte.is_ascii_hexdigit())));
    assert!(differ.is_empty(), "{} digests differ from the record (a line naming a reader names the grammar's reader; one naming a digest names the source; NAVIGATION_PARITY_DUMP=<dir> writes the answers as text):\n  {}", differ.len(), differ.iter().take(40).cloned().collect::<Vec<_>>().join("\n  "));
    let held_exceptions = std::fs::read_to_string(expected_path("navigation_parity.exceptions.txt")).expect("the committed exceptions");
    assert_eq!(exceptions, held_exceptions, "the nodes whose field or named flag their slot does not state");
}
