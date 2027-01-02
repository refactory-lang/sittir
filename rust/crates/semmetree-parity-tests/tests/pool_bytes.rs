//! The string pool holds each text once, in its entry: interning a text
//! keeps the bytes of its chunk and none for its lookup beyond the table's
//! slot for the entry's address.
#![cfg(feature = "arena")]

use std::alloc::{GlobalAlloc, Layout, System};
use std::cell::Cell;

use semmetree_core::arena::ArenaChunks;

struct Counting;

thread_local! {
    static HELD: Cell<isize> = const { Cell::new(0) };
}

fn held(change: isize) {
    HELD.with(|held| held.set(held.get() + change));
}

#[allow(clippy::cast_possible_wrap, reason = "an allocation's size is below isize::MAX")]
fn signed(size: usize) -> isize {
    size as isize
}

// SAFETY: each method passes its arguments to `System` unchanged.
unsafe impl GlobalAlloc for Counting {
    unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
        held(signed(layout.size()));
        // SAFETY: the caller's contract for this call is `System`'s.
        unsafe { System.alloc(layout) }
    }

    unsafe fn alloc_zeroed(&self, layout: Layout) -> *mut u8 {
        held(signed(layout.size()));
        // SAFETY: the caller's contract for this call is `System`'s.
        unsafe { System.alloc_zeroed(layout) }
    }

    unsafe fn dealloc(&self, ptr: *mut u8, layout: Layout) {
        held(-signed(layout.size()));
        // SAFETY: the caller's contract for this call is `System`'s.
        unsafe { System.dealloc(ptr, layout) }
    }

    unsafe fn realloc(&self, ptr: *mut u8, layout: Layout, new_size: usize) -> *mut u8 {
        held(signed(new_size) - signed(layout.size()));
        // SAFETY: the caller's contract for this call is `System`'s.
        unsafe { System.realloc(ptr, layout, new_size) }
    }
}

#[global_allocator]
static COUNTING: Counting = Counting;

#[test]
fn interning_a_text_holds_one_copy_of_it() {
    let text = "a".repeat(1 << 20);
    let mut arena = ArenaChunks::new(|_| None);
    let before = HELD.with(Cell::get);
    arena.intern(&text).expect("an entry");
    let kept = usize::try_from(HELD.with(Cell::get) - before).expect("interning frees nothing it did not take");
    assert!(kept < text.len() + text.len() / 8, "interning {} bytes keeps {kept}", text.len());
}
