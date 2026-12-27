//! A composite's derived delimiters: the facets of its opening and closing
//! tokens that no caller spells (a string's quote, a raw string's `#` run),
//! filled or checked against the content they bound before the render.

use crate::prepare::{Prepare, RenderContext};
use crate::render::{Render, RenderError, RenderResult, RenderSink};
use crate::slot::SlotValue;
use crate::spacing::{LeafProbe, ProbeHit, SpacingWriter, WordMatcher};
use crate::types::KindId;

/// One opening arm a derived delimiter may take, in preference order.
#[derive(Debug)]
pub struct DelimiterArm {
    pub text: &'static str,
    /// The arm cannot enclose a line break.
    pub single_line: bool,
}

/// How one composite derives its delimiters.
#[derive(Debug)]
pub struct DelimiterSpec {
    /// The composite's kind, named in a refusal.
    pub kind: &'static str,
    /// The arms of an enumerated delimiter, the preferred first; read-only
    /// members are not among them. Empty for a run.
    pub arms: &'static [DelimiterArm],
    /// The character a run delimiter repeats; `None` for an enumerated one.
    pub run: Option<char>,
    /// The longest run the delimiter may take; `None` when it has no bound.
    pub max_run: Option<usize>,
    /// The closer's fixed text before its derived facet.
    pub close_lead: &'static str,
    /// The character that pairs with the one after it inside the content.
    pub escape: Option<char>,
    /// The composite's own kind: a composite of it nested in the content
    /// checks its own.
    pub id: KindId,
    /// The leaves whose text is free: each may hold none of `excluded`, the
    /// characters that open the content's `opened` arms.
    pub free_text: &'static [ContentKind],
    pub excluded: &'static [(u32, u32)],
    pub opened: &'static [ContentKind],
    /// The opener's spellings under which the free text is checked and the
    /// opened arms admitted; `None` checks it under every opener. An opaque
    /// opener is always checked and admits the arms.
    pub gate: Option<&'static [&'static str]>,
    /// The grammar's whitespace table, which the content is rendered with to
    /// read it as the render writes it.
    pub whitespace: &'static crate::render::WhitespaceTable,
}

/// A kind of a composite's content the delimiter check names.
#[derive(Debug, PartialEq, Eq)]
pub struct ContentKind {
    pub kind: KindId,
    pub name: &'static str,
}

/// A token that carries a derived delimiter facet, as its node and its
/// record's view read it.
pub trait DelimiterToken {
    /// The facet's text, when the token holds one.
    fn facet(&self) -> Option<crate::utf8::Text<'_>>;
    /// Content the token holds ahead of its facet (a closer's escape pairs).
    fn content(&self) -> Option<crate::utf8::Text<'_>> {
        None
    }
    /// The token read as opaque text: its delimiters are its source's.
    fn opaque(&self) -> bool;
    /// The token came from source and no write replaced it.
    fn read(&self) -> bool;
    /// The text of the facet that decides whether the content's free text is
    /// checked (a python string's prefix), when the token holds one.
    fn gate(&self) -> Option<crate::utf8::Text<'_>> {
        None
    }
}

/// A native token, whose facet prepare writes in place.
pub trait SetFacet: DelimiterToken + Prepare {
    fn set_facet(&mut self, text: String);
}

/// What the delimiter check reads of a token, held apart from the token, its
/// texts owned as the token names them (`utf8::Text::owned`).
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct TokenFacts {
    pub facet: Option<String>,
    pub content: Option<String>,
    pub opaque: bool,
    pub read: bool,
    pub gate: Option<String>,
}

impl TokenFacts {
    #[must_use]
    pub fn of<T: DelimiterToken + ?Sized>(token: &T) -> Self {
        Self { facet: token.facet().map(crate::utf8::Text::owned), content: token.content().map(crate::utf8::Text::owned), opaque: token.opaque(), read: token.read(), gate: token.gate().map(crate::utf8::Text::owned) }
    }
}

/// A delimiter token's slot as its composite's prepare reads and fills it:
/// on a native node, its value, written in place; on a record, its cell,
/// the facet written to the overlay `O`.
pub trait DelimiterSlot<O> {
    /// The token the slot holds; none when it holds none the render can read.
    fn token(&self, overlay: &O, ctx: &RenderContext<'_>) -> Option<TokenFacts>;
    /// Give the token `facet` in place of the one it holds.
    ///
    /// # Errors
    ///
    /// What preparing a read token taken as a node refuses.
    fn set_facet(&mut self, overlay: &mut O, facet: &str, ctx: &RenderContext<'_>) -> Result<(), RenderError>;
}

/// Why no delimiter fits a composite's content.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DelimiterRefusal {
    pub kind: &'static str,
    pub reason: String,
}

impl std::fmt::Display for DelimiterRefusal {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}: {}", self.kind, self.reason)
    }
}

fn closes_early(content: &[u8], closer: &[u8], escape: Option<char>) -> bool {
    let text = [content, closer].concat();
    let mut at = 0;
    while let Some((char, len)) = crate::utf8::next_char(&text[at..]) {
        if at >= content.len() {
            return false;
        }
        if Some(char) == escape {
            let next = at + len;
            match crate::utf8::next_char(&text[next..]) {
                Some(_) if next >= content.len() => return true,
                Some((_, skip)) => {
                    at = next + skip;
                    continue;
                }
                None => return true,
            }
        }
        if text[at..].starts_with(closer) {
            return true;
        }
        at += len;
    }
    false
}

fn breaks_line(content: &[u8], escape: Option<char>) -> bool {
    let mut at = 0;
    while let Some((char, len)) = crate::utf8::next_char(&content[at..]) {
        at += len;
        if Some(char) == escape {
            if let Some((next, len)) = crate::utf8::next_char(&content[at..]) {
                at += len;
                if next == '\r' && content.get(at) == Some(&b'\n') {
                    at += 1;
                }
            }
        } else if char == '\n' || char == '\r' {
            return true;
        }
    }
    false
}

fn fits(spec: &DelimiterSpec, content: &[u8], facet: &str) -> bool {
    let breaks = breaks_line(content, spec.escape);
    if spec.arms.iter().any(|arm| arm.text == facet && arm.single_line && breaks) {
        return false;
    }
    !closes_early(content, format!("{}{facet}", spec.close_lead).as_bytes(), spec.escape)
}

fn required_run(content: &[u8], lead: &str, run: char, escape: Option<char>) -> usize {
    let mut longest: Option<usize> = None;
    let mut at = 0;
    while let Some((char, len)) = crate::utf8::next_char(&content[at..]) {
        if Some(char) == escape {
            at += len;
            at += crate::utf8::next_char(&content[at..]).map_or(0, |(_, skip)| skip);
            continue;
        }
        if content[at..].starts_with(lead.as_bytes()) {
            let mut held = 0;
            let mut from = at + lead.len();
            while let Some((_, len)) = crate::utf8::next_char(&content[from..]).filter(|&(char, _)| char == run) {
                held += 1;
                from += len;
            }
            longest = Some(longest.map_or(held, |longest| longest.max(held)));
        }
        at += len;
    }
    longest.map_or(0, |held| held + 1)
}

/// The delimiter facet the content takes: the carried one while it still
/// fits, else the first arm that fits, or the shortest run. The content is
/// read as bytes: every delimiter, escape and run character a grammar
/// declares is found by its UTF-8 bytes, which no other character's bytes
/// hold.
pub fn choose(spec: &DelimiterSpec, content: impl AsRef<[u8]>, carried: Option<&str>) -> Result<String, DelimiterRefusal> {
    let content = content.as_ref();
    if let Some(carried) = carried.filter(|carried| fits(spec, content, carried)) {
        return Ok(carried.to_owned());
    }
    if let Some(run) = spec.run {
        let needed = required_run(content, spec.close_lead, run, spec.escape);
        if let Some(max) = spec.max_run.filter(|&max| needed > max) {
            return Err(DelimiterRefusal { kind: spec.kind, reason: format!("no delimiter fits its content: it needs a run of {needed} `{run}`, at most {max} are allowed") });
        }
        return Some(run.to_string().repeat(needed))
            .filter(|facet| fits(spec, content, facet))
            .ok_or_else(|| DelimiterRefusal { kind: spec.kind, reason: format!("no delimiter fits its content: every run of `{run}` closes inside it") });
    }
    spec.arms
        .iter()
        .find(|arm| fits(spec, content, arm.text))
        .map(|arm| arm.text.to_owned())
        .ok_or_else(|| DelimiterRefusal { kind: spec.kind, reason: refusal_reason(spec, content) })
}

fn ends_unpaired(content: &[u8], escape: Option<char>) -> bool {
    let Some(escape) = escape else { return false };
    let mut end = content.len();
    let mut held = 0;
    while let Some((_, len)) = crate::utf8::last_char(&content[..end]).filter(|&(char, _)| char == escape) {
        held += 1;
        end -= len;
    }
    held % 2 == 1
}

fn refusal_reason(spec: &DelimiterSpec, content: &[u8]) -> String {
    if ends_unpaired(content, spec.escape) {
        return format!("no delimiter fits its content: it ends in an unpaired `{}`, which would escape any closer", spec.escape.unwrap_or_default());
    }
    format!(
        "no delimiter fits its content: each of {} occurs in it outside an escape pair, or cannot enclose its line break",
        spec.arms.iter().map(|arm| format!("`{}`", arm.text)).collect::<Vec<_>>().join(", ")
    )
}

fn read_token<T: Prepare, const ADJACENT: bool>(slot: &SlotValue<T, ADJACENT>, ctx: &RenderContext<'_>) -> Option<T> {
    let coord = slot.coord()?;
    let mut node = None;
    ctx.sources.read_node(coord, &mut |cursor, read| node = T::read_coordinate(cursor, read));
    node?.ok()
}

/// A token a coordinate names by its id (`NodeCoordinate::name`), read
/// through its type's record view over the arena that holds it.
pub trait NamedToken {
    /// The token `coord` names, as its record's view reads it; none when no
    /// arena the render reaches holds it.
    fn named_token(coord: &crate::slot::NodeCoordinate, ctx: &RenderContext<'_>) -> Option<TokenFacts>;
}

#[cfg(feature = "arena")]
impl<T> NamedToken for T
where
    T: crate::arena::HasRecord + crate::trivia::HasTrivia,
    for<'a> T::Record<'a>: crate::arena::RecordView<'a, <T as crate::trivia::HasTrivia>::Trivia> + DelimiterToken,
{
    fn named_token(coord: &crate::slot::NodeCoordinate, ctx: &RenderContext<'_>) -> Option<TokenFacts> {
        use crate::arena::RecordView as _;
        let found = ctx.sources.record_root(coord.name()?)?;
        let store = found.store.downcast_ref::<crate::trivia_store::TriviaStore<<T as crate::trivia::HasTrivia>::Trivia>>()?;
        let prepared = crate::arena::Prepared::new();
        let view = crate::arena::RecordCtx::of(found.root.node, found.arena, Some(found.arena), ctx.sources, store, &prepared).ok()?;
        let token = T::Record::from_cell(view, found.root.cell, None).ok()?;
        Some(TokenFacts::of(&token))
    }
}

#[cfg(not(feature = "arena"))]
impl<T> NamedToken for T {
    fn named_token(_: &crate::slot::NodeCoordinate, _: &RenderContext<'_>) -> Option<TokenFacts> {
        None
    }
}

impl<T: SetFacet + NamedToken, const ADJACENT: bool> DelimiterSlot<()> for SlotValue<T, ADJACENT> {
    fn token(&self, (): &(), ctx: &RenderContext<'_>) -> Option<TokenFacts> {
        match self {
            SlotValue::Node(node) => Some(TokenFacts::of(node)),
            SlotValue::Coord(coord) if coord.name().is_some() => T::named_token(coord, ctx),
            SlotValue::Coord(_) => read_token(self, ctx).map(|node| TokenFacts { read: true, ..TokenFacts::of(&node) }),
        }
    }

    fn set_facet(&mut self, (): &mut (), facet: &str, ctx: &RenderContext<'_>) -> Result<(), RenderError> {
        match self {
            SlotValue::Node(node) => {
                if node.facet() != Some(crate::utf8::Text::Str(facet)) {
                    node.set_facet(facet.to_owned());
                }
            }
            SlotValue::Coord(coord) if coord.name().is_some() => {
                if T::named_token(coord, ctx).is_some_and(|token| token.facet.as_deref() != Some(facet)) {
                    coord.set_facet(Some(facet.to_owned()));
                }
            }
            SlotValue::Coord(_) => {
                if let Some(mut node) = read_token(self, ctx).filter(|node| node.facet() != Some(crate::utf8::Text::Str(facet))) {
                    node.set_facet(facet.to_owned());
                    node.prepare(ctx)?;
                    *self = SlotValue::Node(node);
                }
            }
        }
        Ok(())
    }
}

impl<O, S: DelimiterSlot<O> + ?Sized> DelimiterSlot<O> for &mut S {
    fn token(&self, overlay: &O, ctx: &RenderContext<'_>) -> Option<TokenFacts> {
        (**self).token(overlay, ctx)
    }

    fn set_facet(&mut self, overlay: &mut O, facet: &str, ctx: &RenderContext<'_>) -> Result<(), RenderError> {
        (**self).set_facet(overlay, facet, ctx)
    }
}

struct Content<F>(F);

impl<F: Fn(&mut dyn RenderSink) -> RenderResult> Render for Content<F> {
    fn render(&self, w: &mut dyn RenderSink) -> RenderResult {
        (self.0)(w)
    }
}

fn interpolates(spec: &DelimiterSpec, opener: &TokenFacts) -> bool {
    spec.gate.is_none_or(|spellings| opener.opaque || opener.gate.as_deref().is_some_and(|gate| spellings.contains(&gate)))
}

fn rendered(content: &dyn Render, spec: &DelimiterSpec, opener: &TokenFacts, ctx: &RenderContext<'_>) -> Result<Option<Vec<u8>>, RenderError> {
    let mut out = Vec::new();
    let admitted = interpolates(spec, opener);
    let probe = LeafProbe { leaves: if admitted { spec.free_text } else { &[] }, excluded: spec.excluded, nested: spec.id, arms: spec.opened, refuses_arms: !admitted };
    let mut w = SpacingWriter::new(&mut out, WordMatcher::default_ident()).with_table(spec.whitespace).with_options(ctx.options).with_sources(ctx.sources).with_leaf_probe(probe);
    content.render(&mut w)?;
    w.finish()?;
    let refusal = |reason: String| RenderError::Delimiter(DelimiterRefusal { kind: spec.kind, reason });
    match w.leaf_probe_hit() {
        Some(ProbeHit::Text(leaf, char)) => Err(refusal(format!("its {} text holds `{char}`, which would open another part of it", leaf.name))),
        Some(ProbeHit::Arm(_)) if opener.read && !admitted => rendered(content, spec, &TokenFacts { opaque: true, ..opener.clone() }, ctx).map(|_| None),
        Some(ProbeHit::Arm(arm)) => Err(refusal(format!(
            "its {} is no part of it under {}",
            arm.name,
            opener.gate.as_deref().map_or_else(|| "no prefix".to_owned(), |gate| format!("the `{gate}` prefix"))
        ))),
        None => {
            drop(w);
            Ok(Some(out))
        }
    }
}

/// Fill or check a composite's derived delimiters against its content:
/// `content` renders what the delimiters bound, over the overlay as prepare
/// has filled it, the closer's own content following it. Delimiters that
/// change have the composite, whose handle `layout` is, laid out anew, since
/// its base slice holds the ones it had.
///
/// # Errors
///
/// `RenderError::Delimiter` when no delimiter fits the content or its free
/// text holds what the opener refuses, else what rendering the content or
/// preparing a read token refuses.
pub fn fill<O, Open: DelimiterSlot<O>, Close: DelimiterSlot<O>>(
    layout: &mut impl crate::prepare::LayoutTarget<O>,
    open: &mut Open,
    close: &mut Close,
    overlay: &mut O,
    spec: &DelimiterSpec,
    ctx: &RenderContext<'_>,
    content: impl Fn(&O, &mut dyn RenderSink) -> RenderResult,
) -> Result<(), RenderError> {
    let (Some(opener), Some(closer)) = (open.token(overlay, ctx), close.token(overlay, ctx)) else { return Ok(()) };
    let held = &*overlay;
    let Some(rendered) = rendered(&Content(|w: &mut dyn RenderSink| content(held, w)), spec, &opener, ctx)? else { return Ok(()) };
    if opener.opaque || closer.opaque {
        return Ok(());
    }
    let mut text = rendered;
    text.extend_from_slice(closer.content.as_deref().unwrap_or_default().as_bytes());
    let facet = choose(spec, &text, opener.facet.as_deref()).map_err(RenderError::Delimiter)?;
    if [&opener, &closer].iter().any(|token| token.facet.as_deref() != Some(&facet)) {
        layout.lay_anew(overlay);
    }
    open.set_facet(overlay, &facet, ctx)?;
    close.set_facet(overlay, &facet, ctx)
}

#[cfg(test)]
mod tests {
    use super::*;

    const WHITESPACE: crate::render::WhitespaceTable =
        crate::render::WhitespaceTable { text_of: |_| "", indent: KindId(0), dedent: KindId(0), leaf_edges: &[], gaps: &[] };

    const PYTHON: DelimiterSpec = DelimiterSpec {
        kind: "string",
        arms: &[
            DelimiterArm { text: "\"", single_line: true },
            DelimiterArm { text: "'", single_line: true },
            DelimiterArm { text: "\"\"\"", single_line: false },
            DelimiterArm { text: "'''", single_line: false },
        ],
        run: None,
        max_run: None,
        close_lead: "",
        escape: Some('\\'),
        id: KindId(0),
        free_text: &[],
        excluded: &[],
        opened: &[],
        gate: None,
        whitespace: &WHITESPACE,
    };

    const RAW: DelimiterSpec =
        DelimiterSpec { kind: "raw_string_literal", arms: &[], run: Some('#'), max_run: None, close_lead: "\"", escape: None, id: KindId(0), free_text: &[], excluded: &[], opened: &[], gate: None, whitespace: &WHITESPACE };

    #[test]
    fn the_preferred_arm_takes_content_it_fits() {
        assert_eq!(choose(&PYTHON, "abc", None).unwrap(), "\"");
    }

    #[test]
    fn a_quote_in_the_content_moves_to_the_next_arm() {
        assert_eq!(choose(&PYTHON, "a\"b", None).unwrap(), "'");
    }

    #[test]
    fn an_escaped_quote_does_not_occur() {
        assert_eq!(choose(&PYTHON, "a\\\"b", None).unwrap(), "\"");
    }

    #[test]
    fn a_line_break_takes_a_multiline_arm() {
        assert_eq!(choose(&PYTHON, "a\nb", None).unwrap(), "\"\"\"");
    }

    #[test]
    fn an_escaped_line_break_stays_on_one_line() {
        assert_eq!(choose(&PYTHON, "multiline \\\nstring", Some("\"")).unwrap(), "\"");
        assert_eq!(choose(&PYTHON, "a\\\r\nb", None).unwrap(), "\"");
        assert_eq!(choose(&PYTHON, "a\\\\\nb", None).unwrap(), "\"\"\"");
    }

    #[test]
    fn an_odd_trailing_escape_pairs_with_the_closer() {
        assert!(choose(&PYTHON, "a\\", None).is_err());
        assert_eq!(choose(&PYTHON, "a\\\\", None).unwrap(), "\"");
    }

    #[test]
    fn a_carried_arm_stays_while_it_fits() {
        assert_eq!(choose(&PYTHON, "abc", Some("'")).unwrap(), "'");
    }

    #[test]
    fn a_carried_arm_the_content_invalidates_falls_back() {
        assert_eq!(choose(&PYTHON, "it's", Some("'")).unwrap(), "\"");
    }

    #[test]
    fn a_quote_that_closes_against_the_closer_occurs() {
        assert_eq!(choose(&PYTHON, "a\"", Some("\"\"\"")).unwrap(), "'");
    }

    #[test]
    fn a_run_is_the_shortest_that_fits() {
        assert_eq!(choose(&RAW, "abc", None).unwrap(), "");
        assert_eq!(choose(&RAW, "a\"b", None).unwrap(), "#");
        assert_eq!(choose(&RAW, "a\"#b", None).unwrap(), "##");
    }

    fn shortest_run_by_trial(spec: &DelimiterSpec, content: &str) -> Option<String> {
        let run = spec.run?;
        (0..=content.chars().count() + 1).map(|n| run.to_string().repeat(n)).find(|facet| fits(spec, content.as_bytes(), facet))
    }

    #[test]
    fn the_run_agrees_with_trying_every_length_over_every_short_content() {
        let alphabet = ['"', '#', 'a'];
        let mut contents = vec![String::new()];
        for _ in 0..7 {
            let longer: Vec<String> = contents.iter().flat_map(|prefix| alphabet.iter().map(move |c| format!("{prefix}{c}"))).collect();
            contents.extend(longer);
        }
        for content in &contents {
            assert_eq!(choose(&RAW, content, None).ok(), shortest_run_by_trial(&RAW, content), "{content:?}");
        }
    }

    #[test]
    fn a_run_over_content_holding_one_long_hash_run_is_found_in_one_pass() {
        let content = format!("\"{}", "#".repeat(1_000_000));
        assert_eq!(choose(&RAW, &content, None).unwrap(), "#".repeat(1_000_001));
    }

    const BOUNDED: DelimiterSpec = DelimiterSpec { max_run: Some(3), ..RAW };

    #[test]
    fn a_run_over_the_legal_maximum_is_refused_naming_the_kind() {
        assert_eq!(choose(&BOUNDED, "a\"##b", None).unwrap(), "###");
        let refusal = choose(&BOUNDED, "a\"###b", None).unwrap_err();
        assert_eq!(refusal.kind, "raw_string_literal");
        assert!(refusal.reason.contains("at most 3"), "{}", refusal.reason);
    }

    #[test]
    fn a_carried_run_the_content_invalidates_grows() {
        assert_eq!(choose(&RAW, "x\"#y", Some("#")).unwrap(), "##");
        assert_eq!(choose(&RAW, "x", Some("##")).unwrap(), "##");
    }

    #[test]
    fn content_every_arm_closes_inside_is_refused_naming_the_kind() {
        let refusal = choose(&PYTHON, "a\\", None).unwrap_err();
        assert_eq!(refusal.kind, "string");
        assert!(refusal.reason.contains("unpaired `\\`"), "{}", refusal.reason);
    }
}
