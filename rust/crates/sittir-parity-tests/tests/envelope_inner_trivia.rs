//! A comment beside or inside an empty tuple an envelope holds, a rust
//! closure parameter's pattern or a python `as` target, rendered from both
//! storages: arena storage reproduces the source, object storage renders it
//! through the templates.
#![cfg(feature = "arena")]

use sittir_core::engine::Backing as _;
use sittir_core::slot::ChangedEdges;
use sittir_parity_tests::{parsed, OverRead};

const SOURCES: [&str; 3] = ["fn f() { |(/* c */)| 1; }\n", "fn f() { |() /* c */| 1; }\n", "fn f() { |/* c */ ()| 1; }\n"];

#[test]
fn object_storage_renders_the_source_it_read() {
    for (source, expected) in SOURCES.into_iter().zip(["fn f() {\n    |(/* c */)| 1;\n}\n", "fn f() {\n    |() /* c */| 1;\n}\n", "fn f() {\n    |/* c */ ()| 1;\n}\n"]) {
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

const AS_TARGET: &str = "with a as (  # c\n): pass\n";

#[test]
fn object_storage_keeps_a_comment_inside_an_as_target() {
    assert_eq!(sittir_parity_tests::edited_rendered!(sittir_python, ::sittir_python::PythonGrammar, AS_TARGET), "with a as ( # c\n): pass\n");
}

#[test]
fn arena_storage_reproduces_an_as_target_holding_a_comment() {
    let options = ::sittir_python::render::options::defaults();
    let tree = parsed(::sittir_python::PythonGrammar, options.clone(), AS_TARGET);
    let over = OverRead::of::<::sittir_python::render::AnyNode>(::sittir_python::PythonGrammar, &options, &tree);
    let rendered = over.render_at(over.root, ChangedEdges { leading: true, trailing: true }, &options, false).expect("a record render");
    assert_eq!(rendered, AS_TARGET);
}
