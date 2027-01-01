//! The places a node's prepare body writes, one trait for each kind of place.
//! A generated body is generic over its node's prepare trait (a handle per
//! place), so one body prepares a native node, whose handles borrow its
//! fields, and a record, whose handles write the render's prepared overlay.
//! Every operation, a read as well as a write, takes the overlay `O` the
//! prepare trait names: `()` for a native node, written in place. Each trait here is implemented for the
//! field types a native node holds, and for a mutable borrow of any type
//! that implements it.

use std::borrow::Cow;

use super::{fill_runs, fill_seated_gaps, fill_slot_gaps, Prepare, RenderContext, SeatTarget};
use crate::layout::{Layout, NodeBase, NodeLayout, ReplacedPart, SlotLayout};
use crate::options::Edges;
use crate::render::{Render, RenderError, RenderResult, RenderSink};
use crate::slot::SlotValue;
use crate::trivia::TriviaSeam;
use crate::types::{Delimiter, KindId, SiteId};

/// A node's layout as its prepare reads and writes it: prepared and its edges
/// filled.
/// A read takes the overlay too, and its answer borrows from the layout
/// alone: a native layout lends what it holds, and a record's answers an
/// owned copy of what the overlay holds.
pub trait LayoutTarget<O> {
    /// Prepare the layout (`Prepare for NodeLayout`).
    ///
    /// # Errors
    ///
    /// The coordinate a trivia entry or a unit's side holds that its tree
    /// refuses.
    fn prepare(&mut self, overlay: &mut O, ctx: &RenderContext<'_>) -> Result<(), RenderError>;
    /// The node's own edges, for prepare to fill.
    fn edges_mut<'s>(&'s mut self, overlay: &'s mut O) -> &'s mut Edges;
    /// The stored layout of the node's list slot `slot` (`Layout::slot`).
    fn slot(&self, overlay: &O, slot: &str) -> Option<Cow<'_, SlotLayout>>;
    /// The delimiters a list takes where no setting says: `default`, its
    /// options', with its own trailing choice (`Layout::trailing`) in place
    /// of `default`'s `TRAILING` (`Delimiter::chosen`).
    ///
    /// # Errors
    ///
    /// What reading a record's side record refuses.
    fn chosen_delimiter(&self, overlay: &O, default: Delimiter) -> Result<Delimiter, RenderError>;
    /// `Layout::flanks`.
    fn flanks(&self, overlay: &O) -> crate::layout_kinds::Flanks;
    /// The base slice of a changed node (`layout::NodeLayout::base`).
    fn base_mut<'s>(&'s mut self, overlay: &'s mut O) -> Option<&'s mut NodeBase>;
    /// Has the node's template write all of it, none of its base slice
    /// copied (`layout::ReplacedRows::whole`).
    fn lay_anew(&mut self, overlay: &mut O) {
        if let Some(base) = self.base_mut(overlay) {
            base.rows.whole = true;
        }
    }
    /// `lay_anew` when the value of `slot`, whose kind picks one of the
    /// node's fixed tokens, was replaced by one of another kind.
    fn lay_anew_over(&mut self, overlay: &mut O, slot: &str) {
        if let Some(base) = self.base_mut(overlay) {
            base.rows.whole |= base.rows.slots.iter().any(|row| row.slot == slot && row.part == ReplacedPart::OtherKind);
        }
    }
}

impl<T: Prepare + TriviaSeam + 'static> LayoutTarget<()> for Option<Box<NodeLayout<T>>> {
    fn prepare(&mut self, (): &mut (), ctx: &RenderContext<'_>) -> Result<(), RenderError> {
        Prepare::prepare(self, ctx)
    }

    fn edges_mut<'s>(&'s mut self, (): &'s mut ()) -> &'s mut Edges {
        Layout::edges_mut(self)
    }

    fn slot(&self, (): &(), slot: &str) -> Option<Cow<'_, SlotLayout>> {
        Layout::slot(self, slot).map(Cow::Borrowed)
    }

    fn chosen_delimiter(&self, (): &(), default: Delimiter) -> Result<Delimiter, RenderError> {
        Ok(default.chosen(Layout::trailing(self)))
    }

    fn flanks(&self, (): &()) -> crate::layout_kinds::Flanks {
        Layout::flanks(self)
    }

    fn base_mut<'s>(&'s mut self, (): &'s mut ()) -> Option<&'s mut NodeBase> {
        self.as_mut()?.base.as_deref_mut()
    }
}

/// The handle of the layout a native node of a struct holds: with the slots
/// of the struct, by their wire keys, in the order its template writes them.
pub struct OwnLayout<'a, L> {
    pub layout: &'a mut L,
    pub order: &'static [&'static str],
}

impl<T: Prepare + TriviaSeam + 'static> LayoutTarget<()> for OwnLayout<'_, Option<Box<NodeLayout<T>>>> {
    fn prepare(&mut self, overlay: &mut (), ctx: &RenderContext<'_>) -> Result<(), RenderError> {
        let order = self.order;
        if let Some(base) = self.base_mut(overlay) {
            base.rows.in_order(order);
        }
        LayoutTarget::prepare(self.layout, overlay, ctx)
    }

    fn edges_mut<'s>(&'s mut self, overlay: &'s mut ()) -> &'s mut Edges {
        LayoutTarget::edges_mut(self.layout, overlay)
    }

    fn slot(&self, overlay: &(), slot: &str) -> Option<Cow<'_, SlotLayout>> {
        LayoutTarget::slot(self.layout, overlay, slot)
    }

    fn chosen_delimiter(&self, overlay: &(), default: Delimiter) -> Result<Delimiter, RenderError> {
        self.layout.chosen_delimiter(overlay, default)
    }

    fn flanks(&self, overlay: &()) -> crate::layout_kinds::Flanks {
        LayoutTarget::flanks(self.layout, overlay)
    }

    fn base_mut<'s>(&'s mut self, overlay: &'s mut ()) -> Option<&'s mut NodeBase> {
        self.layout.base_mut(overlay)
    }
}

impl<O, L: LayoutTarget<O> + ?Sized> LayoutTarget<O> for &mut L {
    fn prepare(&mut self, overlay: &mut O, ctx: &RenderContext<'_>) -> Result<(), RenderError> {
        (**self).prepare(overlay, ctx)
    }

    fn edges_mut<'s>(&'s mut self, overlay: &'s mut O) -> &'s mut Edges {
        (**self).edges_mut(overlay)
    }

    fn slot(&self, overlay: &O, slot: &str) -> Option<Cow<'_, SlotLayout>> {
        (**self).slot(overlay, slot)
    }

    fn chosen_delimiter(&self, overlay: &O, default: Delimiter) -> Result<Delimiter, RenderError> {
        (**self).chosen_delimiter(overlay, default)
    }

    fn flanks(&self, overlay: &O) -> crate::layout_kinds::Flanks {
        (**self).flanks(overlay)
    }

    fn base_mut<'s>(&'s mut self, overlay: &'s mut O) -> Option<&'s mut NodeBase> {
        (**self).base_mut(overlay)
    }
}

/// A slot as its holder's prepare writes it: its values prepared, the gaps
/// between its present items given its stored layout. A single slot is a slot of at most one item.
pub trait SlotTarget<O> {
    /// Prepare every value the slot holds.
    ///
    /// # Errors
    ///
    /// The coordinate a value holds that its tree refuses.
    fn prepare(&mut self, overlay: &mut O, ctx: &RenderContext<'_>) -> Result<(), RenderError>;
    /// Give the gaps between the slot's present items the classes its stored
    /// layout holds (`prepare::fill_slot_gaps`).
    fn fill_gaps(&mut self, overlay: &mut O, slot: Option<&SlotLayout>);
}

/// A slot a composite's prepare renders on its own, as its render would
/// render it, its values prepared so far: the content a derived delimiter
/// bounds (`delimiters::fill`). An absent value renders nothing.
pub trait RenderSlot<O> {
    /// Render every value the slot holds into `w`.
    ///
    /// # Errors
    ///
    /// What rendering a value refuses.
    fn render_slot(&self, overlay: &O, ctx: &RenderContext<'_>, w: &mut dyn RenderSink) -> RenderResult;
}

/// A slot whose gaps a seat table fills (`prepare::fill_seated_gaps`): its
/// items' elements are seated (`SeatTarget`).
pub trait SeatSlot<O> {
    /// Fill the gap after each present item but the last from `table`.
    fn fill_seats(&mut self, overlay: &mut O, table: &[Option<SiteId>], ctx: &RenderContext<'_>);
    /// Fill the gap after each present item that ends a run (`prepare::fill_runs`).
    fn fill_runs(&mut self, overlay: &mut O, seats: &[Option<SiteId>], runs: &[(SiteId, SiteId)], wildcard: Option<SiteId>, ctx: &RenderContext<'_>);
}

/// An optional slot that holds a unit its option site chooses: unset, it
/// takes the unit of the kind its site's arm names, when one has that kind.
pub trait UnitSlot<O> {
    fn fill_unit(&mut self, overlay: &mut O, kind: KindId);
}

/// A print setting a builder may set: unset, it takes the value prepare
/// resolves.
pub trait Setting<V, O> {
    fn fill(&mut self, overlay: &mut O, value: V);
    /// Whether a builder set it: the value the node holds before prepare
    /// fills it.
    fn chosen(&self, overlay: &O) -> bool;
}

/// A choice of units, each built from the kind id it claims.
pub trait FromKindId: Sized {
    /// The unit `id` claims, or `None` when no unit claims it.
    fn from_kind_id(id: KindId) -> Option<Self>;
}

/// `SlotTarget` and `SeatSlot` for one field type that holds slot values,
/// by the values it holds, present or absent, mutably and shared.
macro_rules! slot_target {
    ($ty:ty, |$s:ident| $items_mut:expr, |$r:ident| $items:expr) => {
        impl<T: Prepare, const ADJACENT: bool> SlotTarget<()> for $ty {
            fn prepare(&mut self, (): &mut (), ctx: &RenderContext<'_>) -> Result<(), RenderError> {
                Prepare::prepare(self, ctx)
            }

            fn fill_gaps(&mut self, (): &mut (), slot: Option<&SlotLayout>) {
                let $s = self;
                fill_slot_gaps($items_mut, slot);
            }
        }

        impl<T: Prepare + SeatTarget, const ADJACENT: bool> SeatSlot<()> for $ty {
            fn fill_seats(&mut self, (): &mut (), table: &[Option<SiteId>], ctx: &RenderContext<'_>) {
                let $s = self;
                fill_seated_gaps($items_mut, table, ctx);
            }

            fn fill_runs(&mut self, (): &mut (), seats: &[Option<SiteId>], runs: &[(SiteId, SiteId)], wildcard: Option<SiteId>, ctx: &RenderContext<'_>) {
                let $s = self;
                fill_runs($items_mut, seats, runs, wildcard, ctx);
            }
        }
    };
}

/// `RenderSlot` for one field type that holds slot values, by the values it
/// holds, present or absent.
macro_rules! render_slot {
    ($ty:ty, |$r:ident| $items:expr) => {
        impl<T: Render, const ADJACENT: bool> RenderSlot<()> for $ty {
            fn render_slot(&self, (): &(), _: &RenderContext<'_>, w: &mut dyn RenderSink) -> RenderResult {
                let $r = self;
                $items.flatten().try_for_each(|value| Render::render(value, w))
            }
        }
    };
}

render_slot!(SlotValue<T, ADJACENT>, |s| std::iter::once(Some(s)));
render_slot!(Option<SlotValue<T, ADJACENT>>, |s| std::iter::once(s.as_ref()));
render_slot!(Vec<SlotValue<T, ADJACENT>>, |s| s.iter().map(Some));
render_slot!(Vec<Option<SlotValue<T, ADJACENT>>>, |s| s.iter().map(Option::as_ref));
render_slot!(crate::NonEmptyVec<SlotValue<T, ADJACENT>>, |s| s.iter().map(Some));
render_slot!(crate::NonEmptyVec<Option<SlotValue<T, ADJACENT>>>, |s| s.iter().map(Option::as_ref));

impl<O, S: RenderSlot<O> + ?Sized> RenderSlot<O> for &mut S {
    fn render_slot(&self, overlay: &O, ctx: &RenderContext<'_>, w: &mut dyn RenderSink) -> RenderResult {
        (**self).render_slot(overlay, ctx, w)
    }
}

slot_target!(SlotValue<T, ADJACENT>, |s| std::iter::once(Some(s)), |s| std::iter::once(Some(s)));
slot_target!(Option<SlotValue<T, ADJACENT>>, |s| std::iter::once(s.as_mut()), |s| std::iter::once(s.as_ref()));
slot_target!(Vec<SlotValue<T, ADJACENT>>, |s| s.iter_mut().map(Some), |s| s.iter().map(Some));
slot_target!(Vec<Option<SlotValue<T, ADJACENT>>>, |s| s.iter_mut().map(Option::as_mut), |s| s.iter().map(Option::as_ref));
slot_target!(crate::NonEmptyVec<SlotValue<T, ADJACENT>>, |s| s.iter_mut().map(Some), |s| s.iter().map(Some));
slot_target!(crate::NonEmptyVec<Option<SlotValue<T, ADJACENT>>>, |s| s.iter_mut().map(Option::as_mut), |s| s.iter().map(Option::as_ref));

impl<O, S: SlotTarget<O> + ?Sized> SlotTarget<O> for &mut S {
    fn prepare(&mut self, overlay: &mut O, ctx: &RenderContext<'_>) -> Result<(), RenderError> {
        (**self).prepare(overlay, ctx)
    }

    fn fill_gaps(&mut self, overlay: &mut O, slot: Option<&SlotLayout>) {
        (**self).fill_gaps(overlay, slot);
    }
}

impl<O, S: SeatSlot<O> + ?Sized> SeatSlot<O> for &mut S {
    fn fill_seats(&mut self, overlay: &mut O, table: &[Option<SiteId>], ctx: &RenderContext<'_>) {
        (**self).fill_seats(overlay, table, ctx);
    }

    fn fill_runs(&mut self, overlay: &mut O, seats: &[Option<SiteId>], runs: &[(SiteId, SiteId)], wildcard: Option<SiteId>, ctx: &RenderContext<'_>) {
        (**self).fill_runs(overlay, seats, runs, wildcard, ctx);
    }
}

impl<T: FromKindId, const ADJACENT: bool> UnitSlot<()> for Option<SlotValue<T, ADJACENT>> {
    fn fill_unit(&mut self, (): &mut (), kind: KindId) {
        if self.is_none() {
            *self = T::from_kind_id(kind).map(SlotValue::Node);
        }
    }
}

impl<O, S: UnitSlot<O> + ?Sized> UnitSlot<O> for &mut S {
    fn fill_unit(&mut self, overlay: &mut O, kind: KindId) {
        (**self).fill_unit(overlay, kind);
    }
}

impl<V> Setting<V, ()> for Option<V> {
    fn fill(&mut self, (): &mut (), value: V) {
        self.get_or_insert(value);
    }

    fn chosen(&self, (): &()) -> bool {
        self.is_some()
    }
}

impl<V, O, S: Setting<V, O> + ?Sized> Setting<V, O> for &mut S {
    fn fill(&mut self, overlay: &mut O, value: V) {
        (**self).fill(overlay, value);
    }

    fn chosen(&self, overlay: &O) -> bool {
        (**self).chosen(overlay)
    }
}
