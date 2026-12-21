//! A parsed record's children in document order come from its cells, in its
//! render body's order, and from its run, which keeps the children no cell
//! names and the rows: so its run names no child one of its cells names, on
//! every fixture of every grammar, malformed sources included, and on Java's
//! creations (`JAVA_CREATIONS`). What the
//! navigation readers answer over the children is `navigation_parity`'s.
#![cfg(feature = "arena")]

use sittir_core::arena::side::{RunEntry, SideRecord};
use sittir_core::arena::{header_of, slots_into, text_span, Address, ArenaError, ArenaRead, Cell, HydrateNode, NodeSite, ReadShape, RecordCells, RecordGrammar, RecordSink, SlotNode, WriteCell};
use sittir_core::engine::{Backing as _, Engine, EngineGrammar as _, Records};
use sittir_core::nodes::{Kid, Nodes as _};
use sittir_core::options::ResolvedOptions;
use sittir_core::read::ReadNode;
use sittir_core::slot::{ChangedEdges, NodeCoordinate};
use sittir_core::trivia_store::Place;
use sittir_core::types::{FieldId, KindId, NodeIndex};
use sittir_parity_tests::{cell_children, edge_and_malformed_sources, parsed, plain_read, records_under, rendered_text, JAVA_CREATIONS};

/// Each run entry, on each of `sources` read by the grammar `name`, that
/// names a child one of its holder's cells names.
fn runs_naming_cell_children<G: RecordGrammar + Copy, N: HydrateNode + RecordCells, S: AsRef<str>>(name: &str, grammar: G, options: fn() -> ResolvedOptions, sources: &[S]) -> Vec<String> {
    let mut found = Vec::new();
    for source in sources {
        let source = source.as_ref();
        let mut engine = Engine::new(grammar, options()).expect("an engine");
        let (parsed, _) = engine.parse_placed::<N>(source).expect("a read");
        let Some(root) = parsed.root else { continue };
        let built = engine.written().built();
        let arena: &dyn ArenaRead = &*built;
        for holder in records_under(arena, root, N::shape) {
            let named = cell_children(arena, holder, N::shape);
            let side = SideRecord::read(arena, Address(arena.words(holder, 2).expect("a header")[1])).expect("a side record");
            for entry in &side.run {
                if let RunEntry::Record { at } = *entry {
                    if named.contains(&at) {
                        let kind = header_of(arena.words(holder, 1).expect("a header")[0]).0;
                        found.push(format!("{name}: a record of {kind:?} names the child at {at:?} in its run and a cell, in {:?}", source.chars().take(60).collect::<String>()));
                    }
                }
            }
        }
    }
    found
}

#[test]
fn a_record_s_run_names_no_child_its_cells_name() {
    let mut found = runs_naming_cell_children::<_, sittir_rust::render::AnyNode, _>("rust", sittir_rust::RustGrammar, sittir_rust::render::options::defaults, &edge_and_malformed_sources("rust"));
    found.extend(runs_naming_cell_children::<_, sittir_typescript::render::AnyNode, _>("typescript", sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults, &edge_and_malformed_sources("typescript")));
    found.extend(runs_naming_cell_children::<_, sittir_python::render::AnyNode, _>("python", sittir_python::PythonGrammar, sittir_python::render::options::defaults, &edge_and_malformed_sources("python")));
    found.extend(runs_naming_cell_children::<_, sittir_regex::render::AnyNode, _>("regex", sittir_regex::RegexGrammar, sittir_regex::render::options::defaults, &edge_and_malformed_sources("regex")));
    found.extend(runs_naming_cell_children::<_, sittir_scm::render::AnyNode, _>("scm", sittir_scm::ScmGrammar, sittir_scm::render::options::defaults, &edge_and_malformed_sources("scm")));
    found.extend(runs_naming_cell_children::<_, sittir_java::render::AnyNode, _>("java", sittir_java::JavaGrammar, sittir_java::render::options::defaults, &JAVA_CREATIONS));
    assert!(found.is_empty(), "{} run entries name a child a cell names; the first: {}", found.len(), found.first().map_or("", String::as_str));
}

/// The tokens of `text`: each run of word characters whole, and each other
/// character that is not white space on its own, so two words written as
/// one differ from the two.
fn tokens(text: &str) -> Vec<&str> {
    let mut found = Vec::new();
    let mut word: Option<usize> = None;
    for (at, character) in text.char_indices() {
        let in_word = character.is_alphanumeric() || character == '_' || character == '$';
        match (word, in_word) {
            (None, true) => word = Some(at),
            (Some(start), false) => {
                found.push(&text[start..at]);
                word = None;
            }
            _ => {}
        }
        if !in_word && !character.is_whitespace() {
            found.push(&text[at..at + character.len_utf8()]);
        }
    }
    if let Some(start) = word {
        found.push(&text[start..]);
    }
    found
}

/// Where the parsed record at `at` starts in its source.
fn start_of(arena: &dyn ArenaRead, at: Address) -> u32 {
    let side = SideRecord::read(arena, Address(arena.words(at, 2).expect("a header")[1])).expect("a side record");
    side.at.and_then(text_span).expect("a parsed record's span").start
}

/// A Java creation's cells name its children in the order the source writes
/// them, so with no tree left its template writes them in that order: the
/// constructor type arguments, then the annotations in list order, then the
/// type, the arguments and any class body.
#[test]
fn tokens_keep_two_words_written_as_one_apart_from_the_two() {
    assert_eq!(tokens("new <B> @C @E D()"), ["new", "<", "B", ">", "@", "C", "@", "E", "D", "(", ")"]);
    assert_ne!(tokens("new <B> @C @ED()"), tokens("new <B> @C @E D()"));
}

#[test]
fn a_java_creation_s_cells_name_its_children_in_source_order_and_its_template_writes_them_so() {
    use sittir_java::render::AnyNode;
    for source in JAVA_CREATIONS {
        let mut engine = Engine::new(sittir_java::JavaGrammar, sittir_java::render::options::defaults()).expect("an engine");
        let options = engine.options().clone();
        let root = engine.parse_records::<AnyNode>(source).expect("a read").root.expect("a root");
        let built = engine.written().built();
        let arena: &dyn ArenaRead = &*built;
        for holder in records_under(arena, root, AnyNode::shape) {
            let starts: Vec<u32> = cell_children(arena, holder, AnyNode::shape).into_iter().map(|child| start_of(arena, child)).collect();
            assert!(starts.is_sorted(), "a record of {} names children starting at {starts:?} in its cells, in {source:?}", sittir_java::JavaGrammar::kind_name(header_of(arena.words(holder, 1).expect("a header")[0]).0));
        }
        let written = engine.render_at(&built, root, ChangedEdges::default(), &options, true, |_| Ok(())).map(rendered_text).expect("a render from templates");
        assert_eq!(tokens(&written), tokens(source), "the template writes {written:?}");
    }
}

/// A child as a walk answers it: its kind's name, its field and whether it
/// is named.
fn child_text<G: RecordGrammar>(kind: KindId, field: Option<FieldId>, named: bool) -> String {
    format!("{} {field:?} {}", G::kind_name(kind), if named { "named" } else { "anonymous" })
}

/// The slot walk's children of the record at `at`.
fn slot_children(arena: &dyn ArenaRead, shape: ReadShape, at: Address) -> Vec<SlotNode> {
    let mut children = Vec::new();
    slots_into(arena, shape, at, &mut |node| {
        children.push(node);
        Ok(true)
    })
    .expect("a slot walk");
    children
}

/// Each record, on each of `sources` read by the grammar `name`, whose run
/// is empty and whose children the run-walking reader (`Nodes::kids`)
/// answers otherwise than the slot walk (`slots_into`) does, and how many
/// such records were compared. A child record that keeps the parser's facts
/// on its side record is named as the parser said by the one and as its
/// slot says by the other (`navigation_parity.exceptions.txt`), so its
/// named flag is not compared; how many such children there were is the
/// third answer.
fn slot_walk_against_run_walk<G: RecordGrammar + Copy, N: HydrateNode + RecordCells, S: AsRef<str>>(name: &str, grammar: G, options: fn() -> ResolvedOptions, sources: &[S]) -> (Vec<String>, usize, usize) {
    let (mut found, mut compared, mut parser_named) = (Vec::new(), 0, 0);
    for source in sources {
        let source = source.as_ref();
        let mut engine = Engine::new(grammar, options()).expect("an engine");
        let Some(root) = engine.parse_records::<N>(source).ok().and_then(|read| read.root) else { continue };
        let built = engine.written().built();
        let arena: &dyn ArenaRead = &*built;
        let over = Records::over(&engine, &built, root).expect("a tree over the records");
        let mut nodes = over.nodes();
        let mut pending = vec![NodeIndex::ROOT];
        while let Some(index) = pending.pop() {
            let kids: Vec<Kid> = nodes.kids(index).iter().copied().collect();
            pending.extend(kids.iter().map(|kid| kid.index));
            let Some(holder) = over.place(index).and_then(Place::as_record) else { continue };
            let side = SideRecord::read(arena, Address(arena.words(holder, 2).expect("a header")[1])).expect("a side record");
            if !side.run.is_empty() {
                continue;
            }
            compared += 1;
            let slot_nodes = slot_children(arena, G::read_shape(), holder);
            let keeps_parser_facts = |node: &SlotNode| match node.site {
                NodeSite::Record(child) => SideRecord::read(arena, Address(arena.words(child, 2).expect("a header")[1])).expect("a side record").node.is_some(),
                _ => false,
            };
            let mut run_walk = Vec::new();
            let mut slot_walk = Vec::new();
            for (at, node) in slot_nodes.iter().enumerate() {
                let named = if keeps_parser_facts(node) {
                    parser_named += 1;
                    kids.get(at).map_or(node.named, |kid| kid.named)
                } else {
                    node.named
                };
                slot_walk.push(child_text::<G>(node.kind, node.field, named));
            }
            run_walk.extend(kids.iter().map(|kid| child_text::<G>(kid.display, kid.field, kid.named)));
            if run_walk != slot_walk {
                let kind = header_of(arena.words(holder, 1).expect("a header")[0]).0;
                found.push(format!("{name}: a record of {} has children {run_walk:?} by its run and {slot_walk:?} by its slots, in {:?}", G::kind_name(kind), source.chars().take(60).collect::<String>()));
            }
        }
    }
    (found, compared, parser_named)
}

#[test]
fn a_record_with_an_empty_run_has_the_children_its_slots_hold() {
    let mut found = Vec::new();
    let mut compared = Vec::new();
    for (name, (more, count, parser_named)) in [
        ("rust", slot_walk_against_run_walk::<_, sittir_rust::render::AnyNode, _>("rust", sittir_rust::RustGrammar, sittir_rust::render::options::defaults, &edge_and_malformed_sources("rust"))),
        ("typescript", slot_walk_against_run_walk::<_, sittir_typescript::render::AnyNode, _>("typescript", sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults, &edge_and_malformed_sources("typescript"))),
        ("python", slot_walk_against_run_walk::<_, sittir_python::render::AnyNode, _>("python", sittir_python::PythonGrammar, sittir_python::render::options::defaults, &edge_and_malformed_sources("python"))),
        ("regex", slot_walk_against_run_walk::<_, sittir_regex::render::AnyNode, _>("regex", sittir_regex::RegexGrammar, sittir_regex::render::options::defaults, &edge_and_malformed_sources("regex"))),
        ("scm", slot_walk_against_run_walk::<_, sittir_scm::render::AnyNode, _>("scm", sittir_scm::ScmGrammar, sittir_scm::render::options::defaults, &edge_and_malformed_sources("scm"))),
        ("java", slot_walk_against_run_walk::<_, sittir_java::render::AnyNode, _>("java", sittir_java::JavaGrammar, sittir_java::render::options::defaults, &JAVA_CREATIONS)),
    ] {
        found.extend(more);
        compared.push((name, count, parser_named));
    }
    println!("records compared and children named by the parser, by grammar: {compared:?}");
    assert!(compared.iter().all(|&(_, count, _)| count > 0), "records compared: {compared:?}");
    assert!(found.is_empty(), "{} records walk otherwise by their slots, of {compared:?}:\n  {}", found.len(), found.iter().take(20).cloned().collect::<Vec<_>>().join("\n  "));
}

/// The slot walk from the record at `at` down, a line per node, indented by
/// its depth: where it is kept, then its kind, field and whether it is
/// named. Where a record's children are kept, and every address, is left
/// out, so a read and a build can be compared.
fn walk_down<G: RecordGrammar>(arena: &dyn ArenaRead, shape: ReadShape, at: Address, depth: usize, lines: &mut Vec<String>) {
    for node in slot_children(arena, shape, at) {
        let (kept, under) = match node.site {
            NodeSite::Record(child) => ("record".to_string(), Some(child)),
            NodeSite::Leaf(site) => (format!("leaf {}:{}", site.word, site.item.0), None),
            NodeSite::Unit(site) => (format!("unit {}:{}", site.word, site.item.0), None),
            NodeSite::Flag { word, bit, .. } => (format!("flag {word}.{bit}"), None),
            NodeSite::Count { word, item, .. } => (format!("count {word}#{item}"), None),
            NodeSite::Row { .. } => panic!("the slot walk names a row"),
        };
        lines.push(format!("{}{kept} {}", "  ".repeat(depth), child_text::<G>(node.kind, node.field, node.named)));
        if let Some(child) = under {
            walk_down::<G>(arena, shape, child, depth + 1, lines);
        }
    }
}

/// `source` read by `grammar` into records, and the same value built from
/// its typed read with no parser left, each walked by its slots from its
/// root (`walk_down`).
fn read_and_built_walks<G: RecordGrammar + Copy, N: ReadNode + HydrateNode + RecordCells + WriteCell<G::Trivia>>(grammar: G, options: fn() -> ResolvedOptions, source: &str) -> (Vec<String>, Vec<String>) {
    let node: N = {
        let tree = parsed(grammar, options(), source);
        plain_read(&tree).expect("a typed read")
    };
    let mut engine = Engine::new(grammar, options()).expect("an engine");
    let read = engine.parse_records::<N>(source).expect("a read").root.expect("a root");
    let store = engine.written().clone();
    let built_root = {
        let mut built = engine.written().built_mut();
        let mut link = |_: &NodeCoordinate| Err(ArenaError::Unwritable("a child with no record"));
        let word = node.write_cell(&mut RecordSink::built(&mut built, &store, &mut link)).expect("a built record");
        match Cell::decode(word, &*built) {
            Ok(Cell::Child { at, .. }) => at,
            other => panic!("a built root: {other:?}"),
        }
    };
    let built = engine.written().built();
    let (mut read_walk, mut built_walk) = (Vec::new(), Vec::new());
    walk_down::<G>(&*built, G::read_shape(), read, 0, &mut read_walk);
    walk_down::<G>(&*built, G::read_shape(), built_root, 0, &mut built_walk);
    (read_walk, built_walk)
}

/// A keyword the parser aliases to an identifier is read into the slot a
/// build of the same value fills, at the kind that build gives it, and the
/// slot walk finds it there with no row: Python's `match`, TypeScript's
/// `type` in expression position and Rust's `union!`, beside a list whose
/// items are written around comments.
#[test]
fn an_aliased_keyword_walks_by_its_slots_as_its_build_does() {
    let cases = [
        ("python", read_and_built_walks::<_, sittir_python::render::AnyNode>(sittir_python::PythonGrammar, sittir_python::render::options::defaults, "match = 1\nprint(match)\n")),
        ("typescript", read_and_built_walks::<_, sittir_typescript::render::AnyNode>(sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults, "f(type);\n")),
        ("rust", read_and_built_walks::<_, sittir_rust::render::AnyNode>(sittir_rust::RustGrammar, sittir_rust::render::options::defaults, "fn f() { union!(a); }\n")),
        ("rust list", read_and_built_walks::<_, sittir_rust::render::AnyNode>(sittir_rust::RustGrammar, sittir_rust::render::options::defaults, "fn f() { g(/* a */ x, y /* b */, z); }\n")),
    ];
    for (name, (read_walk, built_walk)) in cases {
        assert!(read_walk.iter().any(|line| line.contains("leaf") && line.contains("identifier")), "{name}: the read holds an identifier leaf:\n{}", read_walk.join("\n"));
        assert_eq!(read_walk, built_walk, "{name}: the read walks otherwise than its build");
    }
}

/// Each of `sources` read by the grammar `name` with no parse error whose
/// read walks otherwise by its slots than its build (`read_and_built_walks`),
/// with the first line the two differ at, and how many were compared.
fn reads_against_builds<G: RecordGrammar + Copy, N: ReadNode + HydrateNode + RecordCells + WriteCell<G::Trivia>, S: AsRef<str>>(name: &str, grammar: G, options: fn() -> ResolvedOptions, sources: &[S]) -> (Vec<String>, usize) {
    let (mut found, mut compared) = (Vec::new(), 0);
    for source in sources {
        let source = source.as_ref();
        if parsed(grammar, options(), source).tree().root_node().has_error() {
            continue;
        }
        compared += 1;
        let (read_walk, built_walk) = read_and_built_walks::<G, N>(grammar, options, source);
        if let Some(at) = (0..read_walk.len().max(built_walk.len())).find(|&at| read_walk.get(at) != built_walk.get(at)) {
            found.push(format!("{name}: line {at} reads {:?} and builds {:?}, in {:?}", read_walk.get(at), built_walk.get(at), source.chars().take(60).collect::<String>()));
        }
    }
    (found, compared)
}

#[test]
fn a_read_fills_each_slot_as_its_build_does() {
    let mut found = Vec::new();
    let mut compared = Vec::new();
    for (name, (more, count)) in [
        ("rust", reads_against_builds::<_, sittir_rust::render::AnyNode, _>("rust", sittir_rust::RustGrammar, sittir_rust::render::options::defaults, &edge_and_malformed_sources("rust"))),
        ("typescript", reads_against_builds::<_, sittir_typescript::render::AnyNode, _>("typescript", sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults, &edge_and_malformed_sources("typescript"))),
        ("python", reads_against_builds::<_, sittir_python::render::AnyNode, _>("python", sittir_python::PythonGrammar, sittir_python::render::options::defaults, &edge_and_malformed_sources("python"))),
        ("regex", reads_against_builds::<_, sittir_regex::render::AnyNode, _>("regex", sittir_regex::RegexGrammar, sittir_regex::render::options::defaults, &edge_and_malformed_sources("regex"))),
        ("scm", reads_against_builds::<_, sittir_scm::render::AnyNode, _>("scm", sittir_scm::ScmGrammar, sittir_scm::render::options::defaults, &edge_and_malformed_sources("scm"))),
        ("java", reads_against_builds::<_, sittir_java::render::AnyNode, _>("java", sittir_java::JavaGrammar, sittir_java::render::options::defaults, &JAVA_CREATIONS)),
    ] {
        found.extend(more);
        compared.push((name, count));
    }
    println!("sources compared by grammar: {compared:?}");
    assert!(found.is_empty(), "{} reads fill their slots otherwise than their builds, of {compared:?}:\n  {}", found.len(), found.iter().take(30).cloned().collect::<Vec<_>>().join("\n  "));
}
