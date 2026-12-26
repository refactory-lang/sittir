//! Admitting records written outside the native writer. A native writer
//! writes a record's children before it, so its records hold no cycle; words
//! written elsewhere are walked once, when they cross in, and refused when a
//! chain of their cells returns to a record on it. Where a record lies says
//! nothing of when it was written: a run longer than a chunk has a chunk of
//! its own, numbered past its holder's, and a freed chunk's number comes
//! back. Decode then trusts them, checking only bounds.

use super::small::{SmallMap, SmallStack};

use super::{Address, ArenaError, ArenaRead, Cell, SideRecord, TextRef};
use crate::record::HEADER_WORDS;
use crate::types::{FieldId, KindId, NodeId};

/// Where a record of one kind keeps its cells: its width in words, parsed
/// and built alike, and each slot's cell, by the stamps its node type
/// carries.
#[derive(Debug, Clone, Copy)]
pub struct RecordShape {
    pub words: u32,
    pub cells: &'static [CellShape],
    /// Each cell and presence slot, in the order the kind's render body
    /// writes their slots.
    pub order: &'static [BodySlot],
    /// Each of the kind's slots by its number (`SlotId`), dense from 0: its
    /// cell or presence slot, and for a token interior's capture kept as a
    /// bit, a flag of the blank kind. A slot is available when the kind has
    /// a shape and this an entry at its number.
    pub slots: &'static [BodySlot],
    /// What the kind's render body writes at its `Side::Before` and
    /// `Side::After` edges, nearest the edge first.
    pub edges: [&'static [EdgePart]; 2],
    /// Whether a node of this kind is one token, its own text: with no child
    /// its span is that token, where another kind's span holds fixed tokens.
    pub own_text: bool,
    /// For each word of the record, the place in `order` of the cell at that
    /// word (`RecordShape::rank_words`); none past the words a kind ranks.
    pub ranks: &'static [u32],
}

impl RecordShape {
    /// No cells and no render-body facts, for a struct update to fill.
    pub const BARE: Self = Self { words: 0, cells: &[], order: &[], slots: &[], edges: [&[], &[]], own_text: false, ranks: &[] };

    /// Whether the kind is a token interior: a token of its own text that has
    /// slots, whose records alone can be opaque tokens
    /// (`SideRecord::opaque_token`).
    #[must_use]
    pub const fn interior(&self) -> bool {
        self.own_text && !self.slots.is_empty()
    }

    /// The rank `rank_words` gives a word no cell of `order` is at, and one
    /// two of its cells are at.
    pub const UNRANKED: u32 = u32::MAX;
    pub const RANKED_TWICE: u32 = u32::MAX - 1;

    /// Fills `ranks`, word for word, with the place in `order` of the cell at
    /// each word, `UNRANKED` where no cell is and `RANKED_TWICE` where two
    /// are. The derive stamps each kind's at compile time.
    pub const fn rank_words(&self, ranks: &mut [u32]) {
        let mut word = 0;
        while word < ranks.len() {
            ranks[word] = Self::UNRANKED;
            word += 1;
        }
        let mut rank = 0;
        while rank < self.order.len() {
            if let BodySlot::Cell(cell) = self.order[rank] {
                let cell = cell as usize;
                if cell < self.cells.len() && (self.cells[cell].word as usize) < ranks.len() {
                    let held = &mut ranks[self.cells[cell].word as usize];
                    *held = if *held == Self::UNRANKED { crate::types::narrow(rank) } else { Self::RANKED_TWICE };
                }
            }
            rank += 1;
        }
    }
}

/// A slot a kind's render body writes: an index into `RecordShape::cells`,
/// or a presence slot, which has no cell: a flag, the word and bit that
/// hold it, or a count, the word that holds how many times its keyword
/// occurs; with the kind its keyword shows as, and the tokens its keyword
/// is, the stored one first and then each raw symbol the grammar folds
/// into it. A token interior's capture kept as a bit has no keyword and no
/// kind: a text flag, the word and bit that hold it and the fixed text it
/// spells when set, named in `RecordShape::slots` only.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BodySlot {
    Cell(u8),
    Flag { word: u32, bit: u8, kind: KindId, tokens: &'static [KindId], field: Option<FieldId> },
    Count { word: u32, kind: KindId, tokens: &'static [KindId], field: Option<FieldId> },
    TextFlag { word: u32, bit: u8, spelling: &'static str },
}

/// One part of a kind's render body at an edge.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EdgePart {
    /// A fixed token the body always writes there.
    Token(KindId),
    /// A slot: its content is the edge when it is present.
    Slot(BodySlot),
    /// A list slot with a separator, at the index of its cell: when present,
    /// the edge is the list's separator where its delimiter holds this side,
    /// else its item at this edge. `separator` is the one its render writes
    /// where no option or stamp chooses another.
    List { cell: u8, separator: KindId },
    /// A fixed token the body writes there when `slot` is present.
    Guarded { slot: BodySlot, token: KindId },
    /// A slot under an arm the body picks by the slot's kind: its content is
    /// the edge when it is present and its kind is one of `kinds`.
    SlotOfKind { slot: BodySlot, kinds: &'static [KindId] },
    /// A fixed token under an arm the body picks by `slot`'s kind: the edge
    /// when `slot` is present and its kind is one of `kinds`.
    GuardedByKind { slot: BodySlot, kinds: &'static [KindId], token: KindId },
}

/// One slot's cell in a record, parsed or built: the word that holds it,
/// and whether the slot is a list, its cell naming a run of item cells, one
/// word each. `key` is the slot's wire key, which a refusal of the slot
/// names.
#[derive(Debug, Clone, Copy)]
pub struct CellShape {
    pub word: u32,
    pub run: bool,
    pub key: &'static str,
    /// Whether this slot shows an anonymous unit kind as a named node, given
    /// the parser's named fact for a kind: a token its grammar aliases to a
    /// visible kind here, or what `RecordCells::listed` answers for its type.
    pub listed: fn(KindId, fn(KindId) -> bool) -> bool,
    /// The field the grammar gives this slot.
    pub field: Option<FieldId>,
}

impl CellShape {
    /// No listed kinds and no field, for a struct update to fill.
    pub const BARE: Self = Self { word: 0, run: false, key: "", listed: |_, _| false, field: None };

    /// Whether this slot shows a child of `kind` as named, given the parser's
    /// named fact for a kind: a named kind, or one the slot lists (`listed`).
    #[must_use]
    pub fn shows_named(&self, kind: KindId, named: fn(KindId) -> bool) -> bool {
        named(kind) || (self.listed)(kind, named)
    }
}

/// The record shapes a node type is written as, by the kind a record's
/// header names: a struct's own, a choice's variants', none for a type that
/// is never a record. The derive writes every impl.
pub trait RecordCells {
    /// Whether a slot of this type shows the anonymous unit `kind` as a named
    /// node: `kind` is a member of an enum kind the slot holds, and `named`,
    /// the parser's fact for a kind, says that enum is visible.
    fn listed(kind: KindId, named: fn(KindId) -> bool) -> bool {
        let _ = (kind, named);
        false
    }
    fn shape(kind: KindId) -> Option<RecordShape>;
}

impl<N: RecordCells + ?Sized> RecordCells for Box<N> {
    fn listed(kind: KindId, named: fn(KindId) -> bool) -> bool {
        N::listed(kind, named)
    }
    fn shape(kind: KindId) -> Option<RecordShape> {
        N::shape(kind)
    }
}

/// An `ERROR` node a built record holds is a leaf with a header-only record.
impl<T> RecordCells for crate::verbatim::VerbatimNode<T> {
    fn shape(kind: KindId) -> Option<RecordShape> {
        (kind == KindId::ERROR).then_some(RecordShape { words: HEADER_WORDS, cells: &[], ..RecordShape::BARE })
    }
}

fn malformed(what: &'static str, word: u32) -> ArenaError {
    ArenaError::Malformed { what, word }
}

/// Where the admission walk stands at a record: met, entered while the
/// records its cells name are walked, then left, admitted as the kind its
/// header names.
#[derive(Debug, Clone, Copy)]
enum Walked {
    Met,
    Entered,
    Left(KindId),
}

/// The admission walk's next step: entering the record a cell names, of the
/// kind the cell names, or leaving a record once the records its cells name
/// are walked.
enum Step {
    Enter(Address, KindId),
    Leave(Address, KindId),
}

/// Admits the built records of `arena` the record at `root` reaches, their
/// shapes by `shape`: each is read once, its header naming a kind `shape`
/// knows and its cell's, its side record and every cell decoding, and no
/// cell naming a record the walk has entered and not left, so no chain of
/// cells cycles. A cell linking a parsed node is left to its tree's arena,
/// which only a native writer writes; the trees those cells link are
/// answered, each once, in order: the parsed arenas a render of the root
/// reaches. Kind fields take `bits` bits.
///
/// # Errors
///
/// The first word that breaks one of these: `ArenaError::OutOfBounds` for
/// words the arena never wrote, `ArenaError::Malformed` for any other.
pub fn admit(arena: &dyn ArenaRead, root: Address, shape: fn(KindId) -> Option<RecordShape>) -> Result<Vec<NodeId>, ArenaError> {
    let mut walked = SmallMap::<Address, Walked>::new();
    let mut pending = SmallStack::new();
    let mut linked = Vec::new();
    let mut side = SideRecord::default();
    pending.push(Step::Enter(root, arena.header_kind(root)?));
    while let Some(step) = pending.pop() {
        let (at, named) = match step {
            Step::Enter(at, named) => (at, named),
            Step::Leave(at, kind) => {
                *walked.entry(at).or_insert(Walked::Left(kind)) = Walked::Left(kind);
                continue;
            }
        };
        let record = shape(named).ok_or(malformed("record kind", u32::from(named.0)))?;
        let walk = walked.entry(at).or_insert(Walked::Met);
        match *walk {
            Walked::Entered => return Err(malformed("child record address", at.0)),
            Walked::Left(kind) if kind != named => return Err(malformed("record kind", u32::from(kind.0))),
            Walked::Left(_) => continue,
            Walked::Met => {}
        }
        let kind = arena.header_kind(at)?;
        if kind != named {
            return Err(malformed("record kind", u32::from(kind.0)));
        }
        *walk = Walked::Entered;
        pending.push(Step::Leave(at, kind));
        arena.words(at, record.words.max(HEADER_WORDS))?;
        side.read_over(arena, super::borrowed::side_of(arena, at)?)?;
        if side.opaque_token {
            admit_opaque(arena, at, record, side.at)?;
        }
        super::cell::record_cells(arena, at, record, super::cell::Lists::Items, |_, _, word| {
            match Cell::decode(word, arena)? {
                Cell::Child { at: child, .. } if arena.read_record(child) => linked.push(NodeId::record(child.0)),
                Cell::Child { kind, at: child, .. } => pending.push(Step::Enter(child, kind)),
                Cell::Leaf { kind, text, .. } => {
                    shape(kind).ok_or(malformed("built leaf kind", u32::from(kind.0)))?;
                    arena.resolve_text(text)?;
                }
                Cell::Text { text } => {
                    arena.resolve_text(text)?;
                }
                _ => {}
            }
            Ok(())
        })?;
    }
    linked.sort_unstable();
    linked.dedup();
    Ok(linked)
}

/// Refuses an opaque token the record at `at` contradicts, `shape` its kind's
/// and `text` what its side record holds as its text: the rules its side
/// record's mask does not tell alone.
///
/// # Errors
///
/// `ArenaError::Malformed` for a kind that is no token interior, for a model
/// word that is not 0, and for a text that is not its entry's whole; and what
/// reading the record and the entry refuses.
pub fn admit_opaque(arena: &dyn ArenaRead, at: Address, shape: RecordShape, text: Option<TextRef>) -> Result<(), ArenaError> {
    if !shape.interior() {
        return Err(malformed("opaque token kind", u32::from(arena.header_kind(at)?.0)));
    }
    let words = arena.words(at, shape.words)?;
    if let Some(&word) = words.iter().skip(HEADER_WORDS as usize).find(|&&word| word != 0) {
        return Err(malformed("opaque token model word", word));
    }
    let Some(TextRef::Slice { entry, offset, len, .. }) = text else {
        return Err(ArenaError::Unwritable("an opaque token without its text"));
    };
    if offset != 0 || arena.entry_text(entry)?.len() != len as usize {
        return Err(malformed("opaque token text length", len));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::arena::built_image::{built_cell, BuiltImage};
    use crate::arena::{header, ArenaChunks, BuiltWriter, TextRef, CHUNK_WORDS, MAX_BUILT_CHUNKS};
    use crate::slot::ChangedEdges;

    const PAIR: KindId = KindId(7);
    const LEAF: KindId = KindId(8);
    const FORK: KindId = KindId(9);
    const LIST: KindId = KindId(10);
    const TOKEN: KindId = KindId(11);

    /// A pair record holds one child cell, built at word 2; a fork two, at
    /// words 2 and 3; a list the cell naming its run, at word 2; a token
    /// interior its one captured text, at word 2; a leaf is its header.
    fn shape(kind: KindId) -> Option<RecordShape> {
        const PAIR_CELLS: &[CellShape] = &[CellShape { word: 2, run: false, key: "_child", ..CellShape::BARE }];
        const FORK_CELLS: &[CellShape] = &[
            CellShape { word: 2, run: false, key: "_first", ..CellShape::BARE },
            CellShape { word: 3, run: false, key: "_second", ..CellShape::BARE },
        ];
        const LIST_CELLS: &[CellShape] = &[CellShape { word: 2, run: true, key: "_items", ..CellShape::BARE }];
        match kind {
            PAIR => Some(RecordShape { words: 3, cells: PAIR_CELLS, ..RecordShape::BARE }),
            FORK => Some(RecordShape { words: 4, cells: FORK_CELLS, ..RecordShape::BARE }),
            LIST => Some(RecordShape { words: 3, cells: LIST_CELLS, ..RecordShape::BARE }),
            LEAF => Some(RecordShape { words: HEADER_WORDS, cells: &[], ..RecordShape::BARE }),
            TOKEN => Some(RecordShape { words: 3, cells: PAIR_CELLS, slots: &[BodySlot::Cell(0)], own_text: true, ..RecordShape::BARE }),
            _ => None,
        }
    }

    fn cell(at: Address) -> u32 {
        built_cell(at, ChangedEdges::default())
    }

    fn pair(image: &mut BuiltImage, child: Address) -> Address {
        image.record(PAIR, 3, &[(2, cell(child))])
    }

    #[test]
    fn a_kind_s_words_rank_at_compile_time_by_the_place_of_their_cells_in_its_render_body() {
        const CELLS: &[CellShape] = &[CellShape { word: 2, ..CellShape::BARE }, CellShape { word: 3, ..CellShape::BARE }, CellShape { word: 4, ..CellShape::BARE }];
        const SHAPE: RecordShape = RecordShape { words: 6, cells: CELLS, order: &[BodySlot::Cell(1), BodySlot::Count { word: 5, kind: KindId(3), tokens: &[], field: None }, BodySlot::Cell(0), BodySlot::Cell(2), BodySlot::Cell(2)], ..RecordShape::BARE };
        const RANKS: [u32; 6] = {
            let mut ranks = [0; 6];
            SHAPE.rank_words(&mut ranks);
            ranks
        };
        assert_eq!(RANKS, [RecordShape::UNRANKED, RecordShape::UNRANKED, 2, 0, RecordShape::RANKED_TWICE, RecordShape::UNRANKED]);
    }

    #[test]
    fn a_chain_of_records_its_cells_name_is_admitted() {
        let mut image = BuiltImage::new();
        let leaf = image.record(LEAF, HEADER_WORDS, &[]);
        let inner = pair(&mut image, leaf);
        let outer = pair(&mut image, inner);
        assert_eq!(admit(&image, outer, shape), Ok(Vec::new()));
    }

    #[test]
    fn a_built_leaf_cell_is_admitted_by_its_kind_and_its_text() {
        let mut image = BuiltImage::new();
        let entry = image.entry("x");
        let texts = [TextRef::Whole { kind: LEAF, entry }, TextRef::Whole { kind: KindId(40), entry }, TextRef::Slice { kind: LEAF, entry, offset: 0, len: 64 }];
        let [admitted, unknown, past] = texts.map(|text| {
            let leaf = image.text_ref(&text);
            pair(&mut image, leaf)
        });
        assert_eq!(admit(&image, admitted, shape), Ok(Vec::new()));
        assert_eq!(admit(&image, unknown, shape), Err(ArenaError::Malformed { what: "built leaf kind", word: 40 }));
        assert!(matches!(admit(&image, past, shape), Err(ArenaError::Malformed { what: "TextRef slice", .. })));
    }

    #[test]
    fn a_record_whose_side_record_holds_a_malformed_run_is_refused() {
        const RUN: u32 = crate::arena::side::mask::RUN;
        const RECORD_ENTRY: u32 = 1 << 31;
        let mut image = BuiltImage::new();
        let whole = BuiltImage::words(&mut image, &[RUN, 2, RECORD_ENTRY, 0]);
        let cut = BuiltImage::words(&mut image, &[RUN, 1, RECORD_ENTRY]);
        for (side, refusal) in [(whole, RECORD_ENTRY), (cut, RECORD_ENTRY)] {
            let record = image.record(LEAF, HEADER_WORDS, &[(1, side.0)]);
            assert_eq!(admit(&image, record, shape), Err(ArenaError::Malformed { what: "run record entry", word: refusal }));
        }
    }

    #[test]
    fn each_record_s_side_record_is_read_alone_whatever_the_record_before_it_held() {
        use crate::arena::side::mask;
        let mut image = BuiltImage::new();
        let under = BuiltImage::words(&mut image, &[mask::SEPARATOR_KIND, 7]);
        let rows = BuiltImage::words(&mut image, &[mask::NEXT | mask::LEADING, under.0, 0]);
        let alone = BuiltImage::words(&mut image, &[mask::TRAILING, 0]);
        let over_rows = BuiltImage::words(&mut image, &[mask::NEXT, rows.0]);
        let [first, second, refused] = [rows, alone, over_rows].map(|side| image.record(LEAF, HEADER_WORDS, &[(1, side.0)]));
        let admitted = image.record(FORK, 4, &[(2, cell(first)), (3, cell(second))]);
        assert_eq!(admit(&image, admitted, shape), Ok(Vec::new()));
        let after = image.record(FORK, 4, &[(2, cell(first)), (3, cell(refused))]);
        assert_eq!(admit(&image, after, shape), Err(ArenaError::Malformed { what: "side record of rows over another", word: mask::NEXT }));
    }

    /// The walk holds a record its side record marks as an opaque token to
    /// that mark: a kind with an interior, no slot, and a whole entry for its
    /// text.
    #[test]
    fn a_record_marked_as_an_opaque_token_is_admitted_with_its_text_alone() {
        let mut image = BuiltImage::new();
        let entry = image.entry("bf");
        let marked = |image: &mut BuiltImage, len| {
            let text = TextRef::Slice { kind: KindId::BLANK, entry, offset: 0, len };
            let side = SideRecord { at: Some(text), keeps_text: true, opaque_token: true, ..SideRecord::default() };
            side.write(&mut |words| Ok(BuiltImage::words(image, words))).expect("room")
        };
        let (whole, cut) = (marked(&mut image, 2), marked(&mut image, 1));
        let captured = image.text_ref(&TextRef::Whole { kind: KindId::BLANK, entry });
        let opaque = image.record(TOKEN, 3, &[(1, whole.0)]);
        assert_eq!(admit(&image, opaque, shape), Ok(Vec::new()));
        for (kind, words, held, refusal) in [
            (LEAF, HEADER_WORDS, vec![(1, whole.0)], "opaque token kind"),
            (TOKEN, 3, vec![(1, whole.0), (2, cell(captured))], "opaque token model word"),
            (TOKEN, 3, vec![(1, cut.0)], "opaque token text length"),
        ] {
            let record = image.record(kind, words, &held);
            assert!(matches!(admit(&image, record, shape), Err(ArenaError::Malformed { what, .. }) if what == refusal), "{refusal}");
        }
    }

    #[test]
    fn a_record_two_cells_name_is_admitted_once() {
        let mut image = BuiltImage::new();
        let leaf = image.record(LEAF, HEADER_WORDS, &[]);
        let shared = image.record(FORK, 4, &[(2, cell(leaf)), (3, cell(leaf))]);
        assert_eq!(admit(&image, shared, shape), Ok(Vec::new()));
    }

    #[test]
    fn a_record_is_admitted_whatever_chunks_the_records_and_runs_its_cells_name_lie_in() {
        let mut image = BuiltImage::new();
        let holders = image.open_chunk();
        image.open_chunk();
        let leaf = image.record(LEAF, HEADER_WORDS, &[]);
        let long = image.run(&vec![cell(leaf); CHUNK_WORDS as usize]);
        let short = image.run(&[cell(leaf), cell(leaf)]);
        let held = [
            image.record_in(holders, PAIR, 3, &[(2, cell(leaf))]),
            image.record_in(holders, LIST, 3, &[(2, long)]),
            image.record_in(holders, LIST, 3, &[(2, short)]),
        ];
        assert!(Address(long >> 2).chunk() > leaf.chunk() && Address(short >> 2).chunk() > leaf.chunk());
        for holder in held {
            assert!(holder.chunk() < leaf.chunk());
            assert_eq!(admit(&image, holder, shape), Ok(Vec::new()));
        }
    }

    #[test]
    fn a_holder_in_a_chunk_whose_number_came_back_is_admitted_over_a_child_in_a_later_numbered_chunk() {
        let mut chunks = ArenaChunks::new(shape);
        for _ in 1..MAX_BUILT_CHUNKS - 1 {
            chunks.alloc_words(1).expect("a fresh number");
        }
        let mut writer = BuiltWriter::new(&mut chunks);
        let leaf = writer.record(&[header(LEAF, 0), 0], false).expect("placed");
        let mut writer = BuiltWriter::new(&mut chunks);
        let holder = writer.record(&[header(PAIR, 0), 0, cell(leaf)], true).expect("placed");
        assert!(holder.chunk() < leaf.chunk(), "the holder's chunk took a number freed before the child's chunk opened");
        assert_eq!(admit(&chunks, holder, shape), Ok(Vec::new()));
    }

    #[test]
    fn a_chain_of_cells_returning_to_a_record_on_it_is_refused() {
        let mut image = BuiltImage::new();
        let first = image.record(LEAF, HEADER_WORDS, &[]);
        let inner = Address(first.0 + HEADER_WORDS);
        let outer = Address(inner.0 + 3);
        assert_eq!(pair(&mut image, outer), inner);
        assert_eq!(pair(&mut image, inner), outer);
        assert_eq!(admit(&image, outer, shape), Err(ArenaError::Malformed { what: "child record address", word: outer.0 }), "the inner record names the outer one: a cycle");
        let own = Address(outer.0 + 3);
        assert_eq!(pair(&mut image, own), own);
        assert_eq!(admit(&image, own, shape), Err(ArenaError::Malformed { what: "child record address", word: own.0 }), "a record that names itself");
        let holders = image.open_chunk();
        image.open_chunk();
        let list = BuiltImage::address(holders, 0);
        let run = image.run(&[cell(first), cell(list)]);
        assert_eq!(image.record_in(holders, LIST, 3, &[(2, run)]), list);
        assert_eq!(admit(&image, list, shape), Err(ArenaError::Malformed { what: "child record address", word: list.0 }), "a list whose item names its holder");
    }

    #[test]
    fn a_record_of_a_kind_with_no_shape_is_refused() {
        let mut image = BuiltImage::new();
        let unknown = image.record(KindId(99), HEADER_WORDS, &[]);
        assert_eq!(admit(&image, unknown, shape), Err(ArenaError::Malformed { what: "record kind", word: 99 }));
        let holder = pair(&mut image, unknown);
        assert_eq!(admit(&image, holder, shape), Err(ArenaError::Malformed { what: "record kind", word: 99 }));
    }
}
