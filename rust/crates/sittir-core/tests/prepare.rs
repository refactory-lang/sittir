use std::collections::HashMap;
use std::sync::Arc;

use sittir_core::engine::encode_handle;
use sittir_core::options::ResolvedOptions;
use sittir_core::prepare::{Prepare, RenderContext};
use sittir_core::render::{CoordinateError, RenderError, SourceTable};
use sittir_core::types::Span;
use sittir_core::{NodeCoordinate, SlotValue};

struct Sources(HashMap<sittir_core::types::TreeId, Arc<str>>);
impl SourceTable for Sources {
    fn source_of(&self, at: sittir_core::slot::NodeIdOrCoordinate<'_>) -> Option<&[u8]> {
        self.0.get(&at.tree()?).map(|source| source.as_bytes())
    }
}

struct Leaf;
impl Prepare for Leaf {
    fn prepare(&mut self, _: &RenderContext<'_>) -> Result<(), RenderError> {
        Ok(())
    }
}

struct List {
    space_after: Option<KindId>,
    items: Vec<SlotValue<Leaf>>,
}
impl Prepare for List {
    fn prepare(&mut self, ctx: &RenderContext<'_>) -> Result<(), RenderError> {
        self.items.prepare(ctx)?;
        self.space_after.get_or_insert(ctx.options.spacing[0].arm);
        Ok(())
    }
}

fn arms(ids: &[u16]) -> Vec<SeamArm> {
    ids.iter().map(|&arm| SeamArm { arm: KindId(arm), strength: SeamStrength::Declared }).collect()
}

fn ctx<'a>(options: &'a ResolvedOptions, sources: &'a Sources) -> RenderContext<'a> {
    RenderContext::new(options, sources)
}

#[test]
fn a_coordinate_is_checked_against_its_tree_and_an_unset_site_takes_the_table() {
    let options = ResolvedOptions {
        spacing: arms(&[168]),
        ..ResolvedOptions::default()
    };
    let sources = Sources(HashMap::from([(sittir_core::types::TreeId(7), Arc::from("fn a() {}"))]));
    let mut list = List {
        space_after: None,
        items: vec![
            SlotValue::Coord(NodeCoordinate::new(
                sittir_core::types::TreeId(7),
                sittir_core::types::NodeIndex(0), sittir_core::types::NodeIndex(1),
                Span { start: 3, end: 4 },
            )),
            SlotValue::Node(Leaf),
        ],
    };
    list.prepare(&ctx(&options, &sources)).unwrap();
    assert_eq!(list.space_after, Some(KindId(168)));
}

#[test]
fn a_set_site_keeps_its_wire_value() {
    let options = ResolvedOptions {
        spacing: arms(&[168]),
        ..ResolvedOptions::default()
    };
    let sources = Sources(HashMap::new());
    let mut list = List {
        space_after: Some(KindId(167)),
        items: vec![],
    };
    list.prepare(&ctx(&options, &sources)).unwrap();
    assert_eq!(list.space_after, Some(KindId(167)));
}

#[test]
fn a_coordinate_into_an_unknown_tree_fails_the_walk_with_its_handle() {
    let options = ResolvedOptions::default();
    let sources = Sources(HashMap::new());
    let handle = encode_handle(sittir_core::types::TreeId(9), sittir_core::types::NodeIndex(2));
    let mut slot: SlotValue<Leaf> =
        SlotValue::Coord(NodeCoordinate::new(sittir_core::types::TreeId(9), sittir_core::types::NodeIndex(2), sittir_core::types::NodeIndex(3), Span { start: 0, end: 1 }));
    assert!(matches!(
        slot.prepare(&ctx(&options, &sources)),
        Err(RenderError::Coordinate(e)) if e == CoordinateError::UnknownTree { handle, tree_id: sittir_core::types::TreeId(9) }
    ));
}

#[test]
fn a_span_outside_its_tree_fails_the_walk() {
    let options = ResolvedOptions::default();
    let sources = Sources(HashMap::from([(sittir_core::types::TreeId(1), Arc::from("ab"))]));
    let handle = encode_handle(sittir_core::types::TreeId(1), sittir_core::types::NodeIndex(0));
    let mut slot: SlotValue<Leaf> =
        SlotValue::Coord(NodeCoordinate::new(sittir_core::types::TreeId(1), sittir_core::types::NodeIndex(0), sittir_core::types::NodeIndex(1), Span { start: 0, end: 5 }));
    assert!(matches!(
        slot.prepare(&ctx(&options, &sources)),
        Err(RenderError::Coordinate(CoordinateError::BadSpan { handle: h, .. })) if h == handle
    ));
}

#[test]
fn a_nested_container_is_walked_to_the_bottom() {
    let options = ResolvedOptions {
        spacing: arms(&[168]),
        ..ResolvedOptions::default()
    };
    let sources = Sources(HashMap::new());
    let handle = encode_handle(sittir_core::types::TreeId(4), sittir_core::types::NodeIndex(1));
    let mut nested: Option<Box<Vec<SlotValue<Leaf>>>> = Some(Box::new(vec![SlotValue::Coord(NodeCoordinate::new(sittir_core::types::TreeId(4), sittir_core::types::NodeIndex(1), sittir_core::types::NodeIndex(2), Span { start: 0, end: 1 }))]));
    assert!(matches!(
        nested.prepare(&ctx(&options, &sources)),
        Err(RenderError::Coordinate(e)) if e == CoordinateError::UnknownTree { handle, tree_id: sittir_core::types::TreeId(4) }
    ));
}

use sittir_core::options::{ArmSite, EdgeArm, Edged, Edges, EdgeSite, Side, SiteSpec};
use sittir_core::types::{EdgeRow, SiteId};

fn wire(arm: u16) -> EdgeArm {
    EdgeArm { arm: KindId(arm), strength: None }
}

fn stamped(arm: u16, strength: SeamStrength) -> EdgeArm {
    EdgeArm { arm: KindId(arm), strength: Some(strength) }
}
use sittir_core::prepare::{prepare_edges, ArmOf};
use sittir_core::render::{RenderSink, WhitespaceTable};
use sittir_core::slot::SeamArm;
use sittir_core::spacing::{SeamStrength, SpacingWriter, WordMatcher};
use sittir_core::types::KindId;

fn two_sites() -> &'static [SiteSpec] {
    &[
        SiteSpec { default_arm: KindId(7), strength: SeamStrength::Cascade },
        SiteSpec { default_arm: KindId(7), strength: SeamStrength::Cascade },
    ]
}

fn at_defaults(sites: &'static [SiteSpec]) -> ResolvedOptions {
    ResolvedOptions { spacing: ResolvedOptions::default_spacing(sites), sites, ..ResolvedOptions::default() }
}

#[test]
fn a_resolved_arm_carries_the_spec_strength_for_the_default_and_named_when_set() {
    let mut opts = at_defaults(two_sites());
    opts.set_arm(SiteId(1), KindId(9));
    assert_eq!(opts.site_arm(SiteId(0)), SeamArm { arm: KindId(7), strength: SeamStrength::Cascade });
    assert_eq!(opts.site_arm(SiteId(1)), SeamArm { arm: KindId(9), strength: SeamStrength::Named });
}

fn ws_text(kind: KindId) -> &'static str {
    match kind {
        KindId(9) => " ",
        _ => "",
    }
}
const WS: WhitespaceTable = WhitespaceTable { text_of: ws_text, indent: KindId(0), dedent: KindId(0) , leaf_edges: &[], gaps: &[(2, KindId(9))]};

#[test]
fn a_sink_writes_a_site_from_the_options_it_holds() {
    let mut opts = at_defaults(two_sites());
    opts.set_arm(SiteId(1), KindId(9));
    let mut out = Vec::new();
    let mut w = SpacingWriter::new(&mut out, WordMatcher::default_ident())
        .with_table(&WS)
        .with_options(&opts);
    w.text("a").unwrap();
    w.site_at(SiteId(1));
    w.text("b").unwrap();
    w.finish().unwrap();
    assert_eq!(String::from_utf8_lossy(&out), "a b");
}

static EDGE_ROWS: &[EdgeSite] = &[EdgeSite { before: Some(SiteId(0)), after: Some(SiteId(1)), before_arms: &[], after_arms: &[], before_bounds: &[], after_bounds: &[] }];
static EDGE_ROW_OF: &[Option<EdgeRow>] = &[None, None, None, Some(EdgeRow(0))];
static EDGE_SPECS: &[SiteSpec] = &[SiteSpec { default_arm: KindId(5), strength: SeamStrength::Cascade }, SiteSpec { default_arm: KindId(6), strength: SeamStrength::Cascade }];

fn edged_options() -> ResolvedOptions {
    ResolvedOptions { edges: EDGE_ROWS, edge_rows: EDGE_ROW_OF, ..at_defaults(EDGE_SPECS) }
}

struct Edged3 {
    edges: Edges,
}
impl Edged for Edged3 {
    fn kind_id(&self) -> KindId {
        KindId(3)
    }
    fn edges(&self) -> &Edges {
        &self.edges
    }
    fn edges_mut(&mut self) -> &mut Edges {
        &mut self.edges
    }
}

#[test]
fn an_edged_node_prepares_its_edges_from_the_edge_row() {
    let opts = edged_options();
    let sources = Sources(HashMap::new());
    let mut leaf = Edged3 { edges: Edges::default() };
    prepare_edges(&mut leaf.edges, KindId(3), (None, None), &ctx(&opts, &sources));
    assert_eq!(leaf.edges, Edges { before: Some(stamped(5, SeamStrength::Cascade)), after: Some(stamped(6, SeamStrength::Cascade)) });
}

#[test]
fn a_wire_stamp_takes_its_site_spec_strength_and_a_render_stamp_keeps_its_own() {
    let opts = edged_options();
    assert_eq!(opts.edge_arm(KindId(3), Side::After, Some(wire(9)), None), Some(SeamArm { arm: KindId(9), strength: SeamStrength::Named }));
    assert_eq!(opts.edge_arm(KindId(3), Side::After, Some(wire(6)), None), Some(SeamArm { arm: KindId(6), strength: SeamStrength::Cascade }));
    assert_eq!(opts.edge_arm(KindId(3), Side::After, Some(stamped(6, SeamStrength::Fallback)), None), Some(SeamArm { arm: KindId(6), strength: SeamStrength::Fallback }));
    assert_eq!(opts.edge_arm(KindId(3), Side::Before, None, None), Some(SeamArm { arm: KindId(5), strength: SeamStrength::Cascade }));
    assert_eq!(opts.edge_arm(KindId(4), Side::Before, None, None), None);
    let sources = Sources(HashMap::new());
    let mut leaf = Edged3 { edges: Edges { before: None, after: Some(wire(8)) } };
    prepare_edges(&mut leaf.edges, KindId(3), (None, None), &ctx(&opts, &sources));
    assert_eq!(leaf.edges, Edges { before: Some(stamped(5, SeamStrength::Cascade)), after: Some(wire(8)) });
}

static ARM_SITES: &[ArmSite] = &[ArmSite { arm: KindId(40), site: SiteId(2) }, ArmSite { arm: KindId(41), site: SiteId(3) }];
static ARM_ROWS: &[EdgeSite] = &[EdgeSite { before: Some(SiteId(0)), after: Some(SiteId(1)), before_arms: ARM_SITES, after_arms: &[], before_bounds: &[], after_bounds: &[] }];
static ARM_SPECS: &[SiteSpec] = &[
    SiteSpec { default_arm: KindId(5), strength: SeamStrength::Cascade },
    SiteSpec { default_arm: KindId(6), strength: SeamStrength::Cascade },
    SiteSpec { default_arm: KindId(5), strength: SeamStrength::Cascade },
    SiteSpec { default_arm: KindId(5), strength: SeamStrength::Cascade },
];

fn arm_options() -> ResolvedOptions {
    ResolvedOptions { edges: ARM_ROWS, edge_rows: EDGE_ROW_OF, ..at_defaults(ARM_SPECS) }
}

#[test]
fn an_edge_arm_picks_its_own_site_and_any_other_arm_the_shared_one() {
    let mut opts = arm_options();
    opts.set_arm(SiteId(2), KindId(9));
    let at = |arm: Option<u16>| opts.edge_arm(KindId(3), Side::Before, None, arm.map(KindId));
    assert_eq!(at(Some(40)), Some(SeamArm { arm: KindId(9), strength: SeamStrength::Named }));
    assert_eq!(at(Some(41)), Some(SeamArm { arm: KindId(5), strength: SeamStrength::Cascade }));
    assert_eq!(at(Some(42)), at(None));
    assert_eq!(opts.edge_arm(KindId(3), Side::After, None, Some(KindId(40))), Some(SeamArm { arm: KindId(6), strength: SeamStrength::Cascade }));
    assert_eq!(opts.edge_arm_sites(KindId(3), Side::Before), ARM_SITES);
    assert_eq!(opts.edge_arm_sites(KindId(3), Side::After), []);
}

struct Token(u16);
impl sittir_core::view::KindOf for Token {
    fn kind_in(&self, kinds: &[KindId]) -> bool {
        kinds.contains(&KindId(self.0))
    }
}

struct Armed {
    edges: Edges,
    slot: Option<SlotValue<Token>>,
}

#[test]
fn a_node_prepares_the_edge_of_the_arm_its_slot_holds() {
    let mut opts = arm_options();
    opts.set_arm(SiteId(3), KindId(9));
    let sources = Sources(HashMap::new());
    let prepared = |slot: Option<SlotValue<Token>>| {
        let mut node = Armed { edges: Edges::default(), slot };
        let ctx = ctx(&opts, &sources);
        let arms = (node.slot.arm_among(&(), &ctx, ctx.options.edge_arm_sites(KindId(3), Side::Before)), None);
        prepare_edges(&mut node.edges, KindId(3), arms, &ctx);
        node.edges.before
    };
    assert_eq!(prepared(Some(SlotValue::Node(Token(41)))), Some(stamped(9, SeamStrength::Named)));
    assert_eq!(prepared(Some(SlotValue::Node(Token(40)))), Some(stamped(5, SeamStrength::Cascade)));
    assert_eq!(prepared(None), Some(stamped(5, SeamStrength::Cascade)));
}

use sittir_core::prepare::{fill_runs, fill_seated_gaps, seat_site, SeatTarget};

struct Seatable {
    kind: u16,
    edges: Edges,
}
impl SeatTarget for Seatable {
    fn seat_target(&mut self, table: &[Option<SiteId>], _ctx: &RenderContext<'_>) -> Option<(&mut Edges, SiteId)> {
        seat_site(table, KindId(self.kind)).map(|site| (&mut self.edges, site))
    }
}

struct Wrapper {
    edges: Edges,
    content: Seatable,
}
impl SeatTarget for Wrapper {
    fn seat_target(&mut self, table: &[Option<SiteId>], ctx: &RenderContext<'_>) -> Option<(&mut Edges, SiteId)> {
        if let Some(site) = seat_site(table, KindId(9)) {
            return Some((&mut self.edges, site));
        }
        self.content.seat_target(table, ctx)
    }
}

#[allow(clippy::unnecessary_wraps, reason = "an item of an optional-slot list, beside `None` items")]
fn seatable(kind: u16) -> Option<SlotValue<Seatable>> {
    Some(SlotValue::Node(Seatable { kind, edges: Edges::default() }))
}

fn after_of(item: Option<&SlotValue<Seatable>>) -> Option<KindId> {
    match item {
        Some(SlotValue::Node(t)) => t.edges.after.map(|e| e.arm),
        _ => None,
    }
}

#[test]
fn seat_site_reads_a_kind_from_a_table_indexed_by_kind_id() {
    let table: &[Option<SiteId>] = &[None, None, None, Some(SiteId(0)), Some(SiteId(1))];
    assert_eq!(seat_site(table, KindId(4)), Some(SiteId(1)));
    assert_eq!(seat_site(table, KindId(5)), None);
}

#[test]
fn seated_gaps_fill_the_preceding_elements_after_edge_and_never_the_last() {
    let table: &[Option<SiteId>] = &[None, None, None, Some(SiteId(0)), Some(SiteId(1))];
    let opts = ResolvedOptions { spacing: arms(&[70, 80]), ..ResolvedOptions::default() };
    let sources = Sources(HashMap::new());
    let mut items = [seatable(3), None, seatable(4), seatable(5), seatable(3)];
    fill_seated_gaps(items.iter_mut().map(Option::as_mut), table, &ctx(&opts, &sources));
    assert_eq!(after_of(items[0].as_ref()), Some(KindId(70)));
    assert_eq!(after_of(items[2].as_ref()), Some(KindId(80)));
    assert_eq!(after_of(items[3].as_ref()), None);
    assert_eq!(after_of(items[4].as_ref()), None);
}

#[test]
fn a_seated_gap_carries_its_own_sites_strength() {
    let table: &[Option<SiteId>] = &[None, None, None, Some(SiteId(0))];
    let opts = ResolvedOptions { spacing: vec![SeamArm { arm: KindId(70), strength: SeamStrength::Fallback }], ..ResolvedOptions::default() };
    let sources = Sources(HashMap::new());
    let mut items = [seatable(3), seatable(3)];
    fill_seated_gaps(items.iter_mut().map(Option::as_mut), table, &ctx(&opts, &sources));
    let Some(SlotValue::Node(first)) = &items[0] else { panic!() };
    assert_eq!(first.edges.after, Some(stamped(70, SeamStrength::Fallback)));
}

#[test]
fn a_seated_gap_is_not_written_after_the_last_present_element() {
    let table: &[Option<SiteId>] = &[None, None, None, Some(SiteId(0))];
    let opts = ResolvedOptions { spacing: arms(&[70]), ..ResolvedOptions::default() };
    let sources = Sources(HashMap::new());
    let mut items = [seatable(3), seatable(3), None, None];
    fill_seated_gaps(items.iter_mut().map(Option::as_mut), table, &ctx(&opts, &sources));
    assert_eq!(after_of(items[0].as_ref()), Some(KindId(70)));
    assert_eq!(after_of(items[1].as_ref()), None);
}

#[test]
fn a_seated_gap_keeps_an_after_edge_the_element_already_carries() {
    let table: &[Option<SiteId>] = &[None, None, None, Some(SiteId(0))];
    let opts = ResolvedOptions { spacing: arms(&[70]), ..ResolvedOptions::default() };
    let sources = Sources(HashMap::new());
    let mut items = [
        Some(SlotValue::Node(Seatable { kind: 3, edges: Edges { before: None, after: Some(wire(1)) } })),
        seatable(3),
    ];
    fill_seated_gaps(items.iter_mut().map(Option::as_mut), table, &ctx(&opts, &sources));
    assert_eq!(after_of(items[0].as_ref()), Some(KindId(1)));
}

#[test]
fn a_wrapper_not_itself_seated_seats_the_node_it_wraps_and_keeps_its_own_edges() {
    let table: &[Option<SiteId>] = &[None, None, None, Some(SiteId(0))];
    let opts = ResolvedOptions { spacing: arms(&[70]), ..ResolvedOptions::default() };
    let sources = Sources(HashMap::new());
    let wrapped = || SlotValue::<Wrapper>::Node(Wrapper { edges: Edges::default(), content: Seatable { kind: 3, edges: Edges::default() } });
    let mut items = [wrapped(), wrapped()];
    fill_seated_gaps(items.iter_mut().map(Some), table, &ctx(&opts, &sources));
    let SlotValue::Node(first) = &items[0] else { panic!() };
    assert_eq!(first.content.edges.after.map(|e| e.arm), Some(KindId(70)));
    assert_eq!(first.edges, Edges::default());
}

impl Prepare for Seatable {
    fn prepare(&mut self, _: &RenderContext<'_>) -> Result<(), RenderError> {
        Ok(())
    }
}

#[allow(clippy::unnecessary_wraps, reason = "an item of an optional-slot list, beside `None` items")]
fn parsed(kind: u16, start: u32, end: u32) -> Option<SlotValue<Seatable>> {
    let mut coord = NodeCoordinate::new(sittir_core::types::TreeId(7), sittir_core::types::NodeIndex(0), sittir_core::types::NodeIndex(1), Span { start, end });
    coord.kind = Some(KindId(kind));
    Some(SlotValue::Coord(coord))
}

fn coord_after_of(item: Option<&SlotValue<Seatable>>) -> Option<KindId> {
    match item {
        Some(SlotValue::Coord(c)) => c.edges.and_then(|e| e.after).map(|e| e.arm),
        _ => None,
    }
}

fn source_tree() -> Sources {
    Sources(HashMap::from([(sittir_core::types::TreeId(7), Arc::from("use x;\n\nfn f() {}\n"))]))
}

#[test]
fn a_coordinate_followed_by_a_rebuilt_element_takes_its_seat() {
    let table: &[Option<SiteId>] = &[None, None, None, Some(SiteId(0))];
    let opts = ResolvedOptions { spacing: arms(&[70]), ..ResolvedOptions::default() };
    let sources = source_tree();
    let mut items = [parsed(3, 0, 6), seatable(3)];
    fill_seated_gaps(items.iter_mut().map(Option::as_mut), table, &ctx(&opts, &sources));
    assert_eq!(coord_after_of(items[0].as_ref()), Some(KindId(70)));
}

#[test]
fn a_coordinate_followed_by_one_out_of_source_order_takes_its_seat() {
    let table: &[Option<SiteId>] = &[None, None, None, Some(SiteId(0))];
    let opts = ResolvedOptions { spacing: arms(&[70]), ..ResolvedOptions::default() };
    let sources = source_tree();
    let mut items = [parsed(3, 8, 17), parsed(3, 0, 6)];
    fill_seated_gaps(items.iter_mut().map(Option::as_mut), table, &ctx(&opts, &sources));
    assert_eq!(coord_after_of(items[0].as_ref()), Some(KindId(70)));
    assert_eq!(coord_after_of(items[1].as_ref()), None);
}

#[test]
fn a_coordinate_whose_gap_its_slot_already_filled_keeps_it() {
    let table: &[Option<SiteId>] = &[None, None, None, Some(SiteId(0))];
    let opts = ResolvedOptions { spacing: arms(&[70]), ..ResolvedOptions::default() };
    let sources = source_tree();
    let mut first = NodeCoordinate::new(sittir_core::types::TreeId(7), sittir_core::types::NodeIndex(0), sittir_core::types::NodeIndex(1), Span { start: 0, end: 6 });
    first.kind = Some(KindId(3));
    first.edges = Some(sittir_core::slot::CoordinateEdges { before: None, after: Some(SeamArm { arm: KindId(9), strength: sittir_core::spacing::SeamStrength::Slot }) });
    let mut items = [Some(SlotValue::Coord(first)), parsed(3, 8, 17)];
    fill_seated_gaps(items.iter_mut().map(Option::as_mut), table, &ctx(&opts, &sources));
    assert_eq!(coord_after_of(items[0].as_ref()), Some(KindId(9)));
}

#[test]
fn a_coordinate_followed_by_the_next_in_source_order_with_no_source_gap_takes_its_seat() {
    let table: &[Option<SiteId>] = &[None, None, None, Some(SiteId(0))];
    let opts = ResolvedOptions { spacing: arms(&[70]), ..ResolvedOptions::default() };
    let sources = source_tree();
    let mut items = [parsed(3, 0, 6), parsed(3, 8, 17)];
    fill_seated_gaps(items.iter_mut().map(Option::as_mut), table, &ctx(&opts, &sources));
    assert_eq!(coord_after_of(items[0].as_ref()), Some(KindId(70)));
}

#[test]
fn a_coordinate_followed_by_a_rebuilt_element_takes_its_seat_before_a_later_coordinate() {
    let table: &[Option<SiteId>] = &[None, None, None, Some(SiteId(0))];
    let opts = ResolvedOptions { spacing: arms(&[70]), ..ResolvedOptions::default() };
    let sources = source_tree();
    let mut items = [parsed(3, 0, 6), seatable(3), parsed(3, 8, 17)];
    fill_seated_gaps(items.iter_mut().map(Option::as_mut), table, &ctx(&opts, &sources));
    assert_eq!(coord_after_of(items[0].as_ref()), Some(KindId(70)));
}

#[test]
fn a_seated_coordinate_keeps_its_seat_when_it_prepares_its_kind_edges() {
    let table: &[Option<SiteId>] = &[None, None, None, Some(SiteId(1))];
    let opts = ResolvedOptions { spacing: vec![SeamArm { arm: KindId(5), strength: SeamStrength::Cascade }, SeamArm { arm: KindId(70), strength: SeamStrength::Declared }, SeamArm { arm: KindId(6), strength: SeamStrength::Cascade }], sites: EDGE_SPECS_3, edges: EDGE_ROWS_3, edge_rows: EDGE_ROW_OF, ..ResolvedOptions::default() };
    let sources = source_tree();
    let mut items = vec![parsed(3, 8, 17), parsed(3, 0, 6)];
    fill_seated_gaps(items.iter_mut().map(Option::as_mut), table, &ctx(&opts, &sources));
    items.prepare(&ctx(&opts, &sources)).unwrap();
    let Some(SlotValue::Coord(first)) = &items[0] else { panic!() };
    assert_eq!(first.edges.and_then(|e| e.before).map(|e| e.arm), Some(KindId(5)));
    assert_eq!(coord_after_of(items[0].as_ref()), Some(KindId(70)));
    assert_eq!(coord_after_of(items[1].as_ref()), Some(KindId(6)));
}

static EDGE_ROWS_3: &[EdgeSite] = &[EdgeSite { before: Some(SiteId(0)), after: Some(SiteId(2)), before_arms: &[], after_arms: &[], before_bounds: &[], after_bounds: &[] }];
static EDGE_SPECS_3: &[SiteSpec] = &[
    SiteSpec { default_arm: KindId(5), strength: SeamStrength::Cascade },
    SiteSpec { default_arm: KindId(70), strength: SeamStrength::Cascade },
    SiteSpec { default_arm: KindId(6), strength: SeamStrength::Cascade },
];

use sittir_core::prepare::{fill_edges, root_flanks, EdgeItems};

fn flank_text(kind: KindId) -> &'static str {
    match kind {
        KindId(1) => "",
        KindId(3) => "\n",
        KindId(4) => "\n\n",
        _ => "",
    }
}
const FLANKS: WhitespaceTable = WhitespaceTable { text_of: flank_text, indent: KindId(0), dedent: KindId(0) , leaf_edges: &[], gaps: &[(1, KindId(1)), (8, KindId(3)), (16, KindId(4))]};

#[test]
fn a_root_reads_its_flanks_from_the_bytes_around_its_first_and_last_coordinate() {
    let opts = ResolvedOptions::default();
    let sources = source_tree();
    let items = vec![parsed(1, 0, 6).unwrap(), parsed(2, 8, 17).unwrap()];
    let flanks = root_flanks(items.first_item(&()), items.last_item(&()), Flanks::default(), &[KindId(1), KindId(3), KindId(4)], &[KindId(1), KindId(3), KindId(4)], &FLANKS, &ctx(&opts, &sources));
    assert_eq!(flanks, Edges { before: Some(wire(1)), after: Some(wire(3)) });
}

#[test]
fn a_rebuilt_edge_item_or_a_flank_that_is_not_whitespace_leaves_the_edge_unset() {
    let opts = ResolvedOptions::default();
    let sources = source_tree();
    let rebuilt_first = vec![SlotValue::Node(Seatable { kind: 2, edges: Edges::default() }), parsed(1, 0, 6).unwrap()];
    let flanks = root_flanks(rebuilt_first.first_item(&()), rebuilt_first.last_item(&()), Flanks::default(), &[KindId(1), KindId(3), KindId(4)], &[KindId(1), KindId(3), KindId(4)], &FLANKS, &ctx(&opts, &sources));
    assert_eq!(flanks.before, None);
    assert_eq!(flanks.after, None, "the bytes after `use x;` hold `fn f() {{}}`, which is not a flank");
}

#[test]
fn filling_root_edges_keeps_a_side_the_wire_set() {
    let mut root = Edged3 { edges: Edges { before: Some(wire(4)), after: None } };
    fill_edges(&mut root.edges, Edges { before: Some(wire(1)), after: Some(wire(3)) });
    assert_eq!(root.edges, Edges { before: Some(wire(4)), after: Some(wire(3)) });
}

static ROOT_SPECS: &[SiteSpec] = &[SiteSpec { default_arm: KindId(1), strength: SeamStrength::Cascade }, SiteSpec { default_arm: KindId(3), strength: SeamStrength::Cascade }];

fn root_render(write: impl FnOnce(&mut SpacingWriter<'_>)) -> String {
    let opts = ResolvedOptions { edges: EDGE_ROWS, edge_rows: EDGE_ROW_OF, ..at_defaults(ROOT_SPECS) };
    let mut out = Vec::new();
    let mut w = SpacingWriter::new(&mut out, WordMatcher::default_ident()).with_table(&FLANKS).with_options(&opts);
    write(&mut w);
    w.finish().unwrap();
    String::from_utf8(out).unwrap()
}

#[test]
fn the_roots_edges_are_written_at_both_ends_of_its_render() {
    let root = |before: Option<EdgeArm>| {
        root_render(|w| {
            w.root_edge(KindId(3), Side::Before, before, false);
            w.text("a").unwrap();
            w.root_edge(KindId(3), Side::After, None, false);
        })
    };
    assert_eq!(root(None), "a\n");
    assert_eq!(root(Some(wire(4))), "\n\na\n");
    let not_root = root_render(|w| {
        w.edge(KindId(3), Side::Before, Some(wire(4)));
        w.text("a").unwrap();
        w.edge(KindId(3), Side::After, None);
    });
    assert_eq!(not_root, "a", "a node rendered on its own carries no edge whitespace");
}

#[test]
fn a_node_of_the_root_kind_inside_another_meets_its_neighbours_as_any_node() {
    let group = |nested: bool| {
        root_render(|w| {
            w.open_frame(None);
            w.text("(").unwrap();
            w.seam(LayoutKinds::NEWLINE);
            if nested {
                w.open_frame(None);
            }
            w.root_edge(KindId(3), Side::Before, None, false);
            w.text("b").unwrap();
            w.root_edge(KindId(3), Side::After, None, false);
            if nested {
                w.close_frame();
            }
            w.text(")").unwrap();
            w.close_frame();
        })
    };
    assert_eq!(group(true), "(\nb\n)");
    assert_eq!(group(false), "(b\n)");
}

#[test]
fn a_root_kind_whose_edges_are_flanks_only_writes_no_edge_inside_another_node() {
    let nested = root_render(|w| {
        w.open_frame(None);
        w.text("(").unwrap();
        w.open_frame(None);
        w.root_edge(KindId(3), Side::Before, Some(wire(4)), true);
        w.text("b").unwrap();
        w.root_edge(KindId(3), Side::After, None, true);
        w.close_frame();
        w.text(")").unwrap();
        w.close_frame();
    });
    assert_eq!(nested, "(b)");
    let root = root_render(|w| {
        w.root_edge(KindId(3), Side::Before, Some(wire(4)), true);
        w.text("a").unwrap();
        w.root_edge(KindId(3), Side::After, None, true);
    });
    assert_eq!(root, "\n\na\n");
}

#[test]
fn a_root_edge_decides_its_gap_and_only_a_terminated_break_floors_it() {
    let replaced = root_render(|w| {
        w.text("a").unwrap();
        w.hold_line_end(sittir_core::render::LineHold::Break);
        w.root_edge(KindId(3), Side::After, Some(wire(1)), false);
        w.site_with(KindId(4), sittir_core::spacing::SeamStrength::Trivia);
    });
    assert_eq!(replaced, "a");
    let floored = root_render(|w| {
        w.text("// c").unwrap();
        w.hold_line_end(sittir_core::render::LineHold::Terminated);
        w.root_edge(KindId(3), Side::After, Some(wire(1)), false);
    });
    assert_eq!(floored, "// c\n");
}

use sittir_core::layout_kinds::{Flanks, LayoutKinds};
use sittir_core::points::{Point, PointSpan};
use sittir_core::prepare::{fill_slot_gaps, outermost, EdgeItem, SnapshotEdge, TriviaReach};

/// A snapshot item: where it lies, how far trivia leads or trails it, and the
/// edges a list gap beside it is written on.
struct Spanned {
    edge: SnapshotEdge,
    edges: Edges,
}
impl Prepare for Spanned {
    fn prepare(&mut self, _: &RenderContext<'_>) -> Result<(), RenderError> {
        Ok(())
    }
    fn gap_edges(&mut self) -> Option<&mut Edges> {
        Some(&mut self.edges)
    }
    fn snapshot_edge(&self) -> Option<SnapshotEdge> {
        Some(self.edge)
    }
}

use TriviaReach::{Bare, Unplaced};

const fn at(r0: u32, c0: u32, r1: u32, c1: u32) -> PointSpan {
    PointSpan { start: Point { row: r0, column: c0 }, end: Point { row: r1, column: c1 } }
}

fn spanned(span: PointSpan, leading: TriviaReach, trailing: TriviaReach) -> SlotValue<Spanned> {
    SlotValue::Node(Spanned { edge: SnapshotEdge { span, leading, trailing }, edges: Edges::default() })
}

const ADMITTED: &[KindId] = &[KindId(1), KindId(3), KindId(4)];

fn flanks_of(before: LayoutKinds, after: LayoutKinds) -> Flanks {
    Flanks { before, after }
}

#[test]
fn a_snapshot_root_resolves_its_stamped_flanks_to_the_arms_its_sites_admit() {
    let opts = ResolvedOptions::default();
    let sources = Sources(HashMap::new());
    let items = Vec::from([spanned(at(2, 0, 2, 6), Bare, Bare), spanned(at(4, 0, 4, 6), Bare, Bare)]);
    let flanks = root_flanks(items.first_item(&()), items.last_item(&()), flanks_of(LayoutKinds::BLANKLINE, LayoutKinds::NEWLINE), ADMITTED, ADMITTED, &FLANKS, &ctx(&opts, &sources));
    assert_eq!(flanks, Edges { before: Some(wire(4)), after: Some(wire(3)) });
    let unstamped = root_flanks(items.first_item(&()), items.last_item(&()), Flanks::default(), ADMITTED, ADMITTED, &FLANKS, &ctx(&opts, &sources));
    assert_eq!(unstamped, Edges { before: None, after: None }, "a root its read stamped no flanks on leaves them unset");
}

#[test]
fn a_snapshot_edge_item_with_unplaced_trivia_on_that_side_leaves_the_edge_unset() {
    let opts = ResolvedOptions::default();
    let sources = Sources(HashMap::new());
    let items = Vec::from([spanned(at(2, 0, 2, 6), Unplaced, Bare), spanned(at(4, 0, 4, 6), Bare, Unplaced)]);
    let flanks = root_flanks(items.first_item(&()), items.last_item(&()), flanks_of(LayoutKinds::BLANKLINE, LayoutKinds::NEWLINE), ADMITTED, ADMITTED, &FLANKS, &ctx(&opts, &sources));
    assert_eq!(flanks, Edges { before: None, after: None });
}

#[test]
fn a_snapshot_root_with_no_items_resolves_its_flanks_around_its_inner_trivia() {
    let opts = ResolvedOptions::default();
    let sources = Sources(HashMap::new());
    let inner = Some(EdgeItem::Snapshot(SnapshotEdge { span: at(2, 0, 2, 7), leading: Bare, trailing: Bare }));
    let none: Vec<SlotValue<Spanned>> = Vec::new();
    let (first, last) = (outermost(none.first_item(&()), inner.clone(), Side::Before), outermost(none.last_item(&()), inner, Side::After));
    let flanks = root_flanks(first, last, flanks_of(LayoutKinds::BLANKLINE, LayoutKinds::BLANKLINE), ADMITTED, ADMITTED, &FLANKS, &ctx(&opts, &sources));
    assert_eq!(flanks, Edges { before: Some(wire(4)), after: Some(wire(4)) });
}

#[test]
fn an_edited_root_resolves_its_stamped_flanks_around_the_inner_entries_its_edit_copied() {
    let opts = ResolvedOptions::default();
    let sources = Sources(HashMap::new());
    let none: Vec<SlotValue<Spanned>> = Vec::new();
    let edges = |inner: EdgeItem<'static>| {
        let (first, last) = (outermost(none.first_item(&()), Some(inner.clone()), Side::Before), outermost(none.last_item(&()), Some(inner), Side::After));
        root_flanks(first, last, flanks_of(LayoutKinds::NEWLINE, LayoutKinds::TIGHT), ADMITTED, ADMITTED, &FLANKS, &ctx(&opts, &sources))
    };
    assert_eq!(edges(EdgeItem::Stamped), Edges { before: Some(wire(3)), after: Some(wire(1)) });
    assert_eq!(edges(EdgeItem::Rebuilt), Edges { before: None, after: None }, "an entry that was rebuilt takes no edge from the stamp");
}

#[test]
fn the_outermost_end_of_a_root_is_its_inner_trivia_when_that_lies_beyond_its_end_item() {
    let item = spanned(at(2, 0, 2, 6), Bare, Bare);
    let inner = Some(EdgeItem::Snapshot(SnapshotEdge { span: at(1, 0, 3, 4), leading: Bare, trailing: Bare }));
    let edge = |item: Option<EdgeItem<'_>>| match item {
        Some(EdgeItem::Snapshot(edge)) => edge.span,
        other => panic!("a snapshot end, not {other:?}"),
    };
    assert_eq!(edge(outermost(item.first_item(&()), inner, Side::Before)), at(1, 0, 3, 4));
    assert_eq!(edge(outermost(item.last_item(&()), None, Side::After)), at(2, 0, 2, 6));
}

fn slot(before: Option<KindId>, after: Option<KindId>) -> sittir_core::layout::SlotLayout {
    sittir_core::layout::SlotLayout { slot: "_item".to_string(), before, after, separator: None }
}

/// An edge's arm and strength, where one is set.
type ArmAt = Option<(KindId, Option<SeamStrength>)>;

fn edge_arms(item: Option<&SlotValue<Spanned>>) -> (ArmAt, ArmAt) {
    match item {
        Some(SlotValue::Node(item)) => (item.edges.before.map(|e| (e.arm, e.strength)), item.edges.after.map(|e| (e.arm, e.strength))),
        _ => (None, None),
    }
}

#[test]
fn a_slot_layout_gives_every_gap_between_present_items_its_classes_at_slot_strength() {
    let strength = Some(sittir_core::spacing::SeamStrength::Slot);
    let mut items = [Some(spanned(at(0, 0, 0, 1), Bare, Bare)), None, Some(spanned(at(0, 3, 0, 4), Bare, Bare)), Some(spanned(at(0, 6, 0, 7), Bare, Bare))];
    fill_slot_gaps(items.iter_mut().map(Option::as_mut), Some(&slot(Some(KindId(1)), Some(KindId(3)))));
    assert_eq!(edge_arms(items[0].as_ref()), (None, Some((KindId(1), strength))));
    assert_eq!(edge_arms(items[1].as_ref()), (None, None));
    assert_eq!(edge_arms(items[2].as_ref()), (Some((KindId(3), strength)), Some((KindId(1), strength))));
    assert_eq!(edge_arms(items[3].as_ref()), (Some((KindId(3), strength)), None));
}

#[test]
fn a_slot_layout_leaves_an_edge_already_set_and_a_side_it_stores_nothing_for() {
    let mut first = spanned(at(0, 0, 0, 1), Bare, Bare);
    if let SlotValue::Node(item) = &mut first {
        item.edges.after = Some(wire(2));
    }
    let mut items = [Some(first), Some(spanned(at(0, 3, 0, 4), Bare, Bare))];
    fill_slot_gaps(items.iter_mut().map(Option::as_mut), Some(&slot(Some(KindId(1)), None)));
    assert_eq!(edge_arms(items[0].as_ref()).1.map(|(arm, _)| arm), Some(KindId(2)));
    assert_eq!(edge_arms(items[1].as_ref()), (None, None));
}

/// Kinds 3, 4 and 5 are seated at sites 0, 1 and 2, whose arms are 70, 80
/// and 85; site 3 is the slot's wildcard run and site 4 kind 5's own.
static RUN_SEATS: &[Option<SiteId>] = &[None, None, None, Some(SiteId(0)), Some(SiteId(1)), Some(SiteId(2))];
static RUNS: &[(SiteId, SiteId)] = &[(SiteId(2), SiteId(4))];

fn run_options(wildcard: u16, kind_five: u16) -> ResolvedOptions {
    ResolvedOptions { spacing: arms(&[70, 80, 85, wildcard, kind_five]), ..ResolvedOptions::default() }
}

fn filled<const N: usize>(opts: &ResolvedOptions, mut items: [Option<SlotValue<Seatable>>; N]) -> [Option<KindId>; N] {
    let sources = Sources(HashMap::new());
    let ctx = ctx(opts, &sources);
    fill_runs(items.iter_mut().map(Option::as_mut), RUN_SEATS, RUNS, Some(SiteId(3)), &ctx);
    fill_seated_gaps(items.iter_mut().map(Option::as_mut), RUN_SEATS, &ctx);
    std::array::from_fn(|at| after_of(items[at].as_ref()))
}

#[test]
fn a_run_boundary_takes_the_ending_kinds_run() {
    let after = filled(&run_options(90, 0), [seatable(3), seatable(3), seatable(4)]);
    assert_eq!(after[1], Some(KindId(90)));
    assert_eq!(after[2], None);
}

#[test]
fn a_same_kind_gap_keeps_its_seat() {
    let after = filled(&run_options(90, 0), [seatable(3), seatable(3), seatable(4)]);
    assert_eq!(after[0], Some(KindId(70)));
}

#[test]
fn an_unset_run_leaves_the_seat() {
    let after = filled(&run_options(KindId::BLANK.get(), KindId::BLANK.get()), [seatable(3), seatable(4), seatable(4)]);
    assert_eq!(after[0], Some(KindId(70)));
}

#[test]
fn a_kind_run_beats_the_wildcard_run_and_an_unset_one_falls_to_it() {
    let set = filled(&run_options(90, 91), [seatable(5), seatable(4), seatable(4)]);
    assert_eq!(set[0], Some(KindId(91)));
    let unset = filled(&run_options(90, KindId::BLANK.get()), [seatable(5), seatable(4), seatable(4)]);
    assert_eq!(unset[0], Some(KindId(90)));
}

#[test]
fn an_edge_the_node_carries_keeps_its_value_against_a_run() {
    let carried = Some(SlotValue::Node(Seatable { kind: 3, edges: Edges { before: None, after: Some(wire(1)) } }));
    assert_eq!(filled(&run_options(90, 0), [carried, seatable(4)])[0], Some(KindId(1)));
}

#[test]
fn a_run_is_never_written_after_the_last_present_item() {
    let after = filled(&run_options(90, 0), [seatable(3), None, seatable(4), None]);
    assert_eq!(after, [Some(KindId(90)), None, None, None]);
}

/// A seatable item that counts the times its seat is asked for.
struct Counted<'a> {
    inner: Seatable,
    asked: &'a std::cell::Cell<usize>,
}
impl SeatTarget for Counted<'_> {
    fn seat_target(&mut self, table: &[Option<SiteId>], ctx: &RenderContext<'_>) -> Option<(&mut Edges, SiteId)> {
        self.asked.set(self.asked.get() + 1);
        self.inner.seat_target(table, ctx)
    }
}

fn counted(kind: u16, asked: &std::cell::Cell<usize>) -> SlotValue<Counted<'_>> {
    SlotValue::Node(Counted { inner: Seatable { kind, edges: Edges::default() }, asked })
}

#[test]
fn a_list_with_no_run_set_asks_no_item_for_its_seat() {
    let opts = run_options(KindId::BLANK.get(), KindId::BLANK.get());
    let sources = Sources(HashMap::new());
    let asked = std::cell::Cell::new(0);
    let mut items = [counted(3, &asked), counted(4, &asked), counted(5, &asked)].map(Some);
    fill_runs(items.iter_mut().map(Option::as_mut), RUN_SEATS, RUNS, Some(SiteId(3)), &ctx(&opts, &sources));
    assert_eq!(asked.get(), 0);
}

#[test]
fn a_seated_gap_asks_its_item_for_its_seat_once() {
    let opts = run_options(90, 0);
    let sources = Sources(HashMap::new());
    let asked = std::cell::Cell::new(0);
    let mut items = [counted(3, &asked), counted(4, &asked), counted(5, &asked)].map(Some);
    fill_seated_gaps(items.iter_mut().map(Option::as_mut), RUN_SEATS, &ctx(&opts, &sources));
    assert_eq!(asked.get(), 2);
}
