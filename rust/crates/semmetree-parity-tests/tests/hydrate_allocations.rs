//! A parse's hydration takes the vectors each record's walk gathers into
//! from those of a record whose walk ended, and writes a record's run with
//! no vector of its own: the allocations a parse makes grow with its source
//! by what its reads gather, not by a walk's working vectors.
#![cfg(feature = "arena")]

use std::alloc::{GlobalAlloc, Layout, System};
use std::cell::Cell;
use std::fmt::Write;

use semmetree_core::engine::Engine;

struct Counting;

thread_local! {
    static ALLOCATIONS: Cell<u64> = const { Cell::new(0) };
    static LIVE: Cell<i64> = const { Cell::new(0) };
}

fn held(bytes: usize, sign: i64) {
    LIVE.with(|live| live.set(live.get() + sign * i64::try_from(bytes).expect("an allocation's size")));
}

// SAFETY: each method passes its arguments to `System` unchanged.
unsafe impl GlobalAlloc for Counting {
    unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
        ALLOCATIONS.with(|count| count.set(count.get() + 1));
        held(layout.size(), 1);
        // SAFETY: the caller's contract for this call is `System`'s.
        unsafe { System.alloc(layout) }
    }

    unsafe fn dealloc(&self, ptr: *mut u8, layout: Layout) {
        held(layout.size(), -1);
        // SAFETY: the caller's contract for this call is `System`'s.
        unsafe { System.dealloc(ptr, layout) }
    }

    unsafe fn realloc(&self, ptr: *mut u8, layout: Layout, new_size: usize) -> *mut u8 {
        ALLOCATIONS.with(|count| count.set(count.get() + 1));
        held(new_size, 1);
        held(layout.size(), -1);
        // SAFETY: the caller's contract for this call is `System`'s.
        unsafe { System.realloc(ptr, layout, new_size) }
    }
}

#[global_allocator]
static COUNTING: Counting = Counting;

/// The allocations and reallocations one read of `functions` functions
/// into records makes, on an engine that read the same source once before.
fn allocations(functions: usize) -> u64 {
    let source = (0..functions).fold(String::new(), |mut source, n| {
        writeln!(source, "fn f{n}(a: u8, b: u8) -> u8 {{\n    let c = a + b;\n    g(c, a);\n    c\n}}").expect("a write to a string");
        source
    });
    let mut engine = Engine::new(semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults()).expect("an engine");
    engine.parse_records::<semmetree_rust::render::AnyNode>(&source).expect("a parse");
    let before = ALLOCATIONS.with(Cell::get);
    engine.parse_records::<semmetree_rust::render::AnyNode>(&source).expect("a parse");
    ALLOCATIONS.with(Cell::get) - before
}

#[test]
fn a_parse_allocates_no_working_vector_per_record() {
    let (small, large) = (allocations(20), allocations(80));
    let per_function = (large - small) / 60;
    assert!(per_function <= 15, "{per_function} allocations a function (20 functions: {small}, 80: {large}); a ceiling that only goes down");
}

/// The bytes a thread holds after an engine reads `source` twice, keeping
/// the room its reads reuse, and is released: none past those it held before.
fn held_after_release(source: &str) -> i64 {
    let before = LIVE.with(Cell::get);
    let mut engine = Engine::new(semmetree_rust::RustGrammar, semmetree_rust::render::options::defaults()).expect("an engine");
    for _ in 0..2 {
        engine.parse_records::<semmetree_rust::render::AnyNode>(source).expect("a parse");
    }
    drop(engine);
    LIVE.with(Cell::get) - before
}

#[test]
fn a_released_engine_frees_the_room_its_reads_kept() {
    let source = (0..40).fold(String::new(), |mut source, n| {
        writeln!(source, "mod m{n} {{ fn f(a: u8) -> u8 {{ match a {{ 0 => {{ g(a, [a, a]) }}, _ => a }} }} }}").expect("a write to a string");
        source
    });
    held_after_release(&source);
    assert_eq!(held_after_release(&source), 0, "bytes still held once the engine is released");
}
