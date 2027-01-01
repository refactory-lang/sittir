//! A parsed root is released as a built one is: its handle's count drops,
//! that of the read's own side record with it, and every entry the parse left,
//! its source included, is released with them, each by its one holder. Every fixture source of every grammar,
//! parsed and its root released, leaves the arena as it was before the
//! parse, and a second release of the root does nothing. The `TextRef` chunk
//! native writers append to stays open until a new one replaces it, so it is
//! first grown to its largest size, which a full one gives way to without
//! changing the bytes.
#![cfg(feature = "arena")]

use semmetree_core::arena::count::Held;
use semmetree_core::arena::{Address, HydrateNode, CHUNK_WORDS};
use semmetree_core::engine::{Engine, EngineGrammar};
use semmetree_core::options::ResolvedOptions;
use semmetree_parity_tests::fixture_sources;

/// Grows the `TextRef` chunk native writers append to to its largest size,
/// as sources that write that many `TextRef`s do, and frees what it wrote.
fn grow_text_refs<G: EngineGrammar>(engine: &mut Engine<G>) {
    let built = engine.built_mut();
    let written: Vec<Address> = (0..CHUNK_WORDS).map(|_| built.built_text_ref(semmetree_core::types::KindId(1), "grown").expect("a TextRef")).collect();
    for at in written {
        built.release(Held::Text(at), false).expect("freed");
    }
}

fn every_parse_is_released_whole<G: EngineGrammar + Copy, N: HydrateNode>(name: &str, grammar: G, options: fn() -> ResolvedOptions) -> usize {
    let mut engine = Engine::new(grammar, options()).expect("an engine");
    let sources = fixture_sources(name);
    assert!(!sources.is_empty(), "{name} has fixtures");
    grow_text_refs(&mut engine);
    let mut kept = Vec::new();
    for source in &sources {
        let before = engine.built().allocated_bytes();
        let parse = engine.parse_records::<N>(source).unwrap_or_else(|refusal| panic!("{name} {source:?}: {refusal}"));
        let Some(root) = parse.root else { continue };
        semmetree_parity_tests::release_parsed(&mut engine, &parse);
        engine.built_mut().release(Held::Record(root), true).unwrap_or_else(|refusal| panic!("{name} {source:?}: releasing its root again: {refusal}"));
        let after = engine.built().allocated_bytes();
        if after != before {
            kept.push(format!("{source:?}: {before} bytes before the parse, {after} after its root's release"));
        }
    }
    assert!(kept.is_empty(), "{name}: {} sources keep entries past their root's release:\n{}", kept.len(), kept.iter().take(8).cloned().collect::<Vec<_>>().join("\n"));
    sources.len()
}

#[test]
fn releasing_a_parsed_root_releases_every_entry_its_parse_left() {
    let released = [
        ("python", every_parse_is_released_whole::<_, semmetree_python::render::AnyNode>("python", semmetree_python::PythonGrammar, semmetree_python::render::options::defaults)),
        ("regex", every_parse_is_released_whole::<_, semmetree_regex::render::AnyNode>("regex", semmetree_regex::RegexGrammar, semmetree_regex::render::options::defaults)),
        ("rust", every_parse_is_released_whole::<_, semmetree_rust::render::AnyNode>("rust", semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults)),
        ("scm", every_parse_is_released_whole::<_, semmetree_scm::render::AnyNode>("scm", semmetree_scm::ScmGrammar, semmetree_scm::render::options::defaults)),
        ("typescript", every_parse_is_released_whole::<_, semmetree_typescript::render::AnyNode>("typescript", semmetree_typescript::TypeScriptGrammar, semmetree_typescript::render::options::defaults)),
    ];
    for (name, sources) in released {
        assert!(sources > 0, "{name}");
    }
}
