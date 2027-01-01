//! What a sink that keeps `RenderSink`'s default methods gets from them.

use semmetree_core::layout::BaseSlice;
use semmetree_core::layout_kinds::LayoutKinds;
use semmetree_core::options::{EdgeArm, Side};
use semmetree_core::render::{JoinArm, RenderResult, RenderSink};
use semmetree_core::types::{ItemIndex, KindId, SiteId};

#[derive(Default)]
struct Recorder {
    pending: JoinArm,
    writes: Vec<(String, JoinArm)>,
    joins_after: Option<usize>,
}

impl RenderSink for Recorder {
    fn text_bytes(&mut self, s: &[u8]) -> RenderResult {
        if !s.is_empty() {
            let arm = std::mem::take(&mut self.pending);
            self.writes.push((String::from_utf8_lossy(s).into_owned(), arm));
        }
        Ok(())
    }
    fn join_arm(&mut self, arm: JoinArm) {
        self.pending = self.pending.or(arm);
    }
    fn joins_next(&mut self) {
        self.joins_after = Some(self.writes.len());
    }
    fn site(&mut self, _: KindId) {}
    fn site_at(&mut self, _: SiteId) {}
    fn edge(&mut self, _: KindId, _: Side, _: Option<EdgeArm>) {}
    fn root_edge(&mut self, _: KindId, _: Side, _: Option<EdgeArm>, _: bool) {}
    fn seam(&mut self, _: LayoutKinds) {}
    fn indent(&mut self) {}
    fn dedent(&mut self, _: LayoutKinds) {}
    fn ends_line(&self) -> bool {
        false
    }
    fn hold_line_comment(&mut self, render: &mut semmetree_core::render::SideRender<'_>) -> semmetree_core::render::RenderResult {
        render(self, semmetree_core::render::SideEntries::All)
    }
    fn defer_trailing(&mut self, render: &mut semmetree_core::render::SideRender<'_>) -> Result<bool, semmetree_core::render::RenderError> {
        render(self, semmetree_core::render::SideEntries::All).map(|()| false)
    }
    fn seat_trailing(&mut self) -> RenderResult {
        Ok(())
    }
    fn splice(&mut self, _: BaseSlice<'_>, body: &mut dyn FnMut(&mut dyn RenderSink) -> RenderResult) -> RenderResult {
        body(self)
    }
    fn splice_slot(&mut self, _: BaseSlice<'_>, _: &str, _: ItemIndex, body: &mut dyn FnMut(&mut dyn RenderSink) -> RenderResult) -> RenderResult {
        body(self)
    }
}

#[test]
fn a_verbatim_write_says_its_last_token_joins_what_follows() {
    let mut sink = Recorder::default();
    sink.verbatim(Some(b" "), b"a+", Some(b"")).unwrap();
    assert_eq!(sink.writes, vec![(" a+".to_owned(), JoinArm::NONE)]);
    assert_eq!(sink.joins_after, Some(1));
}

#[test]
fn an_empty_verbatim_write_says_nothing_about_the_write_after_it() {
    let mut sink = Recorder::default();
    sink.verbatim(None, b"", None).unwrap();
    sink.text_bytes(b"+").unwrap();
    assert_eq!(sink.writes, vec![("+".to_owned(), JoinArm::NONE)]);
    assert_eq!(sink.joins_after, None);
}
