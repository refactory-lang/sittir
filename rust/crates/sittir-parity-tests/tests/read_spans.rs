//! A read's identity is its read side record: every record of the read
//! names it, and it names the read's source entry, which names no read. It
//! names the addresses the read's records lie in: one range for each run of
//! chunks its writer wrote in turn. A range holds no record of another read
//! or of a build, whatever numbers the read's chunks took.
#![cfg(feature = "arena")]

use sittir_core::engine::Backing as _;
use std::ops::Range;

use sittir_core::arena::{read_breaks, read_entry_starts, read_spans, Address, ArenaRead as _, RunNodes, MAX_CHUNKS};
use sittir_core::engine::Engine;
use sittir_core::nodes::Nodes;
use sittir_core::trivia_store::Place;
use sittir_core::types::{NodeId, NodeIndex};
use sittir_parity_tests::fixture_sources;
use sittir_rust::render::AnyNode;
use sittir_rust::RustGrammar;

fn engine() -> Engine<RustGrammar> {
    Engine::new(RustGrammar, sittir_rust::render::options::defaults()).expect("an engine")
}

/// A rust source of `n` fixtures joined, whose records take more than one
/// chunk.
fn joined(n: usize) -> String {
    fixture_sources("rust").into_iter().take(n).collect::<Vec<_>>().join("\n")
}

/// The records a read left for the nodes of the tree its root heads.
fn records(engine: &Engine<RustGrammar>, root: Address) -> Vec<Address> {
    let built = engine.written().built();
    let tree = sittir_core::engine::Records::over(engine, &built, root).expect("a tree over the records");
    let mut nodes = tree.nodes();
    let (mut pending, mut found) = (vec![NodeIndex::ROOT], Vec::new());
    while let Some(at) = pending.pop() {
        if let Some(record) = tree.place(at).and_then(Place::as_record) {
            found.push(record);
        }
        pending.extend(nodes.kids(at).iter().map(|kid| kid.index));
    }
    found
}

fn spans(engine: &Engine<RustGrammar>, root: Address) -> Vec<Range<Address>> {
    let built = engine.written().built();
    read_spans(&*built, RunNodes::read_of(&*built, root).expect("the root's read")).expect("the read's spans")
}

fn parse(engine: &mut Engine<RustGrammar>, source: &str) -> Address {
    engine.parse_records::<AnyNode>(source).expect("a parse").root.expect("a root")
}

/// A read's spans hold its records, one for each run of the chunks it wrote
/// them in numbered in turn: its `TextRef` chunk, which its first `TextRef`
/// opens, takes a number between two of them as a build's chunk does.
#[test]
fn a_read_s_spans_hold_its_records_one_for_each_run_of_its_chunks_numbered_in_turn() {
    let mut engine = engine();
    let root = parse(&mut engine, &joined(150));
    let found = records(&engine, root);
    let spans = spans(&engine, root);
    let built = engine.written().built();
    let chunks: Vec<u32> = (1..MAX_CHUNKS).filter(|&n| built.parsed_chunk(n) && built.chunk(n).is_some()).collect();
    assert!(chunks.len() > 1, "the read took more than one chunk");
    assert_eq!(spans.len(), 1 + chunks.windows(2).filter(|pair| pair[1] != pair[0] + 1).count(), "{spans:?} over the chunks {chunks:?}");
    assert!(found.iter().all(|at| spans.iter().any(|span| span.contains(at))), "every record lies in a span");
}

#[test]
fn a_chunk_a_build_took_between_a_read_s_chunks_parts_its_spans() {
    let mut engine = engine();
    let first = parse(&mut engine, "fn f() {}\n");
    let built = engine.written().built_mut().alloc_words(16).expect("a builder's chunk").chunk;
    let second = parse(&mut engine, &joined(150));
    let spans = spans(&engine, second);
    let arena = engine.written().built();
    let chunks: Vec<u32> = (1..MAX_CHUNKS).filter(|&n| arena.parsed_chunk(n) && arena.chunk(n).is_some()).collect();
    assert!(chunks.windows(2).any(|pair| pair[0] < built && built < pair[1]), "the build's chunk lies between two of the reads' chunks {chunks:?}");
    assert_eq!(spans.len(), 1 + chunks.windows(2).filter(|pair| pair[1] != pair[0] + 1).count(), "{spans:?} over the chunks {chunks:?}");
    let inside = Address::new(built, 0).expect("an address");
    assert!(!spans.iter().any(|span| span.contains(&inside)), "no span holds the build's chunk");
    assert!(records(&engine, second).iter().all(|at| spans.iter().any(|span| span.contains(at))), "every record lies in a span");
    assert!(!records(&engine, first).iter().any(|at| spans.iter().any(|span| span.contains(at))), "no span holds the read before's records");
}

#[test]
fn reads_between_builds_each_name_their_own_records_and_no_other() {
    let mut engine = engine();
    let mut roots = Vec::new();
    let mut builds = Vec::new();
    for n in [40, 150, 60] {
        roots.push(parse(&mut engine, &joined(n)));
        builds.push(engine.written().built_mut().alloc_words(16).expect("a builder's chunk").chunk);
    }
    for (n, &root) in roots.iter().enumerate() {
        let spans = spans(&engine, root);
        for (m, &other) in roots.iter().enumerate() {
            let held = records(&engine, other).iter().filter(|at| spans.iter().any(|span| span.contains(at))).count();
            assert_eq!(held == records(&engine, other).len(), n == m, "read {n}'s spans {spans:?} against read {m}'s records");
            if n != m {
                assert_eq!(held, 0, "read {n}'s spans hold none of read {m}'s records");
            }
        }
        for &build in &builds {
            let inside = Address::new(build, 0).expect("an address");
            assert!(!spans.iter().any(|span| span.contains(&inside)), "read {n}'s spans hold no build's chunk");
        }
    }
}

#[test]
fn every_record_of_a_read_names_its_read_side_record_which_names_its_source_entry() {
    let mut engine = engine();
    let parse = engine.parse_records::<AnyNode>("fn f() {\n    // c\n    g(1);\n}\n").expect("a parse");
    let root = parse.root.expect("a root");
    let found = records(&engine, root);
    let built = engine.written().built();
    assert!(found.len() > 2, "{found:?}");
    for at in found {
        assert_eq!(RunNodes::read_of(&*built, at), Ok(parse.read), "the record at {at:?}");
        assert_eq!(RunNodes::source_of(&*built, at), Ok(parse.source), "the record at {at:?}");
    }
}

#[test]
fn a_source_entry_is_its_length_and_its_bytes_and_names_no_read() {
    let mut engine = engine();
    let source = "fn f() {}\n";
    let parse = engine.parse_records::<AnyNode>(source).expect("a parse");
    let built = engine.written().built();
    let chunk = built.string_chunk(parse.source.chunk()).expect("the entry's chunk");
    let at = parse.source.word() as usize;
    assert_eq!(chunk[at..at + 4], u32::try_from(source.len()).expect("a length").to_le_bytes());
    assert_eq!(&chunk[at + 4..at + 4 + source.len()], source.as_bytes(), "the bytes follow the length");
    assert_eq!(read_breaks(&*built, parse.read), Ok(sittir_core::line_endings::BreakSpelling::Lf), "the source side record says the source breaks its lines with LF alone");
}

#[test]
fn a_read_side_record_lies_in_its_reads_first_span_and_names_its_spans_and_starts() {
    let mut engine = engine();
    let parse = engine.parse_records::<AnyNode>("fn f() {\n    // c\n    g(1);\n}\n").expect("a parse");
    let built = engine.written().built();
    let spans = read_spans(&*built, parse.read).expect("the read's spans");
    assert!(spans.first().is_some_and(|span| span.contains(&parse.read)), "{spans:?} {:?}", parse.read);
    assert!(read_entry_starts(&*built, parse.read).expect("the read's starts").is_some_and(|starts| !starts.is_empty()), "the read keeps its comment's start");
}

#[test]
fn two_reads_of_one_text_are_two_reads_and_one_outlives_the_others_release() {
    use sittir_core::arena::count::Held;
    let mut engine = engine();
    let source = "fn f() {\n    // c\n    g(1);\n}\n";
    let (one, two) = (engine.parse_records::<AnyNode>(source).expect("a parse"), engine.parse_records::<AnyNode>(source).expect("a parse"));
    assert_ne!(one.read, two.read);
    let (first, second) = (one.root.expect("a root"), two.root.expect("a root"));
    let (kept, starts) = {
        let built = engine.written().built();
        (read_spans(&*built, two.read).expect("its spans"), read_entry_starts(&*built, two.read).expect("its starts").map(<[u32]>::to_vec))
    };
    engine.written().release(Held::Record(first), true).expect("the first root's release");
    let built = engine.written().built();
    assert!(records(&engine, second).iter().all(|&at| RunNodes::read_of(&*built, at) == Ok(two.read)), "the second read's records name the second read");
    assert_eq!(read_spans(&*built, two.read), Ok(kept));
    assert_eq!(read_entry_starts(&*built, two.read).expect("its starts").map(<[u32]>::to_vec), starts);
}

#[test]
fn releasing_a_read_releases_its_source_entry_through_its_read_side_record() {
    use sittir_core::arena::count::Held;
    let mut engine = engine();
    let parse = engine.parse_records::<AnyNode>("fn f() {\n    // c\n    g(1);\n}\n").expect("a parse");
    {
        let built = engine.written().built();
        assert!(built.chunk(parse.read.chunk()).is_some(), "the read side record's chunk is live with the read");
        assert!(built.string_chunk(parse.source.chunk()).is_some(), "the entry's chunk is live with the read");
    }
    engine.written().release(Held::Record(parse.root.expect("a root")), true).expect("the root's release");
    let built = engine.written().built();
    assert!(built.chunk(parse.read.chunk()).is_none(), "the read side record's chunk is freed with the read's records");
    assert!(built.string_chunk(parse.source.chunk()).is_none(), "the entry's chunk is freed once the read side record gives back its count");
}

#[test]
fn a_small_read_in_a_new_engine_takes_less_memory_than_one_shared_chunk() {
    let mut engine = engine();
    engine.parse_records::<AnyNode>("fn f() {}\n").expect("a parse");
    let allocated = engine.written().built().allocated_bytes();
    assert!(allocated < sittir_core::arena::CHUNK_WORDS as usize * 4, "{allocated} bytes for one small read");
}

/// Reads and releases one source after another until a read's directory
/// lands at `read`, and answers that read, left live: every chunk number
/// comes back once the fresh ones run out, the first freed first, so
/// builder words chunks are opened and sealed until the last fresh number is
/// handed out, and the next tree takes the numbers a released one freed.
fn read_until_at(engine: &mut Engine<RustGrammar>, read: Address) -> sittir_core::engine::ParsedRecords {
    use sittir_core::arena::count::Held;
    use sittir_core::arena::MAX_BUILT_CHUNKS;
    {
        let mut built = engine.written().built_mut();
        while built.alloc_words(1).expect("a builder words chunk").chunk < MAX_BUILT_CHUNKS - 1 {}
    }
    for n in 0..200_000 {
        let next = engine.parse_records::<AnyNode>(&format!("fn h{n}() {{\n    k({n});\n}}\n")).expect("a parse");
        if next.read == read {
            return next;
        }
        engine.written().release(Held::Record(next.root.expect("a root")), true).expect("a release");
    }
    panic!("no read landed at {read:?}");
}

/// A read answers a name it wrote while it lives, refuses once released,
/// and still refuses once another read's records sit at its addresses,
/// whose read answers the same name as its own.
#[test]
fn a_released_read_s_name_refuses_even_once_another_read_sits_at_its_address() {
    use sittir_core::arena::count::Held;
    use sittir_core::arena::ArenaError;
    let mut engine = engine();
    let one = engine.parse_records::<AnyNode>("fn f() {\n    g(1);\n}\n").expect("a parse");
    let (read, root) = (one.identity(), one.root.expect("a root"));
    let name = NodeId::record(root.0);
    assert_eq!(engine.read_named(read, name, |_, index| index), Ok(Some(NodeIndex::ROOT)), "live");
    engine.written().release(Held::Record(root), true).expect("the root's release");
    assert_eq!(engine.read_named(read, name, |_, index| index), Err(ArenaError::Released(one.read)), "released");
    let two = read_until_at(&mut engine, one.read);
    assert_eq!(two.root, Some(root), "the later read's root sits at the released root's address");
    assert_ne!(two.identity(), read, "the later read's directory lies in a new allocation");
    assert_eq!(engine.read_named(read, name, |_, index| index), Err(ArenaError::Released(one.read)), "released, its addresses taken");
    assert_eq!(engine.read_named(two.identity(), name, |_, index| index), Ok(Some(NodeIndex::ROOT)), "the later read's own");
}

/// A live read reads no name another live read wrote: the name is checked
/// against the read its caller supplies, and never chooses the read.
#[test]
fn a_live_read_reads_no_name_another_read_wrote() {
    let mut engine = engine();
    let (one, two) = (engine.parse_records::<AnyNode>("fn f() {}\n").expect("a parse"), engine.parse_records::<AnyNode>("fn g() {}\n").expect("a parse"));
    let name = NodeId::record(two.root.expect("a root").0);
    assert_eq!(engine.read_named(one.identity(), name, |_, index| index), Ok(None), "the first read wrote no record there");
    assert_eq!(engine.read_named(two.identity(), name, |_, index| index), Ok(Some(NodeIndex::ROOT)), "the second read's own");
}

/// Two reads whose directories share a chunk: releasing either, in either
/// order, refuses its own name while the chunk lives and leaves the other's
/// answering. The directory's count tells them apart, which holds while no
/// step hands a released place inside a live chunk to another record.
#[test]
fn two_reads_in_one_chunk_each_refuse_once_released_in_either_order() {
    use sittir_core::arena::count::Held;
    use sittir_core::arena::ArenaError;
    for first in [0, 1] {
        let mut engine = engine();
        let reads = [engine.parse_records::<AnyNode>("fn f() {}\n").expect("a parse"), engine.parse_records::<AnyNode>("fn g() {}\n").expect("a parse")];
        assert_eq!(reads[0].read.chunk(), reads[1].read.chunk(), "both directories lie in one chunk");
        let named = |engine: &Engine<RustGrammar>, n: usize| engine.read_named(reads[n].identity(), NodeId::record(reads[n].root.expect("a root").0), |_, index| index);
        let second = 1 - first;
        engine.written().release(Held::Record(reads[first].root.expect("a root")), true).expect("a release");
        assert_eq!(named(&engine, first), Err(ArenaError::Released(reads[first].read)), "released first: read {first}");
        assert_eq!(named(&engine, second), Ok(Some(NodeIndex::ROOT)), "the other, read {second}, still answers");
        engine.written().release(Held::Record(reads[second].root.expect("a root")), true).expect("a release");
        assert_eq!(named(&engine, second), Err(ArenaError::Released(reads[second].read)), "released second: read {second}");
    }
}

#[test]
fn a_released_read_s_slots_are_not_handed_out_again_while_its_chunk_lives() {
    use sittir_core::arena::count::Held;
    let mut engine = engine();
    let parsed = |engine: &mut Engine<RustGrammar>| engine.parse_records::<AnyNode>("fn f() {}\n").expect("a parse");
    let (one, held) = (parsed(&mut engine), parsed(&mut engine));
    let root = one.root.expect("a root");
    assert_eq!(one.read.chunk(), held.read.chunk(), "both reads lie in one chunk");
    engine.written().release(Held::Record(root), true).expect("the first read's release");
    let mut later = 0;
    loop {
        let next = parsed(&mut engine);
        let at = next.root.expect("a root");
        assert_ne!(at, root, "read {later} took the released root's slot");
        assert_ne!(next.read, one.read, "read {later} took the released directory's slot");
        engine.written().release(Held::Record(at), true).expect("a later read's release");
        if next.read.chunk() != one.read.chunk() {
            break;
        }
        later += 1;
    }
    assert!(later > 0, "a later read lay in the live chunk");
    assert_eq!(engine.read_named(held.identity(), NodeId::record(held.root.expect("a root").0), |_, index| index), Ok(Some(NodeIndex::ROOT)), "the read holding the chunk still answers");
}
