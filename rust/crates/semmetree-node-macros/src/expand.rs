//! The expansions. Each wraps its items in `const _: () = { … };` so the
//! helper items it defines never meet the node's own names.

use crate::attrs::{self, FlankAttrs, KindAttrs, Presence, SeparatorKindAttrs, SlotAttrs, SpaceAttrs};
use crate::codec;
use proc_macro2::TokenStream;
use quote::{format_ident, quote};
use syn::{Data, DataEnum, DataStruct, DeriveInput, Fields, GenericArgument, Ident, LitStr, Path, PathArguments, Type};

pub fn derive(input: &DeriveInput) -> syn::Result<TokenStream> {
    let attrs = attrs::kind_attrs(&input.attrs)?;
    match &input.data {
        Data::Struct(data) => structure(&input.ident, &attrs, data),
        Data::Enum(data) if attrs.choice => choice(&input.ident, &attrs, data),
        Data::Enum(data) => members(&input.ident, &attrs, data),
        Data::Union(_) => Err(syn::Error::new_spanned(&input.ident, "a node is a struct or an enum")),
    }
}

fn choice(ident: &Ident, attrs: &KindAttrs, data: &DataEnum) -> syn::Result<TokenStream> {
    if data.variants.len() > usize::from(u16::MAX) {
        return Err(syn::Error::new_spanned(ident, "a choice indexes its variants by u16: at most 65535"));
    }
    let mut by_display = Vec::new();
    let mut by_grammar = Vec::new();
    let mut displayed = Vec::new();
    let mut scalars = Vec::new();
    let mut read_table: Vec<TokenStream> = vec![quote!(__unadmitted); data.variants.len()];
    let mut boxed_table: Vec<TokenStream> = vec![quote!(__unadmitted); data.variants.len()];
    let mut routes_table: Vec<TokenStream> = vec![quote!(__no_routes); data.variants.len()];
    let mut routers_table: Vec<TokenStream> = vec![quote!(__no_router); data.variants.len()];
    let mut units_table: Vec<TokenStream> = vec![quote!(__no_unit); data.variants.len()];
    let mut delimiters_table: Vec<TokenStream> = vec![quote!(__no_delimiter); data.variants.len()];
    let mut variant_fns = Vec::new();
    let mut blank = None;
    let mut wire: Vec<codec::WireVariant<'_>> = Vec::new();
    let mut builds = Vec::new();
    let mut all_units = true;
    if u16::try_from(data.variants.len()).is_err() {
        return Err(syn::Error::new_spanned(&data.variants, "a choice indexes its variants by u16: at most 65535"));
    }
    for (index, (at, variant)) in (0..=u16::MAX).zip(data.variants.iter().enumerate()) {
        let name = &variant.ident;
        let form = attrs::kind_attrs(&variant.attrs)?;
        let payload = match &variant.fields {
            Fields::Unnamed(fields) if fields.unnamed.len() == 1 && !form.edged => Some(&fields.unnamed[0].ty),
            Fields::Unnamed(fields) if fields.unnamed.len() == 1 => None,
            _ if form.edged => return Err(syn::Error::new_spanned(variant, "an edged variant holds its edges")),
            _ => None,
        };
        let unit = |owner: TokenStream| if form.edged { quote!(#owner::#name(::core::default::Default::default())) } else { quote!(#owner::#name) };
        let unread = |payload| codec::WireVariant {
            name,
            payload,
            index: None,
            first: None,
            claims: Vec::new(),
            decodes: Vec::new(),
            blank: false,
            verbatim: false,
            error: false,
            text: None,
            edged: form.edged,
        };
        if form.blank {
            if !matches!(variant.fields, Fields::Unit) {
                return Err(syn::Error::new_spanned(variant, "a blank variant is a unit"));
            }
            blank = Some(quote! {
                fn blank() -> ::core::option::Option<Self> {
                    ::core::option::Option::Some(Self::#name)
                }
            });
            builds.push(quote!(if id == ::semmetree_core::types::KindId::BLANK { return ::core::option::Option::Some(Self::#name); }));
            wire.push(codec::WireVariant { blank: true, ..unread(None) });
            continue;
        }
        all_units &= payload.is_none() && !form.verbatim && !form.error && form.text.is_none();
        if form.verbatim || form.error {
            wire.push(codec::WireVariant { verbatim: form.verbatim, error: form.error, ..unread(payload) });
            continue;
        }
        if form.text.is_some() {
            let kinds = attrs::variant_kinds(&variant.attrs)?
                .ok_or_else(|| syn::Error::new_spanned(variant, "a text variant names the kinds whose text it takes: `#[kind(…)]`"))?;
            wire.push(codec::WireVariant { text: Some(kinds.kinds), ..unread(payload) });
            continue;
        }
        let Some(kinds) = attrs::variant_kinds(&variant.attrs)? else {
            wire.push(unread(payload));
            continue;
        };
        let claims: Vec<Path> = kinds.kinds.iter().chain(&kinds.shown).cloned().collect();
        if payload.is_none() {
            let built = unit(quote!(Self));
            builds.push(quote!(if [#(#claims),*].contains(&id) { return ::core::option::Option::Some(#built); }));
        }
        let i = index;
        if let Some(folded) = kinds.folded.first() {
            return Err(syn::Error::new_spanned(folded, "a choice reads a token the parser folds by its stamp: `folded` is an enum kind's"));
        }
        let first = kinds.kinds.first().or(kinds.shown.first()).cloned();
        wire.push(codec::WireVariant {
            index: Some(i),
            first: first.clone(),
            claims,
            decodes: kinds.decodes.clone(),
            ..unread(payload)
        });
        let ids = &kinds.kinds;
        let shown = &kinds.shown;
        displayed.extend(shown.iter().cloned());
        if kinds.display {
            displayed.extend(ids.iter().cloned());
        }
        if !shown.is_empty() {
            by_display.push(quote!(if [#(#shown),*].contains(&kind) { return ::core::option::Option::Some(#i); }));
        }
        if !ids.is_empty() && kinds.display {
            by_display.push(quote!(if [#(#ids),*].contains(&kind) { return ::core::option::Option::Some(#i); }));
        } else if !ids.is_empty() {
            by_grammar.push(quote!(if [#(#ids),*].contains(&kind) { return ::core::option::Option::Some(#i); }));
        }
        match &variant.fields {
            fields if form.edged || matches!(fields, Fields::Unit) => {
                let unit = unit(quote!(#ident));
                scalars.push(quote!(::core::option::Option::Some(#i) => true,));
                let (read_fn, boxed_fn) = (format_ident!("__read_{}", i), format_ident!("__read_boxed_{}", i));
                variant_fns.push(quote! {
                    #[inline(never)]
                    fn #read_fn(
                        _cursor: &mut ::semmetree_core::tree_sitter::TreeCursor<'_>,
                        _ctx: &mut __rt::ReadCtx<'_>,
                        _depth: __rt::Depth,
                    ) -> ::core::result::Result<#ident, __rt::ReadError> {
                        ::core::result::Result::Ok(#unit)
                    }
                    #[inline(never)]
                    fn #boxed_fn(
                        _cursor: &mut ::semmetree_core::tree_sitter::TreeCursor<'_>,
                        _ctx: &mut __rt::ReadCtx<'_>,
                        _depth: __rt::Depth,
                    ) -> ::core::result::Result<::std::boxed::Box<#ident>, __rt::ReadError> {
                        ::core::result::Result::Ok(::std::boxed::Box::new(#unit))
                    }
                });
                read_table[at] = quote!(#read_fn);
                boxed_table[at] = quote!(#boxed_fn);
                if let Some(first) = &first {
                    let unit_fn = format_ident!("__unit_{}", i);
                    variant_fns.push(quote! {
                        fn #unit_fn(_nodes: &mut dyn __rt::Nodes<'_>, _at: &__rt::Kid) -> ::core::option::Option<__Kind> {
                            ::core::option::Option::Some(#first)
                        }
                    });
                    units_table[at] = quote!(#unit_fn);
                }
            }
            Fields::Unnamed(payload) if payload.unnamed.len() == 1 => {
                let ty = &payload.unnamed[0].ty;
                scalars.push(quote!(::core::option::Option::Some(#i) => <#ty as __rt::ReadNode>::scalar(grammar, display),));
                let (read_fn, boxed_fn, box_fn) = (format_ident!("__read_{}", i), format_ident!("__read_boxed_{}", i), format_ident!("__box_{}", i));
                variant_fns.push(quote! {
                    #[inline(never)]
                    fn #read_fn(
                        cursor: &mut ::semmetree_core::tree_sitter::TreeCursor<'_>,
                        ctx: &mut __rt::ReadCtx<'_>,
                        depth: __rt::Depth,
                    ) -> ::core::result::Result<#ident, __rt::ReadError> {
                        ::core::result::Result::Ok(#ident::#name(<#ty as __rt::ReadNode>::read(cursor, ctx, depth)?))
                    }
                    #[inline(never)]
                    fn #boxed_fn(
                        cursor: &mut ::semmetree_core::tree_sitter::TreeCursor<'_>,
                        ctx: &mut __rt::ReadCtx<'_>,
                        depth: __rt::Depth,
                    ) -> ::core::result::Result<::std::boxed::Box<#ident>, __rt::ReadError> {
                        let payload = <#ty as __rt::ReadNode>::read(cursor, ctx, depth)?;
                        ::core::result::Result::Ok(#box_fn(payload))
                    }
                    #[inline(never)]
                    fn #box_fn(payload: #ty) -> ::std::boxed::Box<#ident> {
                        ::std::boxed::Box::new(#ident::#name(payload))
                    }
                });
                read_table[at] = quote!(#read_fn);
                boxed_table[at] = quote!(#boxed_fn);
                routes_table[at] = quote!(<#ty as __rt::ReadNode>::routes);
                routers_table[at] = quote!(<#ty as __rt::ReadNode>::router);
                units_table[at] = quote!(<#ty as __rt::ReadNode>::unit_id);
                delimiters_table[at] = quote!(<#ty as __rt::ReadNode>::delimiter);
            }
            _ => return Err(syn::Error::new_spanned(variant, "a choice's variant is a unit or holds one node")),
        }
    }
    let codec = codec::choice(ident, &wire)?;
    let writer = crate::write::choice(ident, &wire)?;
    let hydrate = crate::hydrate::choice(ident, &wire, attrs.codec_only);
    let view = crate::views::choice(ident, attrs, &wire)?;
    let prepare_record = crate::prepare_record::choice(ident, attrs, &wire);
    let from_kind_id = all_units.then(|| {
        quote! {
            impl ::semmetree_core::prepare::FromKindId for #ident {
                fn from_kind_id(id: ::semmetree_core::types::KindId) -> ::core::option::Option<Self> {
                    #(#builds)*
                    ::core::option::Option::None
                }
            }
        }
    });
    let own_stamp = if displayed.is_empty() {
        quote! {
            #[allow(dead_code)]
            fn __stamp(grammar: ::semmetree_core::types::KindId, display: ::semmetree_core::types::KindId) -> ::semmetree_core::types::KindId {
                let _ = display;
                grammar
            }
        }
    } else {
        quote! {
            #[allow(dead_code, unreachable_patterns)]
            fn __stamp(grammar: ::semmetree_core::types::KindId, display: ::semmetree_core::types::KindId) -> ::semmetree_core::types::KindId {
                match display {
                    #(#displayed)|* if display != grammar => display,
                    _ => grammar,
                }
            }
        }
    };
    let stamp = attrs.stamp.as_ref().map_or_else(|| quote!(__stamp), |path| quote!(#path));
    if attrs.codec_only {
        return Ok(quote! {
            const _: () = {
                use ::semmetree_core::types::KindId as __Kind;
                #[allow(dead_code)]
                fn __variant_of_kind(kind: __Kind) -> ::core::option::Option<u16> {
                    #(#by_display)*
                    #(#by_grammar)*
                    ::core::option::Option::None
                }
                #[allow(dead_code)]
                fn __variant(grammar: __Kind, display: __Kind) -> ::core::option::Option<u16> {
                    __variant_of_kind(#stamp(grammar, display))
                }
                #own_stamp
                #codec
                #writer
                #hydrate
            };
            #view
            #prepare_record
            #from_kind_id
        });
    }
    Ok(quote! {
        const _: () = {
            use ::semmetree_core::read as __rt;
            use ::semmetree_core::types::KindId as __Kind;
            type __Read<T> = fn(&mut ::semmetree_core::tree_sitter::TreeCursor<'_>, &mut __rt::ReadCtx<'_>, __rt::Depth) -> ::core::result::Result<T, __rt::ReadError>;
            fn __unadmitted<T>(
                cursor: &mut ::semmetree_core::tree_sitter::TreeCursor<'_>,
                _ctx: &mut __rt::ReadCtx<'_>,
                _depth: __rt::Depth,
            ) -> ::core::result::Result<T, __rt::ReadError> {
                ::core::result::Result::Err(__rt::ReadError::Unadmitted { kind: ::semmetree_core::read::grammar_id(&cursor.node()), index: __rt::index_of(cursor) })
            }
            fn __no_routes(_nodes: &mut dyn __rt::Nodes<'_>, _at: &__rt::Kid) -> ::core::option::Option<__rt::Routed> {
                ::core::option::Option::None
            }
            fn __no_router(_grammar: __Kind, _display: __Kind) -> ::core::option::Option<__rt::Router> {
                ::core::option::Option::None
            }
            fn __no_unit(_nodes: &mut dyn __rt::Nodes<'_>, _at: &__rt::Kid) -> ::core::option::Option<__Kind> {
                ::core::option::Option::None
            }
            fn __no_delimiter(_nodes: &mut dyn __rt::Nodes<'_>, _at: &__rt::Kid) -> ::core::option::Option<::semmetree_core::types::Delimiter> {
                ::core::option::Option::None
            }
            #(#variant_fns)*
            const __READS: &[__Read<#ident>] = &[#(#read_table),*];
            const __ROUTES: &[fn(&mut dyn __rt::Nodes<'_>, &__rt::Kid) -> ::core::option::Option<__rt::Routed>] = &[#(#routes_table),*];
            const __ROUTERS: &[fn(__Kind, __Kind) -> ::core::option::Option<__rt::Router>] = &[#(#routers_table),*];
            const __UNITS: &[__rt::UnitId] = &[#(#units_table),*];
            const __DELIMITERS: &[fn(&mut dyn __rt::Nodes<'_>, &__rt::Kid) -> ::core::option::Option<::semmetree_core::types::Delimiter>] = &[#(#delimiters_table),*];
            const __READS_BOXED: &[__Read<::std::boxed::Box<#ident>>] = &[#(#boxed_table),*];
            #own_stamp
            #[allow(dead_code)]
            fn __variant_of_kind(kind: __Kind) -> ::core::option::Option<u16> {
                #(#by_display)*
                #(#by_grammar)*
                ::core::option::Option::None
            }
            fn __variant(grammar: __Kind, display: __Kind) -> ::core::option::Option<u16> {
                __variant_of_kind(#stamp(grammar, display))
            }
            impl __rt::ReadNode for #ident {
                fn admits(grammar: __Kind, display: __Kind) -> bool {
                    __variant(grammar, display).is_some()
                }
                fn takes_tagged(grammar: __Kind, display: __Kind, _named: bool) -> bool {
                    __variant(grammar, display).is_some()
                }
                fn decided_kind(grammar: __Kind, display: __Kind) -> __Kind {
                    #stamp(grammar, display)
                }
                fn scalar(grammar: __Kind, display: __Kind) -> bool {
                    match __variant(grammar, display) {
                        #(#scalars)*
                        _ => false,
                    }
                }
                #blank
                #[allow(unused_variables)]
                fn read(
                    cursor: &mut ::semmetree_core::tree_sitter::TreeCursor<'_>,
                    ctx: &mut __rt::ReadCtx<'_>,
                    depth: __rt::Depth,
                ) -> ::core::result::Result<Self, __rt::ReadError> {
                    let node = cursor.node();
                    let (grammar, display) = (::semmetree_core::read::grammar_id(&node), __rt::display_id(&node));
                    match __variant(grammar, display) {
                        ::core::option::Option::Some(i) => __READS[i as usize](cursor, ctx, depth),
                        ::core::option::Option::None => ::core::result::Result::Err(__rt::ReadError::Unadmitted { kind: grammar, index: __rt::index_of(cursor) }),
                    }
                }
                #[allow(unused_variables)]
                fn read_boxed(
                    cursor: &mut ::semmetree_core::tree_sitter::TreeCursor<'_>,
                    ctx: &mut __rt::ReadCtx<'_>,
                    depth: __rt::Depth,
                ) -> ::core::result::Result<::std::boxed::Box<Self>, __rt::ReadError> {
                    let node = cursor.node();
                    let (grammar, display) = (::semmetree_core::read::grammar_id(&node), __rt::display_id(&node));
                    match __variant(grammar, display) {
                        ::core::option::Option::Some(i) => __READS_BOXED[i as usize](cursor, ctx, depth),
                        ::core::option::Option::None => ::core::result::Result::Err(__rt::ReadError::Unadmitted { kind: grammar, index: __rt::index_of(cursor) }),
                    }
                }
                fn routes(nodes: &mut dyn __rt::Nodes<'_>, at: &__rt::Kid) -> ::core::option::Option<__rt::Routed> {
                    __variant(at.grammar, at.display).and_then(|i| __ROUTES[i as usize](nodes, at))
                }
                fn router(grammar: __Kind, display: __Kind) -> ::core::option::Option<__rt::Router> {
                    __variant(grammar, display).and_then(|i| __ROUTERS[i as usize](grammar, display))
                }
                fn unit_id(nodes: &mut dyn __rt::Nodes<'_>, at: &__rt::Kid) -> ::core::option::Option<__Kind> {
                    __variant(at.grammar, at.display).and_then(|i| __UNITS[i as usize](nodes, at))
                }
                fn delimiter(nodes: &mut dyn __rt::Nodes<'_>, at: &__rt::Kid) -> ::core::option::Option<::semmetree_core::types::Delimiter> {
                    __variant(at.grammar, at.display).and_then(|i| __DELIMITERS[i as usize](nodes, at))
                }
            }
            #codec
            #writer
            #hydrate
        };
        #view
        #prepare_record
        #from_kind_id
    })
}

fn members(ident: &Ident, attrs: &KindAttrs, data: &DataEnum) -> syn::Result<TokenStream> {
    let kind = attrs
        .kind
        .as_ref()
        .ok_or_else(|| syn::Error::new_spanned(ident, "an enum kind names its kind: `#[node(kind = …)]`"))?;
    let mut by_kind = Vec::new();
    let mut firsts: Vec<(&Ident, Path)> = Vec::new();
    for variant in &data.variants {
        if !matches!(variant.fields, Fields::Unit) {
            return Err(syn::Error::new_spanned(variant, "an enum kind's members are units"));
        }
        let kinds = attrs::variant_kinds(&variant.attrs)?
            .ok_or_else(|| syn::Error::new_spanned(variant, "an enum kind's member names its token: `#[kind(…)]`"))?;
        let (name, ids, shown, folded) = (&variant.ident, &kinds.kinds, &kinds.shown, &kinds.folded);
        let first = ids.first().or(shown.first()).or(folded.first()).cloned().expect("`kind` names at least one kind");
        firsts.push((name, first));
        by_kind.push(quote!(if [#(#ids),*].contains(&grammar) || [#(#folded),*].contains(&grammar) || [#(#shown),*].contains(&display) { return ::core::option::Option::Some(#ident::#name); }));
    }
    let spelled = attrs.spelled.then(|| quote!(.or_else(|| __rt::spelled_id(&nodes.kids(at.index)).and_then(|id| __member(id, id)))));
    let ids = firsts.iter().map(|(name, first)| quote!(#ident::#name => #first,));
    let codec = codec::members(ident);
    let writer = crate::write::members(ident);
    let hydrate = crate::hydrate::members(ident);
    let view = crate::views::members(ident, kind);
    let prepare_record = crate::prepare_record::members(ident);
    Ok(quote! {
        const _: () = {
            use ::semmetree_core::read as __rt;
            use ::semmetree_core::types::KindId as __Kind;
            fn __member(grammar: __Kind, display: __Kind) -> ::core::option::Option<#ident> {
                #(#by_kind)*
                ::core::option::Option::None
            }
            #[allow(unused_variables)]
            fn __resolve(nodes: &mut dyn __rt::Nodes<'_>, at: &__rt::Kid) -> ::core::option::Option<#ident> {
                __member(at.grammar, at.display)#spelled
            }
            fn __id(member: &#ident) -> __Kind {
                match member {
                    #(#ids)*
                }
            }
            impl __rt::ReadNode for #ident {
                fn admits(grammar: __Kind, display: __Kind) -> bool {
                    grammar == #kind || __member(grammar, display).is_some()
                }
                fn takes_tagged(grammar: __Kind, display: __Kind, _named: bool) -> bool {
                    <Self as __rt::ReadNode>::admits(grammar, display)
                }
                fn scalar(grammar: __Kind, display: __Kind) -> bool {
                    <Self as __rt::ReadNode>::admits(grammar, display)
                }
                fn read(
                    cursor: &mut ::semmetree_core::tree_sitter::TreeCursor<'_>,
                    ctx: &mut __rt::ReadCtx<'_>,
                    _depth: __rt::Depth,
                ) -> ::core::result::Result<Self, __rt::ReadError> {
                    let mut nodes = __rt::LentCursor::new(cursor, ctx.source.as_bytes());
                    let at = nodes.here();
                    __resolve(&mut nodes, &at).ok_or(__rt::ReadError::Unspelled { kind: at.grammar, index: at.index })
                }
                fn unit_id(nodes: &mut dyn __rt::Nodes<'_>, at: &__rt::Kid) -> ::core::option::Option<__Kind> {
                    __resolve(nodes, at).map(|member| __id(&member))
                }
            }
            #codec
            #writer
            #hydrate
            #view
            #prepare_record
        };
    })
}

/// What a field of a node struct is, by the one stamp codegen puts on it.
pub(crate) enum Role {
    /// `#[layout]`: the node's layout.
    Layout,
    /// `#[text]`: a text leaf's text.
    Text,
    /// `#[verbatim]`: a token interior's text where its interior does not
    /// read it. It is no slot of its node, and a record has no cell for it.
    Verbatim,
    /// `#[wire(key = "$type")]`: the id the node is shown as, its kind or
    /// one of the displays its struct declares.
    Kind,
    Slot(SlotAttrs),
    /// `#[flank(…)]`: a list's delimiters.
    Flank(FlankAttrs),
    /// `#[separator_kind(…)]`: a list's chosen separator.
    SeparatorKind(SeparatorKindAttrs),
    /// `#[space(…)]`: a list slot's separator spacing.
    Space(SpaceAttrs),
}

pub(crate) struct Field<'a> {
    pub(crate) ident: &'a Ident,
    pub(crate) ty: &'a Type,
    pub(crate) role: Role,
    pub(crate) key: Option<LitStr>,
}

/// A field's role, from the one stamp it carries.
fn role_of(field: &syn::Field, ident: &Ident, key: Option<&LitStr>) -> syn::Result<Role> {
    let mut roles = Vec::new();
    if key.is_some_and(crate::codec::is_kind_key) {
        roles.push(Role::Kind);
    }
    if let Some(slot) = attrs::slot_attrs(&field.attrs)? {
        roles.push(Role::Slot(slot));
    }
    if let Some(flank) = attrs::flank_attrs(&field.attrs)? {
        roles.push(Role::Flank(flank));
    }
    if let Some(separator) = attrs::separator_kind_attrs(&field.attrs)? {
        roles.push(Role::SeparatorKind(separator));
    }
    if let Some(space) = attrs::space_attrs(&field.attrs)? {
        roles.push(Role::Space(space));
    }
    if attrs::marker(&field.attrs, "layout")? {
        roles.push(Role::Layout);
    }
    if attrs::marker(&field.attrs, "text")? {
        roles.push(Role::Text);
    }
    if attrs::marker(&field.attrs, "verbatim")? {
        roles.push(Role::Verbatim);
    }
    let role = roles.pop().ok_or_else(|| {
        syn::Error::new_spanned(ident, format!("`{ident}` has no stamp naming its role: `#[layout]`, `#[text]`, `#[verbatim]`, `#[slot]`, `#[flank]`, `#[separator_kind]`, `#[space]` or the `$type` wire key"))
    })?;
    if !roles.is_empty() {
        return Err(syn::Error::new_spanned(ident, format!("`{ident}` has more than one role stamp")));
    }
    Ok(role)
}

/// A struct's fields by role, and its `#[height]` field apart: the height is
/// stamped where the node is built and read by the codec, and no other part
/// of the node sees it.
fn fields_of<'a>(owner: &Ident, data: &'a DataStruct) -> syn::Result<(Vec<Field<'a>>, Option<&'a Ident>)> {
    let Fields::Named(named) = &data.fields else {
        return Err(syn::Error::new_spanned(owner, "a node struct has named fields"));
    };
    let mut fields = Vec::new();
    let mut height = None;
    for field in &named.named {
        let ident = field.ident.as_ref().expect("a named field");
        if attrs::marker(&field.attrs, "height")? {
            if field.attrs.len() != 1 || last_segment(&field.ty).as_deref() != Some("u16") {
                return Err(syn::Error::new_spanned(ident, "a `#[height]` field is a `u16` with no other stamp"));
            }
            if height.replace(ident).is_some() {
                return Err(syn::Error::new_spanned(ident, "a node keeps one height"));
            }
            continue;
        }
        let key = attrs::wire_key(&field.attrs)?;
        fields.push(Field { ident, ty: &field.ty, role: role_of(field, ident, key.as_ref())?, key });
    }
    Ok((fields, height))
}

/// `Self` built from `inits`, with its height stamped when it keeps one.
fn built(inits: &TokenStream, height: Option<&Ident>) -> TokenStream {
    if let Some(height) = height {
        quote!(Self { #inits #height: 0 }.__stamped())
    } else {
        quote!(Self { #inits })
    }
}

pub(crate) fn last_segment(ty: &Type) -> Option<String> {
    match ty {
        Type::Path(path) => path.path.segments.last().map(|segment| segment.ident.to_string()),
        _ => None,
    }
}

/// The first type argument of `wrapper<…>`, when `ty` is one.
pub(crate) fn inner_of<'t>(ty: &'t Type, wrapper: &str) -> Option<&'t Type> {
    let Type::Path(path) = ty else { return None };
    let segment = path.path.segments.last()?;
    if segment.ident != wrapper {
        return None;
    }
    let PathArguments::AngleBracketed(args) = &segment.arguments else { return None };
    args.args.iter().find_map(|arg| match arg {
        GenericArgument::Type(ty) => Some(ty),
        _ => None,
    })
}

pub(crate) fn is_text(ty: &Type) -> bool {
    last_segment(ty).as_deref() == Some("String") || inner_of(ty, "Option").and_then(last_segment).as_deref() == Some("String")
}

struct Body {
    items: TokenStream,
    read: TokenStream,
    routes: TokenStream,
}

fn structure(ident: &Ident, attrs: &KindAttrs, data: &DataStruct) -> syn::Result<TokenStream> {
    let kind = attrs
        .kind
        .as_ref()
        .ok_or_else(|| syn::Error::new_spanned(ident, "`#[node(kind = …)]` names the struct's kind"))?;
    let (fields, height) = fields_of(ident, data)?;
    let stamped: Vec<_> = fields
        .iter()
        .filter_map(|field| match &field.role {
            Role::Slot(slot) => Some((field.ident, field.ty, &slot.cell)),
            _ => None,
        })
        .collect();
    let record = crate::record::checks(ident, attrs.words, &stamped)?;
    let fields_trait = match &attrs.fields {
        Some(name) => crate::fields::fields_trait(ident, name, &fields)?,
        None => TokenStream::new(),
    };
    let trivia = attrs.view.as_ref().map(|_| crate::views::record_trivia(ident, &fields)).transpose()?;
    let prepare_trait = match &attrs.prepare {
        Some(name) => {
            let order: Vec<_> = crate::views::body_order(ident, attrs, &fields)?.iter().filter_map(|field| field.key.as_ref()).collect();
            crate::prepare::prepare_trait(ident, name, &fields, &order, trivia.as_ref())?
        }
        None => TokenStream::new(),
    };
    let kind_field = fields.iter().find(|field| matches!(field.role, Role::Kind));
    match (kind_field, attrs.displays.is_empty()) {
        (Some(field), true) => return Err(syn::Error::new_spanned(field.ident, "a `$type` field holds a display id: declare them with `#[node(displays = […])]`")),
        (None, false) => return Err(syn::Error::new_spanned(ident, "a struct with `displays` holds the id it shows in a `#[wire(key = \"$type\")]` field")),
        _ => {}
    }
    let displays = attrs.displays.iter().chain(&attrs.shown_as);
    let admits = match (&attrs.stamp, attrs.display) {
        (Some(stamp), true) => quote!(display == #kind && #stamp(grammar, display) == #kind),
        (Some(stamp), false) if attrs.displays.is_empty() && attrs.shown_as.is_empty() => quote!(#stamp(grammar, display) == #kind),
        (Some(stamp), false) => quote!({
            let __stamped = #stamp(grammar, display);
            __stamped == #kind || __DISPLAYS.contains(&__stamped)
        }),
        (None, true) => quote!(display == #kind),
        (None, false) => quote!(grammar == #kind),
    };
    let layout: Vec<&Path> = attrs.layout.iter().flatten().collect();
    let Body { items, read, routes } = if let Some(fixed) = &attrs.text {
        text_body(ident, &fields, fixed.as_ref())?
    } else if let Some(pattern) = &attrs.interior {
        interior_body(ident, &fields, pattern, attrs.affixes.as_ref().map(|affixes| (affixes, attrs.scanned)), height)?
    } else if attrs.content.is_some() {
        envelope_body(ident, attrs, &fields, height)?
    } else {
        routed_body(attrs, &fields, height)?
    };
    let separator_kind_of = fields.iter().find_map(|field| match &field.role {
        Role::SeparatorKind(separator) => Some(separator),
        _ => None,
    }).map(|separator| {
        let groups = separator.candidates.iter().map(|group| quote!(&[#(#group),*]));
        quote! {
            impl #ident {
                /// The separator kind a list stores for a separator token of
                /// grammar id `grammar`: the kind of the candidate group the
                /// token is one of.
                pub fn separator_kind_of(grammar: __Kind) -> ::core::option::Option<__Kind> {
                    let groups: &[&[__Kind]] = &[#(#groups),*];
                    groups.iter().find(|group| group.contains(&grammar)).and_then(|group| group.first()).copied()
                }
            }
        }
    });
    let wire = fields
        .iter()
        .map(|field| match &field.key {
            Some(key) => Ok(codec::WireField {
                ident: field.ident,
                ty: field.ty,
                key,
                slot: matches!(field.role, Role::Slot(_)),
                count: match &field.role {
                    Role::Slot(slot) if slot.cell.count => Some(slot.cell.least),
                    _ => None,
                },
            }),
            None => Err(syn::Error::new_spanned(field.ident, "a node field crosses the wire under a key: `#[wire(key = \"…\")]`")),
        })
        .collect::<syn::Result<Vec<_>>>()?;
    let codec = match &attrs.text {
        Some(fixed) => codec::text_leaf(ident, &wire, fixed.as_ref(), attrs.kind.as_ref(), height)?,
        None => codec::structure(ident, &wire, height)?,
    };
    let writer = crate::write::structure(ident, attrs, &fields)?;
    let hydrate = crate::hydrate::structure(ident, attrs, &fields)?;
    let view = crate::views::structure(ident, attrs, &fields)?;
    let stored_kind = if !attrs.displays.is_empty() || !attrs.shown_as.is_empty() {
        quote! {
            let __shown = __rt::display_id(node);
            if __DISPLAYS.contains(&__shown) { __shown } else { __KIND }
        }
    } else {
        quote!(__KIND)
    };
    let prepare_record = match &trivia {
        Some(trivia) => crate::prepare_record::structure(ident, attrs, &fields, trivia)?,
        None => TokenStream::new(),
    };
    Ok(quote! {
        const _: () = {
            use ::semmetree_core::read as __rt;
            use ::semmetree_core::types::KindId as __Kind;
            #[allow(dead_code)]
            const __KIND: __Kind = #kind;
            #[allow(dead_code)]
            const __DISPLAYS: &[__Kind] = &[#(#displays),*];
            #[allow(dead_code)]
            const __LAYOUT: &[__Kind] = &[#(#layout),*];
            #[allow(dead_code, unused_variables)]
            fn __stored_kind(node: &::semmetree_core::tree_sitter::Node<'_>) -> __Kind {
                #stored_kind
            }
            #items
            impl __rt::ReadNode for #ident {
                fn admits(grammar: __Kind, display: __Kind) -> bool {
                    #admits
                }
                fn takes_tagged(grammar: __Kind, display: __Kind, named: bool) -> bool {
                    named || <Self as __rt::ReadNode>::admits(grammar, display)
                }
                #[allow(unused_mut, unused_variables)]
                fn read(
                    cursor: &mut ::semmetree_core::tree_sitter::TreeCursor<'_>,
                    ctx: &mut __rt::ReadCtx<'_>,
                    depth: __rt::Depth,
                ) -> ::core::result::Result<Self, __rt::ReadError> {
                    let __node = cursor.node();
                    if !<Self as __rt::ReadNode>::admits(::semmetree_core::read::grammar_id(&__node), __rt::display_id(&__node)) {
                        return ::core::result::Result::Err(__rt::ReadError::Unadmitted { kind: ::semmetree_core::read::grammar_id(&__node), index: __rt::index_of(cursor) });
                    }
                    #read
                }
                #routes
            }
            #separator_kind_of
            #codec
            #writer
            #hydrate
        };
        #record
        #fields_trait
        #view
        #prepare_trait
        #prepare_record
    })
}

/// The survey and routes every node's own pass starts with.
fn pass(min_depth: u32) -> TokenStream {
    quote! {
        let depth = if ctx.starts() { depth.at_least(#min_depth) } else { depth };
        let index = __rt::index_of(cursor);
        let __at = ctx.at_of(cursor);
        let children = __rt::survey(cursor);
        let routes = children
            .iter()
            .map(__route)
            .collect::<::core::result::Result<::std::vec::Vec<__rt::Route>, __rt::ReadError>>()?;
    }
}

/// A router that sends trivia to trivia and skips every other child: a node
/// whose children are its spelling.
fn spelling_router() -> TokenStream {
    quote! {
        fn __route(child: &__rt::Kid) -> ::core::result::Result<__rt::Route, __rt::ReadError> {
            ::core::result::Result::Ok(if child.entry() { __rt::Route::Trivia } else { __rt::Route::Layout })
        }
    }
}

/// The fields every mode fills the same way: the layout as the context seats
/// the node's sides (`ReadCtx::layout`), and a spacing setting or a text
/// from its `Default`. A text leaf's mode fills its text itself (`skip`).
fn common_inits(fields: &[Field<'_>], skip: Option<&Ident>, units: bool) -> Vec<TokenStream> {
    fields
        .iter()
        .filter(|field| Some(field.ident) != skip)
        .filter_map(|field| {
            let name = field.ident;
            match field.role {
                Role::Layout if units => Some(quote!(#name: Some(ctx.layout_with_units(index, __at, false, __units, __flags)),)),
                Role::Layout => Some(quote!(#name: Some(ctx.layout(index, __at, false)),)),
                Role::Space(_) | Role::Text => Some(quote!(#name: ::core::default::Default::default(),)),
                Role::Kind => Some(quote!(#name: __stored_kind(&__node),)),
                _ => None,
            }
        })
        .collect()
}

fn text_body(ident: &Ident, fields: &[Field<'_>], fixed: Option<&LitStr>) -> syn::Result<Body> {
    let text = fields
        .iter()
        .find(|f| matches!(f.role, Role::Text))
        .map(|f| f.ident)
        .ok_or_else(|| syn::Error::new_spanned(ident, "a text leaf has a `#[text]` field"))?;
    let fixed = fixed.map_or_else(|| quote!(""), |text| quote!(#text));
    let inits = common_inits(fields, Some(text), false);
    let pass = pass(0);
    Ok(Body {
        routes: quote!(),
        items: spelling_router(),
        read: quote! {
            #pass
            let node = cursor.node();
            let spanned = if __rt::tiles(&children, ::semmetree_core::types::Span::of(&node)) {
                ctx.text(&node)
            } else {
                ::semmetree_core::utf8::Text::Str("")
            };
            let text = if spanned.is_empty() { ::semmetree_core::utf8::Text::Str(#fixed) } else { spanned };
            ::core::result::Result::Ok(Self { #text: text.owned(), #(#inits)* })
        },
    })
}

fn interior_body(ident: &Ident, fields: &[Field<'_>], pattern: &LitStr, affixes: Option<(&(LitStr, LitStr), bool)>, height: Option<&Ident>) -> syn::Result<Body> {
    let flagged = format!("(?s){}", pattern.value());
    regex::Regex::new(&flagged)
        .map_err(|e| syn::Error::new_spanned(pattern, format!("`{ident}`'s token interior does not compile as a Rust regex: {e}")))?;
    let flagged = LitStr::new(&flagged, pattern.span());
    let verbatim = fields
        .iter()
        .find(|field| matches!(field.role, Role::Verbatim) && is_text(field.ty))
        .ok_or_else(|| syn::Error::new_spanned(ident, "a token interior has a `#[verbatim]` field, an `Option<String>`: the text a spelling outside the interior reads as"))?
        .ident;
    let layout = fields.iter().find(|field| matches!(field.role, Role::Layout)).map(|field| field.ident);
    let mut inits = common_inits(fields, layout, false);
    let mut opaque = inits.clone();
    inits.push(quote!(#verbatim: ::core::option::Option::None,));
    opaque.push(quote!(#verbatim: ::core::option::Option::Some(text.owned()),));
    let captured = capture_fields(fields)?;
    for (field, capture) in &captured {
        let (name, ty) = (field.ident, field.ty);
        inits.push(quote!(#name: __rt::capture::<#ty>(&captures, #capture, __rt::SlotSite { kind: __KIND, slot: #capture, index })?,));
        opaque.push(quote!(#name: ::core::default::Default::default(),));
    }
    let captures: Vec<&LitStr> = captured.iter().map(|&(_, capture)| capture).collect();
    let interior = match (affixes, captures.as_slice()) {
        (None, _) => quote!(__rt::Interior::new(#flagged)),
        (Some(((open, close), scanned)), [group]) => quote!(__rt::Interior::affixed(#flagged, #group, #open, #close, #scanned)),
        (Some(((open, _), _)), _) => {
            return Err(syn::Error::new_spanned(open, format!("`{ident}`'s interior is read by its affixes, so it has one capture, the text between them")));
        }
    };
    let spans = match layout {
        Some(layout) => {
            inits.push(quote!(#layout: Some(__layout),));
            opaque.push(quote!(#layout: Some(ctx.layout(index, __at, false)),));
            quote! {
                let base = ::semmetree_core::types::Span::of(&cursor.node()).start;
                let mut __layout = ctx.layout(index, __at, false);
                __layout.captures = ::std::vec![#(__rt::capture_span(&captures, #captures, base)),*];
            }
        }
        None => quote!(),
    };
    let pass = pass(0);
    let router = spelling_router();
    let opaque_built = built(&quote!(#(#opaque)*), height);
    let built = built(&quote!(#(#inits)*), height);
    Ok(Body {
        routes: quote! {
            fn router(grammar: __Kind, display: __Kind) -> ::core::option::Option<__rt::Router> {
                <Self as __rt::ReadNode>::admits(grammar, display).then_some(__rt::Router::Interior(&__INTERIOR, &[#(#captures),*]))
            }
        },
        items: quote! {
            static __INTERIOR: __rt::Interior = #interior;
            #router
        },
        read: quote! {
            #pass
            let text = ctx.text(&cursor.node());
            match __INTERIOR.captures(text) {
                ::core::option::Option::Some(captures) => {
                    #spans
                    ::core::result::Result::Ok(#built)
                }
                ::core::option::Option::None => ::core::result::Result::Ok(#opaque_built),
            }
        },
    })
}

/// A token interior's capture fields with their captures, in the order of
/// their numbers (`stamped_number`): a field's place here is its number, the
/// capture index the read writes its span at (`NodeLayout::captures`), the
/// record writer reads it from and a query names it by.
pub(crate) fn capture_fields<'f, 'a>(fields: &'f [Field<'a>]) -> syn::Result<Vec<(&'f Field<'a>, &'f LitStr)>> {
    let mut captured = numbered_slots(fields)?;
    captured.sort_by_key(|&(number, ..)| number);
    captured
        .into_iter()
        .map(|(_, field, slot)| slot.capture.as_ref().map(|capture| (field, capture)).ok_or_else(|| syn::Error::new_spanned(field.ident, "a token interior's slot names its capture")))
        .collect()
}

/// A struct's slot fields in declaration order, each with its number
/// (`stamped_number`), refused unless the numbers are dense (`dense`).
pub(crate) fn numbered_slots<'f, 'a>(fields: &'f [Field<'a>]) -> syn::Result<Vec<(u16, &'f Field<'a>, &'f SlotAttrs)>> {
    let slots = fields
        .iter()
        .filter_map(|field| match &field.role {
            Role::Slot(slot) => Some((field, slot)),
            _ => None,
        })
        .map(|(field, slot)| Ok((stamped_number(field, slot)?, field, slot)))
        .collect::<syn::Result<Vec<_>>>()?;
    dense(&slots)?;
    Ok(slots)
}

/// The number codegen stamps on a slot field (`#[slot(number = …)]`): its
/// number among its node's slots, never counted here.
fn stamped_number(field: &Field<'_>, slot: &SlotAttrs) -> syn::Result<u16> {
    slot.number.ok_or_else(|| syn::Error::new_spanned(field.ident, format!("`{}` has no `number`: codegen stamps each slot field with its number among its node's slots", field.ident)))
}

/// Refuses `numbered` unless its numbers run from 0 to one less than how
/// many there are, each once, naming the first field that breaks that.
fn dense<T>(numbered: &[(u16, &Field<'_>, T)]) -> syn::Result<()> {
    let mut seen = vec![false; numbered.len()];
    for (number, field, _) in numbered {
        match seen.get_mut(usize::from(*number)) {
            Some(held) if !*held => *held = true,
            Some(_) => return Err(syn::Error::new_spanned(field.ident, format!("`{}` has number {number}, which another slot field has", field.ident))),
            None => return Err(syn::Error::new_spanned(field.ident, format!("`{}` has number {number}, past its node's {} slots", field.ident, numbered.len()))),
        }
    }
    Ok(())
}

fn envelope_body(ident: &Ident, attrs: &KindAttrs, fields: &[Field<'_>], height: Option<&Ident>) -> syn::Result<Body> {
    let content = attrs
        .content
        .as_ref()
        .ok_or_else(|| syn::Error::new_spanned(ident, "an envelope names its content field: `content = …`"))?;
    let field = fields
        .iter()
        .find(|f| f.ident == content)
        .ok_or_else(|| syn::Error::new_spanned(content, "`content` names one of the envelope's fields"))?;
    let inner = inner_of(field.ty, "SlotValue")
        .ok_or_else(|| syn::Error::new_spanned(field.ty, "an envelope's content is a `SlotValue<…>`"))?;
    let key = field.key.as_ref().ok_or_else(|| syn::Error::new_spanned(content, "an envelope's content has its wire key"))?;
    if let Role::Slot(slot) = &field.role {
        if stamped_number(field, slot)? != 0 {
            return Err(syn::Error::new_spanned(content, "an envelope's content is its one slot, number 0"));
        }
    }
    let layout_ty = fields
        .iter()
        .find(|f| matches!(f.role, Role::Layout))
        .map(|f| f.ty)
        .ok_or_else(|| syn::Error::new_spanned(ident, "an envelope has a layout field"))?;
    let inits = fields.iter().map(|other| {
        let name = other.ident;
        match other.role {
            Role::Layout => quote!(#name: layout,),
            _ if other.ident == content => if attrs.content_list { quote!(#name: content,) } else { quote!(#name: ::semmetree_core::SlotValue::Node(content),) },
            _ => quote!(#name: ::core::default::Default::default(),),
        }
    });
    let built = built(&quote!(#(#inits)*), height);
    let hidden = quote! {
        let own = __rt::index_of(cursor);
        let wrapped = __rt::survey(cursor).into_iter().find(|child| !child.entry()).ok_or(
            __rt::ReadError::Unadmitted { kind: ::semmetree_core::read::grammar_id(&cursor.node()), index: own },
        )?;
        __rt::goto(cursor, wrapped.index);
    };
    let restore = quote!(__rt::goto(cursor, own););
    let field_ty = field.ty;
    let read_content = if attrs.content_list {
        quote!(let content: ::core::result::Result<#field_ty, __rt::ReadError> = __rt::read_value(cursor, ctx, depth);)
    } else {
        quote!(let content = <#inner as __rt::ReadNode>::read(cursor, ctx, depth);)
    };
    Ok(Body {
        routes: quote! {
            fn router(grammar: __Kind, display: __Kind) -> ::core::option::Option<__rt::Router> {
                <Self as __rt::ReadNode>::admits(grammar, display).then_some(__rt::Router::Envelope { unit: <#inner as __rt::ReadNode>::unit_id, inner: <#inner as __rt::ReadNode>::router })
            }
        },
        items: quote!(),
        read: quote! {
            let __at = ctx.at_of(cursor);
            let __index = __rt::index_of(cursor);
            #hidden
            let __unit = {
                let mut __nodes = __rt::LentCursor::new(cursor, ctx.source.as_bytes());
                let __content = __nodes.here();
                <#inner as __rt::ReadNode>::unit_id(&mut __nodes, &__content).map(|_| ::semmetree_core::layout::UnitRow { slot: #key, item: ::semmetree_core::types::ItemIndex(0), row: __content.index })
            };
            #read_content
            #restore
            let content = content?;
            let layout: #layout_ty = Some(__rt::envelope_layout(__index, __at, __unit, ctx));
            ::core::result::Result::Ok(#built)
        },
    })
}

enum SlotKind<'a> {
    Presence(&'a Presence),
    Text,
    Node,
}

/// Whether `child` is the keyword a presence slot reads.
fn presence_check(keyword: &Presence) -> TokenStream {
    match keyword {
        Presence::Token(group) => quote!([#(#group),*].contains(&child.grammar)),
        Presence::Display(kind, _) => quote!(child.display == #kind),
    }
}

fn slot_kind<'a>(field: &Field<'a>, slot: &'a SlotAttrs) -> SlotKind<'a> {
    match &slot.presence {
        Some(keyword) => SlotKind::Presence(keyword),
        None if is_text(field.ty) => SlotKind::Text,
        None => SlotKind::Node,
    }
}

fn routed_body(attrs: &KindAttrs, fields: &[Field<'_>], height: Option<&Ident>) -> syn::Result<Body> {
    let slots = numbered_slots(fields)?;
    if u16::try_from(slots.len()).is_err() {
        return Err(syn::Error::new_spanned(attrs.kind.as_ref(), "a kind indexes its slots by u16: at most 65535"));
    }
    if attrs.wrapped_items && attrs.item.is_none() {
        return Err(syn::Error::new_spanned(attrs.kind.as_ref(), "`wrapped_items` describes a list's items: the kind names its item slot with `item = …`"));
    }
    let mut tagged_separators = Vec::new();
    let mut tagged = Vec::new();
    let mut untagged = Vec::new();
    let mut separators = Vec::new();
    for &(i, field, slot) in &slots {
        let i = slot_id(i);
        let ty = field.ty;
        let kind = slot_kind(field, slot);
        let scalar = match kind {
            SlotKind::Presence(_) => quote!(false),
            SlotKind::Text => {
                let scalar = slot.scalar;
                quote!(#scalar)
            }
            SlotKind::Node => quote!(<#ty as __rt::ReadSlot>::scalar(child.grammar, child.display)),
        };
        let own_separators: Vec<&Path> = slot.separators.iter().flatten().collect();
        let field_paths = &slot.fields;
        if !field_paths.is_empty() {
            let takes = match kind {
                SlotKind::Presence(keyword) => presence_check(keyword),
                SlotKind::Text => quote!(!__LAYOUT.contains(&child.grammar) && ![#(#own_separators),*].contains(&child.grammar)),
                SlotKind::Node => quote!(<#ty as __rt::ReadSlot>::takes_tagged(child.grammar, child.display, child.named)),
            };
            tagged.push(quote! {
                ::core::option::Option::Some(__field) if (#(__field == #field_paths)||*) && #takes => {
                    return ::core::result::Result::Ok(__rt::Route::Slot { slot: #i, scalar: #scalar });
                }
            });
        }
        if field_paths.is_empty() || slot.untagged {
            let admits = match kind {
                SlotKind::Presence(keyword) => presence_check(keyword),
                SlotKind::Text => return Err(syn::Error::new_spanned(field.ident, "a text slot routes by its field")),
                SlotKind::Node => quote!(<#ty as __rt::ReadSlot>::admits(child.grammar, child.display)),
            };
            untagged.push(quote! {
                if #admits {
                    return ::core::result::Result::Ok(__rt::Route::Slot { slot: #i, scalar: #scalar });
                }
            });
        }
        if !own_separators.is_empty() && !field_paths.is_empty() && attrs.item.is_none() {
            tagged_separators.push(quote! {
                ::core::option::Option::Some(__field) if (#(__field == #field_paths)||*) && [#(#own_separators),*].contains(&child.grammar) => {
                    return ::core::result::Result::Ok(__rt::Route::Separator { slot: #i, tagged: true });
                }
            });
        }
        if !own_separators.is_empty() {
            let own_field = if field_paths.is_empty() {
                quote!(false)
            } else {
                quote!(child.field.is_some_and(|__field| #(__field == #field_paths)||*))
            };
            separators.push(quote! {
                if [#(#own_separators),*].contains(&child.grammar) {
                    return ::core::result::Result::Ok(__rt::Route::Separator { slot: #i, tagged: #own_field });
                }
            });
        }
    }

    let accs: Vec<Ident> = slots.iter().map(|(i, ..)| format_ident!("__acc{}", i)).collect();
    let presences = slots
        .iter()
        .map(|(_, field, slot)| match (slot.cell.count, slot.cell.word, slot.cell.bit) {
            (true, ..) => Ok(quote!(::core::option::Option::Some(__rt::Presence::Count))),
            (false, Some(word), Some(bit)) => {
                let bit = u8::try_from(bit).map_err(|_| syn::Error::new_spanned(field.ident, "a flag's bit fits in a word"))?;
                Ok(quote!(::core::option::Option::Some(__rt::Presence::Flag { word: #word, bit: #bit })))
            }
            (false, None, Some(_)) => Err(syn::Error::new_spanned(field.ident, "a flag's bit states its `word`")),
            (false, _, None) => Ok(quote!(::core::option::Option::None)),
        })
        .collect::<syn::Result<Vec<TokenStream>>>()?;
    let tys: Vec<&Type> = slots.iter().map(|(_, field, _)| field.ty).collect();
    let idxs: Vec<TokenStream> = slots.iter().map(|&(i, ..)| slot_id(i)).collect();
    let names: Vec<&Ident> = slots.iter().map(|(_, field, _)| field.ident).collect();
    let wrapped = attrs.wrapped_items;
    let depths: Vec<TokenStream> = names.iter().map(|name| if attrs.item.as_ref() == Some(*name) { quote!(ctx.item_depth(depth, #wrapped)) } else { quote!(depth) }).collect();
    let labels: Vec<LitStr> = names.iter().map(|name| LitStr::new(&name.to_string(), name.span())).collect();
    let keys: Vec<&LitStr> = slots
        .iter()
        .map(|(_, field, _)| field.key.as_ref().ok_or_else(|| syn::Error::new_spanned(field.ident, "a slot crosses the wire under a key: `#[wire(key = \"…\")]`")))
        .collect::<syn::Result<_>>()?;
    let flags = if slots.iter().any(|(_, _, slot)| slot.cell.bit.is_some() && !slot.cell.count) {
        quote!(let __flags = __rt::flags_of(&routes, &children, __KEYS, __PRESENCES, ctx);)
    } else {
        quote!(let __flags = ::core::iter::empty();)
    };
    let mut inits = common_inits(fields, None, true);
    for (((name, ty), acc), label) in names.iter().zip(&tys).zip(&accs).zip(&labels) {
        inits.push(quote!(#name: <#ty as __rt::ReadSlot>::finish(#acc, __rt::SlotSite { kind: __KIND, slot: #label, index })?,));
    }
    inits.extend(list_inits(attrs, fields, &slots)?);
    let delimiter = flank_delimiter(attrs, fields, &slots)?.map(|call| {
        quote! {
            fn delimiter(nodes: &mut dyn __rt::Nodes<'_>, at: &__rt::Kid) -> ::core::option::Option<::semmetree_core::types::Delimiter> {
                let __rt::Routed { children, routes, .. } = <Self as __rt::ReadNode>::routes(nodes, at)?;
                let __list = at.span();
                ::core::option::Option::Some(#call)
            }
        }
    });
    let pass = pass(attrs.min_depth.unwrap_or(0));
    let list_span = fields.iter().any(|field| matches!(field.role, Role::Flank(_))).then(|| quote!(let __list = ::semmetree_core::types::Span::of(&cursor.node());));
    let built = built(&quote!(#(#inits)*), height);

    Ok(Body {
        routes: quote! {
            fn routes(nodes: &mut dyn __rt::Nodes<'_>, at: &__rt::Kid) -> ::core::option::Option<__rt::Routed> {
                if !<Self as __rt::ReadNode>::admits(at.grammar, at.display) {
                    return ::core::option::Option::None;
                }
                let children = nodes.kids(at.index).to_vec();
                let routes = children.iter().map(__route).collect::<::core::result::Result<::std::vec::Vec<__rt::Route>, __rt::ReadError>>().ok()?;
                ::core::option::Option::Some(__rt::Routed { children, routes, slots: __SLOTS })
            }
            fn router(grammar: __Kind, display: __Kind) -> ::core::option::Option<__rt::Router> {
                <Self as __rt::ReadNode>::admits(grammar, display).then_some(__rt::Router::Children(__route, __unit, <Self as __rt::ReadNode>::routes, __SLOTS))
            }
            #delimiter
        },
        items: quote! {
            const __KEYS: &[&str] = &[#(#keys),*];
            const __ELIDED: &[bool] = &[#(<#tys as __rt::ReadSlot>::ELIDED),*];
            const __PRESENCES: &[::core::option::Option<__rt::Presence>] = &[#(#presences),*];
            const __SLOTS: &__rt::KindSlots = &__rt::KindSlots { keys: __KEYS, lists: &[#(<#tys as ::semmetree_core::record::RecordCell>::LIST),*], elided: __ELIDED, presences: __PRESENCES };
            #[allow(unused_variables)]
            fn __unit(slot: ::semmetree_core::types::SlotId, nodes: &mut dyn __rt::Nodes<'_>, at: &__rt::Kid) -> ::core::option::Option<__Kind> {
                match slot {
                    #(#idxs => <#tys as __rt::ReadSlot>::unit_id(nodes, at),)*
                    _ => ::core::option::Option::None,
                }
            }
            fn __route(child: &__rt::Kid) -> ::core::result::Result<__rt::Route, __rt::ReadError> {
                if child.entry() {
                    return ::core::result::Result::Ok(__rt::Route::Trivia);
                }
                match child.field {
                    #(#tagged_separators)*
                    #(#tagged)*
                    ::core::option::Option::None => { #(#untagged)* }
                    _ => {}
                }
                #(#separators)*
                if __rt::DEBUG_READ_CHECKS && !__LAYOUT.contains(&child.grammar) {
                    return ::core::result::Result::Err(__rt::ReadError::Unrouted { kind: __KIND, child: child.grammar, index: child.index });
                }
                ::core::result::Result::Ok(__rt::Route::Layout)
            }
        },
        read: quote! {
            #pass
            #list_span
            #(let mut #accs = <#tys as __rt::ReadSlot>::start();)*
            let mut __units = ::std::vec::Vec::new();
            let __unit_items = __rt::unit_items(&routes, __ELIDED);
            if cursor.goto_first_child() {
                let mut i = 0usize;
                loop {
                    match routes[i] {
                        #(__rt::Route::Slot { slot: #idxs, scalar } => {
                            let __child = __rt::index_of(cursor);
                            <#tys as __rt::ReadSlot>::take(
                                &mut #accs,
                                cursor,
                                ctx,
                                #depths,
                                __rt::SlotSite { kind: __KIND, slot: #labels, index },
                            )?;
                            __rt::push_unit(&mut __units, if scalar { __unit_items.get(i).copied().flatten() } else { ::core::option::Option::None }, #keys, __child, #depths, ctx);
                        })*
                        #(__rt::Route::Separator { slot: #idxs, tagged } => <#tys as __rt::ReadSlot>::separator(&mut #accs, tagged),)*
                        _ => {}
                    }
                    i += 1;
                    if !cursor.goto_next_sibling() {
                        break;
                    }
                }
                cursor.goto_parent();
            }
            #flags
            ::core::result::Result::Ok(#built)
        },
    })
}

fn list_inits(attrs: &KindAttrs, fields: &[Field<'_>], slots: &[(u16, &Field<'_>, &SlotAttrs)]) -> syn::Result<Vec<TokenStream>> {
    let mut inits = Vec::new();
    for field in fields {
        let name = field.ident;
        match &field.role {
            Role::Flank(flank) => {
                let call = delimiter_call(attrs, slots, name, flank)?;
                inits.push(quote!(#name: ::core::option::Option::Some(#call),));
            }
            Role::SeparatorKind(_) => inits.push(quote!(#name: ::core::option::Option::None,)),
            _ => {}
        }
    }
    Ok(inits)
}

/// The read's delimiter call for the list's flank field, over the `children`
/// and `routes` of the node the cursor is on; `None` for a node with no flank.
fn flank_delimiter(attrs: &KindAttrs, fields: &[Field<'_>], slots: &[(u16, &Field<'_>, &SlotAttrs)]) -> syn::Result<Option<TokenStream>> {
    fields
        .iter()
        .find_map(|field| match &field.role {
            Role::Flank(flank) => Some(delimiter_call(attrs, slots, field.ident, flank)),
            _ => None,
        })
        .transpose()
}

fn delimiter_call(attrs: &KindAttrs, slots: &[(u16, &Field<'_>, &SlotAttrs)], name: &Ident, flank: &FlankAttrs) -> syn::Result<TokenStream> {
    let item = attrs
        .item
        .as_ref()
        .ok_or_else(|| syn::Error::new_spanned(name, "a list's flank needs `#[node(item = …)]`"))?;
    let slot = slots
        .iter()
        .find(|(_, f, _)| f.ident == item)
        .map(|&(i, ..)| slot_id(i))
        .ok_or_else(|| syn::Error::new_spanned(item, "`item` names one of the list's slots"))?;
    let (leading, trailing) = (option(flank.leading), option(flank.trailing));
    Ok(quote!(__rt::delimiter(__list, &children, &routes, #slot, #leading, #trailing)))
}

/// A slot's number (`stamped_number`) as the `SlotId` a route names it by.
fn slot_id(number: u16) -> TokenStream {
    quote!(::semmetree_core::types::SlotId(#number))
}

fn option(value: Option<u16>) -> TokenStream {
    if let Some(value) = value { quote!(::core::option::Option::Some(#value)) } else { quote!(::core::option::Option::None) }
}

#[cfg(test)]
mod tests {
    use syn::parse_quote;

    fn expand(input: &syn::DeriveInput) -> String {
        super::derive(input).expect("expands").to_string().split_whitespace().collect()
    }

    fn has(out: &str, part: &str) -> bool {
        out.contains(&part.split_whitespace().collect::<String>())
    }

    #[test]
    fn a_child_one_slot_does_not_take_is_tried_on_the_next_slot_of_its_field() {
        let out = expand(&parse_quote! {
            #[node(kind = kind::PAIR)]
            pub struct PairNode {
                #[wire(key = "$_layout")]
                #[layout]
                pub layout: Option<Box<NodeLayout>>,
                #[height]
                height: u16,
                #[wire(key = "_key")]
                #[slot(number = 0, field = field::KEY)]
                pub key: SlotValue<KeyNode>,
                #[wire(key = "_value")]
                #[slot(number = 1, field = field::KEY)]
                pub value: SlotValue<ValueNode>,
            }
        });
        assert!(has(
            &out,
            "::core::option::Option::Some(__field) if (__field == field::KEY) && <SlotValue<KeyNode> as __rt::ReadSlot>::takes_tagged(child.grammar, child.display, child.named) => {
                return ::core::result::Result::Ok(__rt::Route::Slot { slot: ::semmetree_core::types::SlotId(0u16), scalar: <SlotValue<KeyNode> as __rt::ReadSlot>::scalar(child.grammar, child.display) });
            }"
        ));
        assert!(has(
            &out,
            "::core::option::Option::Some(__field) if (__field == field::KEY) && <SlotValue<ValueNode> as __rt::ReadSlot>::takes_tagged(child.grammar, child.display, child.named) => {"
        ));
    }

    /// A pair whose `value` is declared before its `key`, each slot field
    /// stamped with the number given for it, `None` leaving its `number` out.
    fn pair_numbered(value: Option<u16>, key: Option<u16>) -> syn::DeriveInput {
        let number = |number: Option<u16>| number.map_or_else(String::new, |number| format!("number = {number}, "));
        syn::parse_str(&format!(
            "#[node(kind = kind::PAIR)] pub struct PairNode {{ #[wire(key = \"$_layout\")] #[layout] pub layout: Option<Box<NodeLayout>>, #[height] height: u16, #[wire(key = \"_value\")] #[slot({}field = field::VALUE)] pub value: SlotValue<ValueNode>, #[wire(key = \"_key\")] #[slot({}field = field::KEY)] pub key: SlotValue<KeyNode>, }}",
            number(value),
            number(key)
        ))
        .expect("a struct")
    }

    /// A slot routes a child to the number codegen stamps on it, whatever its
    /// place among the struct's fields: `value`, declared first, is slot 1.
    #[test]
    fn a_slot_routes_to_its_stamped_number_not_its_place_among_the_fields() {
        let out = expand(&pair_numbered(Some(1), Some(0)));
        assert!(has(&out, "<SlotValue<ValueNode> as __rt::ReadSlot>::takes_tagged(child.grammar, child.display, child.named) => { return ::core::result::Result::Ok(__rt::Route::Slot { slot: ::semmetree_core::types::SlotId(1u16),"));
        assert!(has(&out, "<SlotValue<KeyNode> as __rt::ReadSlot>::takes_tagged(child.grammar, child.display, child.named) => { return ::core::result::Result::Ok(__rt::Route::Slot { slot: ::semmetree_core::types::SlotId(0u16),"));
    }

    /// A slot field with no number, two with one number and a number past
    /// the struct's slots are each refused, naming the field.
    #[test]
    fn a_slot_number_left_out_shared_or_past_the_slots_is_refused() {
        for (value, key, refusal) in [(None, Some(0), "`value` has no `number`"), (Some(0), Some(0), "`key` has number 0, which another slot field has"), (Some(2), Some(0), "`value` has number 2, past its node's 2 slots")] {
            let error = super::derive(&pair_numbered(value, key)).expect_err("a refused number");
            assert!(error.to_string().contains(refusal), "{error}");
        }
    }

    fn envelope(list: bool) -> syn::DeriveInput {
        let extra = if list { ", content_list" } else { "" };
        syn::parse_str(&format!(
            "#[node(kind = kind::ELEMENT_BINDING_EXPRESSION, display, content = content, words = 3{extra})]
            pub struct ElementBindingExpressionNode {{
                #[wire(key = \"$_layout\")]
                #[layout]
                pub layout: Option<Box<NodeLayout>>,
                #[height]
                height: u16,
                #[wire(key = \"_content\")]
                #[slot(number = 0, word = 2)]
                pub content: SlotValue<ArgumentsNode>,
            }}"
        ))
        .expect("an envelope")
    }

    #[test]
    fn an_envelope_over_a_list_reads_its_content_through_a_slot_hop() {
        let charged = expand(&envelope(true));
        assert!(has(&charged, "let content: ::core::result::Result<SlotValue<ArgumentsNode>, __rt::ReadError> = __rt::read_value(cursor, ctx, depth);"));
        assert!(has(&charged, "content: content,"));
        assert!(has(&charged, "__rt::envelope_layout(__index, __at, __unit, ctx)"));
        let plain = expand(&envelope(false));
        assert!(has(&plain, "let content = <ArgumentsNode as __rt::ReadNode>::read(cursor, ctx, depth);"));
        assert!(has(&plain, "content: ::semmetree_core::SlotValue::Node(content),"));
    }

    /// A record's walk resolves the kind it stores from its node once: its
    /// draft and its finish take the same binding.
    #[test]
    fn a_record_s_walk_resolves_the_kind_it_stores_once() {
        let out = expand(&envelope(false)).replace(' ', "");
        assert_eq!(out.matches("__stored_kind(&__node)").count(), 1, "{out}");
        assert!(out.contains("let__kind=__stored_kind(&__node);let__draft=records.draft(__kind,"), "{out}");
        assert!(out.contains("::semmetree_core::arena::parsed_side(::core::option::Option::None,::core::option::Option::None),__kind)"), "{out}");
    }

    #[test]
    fn an_envelope_over_a_list_hydrates_as_the_lists_record_under_its_own_kind() {
        let charged = expand(&envelope(true));
        assert!(has(&charged, "<ArgumentsNode as ::semmetree_core::arena::HydrateNode>::hydrate(cursor, ctx, records)?"));
        assert!(has(&charged, "::semmetree_core::arena::Hydrated::Record { kind: __stored_kind(&__node), at }"));
        assert!(has(&charged, "::semmetree_core::arena::Hydrated::Unit { .. } | ::semmetree_core::arena::Hydrated::Text { .. } => ::core::result::Result::Err(::semmetree_core::arena::ArenaError::Unwritable("));
        assert!(!has(&charged, "other => "));
        let plain = expand(&envelope(false));
        assert!(!has(&plain, "compile_error!"));
        assert!(has(&plain, "::semmetree_core::arena::hydrate_wrapped::<ArgumentsNode>(cursor, ctx, records"));
    }

    #[test]
    fn an_envelope_over_a_list_still_needs_its_content_to_be_a_slot() {
        let mut input = envelope(true);
        let syn::Data::Struct(data) = &mut input.data else { panic!("a struct") };
        let syn::Fields::Named(fields) = &mut data.fields else { panic!("named fields") };
        let content = fields.named.iter_mut().find(|field| field.ident.as_ref().is_some_and(|name| name == "content")).expect("content");
        content.attrs.retain(|attr| !attr.path().is_ident("slot"));
        let error = super::derive(&input).expect_err("a content that is no slot");
        assert!(error.to_string().contains("content"), "{error}");
    }

    fn affixed_comment(scanned: bool) -> syn::DeriveInput {
        let scanned = scanned.then(|| quote::quote!(, scanned));
        parse_quote! {
            #[node(kind = kind::COMMENT, interior = "^#(?<content>(?:.*))$", affixes = ("#", "") #scanned)]
            pub struct CommentNode {
                #[wire(key = "$_layout")]
                #[layout]
                pub layout: Option<Box<NodeLayout>>,
                #[wire(key = "_content")]
                #[slot(number = 0, capture = "content")]
                pub content: String,
                #[wire(key = "$verbatim")]
                #[verbatim]
                pub verbatim: Option<String>,
            }
        }
    }

    #[test]
    fn an_interior_between_fixed_affixes_reads_its_capture_by_them() {
        let lexed = expand(&affixed_comment(false));
        assert!(has(&lexed, r##"static __INTERIOR: __rt::Interior = __rt::Interior::affixed("(?s)^#(?<content>(?:.*))$", "content", "#", "", false);"##), "{lexed}");
        let scanned = expand(&affixed_comment(true));
        assert!(has(&scanned, r##"static __INTERIOR: __rt::Interior = __rt::Interior::affixed("(?s)^#(?<content>(?:.*))$", "content", "#", "", true);"##), "{scanned}");
    }

    #[test]
    fn an_interior_between_affixes_has_one_capture() {
        let input: syn::DeriveInput = parse_quote! {
            #[node(kind = kind::DECIMAL, interior = "^(?<whole>[0-9]+)(?<suffix>[a-z]+)?$", affixes = ("", ""))]
            pub struct DecimalNode {
                #[wire(key = "_whole")]
                #[slot(number = 0, capture = "whole")]
                pub whole: String,
                #[wire(key = "_suffix")]
                #[slot(number = 1, capture = "suffix")]
                pub suffix: Option<String>,
                #[wire(key = "$verbatim")]
                #[verbatim]
                pub verbatim: Option<String>,
            }
        };
        let error = super::derive(&input).expect_err("two captures between affixes");
        assert!(error.to_string().contains("one capture"), "{error}");
    }

    #[test]
    fn a_presence_flag_decodes_a_missing_key_as_false() {
        let out = expand(&parse_quote! {
            #[node(kind = kind::STATIC_ITEM)]
            pub struct StaticItemNode {
                #[wire(key = "$_layout")]
                #[layout]
                pub layout: Option<Box<NodeLayout>>,
                #[wire(key = "_mutable")]
                #[slot(number = 0, field = field::MUTABLE, presence = kind::MUT)]
                pub mutable: bool,
            }
        });
        assert!(has(&out, "mutable: unsafe { ::semmetree_core::boundary::presence(env, obj, c\"_mutable\", \"StaticItemNode\")? },"));
    }

    #[test]
    fn a_count_slot_decodes_through_the_checked_count_with_its_least() {
        let out = expand(&parse_quote! {
            #[node(kind = kind::IMPORT_PREFIX, words = 3)]
            pub struct ImportPrefixNode {
                #[wire(key = "$_layout")]
                #[layout]
                pub layout: Option<Box<NodeLayout>>,
                #[wire(key = "_dot")]
                #[slot(number = 0, presence = kind::DOT, word = 2, count, least = 1)]
                pub dot: u32,
            }
        });
        assert!(has(&out, "dot: unsafe { ::semmetree_core::boundary::count(env, obj, c\"_dot\", \"ImportPrefixNode\", 1)? },"));
    }

    #[test]
    fn a_struct_refuses_a_node_its_kind_does_not_admit_before_it_reads() {
        let out = expand(&parse_quote! {
            #[node(kind = kind::PAIR)]
            pub struct PairNode {
                #[wire(key = "$_layout")]
                #[layout]
                pub layout: Option<Box<NodeLayout>>,
            }
        });
        assert!(has(
            &out,
            "if !<Self as __rt::ReadNode>::admits(::semmetree_core::read::grammar_id(&__node), __rt::display_id(&__node)) {
                return ::core::result::Result::Err(__rt::ReadError::Unadmitted { kind: ::semmetree_core::read::grammar_id(&__node), index: __rt::index_of(cursor) });
            }"
        ));
    }

    #[test]
    fn a_stamped_struct_admits_a_node_that_stamps_as_one_of_its_displays() {
        let out = expand(&parse_quote! {
            #[node(kind = kind::REST_PATTERN, stamp = kind::decided_kind, displays = [kind::_REST_EXPRESSION])]
            pub struct RestPatternNode {
                #[wire(key = "$type")]
                pub kind: KindId,
                #[wire(key = "$_layout")]
                #[layout]
                pub layout: Option<Box<NodeLayout>>,
            }
        });
        assert!(has(
            &out,
            "fn admits(grammar: __Kind, display: __Kind) -> bool {
                {
                    let __stamped = kind::decided_kind(grammar, display);
                    __stamped == kind::REST_PATTERN || __DISPLAYS.contains(&__stamped)
                }
            }"
        ));
    }

    #[test]
    fn a_choice_of_units_builds_each_arm_from_a_kind_id_it_claims() {
        let out = expand(&parse_quote! {
            #[node(choice)]
            pub enum Terminator {
                #[kind(kind::_AUTOMATIC_SEMICOLON)]
                AutomaticSemicolon,
                #[kind(kind::SEMI, display(kind::SEMI_ALIAS))]
                Semi,
                #[node(blank)]
                Blank,
            }
        });
        assert!(has(
            &out,
            "impl ::semmetree_core::prepare::FromKindId for Terminator {
                fn from_kind_id(id: ::semmetree_core::types::KindId) -> ::core::option::Option<Self> {
                    if [kind::_AUTOMATIC_SEMICOLON].contains(&id) { return ::core::option::Option::Some(Self::AutomaticSemicolon); }
                    if [kind::SEMI, kind::SEMI_ALIAS].contains(&id) { return ::core::option::Option::Some(Self::Semi); }
                    if id == ::semmetree_core::types::KindId::BLANK { return ::core::option::Option::Some(Self::Blank); }
                    ::core::option::Option::None
                }
            }"
        ));
    }

    #[test]
    fn an_edged_unit_builds_and_reads_from_its_kind_id_with_no_edge_set() {
        let out = expand(&parse_quote! {
            #[node(choice)]
            pub enum Statement {
                #[kind(kind::EMPTY_STATEMENT)]
                #[node(edged)]
                EmptyStatement(::semmetree_core::options::Edges),
            }
        });
        assert!(has(
            &out,
            "if [kind::EMPTY_STATEMENT].contains(&id) { return ::core::option::Option::Some(Self::EmptyStatement(::core::default::Default::default())); }"
        ));
        assert!(has(&out, "::core::result::Result::Ok(Statement::EmptyStatement(::core::default::Default::default()))"));
    }

    #[test]
    fn an_edged_variant_holds_its_edges() {
        let input: syn::DeriveInput = parse_quote! {
            #[node(choice)]
            pub enum Statement {
                #[kind(kind::EMPTY_STATEMENT)]
                #[node(edged)]
                EmptyStatement,
            }
        };
        assert!(super::derive(&input).is_err());
    }

    #[test]
    fn a_choice_with_a_payload_arm_has_no_kind_id_constructor() {
        let out = expand(&parse_quote! {
            #[node(choice)]
            pub enum Content {
                #[kind(kind::SEMI)]
                Semi,
                #[kind(kind::BLOCK)]
                Block(BlockNode),
            }
        });
        assert!(!has(&out, "FromKindId"));
    }

    #[test]
    fn a_choice_of_units_with_an_arm_no_kind_id_builds_is_refused() {
        let input: syn::DeriveInput = parse_quote! {
            #[node(choice)]
            pub enum Terminator {
                #[kind(kind::SEMI)]
                Semi,
                Unclaimed,
            }
        };
        let error = super::derive(&input).unwrap_err().to_string();
        assert_eq!(error, "a unit variant names the kind it writes: `#[kind(…)]`");
    }
}
