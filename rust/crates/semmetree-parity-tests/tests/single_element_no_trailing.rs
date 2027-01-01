//! A terminated list writes its separator after a single item, except when
//! that item is of a kind the list writes alone: the render body asks the
//! item's kind through the fields trait's list accessor, which hands out
//! items that answer a kind test.

use semmetree_core::layout::BodyLayout;
use semmetree_core::render::{render_to_string, JoinArm, Render, RenderResult, RenderSink, WhitespaceTable};
use semmetree_core::spacing::WordMatcher;
use semmetree_core::types::{Delimiter, KindId};
use semmetree_core::view::{KindOf, KindTest, ListView, SeparatorSpacing, SlotItems, Trailing};
use semmetree_core::{Node, SlotValue};
use semmetree_rust::render::{field_ids as field, kind_ids as kind};

mod no_trivia;

use no_trivia::NoTrivia;

type NodeLayout = semmetree_core::layout::NodeLayout<NoTrivia>;

#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = kind::IDENTIFIER, text, fields = PatFields)]
struct Pat {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<NodeLayout>>,
    #[wire(key = "$text")]
    #[text]
    text: String,
}

#[derive(Debug, Clone, PartialEq, Node)]
#[node(kind = kind::TUPLE_PATTERN, item = items, fields = TupleFields)]
struct Tuple {
    #[wire(key = "$_layout")]
    #[layout]
    layout: Option<Box<NodeLayout>>,
    #[height]
    height: u16,
    #[wire(key = "_items")]
    #[slot(number = 0, field = field::NAME)]
    items: Vec<SlotValue<Pat>>,
    #[wire(key = "_delimiter")]
    #[flank(trailing = 0)]
    delimiter: Option<Delimiter>,
}

semmetree_core::grammar_nodes!(NoTrivia; NoTrivia, Pat, Tuple);

impl KindOf for Pat {
    fn kind_in(&self, kinds: &[KindId]) -> bool {
        kinds.contains(&if self.text == ".." { kind::REMAINING_FIELD_PATTERN } else { kind::IDENTIFIER })
    }
}

impl Render for Pat {
    fn render(&self, w: &mut dyn RenderSink) -> RenderResult {
        w.text(PatFields::text(self))
    }
}

fn render_tuple<N: TupleFields + ?Sized>(node: &N, w: &mut dyn RenderSink) -> RenderResult {
    let items = ListView {
        items: node.items(),
        template: "({})",
        token: ",",
        before: SeparatorSpacing { stamped: None, site: None },
        after: SeparatorSpacing { stamped: None, site: None },
        leading: semmetree_core::view::Leading::No,
        trailing: if SlotItems::count(&node.items()) == 1 && !KindTest::kind_in(&SlotItems::item(&node.items(), 0), &*w, &[kind::REMAINING_FIELD_PATTERN]) { Trailing::Always } else { Trailing::of(node.delimiter()) },
        head: None,
        tail: None,
        units: node.layout().list_units("_items"),
        join: JoinArm::NONE,
    };
    items.render(w)
}

impl Render for Tuple {
    fn render(&self, w: &mut dyn RenderSink) -> RenderResult {
        render_tuple(self, w)
    }
}

fn pat(text: &str) -> SlotValue<Pat> {
    SlotValue::Node(Pat { layout: None, text: text.to_string() })
}

fn text_of(_: KindId) -> &'static str {
    ""
}

const TABLE: WhitespaceTable = WhitespaceTable { text_of, indent: KindId(0), dedent: KindId(0), leaf_edges: &[], gaps: &[] };

fn rendered(items: Vec<SlotValue<Pat>>, delimiter: Option<Delimiter>) -> String {
    render_to_string(&Tuple::new(None, items, delimiter), WordMatcher::default_ident(), &TABLE, "    ").unwrap()
}

#[test]
fn a_single_item_keeps_its_separator() {
    assert_eq!(rendered(vec![pat("a")], None), "(a,)");
}

#[test]
fn a_single_item_of_the_lone_kind_is_written_alone() {
    assert_eq!(rendered(vec![pat("..")], None), "(..)");
}

#[test]
fn several_items_hold_the_lone_kind_anywhere_without_a_trailing_separator() {
    assert_eq!(rendered(vec![pat("a"), pat(".."), pat("b")], None), "(a,..,b)");
    assert_eq!(rendered(vec![pat(".."), pat("a")], None), "(..,a)");
}

#[test]
fn a_trailing_separator_read_from_the_source_is_kept() {
    assert_eq!(rendered(vec![pat("..")], Some(Delimiter::TRAILING)), "(..,)");
}
