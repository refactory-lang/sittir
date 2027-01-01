//! Resolved render options: one whitespace kind id per spacing site, one
//! bitflag per flank site, and the indentation unit.

use crate::heap::HeapBytes;
use crate::types::{EdgeRow, FieldId, FlankId, KindId, SiteId};

/// The seams a kind wraps around itself: the spacing site on each side, or
/// none when the kind owns no seam there; and what its template places at
/// each of its boundaries.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct EdgeSite {
    pub before: Option<SiteId>,
    pub after: Option<SiteId>,
    /// Per arm token kind, the site its edge uses on the side before, when the
    /// kind's edge is a choice of tokens that resolve one by one.
    pub before_arms: &'static [ArmSite],
    /// As `before_arms`, for the side after.
    pub after_arms: &'static [ArmSite],
    /// Per kind of the node's first child, what the kind's template places
    /// between its before edge and that child, in `next` order.
    pub before_bounds: &'static [BoundaryArm],
    /// As `before_bounds`, between the node's last child and its after edge.
    pub after_bounds: &'static [BoundaryArm],
}

impl EdgeSite {
    /// Whether the kind owns an edge seam, a site or an arm on either side.
    #[must_use]
    pub const fn owns_edges(&self) -> bool {
        self.before.is_some() || self.after.is_some() || !self.before_arms.is_empty() || !self.after_arms.is_empty()
    }
}

/// What a kind's template places at one boundary when the child there is
/// shown as kind `next` (`read::display_id`) and, for an arm whose `next`
/// reaches that boundary through more than one slot, is tagged with `field`
/// (an arm with no field after those takes a child none of them tags, such as
/// a fixed token of the template): a coordinate of the kind places the same
/// marks at that edge of its bytes (`RenderSink::boundary`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct BoundaryArm {
    pub next: KindId,
    pub field: Option<FieldId>,
    pub marks: &'static [BoundaryMark],
}

/// One write a template makes at a boundary, through the sink's own entry
/// point for it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BoundaryMark {
    /// A spacing site (`RenderSink::site_at`).
    Site(SiteId),
    /// A list's flank site (`RenderSink::flank_at`).
    Flank(SiteId),
    /// A fixed seam (`RenderSink::seam`).
    Seam(crate::layout_kinds::LayoutKinds),
}

/// One arm of a token-set edge: the arm token's kind id and the spacing site
/// that arm's edge uses.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ArmSite {
    pub arm: KindId,
    pub site: SiteId,
}

#[derive(Debug, Clone, PartialEq, Eq)]
#[allow(unpredictable_function_pointer_comparisons, reason = "options compare equal in tests, where one grammar's tables are one function")]
pub struct ResolvedOptions {
    /// Per spacing site, in generated site order: the resolved arm and the strength it writes at.
    pub spacing: Vec<crate::slot::SeamArm>,
    /// `Delimiter` bitflag per flank site, in generated site order; 0 leaves the field unset.
    pub delimiter: Vec<crate::types::Delimiter>,
    /// The indentation unit the writer repeats once per depth after a newline.
    pub indent: String,
    /// The spelling every line break of a render takes.
    pub newline: String,
    /// The columns a line is kept within by breaking lists; unset breaks none.
    pub width: Option<u32>,
    /// The edge rows of the kinds that own edge seams.
    pub edges: &'static [EdgeSite],
    /// Per kind id, its row in `edges`, if it owns one.
    pub edge_rows: &'static [Option<EdgeRow>],
    /// Per spacing site, in vector order: the arm its table holds by default and the strength that default carries.
    pub sites: &'static [SiteSpec],
    /// The arms a site admits.
    pub allowed: fn(SiteId) -> &'static [KindId],
    /// Whether a comment's text makes it a doc comment, which stays where it
    /// was set; none in a language whose comments that end a line are never
    /// doc comments.
    pub doc_comment: Option<fn(&[u8]) -> bool>,
    /// The closing punctuation a line may always end behind: a held comment
    /// goes past these, and where there is none no comment is held.
    pub line_may_end_after: &'static [u8],
    /// What a line break outside brackets takes before it, so that the line
    /// goes on. Where a grammar names it, a line may end only inside
    /// brackets: a comment that would end its line outside them is held until
    /// the output's next line break. Empty where a line may end anywhere.
    pub newline_outside: &'static [u8],
    /// Per kind id, the kind's flags (`KindFlags`).
    pub kind_flags: &'static [KindFlags],
    /// Per kind id of a wrapper, the way its seat passes through to the node
    /// it holds; none for any other kind (`prepare::SeatSlot`).
    pub seat_wrappers: &'static [Option<SeatPath>],
    /// Per kind id of a list, the site its items' separator reads; none for
    /// any other kind.
    pub separator_sites: &'static [Option<SiteId>],
    /// Per kind id of a token whose render writes no text (a zero-width
    /// token, such as an automatic semicolon), the seam it writes in its
    /// place; none for any other kind.
    pub token_seams: &'static [Option<crate::layout_kinds::LayoutKinds>],
}

impl HeapBytes for ResolvedOptions {
    fn heap_bytes(&self) -> usize {
        let Self { spacing, delimiter, indent, newline, width: _, edges, edge_rows, sites, allowed: _, doc_comment: _, line_may_end_after, newline_outside, kind_flags, seat_wrappers, separator_sites, token_seams } = self;
        spacing.heap_bytes()
            + delimiter.heap_bytes()
            + indent.heap_bytes()
            + newline.heap_bytes()
            + edges.heap_bytes()
            + edge_rows.heap_bytes()
            + sites.heap_bytes()
            + line_may_end_after.heap_bytes()
            + newline_outside.heap_bytes()
            + kind_flags.heap_bytes()
            + seat_wrappers.heap_bytes()
            + separator_sites.heap_bytes()
            + token_seams.heap_bytes()
    }
}

/// How a wrapper's seat reaches the node it holds.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SeatPath {
    /// Its first named child that is not an extra: the wrapper's unfielded content.
    Content,
    /// Its child tagged with the field.
    Field(crate::types::FieldId),
}

/// A kind's flags in the kind flag table, as a set.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct KindFlags(pub u16);

impl KindFlags {
    pub const NONE: Self = Self(0);
    /// The parser's anonymous kind: a token, never an owner of trivia.
    pub const ANON: Self = Self(1);
    /// A kind whose text ends only at a line break, and is not the end of an
    /// enclosing kind that does: the node written after it starts a new line.
    pub const LINE_TERMINATED: Self = Self(1 << 1);
    /// A kind whose rule ends in the grammar's declared newline token, which
    /// its span leaves out, and is not the end of an enclosing kind that does:
    /// the node written after it starts a new line.
    pub const LINE_BREAK_TERMINATED: Self = Self(1 << 2);
    /// A kind whose node is one token, its own text, whether built or read (a
    /// text leaf or an interior kind): what the parser nests inside it is
    /// part of that token, so a query walk returns the node but does not
    /// enter it.
    pub const OWN_TEXT: Self = Self(1 << 3);
    /// A kind whose last token can join the token written after it into a
    /// third token: some grammar position that can end the kind holds a
    /// derived `next` bit (`render::JoinArm::next`), or the kind is a token
    /// some of whose texts join by themselves, as a number does with a `.`
    /// (`render::RenderSink::joins_next`). A slice arms its right edge where
    /// its own kind or its last token's has this flag.
    pub const JOINS_NEXT: Self = Self(1 << 4);
    /// A list item kind that spells nothing but the fixed token another item
    /// of its list ends with (an empty statement): no line break goes
    /// before it, whatever the options' arm for the list's gaps.
    pub const TERMINATOR_ONLY: Self = Self(1 << 5);
    /// A kind whose text ends in layout: the run of line breaks that ends it
    /// takes the render's newline, where any other line break in a token or a
    /// comment keeps its bytes. A layout trivia kind (a whitespace member, a
    /// depth member, a line continuation), a token that is either line breaks
    /// or holds none (go's statement terminator, java's line terminator after
    /// a text block's opening delimiter), a token whose own last piece is its
    /// line's break (rust's shebang), a kind whose text ends only at a line
    /// break, a line comment and each part of it that runs to the end of the
    /// line, and a part of a directive whose text takes the `\r` of its
    /// line's break (`SWALLOWS_CR`), C#'s directive argument. The text of any
    /// entry of a side ends so, whatever its kind (`TriviaText::write`).
    pub const LAYOUT_BREAKS: Self = Self(1 << 6);
    /// A kind whose text can stop between the two bytes of a `\r\n` that is
    /// its line's: its pattern takes a `\r` where it takes no `\n`. A `\r`
    /// that ends it with a `\n` after it in the source begins the line break
    /// after it, and is written with that break (a line comment, C#'s
    /// directive argument). A token that takes either there, an escape, keeps
    /// its `\r`: the token after it holds the `\n`.
    pub const SWALLOWS_CR: Self = Self(1 << 7);
    /// A comment or directive, or a part of one, whose slots don't spell all
    /// of its text, as C#'s directives don't: the blanks between their tokens
    /// and a comment behind them are in no slot. A node of the kind keeps its text beside
    /// its slots (`NodeLayout::text`, a parsed record's `SideRecord::at`),
    /// which is what it prints until a slot of it changes.
    pub const KEEPS_TEXT: Self = Self(1 << 8);

    /// Whether the set holds any flag of `other`.
    #[must_use]
    pub const fn has(self, other: Self) -> bool {
        self.0 & other.0 != 0
    }
}


/// One spacing site's default arm and the strength a default carries into the writer.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SiteSpec {
    pub default_arm: KindId,
    pub strength: crate::spacing::SeamStrength,
}

impl SiteSpec {
    /// `arm` at this site: the default's strength when it is the default, declared otherwise.
    #[must_use]
    pub fn seam(&self, arm: KindId) -> crate::slot::SeamArm {
        let strength = if arm == self.default_arm { self.strength } else { crate::spacing::SeamStrength::Declared };
        crate::slot::SeamArm { arm, strength }
    }
}

/// One edge a node carries: the arm, and the strength it writes at when
/// the stamp knows it. The render side stamps both, from the site that set the
/// edge (the kind's own edge site, or the seat of the list that holds the
/// node), so a seated gap writes at its own site's strength. A stamp without a
/// strength writes at the strength the kind's edge site gives that arm, which
/// is why the strength is optional.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct EdgeArm {
    pub arm: KindId,
    pub strength: Option<crate::spacing::SeamStrength>,
}

impl From<crate::slot::SeamArm> for EdgeArm {
    fn from(seam: crate::slot::SeamArm) -> Self {
        EdgeArm { arm: seam.arm, strength: Some(seam.strength) }
    }
}

/// The two edges every node carries in its base. An unset side is
/// filled by `prepare_edges` from the kind's edge row, or by a seat.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Edges {
    pub before: Option<EdgeArm>,
    pub after: Option<EdgeArm>,
}

impl Edges {
    /// No edge set on either side: what a node whose base carries no edges answers.
    pub const NONE: Edges = Edges { before: None, after: None };
}

/// A node that carries its kind's edges in its base.
pub trait Edged {
    fn kind_id(&self) -> KindId;
    fn edges(&self) -> &Edges;
    fn edges_mut(&mut self) -> &mut Edges;
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Side {
    Before,
    After,
}

impl Default for ResolvedOptions {
    fn default() -> Self {
        Self {
            spacing: Vec::new(),
            delimiter: Vec::new(),
            indent: String::new(),
            newline: "\n".to_string(),
            width: None,
            edges: &[],
            edge_rows: &[],
            sites: &[],
            allowed: |_| &[],
            doc_comment: None,
            line_may_end_after: &[],
            newline_outside: &[],
            kind_flags: &[],
            seat_wrappers: &[],
            separator_sites: &[],
            token_seams: &[],
        }
    }
}

impl ResolvedOptions {
    /// Every site at its default arm.
    #[must_use]
    pub fn default_spacing(sites: &[SiteSpec]) -> Vec<crate::slot::SeamArm> {
        sites.iter().map(|spec| spec.seam(spec.default_arm)).collect()
    }

    /// The edge seams the resolved options give a node of `kind`, or none when
    /// the kind owns no edge site or arm (a row of boundary arms alone).
    #[must_use]
    pub fn edge_arms(&self, kind: KindId) -> Option<crate::slot::CoordinateEdges> {
        let row = self.edge_row(kind).filter(|row| row.owns_edges())?;
        Some(crate::slot::CoordinateEdges {
            before: row.before.map(|site| self.edge_seam(site, None)),
            after: row.after.map(|site| self.edge_seam(site, None)),
        })
    }

    /// The seam a token of `kind` writes in place of text, when its render
    /// writes none.
    #[must_use]
    pub fn token_seam(&self, kind: KindId) -> Option<crate::layout_kinds::LayoutKinds> {
        self.token_seams.get(kind.index()).copied().flatten()
    }

    /// The separator kind the options write between the items of a list of
    /// `kind`, or none for a kind that holds no separator site.
    #[must_use]
    pub fn separator_of(&self, kind: KindId) -> Option<KindId> {
        let site = (*self.separator_sites.get(kind.index())?)?;
        Some(self.site_arm(site).arm)
    }

    #[must_use]
    pub fn site_arm(&self, site: SiteId) -> crate::slot::SeamArm {
        self.spacing[site.index()]
    }

    /// The `Delimiter` bitflag resolved for a flank site.
    #[must_use]
    pub fn delimiter_at(&self, site: FlankId) -> crate::types::Delimiter {
        self.delimiter[site.index()]
    }

    /// Resolve `site` to an arm an options object names. A named arm weighs as
    /// a declared one even when it is the site's default: the caller chose it,
    /// so it must win a seam merge the default would lose.
    pub fn set_arm(&mut self, site: SiteId, arm: KindId) {
        self.spacing[site.index()] = crate::slot::SeamArm { arm, strength: crate::spacing::SeamStrength::Named };
    }

    /// Whether an engine or per-call options object named `site`.
    #[must_use]
    pub fn is_named(&self, site: SiteId) -> bool {
        self.spacing.get(site.index()).is_some_and(|arm| arm.strength == crate::spacing::SeamStrength::Named)
    }

    /// What one side of a kind's edge writes: the stamp when one is set (at its
    /// own strength, or the site's spec strength for that arm when it carries
    /// none), else the site's resolved arm. None when the kind owns no edge row
    /// or the row has no site on that side.
    #[must_use]
    pub fn edge_arm(
        &self,
        kind: KindId,
        side: Side,
        stamped: Option<EdgeArm>,
        arm: Option<KindId>,
    ) -> Option<crate::slot::SeamArm> {
        let row = self.edge_row(kind)?;
        let (shared, arms) = match side {
            Side::Before => (row.before, row.before_arms),
            Side::After => (row.after, row.after_arms),
        };
        let site = arm.and_then(|arm| arms.iter().find(|a| a.arm == arm)).map_or(shared, |a| Some(a.site));
        Some(self.edge_seam(site?, stamped))
    }

    /// The arms a kind's edge on `side` resolves one by one: empty when the
    /// edge has one site for every token.
    #[must_use]
    pub fn edge_arm_sites(&self, kind: KindId, side: Side) -> &'static [ArmSite] {
        match (self.edge_row(kind), side) {
            (Some(row), Side::Before) => row.before_arms,
            (Some(row), Side::After) => row.after_arms,
            (None, _) => &[],
        }
    }

    fn edge_seam(&self, site: SiteId, stamped: Option<EdgeArm>) -> crate::slot::SeamArm {
        let site = site.index();
        match stamped {
            Some(EdgeArm { arm, strength: Some(strength) }) => crate::slot::SeamArm { arm, strength },
            Some(EdgeArm { arm, strength: None }) => {
                let seam = self.sites[site].seam(arm);
                let strength = if seam.strength == crate::spacing::SeamStrength::Declared { crate::spacing::SeamStrength::Named } else { seam.strength };
                crate::slot::SeamArm { arm, strength }
            }
            None => self.spacing[site],
        }
    }

    /// Whether `kind` carries `flag` in the kind flag table.
    #[must_use]
    pub fn kind_has(&self, kind: KindId, flag: crate::options::KindFlags) -> bool {
        self.kind_flags.get(kind.index()).is_some_and(|flags| flags.has(flag))
    }

    /// Whether a node of `kind` ends its line: it is line-terminated or
    /// ends in the declared newline token, so the line break after it is
    /// its own.
    #[must_use]
    pub fn ends_line(&self, kind: KindId) -> bool {
        self.kind_has(kind, crate::options::KindFlags::LINE_TERMINATED) || self.kind_has(kind, crate::options::KindFlags::LINE_BREAK_TERMINATED)
    }

    /// The boundary arms of `kind`'s row on `side` (`BoundaryArm`), in `next`
    /// order; none when the kind has no row or its row places nothing there.
    #[must_use]
    pub fn boundary_arms(&self, kind: KindId, side: Side) -> Option<&'static [BoundaryArm]> {
        let row = self.edge_row(kind)?;
        let arms = match side {
            Side::Before => row.before_bounds,
            Side::After => row.after_bounds,
        };
        (!arms.is_empty()).then_some(arms)
    }

    /// The marks of the arm in `arms` (`boundary_arms`) for a child shown as
    /// `next` and tagged with `field`; none when no arm names it.
    #[must_use]
    pub fn boundary_marks(arms: &'static [BoundaryArm], next: KindId, field: Option<FieldId>) -> &'static [BoundaryMark] {
        let start = arms.partition_point(|arm| arm.next < next);
        arms[start..]
            .iter()
            .take_while(|arm| arm.next == next)
            .find(|arm| arm.field.is_none() || arm.field == field)
            .map_or(&[], |arm| arm.marks)
    }

    /// The spacing sites of `kind`'s edge row, before and after it: `None` on a
    /// side the row has no site, or when the kind owns no edge row.
    #[must_use]
    pub fn edge_sites(&self, kind: KindId) -> (Option<SiteId>, Option<SiteId>) {
        self.edge_row(kind).map_or((None, None), |row| (row.before, row.after))
    }

    fn edge_row(&self, kind: KindId) -> Option<&EdgeSite> {
        let row = (*self.edge_rows.get(kind.index())?)?;
        Some(&self.edges[row.index()])
    }
}

/// One site an address leaf sets, with the site's canonical path for errors:
/// a `SiteId` under a spacing leaf, a `FlankId` under a delimiter leaf.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SiteRef<I> {
    pub site: I,
    pub path: &'static str,
}

/// One node of a grammar's address trie: a branch names the keys beneath it,
/// a leaf the sites its value sets.
#[derive(Debug)]
pub enum AddressNode {
    Branch { key: &'static str, path: &'static str, children: &'static [AddressNode] },
    Spacing { key: &'static str, sites: &'static [SiteRef<SiteId>] },
    Delimiter { key: &'static str, sites: &'static [SiteRef<FlankId>] },
}

impl AddressNode {
    fn key(&self) -> &'static str {
        match self {
            AddressNode::Branch { key, .. } | AddressNode::Spacing { key, .. } | AddressNode::Delimiter { key, .. } => key,
        }
    }
}

/// The generated facts an options object is read and resolved against.
pub struct OptionTables {
    pub addresses: &'static [AddressNode],
    pub allowed: fn(SiteId) -> &'static [KindId],
    pub delimiter_allowed: fn(FlankId) -> crate::types::Delimiter,
    pub depth_sites: &'static [(&'static str, &'static [SiteId])],
    pub indent: KindId,
    pub dedent: KindId,
    /// The characters an `indent` unit may be made of: the texts of the
    /// admitted `_space` and `_tab` whitespace members. Empty when the
    /// grammar admits neither, and then `indent` is not an option.
    pub indent_chars: &'static str,
    /// The spellings of one line break a render may take: the arms of the
    /// `_newline` whitespace member. Empty when the grammar admits no
    /// `_newline`, and then `newline` is not an option.
    pub newline_arms: &'static [&'static str],
    /// Whether the grammar's lists may break by width.
    pub width: bool,
}

/// A grammar's option tables, named by a marker type.
pub trait OptionSites {
    const TABLES: OptionTables;
}

/// The view of a JS-shaped object the trie walk reads.
pub trait OptionObject: Sized {
    fn keys(&self) -> Result<Vec<String>, String>;
    fn object(&self, key: &str) -> Result<Option<Self>, String>;
    fn number(&self, key: &str) -> Result<Option<u32>, String>;
    fn string(&self, key: &str) -> Result<Option<String>, String>;
    /// Whether `key` is present and set to `null`, which names a site's blank arm.
    fn is_null(&self, key: &str) -> Result<bool, String>;
}

/// The key of the group holding the whole-render settings.
pub const LAYOUT_KEY: &str = "layout";

/// The settings an options object names, read through a grammar's address
/// trie and applied over a base table by `resolve`.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Options<S> {
    pub indent: Option<String>,
    pub newline: Option<String>,
    pub width: Option<u32>,
    pub spacing: Vec<(SiteRef<SiteId>, u32)>,
    pub delimiter: Vec<(SiteRef<FlankId>, u32)>,
    sites: ::std::marker::PhantomData<S>,
}

impl<S: OptionSites> Options<S> {
    pub fn read<O: OptionObject>(obj: &O) -> Result<Self, String> {
        let mut options = Self {
            indent: None,
            newline: None,
            width: None,
            spacing: Vec::new(),
            delimiter: Vec::new(),
            sites: ::std::marker::PhantomData,
        };
        options.read_layout(obj)?;
        options.read_level(obj, S::TABLES.addresses, "")?;
        Ok(options)
    }

    /// The `layout` group: the settings of the whole render, `indent`,
    /// `newline` and `width`, each only where the grammar admits it.
    fn read_layout<O: OptionObject>(&mut self, obj: &O) -> Result<(), String> {
        let tables = S::TABLES;
        if !Self::has_layout() {
            return Ok(());
        }
        let Some(layout) = obj.object(LAYOUT_KEY)? else { return Ok(()) };
        for key in layout.keys()? {
            match key.as_str() {
                "indent" if !tables.indent_chars.is_empty() => self.indent = layout.string(&key)?,
                "newline" if !tables.newline_arms.is_empty() => self.newline = layout.string(&key)?,
                "width" if tables.width => {
                    self.width = layout.number(&key)?;
                    if self.width == Some(0) {
                        return Err(format!("options: {LAYOUT_KEY}/width is not a positive column count"));
                    }
                }
                _ => return Err(format!("options: unknown key {LAYOUT_KEY}/{key}")),
            }
        }
        Ok(())
    }

    fn has_layout() -> bool {
        !S::TABLES.indent_chars.is_empty() || !S::TABLES.newline_arms.is_empty() || S::TABLES.width
    }

    fn read_level<O: OptionObject>(&mut self, obj: &O, nodes: &'static [AddressNode], at: &str) -> Result<(), String> {
        for key in obj.keys()? {
            if at.is_empty() && key == LAYOUT_KEY && Self::has_layout() {
                continue;
            }
            let Some(node) = nodes.iter().find(|n| n.key() == key) else {
                return Err(if at.is_empty() {
                    format!("options: unknown key {key}")
                } else {
                    format!("options: {at}/{key} names no site")
                });
            };
            match node {
                AddressNode::Branch { path, children, .. } => {
                    if let Some(inner) = obj.object(&key)? {
                        self.read_level(&inner, children, path)?;
                    }
                }
                AddressNode::Spacing { sites, .. } => {
                    let value = if obj.is_null(&key)? { Some(u32::from(KindId::BLANK.get())) } else { obj.number(&key)? };
                    if let Some(value) = value {
                        self.spacing.extend(sites.iter().map(|site| (*site, value)));
                    }
                }
                AddressNode::Delimiter { sites, .. } => {
                    if let Some(value) = obj.number(&key)? {
                        self.delimiter.extend(sites.iter().map(|site| (*site, value)));
                    }
                }
            }
        }
        Ok(())
    }

    /// Apply the settings over `base`. A value a site does not admit, or an
    /// indent a kind's sites leave unbalanced, is an error naming it.
    pub fn resolve(&self, base: &ResolvedOptions) -> Result<ResolvedOptions, String> {
        let tables = S::TABLES;
        let mut table = base.clone();
        if let Some(indent) = &self.indent {
            if indent.is_empty() || !indent.chars().all(|c| tables.indent_chars.contains(c)) {
                return Err(format!(
                    "options: indent {indent:?} is not a unit of {:?} (one or more of them)",
                    tables.indent_chars.chars().collect::<Vec<_>>()
                ));
            }
            table.indent.clone_from(indent);
        }
        if let Some(newline) = &self.newline {
            if !tables.newline_arms.contains(&newline.as_str()) {
                let arms = tables.newline_arms.iter().map(|arm| format!("'{}'", arm.escape_default())).collect::<Vec<_>>().join(", ");
                return Err(format!("options: newline {newline:?} is not one of [{arms}]"));
            }
            table.newline.clone_from(newline);
        }
        table.width = self.width.or(table.width);
        for (site, value) in &self.spacing {
            let allowed = (tables.allowed)(site.site);
            match u16::try_from(*value).map(KindId) {
                Ok(id) if allowed.contains(&id) => table.set_arm(site.site, id),
                _ => {
                    let allowed = allowed.iter().map(ToString::to_string).collect::<Vec<_>>().join(", ");
                    return Err(format!("options: {} does not admit kind id {value} (allowed: [{allowed}])", site.path));
                }
            }
        }
        for (site, value) in &self.delimiter {
            let allowed = (tables.delimiter_allowed)(site.site);
            match u8::try_from(*value).map(crate::types::Delimiter) {
                Ok(flags) if flags.within(allowed) => table.delimiter[site.site.index()] = flags,
                _ => return Err(format!("options: {} does not admit delimiter {value} (allowed bits: {allowed})", site.path)),
            }
        }
        for (kind, sites) in tables.depth_sites {
            let mut depth = 0usize;
            for site in *sites {
                let value = table.spacing[site.index()].arm;
                if tables.indent != KindId::BLANK && value == tables.indent {
                    depth += 1;
                } else if tables.dedent != KindId::BLANK && value == tables.dedent {
                    if depth == 0 {
                        return Err(format!("options: {kind} dedents an indent it never opened"));
                    }
                    depth -= 1;
                }
            }
            if depth != 0 {
                return Err(format!("options: {kind} opens an indent it never dedents"));
            }
        }
        Ok(table)
    }
}

impl OptionObject for ::serde_json::Map<String, ::serde_json::Value> {
    fn keys(&self) -> Result<Vec<String>, String> {
        Ok(self.keys().cloned().collect())
    }

    fn object(&self, key: &str) -> Result<Option<Self>, String> {
        match self.get(key) {
            None | Some(::serde_json::Value::Null) => Ok(None),
            Some(::serde_json::Value::Object(map)) => Ok(Some(map.clone())),
            Some(other) => Err(format!("options: {key} must be an object, not {other}")),
        }
    }

    fn number(&self, key: &str) -> Result<Option<u32>, String> {
        match self.get(key) {
            None | Some(::serde_json::Value::Null) => Ok(None),
            Some(value) => value
                .as_f64()
                .ok_or_else(|| format!("options: {key} must be a kind id, not {value}"))
                .and_then(|v| option_number(key, v))
                .map(Some),
        }
    }

    fn string(&self, key: &str) -> Result<Option<String>, String> {
        match self.get(key) {
            None | Some(::serde_json::Value::Null) => Ok(None),
            Some(::serde_json::Value::String(s)) => Ok(Some(s.clone())),
            Some(other) => Err(format!("options: {key} must be a string, not {other}")),
        }
    }

    fn is_null(&self, key: &str) -> Result<bool, String> {
        Ok(matches!(self.get(key), Some(::serde_json::Value::Null)))
    }
}

/// Whether a JSON-shaped number is a kind id or bitflag: a whole number that fits a `u32`.
pub fn option_number(key: &str, value: f64) -> Result<u32, String> {
    crate::types::exact_whole(value)
        .ok()
        .and_then(|whole| u32::try_from(whole).ok())
        .ok_or_else(|| format!("options: {key} must be a kind id, not {value}"))
}

#[cfg(feature = "napi-bindings")]
impl OptionObject for ::napi::bindgen_prelude::Object<'_> {
    fn keys(&self) -> Result<Vec<String>, String> {
        ::napi::bindgen_prelude::Object::keys(self).map_err(|e| e.reason)
    }

    fn object(&self, key: &str) -> Result<Option<Self>, String> {
        self.get::<Option<Self>>(key).map(Option::flatten).map_err(|e| e.reason)
    }

    fn number(&self, key: &str) -> Result<Option<u32>, String> {
        let value = self.get::<Option<f64>>(key).map(Option::flatten).map_err(|e| e.reason)?;
        value.map(|v| option_number(key, v)).transpose()
    }

    fn string(&self, key: &str) -> Result<Option<String>, String> {
        self.get::<Option<String>>(key).map(Option::flatten).map_err(|e| e.reason)
    }

    fn is_null(&self, key: &str) -> Result<bool, String> {
        let value = self.get::<::napi::Unknown>(key).map_err(|e| e.reason)?;
        match value {
            None => Ok(false),
            Some(value) => value.get_type().map(|t| t == ::napi::ValueType::Null).map_err(|e| e.reason),
        }
    }
}

#[cfg(feature = "napi-bindings")]
impl<S: OptionSites> ::napi::bindgen_prelude::FromNapiValue for Options<S> {
    unsafe fn from_napi_value(env: ::napi::sys::napi_env, napi_val: ::napi::sys::napi_value) -> ::napi::Result<Self> {
        // SAFETY: napi calls `from_napi_value` with `napi_val` live in `env`.
        let obj = unsafe { ::napi::bindgen_prelude::Object::from_napi_value(env, napi_val)? };
        Self::read(&obj).map_err(::napi::Error::from_reason)
    }
}

/// The indentation unit of `source`, from its indent steps.
///
/// A step is the leading whitespace a non-blank line adds on top of the
/// previous non-blank line's (when it extends it). The most frequent step is
/// the unit, so nesting depth never votes: a two-space file nested four deep
/// still steps by two spaces. `None` when the source never indents or when
/// two steps tie; otherwise the unit, whatever whitespace it is made of.
#[must_use]
pub fn indent_unit(source: &str) -> Option<String> {
    let mut steps: Vec<(&str, usize)> = Vec::new();
    let mut previous = "";
    for line in source.lines() {
        let body = line.trim_start_matches([' ', '\t']);
        if body.is_empty() {
            continue;
        }
        let leading = &line[..line.len() - body.len()];
        if leading.len() > previous.len() && leading.starts_with(previous) {
            let step = &leading[previous.len()..];
            match steps.iter_mut().find(|(s, _)| *s == step) {
                Some((_, count)) => *count += 1,
                None => steps.push((step, 1)),
            }
        }
        previous = leading;
    }
    let top = steps.iter().map(|(_, count)| *count).max()?;
    let mut leaders = steps.iter().filter(|(_, count)| *count == top);
    let (unit, _) = leaders.next()?;
    if leaders.next().is_some() {
        return None;
    }
    Some(unit.to_string())
}

/// What a source's layout sets apart from a base table, as render options:
/// the indentation unit (`indent_unit`), and the arm of each of the root's
/// edges that the source's whitespace at the file's start and end
/// classifies to. A parse that adopts its source's style lays it over the
/// engine's defaults.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct InferredOptions {
    pub indent: Option<String>,
    pub edges: Vec<(SiteId, KindId)>,
}

impl InferredOptions {
    /// The layer `source`, whose root is of `root`, sets apart from `base`.
    #[must_use]
    pub fn infer(source: &str, root: KindId, base: &ResolvedOptions, tables: &OptionTables, whitespace: &crate::render::WhitespaceTable) -> Self {
        let indent = indent_unit(source).filter(|unit| *unit != base.indent);
        let (before, after) = base.edge_sites(root);
        let leading = &source[..source.len() - source.trim_start().len()];
        let trailing = &source[source.trim_end().len()..];
        let edges = [(before, leading), (after, trailing)]
            .into_iter()
            .filter_map(|(site, ws)| {
                let site = site?;
                let arm = crate::classify::classify_whitespace(ws.as_bytes(), (tables.allowed)(site), whitespace)?;
                (arm != base.spacing[site.index()].arm).then_some((site, arm))
            })
            .collect();
        InferredOptions { indent, edges }
    }

    /// `base` with this layer's entries resolved over it.
    #[must_use]
    pub fn over(&self, base: &ResolvedOptions) -> ResolvedOptions {
        let mut table = base.clone();
        if let Some(indent) = &self.indent {
            table.indent.clone_from(indent);
        }
        for &(site, arm) in &self.edges {
            table.spacing[site.index()] = crate::slot::SeamArm { arm, strength: crate::spacing::SeamStrength::Declared };
        }
        table
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_unit_is_the_step_a_line_adds_whatever_whitespace_it_is() {
        assert_eq!(indent_unit("fn main() {\n\tprintln!(\"hello\");\n}\n").as_deref(), Some("\t"));
        assert_eq!(indent_unit("fn main() {\n  println!(\"hello\");\n}\n").as_deref(), Some("  "));
        assert_eq!(indent_unit("fn main() {\n    println!(\"hello\");\n    let x = 1;\n}\n").as_deref(), Some("    "));
        assert_eq!(indent_unit("fn a() {\n   b();\n   c();\n}\n").as_deref(), Some("   "));
    }

    #[test]
    fn nesting_depth_never_votes_for_a_wider_unit() {
        assert_eq!(indent_unit("fn a() {\n  if x {\n    b();\n    c();\n    d();\n  }\n}\n").as_deref(), Some("  "));
        assert_eq!(indent_unit("fn a() {\n    if x {\n        b();\n        c();\n    }\n}\n").as_deref(), Some("    "));
    }

    #[test]
    fn an_unindented_source_has_no_unit() {
        assert_eq!(indent_unit("fn a() {}\nfn b() {}\n"), None);
    }
}
