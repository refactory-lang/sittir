//! A chunk's storage: zeroed when allocated, at one length for its life,
//! and never moved, so JavaScript can read and write it in place through an
//! external array buffer between native calls.
//!
//! The allocation is shared: the arena holds it, and so does each buffer
//! made over it, through the buffer's finalizer. A chunk the arena frees
//! detaches its buffers, so they read as empty; a buffer that could not be
//! detached still names live memory until it is collected.
//!
//! Detaching a buffer does not free what it was over: a runtime asks for
//! that memory until it runs the finalizer, which it does in a later turn.
//! Until then a new chunk of the same length takes it (`SpareMem`), so a
//! program that takes no turn doesn't grow with every chunk it frees.

use std::alloc::{alloc_zeroed, dealloc, Layout};
use std::collections::HashMap;
use std::ptr::NonNull;
use std::sync::{Arc, Weak};

/// An element a chunk holds: a word or a byte, for which zero is a value.
pub trait ChunkUnit: Copy + Default + 'static + private::Sealed {}

impl ChunkUnit for u32 {}
impl ChunkUnit for u8 {}

mod private {
    pub trait Sealed {}
    impl Sealed for u32 {}
    impl Sealed for u8 {}
}

/// `len` elements of `T`, zeroed, at a fixed address.
pub struct ChunkMem<T: ChunkUnit> {
    ptr: NonNull<T>,
    len: usize,
}

// SAFETY: the memory is plain words or bytes. Native code reads and writes
// it only on the JavaScript thread, inside a call, under its arena's
// borrow; JavaScript writes it only between calls. A buffer's finalizer
// only drops its share.
unsafe impl<T: ChunkUnit> Send for ChunkMem<T> {}
// SAFETY: as above.
unsafe impl<T: ChunkUnit> Sync for ChunkMem<T> {}

impl<T: ChunkUnit> std::fmt::Debug for ChunkMem<T> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("ChunkMem").field("len", &self.len).finish_non_exhaustive()
    }
}

impl<T: ChunkUnit> ChunkMem<T> {
    /// `len` zeroed elements.
    ///
    /// # Panics
    ///
    /// When the allocator refuses, as `Vec` does.
    #[must_use]
    pub fn zeroed(len: usize) -> Arc<Self> {
        let ptr = if len == 0 {
            NonNull::dangling()
        } else {
            let layout = Layout::array::<T>(len).expect("a chunk's length fits an allocation");
            // SAFETY: the layout has a nonzero size.
            let raw = unsafe { alloc_zeroed(layout) };
            NonNull::new(raw.cast::<T>()).unwrap_or_else(|| std::alloc::handle_alloc_error(layout))
        };
        Arc::new(Self { ptr, len })
    }

    #[must_use]
    pub fn len(&self) -> usize {
        self.len
    }

    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.len == 0
    }

    /// The bytes the chunk takes.
    #[must_use]
    pub fn byte_len(&self) -> usize {
        self.len * std::mem::size_of::<T>()
    }

    /// The first element's address, for a buffer made over the chunk.
    #[must_use]
    pub fn as_ptr(&self) -> *mut T {
        self.ptr.as_ptr()
    }

    /// Every element, for reading.
    ///
    /// # Safety
    ///
    /// No mutable slice of this chunk is live while the result is, and no
    /// JavaScript runs: the caller holds its arena's shared borrow for the
    /// result's life, inside one native call.
    #[must_use]
    pub unsafe fn slice(&self) -> &[T] {
        // SAFETY: `ptr` names `len` initialized elements (zeroed, then only
        // ever written with whole values), and the caller rules out writes.
        unsafe { std::slice::from_raw_parts(self.ptr.as_ptr(), self.len) }
    }

    /// Every element, for writing.
    ///
    /// # Safety
    ///
    /// No other slice of this chunk is live while the result is, and no
    /// JavaScript runs: the caller holds its arena's mutable borrow for the
    /// result's life, inside one native call.
    #[must_use]
    #[allow(clippy::mut_from_ref, reason = "the arena's borrow, not this reference, is what makes the slice unique")]
    pub unsafe fn slice_mut(&self) -> &mut [T] {
        // SAFETY: as `slice`, and the caller rules out every other access.
        unsafe { std::slice::from_raw_parts_mut(self.ptr.as_ptr(), self.len) }
    }
}

impl<T: ChunkUnit> Drop for ChunkMem<T> {
    fn drop(&mut self) {
        if self.len == 0 {
            return;
        }
        let layout = Layout::array::<T>(self.len).expect("the layout it was allocated with");
        // SAFETY: `ptr` was allocated with this layout in `zeroed`, and the
        // last share is dropping, so nothing reads it after.
        unsafe { dealloc(self.ptr.as_ptr().cast(), layout) };
    }
}

/// Memory an arena let go of. It holds no share: memory no buffer was made
/// over is gone at once, and names nothing here, and any other goes with its
/// last finalizer.
#[derive(Debug)]
pub struct FreedMem<T: ChunkUnit>(Option<Weak<ChunkMem<T>>>);

impl<T: ChunkUnit> FreedMem<T> {
    /// `mem`, whose arena lets go of its one share of it now: any other is a
    /// finalizer's.
    pub(super) fn of(mem: &Arc<ChunkMem<T>>) -> Self {
        Self(Some(Arc::downgrade(mem)).filter(|share| share.strong_count() > 1))
    }

    fn stands(&self) -> bool {
        self.0.as_ref().is_some_and(|share| share.strong_count() != 0)
    }

    fn len(&self) -> Option<usize> {
        self.0.as_ref()?.upgrade().map(|mem| mem.len())
    }

    /// The first element's address, while a finalizer keeps the memory.
    #[must_use]
    pub fn as_ptr(&self) -> Option<*mut T> {
        self.0.as_ref()?.upgrade().map(|mem| mem.as_ptr())
    }
}

/// The freed memory the next chunks take before new memory, while its
/// finalizers wait.
#[derive(Debug)]
pub struct SpareMem<T: ChunkUnit> {
    /// Each under its length, the last one freed at the end.
    waiting: HashMap<usize, Vec<FreedMem<T>>, crate::heap::IndexState>,
    /// The entries put in since those whose memory is gone, and the lengths
    /// without one, were last let go of, with what was left then.
    entries: usize,
    /// The number of `entries` at which that is done: twice what was left.
    most: usize,
}

impl<T: ChunkUnit> Default for SpareMem<T> {
    fn default() -> Self {
        Self { waiting: HashMap::default(), entries: 0, most: LEAST_SWEPT }
    }
}

/// The entries of a `SpareMem` that are never looked through for memory that
/// is gone.
const LEAST_SWEPT: usize = 64;

impl<T: ChunkUnit> SpareMem<T> {
    /// `len` zeroed elements: in the spare memory of that length freed last,
    /// else in new memory (`ChunkMem::zeroed`).
    pub(super) fn zeroed(&mut self, len: usize) -> Arc<ChunkMem<T>> {
        while let Some(spare) = self.waiting.get_mut(&len).and_then(Vec::pop) {
            if let Some(mem) = spare.0.and_then(|share| share.upgrade()) {
                // SAFETY: the arena that had the memory let go of it, and no
                // buffer reads it (`put`), so no other slice of it is live.
                unsafe { mem.slice_mut() }.fill(T::default());
                return mem;
            }
        }
        ChunkMem::zeroed(len)
    }

    /// Takes in `freed`, for a chunk of its length.
    ///
    /// # Safety
    ///
    /// Every buffer made over the memory is detached, and nothing else reads
    /// or writes it any more.
    pub unsafe fn put(&mut self, freed: FreedMem<T>) {
        let Some(len) = freed.len() else { return };
        if self.entries >= self.most {
            self.waiting.retain(|_, spares| {
                spares.retain(FreedMem::stands);
                !spares.is_empty()
            });
            self.entries = self.waiting.values().map(Vec::len).sum();
            self.most = LEAST_SWEPT.max(self.entries * 2);
        }
        self.waiting.entry(len).or_default().push(freed);
        self.entries += 1;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_chunk_is_zeroed_and_keeps_its_address_while_shared() {
        let chunk = ChunkMem::<u32>::zeroed(1 << 10);
        let share = Arc::clone(&chunk);
        // SAFETY: no other slice is live and no JavaScript runs in a test.
        unsafe { chunk.slice_mut()[3] = 7 };
        // SAFETY: as above.
        let read = unsafe { share.slice() };
        assert_eq!(read.len(), 1 << 10);
        assert_eq!((read[0], read[3]), (0, 7));
        assert_eq!(share.as_ptr(), chunk.as_ptr());
        assert_eq!(chunk.byte_len(), 4 << 10);
    }

    /// Memory of `len` words an arena let go of, one detached buffer's
    /// finalizer still to run: the finalizer's share, and the address.
    fn freed(spares: &mut SpareMem<u32>, len: usize) -> (Arc<ChunkMem<u32>>, *mut u32) {
        let mem = spares.zeroed(len);
        let finalizer = Arc::clone(&mem);
        // SAFETY: no other slice is live and no JavaScript runs in a test,
        // and the memory is not touched again but by the chunk that takes it.
        unsafe {
            mem.slice_mut().fill(7);
            spares.put(FreedMem::of(&mem));
        }
        (finalizer, mem.as_ptr())
    }

    #[test]
    fn a_chunk_takes_the_memory_a_freed_one_of_its_length_left_and_reads_it_as_zeros() {
        let mut spares = SpareMem::default();
        let (first, at) = freed(&mut spares, 1 << 10);
        assert_ne!(spares.zeroed(1 << 9).as_ptr(), at, "another length");
        let next = spares.zeroed(1 << 10);
        assert_eq!(next.as_ptr(), at);
        // SAFETY: no other slice is live and no JavaScript runs in a test.
        assert!(unsafe { next.slice() }.iter().all(|&word| word == 0));
        assert_ne!(spares.zeroed(1 << 10).as_ptr(), at, "it is handed out once");
        // SAFETY: as above.
        unsafe { next.slice_mut() }.fill(9);
        drop(first);
        // SAFETY: as above.
        assert!(unsafe { next.slice() }.iter().all(|&word| word == 9), "a finalizer that runs late frees nothing under it");
    }

    #[test]
    fn freed_memory_goes_with_its_last_finalizer_and_at_once_without_one() {
        for finalizers in [0, 1, 2] {
            let mem = ChunkMem::<u32>::zeroed(1 << 10);
            let mut waiting = vec![Arc::clone(&mem); finalizers];
            let freed = FreedMem::of(&mem);
            assert_eq!(freed.0.is_some(), finalizers > 0, "memory no buffer was made over is named by nothing");
            drop(mem);
            for left in (0..finalizers).rev() {
                assert!(freed.as_ptr().is_some());
                waiting.pop();
                assert_eq!(freed.as_ptr().is_some(), left > 0, "it holds no share");
            }
        }
        let mut spares = SpareMem::default();
        drop(freed(&mut spares, 1 << 10));
        // SAFETY: no other slice is live and no JavaScript runs in a test.
        assert!(unsafe { spares.zeroed(1 << 10).slice() }.iter().all(|&word| word == 0));
    }

    #[test]
    fn spares_whose_memory_is_gone_are_let_go_of() {
        let mut spares = SpareMem::default();
        let kept = freed(&mut spares, 1);
        for len in 2..10_000 {
            drop(freed(&mut spares, len));
        }
        assert!(spares.waiting.len() <= 2 * LEAST_SWEPT, "{} lengths", spares.waiting.len());
        assert_eq!(spares.zeroed(1).as_ptr(), kept.1);
        for len in 2..10_000 {
            let taken = freed(&mut spares, len);
            assert_eq!(spares.zeroed(len).as_ptr(), taken.1);
        }
        assert!(spares.waiting.len() <= 2 * LEAST_SWEPT, "{} lengths whose memory was all taken", spares.waiting.len());
    }

    #[test]
    fn an_empty_chunk_allocates_nothing() {
        let chunk = ChunkMem::<u8>::zeroed(0);
        assert!(chunk.is_empty());
        // SAFETY: as above.
        assert_eq!(unsafe { chunk.slice() }, &[] as &[u8]);
    }
}
