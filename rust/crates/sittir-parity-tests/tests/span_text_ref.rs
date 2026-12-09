//! A read's record keeps its span in its side record as a slice `TextRef`
//! of the blank kind naming the read's source entry: three words, or four
//! from 65,534 bytes, its length then past what a head's length field holds.
#![cfg(feature = "arena")]

use sittir_core::arena::side::{field, RunEntry, SideRecord};
use sittir_core::arena::{Address, ArenaRead, RowFields};
use sittir_core::engine::Engine;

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

/// The words of the span the side record of the record at `at` holds after
/// its mask, under the side record of its rows when it has one: its head,
/// its entry, its offset and, extended, its length.
fn span_words(arena: &dyn ArenaRead, at: Address) -> Vec<u32> {
    let (_, named, rows) = RowFields::of_record(arena, at).expect("its side record");
    let side = rows.and_then(|rows| rows.next).unwrap_or(named);
    let head = arena.words(side, 2).expect("a side record");
    assert_ne!(head[0] & field::AT, 0, "the side record of the record at {at:?} holds a span");
    let words = if head[1] & 0xFFFF == 0xFFFE { 4 } else { 3 };
    arena.words(side, 1 + words).expect("its span")[1..].to_vec()
}

#[test]
fn a_record_s_span_is_a_blank_slice_of_its_read_s_source_entry() {
    use sittir_rust::render::{options, AnyNode};
    let source = format!("// {}\nfn f() {{}}\n", "x".repeat(70_000));
    let mut engine = Engine::new(sittir_rust::RustGrammar, options::defaults()).expect("an engine");
    let parsed = engine.parse_records::<AnyNode>(&source).expect("a read");
    let root = parsed.root.expect("a root record");
    let built = engine.written().built();
    let len = u32::try_from(source.len()).expect("a length");
    assert_eq!(span_words(&*built, root), vec![0xFFFE, parsed.source.0, 0, len], "the root spans its whole source, past the longest slice");
    let spans: Vec<Vec<u32>> = records_under(&*built, root)[1..].iter().map(|&at| span_words(&*built, at)).collect();
    for words in &spans {
        assert_eq!((words[0] >> 16, words[1]), (0, parsed.source.0), "{words:?}: a slice of the blank kind naming the read's source entry");
        let (offset, length) = if words.len() == 4 { (words[2], words[3]) } else { (words[2], words[0] & 0xFFFF) };
        assert!(words.len() == 3 || length > 65_533, "{words:?}: extended only past the longest slice");
        assert!(offset + length <= len, "{words:?}: bytes of its source");
    }
    assert!(spans.iter().any(|words| words.len() == 4), "the comment of 70,003 bytes takes the extended form");
    assert!(spans.iter().any(|words| words.len() == 3), "the function takes a slice");
}
