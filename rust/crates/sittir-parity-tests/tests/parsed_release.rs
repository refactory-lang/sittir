//! A parsed root is released as a built one is: its handle's count drops,
//! and every entry the parse left with it, its source included, is released
//! with it, each by its one holder. Every fixture source of every grammar,
//! parsed and its root released, leaves the arena as it was before the
//! parse, and a second release of the root does nothing. The `TextRef` chunk
//! native writers append to stays open until a new one replaces it, so it is
//! first grown to its largest size, which a full one gives way to without
//! changing the bytes.
#![cfg(feature = "arena")]

use sittir_core::arena::count::Held;
use sittir_core::arena::{Address, HydrateNode, CHUNK_WORDS};
use sittir_core::engine::{Engine, EngineGrammar};
use sittir_core::options::ResolvedOptions;
use sittir_parity_tests::fixture_sources;

/// Grows the `TextRef` chunk native writers append to to its largest size,
/// as sources that write that many `TextRef`s do, and frees what it wrote.
fn grow_text_refs<G: EngineGrammar>(engine: &mut Engine<G>) {
    let mut built = engine.written().built_mut();
    let written: Vec<Address> = (0..CHUNK_WORDS).map(|_| built.built_text_ref(sittir_core::types::KindId(1), "grown").expect("a TextRef")).collect();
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
        let before = engine.written().built().allocated_bytes();
        let parse = engine.parse_records::<N>(source).unwrap_or_else(|refusal| panic!("{name} {source:?}: {refusal}"));
        let Some(root) = parse.root else { continue };
        engine.written().release(Held::Record(root), true).unwrap_or_else(|refusal| panic!("{name} {source:?}: releasing its root: {refusal}"));
        engine.written().release(Held::Record(root), true).unwrap_or_else(|refusal| panic!("{name} {source:?}: releasing its root again: {refusal}"));
        let after = engine.written().built().allocated_bytes();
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
        ("python", every_parse_is_released_whole::<_, sittir_python::render::AnyNode>("python", sittir_python::PythonGrammar, sittir_python::render::options::defaults)),
        ("regex", every_parse_is_released_whole::<_, sittir_regex::render::AnyNode>("regex", sittir_regex::RegexGrammar, sittir_regex::render::options::defaults)),
        ("rust", every_parse_is_released_whole::<_, sittir_rust::render::AnyNode>("rust", sittir_rust::RustGrammar, sittir_rust::render::options::defaults)),
        ("scm", every_parse_is_released_whole::<_, sittir_scm::render::AnyNode>("scm", sittir_scm::ScmGrammar, sittir_scm::render::options::defaults)),
        ("typescript", every_parse_is_released_whole::<_, sittir_typescript::render::AnyNode>("typescript", sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults)),
    ];
    for (name, sources) in released {
        assert!(sources > 0, "{name}");
    }
}
