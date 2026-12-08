//! Every cell a read writes is one word, as a built record's is, but a
//! slot that can hold captured text, whose cell keeps its start in a second
//! word; a list's run holds one word per item.
#![cfg(feature = "arena")]

use sittir_core::arena::side::{RunEntry, SideRecord};
use sittir_core::arena::{header_of, Address, ArenaRead, HydrateNode, RecordCells, RecordGrammar};
use sittir_core::engine::Engine;
use sittir_core::options::ResolvedOptions;
use sittir_core::record::{form, PARSED_KIND_BITS};
use sittir_parity_tests::read_fixtures;

/// The records under `root`, its own first.
fn records_under(arena: &dyn ArenaRead, root: Address) -> Vec<Address> {
    let mut records = Vec::new();
    let mut pending = vec![root];
    while let Some(at) = pending.pop() {
        records.push(at);
        let side = SideRecord::read(arena, Address(arena.words(at, 2).expect("a header")[1])).expect("a side record");
        pending.extend(side.run.iter().filter_map(|entry| if let RunEntry::Record { at } = *entry { Some(at) } else { None }));
    }
    records
}

/// Each slot of a record a read of `name`'s fixtures writes whose cell is
/// not the width its forms give it: its kind, its key, its width and its
/// run's item width; and the records read.
fn wider_cells<G: RecordGrammar + Copy, N: HydrateNode + RecordCells>(name: &str, grammar: G, options: fn() -> ResolvedOptions) -> (Vec<String>, usize) {
    let mut wider = Vec::new();
    let mut read = 0;
    for source in read_fixtures(name) {
        let mut engine = Engine::new(grammar, options()).expect("an engine");
        let Some(root) = engine.parse_records::<N>(&source).unwrap_or_else(|refusal| panic!("{name} {source:?}: a read: {refusal}")).root else { continue };
        let built = engine.written().built();
        for at in records_under(&*built, root) {
            read += 1;
            let kind = header_of(built.words(at, 1).expect("a header")[0], PARSED_KIND_BITS).0;
            let Some(shape) = N::shape(kind) else { continue };
            for cell in shape.cells {
                let expected = match cell.run {
                    None if cell.forms & form::TEXT != 0 => (2, None),
                    None => (1, None),
                    Some(_) => (1, Some(1)),
                };
                if (cell.width, cell.run) != expected {
                    wider.push(format!("{kind:?} {} width {} item {:?}", cell.key, cell.width, cell.run));
                }
            }
        }
    }
    wider.sort();
    wider.dedup();
    (wider, read)
}

#[test]
fn every_parsed_cell_is_one_word() {
    let checked = [
        ("python", wider_cells::<sittir_python::PythonGrammar, sittir_python::render::AnyNode>("python", sittir_python::PythonGrammar, sittir_python::render::options::defaults)),
        ("regex", wider_cells::<sittir_regex::RegexGrammar, sittir_regex::render::AnyNode>("regex", sittir_regex::RegexGrammar, sittir_regex::render::options::defaults)),
        ("rust", wider_cells::<sittir_rust::RustGrammar, sittir_rust::render::AnyNode>("rust", sittir_rust::RustGrammar, sittir_rust::render::options::defaults)),
        ("scm", wider_cells::<sittir_scm::ScmGrammar, sittir_scm::render::AnyNode>("scm", sittir_scm::ScmGrammar, sittir_scm::render::options::defaults)),
        ("typescript", wider_cells::<sittir_typescript::TypeScriptGrammar, sittir_typescript::render::AnyNode>("typescript", sittir_typescript::TypeScriptGrammar, sittir_typescript::render::options::defaults)),
    ];
    for (name, (wider, read)) in checked {
        assert!(read > 0, "{name}: its fixtures leave records");
        assert!(wider.is_empty(), "{name}: cells wider than one word, or two for captured text:\n  {}", wider.join("\n  "));
    }
}
