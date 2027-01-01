//! The record that holds a word the parser added is marked, and no other is:
//! over the fixtures of the eight grammars, each also with one closing token
//! left out, so that the parser adds it.
#![cfg(feature = "arena")]

use semmetree_core::arena::side::SideRecord;
use semmetree_core::arena::{Address, ArenaRead as _, HydrateNode, RecordCells, RecordGrammar};
use semmetree_core::engine::Engine;
use semmetree_core::options::ResolvedOptions;
use semmetree_core::types::Span;
use semmetree_core::ErrorRegionKind;
use semmetree_parity_tests::{edge_and_malformed_sources, fixture_sources, records_under, rooted, stood};
use std::collections::{BTreeMap, BTreeSet};

/// The most closing tokens left out of one source, spread over it.
const LEFT_OUT: usize = 12;

/// `source`, and `source` without one of its closing tokens, for up to
/// `LEFT_OUT` of them.
fn broken(source: &str) -> Vec<String> {
    let closing: Vec<usize> = source.char_indices().filter(|(_, c)| matches!(c, ';' | ')' | ']' | '}' | '>' | '"' | ':')).map(|(at, _)| at).collect();
    let step = closing.len().div_ceil(LEFT_OUT).max(1);
    std::iter::once(source.to_owned()).chain(closing.into_iter().step_by(step).map(|at| format!("{}{}", &source[..at], &source[at + 1..]))).collect()
}

/// How many records of the sources the grammar `name` reads hold a word the
/// parser added, and the kinds of the nodes that do and have no record, with
/// how many.
fn marked<G: RecordGrammar + Copy, N: HydrateNode + RecordCells>(name: &str, grammar: G, options: fn() -> ResolvedOptions, sources: &[String]) -> (usize, BTreeMap<&'static str, usize>) {
    let (mut held, mut without) = (0, BTreeMap::new());
    for source in sources.iter().flat_map(|source| broken(source)) {
        let mut engine = Engine::new(grammar, options()).expect("an engine");
        let Ok(parsed) = engine.parse_records::<N>(&source) else { continue };
        let Some((read, root)) = rooted(&parsed) else { continue };
        let holders: BTreeSet<(u32, u32, u16)> = parsed
            .errors
            .iter()
            .filter_map(|region| match region.kind {
                ErrorRegionKind::Missing { holder } => Some((holder.span.start, holder.span.end, holder.kind.0)),
                ErrorRegionKind::Error => None,
            })
            .collect();
        let built = engine.built();
        let mut met = BTreeSet::new();
        for at in records_under(built, root, N::shape) {
            let kind = semmetree_core::arena::header_of(built.word(at).expect("a header")).0;
            let Span { start, end } = stood(built, read, at);
            let side = SideRecord::read(built, Address(built.words(at, 2).expect("a header")[1])).expect("a side record");
            let holds = holders.contains(&(start, end, kind.0));
            assert_eq!(side.holds_missing, holds, "{name}: a {} at {start}..{end} in {source:?}", G::kind_name(kind));
            if holds {
                met.insert((start, end, kind.0));
            }
        }
        held += met.len();
        for (_, _, kind) in holders.difference(&met) {
            *without.entry(G::kind_name(semmetree_core::types::KindId(*kind))).or_default() += 1;
        }
    }
    (held, without)
}

#[test]
fn a_record_is_marked_where_the_parser_added_a_word_to_it() {
    macro_rules! read {
        ($name:literal, $crate_name:ident, $grammar:ident, $sources:ident) => {
            ($name, marked::<_, $crate_name::render::AnyNode>($name, $crate_name::$grammar, $crate_name::render::options::defaults, &$sources($name)))
        };
    }
    let found = [
        read!("rust", semmetree_rust, RustGrammar, edge_and_malformed_sources),
        read!("typescript", semmetree_typescript, TypeScriptGrammar, edge_and_malformed_sources),
        read!("python", semmetree_python, PythonGrammar, edge_and_malformed_sources),
        read!("regex", semmetree_regex, RegexGrammar, edge_and_malformed_sources),
        read!("scm", semmetree_scm, ScmGrammar, edge_and_malformed_sources),
        read!("go", semmetree_go, GoGrammar, fixture_sources),
        read!("csharp", semmetree_csharp, CsharpGrammar, fixture_sources),
        read!("java", semmetree_java, JavaGrammar, fixture_sources),
    ];
    println!("records marked, and the nodes without a record that hold such a word, by grammar: {found:?}");
    for name in ["rust", "typescript", "csharp", "java"] {
        assert!(found.iter().any(|(of, (held, _))| *of == name && *held > 0), "{name}: a record that holds a word the parser added");
    }
}
