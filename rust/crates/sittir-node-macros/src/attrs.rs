//! The helper attributes, parsed into plain values.

use syn::ext::IdentExt;
use syn::parse::ParseStream;
use syn::punctuated::Punctuated;
use syn::{Attribute, Expr, Ident, LitInt, LitStr, Meta, Path, Token};

/// `#[node(…)]` on a struct, an enum or a variant.
#[derive(Default)]
pub struct KindAttrs {
    pub kind: Option<Path>,
    pub display: bool,
    pub choice: bool,
    pub spelled: bool,
    pub blank: bool,
    pub min_depth: Option<u32>,
    pub layout: Vec<TokenGroup>,
    /// On a struct: the display ids its kind is also shown as, which its
    /// `$type` field holds when the node shows one of them.
    pub displays: Vec<Path>,
    /// On a list: the envelope kinds whose records are its own, which its
    /// header is stamped with when its node shows one of them. Its view
    /// accepts such a record, but a choice does not dispatch it there.
    pub shown_as: Vec<Path>,
    /// On an envelope: its content is a list kind, so reading the content pays
    /// the level a slot hop pays and an exhausted hop stores a coordinate.
    pub content_list: bool,
    /// `text`, or `text = "…"`: a leaf read as its text, with the fixed text
    /// it reads as when its span is empty or its tokens do not tile it.
    #[allow(clippy::option_option, reason = "the attribute's three spellings: absent, bare `text`, and `text = \"…\"`")]
    pub text: Option<Option<LitStr>>,
    /// `swallows_cr`, beside `text`: the leaf's text takes the `\r` of a
    /// `\r\n` after it, which a built holder writes with the line break
    /// (`options::KindFlags::SWALLOWS_CR`).
    pub swallows_cr: bool,
    pub interior: Option<LitStr>,
    /// `affixes = ("open", "close")`, beside `interior`: the interior is its
    /// one capture between these fixed texts, so a matching text's capture
    /// is what they leave.
    pub affixes: Option<(LitStr, LitStr)>,
    /// `scanned`, beside `affixes`: an external scanner lexes the kind, not
    /// the rule its interior was compiled from, so a text is checked against
    /// the interior before its affixes are trusted.
    pub scanned: bool,
    pub content: Option<Ident>,
    pub item: Option<Ident>,
    /// On a list kind: its items are wrappers a client reads through, to
    /// their decorations and content, as soon as it holds the list.
    pub wrapped_items: bool,
    /// On a variant: the arm bare text and an `ERROR` object decode as.
    pub verbatim: bool,
    /// On a variant: the arm an `ERROR` object decodes as, in a choice that
    /// takes no bare text.
    pub error: bool,
    /// On a choice: the wire codec alone, with no typed reader.
    pub codec_only: bool,
    /// On a variant: a unit that holds its kind's edges, read and decoded
    /// with none set and written as its kind id.
    pub edged: bool,
    /// On a struct: the words of its record, which codegen stamps.
    pub words: Option<u32>,
    /// On a struct: the name of its fields trait, which codegen stamps and
    /// its render body is generic over.
    pub fields: Option<Ident>,
    /// On a struct: the name of its prepare trait, which codegen stamps and
    /// its prepare body is generic over.
    pub prepare: Option<Ident>,
    /// On a struct or a choice: the name of its record view, which codegen
    /// stamps on each type it writes the view's render for.
    pub view: Option<Ident>,
    /// On a struct: its prepare body (`prepare_<kind>`), which codegen
    /// stamps beside its view, so its record prepares through the same body.
    pub prepare_fn: Option<Ident>,
    /// On a wrapper struct: the slot whose content seats it
    /// (`SeatTarget`), which codegen stamps where the wrapper's seat follows
    /// its content.
    pub seat_through: Option<Ident>,
    /// On a choice: the function that stamps a node's kind from its grammar
    /// and display ids, which picks the variant; absent, the choice stamps
    /// with its own displays and no relaxed keywords. On a struct: the same
    /// function, and the struct admits only a node that stamps as its kind.
    pub stamp: Option<Path>,
    /// On a delimiter token: its derived facet's field, which its record's
    /// view reads from the overlay where prepare filled it.
    pub facet: Option<Ident>,
    /// On a struct: its cells and flags, in the order its render body writes
    /// them.
    pub order: Option<Vec<Ident>>,
    /// On a struct: what its render body writes at its before and after
    /// edges, nearest the edge first.
    pub edges: Option<(Vec<EdgePartAttr>, Vec<EdgePartAttr>)>,
}

/// One part of `edges = ([…], […])`: `token(KIND)`, `slot(name)`, or
/// `guarded(name, KIND)`. A slot or guarded part under an arm the render
/// body picks by the slot's kind ends in the kinds that pick it:
/// `slot(name, KINDS)`, `guarded(name, KIND, KINDS)`.
pub enum EdgePartAttr {
    Token(Path),
    Slot(Ident, Option<Expr>),
    Guarded(Ident, Path, Option<Expr>),
}

fn edge_part(input: ParseStream) -> syn::Result<EdgePartAttr> {
    let name = input.call(Ident::parse_any)?;
    let content;
    syn::parenthesized!(content in input);
    let kinds = |content: ParseStream| -> syn::Result<Option<Expr>> {
        if content.is_empty() {
            return Ok(None);
        }
        content.parse::<Token![,]>()?;
        Ok(Some(content.parse()?))
    };
    match name.to_string().as_str() {
        "token" => Ok(EdgePartAttr::Token(content.parse()?)),
        "slot" => {
            let slot = content.call(Ident::parse_any)?;
            Ok(EdgePartAttr::Slot(slot, kinds(&content)?))
        }
        "guarded" => {
            let slot = content.call(Ident::parse_any)?;
            content.parse::<Token![,]>()?;
            let token = content.parse()?;
            Ok(EdgePartAttr::Guarded(slot, token, kinds(&content)?))
        }
        _ => Err(syn::Error::new_spanned(name, "an edge part is `token(KIND)`, `slot(name[, KINDS])` or `guarded(name, KIND[, KINDS])`")),
    }
}

fn edge_parts(input: ParseStream) -> syn::Result<Vec<EdgePartAttr>> {
    let content;
    syn::bracketed!(content in input);
    Ok(Punctuated::<EdgePartAttr, Token![,]>::parse_terminated_with(&content, edge_part)?.into_iter().collect())
}

/// `([PART, …], [PART, …])`.
fn edges(input: ParseStream) -> syn::Result<(Vec<EdgePartAttr>, Vec<EdgePartAttr>)> {
    let content;
    syn::parenthesized!(content in input);
    let before = edge_parts(&content)?;
    content.parse::<Token![,]>()?;
    Ok((before, edge_parts(&content)?))
}

/// `[slot, …]`.
fn slot_names(input: ParseStream) -> syn::Result<Vec<Ident>> {
    let content;
    syn::bracketed!(content in input);
    Ok(Punctuated::<Ident, Token![,]>::parse_terminated_with(&content, Ident::parse_any)?.into_iter().collect())
}

/// A slot's record cell, as codegen stamps it on `#[slot(…)]`: `word` (and
/// `run` for a list, its cell naming the run of its items' cells), or, for a
/// presence, `word` and `bit` (a boolean slot) or `word` and `count` (a count
/// slot, the whole word, with `least` the smallest count it takes). All
/// absent on a slot with no stamp.
#[derive(Default)]
pub struct CellStamp {
    pub word: Option<u32>,
    pub run: bool,
    pub bit: Option<u32>,
    pub count: bool,
    /// A count slot's smallest count: 1 for a keyword the grammar repeats at
    /// least once, else 0.
    pub least: u32,
}

impl CellStamp {
    /// Whether the slot is a presence slot, whose keyword its holder's record
    /// keeps with no cell of its own: a boolean slot's bit or a count slot's
    /// word. A bitflag slot is not one.
    #[must_use]
    pub fn is_presence(&self) -> bool {
        self.bit.is_some() || self.count
    }
}

/// `#[slot]` or `#[slot(…)]` on a field.
#[derive(Default)]
pub struct SlotAttrs {
    /// The slot's number among its node's slots, as codegen numbers them for
    /// a read and a query alike: what a read routes a child to
    /// (`Route::Slot`), what a token interior's capture list is indexed by,
    /// and where the record shape keeps the slot (`RecordShape::slots`). A
    /// token interior's `verbatim` text is no slot of the node, so it has
    /// none.
    pub number: Option<u16>,
    pub fields: Vec<Path>,
    pub untagged: bool,
    pub presence: Option<Presence>,
    pub separators: Vec<TokenGroup>,
    /// Tokens the grammar aliases to a visible kind in this slot, which a
    /// query lists as named.
    pub listed: Vec<Path>,
    pub capture: Option<LitStr>,
    /// The fixed text a capture kept as a bit spells when it is set.
    pub spelling: Option<LitStr>,
    pub scalar: bool,
    pub cell: CellStamp,
    /// The slot's gaps take its seat table's arms at prepare (`SeatSlot`).
    pub seated: bool,
    /// The optional slot takes, unset, the unit its option site chooses
    /// (`UnitSlot`).
    pub defaulted: bool,
    /// The slot holds a delimiter token whose derived facet its holder's
    /// prepare fills (`DelimiterSlot`).
    pub delimiter: bool,
    /// The slot is content a derived delimiter bounds, which its holder's
    /// prepare renders to choose the facet (`RenderSlot`).
    pub bounded: bool,
}

/// `#[space(slot = N, side = before|after, site = PATH)]` on a field: a list
/// slot's separator spacing setting, by the slot's record word, the side of
/// the separator its render writes it on (`before` or `after`, checked as it
/// is read), and the site prepare fills it from.
pub struct SpaceAttrs {
    pub slot: u32,
    /// Whether the setting is the separator's `before` side, else its `after`.
    pub before: bool,
    pub site: Path,
}

/// `#[kind(…)]` on a variant: the ids it claims, display ids when marked.
pub struct VariantKinds {
    pub kinds: Vec<Path>,
    /// Kinds this variant matches by display id alone, written `display(PATH)`.
    pub shown: Vec<Path>,
    /// On an enum kind's member: raw symbols the parser shows as its token,
    /// written `folded(PATH)`; matched by grammar id. A choice reads such a
    /// token by its stamp and takes no `folded`.
    pub folded: Vec<Path>,
    pub display: bool,
    /// Ids the codec also decodes as this variant, written `decodes(PATH, …)`;
    /// the reader ignores them.
    pub decodes: Vec<Path>,
}

/// `#[flank(leading = N, trailing = N)]`: the flanks a list's delimiter
/// flags check, each with the mandatory flank tokens on the other side.
#[derive(Default)]
pub struct FlankAttrs {
    pub leading: Option<u16>,
    pub trailing: Option<u16>,
}

/// `#[separator_kind(candidates = […])]`.
pub struct SeparatorKindAttrs {
    pub candidates: Vec<TokenGroup>,
}

fn key(path: &Path) -> String {
    path.get_ident().map(Ident::to_string).unwrap_or_default()
}

/// One token a table names, written `KIND | RAW | …`: its kind, then each raw
/// symbol the grammar folds into that kind. A child is this token when its
/// grammar id is any of them; the kind is the id stored for it.
pub type TokenGroup = Vec<Path>;

fn token_group(input: ParseStream) -> syn::Result<TokenGroup> {
    Ok(Punctuated::<Path, Token![|]>::parse_separated_nonempty(input)?.into_iter().collect())
}

/// The keyword a presence slot reads: a token, matched by grammar id like any
/// table entry, or `display(KIND)`, an alias the site wraps the keyword in,
/// matched by the display id it shows, with the keyword's own token when
/// the alias wraps a literal.
pub enum Presence {
    Token(TokenGroup),
    Display(Path, Option<Path>),
}

fn presence(input: ParseStream) -> syn::Result<Presence> {
    let fork = input.fork();
    if fork.call(Ident::parse_any).is_ok_and(|ident| ident == "display") && fork.peek(syn::token::Paren) {
        input.call(Ident::parse_any)?;
        let content;
        syn::parenthesized!(content in input);
        let shown = content.parse()?;
        let token = content.parse::<Option<Token![,]>>()?.map(|_| content.parse()).transpose()?;
        return Ok(Presence::Display(shown, token));
    }
    Ok(Presence::Token(token_group(input)?))
}

/// `[GROUP, …]`, or one `GROUP`.
fn token_groups(input: ParseStream) -> syn::Result<Vec<TokenGroup>> {
    if input.peek(syn::token::Bracket) {
        let content;
        syn::bracketed!(content in input);
        Ok(Punctuated::<TokenGroup, Token![,]>::parse_terminated_with(&content, token_group)?.into_iter().collect())
    } else {
        Ok(vec![token_group(input)?])
    }
}

/// `("open", "close")`.
fn affixes(input: ParseStream) -> syn::Result<(LitStr, LitStr)> {
    let content;
    syn::parenthesized!(content in input);
    let open = content.parse()?;
    content.parse::<Token![,]>()?;
    let close = content.parse()?;
    Ok((open, close))
}

/// `[PATH, …]`, or one `PATH`.
fn paths(input: ParseStream) -> syn::Result<Vec<Path>> {
    if input.peek(syn::token::Bracket) {
        let content;
        syn::bracketed!(content in input);
        Ok(Punctuated::<Path, Token![,]>::parse_terminated(&content)?.into_iter().collect())
    } else {
        Ok(vec![input.parse()?])
    }
}

pub fn kind_attrs(attrs: &[Attribute]) -> syn::Result<KindAttrs> {
    let mut out = KindAttrs::default();
    for attr in attrs.iter().filter(|a| a.path().is_ident("node")) {
        attr.parse_nested_meta(|meta| {
            match key(&meta.path).as_str() {
                "kind" => out.kind = Some(meta.value()?.parse()?),
                "display" => out.display = true,
                "choice" => out.choice = true,
                "spelled" => out.spelled = true,
                "blank" => out.blank = true,
                "min_depth" => out.min_depth = Some(meta.value()?.parse::<LitInt>()?.base10_parse()?),
                "layout" => out.layout = token_groups(meta.value()?)?,
                "displays" => out.displays = paths(meta.value()?)?,
                "shown_as" => out.shown_as = paths(meta.value()?)?,
                "content_list" => out.content_list = true,
                "text" => out.text = Some(if meta.input.peek(Token![=]) { Some(meta.value()?.parse()?) } else { None }),
                "swallows_cr" => out.swallows_cr = true,
                "interior" => out.interior = Some(meta.value()?.parse()?),
                "affixes" => out.affixes = Some(affixes(meta.value()?)?),
                "scanned" => out.scanned = true,
                "content" => out.content = Some(meta.value()?.parse()?),
                "item" => out.item = Some(meta.value()?.parse()?),
                "wrapped_items" => out.wrapped_items = true,
                "verbatim" => out.verbatim = true,
                "error" => out.error = true,
                "codec_only" => out.codec_only = true,
                "edged" => out.edged = true,
                "words" => out.words = Some(meta.value()?.parse::<LitInt>()?.base10_parse()?),
                "fields" => out.fields = Some(meta.value()?.parse()?),
                "prepare" => out.prepare = Some(meta.value()?.parse()?),
                "view" => out.view = Some(meta.value()?.parse()?),
                "prepare_fn" => out.prepare_fn = Some(meta.value()?.parse()?),
                "seat_through" => out.seat_through = Some(meta.value()?.parse()?),
                "stamp" => out.stamp = Some(meta.value()?.parse()?),
                "facet" => out.facet = Some(meta.value()?.parse()?),
                "order" => out.order = Some(slot_names(meta.value()?)?),
                "edges" => out.edges = Some(edges(meta.value()?)?),
                _ => return Err(meta.error("unknown `node` attribute")),
            }
            Ok(())
        })?;
    }
    Ok(out)
}

pub fn slot_attrs(attrs: &[Attribute]) -> syn::Result<Option<SlotAttrs>> {
    let Some(attr) = attrs.iter().find(|a| a.path().is_ident("slot")) else { return Ok(None) };
    let mut out = SlotAttrs::default();
    if matches!(attr.meta, syn::Meta::Path(_)) {
        return Ok(Some(out));
    }
    attr.parse_nested_meta(|meta| {
        match key(&meta.path).as_str() {
            "number" => out.number = Some(meta.value()?.parse::<LitInt>()?.base10_parse()?),
            "field" => out.fields.extend(paths(meta.value()?)?),
            "untagged" => out.untagged = true,
            "presence" => out.presence = Some(presence(meta.value()?)?),
            "separator" => out.separators.extend(token_groups(meta.value()?)?),
            "listed" => out.listed.extend(paths(meta.value()?)?),
            "capture" => out.capture = Some(meta.value()?.parse()?),
            "spelling" => out.spelling = Some(meta.value()?.parse()?),
            "scalar" => out.scalar = true,
            "word" => out.cell.word = Some(meta.value()?.parse::<LitInt>()?.base10_parse()?),
            "run" => out.cell.run = true,
            "bit" => out.cell.bit = Some(meta.value()?.parse::<LitInt>()?.base10_parse()?),
            "count" => out.cell.count = true,
            "least" => out.cell.least = meta.value()?.parse::<LitInt>()?.base10_parse()?,
            "seated" => out.seated = true,
            "defaulted" => out.defaulted = true,
            "delimiter" => out.delimiter = true,
            "bounded" => out.bounded = true,
            _ => return Err(meta.error("unknown `slot` attribute")),
        }
        Ok(())
    })?;
    if out.cell.least > 0 && !out.cell.count {
        return Err(syn::Error::new_spanned(attr, "`least` bounds a count slot, so it goes with `count`"));
    }
    Ok(Some(out))
}

pub fn variant_kinds(attrs: &[Attribute]) -> syn::Result<Option<VariantKinds>> {
    let Some(attr) = attrs.iter().find(|a| a.path().is_ident("kind")) else { return Ok(None) };
    let mut out = VariantKinds { kinds: Vec::new(), shown: Vec::new(), folded: Vec::new(), display: false, decodes: Vec::new() };
    for meta in attr.parse_args_with(Punctuated::<Meta, Token![,]>::parse_terminated)? {
        match meta {
            Meta::Path(path) if path.is_ident("display") => out.display = true,
            Meta::Path(path) => out.kinds.push(path),
            Meta::List(list) if list.path.is_ident("display") => out.shown.push(list.parse_args()?),
            Meta::List(list) if list.path.is_ident("folded") => out.folded.push(list.parse_args()?),
            Meta::List(list) if list.path.is_ident("decodes") => {
                out.decodes.extend(list.parse_args_with(Punctuated::<Path, Token![,]>::parse_terminated)?);
            }
            other => {
                return Err(syn::Error::new_spanned(
                    other,
                    "`kind` takes kinds, `display`, `display(kind)`, `folded(kind)` or `decodes(kind, …)`",
                ))
            }
        }
    }
    if out.kinds.is_empty() && out.shown.is_empty() {
        return Err(syn::Error::new_spanned(attr, "`kind` names at least one kind"));
    }
    Ok(Some(out))
}

pub fn flank_attrs(attrs: &[Attribute]) -> syn::Result<Option<FlankAttrs>> {
    let Some(attr) = attrs.iter().find(|a| a.path().is_ident("flank")) else { return Ok(None) };
    let mut out = FlankAttrs::default();
    attr.parse_nested_meta(|meta| {
        let mandatory: u16 = meta.value()?.parse::<LitInt>()?.base10_parse()?;
        match key(&meta.path).as_str() {
            "leading" => out.leading = Some(mandatory),
            "trailing" => out.trailing = Some(mandatory),
            _ => return Err(meta.error("unknown `flank` attribute")),
        }
        Ok(())
    })?;
    Ok(Some(out))
}

pub fn separator_kind_attrs(attrs: &[Attribute]) -> syn::Result<Option<SeparatorKindAttrs>> {
    let Some(attr) = attrs.iter().find(|a| a.path().is_ident("separator_kind")) else { return Ok(None) };
    let mut out = SeparatorKindAttrs { candidates: Vec::new() };
    attr.parse_nested_meta(|meta| {
        match key(&meta.path).as_str() {
            "candidates" => out.candidates = token_groups(meta.value()?)?,
            _ => return Err(meta.error("unknown `separator_kind` attribute")),
        }
        Ok(())
    })?;
    Ok(Some(out))
}

pub fn space_attrs(attrs: &[Attribute]) -> syn::Result<Option<SpaceAttrs>> {
    let Some(attr) = attrs.iter().find(|a| a.path().is_ident("space")) else { return Ok(None) };
    let (mut slot, mut side, mut site) = (None, None, None);
    attr.parse_nested_meta(|meta| {
        match key(&meta.path).as_str() {
            "slot" => slot = Some(meta.value()?.parse::<LitInt>()?.base10_parse()?),
            "side" => {
                let value: Ident = meta.value()?.parse()?;
                if value != "before" && value != "after" {
                    return Err(syn::Error::new_spanned(value, "`side` is `before` or `after`"));
                }
                side = Some(value);
            }
            "site" => site = Some(meta.value()?.parse()?),
            _ => return Err(meta.error("unknown `space` attribute")),
        }
        Ok(())
    })?;
    match (slot, side, site) {
        (Some(slot), Some(side), Some(site)) => Ok(Some(SpaceAttrs { slot, before: side == "before", site })),
        _ => Err(syn::Error::new_spanned(attr, "`space` names its `slot`, `side` and `site`")),
    }
}

/// A bare marker attribute, `#[name]`, on a field.
pub fn marker(attrs: &[Attribute], name: &str) -> syn::Result<bool> {
    let Some(attr) = attrs.iter().find(|a| a.path().is_ident(name)) else { return Ok(false) };
    match attr.meta {
        Meta::Path(_) => Ok(true),
        _ => Err(syn::Error::new_spanned(attr, format!("`{name}` takes no arguments"))),
    }
}

/// `#[wire(key = "…")]` on a field: the key it crosses the wire under.
pub fn wire_key(attrs: &[Attribute]) -> syn::Result<Option<LitStr>> {
    let Some(attr) = attrs.iter().find(|a| a.path().is_ident("wire")) else { return Ok(None) };
    let mut key = None;
    attr.parse_nested_meta(|meta| {
        if meta.path.is_ident("key") {
            key = Some(meta.value()?.parse::<LitStr>()?);
            Ok(())
        } else {
            Err(meta.error("`wire` takes `key = \"…\"`"))
        }
    })?;
    key.map(Some).ok_or_else(|| syn::Error::new_spanned(attr, "`wire` names its key: `#[wire(key = \"…\")]`"))
}
