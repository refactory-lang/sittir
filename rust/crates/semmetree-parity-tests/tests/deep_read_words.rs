//! A read's records and `TextRef`s, word for word. A fixture source per
//! grammar is read (`Engine::parse_records`), and every word of every chunk
//! the read wrote, its records' and its `TextRef`s', hashes to the value
//! recorded here. How a walk moves through the tree leaves these words as
//! they are; a change to what a record holds changes them, and the values
//! with it.
#![cfg(feature = "arena")]

use semmetree_core::arena::{ArenaRead, HydrateNode, RecordCells, MAX_CHUNKS};
use semmetree_core::engine::{Engine, EngineGrammar};
use semmetree_core::options::ResolvedOptions;

/// What a read wrote: its chunks, the words of each through its last
/// non-zero one, and the FNV-1a hash of every word's little-endian bytes in
/// chunk order.
#[derive(Debug, PartialEq, Eq)]
struct ArenaWords {
    chunks: u32,
    words: usize,
    hash: u64,
}

fn deep_read<G: EngineGrammar, N: HydrateNode + RecordCells>(grammar: G, options: ResolvedOptions, source: &str) -> ArenaWords {
    let mut engine = Engine::new(grammar, options).expect("an engine");
    let parsed = engine.parse_records::<N>(source).expect("a read");
    assert!(parsed.errors.is_empty(), "the fixture parses without an ERROR");
    parsed.root.expect("a root record");
    let built = engine.built();
    let mut words = ArenaWords { chunks: 0, words: 0, hash: 0xcbf2_9ce4_8422_2325 };
    for chunk in (1..MAX_CHUNKS).filter_map(|n| built.chunk(n).or_else(|| built.text_ref_chunk(n))) {
        for byte in chunk.iter().flat_map(|word| word.to_le_bytes()) {
            words.hash = (words.hash ^ u64::from(byte)).wrapping_mul(0x0100_0000_01b3);
        }
        words.words += chunk.iter().rposition(|&word| word != 0).map_or(0, |last| last + 1);
        words.chunks += 1;
    }
    words
}

fn probe_input(name: &str) -> String {
    let path = format!("{}/../../../docs/superpowers/probes/2026-10-01-shared-arena/transport/inputs/{name}", env!("CARGO_MANIFEST_DIR"));
    std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("{path}: {e}"))
}

const PYTHON: &str = r#""""A module."""
from __future__ import annotations
import os, sys as system
from collections import defaultdict  # a comment


@decorator(arg=1)
class Thing(Base, metaclass=Meta):
    """A class."""

    count: int = 0

    def __init__(self, *args, key=None, **kwargs) -> None:
        super().__init__()
        self.items = [x * 2 for x in args if x > 0]
        self.table = {k: v for k, v in kwargs.items()}

    async def run(self, value: int | None = None):
        async with lock as held, other():
            try:
                result = await self.fetch(value) or default
            except (KeyError, ValueError) as error:
                raise RuntimeError("bad") from error
            finally:
                pass
        return lambda y, *z: (y, z)


def gen(n):
    while n:
        n -= 1
        yield n
    else:
        del n
    match command:
        case [first, *rest] if first:
            print(f"{first!r:>10}", rest)
        case {"key": value, **others}:
            pass
        case Point(x=0) | None:
            flag = not True
    assert n == 0, "message"
    x = a if b else c
    s = items[1:2, ::3]
"#;

const REGEX: &str = r"^(?<year>\d{4})-(?:0[1-9]|1[0-2])\b[a-z\s\-]*?(foo|bar)+\k<year>(?=x)(?!y)\u{1F600}.$";

const SCM: &str = r#"; a comment
(function_declaration
  name: (identifier) @name
  parameters: (formal_parameters (_)* @params)
  body: (_)? @body) @function

[
  (string)
  (template_string)
] @string

((identifier) @constant
 (#match? @constant "^[A-Z][A-Z_]+$")
 (#set! priority 100))

(call_expression
  function: (member_expression
    object: (identifier) @object
    property: (property_identifier) @method)
  arguments: (arguments . (_) @first (_)+ .))

(comment)+ @comments
(_ !body) @no_body
"keyword" @keyword
"#;

#[test]
fn the_rust_fixture_tree_reads_to_the_same_words() {
    let words = deep_read::<_, semmetree_rust::render::AnyNode>(semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults(), &probe_input("engine.rs"));
    assert_eq!(words, ArenaWords { chunks: 8, words: 24713, hash: 4_814_732_067_492_730_462 });
}

#[test]
fn the_typescript_fixture_tree_reads_to_the_same_words() {
    let words = deep_read::<_, semmetree_typescript::render::AnyNode>(semmetree_typescript::TypeScriptGrammar, semmetree_typescript::render::options::defaults(), &probe_input("create-engine.ts"));
    assert_eq!(words, ArenaWords { chunks: 6, words: 13169, hash: 3_972_213_410_077_659_393 });
}

#[test]
fn the_python_fixture_tree_reads_to_the_same_words() {
    let words = deep_read::<_, semmetree_python::render::AnyNode>(semmetree_python::PythonGrammar, semmetree_python::render::options::defaults(), PYTHON);
    assert_eq!(words, ArenaWords { chunks: 3, words: 2566, hash: 12_742_002_861_779_558_071 });
}

#[test]
fn the_regex_fixture_tree_reads_to_the_same_words() {
    let words = deep_read::<_, semmetree_regex::render::AnyNode>(semmetree_regex::RegexGrammar, semmetree_regex::render::options::defaults(), REGEX);
    assert_eq!(words, ArenaWords { chunks: 2, words: 614, hash: 10_045_095_423_263_697_077 });
}

#[test]
fn the_scm_fixture_tree_reads_to_the_same_words() {
    let words = deep_read::<_, semmetree_scm::render::AnyNode>(semmetree_scm::ScmGrammar, semmetree_scm::render::options::defaults(), SCM);
    assert_eq!(words, ArenaWords { chunks: 2, words: 715, hash: 16_050_776_133_761_450_891 });
}
