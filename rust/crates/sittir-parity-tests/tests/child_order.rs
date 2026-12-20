//! A parsed record's children in document order come from its cells, in its
//! render body's order, and from its run, which keeps the children no cell
//! names and the rows: so its run names no child one of its cells names, on
//! every fixture of every grammar, malformed sources included, and on Java's
//! creations (`JAVA_CREATIONS`). What the
//! navigation readers answer over the children is `navigation_parity`'s.
#![cfg(feature = "arena")]

use sittir_core::arena::side::{RunEntry, SideRecord};
use sittir_core::arena::{header_of, text_span, Address, ArenaRead, HydrateNode, RecordCells, RecordGrammar};
use sittir_core::engine::{Engine, EngineGrammar as _};
use sittir_core::options::ResolvedOptions;
use sittir_core::slot::ChangedEdges;
use sittir_parity_tests::{cell_children, edge_and_malformed_sources, records_under, rendered_text, JAVA_CREATIONS};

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
