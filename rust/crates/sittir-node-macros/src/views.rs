//! A node type's record view, the type its `view = …` stamp names: the
//! node's record read in place, implementing the node's fields trait so the
//! node's one render body renders the record. Codegen stamps the view on each
//! type it writes the view's `KindOf` and `Render` for, from the functions
//! that write the native type's. Every item sits inside
//! `::sittir_core::records_codec!`.
//!
//! A struct's view checks its own words when it is built: its header, its
//! side record, its lists' runs and its text cells, whose text it keeps; it
//! keeps its presences and its print settings, stored or prepared. A child is
//! decoded when it is read. A choice's view is the view of the variant its
//! cell's kind names, with the same variants as the choice. An enum kind and
//! a choice of units are their own views.

use crate::attrs::KindAttrs;
use crate::codec::WireVariant;
use crate::expand::{inner_of, last_segment, Field, Role};
use crate::fields::{camel, shape, Shape};
use proc_macro2::TokenStream;
use quote::quote;
use syn::{GenericArgument, Ident, PathArguments, Type};

fn gated(items: &TokenStream) -> TokenStream {
    quote!(::sittir_core::records_codec! { #items })
}

fn malformed(what: &str) -> TokenStream {
    quote!(::sittir_core::arena::ArenaError::Malformed { what: #what, word: 0 })
}

/// A slot value's node type and its `ADJACENT` flag: `SlotValue<X>` or
/// `SlotValue<X, true>`.
fn slot_parts(ty: &Type) -> Option<(&Type, TokenStream)> {
    let Type::Path(path) = ty else { return None };
    let segment = path.path.segments.last()?;
    if segment.ident != "SlotValue" {
        return None;
    }
    let PathArguments::AngleBracketed(args) = &segment.arguments else { return None };
    let mut args = args.args.iter();
    let Some(GenericArgument::Type(node)) = args.next() else { return None };
    let adjacent = match args.next() {
        Some(GenericArgument::Const(value)) => quote!(#value),
        Some(GenericArgument::Type(value)) => quote!(#value),
        _ => quote!(false),
    };
    Some((node, adjacent))
}

/// The slot value a field holds, through `Option` and a list's item.
pub(crate) fn held(ty: &Type) -> Option<(&Type, TokenStream)> {
    let item = inner_of(ty, "Vec").or_else(|| inner_of(ty, "NonEmptyVec")).unwrap_or(ty);
    slot_parts(inner_of(item, "Option").unwrap_or(item))
}

/// A slot's stamped cell as `CellShape` spells it.
pub(crate) fn cell_shape(field: &Field<'_>, slot: &crate::attrs::SlotAttrs) -> syn::Result<TokenStream> {
    let (name, cell) = (field.ident, &slot.cell);
    let key = field.key.as_ref().ok_or_else(|| syn::Error::new_spanned(name, format!("`{name}` is a record slot without its wire key (`#[wire(key = …)]`)")))?;
    let word = cell.word.ok_or_else(|| syn::Error::new_spanned(name, format!("`{name}` is a record slot without its record cell (`word = …`)")))?;
    let run = cell.run;
    let listed = match (slot.listed.as_slice(), held(field.ty)) {
        ([], Some((node, _))) => quote!(<#node as ::sittir_core::arena::RecordCells>::listed),
        ([], None) => quote!(::sittir_core::arena::CellShape::BARE.listed),
        (own, Some((node, _))) => quote!(|kind, named| [#(#own),*].contains(&kind) || <#node as ::sittir_core::arena::RecordCells>::listed(kind, named)),
        (own, None) => quote!(|kind, _| [#(#own),*].contains(&kind)),
    };
    let slot_field = slot_field(slot);
    Ok(quote!(::sittir_core::arena::CellShape { word: #word, run: #run, key: #key, listed: #listed, field: #slot_field }))
}

/// The field the grammar gives a slot, as an `Option<FieldId>`.
fn slot_field(slot: &crate::attrs::SlotAttrs) -> TokenStream {
    slot.fields.first().map_or_else(|| quote!(::core::option::Option::None), |field| quote!(::core::option::Option::Some(#field)))
}

/// A presence slot's stamped word, and bit for a flag, and the kind of its
/// keyword, as `BodySlot::Flag` or `BodySlot::Count` spells them.
fn presence_slot(field: &Field<'_>, slot: &crate::attrs::SlotAttrs) -> syn::Result<TokenStream> {
    let name = field.ident;
    let word = slot.cell.word.ok_or_else(|| syn::Error::new_spanned(name, format!("`{name}` is a presence slot without its record word (`word = …`)")))?;
    let (kind, tokens): (Option<&syn::Path>, Vec<&syn::Path>) = match &slot.presence {
        Some(crate::attrs::Presence::Token(group)) => (group.first(), group.iter().collect()),
        Some(crate::attrs::Presence::Display(kind, token)) => (Some(kind), vec![token.as_ref().unwrap_or(kind)]),
        None => (None, Vec::new()),
    };
    let kind = match kind {
        Some(kind) => quote!(#kind),
        None => return Err(syn::Error::new_spanned(name, format!("`{name}` is a presence slot without its keyword (`presence = …`)"))),
    };
    let slot_field = slot_field(slot);
    if slot.cell.count {
        return Ok(quote!(::sittir_core::arena::BodySlot::Count { word: #word, kind: #kind, tokens: &[#(#tokens),*], field: #slot_field }));
    }
    let bit = slot.cell.bit.ok_or_else(|| syn::Error::new_spanned(name, format!("`{name}` is a presence slot without its bit (`bit = …`) or `count`")))?;
    let bit = u8::try_from(bit).map_err(|_| syn::Error::new_spanned(name, format!("`{name}`'s bit does not fit a `u8`")))?;
    Ok(quote!(::sittir_core::arena::BodySlot::Flag { word: #word, bit: #bit, kind: #kind, tokens: &[#(#tokens),*], field: #slot_field }))
}

/// A token interior's capture kept as a bit: its stamped word and bit, and
/// the fixed text it spells when set, as `BodySlot::TextFlag` spells them.
fn text_flag(field: &Field<'_>, slot: &crate::attrs::SlotAttrs) -> syn::Result<TokenStream> {
    let name = field.ident;
    let word = slot.cell.word.ok_or_else(|| syn::Error::new_spanned(name, format!("`{name}` is a capture kept as a bit without its record word (`word = …`)")))?;
    let bit = slot.cell.bit.ok_or_else(|| syn::Error::new_spanned(name, format!("`{name}` is a capture kept as a bit without its bit (`bit = …`)")))?;
    let bit = u8::try_from(bit).map_err(|_| syn::Error::new_spanned(name, format!("`{name}`'s bit does not fit a `u8`")))?;
    let spelling = slot.spelling.as_ref().ok_or_else(|| syn::Error::new_spanned(name, format!("`{name}` is a capture kept as a bit without its spelling (`spelling = …`)")))?;
    Ok(quote!(::sittir_core::arena::BodySlot::TextFlag { word: #word, bit: #bit, spelling: #spelling }))
}

fn view_of(node: &Type) -> TokenStream {
    quote!(<#node as ::sittir_core::arena::HasRecord>::Record<'a>)
}

/// What one field adds to a struct's view: a member it keeps, the member's
/// value when the view is built, and its accessor in the fields trait.
#[derive(Default)]
struct ViewField {
    member: TokenStream,
    init: TokenStream,
    accessor: TokenStream,
}

fn view_field(owner: &Ident, field: &Field<'_>, trivia: &TokenStream, facet: Option<&Ident>) -> syn::Result<ViewField> {
    let (name, ty) = (field.ident, field.ty);
    let assoc = camel(name);
    let cell_at = |slot: &crate::attrs::SlotAttrs| -> syn::Result<u32> {
        slot.cell.word.ok_or_else(|| syn::Error::new_spanned(name, format!("`{name}` is a record slot without its record cell (`word = …`)")))
    };
    let shape_of = |slot: &crate::attrs::SlotAttrs| -> syn::Result<(u32, TokenStream)> { Ok((cell_at(slot)?, cell_shape(field, slot)?)) };
    let shape = shape(field)?;
    Ok(match (&field.role, shape) {
        (Role::Layout, Shape::Layout(_)) => ViewField {
            accessor: quote! {
                type #assoc<'b> = ::sittir_core::arena::RecordLayout<'b, #trivia> where Self: 'b;
                fn #name(&self) -> Self::#assoc<'_> {
                    self.__layout
                }
            },
            ..ViewField::default()
        },
        (Role::Slot(slot), Shape::Child | Shape::OptionalChild) => {
            let (word, shape) = shape_of(slot)?;
            let (node, adjacent) = held(ty).ok_or_else(|| syn::Error::new_spanned(ty, "a child slot holds a `SlotValue<…>`"))?;
            let view = view_of(node);
            let read = quote!(::sittir_core::arena::RecordSlot::of_shape(self.__layout.context(), site, self.__words, self.__at, #shape));
            ViewField {
                accessor: quote! {
                    type #assoc<'b> = ::sittir_core::arena::RecordSlot<'a, #trivia, #view, #adjacent> where Self: 'b;
                    fn #name(&self) -> Self::#assoc<'_> {
                        let site = ::sittir_core::trivia_store::Site { holder: self.__layout.place(), word: #word, item: ::sittir_core::types::ItemIndex(0) };
                        #read
                    }
                },
                ..ViewField::default()
            }
        }
        (Role::Slot(slot), Shape::Items) => {
            let (_, shape) = shape_of(slot)?;
            if !slot.cell.run {
                return Err(syn::Error::new_spanned(name, format!("`{name}` is a list without its run (`run`)")));
            }
            let (node, adjacent) = held(ty).ok_or_else(|| syn::Error::new_spanned(ty, "a list slot holds `SlotValue<…>` items"))?;
            let view = view_of(node);
            let items = quote!(::sittir_core::arena::RecordItems<'a, #trivia, #view, #adjacent>);
            let read = quote!(::sittir_core::arena::RecordItems::of_shape(ctx, place, at, words, #shape)?);
            let read = if last_segment(ty).as_deref() == Some("NonEmptyVec") {
                let owner = owner.to_string();
                quote!(#read.non_empty(#owner)?)
            } else {
                read
            };
            ViewField {
                member: quote!(#name: #items,),
                init: quote!(#name: #read,),
                accessor: quote! {
                    type #assoc<'b> = #items where Self: 'b;
                    fn #name(&self) -> Self::#assoc<'_> {
                        self.#name
                    }
                },
            }
        }
        (Role::Slot(slot), Shape::Text) => {
            let (_, shape) = shape_of(slot)?;
            ViewField {
                member: quote!(#name: &'a [u8],),
                init: quote!(#name: if side.opaque_token { &[] } else { ctx.cell_text(ctx.slot_cell(words, at, #shape)?)? },),
                accessor: quote!(fn #name(&self) -> ::sittir_core::utf8::Text<'_> { ::sittir_core::utf8::Text::Bytes(self.#name) }),
            }
        }
        (Role::Slot(slot), Shape::OptionalText) => {
            let (_, shape) = shape_of(slot)?;
            let stored = quote! {
                match ctx.slot_cell(words, at, #shape)? {
                    ::sittir_core::arena::Cell::Absent => ::core::option::Option::None,
                    cell => ::core::option::Option::Some(::sittir_core::utf8::Text::Bytes(ctx.cell_text(cell)?)),
                }
            };
            let read = if facet == Some(name) {
                quote!(match site.map_or_else(|| ctx.prepared().root_facet(), |site| ctx.prepared().facet(site)) {
                    ::core::option::Option::Some(filled) => ::core::option::Option::Some(::sittir_core::utf8::Text::Str(filled)),
                    ::core::option::Option::None => #stored,
                })
            } else {
                stored
            };
            ViewField {
                member: quote!(#name: ::core::option::Option<::sittir_core::utf8::Text<'a>>,),
                init: quote! {
                    #name: #read,
                },
                accessor: quote!(fn #name(&self) -> ::core::option::Option<::sittir_core::utf8::Text<'_>> { self.#name }),
            }
        }
        (Role::Verbatim, Shape::OptionalText) => ViewField {
            member: quote!(#name: ::core::option::Option<&'a [u8]>,),
            init: quote!(#name: ::sittir_core::arena::opaque_text(ctx, &side)?,),
            accessor: quote!(fn #name(&self) -> ::core::option::Option<::sittir_core::utf8::Text<'_>> { self.#name.map(::sittir_core::utf8::Text::Bytes) }),
        },
        (Role::Slot(slot), Shape::Value) if slot.cell.count => {
            let at = cell_at(slot)? as usize;
            ViewField {
                member: quote!(#name: u32,),
                init: quote!(#name: words[#at],),
                accessor: quote!(fn #name(&self) -> u32 { self.#name }),
            }
        }
        (Role::Slot(slot), Shape::Value) if slot.cell.bit.is_some() => {
            let at = cell_at(slot)? as usize;
            let bit = slot.cell.bit.unwrap_or(0);
            ViewField {
                member: quote!(#name: bool,),
                init: quote!(#name: (words[#at] >> #bit) & 1 != 0,),
                accessor: quote!(fn #name(&self) -> bool { self.#name }),
            }
        }
        (Role::Flank(_), Shape::Value) => ViewField {
            member: quote!(#name: #ty,),
            init: quote!(#name: layout.delimiter(side.delimiter),),
            accessor: quote!(fn #name(&self) -> #ty { self.#name }),
        },
        (Role::SeparatorKind(_), Shape::Value) => ViewField {
            member: quote!(#name: #ty,),
            init: quote!(#name: layout.separator_kind(side.separator_kind),),
            accessor: quote!(fn #name(&self) -> #ty { self.#name }),
        },
        (Role::Space(space), Shape::Value) => {
            let (word, before) = (space.slot, space.before);
            let stored = if before { quote!(space_before) } else { quote!(space_after) };
            ViewField {
                member: quote!(#name: #ty,),
                init: quote!(#name: layout.space(#word, #before, side.slots.iter().find(|slot| slot.word == #word).and_then(|slot| slot.#stored)),),
                accessor: quote!(fn #name(&self) -> #ty { self.#name }),
            }
        }
        (Role::Kind, Shape::Value) => ViewField {
            member: quote!(#name: #ty,),
            init: quote!(#name: kind,),
            accessor: quote!(fn #name(&self) -> #ty { self.#name }),
        },
        _ => return Err(syn::Error::new_spanned(name, format!("`{name}` has no record view for its stamp and type"))),
    })
}

/// The view field of an envelope over a list: the envelope's own cell, which
/// names the list's record, since the envelope has no record of its own.
fn shared_content_field(field: &Field<'_>, trivia: &TokenStream) -> syn::Result<ViewField> {
    let (name, ty) = (field.ident, field.ty);
    let Role::Slot(slot) = &field.role else { return Err(syn::Error::new_spanned(name, "an envelope's content is a slot")) };
    let word = slot.cell.word.ok_or_else(|| syn::Error::new_spanned(name, format!("`{name}` is a record slot without its record cell (`word = …`)")))?;
    let key = field.key.as_ref().ok_or_else(|| syn::Error::new_spanned(name, format!("`{name}` is a record slot without its wire key")))?;
    let (node, adjacent) = held(ty).ok_or_else(|| syn::Error::new_spanned(ty, "a child slot holds a `SlotValue<…>`"))?;
    let view = view_of(node);
    let assoc = camel(name);
    Ok(ViewField {
        member: quote!(__shared: ::sittir_core::arena::Cell,),
        init: quote!(__shared: cell,),
        accessor: quote! {
            type #assoc<'b> = ::sittir_core::arena::RecordSlot<'a, #trivia, #view, #adjacent> where Self: 'b;
            fn #name(&self) -> Self::#assoc<'_> {
                let site = ::sittir_core::trivia_store::Site { holder: self.__layout.place(), word: #word, item: ::sittir_core::types::ItemIndex(0) };
                ::sittir_core::arena::RecordSlot::of_record_cell(self.__layout.context(), site, #key, self.__shared)
            }
        },
    })
}

/// The trivia type of a struct's record: its layout field's.
pub(crate) fn record_trivia(ident: &Ident, fields: &[Field<'_>]) -> syn::Result<TokenStream> {
    let layout_ty = fields
        .iter()
        .find(|field| matches!(field.role, Role::Layout))
        .ok_or_else(|| syn::Error::new_spanned(ident, format!("`{ident}` has a record, so it has a `#[layout]` field")))?
        .ty;
    Ok(quote!(<#layout_ty as ::sittir_core::arena::LayoutField>::Trivia))
}

/// A struct's slots its render body writes: those with a cell of its record,
/// and its presence slots, which have none.
type BodySlots<'f, 'a> = (Vec<(&'f Field<'a>, &'f crate::attrs::SlotAttrs)>, Vec<(&'f Field<'a>, &'f crate::attrs::SlotAttrs)>);

fn body_slots<'f, 'a>(fields: &'f [Field<'a>]) -> BodySlots<'f, 'a> {
    let slots = |takes: fn(&crate::attrs::SlotAttrs, &Shape<'_>) -> bool| {
        fields
            .iter()
            .filter_map(|field| match (&field.role, shape(field)) {
                (Role::Slot(slot), Ok(shape)) if takes(slot, &shape) => Some((field, slot)),
                _ => None,
            })
            .collect()
    };
    (
        slots(|slot, shape| matches!(shape, Shape::Child | Shape::OptionalChild | Shape::Items | Shape::Text | Shape::OptionalText) && slot.cell.word.is_some()),
        slots(|slot, shape| matches!(shape, Shape::Value) && slot.cell.is_presence() && slot.presence.is_some()),
    )
}

/// The struct's slots in the order its render body writes them: the one its
/// `order` lists, else the order of their cells, then its presence slots.
pub fn body_order<'f, 'a>(ident: &Ident, attrs: &KindAttrs, fields: &'f [Field<'a>]) -> syn::Result<Vec<&'f Field<'a>>> {
    let (celled, presences) = body_slots(fields);
    let slots: Vec<&Field<'_>> = celled.iter().chain(&presences).map(|&(field, _)| field).collect();
    let Some(names) = &attrs.order else { return Ok(slots) };
    let listed: Vec<&Field<'_>> = names.iter().filter_map(|name| slots.iter().copied().find(|field| field.ident == name)).collect();
    if names.len() != slots.len() || !slots.iter().all(|slot| names.contains(slot.ident)) {
        return Err(syn::Error::new_spanned(ident, format!("`{ident}`'s `order` names each of its cells and presence slots once")));
    }
    Ok(listed)
}

/// A struct's view, its `HasRecord` and `RecordView`, and its fields trait
/// over it; none for a struct with no stamped record or no fields trait.
pub fn structure(ident: &Ident, attrs: &KindAttrs, fields: &[Field<'_>]) -> syn::Result<TokenStream> {
    let Some(view) = &attrs.view else { return Ok(TokenStream::new()) };
    let (Some(words), Some(fields_trait), Some(kind)) = (attrs.words, &attrs.fields, &attrs.kind) else {
        return Err(syn::Error::new_spanned(view, format!("`{ident}` names a record view, so it has a record, a kind and a fields trait")));
    };
    let trivia = record_trivia(ident, fields)?;
    let displays = &attrs.displays;
    let shown_as = &attrs.shown_as;
    let claims = quote!((kind == #kind #(|| kind == #displays)*));
    let accepts = quote!((kind == #kind #(|| kind == #displays)* #(|| kind == #shown_as)*));
    let text_leaf = attrs.text.is_some();
    let mut parts = Vec::new();
    for field in fields {
        if text_leaf && matches!(field.role, Role::Text) {
            let name = field.ident;
            parts.push(ViewField { member: quote!(#name: &'a [u8],), init: TokenStream::new(), accessor: quote!(fn #name(&self) -> ::sittir_core::utf8::Text<'_> { ::sittir_core::utf8::Text::Bytes(self.#name) }) });
            continue;
        }
        if attrs.content_list && attrs.content.as_ref() == Some(field.ident) {
            parts.push(shared_content_field(field, &trivia)?);
            continue;
        }
        parts.push(view_field(ident, field, &trivia, attrs.facet.as_ref())?);
    }
    let reads_words = !attrs.content_list && fields.iter().any(|field| matches!(field.role, Role::Slot(_)) && matches!(shape(field), Ok(Shape::Child | Shape::OptionalChild)));
    let members = parts.iter().map(|part| &part.member);
    let inits: Vec<&TokenStream> = parts.iter().map(|part| &part.init).collect();
    let accessors = parts.iter().map(|part| &part.accessor);
    let doc = format!("A record of `{ident}`, read in place.");
    let common = quote! {
        __layout: ::sittir_core::arena::RecordLayout<'a, #trivia>,
    };
    let (members_decl, from_cell) = if text_leaf {
        let text = fields.iter().find(|field| matches!(field.role, Role::Text)).map(|field| field.ident).ok_or_else(|| syn::Error::new_spanned(ident, "a text leaf has a `#[text]` field"))?;
        let refused = malformed("leaf cell");
        let built_text = if attrs.swallows_cr { quote!(ctx.text_at_whole_breaks(text)?) } else { quote!(ctx.text(text)?) };
        (
            quote!(#common #(#members)*),
            quote! {
                match cell {
                    ::sittir_core::arena::Cell::NamedLeaf { kind, text, id } if #accepts => {
                        let place = ::sittir_core::arena::leaf_place(ctx, id, site)?;
                        ::core::result::Result::Ok(Self {
                            __layout: ::sittir_core::arena::RecordLayout::new(ctx, place, site, ::sittir_core::options::Edges::default(), ::sittir_core::slot::ChangedEdges::default()),
                            #text: ctx.text(text)?,
                            #(#inits)*
                        })
                    }
                    ::sittir_core::arena::Cell::Leaf { kind, text, changed } if #accepts => {
                        let place = ::sittir_core::arena::built_leaf_place(site)?;
                        ::core::result::Result::Ok(Self {
                            __layout: ::sittir_core::arena::RecordLayout::new(ctx, place, site, ::sittir_core::options::Edges::default(), changed),
                            #text: #built_text,
                            #(#inits)*
                        })
                    }
                    ::sittir_core::arena::Cell::Child { kind, at, changed } if #accepts => {
                        let ctx = ctx.child(at)?;
                        let (_, side) = ::sittir_core::arena::record_of(ctx, at, ::sittir_core::record::HEADER_WORDS, kind)?;
                        let span = side.at.and_then(::sittir_core::arena::text_span).ok_or(#refused)?;
                        let place = ::sittir_core::arena::place_of(ctx, at)?;
                        ::core::result::Result::Ok(Self {
                            __layout: ::sittir_core::arena::RecordLayout::new(ctx, place, site, ::sittir_core::options::Edges::default(), ::sittir_core::arena::held_changed(site.is_some(), changed, &side)),
                            #text: ctx.source_text(span)?,
                            #(#inits)*
                        })
                    }
                    _ => ::core::result::Result::Err(#refused),
                }
            },
        )
    } else {
        let refused = malformed("child cell");
        let (words_member, words_init) = if reads_words { (quote!(__words: &'a [u32], __at: ::sittir_core::arena::Address,), quote!(__words: words, __at: at,)) } else { (TokenStream::new(), TokenStream::new()) };
        (
            quote!(#common #words_member #(#members)*),
            quote! {
                let (ctx, at, held, kind) = match cell {
                    ::sittir_core::arena::Cell::Child { kind, at, changed } if #accepts => (
                        ctx.child(at)?,
                        at,
                        changed,
                        kind,
                    ),
                    _ => return ::core::result::Result::Err(#refused),
                };
                let (words, side) = ::sittir_core::arena::record_of(ctx, at, #words, kind)?;
                let place = ::sittir_core::arena::place_of(ctx, at)?;
                let layout = ::sittir_core::arena::RecordLayout::new(ctx, place, site, side.edges.unwrap_or_default(), ::sittir_core::arena::held_changed(site.is_some(), held, &side));
                ::core::result::Result::Ok(Self {
                    __layout: layout,
                    #words_init
                    #(#inits)*
                })
            },
        )
    };
    let (celled, presences) = body_slots(fields);
    let cells = celled.iter().map(|(field, slot)| cell_shape(field, slot)).collect::<syn::Result<Vec<_>>>()?;
    let body_slot = |name: &Ident| -> syn::Result<TokenStream> {
        if let Some(at) = celled.iter().position(|(field, _)| field.ident == name) {
            let at = u8::try_from(at).map_err(|_| syn::Error::new_spanned(name, format!("`{ident}` has more cells than a `u8` indexes")))?;
            return Ok(quote!(::sittir_core::arena::BodySlot::Cell(#at)));
        }
        let (field, slot) = presences.iter().find(|(field, _)| field.ident == name).ok_or_else(|| syn::Error::new_spanned(name, format!("`{ident}` has no cell or presence slot `{name}`")))?;
        presence_slot(field, slot)
    };
    let order = body_order(ident, attrs, fields)?.iter().map(|field| body_slot(field.ident)).collect::<syn::Result<Vec<_>>>()?;
    let mut numbered = crate::expand::numbered_slots(fields)?;
    numbered.sort_by_key(|&(number, ..)| number);
    let slots = numbered
        .iter()
        .map(|&(_, field, slot)| {
            if celled.iter().chain(&presences).any(|(held, _)| held.ident == field.ident) {
                body_slot(field.ident)
            } else if slot.capture.is_some() && slot.cell.bit.is_some() {
                text_flag(field, slot)
            } else {
                Err(syn::Error::new_spanned(field.ident, format!("`{ident}`'s slot `{}` has no cell, presence or capture bit for its record shape to name", field.ident)))
            }
        })
        .collect::<syn::Result<Vec<_>>>()?;
    let edge = |parts: &[crate::attrs::EdgePartAttr]| -> syn::Result<Vec<TokenStream>> {
        parts
            .iter()
            .map(|part| {
                Ok(match part {
                    crate::attrs::EdgePartAttr::Token(kind) => quote!(::sittir_core::arena::EdgePart::Token(#kind)),
                    crate::attrs::EdgePartAttr::Slot(name, kinds) => {
                        let list = celled.iter().enumerate().find(|(_, (field, _))| field.ident == name).and_then(|(at, (_, slot))| Some((at, slot.separators.iter().flatten().next()?)));
                        match (list, kinds) {
                            (Some(_), Some(_)) => return Err(syn::Error::new_spanned(name, format!("`{ident}`'s list `{name}` is no edge part under an arm its kind picks"))),
                            (Some((at, separator)), None) => {
                                let at = u8::try_from(at).map_err(|_| syn::Error::new_spanned(name, format!("`{ident}` has more cells than a `u8` indexes")))?;
                                quote!(::sittir_core::arena::EdgePart::List { cell: #at, separator: #separator })
                            }
                            (None, None) => {
                                let slot = body_slot(name)?;
                                quote!(::sittir_core::arena::EdgePart::Slot(#slot))
                            }
                            (None, Some(kinds)) => {
                                let slot = body_slot(name)?;
                                quote!(::sittir_core::arena::EdgePart::SlotOfKind { slot: #slot, kinds: #kinds })
                            }
                        }
                    }
                    crate::attrs::EdgePartAttr::Guarded(name, token, kinds) => {
                        let slot = body_slot(name)?;
                        match kinds {
                            None => quote!(::sittir_core::arena::EdgePart::Guarded { slot: #slot, token: #token }),
                            Some(kinds) => quote!(::sittir_core::arena::EdgePart::GuardedByKind { slot: #slot, kinds: #kinds, token: #token }),
                        }
                    }
                })
            })
            .collect()
    };
    let (before, after) = match &attrs.edges {
        Some((before, after)) => (edge(before)?, edge(after)?),
        None => (Vec::new(), Vec::new()),
    };
    let own_text = attrs.text.is_some() || attrs.interior.is_some();
    let shape = if let (true, Some(content)) = (attrs.content_list, &attrs.content) {
        let field = fields.iter().find(|field| field.ident == content).ok_or_else(|| syn::Error::new_spanned(content, "`content` names one of the envelope's fields"))?;
        let (node, _) = held(field.ty).ok_or_else(|| syn::Error::new_spanned(field.ty, "an envelope's content holds a `SlotValue<…>`"))?;
        quote!(#accepts.then(|| <#node as ::sittir_core::arena::RecordCells>::shape(kind)).flatten())
    } else {
        quote!(#accepts.then_some({
            const UNRANKED: ::sittir_core::arena::RecordShape = ::sittir_core::arena::RecordShape { words: #words, cells: &[#(#cells),*], order: &[#(#order),*], slots: &[#(#slots),*], edges: [&[#(#before),*], &[#(#after),*]], own_text: #own_text, ranks: &[] };
            const RANKS: [u32; #words as usize] = {
                let mut ranks = [0; #words as usize];
                UNRANKED.rank_words(&mut ranks);
                ranks
            };
            ::sittir_core::arena::RecordShape { ranks: &RANKS, ..UNRANKED }
        }))
    };
    let refusal = format!(
        "`{ident}`, of kind `{}`, has a record of {words} words, header included, past `sittir_core::types::NodeId::SITE_WORDS`, the most words a record takes in arena storage, where a node's name gives a cell's word `NodeId::WORD_BITS` bits: give the kind fewer cells, or widen `NodeId::WORD_BITS`",
        kind.segments.last().map_or_else(String::new, |segment| segment.ident.to_string())
    );
    let accepts_method = if shown_as.is_empty() {
        TokenStream::new()
    } else {
        quote! {
            fn accepts(kind: ::sittir_core::types::KindId) -> bool {
                #accepts
            }
        }
    };
    Ok(gated(&quote! {
        #[doc = #doc]
        #[derive(Clone, Copy)]
        pub struct #view<'a> {
            #members_decl
        }
        impl ::sittir_core::arena::HasRecord for #ident {
            type Record<'a> = #view<'a>;
        }
        const _: () = ::sittir_core::types::NodeId::refuse_wider_record(#words, #refusal);
        impl ::sittir_core::arena::RecordCells for #ident {
            fn shape(kind: ::sittir_core::types::KindId) -> ::core::option::Option<::sittir_core::arena::RecordShape> {
                #shape
            }
        }
        impl<'a> ::sittir_core::arena::RecordView<'a, #trivia> for #view<'a> {
            fn claims(kind: ::sittir_core::types::KindId) -> bool {
                #claims
            }
            #accepts_method
            #[allow(unused_variables, reason = "a record with no settings reads no side record past its header")]
            fn from_cell(
                ctx: ::sittir_core::arena::RecordCtx<'a, #trivia>,
                cell: ::sittir_core::arena::Cell,
                site: ::core::option::Option<::sittir_core::trivia_store::Site<::sittir_core::arena::PrepPlace>>,
            ) -> ::core::result::Result<Self, ::sittir_core::arena::ArenaError> {
                #from_cell
            }
        }
        impl<'a> #fields_trait for #view<'a> {
            #(#accessors)*
        }
    }))
}

/// A choice's view: for a choice with a payload, the enum its stamp names,
/// with the choice's variants, a payload's holding the payload's view and an
/// edged unit's its edges; a choice of units is its own view, as an enum kind
/// is. None for an unstamped choice with a payload or a text arm.
pub fn choice(ident: &Ident, attrs: &KindAttrs, variants: &[WireVariant<'_>]) -> syn::Result<TokenStream> {
    if attrs.view.is_none() && variants.iter().any(|variant| variant.payload.is_some() || variant.text.is_some()) {
        return Ok(TokenStream::new());
    }
    let payloads: Vec<(&Ident, &Type)> = variants.iter().filter_map(|variant| variant.payload.map(|ty| (variant.name, ty))).collect();
    let mut units = Vec::new();
    let mut claims = Vec::new();
    for variant in variants.iter().filter(|variant| variant.payload.is_none()) {
        let name = variant.name;
        if variant.text.is_some() {
            return Err(syn::Error::new_spanned(name, format!("`{name}` is text, which no record holds, so its choice has no view")));
        }
        if variant.blank {
            units.push(quote!(if kind == ::sittir_core::types::KindId::BLANK { return ::core::result::Result::Ok(Self::#name); }));
            claims.push(quote!(kind == ::sittir_core::types::KindId::BLANK));
            continue;
        }
        if variant.claims.is_empty() {
            return Err(syn::Error::new_spanned(name, format!("`{name}` is a unit arm that names no kind to read")));
        }
        let kinds = &variant.claims;
        let value = if variant.edged { quote!(Self::#name(ctx.prepared().unit_edges(site))) } else { quote!(Self::#name) };
        units.push(quote!(if [#(#kinds),*].contains(&kind) { return ::core::result::Result::Ok(#value); }));
        claims.push(quote!([#(#kinds),*].contains(&kind)));
    }
    let (declaration, view) = match (&attrs.view, payloads.is_empty()) {
        (Some(view), false) => {
            let arms = variants.iter().map(|variant| {
                let name = variant.name;
                match variant.payload {
                    Some(ty) => {
                        let inner = view_of(ty);
                        quote!(#name(#inner),)
                    }
                    None if variant.edged => quote!(#name(::sittir_core::options::Edges),),
                    None => quote!(#name,),
                }
            });
            let doc = format!("A record of `{ident}`, read in place: the view of the variant its cell names.");
            let declaration = quote! {
                #[doc = #doc]
                #[derive(Clone)]
                pub enum #view<'a> {
                    #(#arms)*
                }
            };
            (declaration, quote!(#view<'a>))
        }
        (None, _) => (TokenStream::new(), quote!(#ident)),
        (Some(view), true) => return Err(syn::Error::new_spanned(view, format!("`{ident}` is a choice of units, which is its own view"))),
    };
    let payload_claims = payloads.iter().map(|(_, ty)| {
        let inner = view_of(ty);
        quote!(<#inner as ::sittir_core::arena::RecordView<'a, __T>>::claims(kind))
    });
    let dispatch = payloads.iter().map(|(name, ty)| {
        let inner = view_of(ty);
        quote! {
            if <#inner as ::sittir_core::arena::RecordView<'a, __T>>::claims(kind) {
                return <#inner as ::sittir_core::arena::RecordView<'a, __T>>::from_cell(ctx, cell, site).map(Self::#name);
            }
        }
    });
    let bounds = payloads.iter().map(|(_, ty)| {
        let inner = view_of(ty);
        quote!(#inner: ::sittir_core::arena::RecordView<'a, __T>,)
    });
    let refused = malformed("choice cell");
    let shape_arms = variants.iter().filter_map(|variant| {
        let ty = variant.payload?;
        let kinds = &variant.claims;
        (!kinds.is_empty()).then(|| quote!(#(#kinds)|* => <#ty as ::sittir_core::arena::RecordCells>::shape(kind),))
    }).collect::<Vec<_>>();
    let searched_types = variants.iter().filter(|variant| variant.claims.is_empty()).filter_map(|variant| variant.payload);
    let listed_types = payloads.iter().map(|(_, ty)| ty);
    Ok(gated(&quote! {
        #declaration
        impl ::sittir_core::arena::HasRecord for #ident {
            type Record<'a> = #view;
        }
        impl ::sittir_core::arena::RecordCells for #ident {
            fn listed(kind: ::sittir_core::types::KindId, named: fn(::sittir_core::types::KindId) -> bool) -> bool {
                let _ = (kind, named);
                false #(|| <#listed_types as ::sittir_core::arena::RecordCells>::listed(kind, named))*
            }
            #[deny(unreachable_patterns)]
            fn shape(kind: ::sittir_core::types::KindId) -> ::core::option::Option<::sittir_core::arena::RecordShape> {
                match kind {
                    #(#shape_arms)*
                    _ => ::core::option::Option::None #(.or_else(|| <#searched_types as ::sittir_core::arena::RecordCells>::shape(kind)))*,
                }
            }
        }
        impl<'a, __T> ::sittir_core::arena::RecordView<'a, __T> for #view
        where
            #(#bounds)*
        {
            fn claims(kind: ::sittir_core::types::KindId) -> bool {
                false #(|| #claims)* #(|| #payload_claims)*
            }
            #[allow(unused_variables, reason = "a choice of payloads alone reads no overlay for a unit")]
            fn from_cell(
                ctx: ::sittir_core::arena::RecordCtx<'a, __T>,
                cell: ::sittir_core::arena::Cell,
                site: ::core::option::Option<::sittir_core::trivia_store::Site<::sittir_core::arena::PrepPlace>>,
            ) -> ::core::result::Result<Self, ::sittir_core::arena::ArenaError> {
                let kind = cell.kind().ok_or(#refused)?;
                if let ::sittir_core::arena::Cell::Unit { .. } | ::sittir_core::arena::Cell::NamedUnit { .. } = cell {
                    #(#units)*
                }
                #(#dispatch)*
                ::core::result::Result::Err(#refused)
            }
        }
    }))
}

/// An enum kind is its own view: a member is read from its unit cell.
pub fn members(ident: &Ident, own: &syn::Path) -> TokenStream {
    let refused = malformed("member cell");
    gated(&quote! {
        impl ::sittir_core::arena::HasRecord for #ident {
            type Record<'a> = #ident;
        }
        impl ::sittir_core::arena::RecordCells for #ident {
            fn listed(kind: ::sittir_core::types::KindId, named: fn(::sittir_core::types::KindId) -> bool) -> bool {
                __member(kind, kind).is_some() && named(#own)
            }
            fn shape(_: ::sittir_core::types::KindId) -> ::core::option::Option<::sittir_core::arena::RecordShape> {
                ::core::option::Option::None
            }
        }
        impl<'a, __T> ::sittir_core::arena::RecordView<'a, __T> for #ident {
            fn claims(kind: ::sittir_core::types::KindId) -> bool {
                __member(kind, kind).is_some()
            }
            fn from_cell(
                _: ::sittir_core::arena::RecordCtx<'a, __T>,
                cell: ::sittir_core::arena::Cell,
                _: ::core::option::Option<::sittir_core::trivia_store::Site<::sittir_core::arena::PrepPlace>>,
            ) -> ::core::result::Result<Self, ::sittir_core::arena::ArenaError> {
                match cell {
                    ::sittir_core::arena::Cell::Unit { kind, .. } | ::sittir_core::arena::Cell::NamedUnit { kind, .. } => __member(kind, kind).ok_or(#refused),
                    _ => ::core::result::Result::Err(#refused),
                }
            }
        }
    })
}

#[cfg(test)]
mod tests {
    use syn::parse_quote;

    fn expand(input: &syn::DeriveInput) -> syn::Result<String> {
        crate::expand::derive(input).map(|out| out.to_string().split_whitespace().collect())
    }

    fn has(out: &str, part: &str) -> bool {
        out.contains(&part.split_whitespace().collect::<String>())
    }

    fn refusal(input: &syn::DeriveInput) -> String {
        crate::expand::derive(input).expect_err("refused").to_string()
    }

    #[test]
    fn a_struct_s_view_reads_its_record_its_presences_lists_and_settings_when_built_and_a_child_when_read() {
        let out = expand(&parse_quote! {
            #[node(kind = kind::BLOCK, item = statements, words = 5, fields = BlockFields, view = BlockNodeRecord, prepare_fn = prepare_block)]
            pub struct BlockNode {
                #[wire(key = "$_layout")]
                #[layout]
                pub layout: Option<Box<NodeLayout>>,
                #[height]
                height: u16,
                #[wire(key = "_async")]
                #[slot(number = 0, presence = kind::ASYNC, word = 2, bit = 3)]
                pub r#async: bool,
                #[wire(key = "_label")]
                #[slot(number = 1, field = field::LABEL, word = 3)]
                pub label: Option<SlotValue<LabelNode>>,
                #[wire(key = "_statements")]
                #[slot(number = 2, field = field::STATEMENTS, word = 4, run)]
                pub statements: Vec<SlotValue<StatementNode, true>>,
                #[wire(key = "_delimiter")]
                #[flank(trailing = 0)]
                pub delimiter: Option<Delimiter>,
                #[wire(key = "_statements_separator_space")]
                #[space(slot = 4, side = after, site = options::SITE_X)]
                pub statements_separator_space: Option<KindId>,
            }
        })
        .expect("expands");
        assert!(has(&out, "::sittir_core::records_codec! { #[doc = \"A record of `BlockNode`, read in place.\"] #[derive(Clone, Copy)] pub struct BlockNodeRecord<'a> {"));
        assert!(has(&out, "impl ::sittir_core::arena::HasRecord for BlockNode { type Record<'a> = BlockNodeRecord<'a>; }"));
        assert!(has(&out, "fn claims(kind: ::sittir_core::types::KindId) -> bool { (kind == kind::BLOCK) }"));
        assert!(has(&out, "let (words, side) = ::sittir_core::arena::record_of(ctx, at, 5u32, kind)?;"));
        assert!(has(&out, "ctx.child(at)?, at, changed,"));
        assert!(has(&out, "let layout = ::sittir_core::arena::RecordLayout::new(ctx, place, site, side.edges.unwrap_or_default(), ::sittir_core::arena::held_changed(site.is_some(), held, &side));"));
        assert!(has(&out, "__layout: layout, __words: words, __at: at,"));
        assert!(has(&out, "r#async: (words[2usize] >> 3u32) & 1 != 0,"));
        assert!(has(&out, r#"statements: ::sittir_core::arena::RecordItems::of_shape(ctx, place, at, words, ::sittir_core::arena::CellShape { word: 4u32, run: true, key: "_statements", listed: <StatementNode as ::sittir_core::arena::RecordCells>::listed, field: ::core::option::Option::Some(field::STATEMENTS) })?,"#));
        assert!(has(&out, "delimiter: layout.delimiter(side.delimiter),"));
        assert!(has(&out, "statements_separator_space: layout.space(4u32, false, side.slots.iter().find(|slot| slot.word == 4u32).and_then(|slot| slot.space_after)),"));
        assert!(has(&out, "impl<'a> BlockFields for BlockNodeRecord<'a> {"));
        assert!(has(&out, "fn layout(&self) -> Self::Layout<'_> { self.__layout }"));
        assert!(has(&out, "type Label<'b> = ::sittir_core::arena::RecordSlot<'a, <Option<Box<NodeLayout>> as ::sittir_core::arena::LayoutField>::Trivia, <LabelNode as ::sittir_core::arena::HasRecord>::Record<'a>, false> where Self: 'b;"));
        assert!(has(&out, r#"let site = ::sittir_core::trivia_store::Site { holder: self.__layout.place(), word: 3u32, item: ::sittir_core::types::ItemIndex(0) }; ::sittir_core::arena::RecordSlot::of_shape(self.__layout.context(), site, self.__words, self.__at, ::sittir_core::arena::CellShape { word: 3u32, run: false, key: "_label", listed: <LabelNode as ::sittir_core::arena::RecordCells>::listed, field: ::core::option::Option::Some(field::LABEL) })"#));
        assert!(has(&out, "::sittir_core::arena::RecordItems<'a, <Option<Box<NodeLayout>> as ::sittir_core::arena::LayoutField>::Trivia, <StatementNode as ::sittir_core::arena::HasRecord>::Record<'a>, true>"));
    }

    #[test]
    fn a_repeat1_list_s_view_refuses_an_empty_run_naming_its_owner() {
        let out = expand(&parse_quote! {
            #[node(kind = kind::BLOCK, words = 3, fields = BlockFields, view = BlockNodeRecord, prepare_fn = prepare_block)]
            pub struct BlockNode {
                #[wire(key = "$_layout")]
                #[layout]
                pub layout: Option<Box<NodeLayout>>,
                #[height]
                height: u16,
                #[wire(key = "_statements")]
                #[slot(number = 0, field = field::STATEMENTS, word = 2, run)]
                pub statements: ::sittir_core::NonEmptyVec<SlotValue<StatementNode>>,
            }
        })
        .expect("expands");
        assert!(has(&out, r#"statements: ::sittir_core::arena::RecordItems::of_shape(ctx, place, at, words, ::sittir_core::arena::CellShape { word: 2u32, run: true, key: "_statements", listed: <StatementNode as ::sittir_core::arena::RecordCells>::listed, field: ::core::option::Option::Some(field::STATEMENTS) })?.non_empty("BlockNode")?,"#));
    }

    #[test]
    fn an_envelope_over_a_list_is_a_view_of_the_lists_record() {
        let out = expand(&parse_quote! {
            #[node(kind = kind::ELEMENT_BINDING_EXPRESSION, display, content = content, content_list, words = 3, fields = ElementBindingFields, view = ElementBindingNodeRecord, prepare_fn = prepare_element_binding)]
            pub struct ElementBindingNode {
                #[wire(key = "$_layout")]
                #[layout]
                pub layout: Option<Box<NodeLayout>>,
                #[height]
                height: u16,
                #[wire(key = "_content")]
                #[slot(number = 0, word = 2)]
                pub content: SlotValue<ArgumentsNode>,
            }
        })
        .expect("expands");
        assert!(has(&out, "__layout: layout, __shared: cell,"));
        assert!(!has(&out, "__words: words"));
        assert!(has(&out, "::sittir_core::arena::RecordSlot::of_record_cell(self.__layout.context(), site, \"_content\", self.__shared)"));
        assert!(has(&out, "(kind == kind::ELEMENT_BINDING_EXPRESSION).then(|| <ArgumentsNode as ::sittir_core::arena::RecordCells>::shape(kind)).flatten()"));
        assert!(!has(&out, "::sittir_core::arena::RecordShape { words: 5u32"));
    }

    #[test]
    fn a_list_shown_as_an_envelope_accepts_its_record_but_does_not_claim_it() {
        let out = expand(&parse_quote! {
            #[node(kind = kind::ARGUMENTS, shown_as = [kind::ELEMENT_BINDING_EXPRESSION], words = 3, fields = ArgumentsFields, view = ArgumentsNodeRecord, prepare_fn = prepare_arguments)]
            pub struct ArgumentsNode {
                #[wire(key = "$_layout")]
                #[layout]
                pub layout: Option<Box<NodeLayout>>,
                #[height]
                height: u16,
                #[wire(key = "_item")]
                #[slot(number = 0, word = 2, run)]
                pub item: Vec<SlotValue<ItemNode>>,
            }
        })
        .expect("expands");
        assert!(has(&out, "fn claims(kind: ::sittir_core::types::KindId) -> bool { (kind == kind::ARGUMENTS) }"));
        assert!(has(&out, "::sittir_core::arena::Cell::Child { kind, at, changed } if (kind == kind::ARGUMENTS || kind == kind::ELEMENT_BINDING_EXPRESSION) =>"));
        assert!(has(&out, "pub fn write_cell_shown("));
        assert!(has(&out, "pub const fn shown_as(kind: ::sittir_core::types::KindId) -> bool { let shown = [kind::ELEMENT_BINDING_EXPRESSION];"));
        assert!(!has(&out, "a list written under a kind it is not shown as"));
    }

    #[test]
    fn a_plain_list_keeps_the_default_accepts_and_writes_through_the_shared_body() {
        let out = expand(&parse_quote! {
            #[node(kind = kind::ARGUMENTS, words = 3, fields = ArgumentsFields, view = ArgumentsNodeRecord, prepare_fn = prepare_arguments)]
            pub struct ArgumentsNode {
                #[wire(key = "$_layout")]
                #[layout]
                pub layout: Option<Box<NodeLayout>>,
                #[height]
                height: u16,
                #[wire(key = "_item")]
                #[slot(number = 0, word = 2, run)]
                pub item: Vec<SlotValue<ItemNode>>,
            }
        })
        .expect("expands");
        assert!(!has(&out, "fn accepts("));
        assert!(!has(&out, "fn write_cell_shown("));
        assert!(has(&out, "fn claims(kind: ::sittir_core::types::KindId) -> bool { (kind == kind::ARGUMENTS) }"));
        assert!(has(&out, "{ self.__write_as(__sink, __KIND, ::sittir_core::arena::LayoutField::layout(&self.layout)) }"));
    }

    #[test]
    fn a_struct_s_order_places_its_flag_and_refuses_a_slot_left_out() {
        let with = |order: proc_macro2::TokenStream| -> syn::DeriveInput {
            parse_quote! {
                #[node(kind = kind::REFERENCE, words = 4, order = #order, edges = ([token(kind::AMP)], [slot(target)]), fields = ReferenceFields, view = ReferenceNodeRecord, prepare_fn = prepare_reference)]
                pub struct ReferenceNode {
                    #[wire(key = "$_layout")]
                    #[layout]
                    pub layout: Option<Box<NodeLayout>>,
                    #[height]
                    height: u16,
                    #[wire(key = "_exclusive")]
                    #[slot(number = 0, field = field::EXCLUSIVE, presence = kind::MUT, word = 2, bit = 0)]
                    pub exclusive: bool,
                    #[wire(key = "_target")]
                    #[slot(number = 1, field = field::TARGET, word = 3)]
                    pub target: SlotValue<TargetNode>,
                }
            }
        };
        let out = expand(&with(quote::quote!([exclusive, target]))).expect("expands").replace(' ', "");
        assert!(out.contains("order:&[::sittir_core::arena::BodySlot::Flag{word:2u32,bit:0u8,kind:kind::MUT,tokens:&[kind::MUT],field:::core::option::Option::Some(field::EXCLUSIVE)},::sittir_core::arena::BodySlot::Cell(0u8)]"), "{out}");
        assert!(out.contains("edges:[&[::sittir_core::arena::EdgePart::Token(kind::AMP)],&[::sittir_core::arena::EdgePart::Slot(::sittir_core::arena::BodySlot::Cell(0u8))]]"), "{out}");
        let refused = expand(&with(quote::quote!([target]))).expect_err("refused").to_string();
        assert!(refused.contains("names each of its cells and presence slots once"), "{refused}");
    }

    /// A shape keeps its slots by their stamped numbers, whatever the order
    /// its render body writes them in or the struct declares them in.
    #[test]
    fn a_shape_s_slots_are_its_cells_and_presences_by_their_numbers() {
        let out = expand(&parse_quote! {
            #[node(kind = kind::REFERENCE, words = 4, order = [exclusive, target], fields = ReferenceFields, view = ReferenceNodeRecord, prepare_fn = prepare_reference)]
            pub struct ReferenceNode {
                #[wire(key = "$_layout")]
                #[layout]
                pub layout: Option<Box<NodeLayout>>,
                #[height]
                height: u16,
                #[wire(key = "_exclusive")]
                #[slot(number = 1, field = field::EXCLUSIVE, presence = kind::MUT, word = 2, bit = 0)]
                pub exclusive: bool,
                #[wire(key = "_target")]
                #[slot(number = 0, field = field::TARGET, word = 3)]
                pub target: SlotValue<TargetNode>,
            }
        })
        .expect("expands")
        .replace(' ', "");
        let flag = "::sittir_core::arena::BodySlot::Flag{word:2u32,bit:0u8,kind:kind::MUT,tokens:&[kind::MUT],field:::core::option::Option::Some(field::EXCLUSIVE)}";
        let cell = "::sittir_core::arena::BodySlot::Cell(0u8)";
        assert!(out.contains(&format!("order:&[{flag},{cell}],slots:&[{cell},{flag}],")), "{out}");
    }

    /// Rust's `char_literal`, whose `byte` capture carries the slot
    /// arguments `byte`.
    fn char_literal(byte: &str) -> syn::DeriveInput {
        syn::parse_str(&format!(
            r#"#[node(kind = kind::CHAR_LITERAL, interior = "^(?<byte>b)?'(?<content>.)'$", words = 4, fields = CharLiteralFields, view = CharLiteralNodeRecord, prepare_fn = prepare_char_literal)]
            pub struct CharLiteralNode {{
                #[wire(key = "$_layout")]
                #[layout]
                pub layout: Option<Box<NodeLayout>>,
                #[wire(key = "$verbatim")]
                #[verbatim]
                pub verbatim: Option<String>,
                #[wire(key = "_byte")]
                #[slot({byte})]
                pub byte: bool,
                #[wire(key = "_content")]
                #[slot(number = 1, capture = "content", word = 3)]
                pub content: String,
            }}"#
        ))
        .expect("a struct")
    }

    /// A token interior's slots are its captures by number: a capture kept as
    /// a bit, which has no keyword and no kind, is a text flag with the text
    /// it spells, and its `verbatim` text is no slot.
    #[test]
    fn an_interior_s_slots_are_its_captures_a_bit_one_a_text_flag_with_its_spelling() {
        let out = expand(&char_literal(r#"number = 0, capture = "byte", spelling = "b", word = 2, bit = 0"#)).expect("expands").replace(' ', "");
        assert!(out.contains(r#"slots:&[::sittir_core::arena::BodySlot::TextFlag{word:2u32,bit:0u8,spelling:"b"},::sittir_core::arena::BodySlot::Cell(0u8)],"#), "{out}");
        assert!(!out.contains("KindId::BLANK"), "{out}");
    }

    /// The derive refuses a capture kept as a bit that names no spelling, or
    /// a bit past its 32-bit word.
    #[test]
    fn a_capture_kept_as_a_bit_without_its_spelling_or_past_its_word_is_refused() {
        let unspelled = expand(&char_literal(r#"number = 0, capture = "byte", word = 2, bit = 0"#)).expect_err("refused").to_string();
        assert!(unspelled.contains("without its spelling"), "{unspelled}");
        let past = expand(&char_literal(r#"number = 0, capture = "byte", spelling = "b", word = 2, bit = 32"#)).expect_err("refused").to_string();
        assert!(past.contains("a `bit` below 32"), "{past}");
    }

    #[test]
    fn an_edge_part_under_an_arm_its_slot_s_kind_picks_carries_those_kinds() {
        let out = expand(&parse_quote! {
            #[node(kind = kind::REFERENCE, words = 3, order = [target], edges = ([guarded(target, kind::AMP, &[kind::NAME])], [slot(target, &[kind::BLOCK, kind::NAME])]), fields = ReferenceFields, view = ReferenceNodeRecord, prepare_fn = prepare_reference)]
            pub struct ReferenceNode {
                #[wire(key = "$_layout")]
                #[layout]
                pub layout: Option<Box<NodeLayout>>,
                #[height]
                height: u16,
                #[wire(key = "_target")]
                #[slot(number = 0, field = field::TARGET, word = 2)]
                pub target: SlotValue<TargetNode>,
            }
        })
        .expect("expands")
        .replace(' ', "");
        assert!(out.contains("edges:[&[::sittir_core::arena::EdgePart::GuardedByKind{slot:::sittir_core::arena::BodySlot::Cell(0u8),kinds:&[kind::NAME],token:kind::AMP}],&[::sittir_core::arena::EdgePart::SlotOfKind{slot:::sittir_core::arena::BodySlot::Cell(0u8),kinds:&[kind::BLOCK,kind::NAME]}]]"), "{out}");
    }

    #[test]
    fn a_struct_shown_as_a_display_claims_it_and_keeps_the_kind_its_cell_names() {
        let out = expand(&parse_quote! {
            #[node(kind = kind::FUNCTION_ITEM, displays = [kind::METHOD], words = 3, fields = FunctionItemFields, view = FunctionItemNodeRecord, prepare_fn = prepare_function_item)]
            pub struct FunctionItemNode {
                #[wire(key = "$type")]
                pub kind: KindId,
                #[wire(key = "$_layout")]
                #[layout]
                pub layout: Option<Box<NodeLayout>>,
                #[height]
                height: u16,
                #[wire(key = "_name")]
                #[slot(number = 0, field = field::NAME, word = 2)]
                pub name: SlotValue<NameNode>,
            }
        })
        .expect("expands");
        let claims = "(kind == kind::FUNCTION_ITEM || kind == kind::METHOD)";
        assert!(has(&out, &format!("fn claims(kind: ::sittir_core::types::KindId) -> bool {{ {claims} }}")));
        assert!(has(&out, &format!("{claims}.then_some({{ const UNRANKED: ::sittir_core::arena::RecordShape = ::sittir_core::arena::RecordShape {{ words: 3u32, cells:")));
        assert!(has(&out, "const RANKS: [u32; 3u32 as usize] = { let mut ranks = [0; 3u32 as usize]; UNRANKED.rank_words(&mut ranks); ranks }; ::sittir_core::arena::RecordShape { ranks: &RANKS, ..UNRANKED }"));
        assert!(has(&out, &format!("::sittir_core::arena::Cell::Child {{ kind, at, changed }} if {claims} =>")));
        assert!(has(&out, "__layout: layout, __words: words, __at: at, kind: kind,"));
        assert!(has(&out, "fn kind(&self) -> KindId { self.kind }"));
        assert!(has(&out, "self.__write_as(__sink, self.kind,"));
    }

    #[test]
    fn a_struct_s_record_width_is_refused_when_it_builds_past_the_words_a_node_name_gives_a_cell() {
        let out = expand(&parse_quote! {
            #[node(kind = kind::FUNCTION_ITEM, words = 33, fields = FunctionItemFields, view = FunctionItemNodeRecord, prepare_fn = prepare_function_item)]
            pub struct FunctionItemNode {
                #[wire(key = "$_layout")]
                #[layout]
                pub layout: Option<Box<NodeLayout>>,
                #[height]
                height: u16,
                #[wire(key = "_name")]
                #[slot(number = 0, field = field::NAME, word = 2)]
                pub name: SlotValue<NameNode>,
            }
        })
        .expect("expands");
        assert!(has(
            &out,
            r#"const _: () = ::sittir_core::types::NodeId::refuse_wider_record(33u32, "`FunctionItemNode`, of kind `FUNCTION_ITEM`, has a record of 33 words, header included, past `sittir_core::types::NodeId::SITE_WORDS`, the most words a record takes in arena storage, where a node's name gives a cell's word `NodeId::WORD_BITS` bits: give the kind fewer cells, or widen `NodeId::WORD_BITS`");"#
        ));
    }

    #[test]
    fn a_view_with_no_child_keeps_no_words() {
        let out = expand(&parse_quote! {
            #[node(kind = kind::DECIMAL, interior = "(?<whole>[0-9]+)(?<suffix>[a-z]+)?", words = 4, fields = DecimalFields, view = DecimalNodeRecord, prepare_fn = prepare_decimal)]
            pub struct DecimalNode {
                #[wire(key = "$_layout")]
                #[layout]
                pub layout: Option<Box<NodeLayout>>,
                #[wire(key = "_whole")]
                #[slot(number = 0, capture = "whole", word = 2)]
                pub whole: String,
                #[wire(key = "_suffix")]
                #[slot(number = 1, capture = "suffix", word = 3)]
                pub suffix: Option<String>,
                #[wire(key = "$verbatim")]
                #[verbatim]
                pub verbatim: Option<String>,
            }
        })
        .expect("expands");
        assert!(has(&out, r#"whole: if side.opaque_token { &[] } else { ctx.cell_text(ctx.slot_cell(words, at, ::sittir_core::arena::CellShape { word: 2u32, run: false, key: "_whole", listed: ::sittir_core::arena::CellShape::BARE.listed, field: ::core::option::Option::None })?)? },"#));
        assert!(has(&out, "verbatim: ::sittir_core::arena::opaque_text(ctx, &side)?,"));
        assert!(has(&out, "::sittir_core::arena::Cell::Absent => ::core::option::Option::None, cell => ::core::option::Option::Some(::sittir_core::utf8::Text::Bytes(ctx.cell_text(cell)?)),"));
        assert!(!has(&out, "__words: &'a [u32]"));
    }

    #[test]
    fn a_text_leaf_s_view_reads_a_parsed_or_a_built_leaf_through_its_text_ref() {
        let out = expand(&parse_quote! {
            #[node(kind = kind::IDENTIFIER, text, words = 2, fields = IdentifierFields, view = IdentifierNodeRecord, prepare_fn = prepare_identifier)]
            pub struct IdentifierNode {
                #[wire(key = "$_layout")]
                #[layout]
                pub layout: Option<Box<NodeLayout>>,
                #[wire(key = "$text")]
                #[text]
                pub text: String,
            }
        })
        .expect("expands");
        assert!(has(&out, "::sittir_core::arena::Cell::NamedLeaf { kind, text, id } if (kind == kind::IDENTIFIER) =>"));
        assert!(has(&out, "let place = ::sittir_core::arena::leaf_place(ctx, id, site)?;"));
        assert!(has(&out, "::sittir_core::arena::Cell::Leaf { kind, text, changed } if (kind == kind::IDENTIFIER) =>"));
        assert!(has(&out, "let place = ::sittir_core::arena::built_leaf_place(site)?;"));
        assert!(has(&out, "text: ctx.text(text)?,"));
        assert!(has(&out, "fn text(&self) -> ::sittir_core::utf8::Text<'_> { ::sittir_core::utf8::Text::Bytes(self.text) }"));
        assert!(!has(&out, "text_at_whole_breaks"));
    }

    #[test]
    fn a_leaf_that_swallows_a_carriage_return_is_read_at_whole_line_breaks_from_the_cell_of_a_built_record() {
        let out = expand(&parse_quote! {
            #[node(kind = kind::PREPROC_ARG, text, swallows_cr, words = 2, fields = PreprocArgFields, view = PreprocArgNodeRecord, prepare_fn = prepare_preproc_arg)]
            pub struct PreprocArgNode {
                #[wire(key = "$_layout")]
                #[layout]
                pub layout: Option<Box<NodeLayout>>,
                #[wire(key = "$text")]
                #[text]
                pub text: String,
            }
        })
        .expect("expands");
        assert!(has(&out, "changed), text: ctx.text_at_whole_breaks(text)?,"));
        assert!(has(&out, "::sittir_core::slot::ChangedEdges::default()), text: ctx.text(text)?,"));
    }

    #[test]
    fn a_choice_s_view_has_its_variants_and_reads_the_one_its_cell_names() {
        let out = expand(&parse_quote! {
            #[node(choice, view = PatternNodeRecord)]
            pub enum PatternNode {
                #[kind(kind::IDENTIFIER)]
                Identifier(IdentifierNode),
                #[kind(kind::TUPLE_PATTERN)]
                TuplePattern(Box<TuplePatternNode>),
                #[kind(kind::WILDCARD, kind::OTHER)]
                #[node(edged)]
                Wildcard(::sittir_core::options::Edges),
                #[kind(kind::SELF)]
                SelfArm,
                #[node(blank)]
                Blank,
                #[node(verbatim)]
                Verbatim(VerbatimNode),
            }
        })
        .expect("expands");
        assert!(has(&out, "pub enum PatternNodeRecord<'a> { Identifier(<IdentifierNode as ::sittir_core::arena::HasRecord>::Record<'a>), TuplePattern(<Box<TuplePatternNode> as ::sittir_core::arena::HasRecord>::Record<'a>), Wildcard(::sittir_core::options::Edges), SelfArm, Blank, Verbatim(<VerbatimNode as ::sittir_core::arena::HasRecord>::Record<'a>), }"));
        assert!(has(&out, "impl ::sittir_core::arena::HasRecord for PatternNode { type Record<'a> = PatternNodeRecord<'a>; }"));
        assert!(has(&out, "#[deny(unreachable_patterns)] fn shape(kind: ::sittir_core::types::KindId) -> ::core::option::Option<::sittir_core::arena::RecordShape> { match kind { kind::IDENTIFIER => <IdentifierNode as ::sittir_core::arena::RecordCells>::shape(kind), kind::TUPLE_PATTERN => <Box<TuplePatternNode> as ::sittir_core::arena::RecordCells>::shape(kind), _ => ::core::option::Option::None.or_else(|| <VerbatimNode as ::sittir_core::arena::RecordCells>::shape(kind)), } }"));
        assert!(has(&out, "if [kind::WILDCARD, kind::OTHER].contains(&kind) { return ::core::result::Result::Ok(Self::Wildcard(ctx.prepared().unit_edges(site))); }"));
        assert!(has(&out, "if [kind::SELF].contains(&kind) { return ::core::result::Result::Ok(Self::SelfArm); }"));
        assert!(has(&out, "if kind == ::sittir_core::types::KindId::BLANK { return ::core::result::Result::Ok(Self::Blank); }"));
        assert!(has(&out, "if <<Box<TuplePatternNode> as ::sittir_core::arena::HasRecord>::Record<'a> as ::sittir_core::arena::RecordView<'a, __T>>::claims(kind) { return <<Box<TuplePatternNode> as ::sittir_core::arena::HasRecord>::Record<'a> as ::sittir_core::arena::RecordView<'a, __T>>::from_cell(ctx, cell, site).map(Self::TuplePattern); }"));
    }

    #[test]
    fn a_kind_two_variants_claim_is_matched_by_both_so_the_compiler_refuses_the_second() {
        let out = expand(&parse_quote! {
            #[node(choice, view = PatternNodeRecord)]
            pub enum PatternNode {
                #[kind(kind::IDENTIFIER)]
                Identifier(IdentifierNode),
                #[kind(kind::IDENTIFIER, kind::TUPLE_PATTERN)]
                TuplePattern(TuplePatternNode),
            }
        })
        .expect("expands");
        assert!(has(&out, "#[deny(unreachable_patterns)] fn shape(kind: ::sittir_core::types::KindId)"));
        assert!(has(&out, "match kind { kind::IDENTIFIER => <IdentifierNode as ::sittir_core::arena::RecordCells>::shape(kind), kind::IDENTIFIER | kind::TUPLE_PATTERN => <TuplePatternNode as ::sittir_core::arena::RecordCells>::shape(kind),"));
    }

    #[test]
    fn a_choice_of_units_and_an_enum_kind_are_their_own_views() {
        let units = expand(&parse_quote! {
            #[node(choice)]
            pub enum SignNode {
                #[kind(kind::PLUS)]
                Plus,
                #[kind(kind::MINUS)]
                #[node(edged)]
                Minus(::sittir_core::options::Edges),
            }
        })
        .expect("expands");
        assert!(has(&units, "impl ::sittir_core::arena::HasRecord for SignNode { type Record<'a> = SignNode; }"));
        assert!(has(&units, "impl<'a, __T> ::sittir_core::arena::RecordView<'a, __T> for SignNode"));
        let members = expand(&parse_quote! {
            #[node(kind = kind::OPERATOR)]
            pub enum OperatorNode {
                #[kind(kind::PLUS)]
                Plus,
            }
        })
        .expect("expands");
        assert!(has(&members, "impl ::sittir_core::arena::HasRecord for OperatorNode { type Record<'a> = OperatorNode; }"));
        assert!(has(&members, "::sittir_core::arena::Cell::Unit { kind, .. } | ::sittir_core::arena::Cell::NamedUnit { kind, .. } => __member(kind, kind).ok_or("));
    }

    #[test]
    fn a_view_stamp_names_a_choice_with_a_payload_never_a_choice_of_units() {
        let unstamped = expand(&parse_quote! {
            #[node(choice)]
            pub enum PatternNode {
                #[kind(kind::IDENTIFIER)]
                Identifier(IdentifierNode),
            }
        })
        .expect("expands");
        assert!(!has(&unstamped, "HasRecord"));
        let stamped_units = refusal(&parse_quote! {
            #[node(choice, view = SignNodeRecord)]
            pub enum SignNode {
                #[kind(kind::PLUS)]
                Plus,
            }
        });
        assert!(stamped_units.contains("its own view"), "{stamped_units}");
    }

    #[test]
    fn a_struct_with_no_view_stamp_has_no_view_and_a_stamped_one_needs_its_record() {
        let unstamped = expand(&parse_quote! {
            #[node(kind = kind::PAIR, words = 3, fields = PairFields)]
            pub struct PairNode {
                #[wire(key = "$_layout")]
                #[layout]
                pub layout: Option<Box<NodeLayout>>,
                #[height]
                height: u16,
                #[wire(key = "_key")]
                #[slot(number = 0, field = field::KEY, word = 2)]
                pub key: SlotValue<KeyNode>,
            }
        })
        .expect("expands");
        assert!(!has(&unstamped, "HasRecord"));
        let unrecorded = refusal(&parse_quote! {
            #[node(kind = kind::PAIR, view = PairNodeRecord)]
            pub struct PairNode {
                #[wire(key = "$_layout")]
                #[layout]
                pub layout: Option<Box<NodeLayout>>,
            }
        });
        assert!(unrecorded.contains("has a record, a kind and a fields trait"), "{unrecorded}");
    }
}
