//! A chunk's storage: zeroed when allocated, at one length for its life,
//! and never moved, so JavaScript can read and write it in place through an
//! external array buffer between native calls.
//!
//! The allocation has one owner. Until JavaScript is first given a buffer
//! over it, that is the arena (`Mem::Private`). Then it is the buffer's
//! finalizer, which alone frees it, and the arena keeps the address and the
//! number of the buffer it holds a reference to (`Mem::Exported`): the
//! reference keeps the buffer, so the address stands while the arena uses
//! it.
//!
//! A chunk the arena frees keeps its buffer and that reference
//! (`SpareMem`): the next chunk of its length takes both, zeroed, so a
//! program that takes no turn doesn't grow with every chunk it frees, and
//! no address gets a second buffer. The memory that waits is bounded
//! (`SPARE_BYTES`): past it the one that waited longest is given up, and
//! its buffer detached.

use std::alloc::{alloc_zeroed, dealloc, Layout};
use std::cell::Cell;
use std::collections::HashMap;
use std::ptr::NonNull;

/// An element a chunk holds: a word or a byte, for which zero is a value.
pub trait ChunkUnit: Copy + Default + 'static + private::Sealed {}

impl ChunkUnit for u32 {}
impl ChunkUnit for u8 {}

mod private {
    pub trait Sealed {}
    impl Sealed for u32 {}
    impl Sealed for u8 {}
}

/// `len` elements of `T`, zeroed, at a fixed address, owned: dropping it
/// frees them.
pub struct ChunkMem<T: ChunkUnit> {
    ptr: NonNull<T>,
    len: usize,
}

// SAFETY: the memory is plain words or bytes. Native code reads and writes
// it only on the JavaScript thread, inside a call, under its arena's
// borrow; JavaScript writes it only between calls. A buffer's finalizer
// only drops it.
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
    pub fn zeroed(len: usize) -> Self {
        let ptr = if len == 0 {
            NonNull::dangling()
        } else {
            let layout = Layout::array::<T>(len).expect("a chunk's length fits an allocation");
            // SAFETY: the layout has a nonzero size.
            let raw = unsafe { alloc_zeroed(layout) };
            NonNull::new(raw.cast::<T>()).unwrap_or_else(|| std::alloc::handle_alloc_error(layout))
        };
        Self { ptr, len }
    }

    /// Where the elements are.
    #[must_use]
    pub fn at(&self) -> MemAt<T> {
        MemAt { ptr: self.ptr, len: self.len }
    }
}

impl<T: ChunkUnit> Drop for ChunkMem<T> {
    fn drop(&mut self) {
        if self.len == 0 {
            return;
        }
        let layout = Layout::array::<T>(self.len).expect("the layout it was allocated with");
        // SAFETY: `ptr` was allocated with this layout in `zeroed`, and its
        // one owner is dropping, so nothing reads it after.
        unsafe { dealloc(self.ptr.as_ptr().cast(), layout) };
    }
}

/// Where a chunk's elements are, and how many: no owner of them. It is
/// good for the native call it was taken in, while the arena that answered
/// it holds the chunk.
#[derive(Clone, Copy)]
pub struct MemAt<T: ChunkUnit> {
    ptr: NonNull<T>,
    len: usize,
}

// SAFETY: as `ChunkMem`: an address of plain words or bytes, used only on
// the JavaScript thread inside a call.
unsafe impl<T: ChunkUnit> Send for MemAt<T> {}
// SAFETY: as above.
unsafe impl<T: ChunkUnit> Sync for MemAt<T> {}

impl<T: ChunkUnit> std::fmt::Debug for MemAt<T> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("MemAt").field("len", &self.len).finish_non_exhaustive()
    }
}

impl<T: ChunkUnit> MemAt<T> {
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
    /// The chunk is still its arena's, no mutable slice of it is live while
    /// the result is, and no JavaScript runs: the caller holds the arena's
    /// shared borrow for the result's life, inside one native call.
    #[must_use]
    pub unsafe fn slice<'a>(self) -> &'a [T] {
        // SAFETY: `ptr` names `len` initialized elements (zeroed, then only
        // ever written with whole values), and the caller rules out writes.
        unsafe { std::slice::from_raw_parts(self.ptr.as_ptr(), self.len) }
    }

    /// Every element, for writing.
    ///
    /// # Safety
    ///
    /// The chunk is still its arena's, no other slice of it is live while
    /// the result is, and no JavaScript runs: the caller holds the arena's
    /// mutable borrow for the result's life, inside one native call.
    #[must_use]
    pub unsafe fn slice_mut<'a>(self) -> &'a mut [T] {
        // SAFETY: as `slice`, and the caller rules out every other access.
        unsafe { std::slice::from_raw_parts_mut(self.ptr.as_ptr(), self.len) }
    }
}

/// The number an arena gives each allocation a buffer was made over, by
/// which the holder of its buffers finds the reference to that buffer.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct BufferId(pub u32);

/// The call an arena was entered for: the chunks some of whose memory a
/// buffer was found standing over in it, and whether a buffer was ever found
/// gone. Memory a buffer is over asks its pin where the buffer stands on its
/// first use in each call.
#[derive(Default)]
pub struct Calls {
    found: Cell<Vec<u32>>,
    gone: Cell<bool>,
}

impl std::fmt::Debug for Calls {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Calls").field("gone", &self.gone).finish_non_exhaustive()
    }
}

impl Calls {
    /// Begins a call that enters the arena: `forget` gets each chunk whose
    /// memory was found in the last one, which is to be found anew
    /// (`Mem::forget`). False once a buffer over the arena's memory was
    /// found detached or over other memory: nothing keeps that memory, so
    /// the arena is entered no more.
    pub fn begin(&self, forget: impl FnMut(u32)) -> bool {
        let mut found = self.found.take();
        found.drain(..).for_each(forget);
        self.found.set(found);
        !self.gone.get()
    }

    /// Notes that memory of chunk `chunk` was found in the call that runs.
    fn note(&self, chunk: u32) {
        let mut found = self.found.take();
        found.push(chunk);
        self.found.set(found);
    }
}

/// An arena's `Calls`, by address, and the chunk they name the memory that
/// holds this by, none for memory that waits for a chunk. The arena keeps
/// its calls in a box for its life, and only its own memory holds this.
#[derive(Debug, Clone, Copy)]
pub struct CallsAt {
    calls: NonNull<Calls>,
    chunk: Option<u32>,
}

impl CallsAt {
    pub(super) fn of(calls: &Calls, chunk: u32) -> Self {
        Self { calls: NonNull::from(calls), chunk: Some(chunk) }
    }
}

/// The reference that keeps a buffer, as its holder made it, and how that
/// holder reads where the buffer stands: its first byte's address and its
/// bytes, or none for one it cannot read.
#[derive(Debug, Clone, Copy)]
pub struct Pinned {
    pub reference: *mut std::ffi::c_void,
    pub extent: unsafe fn(*mut std::ffi::c_void) -> Option<(*mut u8, usize)>,
}

/// Memory a buffer was made over: where it is, the buffer's number, and
/// the pin its uses are checked against.
#[derive(Debug)]
pub struct Exported<T: ChunkUnit> {
    at: MemAt<T>,
    /// The elements a use in the call that now runs may reach: all of them
    /// once the buffer was found standing over them in it, else none.
    found: Cell<usize>,
    buffer: BufferId,
    pin: Option<(Pinned, CallsAt)>,
}

// SAFETY: as `ChunkMem`: the address, the reference and the arena's calls
// are read only on the JavaScript thread inside a call, under the arena's
// borrow, and the calls live in a box the arena holds for its life.
unsafe impl<T: ChunkUnit> Send for Exported<T> {}

impl<T: ChunkUnit> Exported<T> {
    /// Where the memory is, for a use in the call that now runs: once a
    /// call the pin is asked, and for a buffer detached or over other
    /// memory the answer is empty and the arena's calls are marked.
    fn at(&self) -> MemAt<T> {
        match self.found.get() {
            0 => self.find(),
            len => MemAt { ptr: self.at.ptr, len },
        }
    }

    /// Asks the pin where the buffer stands. Memory whose chunk the calls
    /// can't name is asked for again at its next use, since nothing would
    /// have the next call forget it.
    #[cold]
    fn find(&self) -> MemAt<T> {
        let Some((pin, CallsAt { calls, chunk })) = self.pin else { return self.at };
        // SAFETY: the arena that holds this memory holds the calls.
        let calls = unsafe { calls.as_ref() };
        // SAFETY: the reference is held while this memory names it.
        let stands = self.at.is_empty() || unsafe { (pin.extent)(pin.reference) } == Some((self.at.as_ptr().cast(), self.at.byte_len()));
        if !stands {
            calls.gone.set(true);
            return MemAt { ptr: NonNull::dangling(), len: 0 };
        }
        if let Some(chunk) = chunk {
            self.found.set(self.at.len);
            calls.note(chunk);
        }
        self.at
    }

    /// Has the next use ask the pin.
    fn forget(&self) {
        if self.pin.is_some() {
            self.found.set(0);
        }
    }

    /// Names the memory by `chunk` in the arena's calls, which have not
    /// found it under that name.
    fn name(&mut self, chunk: Option<u32>) {
        self.forget();
        if let Some((_, calls)) = &mut self.pin {
            calls.chunk = chunk;
        }
    }
}

/// A chunk's memory, by who frees it.
#[derive(Debug)]
pub enum Mem<T: ChunkUnit> {
    /// No buffer was made over it: the arena's own.
    Private(ChunkMem<T>),
    /// A buffer was made over it, whose finalizer frees it. The arena reads
    /// and writes it while the reference to the buffer is held.
    Exported(Exported<T>),
}

impl<T: ChunkUnit> Mem<T> {
    /// `len` zeroed elements no buffer is over.
    #[must_use]
    pub fn zeroed(len: usize) -> Self {
        Self::Private(ChunkMem::zeroed(len))
    }

    /// Where the elements are, for a use in the call that now runs: empty
    /// for memory whose buffer is gone (`Exported::at`).
    #[must_use]
    pub fn at(&self) -> MemAt<T> {
        match self {
            Self::Private(mem) => mem.at(),
            Self::Exported(exported) => exported.at(),
        }
    }

    /// The elements the chunk was allocated with.
    #[must_use]
    pub fn len(&self) -> usize {
        match self {
            Self::Private(mem) => mem.len,
            Self::Exported(exported) => exported.at.len,
        }
    }

    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.len() == 0
    }

    /// The bytes the chunk takes.
    #[must_use]
    pub fn byte_len(&self) -> usize {
        self.len() * std::mem::size_of::<T>()
    }

    /// Every element, for reading.
    ///
    /// # Safety
    ///
    /// As `MemAt::slice`.
    #[must_use]
    pub unsafe fn slice(&self) -> &[T] {
        // SAFETY: the caller's.
        unsafe { self.at().slice() }
    }

    /// Every element, for writing.
    ///
    /// # Safety
    ///
    /// As `MemAt::slice_mut`.
    #[must_use]
    #[allow(clippy::mut_from_ref, reason = "the arena's borrow, not this reference, is what makes the slice unique")]
    pub unsafe fn slice_mut(&self) -> &mut [T] {
        // SAFETY: the caller's.
        unsafe { self.at().slice_mut() }
    }

    /// The buffer made over it, if one was.
    #[must_use]
    pub fn buffer(&self) -> Option<BufferId> {
        match self {
            Self::Private(_) => None,
            Self::Exported(exported) => Some(exported.buffer),
        }
    }

    /// Hands the memory to the buffer `buffer` that is about to be made over
    /// it: the owner the buffer's finalizer takes. None for memory a buffer
    /// is over already.
    pub fn export(&mut self, buffer: BufferId) -> Option<ChunkMem<T>> {
        let at = match self {
            Self::Private(mem) => mem.at(),
            Self::Exported(_) => return None,
        };
        match std::mem::replace(self, Self::Exported(Exported { at, found: Cell::new(at.len), buffer, pin: None })) {
            Self::Private(mem) => Some(mem),
            Self::Exported(_) => None,
        }
    }

    /// Takes back `mem`, which `export` handed out for a buffer that was not
    /// made.
    ///
    /// # Panics
    ///
    /// For memory at another address than this one's.
    pub fn take_back(&mut self, mem: ChunkMem<T>) {
        assert!(matches!(self, Self::Exported(exported) if std::ptr::eq(mem.at().as_ptr(), exported.at.as_ptr())), "the memory this chunk handed out");
        *self = Self::Private(mem);
    }

    /// Names the pin taken on the buffer made over the memory, under the
    /// arena's `calls`: each call's first use from here on asks it where
    /// the buffer stands.
    pub fn pin(&mut self, pinned: Pinned, calls: CallsAt) {
        if let Self::Exported(exported) = self {
            exported.pin = Some((pinned, calls));
            exported.forget();
        }
    }

    /// Has the next use ask where the buffer over the memory stands: for the
    /// memory of a chunk found in a call that ended (`Calls::begin`).
    pub(super) fn forget(&self) {
        if let Self::Exported(exported) = self {
            exported.forget();
        }
    }

    /// Names the memory by `chunk`, which takes it, in the arena's calls.
    pub(super) fn belongs_to(&mut self, chunk: u32) {
        if let Self::Exported(exported) = self {
            exported.name(Some(chunk));
        }
    }
}

/// The bytes of freed memory one `SpareMem` keeps waiting for a chunk.
pub const SPARE_BYTES: usize = 16 << 20;

/// The memory of freed chunks a buffer is over, which the next chunks take
/// before new memory, each with its buffer.
#[derive(Debug)]
pub struct SpareMem<T: ChunkUnit> {
    /// Each under its length, the last one freed at the end.
    waiting: HashMap<usize, Vec<Waiting<T>>, crate::heap::IndexState>,
    /// The bytes that wait.
    bytes: usize,
    /// The memory put so far, counted.
    puts: u64,
}

/// Freed memory a buffer is over, with the count of puts at its own.
#[derive(Debug)]
struct Waiting<T: ChunkUnit> {
    mem: Exported<T>,
    put: u64,
}

impl<T: ChunkUnit> Default for SpareMem<T> {
    fn default() -> Self {
        Self { waiting: HashMap::default(), bytes: 0, puts: 0 }
    }
}

impl<T: ChunkUnit> SpareMem<T> {
    /// `len` zeroed elements: in the spare memory of that length freed last,
    /// under its buffer, else in new memory no buffer is over, as for spare
    /// memory whose buffer is gone.
    pub(super) fn zeroed(&mut self, len: usize) -> Mem<T> {
        let Some(Waiting { mem, .. }) = self.waiting.get_mut(&len).and_then(Vec::pop) else { return Mem::zeroed(len) };
        self.bytes -= mem.at.byte_len();
        let at = mem.at();
        if at.len() != len {
            return Mem::zeroed(len);
        }
        // SAFETY: the chunk that had the memory is freed and JavaScript was
        // told so before the memory came here (`ArenaChunks::told`), so its
        // arena names the chunk no more and no other slice of it is live.
        unsafe { at.slice_mut() }.fill(T::default());
        Mem::Exported(mem)
    }

    /// Takes in what `freed` was: memory a buffer is over waits for a chunk
    /// of its length, and any other is freed here.
    pub(super) fn put(&mut self, freed: Mem<T>) {
        match freed {
            Mem::Exported(mut mem) => {
                mem.name(None);
                self.bytes += mem.at.byte_len();
                self.puts += 1;
                self.waiting.entry(mem.at.len()).or_default().push(Waiting { mem, put: self.puts });
            }
            Mem::Private(mem) => drop(mem),
        }
    }

    /// Gives up the memory that waited longest until at most `keep` bytes
    /// wait or `into` holds `most` buffers: the buffers over it, which are
    /// to be detached and let go of.
    pub(super) fn give_up(&mut self, keep: usize, most: usize, into: &mut Vec<BufferId>) {
        while self.bytes > keep && into.len() < most {
            let Some((&len, _)) = self.waiting.iter().filter(|(_, spares)| !spares.is_empty()).min_by_key(|(_, spares)| spares[0].put) else { return };
            let Some(spares) = self.waiting.get_mut(&len) else { return };
            let oldest = spares.remove(0);
            if spares.is_empty() {
                self.waiting.remove(&len);
            }
            self.bytes -= oldest.mem.at.byte_len();
            into.push(oldest.mem.buffer);
        }
    }

    /// The bytes that wait.
    pub(super) fn bytes(&self) -> usize {
        self.bytes
    }

    /// Whether any memory waits.
    pub(super) fn waits(&self) -> bool {
        self.waiting.values().any(|spares| !spares.is_empty())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_chunk_is_zeroed_and_keeps_its_address() {
        let chunk = Mem::<u32>::zeroed(1 << 10);
        let at = chunk.at();
        // SAFETY: no other slice is live and no JavaScript runs in a test.
        unsafe { at.slice_mut()[3] = 7 };
        // SAFETY: as above.
        let read = unsafe { chunk.at().slice() };
        assert_eq!(read.len(), 1 << 10);
        assert_eq!((read[0], read[3]), (0, 7));
        assert_eq!(chunk.at().as_ptr(), at.as_ptr());
        assert_eq!(chunk.byte_len(), 4 << 10);
    }

    #[test]
    fn memory_is_handed_to_one_buffer_once_and_taken_back_when_none_was_made() {
        let mut chunk = Mem::<u32>::zeroed(8);
        let at = chunk.at().as_ptr();
        let owner = chunk.export(BufferId(3)).expect("its owner");
        assert_eq!((chunk.buffer(), chunk.at().as_ptr()), (Some(BufferId(3)), at));
        assert!(chunk.export(BufferId(4)).is_none(), "a buffer is over it already");
        chunk.take_back(owner);
        assert_eq!((chunk.buffer(), chunk.at().as_ptr()), (None, at));
    }

    /// Memory of `len` words a freed chunk left under the buffer `buffer`:
    /// its owner, as the buffer's finalizer holds it, and its address.
    fn freed(spares: &mut SpareMem<u32>, len: usize, buffer: u32) -> (ChunkMem<u32>, *mut u32) {
        let mut mem = Mem::zeroed(len);
        let owner = mem.export(BufferId(buffer)).expect("new memory");
        // SAFETY: no other slice is live and no JavaScript runs in a test.
        unsafe { mem.at().slice_mut() }.fill(7);
        let at = mem.at().as_ptr();
        spares.put(mem);
        (owner, at)
    }

    #[test]
    fn a_chunk_takes_the_memory_a_freed_one_of_its_length_left_with_its_buffer_and_reads_it_as_zeros() {
        let mut spares = SpareMem::default();
        let (_owner, at) = freed(&mut spares, 1 << 10, 5);
        assert_ne!(spares.zeroed(1 << 9).at().as_ptr(), at, "another length");
        let next = spares.zeroed(1 << 10);
        assert_eq!((next.at().as_ptr(), next.buffer()), (at, Some(BufferId(5))));
        // SAFETY: no other slice is live and no JavaScript runs in a test.
        assert!(unsafe { next.at().slice() }.iter().all(|&word| word == 0));
        assert_ne!(spares.zeroed(1 << 10).at().as_ptr(), at, "it is handed out once");
    }

    #[test]
    fn memory_no_buffer_is_over_is_freed_when_its_chunk_is_and_waits_for_none() {
        let mut spares = SpareMem::default();
        spares.put(Mem::<u32>::zeroed(1 << 10));
        assert!(spares.waiting.is_empty());
    }

    #[test]
    fn past_the_bytes_kept_the_memory_that_waited_longest_is_given_up_with_its_buffer() {
        let mut spares = SpareMem::default();
        let _owners = [freed(&mut spares, 16, 1), freed(&mut spares, 32, 2), freed(&mut spares, 16, 3)];
        let mut given = Vec::new();
        spares.give_up(64 * 4, usize::MAX, &mut given);
        assert!(given.is_empty(), "all of it fits");
        spares.give_up(48 * 4, usize::MAX, &mut given);
        assert_eq!(given, [BufferId(1)]);
        assert_eq!(spares.zeroed(16).buffer(), Some(BufferId(3)), "the one put later is kept");
        assert!(spares.waits());
        spares.give_up(0, 2, &mut given);
        assert_eq!(given, [BufferId(1), BufferId(2)], "no more than asked for");
        spares.give_up(0, usize::MAX, &mut given);
        assert_eq!(given, [BufferId(1), BufferId(2)]);
        assert!(!spares.waits());
        assert_eq!(spares.bytes, 0);
    }

    thread_local! {
        static STANDS: Cell<Option<(*mut u8, usize)>> = const { Cell::new(None) };
        static ASKED: Cell<u32> = const { Cell::new(0) };
    }

    unsafe fn extent(_: *mut std::ffi::c_void) -> Option<(*mut u8, usize)> {
        ASKED.set(ASKED.get() + 1);
        STANDS.get()
    }

    #[test]
    fn memory_under_a_pin_asks_it_once_a_call_and_reads_as_empty_once_its_buffer_is_gone() {
        let asked = || ASKED.get();
        let calls = Calls::default();
        let mut chunk = Mem::<u32>::zeroed(8);
        let _owner = chunk.export(BufferId(1)).expect("its owner");
        let at = chunk.at().as_ptr();
        STANDS.set(Some((at.cast(), 32)));
        chunk.pin(Pinned { reference: std::ptr::null_mut(), extent }, CallsAt::of(&calls, 4));
        let begin = |chunk: &Mem<u32>| {
            calls.begin(|named| {
                assert_eq!(named, 4);
                chunk.forget();
            })
        };
        assert_eq!((chunk.at().as_ptr(), chunk.at().as_ptr(), asked()), (at, at, 1), "the call it was pinned in");
        assert!(begin(&chunk));
        assert_eq!((chunk.at().as_ptr(), chunk.at().as_ptr(), asked()), (at, at, 2), "once in a call");
        STANDS.set(Some((at.cast(), 16)));
        assert_eq!((chunk.at().len(), asked()), (8, 2), "not asked again in that call");
        assert!(begin(&chunk));
        assert_eq!((chunk.at().len(), chunk.len()), (0, 8), "a buffer of another length");
        assert!(!begin(&chunk), "the arena is entered no more");
    }

    #[test]
    fn memory_that_waits_for_a_chunk_is_asked_for_at_each_use_until_one_takes_it() {
        let calls = Calls::default();
        let mut mem = Mem::<u32>::zeroed(8);
        let _owner = mem.export(BufferId(1)).expect("its owner");
        STANDS.set(Some((mem.at().as_ptr().cast(), 32)));
        mem.pin(Pinned { reference: std::ptr::null_mut(), extent }, CallsAt::of(&calls, 4));
        assert_eq!(mem.at().len(), 8);
        let mut spares = SpareMem::default();
        spares.put(mem);
        let mut mem = spares.zeroed(8);
        assert!(calls.begin(|_| {}));
        let from = ASKED.get();
        assert_eq!((mem.at().len(), mem.at().len(), ASKED.get() - from), (8, 8, 2), "no call would forget it");
        mem.belongs_to(9);
        assert_eq!((mem.at().len(), mem.at().len(), ASKED.get() - from), (8, 8, 3));
        let mut named = Vec::new();
        assert!(calls.begin(|chunk| named.push(chunk)));
        assert_eq!(named, [9]);
    }

    #[test]
    fn an_empty_chunk_allocates_nothing() {
        let chunk = Mem::<u8>::zeroed(0);
        assert!(chunk.is_empty());
        // SAFETY: as above.
        assert_eq!(unsafe { chunk.at().slice() }, &[] as &[u8]);
    }
}
