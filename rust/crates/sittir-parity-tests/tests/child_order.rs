//! A parsed record's children in document order come from its cells, in its
//! render body's order, and from its run, which keeps the children no cell
//! names and the rows: so its run names no child one of its cells names, on
//! every fixture of every grammar, malformed sources included, and on Java's
//! creations (`JAVA_CREATIONS`). What the
//! navigation readers answer over the children is `navigation_parity`'s.
//!
//! The slot walk (`slots_into`) gives a record with an empty run the
//! children and siblings the run-walking reader gives it, and a record with
//! a run the children its run lists beside extras, `ERROR`s and their
//! children and `MISSING` tokens; a cursor over the slot walk pages through
//! a tree's descendants as the run walk's descendant cursor does; each slot
//! answers a query as `slot_into` reads it; an absent slot and an empty list
//! hold nothing and are available; and a read fills each slot as its build
//! does.
#![cfg(feature = "arena")]

use sittir_core::arena::side::{RunEntry, SideRecord};
use sittir_core::arena::site::CellSite;
use sittir_core::arena::{header_of, slot_into, slots_into, text_span, Address, ArenaError, ArenaRead, BodySlot, Cell, HydrateNode, NodeSite, ReadShape, RecordCells, RecordGrammar, RecordSink, SlotNode, WriteCell};
use sittir_core::engine::{Backing as _, Descendant, Engine, EngineGrammar as _, ParsedTree, Records};
use sittir_core::query::Plan;
use sittir_core::nodes::{Kid, Nodes as _};
use sittir_core::options::{KindFlags, ResolvedOptions};
use sittir_core::read::{ReadNode, Router};
use sittir_core::slot::{ChangedEdges, NodeCoordinate};
use sittir_core::trivia_store::Place;
use sittir_core::types::{narrow, ChildPosition, FieldId, KindId, NodeIndex};
use sittir_parity_tests::{cell_children, edge_and_malformed_sources, fixture_sources, parsed, plain_read, read_kids, records_under, rendered_text, JAVA_CREATIONS};
use std::collections::{BTreeMap, BTreeSet, HashMap};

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

/// A child as a cursor answers it: its kind's name and its field.
fn cursor_text<G: RecordGrammar>(kind: KindId, field: Option<FieldId>) -> String {
    format!("{} {field:?}", G::kind_name(kind))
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
/// third answer. Where the children agree, each sibling the reader's cursors
/// give (`Nodes::next`, `Nodes::previous`) that is not the slot walk's child
/// at that place is listed too, and how many sibling answers were compared
/// is the fourth answer.
fn slot_walk_against_run_walk<G: RecordGrammar + Copy, N: HydrateNode + RecordCells, S: AsRef<str>>(name: &str, grammar: G, options: fn() -> ResolvedOptions, sources: &[S]) -> (Vec<String>, usize, usize, usize) {
    let (mut found, mut compared, mut parser_named, mut cursors_compared) = (Vec::new(), 0, 0, 0);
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
            let kind = G::kind_name(header_of(arena.words(holder, 1).expect("a header")[0]).0);
            if run_walk != slot_walk {
                found.push(format!("{name}: a record of {kind} has children {run_walk:?} by its run and {slot_walk:?} by its slots, in {:?}", source.chars().take(60).collect::<String>()));
                continue;
            }
            let by_slots = |at: Option<usize>| at.and_then(|at| slot_nodes.get(at)).map(|node| cursor_text::<G>(node.kind, node.field));
            let by_run = |kid: Option<Kid>| kid.map(|kid| cursor_text::<G>(kid.display, kid.field));
            for (at, kid) in kids.iter().enumerate() {
                for (cursor, run, slots) in [("next", by_run(nodes.next(kid.index)), by_slots(Some(at + 1))), ("previous", by_run(nodes.previous(kid.index)), by_slots(at.checked_sub(1)))] {
                    cursors_compared += 1;
                    if run != slots {
                        found.push(format!("{name}: a record of {kind} answers {cursor} from child {at} with {run:?} by its run and {slots:?} by its slots, in {:?}", source.chars().take(60).collect::<String>()));
                    }
                }
            }
        }
    }
    (found, compared, parser_named, cursors_compared)
}

#[test]
fn a_record_with_an_empty_run_has_the_children_and_siblings_its_slots_hold() {
    let mut found = Vec::new();
    let mut compared = Vec::new();
    for (name, (more, count, parser_named, cursors)) in [
        ("rust", slot_walk_against_run_walk::<_, sittir_rust::render::AnyNode, _>("rust", sittir_rust::RustGrammar, sittir_rust::render::options::defaults, &edge_and_malformed_sources("rust"))),
        ("typescript", slot_walk_against_run_walk::<_, sittir_typescript::render::AnyNode, _>("typescript", sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults, &edge_and_malformed_sources("typescript"))),
        ("python", slot_walk_against_run_walk::<_, sittir_python::render::AnyNode, _>("python", sittir_python::PythonGrammar, sittir_python::render::options::defaults, &edge_and_malformed_sources("python"))),
        ("regex", slot_walk_against_run_walk::<_, sittir_regex::render::AnyNode, _>("regex", sittir_regex::RegexGrammar, sittir_regex::render::options::defaults, &edge_and_malformed_sources("regex"))),
        ("scm", slot_walk_against_run_walk::<_, sittir_scm::render::AnyNode, _>("scm", sittir_scm::ScmGrammar, sittir_scm::render::options::defaults, &edge_and_malformed_sources("scm"))),
        ("java", slot_walk_against_run_walk::<_, sittir_java::render::AnyNode, _>("java", sittir_java::JavaGrammar, sittir_java::render::options::defaults, &JAVA_CREATIONS)),
    ] {
        found.extend(more);
        compared.push((name, count, parser_named, cursors));
    }
    println!("records compared, children named by the parser and sibling answers compared, by grammar: {compared:?}");
    assert!(compared.iter().all(|&(_, count, _, siblings)| count > 0 && siblings > 0), "records compared: {compared:?}");
    assert!(found.is_empty(), "{} records walk otherwise by their slots, of {compared:?}:\n  {}", found.len(), found.iter().take(20).cloned().collect::<Vec<_>>().join("\n  "));
}

/// The slot walk's descendants of the record at `root` in pre-order after
/// the path `resume`, as a paged cursor over the walk lists them: at most
/// `limit` that `listed` takes, entering each record child `enters` takes,
/// with the path of the last when the page filled. A path holds each level's
/// position among its holder's slot nodes, as a `ChildPosition` holds it
/// among the run walk's children.
fn slot_descendants(arena: &dyn ArenaRead, shape: ReadShape, root: Address, enters: &dyn Fn(&SlotNode) -> bool, listed: &dyn Fn(&SlotNode) -> bool, resume: Option<&[ChildPosition]>, limit: usize) -> (Vec<SlotNode>, Option<Vec<ChildPosition>>) {
    let below = |node: Option<&SlotNode>| match node.map(|node| (node.site, enters(node))) {
        None => slot_children(arena, shape, root),
        Some((NodeSite::Record(child), true)) => slot_children(arena, shape, child),
        Some(_) => Vec::new(),
    };
    let mut levels: Vec<(Vec<SlotNode>, usize)> = Vec::new();
    for &at in resume.unwrap_or_default() {
        let kids = below(levels.last().map(|(kids, at)| &kids[*at]));
        levels.push((kids, at.0 as usize));
    }
    let mut items = Vec::new();
    loop {
        let under = below(levels.last().map(|(kids, at)| &kids[*at]));
        let node = if let Some(&first) = under.first() {
            levels.push((under, 0));
            first
        } else {
            let mut next = None;
            while let Some((kids, at)) = levels.last_mut() {
                if let Some(&one) = kids.get(*at + 1) {
                    *at += 1;
                    next = Some(one);
                    break;
                }
                levels.pop();
            }
            let Some(next) = next else { return (items, None) };
            next
        };
        if listed(&node) {
            items.push(node);
            if items.len() >= limit {
                return (items, Some(levels.iter().map(|&(_, at)| ChildPosition(narrow(at))).collect()));
            }
        }
    }
}

/// A descendant as a page lists it: its kind's name, and whether it is a
/// unit.
fn descendant_text<G: RecordGrammar>(kind: KindId, unit: bool) -> String {
    format!("{}{}", G::kind_name(kind), if unit { " unit" } else { "" })
}

/// Where two lists first differ, and what each holds there.
fn first_difference(one: &[String], other: &[String]) -> Option<(usize, Option<String>, Option<String>)> {
    (0..one.len().max(other.len())).find(|&at| one.get(at) != other.get(at)).map(|at| (at, one.get(at).cloned(), other.get(at).cloned()))
}

/// Each of `sources` read by the grammar `name` whose records all keep an
/// empty run, and whose root's descendants the run walk's descendant cursor
/// (`Backing::descendants_under`) lists otherwise than the slot walk's
/// cursor (`slot_descendants`), whole or a page of one at a time, or whose
/// pages of one resume at other paths. The slot walk's cursor enters what
/// the run walk's enters, every record but one its kind's options make one
/// token (`KindFlags::OWN_TEXT`), and lists each node named, a child that
/// keeps the parser's facts on its side record named as the parser said,
/// and a flag or count as the unit the run walk shows it as. Also how many
/// sources were compared and how many were left out for a run, and the
/// sources in which the switch of the runtime will change what is listed:
/// how many list other descendants when such a child is named as its slot
/// names it, and how many differ only in a unit's kind, the run walk listing
/// a held unit by its kind in the grammar and the slot walk by the kind its
/// slot shows, as its build does.
fn descendants_against_slot_walk<G: RecordGrammar + Copy, N: HydrateNode + RecordCells, S: AsRef<str>>(name: &str, grammar: G, options: fn() -> ResolvedOptions, sources: &[S]) -> (Vec<String>, [usize; 4]) {
    let (mut found, mut compared, mut with_runs, mut named_by_slot, mut unit_kinds) = (Vec::new(), 0, 0, 0, 0);
    for source in sources {
        let source = source.as_ref();
        let quoted = source.chars().take(60).collect::<String>();
        let mut engine = Engine::new(grammar, options()).expect("an engine");
        let Some(root) = engine.parse_records::<N>(source).ok().and_then(|read| read.root) else { continue };
        let built = engine.written().built();
        let arena: &dyn ArenaRead = &*built;
        let side_of = |at: Address| SideRecord::read(arena, Address(arena.words(at, 2).expect("a header")[1])).expect("a side record");
        if records_under(arena, root, N::shape).into_iter().any(|at| !side_of(at).run.is_empty()) {
            with_runs += 1;
            continue;
        }
        compared += 1;
        let over = Records::over(&engine, &built, root).expect("a tree over the records");
        let mut nodes = over.nodes();
        let run_text = |item: &Descendant| match *item {
            Descendant::Node(kid) => descendant_text::<G>(kid.display, false),
            Descendant::Unit(kind) => descendant_text::<G>(kind, true),
        };
        let run_whole: Vec<String> = over.descendants_under(&mut nodes, NodeIndex::ROOT, &[], None, None, u32::MAX, None).expect("a descendant walk").0.iter().map(run_text).collect();
        let (mut run_pages, mut run_paths, mut resume) = (Vec::new(), Vec::new(), None);
        loop {
            let (page, next) = over.descendants_under(&mut nodes, NodeIndex::ROOT, &[], None, resume.as_deref(), 1, None).expect("a page");
            run_pages.extend(page.iter().map(run_text));
            let Some(path) = next else { break };
            run_paths.push(path.clone());
            resume = Some(path);
        }
        let resolved = engine.options();
        let enters = |node: &SlotNode| !resolved.kind_has(node.kind, KindFlags::OWN_TEXT);
        let parser_named = |node: &SlotNode| match node.site {
            NodeSite::Record(child) => side_of(child).node.map_or(node.named, |facts| facts.named),
            _ => node.named,
        };
        let slot_texts = |nodes: Vec<SlotNode>| nodes.iter().map(|node| descendant_text::<G>(node.kind, matches!(node.site, NodeSite::Unit(_) | NodeSite::Flag { .. } | NodeSite::Count { .. }))).collect::<Vec<_>>();
        let slot_whole = slot_texts(slot_descendants(arena, G::read_shape(), root, &enters, &parser_named, None, usize::MAX).0);
        let (mut slot_pages, mut slot_paths, mut resume) = (Vec::new(), Vec::new(), None);
        loop {
            let (page, next) = slot_descendants(arena, G::read_shape(), root, &enters, &parser_named, resume.as_deref(), 1);
            slot_pages.extend(slot_texts(page));
            let Some(path) = next else { break };
            slot_paths.push(path.clone());
            resume = Some(path);
        }
        let mut lists = vec![("the run walk's pages and its whole walk", &run_pages, &run_whole), ("the slot walk's pages and its whole walk", &slot_pages, &slot_whole)];
        if run_whole != slot_whole && run_whole.len() == slot_whole.len() && run_whole.iter().zip(&slot_whole).all(|(run, slot)| run == slot || (run.ends_with(" unit") && slot.ends_with(" unit"))) {
            unit_kinds += 1;
        } else {
            lists.push(("the run walk and the slot walk", &run_whole, &slot_whole));
        }
        for (what, one, other) in lists {
            if let Some((at, one, other)) = first_difference(one, other) {
                found.push(format!("{name}: {what} list descendant {at} as {one:?} and {other:?}, in {quoted:?}"));
            }
        }
        if run_paths != slot_paths {
            found.push(format!("{name}: pages of one resume at {:?} by the run walk and {:?} by the slot walk, in {quoted:?}", run_paths.first(), slot_paths.first()));
        }
        if slot_texts(slot_descendants(arena, G::read_shape(), root, &enters, &|node| node.named, None, usize::MAX).0) != slot_whole {
            named_by_slot += 1;
        }
    }
    (found, [compared, with_runs, named_by_slot, unit_kinds])
}

/// A cursor over the slot walk pages through a tree's named descendants as
/// the run walk's descendant cursor does, resuming at the same paths, on
/// every tree whose records keep no run: every fixture of the eight
/// grammars, malformed sources included where a grammar has them, and
/// Java's creations.
#[test]
fn a_paged_cursor_over_the_slot_walk_lists_the_descendants_the_run_walk_s_lists() {
    let mut java = fixture_sources("java");
    java.extend(JAVA_CREATIONS.iter().map(|source| (*source).to_owned()));
    let mut found = Vec::new();
    let mut compared = Vec::new();
    for (name, (more, counts)) in [
        ("rust", descendants_against_slot_walk::<_, sittir_rust::render::AnyNode, _>("rust", sittir_rust::RustGrammar, sittir_rust::render::options::defaults, &edge_and_malformed_sources("rust"))),
        ("typescript", descendants_against_slot_walk::<_, sittir_typescript::render::AnyNode, _>("typescript", sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults, &edge_and_malformed_sources("typescript"))),
        ("python", descendants_against_slot_walk::<_, sittir_python::render::AnyNode, _>("python", sittir_python::PythonGrammar, sittir_python::render::options::defaults, &edge_and_malformed_sources("python"))),
        ("regex", descendants_against_slot_walk::<_, sittir_regex::render::AnyNode, _>("regex", sittir_regex::RegexGrammar, sittir_regex::render::options::defaults, &edge_and_malformed_sources("regex"))),
        ("scm", descendants_against_slot_walk::<_, sittir_scm::render::AnyNode, _>("scm", sittir_scm::ScmGrammar, sittir_scm::render::options::defaults, &edge_and_malformed_sources("scm"))),
        ("go", descendants_against_slot_walk::<_, sittir_go::render::AnyNode, _>("go", sittir_go::GoGrammar, sittir_go::render::options::defaults, &fixture_sources("go"))),
        ("csharp", descendants_against_slot_walk::<_, sittir_csharp::render::AnyNode, _>("csharp", sittir_csharp::CsharpGrammar, sittir_csharp::render::options::defaults, &fixture_sources("csharp"))),
        ("java", descendants_against_slot_walk::<_, sittir_java::render::AnyNode, _>("java", sittir_java::JavaGrammar, sittir_java::render::options::defaults, &java)),
    ] {
        found.extend(more);
        compared.push((name, counts));
    }
    println!("sources compared, left out for a run, listing otherwise once named by their slots, and differing in a unit's kind, by grammar: {compared:?}");
    assert!(compared.iter().all(|&(_, [count, ..])| count > 0), "sources compared: {compared:?}");
    assert!(found.is_empty(), "{} descendant walks differ, of {compared:?}:\n  {}", found.len(), found.iter().take(30).cloned().collect::<Vec<_>>().join("\n  "));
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
/// slot walk finds it there with no row, as is a list whose items are written
/// around comments (`RUN_WITNESSES`).
#[test]
fn an_aliased_keyword_walks_by_its_slots_as_its_build_does() {
    for (name, source) in RUN_WITNESSES {
        let (read_walk, built_walk) = match name {
            "python" => read_and_built_walks::<_, sittir_python::render::AnyNode>(sittir_python::PythonGrammar, sittir_python::render::options::defaults, source),
            "typescript" => read_and_built_walks::<_, sittir_typescript::render::AnyNode>(sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults, source),
            _ => read_and_built_walks::<_, sittir_rust::render::AnyNode>(sittir_rust::RustGrammar, sittir_rust::render::options::defaults, source),
        };
        assert!(read_walk.iter().any(|line| line.contains("leaf") && line.contains("identifier")), "{source:?}: the read holds an identifier leaf:\n{}", read_walk.join("\n"));
        assert_eq!(read_walk, built_walk, "{source:?}: the read walks otherwise than its build");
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

/// Sources whose parse a row of its run describes: a keyword the parser
/// reads as an identifier (Python's `match`, TypeScript's `type` in
/// expression position, Rust's `union!`), and a list whose items are written
/// around comments, by the grammar that reads each.
const RUN_WITNESSES: [(&str, &str); 4] = [("python", "match = 1\nprint(match)\n"), ("typescript", "f(type);\n"), ("rust", "fn f() { union!(a); }\n"), ("rust", "fn f() { g(/* a */ x, y /* b */, z); }\n")];

/// `sources` and the run witnesses the grammar `name` reads.
fn with_run_witnesses(name: &str, sources: Vec<String>) -> Vec<String> {
    sources.into_iter().chain(RUN_WITNESSES.iter().filter(|(grammar, _)| *grammar == name).map(|(_, source)| (*source).to_owned())).collect()
}

/// The nodes one slot of the record at `at` holds, as `slot_into` reads it.
fn one_slot(arena: &dyn ArenaRead, shape: ReadShape, at: Address, slot: BodySlot) -> Vec<SlotNode> {
    let mut held = Vec::new();
    slot_into(arena, shape, at, slot, &mut |node| {
        held.push(node);
        Ok(true)
    })
    .expect("a slot read");
    held
}

/// A plan over the slot numbered `number` of each of `kinds`: `spec`, a
/// recorded plan's other fields, with that slot.
fn slot_plan(kinds: &[KindId], number: usize, mut spec: serde_json::Value) -> Plan {
    spec["slots"] = kinds.iter().map(|kind| (kind.index().to_string(), serde_json::json!(number))).collect::<serde_json::Map<_, _>>().into();
    Plan::compile(serde_json::from_value(spec).expect("a recorded plan")).expect("a plan")
}

/// Each node `records` lists beside the same node of `tree`, as
/// `same_nodes` matches them, leaving out a node `tree` holds none for.
fn tree_nodes<G: RecordGrammar>(tree: &ParsedTree<G>, records: &Records<'_, G>) -> HashMap<NodeIndex, NodeIndex> {
    let ctx = tree.read_ctx();
    let of_tree = read_kids::<G, _>(tree);
    let mut from = 0;
    read_kids::<G, _>(records)
        .into_iter()
        .filter_map(|kid| {
            let at = if kid.index == NodeIndex::ROOT { Some(0) } else { of_tree[from..].iter().position(|other| (other.grammar, ctx.stamped_kind(other.grammar, other.display), other.start, other.end) == (kid.grammar, kid.display, kid.start, kid.end)).map(|at| from + at) }?;
            from = at + 1;
            Some((kid.index, of_tree[at].index))
        })
        .collect()
}

/// One record's read of one slot: its node, the kind it stamps, the slot as
/// its shape keeps it, the nodes `slot_into` reads there, and for a keyword
/// slot shown as a display kind (`presence = display(…)`), that kind and
/// the token the query sees it as.
struct SlotRead {
    index: NodeIndex,
    kind: KindId,
    slot: String,
    held: Vec<SlotNode>,
    shown: Option<(KindId, KindId)>,
}

/// Each answer a query gives over a slot (`slot_hits`, through
/// `Backing::plan_holds_over` and a filtered `Backing::descendants_under`),
/// on the records and on the object tree read from the same source,
/// otherwise than `slot_into` reads that slot of the node's record, as one
/// line per kind, slot and answer with how many nodes answered so and a
/// source that has one. A slot is read for each record of each of
/// `sources` read by the grammar `name`, by its number in its kind's shape:
/// a count of at least as many nodes as it holds holds and one more does
/// not, each kind it holds is one an `is` finds there, and a filtered walk
/// lists a node of its kind when the slot holds a node, and whenever the
/// filter asks for none. The counts: records read, plan answers compared,
/// walk listings compared, nodes with no record, and nodes of the records
/// the object tree holds none for, token interiors' records, whose captures
/// are left out here while `slot_into` reads none of them, and keywords
/// shown as a display kind, which the query sees as their token, so an `is`
/// tests the token. A slot's first and last node, by a child step anchored
/// there, are asked only of a record or leaf: a child step tests its node's
/// own stamp, which for a unit, flag or count is its grammar kind, not the
/// unit kind its slot stores, so those ends are counted. A number past a
/// kind's slots is not asked: no generated plan names one, and there the
/// query answers a routed kind's slot as available, with nothing in it,
/// where its record shape has no entry. Text predicates (`eq`, `match`) are
/// not asked.
fn slot_answers_against_slot_hits<G: RecordGrammar + Copy, N: HydrateNode + RecordCells, S: AsRef<str>>(name: &str, grammar: G, options: fn() -> ResolvedOptions, sources: &[S]) -> (Vec<String>, [usize; 8]) {
    let mut differing: BTreeMap<String, (usize, String)> = BTreeMap::new();
    let mut counts = [0; 8];
    for source in sources {
        let source = source.as_ref();
        let quoted = source.chars().take(60).collect::<String>();
        let mut engine = Engine::new(grammar, options()).expect("an engine");
        let Some(root) = engine.parse_records::<N>(source).ok().and_then(|read| read.root) else { continue };
        let built = engine.written().built();
        let arena: &dyn ArenaRead = &*built;
        let over = Records::over(&engine, &built, root).expect("a tree over the records");
        let ctx = over.read_ctx();
        let mut rounds: Vec<Vec<SlotRead>> = Vec::new();
        let mut nodes = over.nodes();
        let mut pending = vec![NodeIndex::ROOT];
        while let Some(index) = pending.pop() {
            pending.extend(nodes.kids(index).iter().map(|kid| kid.index));
            let kid = nodes.kid(index);
            let Some(at) = over.place(index).and_then(Place::as_record) else {
                counts[3] += 1;
                continue;
            };
            let Some(shape) = N::shape(arena.header_kind(at).expect("a header")) else { continue };
            if matches!(over.grammar().router(kid.grammar, kid.display), Some(Router::Interior(..))) {
                counts[5] += 1;
                for &slot in shape.slots {
                    if matches!(slot, BodySlot::Cell(_)) && !one_slot(arena, G::read_shape(), at, slot).is_empty() {
                        let entry = differing.entry(format!("{name}: slot_into reads a node in a capture of {}: compare a token interior's slots here too", G::kind_name(arena.header_kind(at).expect("a header")))).or_insert_with(|| (0, quoted.clone()));
                        entry.0 += 1;
                    }
                }
                continue;
            }
            counts[0] += 1;
            let kind = ctx.stamped_kind(kid.grammar, kid.display);
            for (number, &slot) in shape.slots.iter().enumerate() {
                if rounds.len() <= number {
                    rounds.resize_with(number + 1, Vec::new);
                }
                let (described, shown) = match slot {
                    BodySlot::Cell(cell) => (format!("cell {}", shape.cells[usize::from(cell)].key), None),
                    BodySlot::Flag { kind, tokens, .. } => (format!("flag {}", G::kind_name(kind)), tokens.first().filter(|&&token| token != kind).map(|&token| (kind, token))),
                    BodySlot::Count { kind, tokens, .. } => (format!("count {}", G::kind_name(kind)), tokens.first().filter(|&&token| token != kind).map(|&token| (kind, token))),
                    BodySlot::TextFlag { spelling, .. } => (format!("text flag {spelling}"), None),
                };
                rounds[number].push(SlotRead { index, kind, slot: described, held: one_slot(arena, G::read_shape(), at, slot), shown });
            }
        }
        let tree = parsed(grammar, options(), source);
        let in_tree = tree_nodes(&tree, &over);
        counts[4] += rounds.iter().flatten().map(|read| read.index).collect::<BTreeSet<_>>().iter().filter(|index| !in_tree.contains_key(index)).count();
        let mut differ = |line: String| {
            let entry = differing.entry(line).or_insert_with(|| (0, quoted.clone()));
            entry.0 += 1;
        };
        for (number, reads) in rounds.iter().enumerate() {
            let kinds: Vec<KindId> = reads.iter().map(|read| read.kind).collect::<BTreeSet<_>>().into_iter().collect();
            let of = |index: NodeIndex| reads.iter().find(|read| read.index == index).expect("a read");
            let line = |read: &SlotRead, storage: &str, answer: String| {
                let held: Vec<String> = read.held.iter().map(|node| descendant_text::<G>(node.kind, matches!(node.site, NodeSite::Unit(_) | NodeSite::Flag { .. } | NodeSite::Count { .. }))).collect();
                format!("{name} {storage}: {} slot {number} ({}), holding {held:?} by slot_into, {answer}", G::kind_name(read.kind), read.slot)
            };
            let mut checks: Vec<(String, Plan, Vec<NodeIndex>, bool)> = Vec::new();
            let mut by_count: BTreeMap<usize, Vec<NodeIndex>> = BTreeMap::new();
            let mut by_kind: BTreeMap<KindId, Vec<NodeIndex>> = BTreeMap::new();
            for read in reads {
                by_count.entry(read.held.len()).or_default().push(read.index);
                for kind in read.held.iter().map(|node| node.kind).collect::<BTreeSet<_>>() {
                    let seen = match read.shown {
                        Some((display, token)) if display == kind => {
                            counts[6] += 1;
                            token
                        }
                        _ => kind,
                    };
                    by_kind.entry(seen).or_default().push(read.index);
                }
            }
            for (&held, at) in &by_count {
                checks.push((format!("a count of at least {held}"), slot_plan(&kinds, number, serde_json::json!({ "op": "count", "min": held })), at.clone(), true));
                checks.push((format!("a count of at least {}", held + 1), slot_plan(&kinds, number, serde_json::json!({ "op": "count", "min": held + 1 })), at.clone(), false));
            }
            for (&kind, at) in &by_kind {
                checks.push((format!("is {}", G::kind_name(kind)), slot_plan(&kinds, number, serde_json::json!({ "op": "is", "types": [kind.index()] })), at.clone(), true));
            }
            let mut by_end: BTreeMap<(&str, KindId), Vec<NodeIndex>> = BTreeMap::new();
            for read in reads {
                for (anchor, end) in [("first", read.held.first()), ("last", read.held.last())] {
                    match end {
                        Some(node) if matches!(node.site, NodeSite::Record(_) | NodeSite::Leaf(_)) => by_end.entry((anchor, node.kind)).or_default().push(read.index),
                        Some(_) => counts[7] += 1,
                        None => {}
                    }
                }
            }
            for (&(anchor, kind), at) in &by_end {
                let of = serde_json::json!({ "op": "is", "self": true, "types": [kind.index()] });
                checks.push((format!("its {anchor} child is {}", G::kind_name(kind)), slot_plan(&kinds, number, serde_json::json!({ "op": "child", "anchor": anchor, "of": of })), at.clone(), true));
            }
            for (what, plan, at, expected) in &checks {
                let on_tree: Vec<(NodeIndex, NodeIndex)> = at.iter().filter_map(|index| Some((*index, *in_tree.get(index)?))).collect();
                let answers = [
                    ("records", at.clone(), over.plan_holds_over(at, |_, index| Ok(index), plan).expect("plan answers")),
                    ("object", on_tree.iter().map(|&(index, _)| index).collect(), tree.plan_holds_over(&on_tree.iter().map(|&(_, index)| index).collect::<Vec<_>>(), |_, index| Ok(index), plan).expect("plan answers")),
                ];
                for (storage, indices, holds) in answers {
                    for (index, holds) in indices.into_iter().zip(holds) {
                        counts[1] += 1;
                        if holds != *expected {
                            differ(line(of(index), storage, format!("answers {holds} to {what}")));
                        }
                    }
                }
            }
            let slot_held: HashMap<NodeIndex, usize> = reads.iter().map(|read| (read.index, read.held.len())).collect();
            for least in [0, 1] {
                let plan = slot_plan(&kinds, number, serde_json::json!({ "op": "count", "min": least }));
                let listed = |storage: &dyn Fn(Option<&Plan>) -> Vec<NodeIndex>| -> (Vec<NodeIndex>, Vec<NodeIndex>) {
                    let expected = storage(None).into_iter().filter(|index| slot_held.get(index).is_some_and(|&held| held >= least)).collect();
                    let got = storage(Some(&plan)).into_iter().filter(|index| slot_held.contains_key(index)).collect();
                    (expected, got)
                };
                let walk = |plan: Option<&Plan>| -> Vec<NodeIndex> {
                    let mut nodes = over.nodes();
                    over.descendants_under(&mut nodes, NodeIndex::ROOT, &kinds, plan, None, u32::MAX, None).expect("a walk").0.into_iter().filter_map(|item| if let Descendant::Node(kid) = item { Some(kid.index) } else { None }).collect()
                };
                let from_tree: HashMap<NodeIndex, NodeIndex> = in_tree.iter().map(|(&records, &tree)| (tree, records)).collect();
                let tree_walk = |plan: Option<&Plan>| -> Vec<NodeIndex> {
                    let mut nodes = tree.nodes();
                    tree.descendants_under(&mut nodes, NodeIndex::ROOT, &kinds, plan, None, u32::MAX, None).expect("a walk").0.into_iter().filter_map(|item| if let Descendant::Node(kid) = item { from_tree.get(&kid.index).copied() } else { None }).collect()
                };
                for (storage, (expected, got)) in [("records", listed(&walk)), ("object", listed(&tree_walk))] {
                    counts[2] += 1;
                    for index in expected.iter().filter(|index| !got.contains(index)) {
                        differ(line(of(*index), storage, format!("is left out of a walk filtered by a count of at least {least}")));
                    }
                    for index in got.iter().filter(|index| !expected.contains(index)) {
                        differ(line(of(*index), storage, format!("is listed by a walk filtered by a count of at least {least}")));
                    }
                }
            }
        }
    }
    (differing.into_iter().map(|(line, (count, source))| format!("{line}: {count}, as in {source:?}")).collect(), counts)
}

/// Each slot answers a query (`slot_hits`) as `slot_into` reads it, by its
/// number in its kind's record shape, on the records and on the object tree,
/// a token interior's captures aside: every fixture of the eight grammars,
/// malformed sources included where a grammar has them, Java's creations
/// and the run witnesses (`RUN_WITNESSES`).
#[test]
fn a_query_answers_each_slot_as_slot_into_reads_it() {
    let mut java = fixture_sources("java");
    java.extend(JAVA_CREATIONS.iter().map(|source| (*source).to_owned()));
    let mut found = Vec::new();
    let mut compared = Vec::new();
    for (name, (more, counts)) in [
        ("rust", slot_answers_against_slot_hits::<_, sittir_rust::render::AnyNode, _>("rust", sittir_rust::RustGrammar, sittir_rust::render::options::defaults, &with_run_witnesses("rust", edge_and_malformed_sources("rust")))),
        ("typescript", slot_answers_against_slot_hits::<_, sittir_typescript::render::AnyNode, _>("typescript", sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults, &with_run_witnesses("typescript", edge_and_malformed_sources("typescript")))),
        ("python", slot_answers_against_slot_hits::<_, sittir_python::render::AnyNode, _>("python", sittir_python::PythonGrammar, sittir_python::render::options::defaults, &with_run_witnesses("python", edge_and_malformed_sources("python")))),
        ("regex", slot_answers_against_slot_hits::<_, sittir_regex::render::AnyNode, _>("regex", sittir_regex::RegexGrammar, sittir_regex::render::options::defaults, &edge_and_malformed_sources("regex"))),
        ("scm", slot_answers_against_slot_hits::<_, sittir_scm::render::AnyNode, _>("scm", sittir_scm::ScmGrammar, sittir_scm::render::options::defaults, &edge_and_malformed_sources("scm"))),
        ("go", slot_answers_against_slot_hits::<_, sittir_go::render::AnyNode, _>("go", sittir_go::GoGrammar, sittir_go::render::options::defaults, &fixture_sources("go"))),
        ("csharp", slot_answers_against_slot_hits::<_, sittir_csharp::render::AnyNode, _>("csharp", sittir_csharp::CsharpGrammar, sittir_csharp::render::options::defaults, &fixture_sources("csharp"))),
        ("java", slot_answers_against_slot_hits::<_, sittir_java::render::AnyNode, _>("java", sittir_java::JavaGrammar, sittir_java::render::options::defaults, &java)),
    ] {
        found.extend(more);
        compared.push((name, counts));
    }
    println!("records read, plan answers compared, walk listings compared, nodes with no record, records the object tree holds none for, interior records left out, keywords shown as a display kind and slot ends that are a unit, flag or count, by grammar: {compared:?}");
    assert!(compared.iter().all(|&(_, [records, answers, walks, ..])| records > 0 && answers > 0 && walks > 0), "compared: {compared:?}");
    assert!(found.is_empty(), "{} kinds of slot answer differ, of {compared:?}:\n  {}", found.len(), found.join("\n  "));
}

/// What the records with a run, on each of `sources` read by the grammar
/// `name`, list by their run (`Nodes::kids`, the run walk through
/// `listed_into` and `list_cell`) beside what their slots hold
/// (`slots_into`). Each child the slot walk gives is found among the run
/// walk's in the same order: a record or leaf by the index the run walk
/// gives its site (`Records::index_at`), a leaf or unit a row of the run
/// describes by that row's index, and another unit, flag or count by its
/// place among the run walk's units; each pair's kind, field and named flag
/// is compared. A child the run walk alone lists is set aside as what the
/// run holds it as: an extra, an `ERROR`, a child of an `ERROR` or a
/// `MISSING` token. The first map is the findings: a child the run walk does
/// not list where the slot walk does, another child only the run walk
/// lists, and a pair whose facts differ but for the parser's facts a row or
/// a record keeps (`SideRecord::node`). The second counts what was compared
/// and set aside, and those pairs, the facts that change once the run is
/// gone. Each line has how many answered so and a source that has one.
fn run_walk_against_slot_walk<G: RecordGrammar + Copy, N: HydrateNode + RecordCells, S: AsRef<str>>(name: &str, grammar: G, options: fn() -> ResolvedOptions, sources: &[S]) -> [BTreeMap<String, (usize, String)>; 2] {
    let mut answers: [BTreeMap<String, (usize, String)>; 2] = [BTreeMap::new(), BTreeMap::new()];
    for source in sources {
        let source = source.as_ref();
        let quoted = source.chars().take(60).collect::<String>();
        let mut answer = |finding: bool, line: String| answers[usize::from(!finding)].entry(line).or_insert_with(|| (0, quoted.clone())).0 += 1;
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
            if side.run.is_empty() {
                continue;
            }
            let holder_kind = G::kind_name(arena.header_kind(holder).expect("a header"));
            answer(false, format!("{name}: records with a run"));
            let mut row_of = HashMap::new();
            let mut word = 0;
            for entry in &side.run {
                if let RunEntry::Row { site: Some(site), .. } = *entry {
                    row_of.insert(site, word);
                }
                word += entry.words();
            }
            let set_aside = |nodes: &mut sittir_core::nodes::Navigation, kid: &Kid| -> (bool, String) {
                let what = if kid.extra {
                    "an extra"
                } else if G::kind_name(kid.grammar) == "ERROR" {
                    "an ERROR"
                } else if holder_kind == "ERROR" {
                    "a child of an ERROR"
                } else if nodes.missing(kid.index) {
                    "a MISSING token"
                } else {
                    return (true, format!("{name}: the run walk alone lists {} in {holder_kind}", G::kind_name(kid.grammar)));
                };
                (false, format!("{name}: the run walk alone lists {what}"))
            };
            let mut kid_at = 0;
            for node in slot_children(arena, G::read_shape(), holder) {
                let unit = matches!(node.site, NodeSite::Unit(_) | NodeSite::Flag { .. } | NodeSite::Count { .. });
                let by_row = match node.site {
                    NodeSite::Leaf(site) | NodeSite::Unit(site) => row_of.get(&CellSite { word: site.word, item: site.item.0 }).and_then(|&word| over.index_at(NodeSite::Row { holder, word })),
                    _ => None,
                };
                let wanted = if unit { None } else { over.index_at(node.site) };
                let found = kids[kid_at..].iter().position(|kid| match (wanted, by_row) {
                    (_, Some(row)) if kid.index == row => true,
                    (Some(index), _) => kid.index == index,
                    (None, None) => unit && nodes.is_unit(kid.index),
                    (None, Some(_)) => false,
                });
                let Some(found) = found else {
                    answer(true, format!("{name}: the run walk does not list a {} child of {holder_kind} after the children before it", G::kind_name(node.kind)));
                    continue;
                };
                for kid in &kids[kid_at..kid_at + found] {
                    let (finding, line) = set_aside(&mut nodes, kid);
                    answer(finding, line);
                }
                let kid = kids[kid_at + found];
                kid_at += found + 1;
                let keeps_facts = by_row == Some(kid.index)
                    || match node.site {
                        NodeSite::Record(child) => SideRecord::read(arena, Address(arena.words(child, 2).expect("a header")[1])).expect("a side record").node.is_some(),
                        _ => false,
                    };
                let how = if by_row == Some(kid.index) { "a leaf or unit a row describes" } else if keeps_facts { "a record keeping the parser's facts" } else { "a child" };
                answer(false, format!("{name}: both walks list {how}"));
                let (run, slot) = (child_text::<G>(kid.display, kid.field, kid.named), child_text::<G>(node.kind, node.field, node.named));
                if run != slot {
                    answer(!keeps_facts, format!("{name}: {how} is {run} by the run walk and {slot} by its slot"));
                }
            }
            for kid in &kids[kid_at..] {
                let (finding, line) = set_aside(&mut nodes, kid);
                answer(finding, line);
            }
        }
    }
    answers
}

/// A record with a run lists, by its run, the children its slots hold, in
/// the same order and with the same kind, field and named flag but for the
/// parser's facts a row or record keeps, beside only extras, `ERROR`s and
/// their children and `MISSING` tokens: on every fixture of the eight
/// grammars, malformed sources included where a grammar has them, Java's
/// creations, and the run witnesses (`RUN_WITNESSES`): each keyword read as
/// an identifier is a leaf a row describes, and the list's comments are its
/// run's extras.
#[test]
fn a_record_with_a_run_lists_the_children_its_slots_hold() {
    let mut java = fixture_sources("java");
    java.extend(JAVA_CREATIONS.iter().map(|source| (*source).to_owned()));
    let mut found = BTreeMap::new();
    let mut counted = BTreeMap::new();
    let mut witnessed = BTreeMap::new();
    for [more, counts] in [
        run_walk_against_slot_walk::<_, sittir_rust::render::AnyNode, _>("rust", sittir_rust::RustGrammar, sittir_rust::render::options::defaults, &edge_and_malformed_sources("rust")),
        run_walk_against_slot_walk::<_, sittir_typescript::render::AnyNode, _>("typescript", sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults, &edge_and_malformed_sources("typescript")),
        run_walk_against_slot_walk::<_, sittir_python::render::AnyNode, _>("python", sittir_python::PythonGrammar, sittir_python::render::options::defaults, &edge_and_malformed_sources("python")),
        run_walk_against_slot_walk::<_, sittir_regex::render::AnyNode, _>("regex", sittir_regex::RegexGrammar, sittir_regex::render::options::defaults, &edge_and_malformed_sources("regex")),
        run_walk_against_slot_walk::<_, sittir_scm::render::AnyNode, _>("scm", sittir_scm::ScmGrammar, sittir_scm::render::options::defaults, &edge_and_malformed_sources("scm")),
        run_walk_against_slot_walk::<_, sittir_go::render::AnyNode, _>("go", sittir_go::GoGrammar, sittir_go::render::options::defaults, &fixture_sources("go")),
        run_walk_against_slot_walk::<_, sittir_csharp::render::AnyNode, _>("csharp", sittir_csharp::CsharpGrammar, sittir_csharp::render::options::defaults, &fixture_sources("csharp")),
        run_walk_against_slot_walk::<_, sittir_java::render::AnyNode, _>("java", sittir_java::JavaGrammar, sittir_java::render::options::defaults, &java),
    ] {
        found.extend(more);
        counted.extend(counts);
    }
    for (name, source) in RUN_WITNESSES {
        let [more, counts] = match name {
            "python" => run_walk_against_slot_walk::<_, sittir_python::render::AnyNode, _>(name, sittir_python::PythonGrammar, sittir_python::render::options::defaults, &[source]),
            "typescript" => run_walk_against_slot_walk::<_, sittir_typescript::render::AnyNode, _>(name, sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults, &[source]),
            _ => run_walk_against_slot_walk::<_, sittir_rust::render::AnyNode, _>(name, sittir_rust::RustGrammar, sittir_rust::render::options::defaults, &[source]),
        };
        found.extend(more);
        witnessed.insert(source, counts.into_keys().collect::<Vec<_>>());
    }
    for (line, (count, source)) in &counted {
        println!("{count}\t{line}\t{source:?}");
    }
    for (source, lines) in &witnessed {
        println!("{source:?}: {lines:?}");
        assert!(lines.iter().any(|line| line.ends_with("records with a run")), "{source:?}: a record with a run: {lines:?}");
    }
    for (_, source) in &RUN_WITNESSES[..3] {
        assert!(witnessed[source].iter().any(|line| line.ends_with("both walks list a leaf or unit a row describes")), "{source:?}: a leaf a row describes: {:?}", witnessed[source]);
    }
    assert!(witnessed[RUN_WITNESSES[3].1].iter().any(|line| line.ends_with("the run walk alone lists an extra")), "the list's comments are its run's extras");
    assert!(found.is_empty(), "{} kinds of child the run walk lists otherwise than the slots hold:\n  {}", found.len(), found.iter().map(|(line, (count, source))| format!("{line}: {count}, as in {source:?}")).collect::<Vec<_>>().join("\n  "));
}

/// An absent optional slot and an empty list are each held as nothing and
/// answered as available: in Rust's `fn f() {}` the block's `label` cell
/// decodes to `Cell::Absent` and its `statements` list cell is word 0, no
/// run; `slot_into` visits nothing in either, the record shape has both by
/// number and none past its slots, and a query over either slot finds a
/// count of at least 0 and nothing present, on the records and on the
/// object tree.
#[test]
fn an_absent_slot_and_an_empty_list_hold_nothing_and_are_available() {
    type G = sittir_rust::RustGrammar;
    type N = sittir_rust::render::AnyNode;
    let source = "fn f() {}\n";
    let options = sittir_rust::render::options::defaults;
    let mut engine = Engine::new(sittir_rust::RustGrammar, options()).expect("an engine");
    let root = engine.parse_records::<N>(source).expect("a read").root.expect("a root");
    let built = engine.written().built();
    let arena: &dyn ArenaRead = &*built;
    let over = Records::over(&engine, &built, root).expect("a tree over the records");
    let ctx = over.read_ctx();
    let mut nodes = over.nodes();
    let (mut pending, mut block) = (vec![NodeIndex::ROOT], None);
    while let Some(index) = pending.pop() {
        pending.extend(nodes.kids(index).iter().map(|kid| kid.index));
        let kid = nodes.kid(index);
        if G::kind_name(ctx.stamped_kind(kid.grammar, kid.display)) == "block" {
            block = Some((index, ctx.stamped_kind(kid.grammar, kid.display), over.place(index).and_then(Place::as_record).expect("a block's record")));
        }
    }
    let (index, kind, at) = block.expect("a block");
    let shape = N::shape(arena.header_kind(at).expect("a header")).expect("a block's shape");
    let words = arena.words(at, shape.words).expect("the block's words");
    let cell_of = |number: usize| match shape.slots[number] {
        BodySlot::Cell(cell) => shape.cells[usize::from(cell)],
        other => panic!("slot {number} is a cell: {other:?}"),
    };
    let (label, statements) = (cell_of(0), cell_of(1));
    assert_eq!((label.key, statements.key), ("_label", "_statements"));
    assert!(!label.run && matches!(Cell::decode(sittir_core::arena::CellWord(words[label.word as usize]), arena), Ok(Cell::Absent)), "the label is absent");
    assert!(statements.run && words[statements.word as usize] == 0, "the statements are an empty list, no run");
    assert!(shape.slots.get(3).is_none(), "the block has three slots");
    let tree = parsed(sittir_rust::RustGrammar, options(), source);
    let in_tree = tree_nodes(&tree, &over)[&index];
    for number in [0, 1] {
        assert!(one_slot(arena, G::read_shape(), at, shape.slots[number]).is_empty(), "slot {number} visits nothing");
        for (op, holds) in [(serde_json::json!({ "op": "count", "min": 0 }), true), (serde_json::json!({ "op": "present" }), false)] {
            let plan = slot_plan(&[kind], number, op.clone());
            assert_eq!(over.plan_holds_over(&[index], |_, index| Ok(index), &plan).expect("an answer"), [holds], "records: slot {number}, {op}");
            assert_eq!(tree.plan_holds_over(&[in_tree], |_, index| Ok(index), &plan).expect("an answer"), [holds], "object: slot {number}, {op}");
        }
    }
}
