//! Lists laid out by width: what a `BreakOutput` does with the list calls a
//! `ListView` makes through the writer.

use semmetree_core::break_output::BreakOutput;
use semmetree_core::layout_kinds::LayoutKinds;
use semmetree_core::options::{ResolvedOptions, SiteSpec};
use semmetree_core::render::{Render, RenderResult, RenderSink, WhitespaceTable};
use semmetree_core::spacing::{SeamStrength, SpacingWriter, WordMatcher};
use semmetree_core::types::{KindId, SiteId};
use semmetree_core::view::{ListView, SeparatorSpacing, Trailing};
use semmetree_core::SlotValue;

const TIGHT: KindId = KindId(1);
const SPACE: KindId = KindId(2);
const NEWLINE: KindId = KindId(3);
const INDENT: KindId = KindId(5);
const DEDENT: KindId = KindId(6);

fn text_of(kind: KindId) -> &'static str {
    match kind {
        SPACE => " ",
        NEWLINE | INDENT | DEDENT => "\n",
        _ => "",
    }
}

const TABLE: WhitespaceTable = WhitespaceTable {
    text_of,
    indent: INDENT,
    dedent: DEDENT,
    leaf_edges: &[],
    gaps: &[(1, TIGHT), (2, SPACE), (8, NEWLINE)],
};

const HEAD: SiteId = SiteId(0);
const AFTER: SiteId = SiteId(1);
const TAIL: SiteId = SiteId(2);
const TAIL_BREAKS: SiteId = SiteId(3);

fn allowed(_: SiteId) -> &'static [KindId] {
    &[TIGHT, SPACE, NEWLINE]
}

static SITES: &[SiteSpec] = &[
    SiteSpec { default_arm: TIGHT, strength: SeamStrength::Fallback },
    SiteSpec { default_arm: SPACE, strength: SeamStrength::Fallback },
    SiteSpec { default_arm: TIGHT, strength: SeamStrength::Fallback },
    SiteSpec { default_arm: NEWLINE, strength: SeamStrength::Fallback },
];

static DEPTH_SITES: &[SiteSpec] = &[
    SiteSpec { default_arm: INDENT, strength: SeamStrength::Fallback },
    SiteSpec { default_arm: NEWLINE, strength: SeamStrength::Fallback },
    SiteSpec { default_arm: DEDENT, strength: SeamStrength::Fallback },
];

fn options_over(sites: &'static [SiteSpec]) -> ResolvedOptions {
    ResolvedOptions { spacing: ResolvedOptions::default_spacing(sites), sites, allowed, ..ResolvedOptions::default() }
}

enum Node {
    Word(&'static str),
    Call(&'static str, Vec<SlotValue<Node>>),
    /// An item an own-line line comment leads.
    Commented(&'static str),
    /// An item a same-line line comment trails.
    Trailed(&'static str),
    /// An item the source put on its own line.
    OnNewLine(&'static str),
    Block(Box<Node>),
    /// A list with no surrounding text of its own.
    Bare(Vec<SlotValue<Node>>),
    /// A call whose list's separator token is itself a line break.
    Lines(Vec<SlotValue<Node>>),
    /// A bracketed list whose trailing separator is written only when broken.
    Array(Vec<SlotValue<Node>>),
    /// A bracketed list whose tail gap holds a line break.
    Closed(Vec<SlotValue<Node>>),
}

impl Render for Node {
    fn render(&self, w: &mut dyn RenderSink) -> RenderResult {
        match self {
            Node::Bare(items) => list(items).render(w),
            Node::Array(items) => {
                w.text("[")?;
                ListView { trailing: Trailing::IfBroken, ..list(items) }.render(w)?;
                w.text("]")
            }
            Node::Closed(items) => {
                w.text("[")?;
                ListView { tail: Some(TAIL_BREAKS), trailing: Trailing::IfBroken, ..list(items) }.render(w)?;
                w.text("]")
            }
            Node::Lines(items) => {
                w.text("f(")?;
                ListView { token: "\n", ..list(items) }.render(w)?;
                w.text(")")
            }
            Node::Word(text) => w.text(text),
            Node::Commented(text) => {
                w.text("// c")?;
                w.trivia_seam(LayoutKinds::NEWLINE);
                w.text(text)
            }
            Node::Trailed(text) => {
                w.text(text)?;
                w.text(" // c")?;
                w.hold_line_end(semmetree_core::render::LineHold::Terminated);
                Ok(())
            }
            Node::OnNewLine(text) => {
                w.trivia_seam(LayoutKinds::NEWLINE);
                w.text(text)
            }
            Node::Call(name, args) => {
                w.text(name)?;
                w.text("(")?;
                list(args).render(w)?;
                w.text(")")
            }
            Node::Block(inner) => {
                w.text("{")?;
                w.indent();
                w.seam(LayoutKinds::NEWLINE);
                inner.render(w)?;
                w.dedent(LayoutKinds::NEWLINE);
                w.text("}")
            }
        }
    }
}

fn list(items: &[SlotValue<Node>]) -> ListView<'_, &[SlotValue<Node>]> {
    ListView {
        items,
        template: "{}",
        before: SeparatorSpacing { stamped: Some(TIGHT), site: None },
        token: ",",
        after: SeparatorSpacing { stamped: None, site: Some(AFTER) },
        leading: semmetree_core::view::Leading::No,
        trailing: Trailing::No,
        head: Some(HEAD),
        tail: Some(TAIL),
        units: None,
        join: semmetree_core::render::JoinArm::NONE,
    }
}

fn word(text: &'static str) -> SlotValue<Node> {
    SlotValue::Node(Node::Word(text))
}

fn call(name: &'static str, args: Vec<SlotValue<Node>>) -> Node {
    Node::Call(name, args)
}

fn laid_out(node: &Node, options: &ResolvedOptions, unit: &str, width: u32) -> String {
    let mut out = Vec::new();
    let mut breaking = BreakOutput::new(&mut out, width, unit);
    let mut w = SpacingWriter::new(&mut breaking, WordMatcher::default_ident()).with_table(&TABLE).with_indent(unit).with_options(options);
    node.render(&mut w).unwrap();
    w.finish().unwrap();
    String::from_utf8(out).unwrap()
}

fn at(node: &Node, width: u32) -> String {
    laid_out(node, &options_over(SITES), "    ", width)
}

fn send() -> Node {
    call("send", vec![word("alpha"), word("beta")])
}

#[test]
fn a_list_that_fits_stays_flat() {
    assert_eq!(at(&send(), 20), "send(alpha, beta)");
}

#[test]
fn a_list_that_does_not_fit_breaks() {
    assert_eq!(at(&send(), 12), "send(\n    alpha,\n    beta\n)");
}

#[test]
fn a_list_with_nothing_around_it_breaks_only_between_its_items() {
    assert_eq!(at(&Node::Bare(vec![word("alpha"), word("beta")]), 5), "alpha,\nbeta");
}

#[test]
fn a_list_with_nothing_around_it_keeps_a_nested_list_at_its_level() {
    let nested = SlotValue::Node(call("g", vec![word("alpha"), word("beta")]));
    assert_eq!(at(&Node::Bare(vec![nested, word("c")]), 9), "g(\n    alpha,\n    beta\n),\nc");
}

#[test]
fn a_gap_after_a_token_that_ends_the_line_adds_no_blank_line() {
    assert_eq!(at(&Node::Lines(vec![word("alpha"), word("beta")]), 5), "f(\n    alpha\n    beta\n)");
}

#[test]
fn trailing_if_broken_writes_nothing_on_a_flat_list() {
    assert_eq!(at(&Node::Array(vec![word("a"), word("b")]), 80), "[a, b]");
}

#[test]
fn trailing_if_broken_writes_the_separator_on_a_broken_list() {
    assert_eq!(at(&Node::Array(vec![word("a"), word("b")]), 4), "[\n    a,\n    b,\n]");
}

#[test]
fn a_one_item_list_broken_by_width_takes_its_trailing_separator() {
    assert_eq!(at(&Node::Array(vec![word("a")]), 1), "[\n    a,\n]");
}

#[test]
fn trailing_if_broken_writes_it_on_a_list_broken_as_written_under_a_width() {
    assert_eq!(at(&Node::Array(vec![word("a"), SlotValue::Node(Node::OnNewLine("b"))]), 80), "[\n    a,\n    b,\n]");
}

#[test]
fn trailing_if_broken_writes_it_on_a_list_broken_as_written_without_a_width() {
    let mut out = Vec::new();
    let options = options_over(SITES);
    let mut w = SpacingWriter::new(&mut out, WordMatcher::default_ident()).with_table(&TABLE).with_indent("    ").with_options(&options);
    Node::Array(vec![word("a"), SlotValue::Node(Node::OnNewLine("b"))]).render(&mut w).unwrap();
    Node::Array(vec![word("c"), word("d")]).render(&mut w).unwrap();
    w.finish().unwrap();
    assert_eq!(String::from_utf8(out).unwrap(), "[a,\nb,][c, d]");
}

#[test]
fn a_line_break_inside_an_item_does_not_break_the_list_around_it() {
    let inner = SlotValue::Node(Node::Array(vec![word("a"), SlotValue::Node(Node::OnNewLine("b"))]));
    let mut out = Vec::new();
    let options = options_over(SITES);
    let mut w = SpacingWriter::new(&mut out, WordMatcher::default_ident()).with_table(&TABLE).with_indent("    ").with_options(&options);
    Node::Array(vec![inner, word("c")]).render(&mut w).unwrap();
    w.finish().unwrap();
    assert_eq!(String::from_utf8(out).unwrap(), "[[a,\nb,], c]");
}

#[test]
fn a_trailing_separator_is_never_written_inside_a_line_comment() {
    let out = at(&Node::Array(vec![word("a"), SlotValue::Node(Node::Trailed("b"))]), 4);
    assert!(out.lines().all(|line| !line.split_once("//").is_some_and(|(_, comment)| comment.contains(','))), "{out:?}");
    assert_eq!(out.matches(',').count(), 2, "{out:?}");
}

#[test]
fn a_nested_list_is_judged_on_its_new_line() {
    let node = call("f", vec![SlotValue::Node(call("g", vec![word("a"), word("b")])), word("c")]);
    assert_eq!(at(&node, 12), "f(\n    g(a, b),\n    c\n)");
}

#[test]
fn a_list_is_judged_by_its_first_line() {
    let node = call("f", vec![word("a\nbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb")]);
    assert_eq!(at(&node, 10), "f(a\nbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb)");
}

#[test]
fn a_list_broken_as_written_breaks_its_other_gaps() {
    let node = call("f", vec![word("a"), SlotValue::Node(Node::OnNewLine("b")), word("c")]);
    assert_eq!(at(&node, 80), "f(\n    a,\n    b,\n    c\n)");
}

#[test]
fn a_line_comment_between_items_breaks_the_list_as_written() {
    let node = call("f", vec![word("a"), SlotValue::Node(Node::Commented("b"))]);
    assert_eq!(at(&node, 80), "f(\n    a,\n    // c\n    b\n)");
}

#[test]
fn an_explicit_site_is_not_adjusted() {
    let mut options = options_over(SITES);
    options.set_arm(AFTER, SPACE);
    assert_eq!(laid_out(&send(), &options, "    ", 12), "send(\n    alpha, beta\n)");
}

#[test]
fn a_tab_counts_two_columns() {
    let node = Node::Block(Box::new(call("g", vec![word("aa"), word("bb")])));
    let options = options_over(SITES);
    assert_eq!(laid_out(&node, &options, "\t", 11), "{\n\tg(aa, bb)\n}");
    assert_eq!(laid_out(&node, &options, "\t", 10), "{\n\tg(\n\t\taa,\n\t\tbb\n\t)\n}");
}

#[test]
fn a_node_rendered_on_its_own_starts_at_column_zero() {
    assert_eq!(at(&send(), 17), "send(alpha, beta)");
    assert_eq!(at(&send(), 16), "send(\n    alpha,\n    beta\n)");
}

struct NoSources;

impl semmetree_core::render::SourceTable for NoSources {
    fn source_of(&self, _: semmetree_core::slot::NodeIdOrCoordinate<'_>) -> Option<&[u8]> {
        None
    }
}

#[test]
fn a_broken_gap_writes_the_configured_line_ending() {
    let options = ResolvedOptions { width: Some(12), newline: "\r\n".to_owned(), indent: "    ".to_owned(), ..options_over(SITES) };
    let ctx = semmetree_core::prepare::RenderContext::new(&options, &NoSources);
    let spelled = semmetree_core::render::write_root(&ctx, WordMatcher::default_ident(), &TABLE, |_| false, |w| send().render(w)).unwrap();
    assert_eq!(String::from_utf8(spelled).unwrap(), "send(\r\n    alpha,\r\n    beta\r\n)");
}

#[test]
fn an_empty_list_never_breaks_and_a_one_item_list_breaks_around_its_item() {
    assert_eq!(at(&call("f", vec![]), 1), "f()");
    assert_eq!(at(&call("f", vec![word("a")]), 1), "f(\n    a\n)");
}

#[test]
fn a_broken_list_inside_a_block_indents_from_the_blocks_depth() {
    let node = Node::Block(Box::new(send()));
    assert_eq!(at(&node, 14), "{\n    send(\n        alpha,\n        beta\n    )\n}");
}

#[test]
fn a_list_the_grammar_already_indents_is_not_indented_twice() {
    assert_eq!(laid_out(&send(), &options_over(DEPTH_SITES), "    ", 80), "send(\n    alpha,\n    beta\n)");
}

#[test]
fn what_follows_a_list_on_its_line_counts_against_it() {
    let node = Node::Block(Box::new(call("f", vec![word("aaaa")])));
    assert_eq!(at(&node, 11), "{\n    f(aaaa)\n}");
    assert_eq!(at(&node, 10), "{\n    f(\n        aaaa\n    )\n}");
}

fn flat(node: &Node) -> String {
    let mut out = Vec::new();
    let options = options_over(SITES);
    let mut w = SpacingWriter::new(&mut out, WordMatcher::default_ident()).with_table(&TABLE).with_indent("    ").with_options(&options);
    node.render(&mut w).unwrap();
    w.finish().unwrap();
    String::from_utf8(out).unwrap()
}

#[test]
fn a_nested_lists_tail_break_does_not_break_the_list_around_it() {
    let node = Node::Array(vec![SlotValue::Node(Node::Closed(vec![word("a"), word("b")])), word("x")]);
    assert_eq!(flat(&node), "[[a, b\n], x]");
    assert!(!at(&node, 80).ends_with(",]"), "{:?}", at(&node, 80));
}

#[test]
fn a_break_before_the_closing_delimiter_alone_takes_a_trailing_separator_only_under_a_width() {
    let node = Node::Closed(vec![word("a"), word("b")]);
    assert_eq!(flat(&node), "[a, b\n]");
    assert_eq!(at(&node, 80), "[\n    a,\n    b,\n]");
}

#[test]
fn a_list_whose_line_ended_inside_an_item_still_takes_its_separator_at_a_tail_break() {
    assert_eq!(at(&Node::Closed(vec![word("a\nb")]), 80), "[a\nb,\n]");
}

#[test]
fn a_list_none_of_whose_gaps_may_break_takes_no_trailing_separator() {
    let mut options = options_over(SITES);
    options.set_arm(HEAD, TIGHT);
    options.set_arm(AFTER, SPACE);
    options.set_arm(TAIL, TIGHT);
    assert_eq!(laid_out(&Node::Array(vec![word("alpha"), word("beta")]), &options, "    ", 1), "[alpha, beta]");
}

#[test]
fn a_comment_inside_an_item_leaves_the_list_around_it_flat() {
    let node = call("f", vec![SlotValue::Node(Node::Block(Box::new(Node::Commented("a"))))]);
    assert_eq!(at(&node, 80), "f({\n    // c\n    a\n})");
}

#[test]
fn a_break_written_after_a_lists_first_line_breaks_the_gaps_after_it() {
    let node = call("f", vec![word("x\ny"), word("c"), SlotValue::Node(Node::OnNewLine("d")), word("e")]);
    assert_eq!(at(&node, 80), "f(x\ny, c,\n    d,\n    e\n)");
}

#[test]
fn a_comment_between_items_breaks_the_list_as_written_without_a_width() {
    let node = Node::Array(vec![word("a"), SlotValue::Node(Node::Commented("b"))]);
    assert_eq!(flat(&node), "[a, // c\nb,]");
}
