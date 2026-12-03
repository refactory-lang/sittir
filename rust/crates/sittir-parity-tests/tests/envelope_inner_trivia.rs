//! A comment beside or inside an empty tuple pattern a closure parameter
//! holds, rendered from both storages: arena storage reproduces the source,
//! object storage renders it through the templates.
#![cfg(feature = "arena")]

use sittir_core::engine::Backing as _;
use sittir_core::slot::ChangedEdges;
use sittir_parity_tests::{parsed, OverRead};

const SOURCES: [&str; 3] = ["fn f() { |(/* c */)| 1; }\n", "fn f() { |() /* c */| 1; }\n", "fn f() { |/* c */ ()| 1; }\n"];

#[test]
fn object_storage_renders_the_source_it_read() {
    for (source, expected) in SOURCES.into_iter().zip(["fn f() {\n    |()| 1;\n}\n", "fn f() {\n    |() /* c */| 1;\n}\n", "fn f() {\n    |/* c */ ()| 1;\n}\n"]) {
        assert_eq!(sittir_parity_tests::edited_rendered!(sittir_rust, ::sittir_rust::RustGrammar, source), expected, "{source:?}");
    }
}

#[test]
fn arena_storage_renders_the_source_it_read() {
    for source in SOURCES {
        let options = ::sittir_rust::render::options::defaults();
        let tree = parsed(::sittir_rust::RustGrammar, options.clone(), source);
        let over = OverRead::of::<::sittir_rust::render::AnyNode>(::sittir_rust::RustGrammar, &options, &tree);
        let rendered = over.render_at(over.root, ChangedEdges { leading: true, trailing: true }, &options, false).expect("a record render");
        assert_eq!(rendered, source, "{source:?}");
    }
}
