//! The navigation interface: a node's facts by its descendant index
//! (`Kid`), its children in order and its parent, over a tree's source
//! text. Trivia placement, the source table and the engine's tree functions
//! read a tree through it, so each of their rules serves every backer. The
//! reader alone reads tree-sitter's tree itself, on a cursor the tree backer
//! lends it (`TreeNodes::reader`).

use crate::layout::LayoutWorkCounter;
use crate::options::Side;
use crate::tree_sitter;
use crate::types::{FieldId, KindId, NodeIndex, Span};
use std::sync::Arc;

/// What navigation reads of a node: its descendant index, numbered from the
/// tree's root; its bytes; the nodes under it, counting itself, which a
/// backer that meets a node with no count gives as 0 and answers whether it
/// has children when asked (`Nodes::has_children`); the kind it
/// has in the grammar and the kind the parser shows it as; the field it
/// fills in its parent; and whether it is named or an extra. Whether it is
/// an `ERROR` follows from the kind it is shown as (`Kid::error`). A read
/// takes these of every node it visits; whether a node is `MISSING` or
/// holds an error only an error search asks (`TreeNodes::missing`,
/// `Nodes::holds_error`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Kid {
    pub index: NodeIndex,
    pub start: u32,
    pub end: u32,
    pub count: u32,
    pub grammar: KindId,
    pub display: KindId,
    pub field: Option<FieldId>,
    pub named: bool,
    pub extra: bool,
}

impl Kid {
    /// The node `cursor`, created at the tree's root, stands on.
    #[must_use]
    pub fn at(cursor: &tree_sitter::TreeCursor<'_>) -> Self {
        Self::of(&cursor.node(), crate::read::index_of(cursor), crate::read::field_id(cursor))
    }

    /// `node`, at `index` and filling `field` in its parent.
    pub(crate) fn of(node: &tree_sitter::Node<'_>, index: NodeIndex, field: Option<FieldId>) -> Self {
        let Span { start, end } = Span::of(node);
        Self {
            index,
            start,
            end,
            count: crate::read::descendant_count(node),
            grammar: crate::read::grammar_id(node),
            display: crate::read::display_id(node),
            field,
            named: node.is_named(),
            extra: node.is_extra(),
        }
    }

    /// Whether the node is an `ERROR` (`shown_as_error`).
    #[must_use]
    pub fn error(&self) -> bool {
        shown_as_error(self.display)
    }

    /// Whether the node is an entry of a side: an extra, or an `ERROR`
    /// wherever the parser left it. Trivia, which no slot reads.
    #[must_use]
    pub fn entry(&self) -> bool {
        self.extra || self.error()
    }

    /// Whether the run of line breaks that ends the node's text is layout:
    /// an extra's ends its line, as does the text of a kind `layout` names
    /// (`options::KindFlags::LAYOUT_BREAKS`), asked of the symbol that parsed
    /// it, whose pattern the text fits, whatever kind it is shown as. An
    /// `ERROR` with no node in it keeps every byte.
    pub(crate) fn ends_in_layout(&self, layout: &dyn Fn(KindId) -> bool) -> bool {
        !self.error() && (self.extra || layout(self.grammar))
    }

    /// Whether the node is a leaf: no entry, and no node under it, read from
    /// its count, so a node met with none (count 0) is never one here: its
    /// backer answers whether it has children (`Nodes::has_children`).
    #[must_use]
    pub fn leaf(&self) -> bool {
        !self.entry() && self.count == 1
    }

    /// Whether the node holds trivia sides: named, no entry, and with width.
    /// Width is read from the tree here; a built node's child has the width
    /// of its rendered text, so a stored automatic semicolon, which renders
    /// `"\n"`, has width there.
    #[must_use]
    pub fn holder(&self) -> bool {
        self.named && !self.entry() && self.end > self.start
    }

    /// The node's bytes.
    #[must_use]
    pub fn span(&self) -> Span {
        Span { start: self.start, end: self.end }
    }

    /// Whether the node is a line break the grammar, `table` its whitespace
    /// table, reads as a token (`WhitespaceTable::is_line_break`).
    pub(crate) fn is_line_break(&self, source: &[u8], table: &crate::render::WhitespaceTable) -> bool {
        table.is_line_break(source, self.span(), self.grammar) || table.is_line_break(source, self.span(), self.display)
    }

    /// Whether the node's text goes on after a line break of `source` it ends
    /// in, so what the next line starts with is text and no indentation: an
    /// extra's does not, nor a line break's own (`Kid::is_line_break`).
    pub(crate) fn breaks_inside_text(&self, source: &[u8], table: &crate::render::WhitespaceTable) -> bool {
        self.span().ends_line(source) && !self.extra && !self.is_line_break(source, table)
    }

    /// How many bytes the node spans.
    #[must_use]
    pub fn width(&self) -> u32 {
        self.end - self.start
    }

    /// Whether the node's bytes hold the byte at `byte`.
    #[must_use]
    pub fn holds(&self, byte: u32) -> bool {
        self.start <= byte && byte < self.end
    }
}

/// A node's children, in order: one list, shared by each holder of it.
pub type Kids = Arc<[Kid]>;

/// Where a walk is (`Nodes::walk`): at a node it meets, or leaving a node
/// it entered, once that node's children are walked.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Step {
    Meet,
    Leave,
}

/// What a walk does next (`Nodes::walk`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Visit {
    /// At a node it meets: walks the node's children, then leaves it.
    Enter,
    /// At a node it meets: passes over the node's children. Leaving a node:
    /// goes on.
    Pass,
    /// Ends the walk.
    Stop,
}

/// Whether a node the parser shows as `display` is an `ERROR`, as
/// `Node::is_error` compares: the one test of it, on the kind the node is
/// shown as.
#[must_use]
pub fn shown_as_error(display: KindId) -> bool {
    display == KindId::ERROR
}

/// One value a slot of a node holds, as the node's record holds it
/// (`Nodes::slot_values`): a node the navigation met, with the kind its slot
/// holds it as, a set flag's or a count's being its token's, and whether it
/// is a unit, whose text is its kind's own where a record's or leaf's is its
/// bytes; a text that is no node, a text cell's or a set text flag's; or a
/// hole of a list, which is neither.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SlotContent<'t> {
    Node { kid: Kid, kind: KindId, unit: bool },
    Text(&'t [u8]),
    Hole,
}

/// How navigation finds the nodes of one parse: each node by its descendant
/// index, the root's being `NodeIndex::ROOT`, and the text their bytes index.
/// `kid`, `kids` and `parent` answer every question of the tree's shape, and
/// `missing` and `holds_error` those of its errors; the others answer what
/// the first three would, and a backer gives them only to answer without
/// reading every child.
pub trait Nodes<'t> {
    /// The source text the nodes' bytes index.
    fn text(&self) -> &'t [u8];
    /// The node at `index`.
    fn kid(&mut self, index: NodeIndex) -> Kid;
    /// The children of the node at `index`, in order.
    fn kids(&mut self, index: NodeIndex) -> Kids;
    /// The child of `holder` at its edge on `side`: its first, where that
    /// starts where `holder` does (`Side::Before`), or its last, where that
    /// ends where `holder` does (`Side::After`), found without listing its
    /// children. None where a fixed token a backer keeps no node of, a unit
    /// (`is_unit`) or blank space of `holder` stands there.
    fn edge(&mut self, holder: &Kid, side: Side) -> Option<Kid>;
    /// `edge`, the children with no bytes passed over.
    fn spelled_edge(&mut self, holder: &Kid, side: Side) -> Option<Kid>;
    /// The parent of the node at `index`, `None` for the root.
    fn parent(&mut self, index: NodeIndex) -> Option<NodeIndex>;
    /// Whether the node at `index` holds an error in its subtree, itself
    /// included: an `ERROR` or a `MISSING` node holds one, a lone `ERROR`
    /// token too. A record holds none but the `ERROR` it is: a side holds the
    /// others, and no record says where a `MISSING` node stood.
    fn holds_error(&mut self, index: NodeIndex) -> bool;

    /// The delimiter option the parse stored on the list `at`, itself `None`
    /// for a node that stores none; `None` for a backer that keeps no
    /// stored option, which resolves it from the node's children.
    fn stored_delimiter(&mut self, at: &Kid) -> Option<Option<crate::types::Delimiter>> {
        let _ = at;
        None
    }

    /// The outermost `ERROR` that is or holds the node at `index`, or `None`
    /// when none does. A tree whose root holds no error answers at once;
    /// otherwise the node's ancestors are climbed, so the cost follows the
    /// node's depth, not how many siblings precede it.
    fn error_holding(&mut self, index: NodeIndex) -> Option<Kid> {
        if !self.holds_error(NodeIndex::ROOT) {
            return None;
        }
        let mut outermost = None;
        let mut at = Some(index);
        while let Some(here) = at {
            let kid = self.kid(here);
            if kid.error() {
                outermost = Some(kid);
            }
            at = self.parent(here);
        }
        outermost
    }

    /// How many indexes name a node, from 0 up, where that is known
    /// before any is met.
    fn bound(&mut self) -> Option<u32> {
        Some(self.kid(NodeIndex::ROOT).count)
    }

    /// Whether `index` names a node.
    fn names(&mut self, index: NodeIndex) -> bool {
        self.bound().is_some_and(|bound| index.0 < bound)
    }

    /// Walks the subtree of the node at `from` in preorder, telling `visit`
    /// each node it meets and each node it leaves.
    fn walk(&mut self, from: NodeIndex, visit: &mut dyn FnMut(Step, &Kid) -> Visit) {
        let mut entered: Vec<(Kid, Kids, usize)> = Vec::new();
        let mut next = Some(self.kid(from));
        loop {
            if let Some(kid) = next.take() {
                match visit(Step::Meet, &kid) {
                    Visit::Stop => return,
                    Visit::Enter => {
                        let kids = self.kids(kid.index);
                        entered.push((kid, kids, 0));
                    }
                    Visit::Pass => {}
                }
            }
            let Some((_, kids, at)) = entered.last_mut() else { return };
            if let Some(&kid) = kids.get(*at) {
                *at += 1;
                next = Some(kid);
            } else if let Some((kid, ..)) = entered.pop() {
                if visit(Step::Leave, &kid) == Visit::Stop {
                    return;
                }
            }
        }
    }

    /// The first child of the node at `index` that ends past `byte`.
    fn child_past(&mut self, index: NodeIndex, byte: u32) -> Option<Kid> {
        self.kids(index).iter().find(|kid| kid.end > byte).copied()
    }

    /// The fixed token, unit or list separator the render body of `holder`
    /// writes at its edge on `side`, `arm` answering the separator the read's
    /// options write for a list of a kind; none where that edge is a child,
    /// and for a node with no record, whose edge is found by position.
    fn edge_token(&mut self, holder: &Kid, side: Side, arm: &dyn Fn(KindId) -> Option<KindId>) -> Option<KindId> {
        let _ = (holder, side, arm);
        None
    }

    /// The unit at the edge of `holder` on `side`: a child `holder` keeps as
    /// its kind alone, which has no place in the source (`is_unit`) and so is
    /// no `edge`, where the render body of `holder` writes nothing between it
    /// and that edge. None for a tree, each of whose nodes has a place.
    fn edge_unit(&mut self, holder: &Kid, side: Side) -> Option<Kid> {
        let _ = (holder, side);
        None
    }

    /// Whether the node at `index` is a unit its holder's cell or flag names,
    /// with no place in the source.
    fn is_unit(&mut self, index: NodeIndex) -> bool {
        let _ = index;
        false
    }

    /// Tells `visit` each value the slot numbered `number` of the node `at`
    /// holds, in order, as the node's record holds them (`SlotContent`), and
    /// answers whether the slot is available. `None` for a backer that keeps
    /// no record of the node, whose slots are found from its children.
    fn slot_values(&mut self, at: &Kid, number: crate::types::SlotId, visit: &mut dyn FnMut(SlotContent<'t>)) -> Option<bool> {
        let _ = (at, number, visit);
        None
    }
    /// Whether the node at `index` has a child: a node under it its listing
    /// gives (`kids`). A tree reads it from the node's count; a backer that
    /// meets a node with no count (`Kid::count` 0) answers it when asked.
    fn has_children(&mut self, index: NodeIndex) -> bool {
        self.kid(index).count > 1
    }

    /// `kid` with a count: its own, or for a node met with none, itself
    /// alone where it has no children and more than itself where it has.
    fn counted(&mut self, kid: Kid) -> Kid {
        if kid.count != 0 {
            return kid;
        }
        Kid { count: if self.has_children(kid.index) { 2 } else { 1 }, ..kid }
    }
}

/// Visits each level at the edge on `side` of `holder`, from the level
/// below it down: a child that starts (`Side::Before`) or ends
/// (`Side::After`) where its holder does, found with one `Nodes::edge` and
/// no node's children listed, until a node's render body writes a fixed
/// token, a unit or a list's separator there (`Nodes::edge_token`), the last
/// level. A child with nodes under it that its holder reads as a unit of
/// another kind, an enum kind's member read from its text, is the last level
/// too, as that unit. An `ERROR` is one too: it is its text. `stamped` is the kind a read stamps a level's grammar
/// and display kinds with, `unit` the id a holder's read stores a child as a
/// unit by, and `arm` the separator the options the tree was read with write
/// for a list of a kind.
pub fn for_each_edge_part(
    nodes: &mut dyn Nodes<'_>,
    holder: &Kid,
    side: Side,
    stamped: &dyn Fn(KindId, KindId) -> KindId,
    unit: &dyn Fn(&mut dyn Nodes<'_>, &Kid, &Kid) -> Option<KindId>,
    arm: &dyn Fn(KindId) -> Option<KindId>,
    visit: &mut dyn FnMut(crate::render::EdgeLevel),
) {
    let mut holder = *holder;
    while !holder.error() {
        if let Some(token) = nodes.edge_token(&holder, side, arm) {
            visit(crate::render::EdgeLevel { stamp: stamped(token, token), grammar: token, display: token, field: None });
            return;
        }
        let Some(child) = nodes.edge(&holder, side) else { return };
        let stamp = stamped(child.grammar, child.display);
        if let Some(member) = nodes.has_children(child.index).then(|| unit(nodes, &holder, &child)).flatten().filter(|&member| member != stamp) {
            visit(crate::render::EdgeLevel { stamp: stamped(member, member), grammar: member, display: member, field: None });
            return;
        }
        visit(crate::render::EdgeLevel { stamp, grammar: child.grammar, display: child.display, field: child.field });
        holder = child;
    }
}

/// The last node with bytes at `holder`'s end, level by level down
/// (`Nodes::spelled_edge`), so past a token of none there, as a dedent; none
/// under an `ERROR`, which is its text, or under a node of a kind
/// `line_terminated` names, since only the outermost one that goes on to the
/// end of its line has the flag (`options::KindFlags::LINE_TERMINATED`).
pub(crate) fn spelled_end(nodes: &mut dyn Nodes<'_>, holder: &Kid, line_terminated: &dyn Fn(KindId) -> bool) -> Kid {
    let mut holder = *holder;
    while !holder.error() && !line_terminated(holder.grammar) {
        let Some(child) = nodes.spelled_edge(&holder, Side::After) else { break };
        holder = child;
    }
    holder
}

/// Navigation over a tree-sitter tree: one cursor, created at the tree's
/// root, moved from where it last stood (`read::goto_from`). The root's
/// facts are read without a move. Its moves count in the
/// tree's layout work: the levels climbed (`LayoutWork::cursor_climbs`) and
/// the moves down from the root to below its children
/// (`LayoutWork::root_descents`).
pub struct TreeNodes<'t> {
    tree: &'t tree_sitter::Tree,
    text: &'t [u8],
    work: &'t LayoutWorkCounter,
    cursor: Option<tree_sitter::TreeCursor<'t>>,
}

impl<'t> TreeNodes<'t> {
    /// Navigation over `tree`, parsed from `text`, its cursor made on its
    /// first move, its moves counted in `work`.
    #[must_use]
    pub fn new(tree: &'t tree_sitter::Tree, text: &'t [u8], work: &'t LayoutWorkCounter) -> Self {
        Self { tree, text, work, cursor: None }
    }

    /// Whether the node at `index` is `MISSING`: a token the parser
    /// inserted, with no bytes.
    pub fn missing(&mut self, index: NodeIndex) -> bool {
        self.node(index).is_missing()
    }

    /// Navigation of what this one navigates that moves a copy of its
    /// cursor from where it stands, leaving its own where it is.
    #[must_use]
    pub fn copy(&mut self) -> Self {
        let tree = self.tree;
        let cursor = self.cursor.get_or_insert_with(|| tree.walk()).clone();
        Self { tree, text: self.text, work: self.work, cursor: Some(cursor) }
    }

    /// The cursor, standing on the node at `index`, for a reader, which
    /// reads tree-sitter's tree itself and numbers nodes from the root.
    pub fn reader(&mut self, index: NodeIndex) -> &mut tree_sitter::TreeCursor<'t> {
        let tree = self.tree;
        let cursor = self.cursor.get_or_insert_with(|| tree.walk());
        let moved = crate::read::goto_from_noting_top(cursor, NodeIndex::ROOT, index);
        self.work.cursor_climbs(moved.climbed);
        self.work.sibling_steps(moved.stepped);
        if moved.top && cursor.depth() > 1 {
            self.work.root_descents(1);
        }
        cursor
    }

    /// The tree's node at `index`, the root's read without a move.
    fn node(&mut self, index: NodeIndex) -> tree_sitter::Node<'t> {
        if index == NodeIndex::ROOT {
            return self.tree.root_node();
        }
        self.reader(index).node()
    }
}

/// The child of `holder`, on which `cursor` stands and ends, at its edge on
/// `side`: with `spelled` the one with bytes there (`Nodes::edge`,
/// `Nodes::spelled_edge`). Past an edge child with none, that one is found by
/// the byte it holds: a cursor that steps back to a sibling numbers its node
/// wrong.
pub(crate) fn edge_child(cursor: &mut tree_sitter::TreeCursor<'_>, holder: &Kid, side: Side, spelled: bool) -> Option<Kid> {
    let moved = match side {
        Side::Before => cursor.goto_first_child(),
        Side::After => cursor.goto_last_child(),
    };
    if !moved {
        return None;
    }
    let mut span = Span::of(&cursor.node());
    if spelled && span.range().is_empty() {
        cursor.goto_parent();
        let byte = if side == Side::Before { holder.start } else { holder.end.checked_sub(1)? };
        cursor.goto_first_child_for_byte(byte as usize)?;
        span = Span::of(&cursor.node());
    }
    let child = (span.at_edge(holder.span(), side) && !(spelled && span.range().is_empty())).then(|| Kid::at(cursor));
    cursor.goto_parent();
    child
}

impl<'t> Nodes<'t> for TreeNodes<'t> {
    fn text(&self) -> &'t [u8] {
        self.text
    }

    fn kid(&mut self, index: NodeIndex) -> Kid {
        if index == NodeIndex::ROOT {
            return Kid::of(&self.tree.root_node(), index, None);
        }
        Kid::at(self.reader(index))
    }

    fn holds_error(&mut self, index: NodeIndex) -> bool {
        let node = self.node(index);
        node.has_error() || shown_as_error(crate::read::display_id(&node))
    }

    fn kids(&mut self, index: NodeIndex) -> Kids {
        let cursor = self.reader(index);
        let mut kids = Vec::new();
        if cursor.goto_first_child() {
            loop {
                kids.push(Kid::at(cursor));
                if !cursor.goto_next_sibling() {
                    break;
                }
            }
            cursor.goto_parent();
        }
        kids.into()
    }

    fn edge(&mut self, holder: &Kid, side: Side) -> Option<Kid> {
        edge_child(self.reader(holder.index), holder, side, false)
    }

    fn spelled_edge(&mut self, holder: &Kid, side: Side) -> Option<Kid> {
        edge_child(self.reader(holder.index), holder, side, true)
    }

    fn parent(&mut self, index: NodeIndex) -> Option<NodeIndex> {
        if index == NodeIndex::ROOT {
            return None;
        }
        let cursor = self.reader(index);
        cursor.goto_parent().then(|| crate::read::index_of(cursor))
    }

    fn walk(&mut self, from: NodeIndex, visit: &mut dyn FnMut(Step, &Kid) -> Visit) {
        let cursor = self.reader(from);
        let mut entered: Vec<Kid> = Vec::new();
        let mut kid = Kid::at(cursor);
        loop {
            match visit(Step::Meet, &kid) {
                Visit::Stop => return,
                Visit::Enter if cursor.goto_first_child() => {
                    entered.push(kid);
                    kid = Kid::at(cursor);
                    continue;
                }
                Visit::Enter => {
                    if visit(Step::Leave, &kid) == Visit::Stop {
                        return;
                    }
                }
                Visit::Pass => {}
            }
            loop {
                if entered.is_empty() {
                    return;
                }
                if cursor.goto_next_sibling() {
                    kid = Kid::at(cursor);
                    break;
                }
                cursor.goto_parent();
                if let Some(left) = entered.pop() {
                    if visit(Step::Leave, &left) == Visit::Stop {
                        return;
                    }
                }
            }
        }
    }

    fn child_past(&mut self, index: NodeIndex, byte: u32) -> Option<Kid> {
        let cursor = self.reader(index);
        cursor.goto_first_child_for_byte(byte as usize).map(|_| Kid::at(cursor))
    }
}

/// Navigation of one parse for one call: over tree-sitter's tree
/// (`TreeNodes`), or over the records a read left of it (`RunNodes`).
pub enum Navigation<'t> {
    Tree(TreeNodes<'t>),
    #[cfg(feature = "arena")]
    Runs(crate::arena::RunNodes<'t>),
}

impl<'t> Navigation<'t> {

    /// Navigation of what this one navigates, leaving this one where it is
    /// (`TreeNodes::copy`).
    #[must_use]
    pub fn copy(&mut self) -> Self {
        match self {
            Self::Tree(tree) => Self::Tree(tree.copy()),
            #[cfg(feature = "arena")]
            Self::Runs(runs) => Self::Runs(*runs),
        }
    }

    /// The tree's cursor, standing on the node at `index`, for a reader
    /// (`TreeNodes::reader`); `None` for navigation over records, which
    /// holds no tree.
    pub fn reader(&mut self, index: NodeIndex) -> Option<&mut tree_sitter::TreeCursor<'t>> {
        match self {
            Self::Tree(tree) => Some(tree.reader(index)),
            #[cfg(feature = "arena")]
            Self::Runs(_) => None,
        }
    }

    /// What a read of the records refused, when one did (`RunNodes::refused`):
    /// the nodes it was answering for read as leaves. Navigation over a tree
    /// refuses none.
    #[must_use]
    pub fn refused(&self) -> Option<String> {
        match self {
            Self::Tree(_) => None,
            #[cfg(feature = "arena")]
            Self::Runs(runs) => runs.refused().map(|refusal| refusal.to_string()),
        }
    }

    fn nodes(&mut self) -> &mut dyn Nodes<'t> {
        match self {
            Self::Tree(tree) => tree,
            #[cfg(feature = "arena")]
            Self::Runs(runs) => runs,
        }
    }
}

impl<'t> Nodes<'t> for Navigation<'t> {
    fn text(&self) -> &'t [u8] {
        match self {
            Self::Tree(tree) => tree.text(),
            #[cfg(feature = "arena")]
            Self::Runs(runs) => runs.text(),
        }
    }

    fn kid(&mut self, index: NodeIndex) -> Kid {
        self.nodes().kid(index)
    }

    fn bound(&mut self) -> Option<u32> {
        self.nodes().bound()
    }

    fn names(&mut self, index: NodeIndex) -> bool {
        self.nodes().names(index)
    }

    fn kids(&mut self, index: NodeIndex) -> Kids {
        self.nodes().kids(index)
    }

    fn edge(&mut self, holder: &Kid, side: Side) -> Option<Kid> {
        self.nodes().edge(holder, side)
    }

    fn spelled_edge(&mut self, holder: &Kid, side: Side) -> Option<Kid> {
        self.nodes().spelled_edge(holder, side)
    }

    fn edge_token(&mut self, holder: &Kid, side: Side, arm: &dyn Fn(KindId) -> Option<KindId>) -> Option<KindId> {
        self.nodes().edge_token(holder, side, arm)
    }

    fn edge_unit(&mut self, holder: &Kid, side: Side) -> Option<Kid> {
        self.nodes().edge_unit(holder, side)
    }

    fn is_unit(&mut self, index: NodeIndex) -> bool {
        self.nodes().is_unit(index)
    }

    fn slot_values(&mut self, at: &Kid, number: crate::types::SlotId, visit: &mut dyn FnMut(SlotContent<'t>)) -> Option<bool> {
        self.nodes().slot_values(at, number, visit)
    }

    fn has_children(&mut self, index: NodeIndex) -> bool {
        self.nodes().has_children(index)
    }

    fn parent(&mut self, index: NodeIndex) -> Option<NodeIndex> {
        self.nodes().parent(index)
    }

    fn holds_error(&mut self, index: NodeIndex) -> bool {
        self.nodes().holds_error(index)
    }

    fn stored_delimiter(&mut self, at: &Kid) -> Option<Option<crate::types::Delimiter>> {
        self.nodes().stored_delimiter(at)
    }

    fn error_holding(&mut self, index: NodeIndex) -> Option<Kid> {
        self.nodes().error_holding(index)
    }

    fn walk(&mut self, from: NodeIndex, visit: &mut dyn FnMut(Step, &Kid) -> Visit) {
        self.nodes().walk(from, visit);
    }

    fn child_past(&mut self, index: NodeIndex, byte: u32) -> Option<Kid> {
        self.nodes().child_past(index, byte)
    }
}
