//! Views: one `View` over any slot shape with the template's literal text
//! around it, one `ListView` over any item sequence with the separator parts, head and
//! tail spacing, and the list's own template.

use semmetree_core::spacing::SeamStrength;
use semmetree_core::KindId;
use semmetree_core::layout_kinds::LayoutKinds;

use semmetree_core::render::{render_to_string, Render, RenderResult, RenderSink, WhitespaceTable};
use semmetree_core::options::{ResolvedOptions, SiteSpec};
use semmetree_core::spacing::{SpacingWriter, WordMatcher};
use semmetree_core::output::{GapFacts, ListPlace, Output};
use semmetree_core::view::{ListView, SeparatorSpacing, SlotItems, View, NO_ITEMS};
use semmetree_core::SlotValue;

const TIGHT: KindId = KindId(1);
const SPACE: KindId = KindId(2);
const NEWLINE: KindId = KindId(3);
const BLANK: KindId = KindId(4);
const INDENT: KindId = KindId(5);
const DEDENT: KindId = KindId(6);
fn text_of(kind: KindId) -> &'static str {
    match kind {
        TIGHT => "",
        SPACE => " ",
        NEWLINE => "\n",
        BLANK => "\n\n",
        INDENT | DEDENT => "\n",
        _ => "",
    }
}
const TABLE: WhitespaceTable = WhitespaceTable {
    text_of,
    indent: INDENT,
    dedent: DEDENT, leaf_edges: &[], gaps: &[(1, KindId(1)), (2, KindId(2)), (8, KindId(3)), (16, KindId(4))]
};

fn rt(value: &dyn Render) -> String {
    render_to_string(value, WordMatcher::default_ident(), &TABLE, "    ").unwrap()
}

/// Two spacing sites, both resolved to a newline at declared strength: what
/// a list's head and tail flanks read through the options the writer holds.
fn rt_with_sites(value: &dyn Render) -> String {
    static SITES: &[SiteSpec] = &[
        SiteSpec { default_arm: NEWLINE, strength: SeamStrength::Declared },
        SiteSpec { default_arm: NEWLINE, strength: SeamStrength::Declared },
    ];
    let options = ResolvedOptions {
        spacing: ResolvedOptions::default_spacing(SITES),
        sites: SITES,
        ..ResolvedOptions::default()
    };
    let mut out = Vec::new();
    let mut w = SpacingWriter::new(&mut out, WordMatcher::default_ident())
        .with_table(&TABLE)
        .with_indent("    ")
        .with_options(&options);
    value.render(&mut w).unwrap();
    w.finish().unwrap();
    String::from_utf8(out).unwrap()
}

struct Word(&'static str);
impl Render for Word {
    fn render(&self, w: &mut dyn RenderSink) -> RenderResult {
        w.text(self.0)
    }
}

fn node(s: &'static str) -> SlotValue<Word> {
    SlotValue::Node(Word(s))
}

#[test]
fn a_present_optional_writes_prefix_value_suffix() {
    let slot = Some(node("T"));
    assert_eq!(rt(&View::new(&slot, "->{}")), "->T");
    assert_eq!(rt(&View::new(&slot, "{}")), "T");
    assert_eq!(rt(&View::new(&slot, "<{}>")), "<T>");
}

#[test]
fn a_missing_optional_writes_nothing_flanks_included() {
    let slot: Option<SlotValue<Word>> = None;
    assert_eq!(rt(&View::new(&slot, "->{}")), "");
}

#[test]
fn a_required_slot_is_render_on_its_own() {
    assert_eq!(rt(&node("x")), "x");
}

#[test]
fn an_optional_reference_is_a_slot() {
    let owned = node("v");
    let slot: Option<&SlotValue<Word>> = Some(&owned);
    assert_eq!(rt(&View::new(slot, "={}")), "=v");
    let none: Option<&SlotValue<Word>> = None;
    assert_eq!(rt(&View::new(none, "={}")), "");
}

#[test]
fn a_boolean_writes_its_placeholder_free_template_when_true() {
    assert_eq!(rt(&View::new(&Some(true), "[^+*?]+")), "[^+*?]+");
    assert_eq!(rt(&View::new(&Some(false), "[^+*?]+")), "");
    assert_eq!(rt(&View::new(&None::<bool>, "[^+*?]+")), "");
}

#[test]
fn text_slots_write_their_text_even_when_empty() {
    assert_eq!(rt(&View::new(&Some(String::new()), "'{}'")), "''");
    assert_eq!(rt(&View::new(&Some("s".to_string()), "'{}'")), "'s'");
    assert_eq!(rt(&View::new(&None::<String>, "'{}'")), "");
    assert_eq!(rt(&View::new(&"t".to_string(), "{}")), "t");
}

#[test]
fn braces_are_escaped_as_in_write() {
    let slot = Some(node("b"));
    assert_eq!(rt(&View::new(&slot, "{{{}}}")), "{b}");
    assert_eq!(rt(&View::new(&slot, "{{}}{}")), "{}b");
    assert_eq!(rt(&View::new(&true, "{{}}")), "{}");
}

#[test]
fn presence_follows_the_slot_shape() {
    assert!(View::new(&Some(node("x")), "{}").is_present());
    assert!(!View::new(&None::<SlotValue<Word>>, "{}").is_present());
    assert!(!View::new(&false, "kw").is_present());
    assert!(View::new(&true, "kw").is_present());
    let items = [node("a")];
    assert!(list(&items, TIGHT, "", TIGHT, false, false).is_present());
    assert!(!list(&[], TIGHT, "", TIGHT, false, false).is_present());
}

fn stamped(kind: KindId) -> SeparatorSpacing {
    SeparatorSpacing { stamped: Some(kind), site: None }
}

fn list<'a>(
    items: &'a [SlotValue<Word>],
    before: KindId,
    token: &'a str,
    after: KindId,
    leading: bool,
    trailing: bool,
) -> ListView<'a, &'a [SlotValue<Word>]> {
    list_of(items, before, token, after, leading, trailing)
}

fn list_of<'a, R: Render>(
    items: &'a [SlotValue<R>],
    before: KindId,
    token: &'a str,
    after: KindId,
    leading: bool,
    trailing: bool,
) -> ListView<'a, &'a [SlotValue<R>]> {
    ListView {
        items,
        template: "{}",
        before: stamped(before),
        token,
        after: stamped(after),
        leading: if leading { semmetree_core::view::Leading::Written } else { semmetree_core::view::Leading::No },
        trailing: if trailing { semmetree_core::view::Trailing::Always } else { semmetree_core::view::Trailing::No },
        head: None,
        tail: None,
        units: None,
        join: semmetree_core::render::JoinArm::NONE,
    }
}

#[test]
fn between_items_writes_before_token_after() {
    let items = [node("a"), node("b"), node("c")];
    assert_eq!(
        rt(&list(&items, TIGHT, ",", SPACE, false, false)),
        "a, b, c"
    );
    assert_eq!(
        rt(&list(&items, SPACE, "|", SPACE, false, false)),
        "a | b | c"
    );
    assert_eq!(
        rt(&list(&items, TIGHT, "", NEWLINE, false, false)),
        "a\nb\nc"
    );
    // "a"/"b"/"c" are each their own token with no separator: the writer
    // still inserts the lexically required space at that word/word seam.
    assert_eq!(rt(&list(&items, TIGHT, "", TIGHT, false, false)), "a b c");
    // Punctuation items have no word-hazard, so a wrongly-spaced TIGHT
    // separator would show up as "( )" instead of "()".
    let punct = [node("("), node(")")];
    assert_eq!(rt(&list(&punct, TIGHT, "", TIGHT, false, false)), "()");
}

#[test]
fn a_leading_flank_writes_token_then_after_only() {
    let items = [node("A"), node("B")];
    assert_eq!(rt(&list(&items, SPACE, "|", SPACE, true, false)), "| A | B");
    assert_eq!(rt(&list(&items, TIGHT, ",", TIGHT, true, false)), ",A,B");
}

#[test]
fn a_trailing_flank_writes_before_then_token_only() {
    let items = [node("a"), node("b")];
    assert_eq!(rt(&list(&items, TIGHT, ",", SPACE, false, true)), "a, b,");
    assert_eq!(rt(&list(&items, SPACE, "|", SPACE, false, true)), "a | b |");
}

#[test]
fn both_flanks_are_independent() {
    let items = [node("a")];
    assert_eq!(rt(&list(&items, TIGHT, ";", TIGHT, true, true)), ";a;");
    assert_eq!(rt(&list(&items, TIGHT, ",", SPACE, true, true)), ", a,");
}

/// An item whose trailing side ends with a blank line, after a line comment
/// when it has one.
struct SetApart {
    text: &'static str,
    comment: bool,
}

impl Render for SetApart {
    fn render(&self, w: &mut dyn RenderSink) -> RenderResult {
        w.text(self.text)?;
        if self.comment {
            w.text(" // c")?;
            w.hold_line_end(semmetree_core::render::LineHold::Terminated);
        }
        w.trivia_seam(semmetree_core::layout_kinds::LayoutKinds::BLANKLINE);
        Ok(())
    }
}

fn set_apart(text: &'static str, comment: bool) -> SlotValue<SetApart> {
    SlotValue::Node(SetApart { text, comment })
}

#[test]
fn a_blank_line_after_an_item_goes_after_its_separator() {
    let items = [set_apart("a", false), set_apart("b", false)];
    assert_eq!(rt(&list_of(&items, TIGHT, ",", SPACE, false, false)), "a,\n\nb");
    assert_eq!(rt(&list_of(&items, TIGHT, ",", SPACE, false, true)), "a,\n\nb,");
}

#[test]
fn a_separator_after_a_line_comment_and_a_blank_line_starts_its_own_line() {
    let items = [set_apart("a", true), set_apart("b", false)];
    assert_eq!(rt(&list_of(&items, TIGHT, ",", SPACE, false, false)), "a // c\n,\n\nb");
    assert_eq!(rt(&list_of(&items, SPACE, "|", SPACE, false, false)), "a // c\n|\n\nb");
}

#[test]
fn a_blank_line_stays_before_a_separator_that_opens_the_item_after_it() {
    let items = [set_apart("a", false), set_apart("b", true), set_apart("c", false)];
    let list = ListView { leading: semmetree_core::view::Leading::OpensItems, ..list_of(&items, SPACE, "|", SPACE, false, false) };
    assert_eq!(rt(&list), "| a\n\n| b // c\n\n| c");
}

#[test]
fn a_blank_line_goes_after_a_separator_that_ends_an_item_in_another_slot_too() {
    let items = [set_apart("a", false), set_apart("b", false)];
    assert_eq!(rt(&list_of(&items, TIGHT, ",", SPACE, true, false)), ", a,\n\nb");
}

#[test]
fn a_leading_separator_is_written_as_its_list_asks_for_it() {
    use semmetree_core::{types::Delimiter, view::Leading};
    for (delimiter, asked) in [(None, false), (Some(Delimiter::TRAILING), false), (Some(Delimiter::LEADING), true)] {
        for leading in [Leading::Written, Leading::OpensItems] {
            assert_eq!(leading.if_asked(delimiter), if asked { leading } else { Leading::No });
        }
    }
}

#[test]
fn a_last_item_drops_its_blank_line_and_keeps_its_comments_line_end() {
    let closed = |comment: bool, trailing: bool| {
        let items = [set_apart("a", comment)];
        rt(&ListView { template: "[{}]", ..list_of(&items, TIGHT, ",", SPACE, false, trailing) })
    };
    assert_eq!(closed(false, false), "[a]");
    assert_eq!(closed(false, true), "[a,]");
    assert_eq!(closed(true, false), "[a // c\n]");
    assert_eq!(closed(true, true), "[a // c\n,]");
}

/// A list between two quotes on an indented line of its own, the first quote
/// followed by `opening`, which its template requires.
struct Quoted<'a, L: SlotItems>(LayoutKinds, ListView<'a, L>);
impl<L: SlotItems> Render for Quoted<'_, L> {
    fn render(&self, w: &mut dyn RenderSink) -> RenderResult {
        w.text("{")?;
        w.indent();
        w.seam(LayoutKinds::NEWLINE);
        w.text("\"")?;
        w.seam(self.0);
        self.1.render(w)?;
        w.text("\"")?;
        w.dedent(LayoutKinds::NEWLINE);
        w.text("}")
    }
}

#[test]
fn items_with_no_gap_between_them_keep_their_line_breaks_as_content() {
    let none = SeparatorSpacing { stamped: None, site: None };
    let quoted = |opening: LayoutKinds, items: &[SlotValue<Word>], after: SeparatorSpacing| {
        rt(&Quoted(opening, ListView { before: none, after, ..list(items, TIGHT, "", TIGHT, false, false) }))
    };
    let tight = LayoutKinds::TIGHT;
    assert_eq!(quoted(tight, &[node("a\n"), node("b")], none), "{\n    \"a\nb\"\n}");
    assert_eq!(quoted(tight, &[node("\n"), node("b\n")], none), "{\n    \"\nb\n\"\n}", "an item that is only a line break, and one before the closing quote");
    assert_eq!(quoted(LayoutKinds::NEWLINE, &[node("a"), node("b")], none), "{\n    \"\nab\"\n}", "a line break the opening quote requires");
    assert_eq!(quoted(tight, &[node("a\n"), node("b")], stamped(NEWLINE)), "{\n    \"a\n    b\"\n}", "with a gap of its own, the next item starts an indented line");
}

/// A list its parent opens with a quote on an indented line and ends without
/// one: a gap and a word follow it.
struct Followed<'a>(&'a [SlotValue<Word>], LayoutKinds);
impl Render for Followed<'_> {
    fn render(&self, w: &mut dyn RenderSink) -> RenderResult {
        let none = SeparatorSpacing { stamped: None, site: None };
        w.text("{")?;
        w.indent();
        w.seam(LayoutKinds::NEWLINE);
        w.text("\"")?;
        w.seam(LayoutKinds::TIGHT);
        ListView { before: none, after: none, ..list(self.0, TIGHT, "", TIGHT, false, false) }.render(w)?;
        w.seam(self.1);
        w.text("then")?;
        w.dedent(LayoutKinds::NEWLINE);
        w.text("}")
    }
}

#[test]
fn a_list_with_no_gap_between_its_items_leaves_the_gap_after_it_to_its_parent() {
    let followed = |items: &[SlotValue<Word>], gap: LayoutKinds| rt(&Followed(items, gap));
    assert_eq!(followed(&[node("a"), node("b")], LayoutKinds::SPACE), "{\n    \"ab then\n}");
    assert_eq!(followed(&[node("a"), node("b")], LayoutKinds::NEWLINE), "{\n    \"ab\n    then\n}");
    assert_eq!(followed(&[node("a"), node("b\n")], LayoutKinds::NEWLINE), "{\n    \"ab\n    then\n}", "a last item that ends the line itself");
    assert_eq!(followed(&[node("a"), node("")], LayoutKinds::NEWLINE), "{\n    \"a\n    then\n}", "a last item that writes nothing");
}

#[test]
fn a_single_item_writes_no_separator() {
    let items = [node("only")];
    assert_eq!(rt(&list(&items, TIGHT, ",", SPACE, false, false)), "only");
}

#[test]
fn an_empty_list_writes_nothing_even_with_flanks_head_tail_and_template() {
    let items: [SlotValue<Word>; 0] = [];
    let view = ListView {
        items: &items,
        template: "in{}",
        before: stamped(TIGHT),
        token: ",",
        after: stamped(SPACE),
        leading: semmetree_core::view::Leading::Written,
        trailing: semmetree_core::view::Trailing::Always,
        head: Some(semmetree_core::types::SiteId(0)),
        tail: Some(semmetree_core::types::SiteId(1)),
        units: None,
        join: semmetree_core::render::JoinArm::NONE,
    };
    assert_eq!(rt_with_sites(&view), "");
    let none = ListView {
        items: NO_ITEMS,
        template: "in{}",
        before: stamped(TIGHT),
        token: ",",
        after: stamped(TIGHT),
        leading: semmetree_core::view::Leading::No,
        trailing: semmetree_core::view::Trailing::No,
        head: None,
        tail: None,
        units: None,
        join: semmetree_core::render::JoinArm::NONE,
    };
    assert_eq!(rt(&none), "");
}

#[test]
fn template_is_outside_head_and_tail() {
    let items = [node("a"), node("b")];
    let view = ListView {
        items: &items,
        template: "{{{}}}",
        before: stamped(TIGHT),
        token: ",",
        after: stamped(TIGHT),
        leading: semmetree_core::view::Leading::No,
        trailing: semmetree_core::view::Trailing::No,
        head: Some(semmetree_core::types::SiteId(0)),
        tail: Some(semmetree_core::types::SiteId(1)),
        units: None,
        join: semmetree_core::render::JoinArm::NONE,
    };
    assert_eq!(rt_with_sites(&view), "{\na,b\n}");
}

#[test]
fn optional_elements_still_take_separators() {
    let items = [None, None, Some(node("a"))];
    let view = ListView {
        items: &items,
        template: "{}",
        before: stamped(TIGHT),
        token: ",",
        after: stamped(TIGHT),
        leading: semmetree_core::view::Leading::No,
        trailing: semmetree_core::view::Trailing::No,
        head: None,
        tail: None,
        units: None,
        join: semmetree_core::render::JoinArm::NONE,
    };
    assert_eq!(rt(&view), ",,a");
}

/// Items made on demand, as a record's run hands out a view per item cell:
/// no slice of items exists for the list to borrow.
#[derive(Debug, Clone, Copy)]
struct Spelled(&'static [&'static str]);

impl semmetree_core::view::SlotItems for Spelled {
    type Item = SlotValue<Word>;
    fn count(&self) -> usize {
        self.0.len()
    }
    fn item(&self, index: usize) -> Option<SlotValue<Word>> {
        self.0.get(index).map(|&text| node(text))
    }
}

impl std::fmt::Debug for Word {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(self.0)
    }
}

fn spelled_list<L: semmetree_core::view::SlotItems>(items: L) -> ListView<'static, L> {
    ListView {
        items,
        template: "[{}]",
        before: stamped(TIGHT),
        token: ",",
        after: stamped(SPACE),
        leading: semmetree_core::view::Leading::No,
        trailing: semmetree_core::view::Trailing::Always,
        head: None,
        tail: None,
        units: None,
        join: semmetree_core::render::JoinArm::NONE,
    }
}

#[test]
fn a_list_over_items_made_on_demand_renders_as_over_a_slice() {
    let slice = [node("a"), node("b"), node("c")];
    assert_eq!(rt(&spelled_list(Spelled(&["a", "b", "c"]))), rt(&spelled_list(&slice)));
    assert_eq!(rt(&spelled_list(Spelled(&["a", "b", "c"]))), "[a, b, c,]");
    assert_eq!(rt(&spelled_list(Spelled(&[]))), "");
}

#[test]
fn a_separator_with_no_stamp_resolves_its_site_and_a_stamped_one_keeps_its_arm() {
    let items = [node("a"), node("b")];
    let site = Some(semmetree_core::types::SiteId(0));
    let unset = ListView { after: SeparatorSpacing { stamped: None, site }, ..list(&items, TIGHT, ",", SPACE, false, false) };
    assert_eq!(rt_with_sites(&unset), "a,\nb");
    let set = ListView { after: SeparatorSpacing { stamped: Some(SPACE), site }, ..unset };
    assert_eq!(rt_with_sites(&set), "a, b");
}

#[derive(Default)]
struct Calls(Vec<String>, Vec<bool>);

impl Output for Calls {
    const LAYS_OUT: bool = true;
    fn text(&mut self, s: &[u8]) {
        self.0.push(String::from_utf8_lossy(s).into_owned());
    }
    fn exact(&mut self, s: &[u8]) {
        self.text(s);
    }
    fn gap(&mut self, _: &[u8], facts: GapFacts) {
        self.1.push(facts.explicit);
    }
    fn indent(&mut self, _: &str, _: usize) {}
    fn list_open(&mut self) {
        self.0.push("open".to_string());
    }
    fn list_gap(&mut self, place: ListPlace, _: bool) {
        self.0.push(format!("{place:?}"));
    }
    fn list_close(&mut self) {
        self.0.push("close".to_string());
    }
    fn trailing_if_broken(&mut self, _: &str, _: bool) {}
    fn finish(&mut self) {}
}

#[test]
fn a_list_reports_where_it_opens_separates_and_closes() {
    let items = [node("a"), node("b")];
    let mut out = Calls::default();
    let mut w = SpacingWriter::new(&mut out, WordMatcher::default_ident()).with_table(&TABLE);
    ListView { template: "({})", ..list(&items, TIGHT, ",", SPACE, false, false) }.render(&mut w).unwrap();
    w.finish().unwrap();
    assert_eq!(out.0, ["(", "open", "Head", "a", ",", "AfterSeparator", "b", "Tail", "close", ")"]);
}

#[test]
fn a_gap_is_explicit_when_its_arm_was_named_or_stamped() {
    static SITES: &[SiteSpec] = &[SiteSpec { default_arm: SPACE, strength: SeamStrength::Declared }];
    let items = [node("a"), node("b")];
    let explicit = |after: SeparatorSpacing, options: &ResolvedOptions| {
        let mut out = Calls::default();
        let mut w = SpacingWriter::new(&mut out, WordMatcher::default_ident()).with_table(&TABLE).with_options(options);
        ListView { after, before: SeparatorSpacing { stamped: None, site: None }, ..list(&items, TIGHT, ",", SPACE, false, false) }
            .render(&mut w)
            .unwrap();
        w.finish().unwrap();
        out.1
    };
    let defaults = ResolvedOptions { spacing: ResolvedOptions::default_spacing(SITES), sites: SITES, ..ResolvedOptions::default() };
    let mut named = defaults.clone();
    named.set_arm(semmetree_core::types::SiteId(0), SPACE);
    let site = SeparatorSpacing { stamped: None, site: Some(semmetree_core::types::SiteId(0)) };
    let stamped = SeparatorSpacing { stamped: Some(SPACE), site: site.site };
    assert_eq!(explicit(site, &defaults), [false]);
    assert_eq!(explicit(site, &named), [true]);
    assert_eq!(explicit(stamped, &defaults), [true]);
}
