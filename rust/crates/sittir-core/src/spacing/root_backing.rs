//! Experiment for a default render with private destinations. A template
//! supplies the actual destination at each occurrence. A kind alone cannot
//! distinguish two equal leaves. No destination is kept after publication.

use super::{SpacingWriter, WordMatcher};
use crate::arena::{ArenaChunks, ArenaError, ArenaRead, TextRef, count::Held};
use crate::render::{RenderError, RenderResult, RenderSink};
use crate::types::KindId;

struct Body {
    kind: KindId,
    text: Option<TextRef>,
}

impl Body {
    fn new(kind: u16) -> Self {
        Self {
            kind: KindId(kind),
            text: None,
        }
    }
}

struct Change<'a> {
    body: &'a mut Body,
    start: u32,
    end: u32,
}

struct Draft<'out, 'a> {
    writer: SpacingWriter<'out>,
    changes: Vec<Change<'a>>,
    waiting: Vec<usize>,
}

fn refusal(reason: &'static str) -> RenderError {
    RenderError::Record(ArenaError::Unwritable(reason))
}

impl<'a> Draft<'_, 'a> {
    fn position(&self) -> Result<u32, RenderError> {
        u32::try_from(self.writer.inner.len()).map_err(|_| RenderError::Record(ArenaError::Full))
    }

    fn body(
        &mut self,
        body: &'a mut Body,
        write: impl FnOnce(&mut Self) -> RenderResult,
    ) -> RenderResult {
        let id = self.changes.len();
        self.changes.push(Change {
            body,
            start: 0,
            end: 0,
        });
        self.waiting.push(id);
        write(self)?;
        let end = self.position()?;
        if self.waiting.last() == Some(&id) {
            self.waiting.pop();
            self.changes[id].start = end;
        }
        self.changes[id].end = end;
        Ok(())
    }

    /// The writer may have inserted spacing before a terminal. Start its
    /// span after that gap. Reject deferred or rewritten text in this probe.
    fn emit(&mut self, bytes: &[u8]) -> RenderResult {
        let before = self.writer.inner.len();
        self.writer.text_bytes(bytes)?;
        if !bytes.is_empty() {
            let Some(gap) = self.writer.inner[before..].strip_suffix(bytes) else {
                return Err(refusal("terminal did not reach the output unchanged"));
            };
            let offset = u32::try_from(before + gap.len())
                .map_err(|_| RenderError::Record(ArenaError::Full))?;
            for id in self.waiting.drain(..) {
                self.changes[id].start = offset;
            }
        }
        Ok(())
    }
}

fn publish<'a>(
    arena: &mut ArenaChunks,
    root: &mut Body,
    render: impl FnOnce(&ArenaChunks, &mut Draft<'_, 'a>) -> RenderResult,
) -> RenderResult {
    let mut bytes = Vec::new();
    let mut draft = Draft {
        writer: SpacingWriter::new(&mut bytes, WordMatcher::default_ident()),
        changes: Vec::new(),
        waiting: Vec::new(),
    };
    render(arena, &mut draft)?;
    draft.writer.finish()?;
    draft.position()?;
    let changes = draft.changes;
    let text = std::str::from_utf8(&bytes).map_err(|_| refusal("unresolved output encoding"))?;
    for change in &changes {
        if text
            .get(change.start as usize..change.end as usize)
            .is_none()
        {
            return Err(refusal("invalid body span"));
        }
    }
    let entry = arena.read_source(text).map_err(RenderError::Record)?;
    if let Some(old) = root.text {
        if let Err(error) = arena.release(Held::Text(old.entry()), false) {
            arena
                .release(Held::Text(entry), false)
                .map_err(RenderError::Record)?;
            return Err(RenderError::Record(error));
        }
    }
    for Change { body, start, end } in changes {
        body.text = Some(TextRef::Slice {
            kind: body.kind,
            entry,
            offset: start,
            len: end - start,
        });
    }
    root.text = Some(TextRef::Whole {
        kind: root.kind,
        entry,
    });
    Ok(())
}

#[test]
fn a_built_root_owns_each_finished_output_and_failure_preserves_the_previous_one() {
    let mut arena = ArenaChunks::new(|_| None);
    let (mut root, mut pair, mut left, mut right) =
        (Body::new(1), Body::new(2), Body::new(3), Body::new(3));
    publish(&mut arena, &mut root, |_, draft| {
        draft.emit(b"let")?;
        draft.body(&mut pair, |draft| {
            draft.body(&mut left, |draft| draft.emit("é".as_bytes()))?;
            draft.emit(b"+")?;
            draft.body(&mut right, |draft| draft.emit("é".as_bytes()))
        })
    })
    .expect("first render");
    let first = root.text.expect("root");
    let entry = first.entry();
    assert_eq!(arena.text_of(first), Ok("let é+é".as_bytes()));
    assert_eq!(
        pair.text,
        Some(TextRef::Slice {
            kind: pair.kind,
            entry,
            offset: 4,
            len: 5
        })
    );
    assert_eq!(
        left.text,
        Some(TextRef::Slice {
            kind: left.kind,
            entry,
            offset: 4,
            len: 2
        })
    );
    assert_eq!(
        right.text,
        Some(TextRef::Slice {
            kind: right.kind,
            entry,
            offset: 7,
            len: 2
        })
    );
    let before = [root.text, pair.text, left.text, right.text];
    let refused = publish(&mut arena, &mut root, |_, draft| {
        draft.body(&mut left, |draft| draft.emit(b"changed"))?;
        Err(RenderError::Measured)
    });
    assert!(refused.is_err());
    assert_eq!([root.text, pair.text, left.text, right.text], before);
    assert_eq!(arena.text_of(first), Ok("let é+é".as_bytes()));
    let old_right = right.text.expect("right");
    publish(&mut arena, &mut root, |old, draft| {
        draft.emit(b"let")?;
        draft.body(&mut pair, |draft| {
            draft.body(&mut left, |draft| draft.emit(b"longer"))?;
            draft.emit(b"+")?;
            draft.body(&mut right, |draft| {
                draft.emit(old.text_of(old_right).map_err(RenderError::Record)?)
            })
        })
    })
    .expect("second render");
    assert!(arena.freed(entry.chunk()));
    let last = root.text.expect("new root");
    assert_eq!(arena.text_of(last), Ok("let longer+é".as_bytes()));
    assert_eq!(
        arena.text_of(pair.text.expect("new pair")),
        Ok("longer+é".as_bytes())
    );
    assert_eq!(
        right.text,
        Some(TextRef::Slice {
            kind: right.kind,
            entry: last.entry(),
            offset: 11,
            len: 2
        })
    );
    arena
        .release(Held::Text(last.entry()), false)
        .expect("root release");
    assert!(arena.freed(last.entry().chunk()));
}

#[test]
fn a_private_input_can_be_replaced_after_an_invalid_output_is_refused() {
    let mut arena = ArenaChunks::new(|_| None);
    let entry = arena.read_source("old  value").expect("read");
    let (mut root, mut leaf, mut empty) = (Body::new(1), Body::new(2), Body::new(3));
    root.text = Some(TextRef::Whole {
        kind: root.kind,
        entry,
    });
    let original = TextRef::Slice {
        kind: leaf.kind,
        entry,
        offset: 5,
        len: 5,
    };
    leaf.text = Some(original);
    let refused = publish(&mut arena, &mut root, |_, draft| {
        draft.body(&mut leaf, |draft| draft.emit(&[0xff]))
    });
    assert!(refused.is_err());
    assert_eq!(leaf.text, Some(original));
    assert_eq!(
        arena.text_of(root.text.expect("original root")),
        Ok(b"old  value".as_slice())
    );
    publish(&mut arena, &mut root, |old, draft| {
        draft.emit(b"renamed")?;
        draft.body(&mut leaf, |draft| {
            draft.emit(old.text_of(original).map_err(RenderError::Record)?)
        })?;
        draft.body(&mut empty, |draft| draft.emit(b""))
    })
    .expect("render from a private input");
    assert!(arena.freed(entry.chunk()));
    let output = root.text.expect("rendered root");
    assert_eq!(arena.text_of(output), Ok(b"renamed value".as_slice()));
    assert_eq!(
        leaf.text,
        Some(TextRef::Slice {
            kind: leaf.kind,
            entry: output.entry(),
            offset: 8,
            len: 5
        })
    );
    assert_eq!(
        empty.text,
        Some(TextRef::Slice {
            kind: empty.kind,
            entry: output.entry(),
            offset: 13,
            len: 0
        })
    );
    arena
        .release(Held::Text(output.entry()), false)
        .expect("root release");
    assert!(arena.freed(output.entry().chunk()));
}
