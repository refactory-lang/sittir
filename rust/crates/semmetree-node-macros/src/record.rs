//! The record layout codegen stamps on a node: `words` on `#[node(…)]`, and
//! on each slot's `#[slot(…)]` its cell, `word` (and `run` for a list's cell
//! naming the run of its items' cells), or a presence's `word` with its `bit`
//! or `count`, beside the slot's read facts. The derive checks it and
//! computes none of it: the stamped cells stay inside the record's words and
//! never overlap, and each slot's type fits its cell
//! (`semmetree_core::record`), asserted at compile time.

use crate::attrs::CellStamp;
use proc_macro2::TokenStream;
use quote::quote;
use syn::{Ident, Type};

/// What a checked slot occupies: a word, or one bit of a word.
enum Place {
    Word(u32),
    Bit { word: u32, bit: u32 },
}

impl Place {
    fn meets(&self, other: &Place) -> bool {
        match (self, other) {
            (Place::Bit { word, bit }, Place::Bit { word: w, bit: b }) => word == w && bit == b,
            (Place::Word(word) | Place::Bit { word, .. }, Place::Word(w) | Place::Bit { word: w, .. }) => word == w,
        }
    }
}

/// The checks for `owner`'s stamped slots: each slot with a stamp, its type
/// and the stamp, against the struct's `words`.
pub fn checks(owner: &Ident, words: Option<u32>, slots: &[(&Ident, &Type, &CellStamp)]) -> syn::Result<TokenStream> {
    let mut placed: Vec<(&Ident, Place)> = Vec::new();
    let mut asserts = Vec::new();
    if let Some(words) = words {
        let message = format!("{owner}: its record must hold its header");
        asserts.push(quote!(const _: () = assert!(#words >= ::semmetree_core::record::HEADER_WORDS, #message);));
    }
    for &(ident, ty, stamp) in slots {
        let Some(word) = stamp.word else {
            if words.is_some() || stamp.run || stamp.bit.is_some() || stamp.count {
                return Err(syn::Error::new_spanned(ident, format!("`{ident}`'s record cell states its `word`")));
            }
            continue;
        };
        let Some(words) = words else {
            return Err(syn::Error::new_spanned(ident, format!("`{ident}` has a record cell, so `{owner}` states its words: `#[node(words = …)]`")));
        };
        let message = format!("{owner}.{ident}: its record cell overlaps the header");
        asserts.push(quote!(const _: () = assert!(#word >= ::semmetree_core::record::HEADER_WORDS, #message);));
        let place = match (stamp.bit, stamp.count, stamp.run) {
            (None, true, false) => {
                let message = format!("{owner}.{ident}: a stamped count word holds only a count");
                asserts.push(quote!(const _: () = assert!(::semmetree_core::record::fits_count::<#ty>(), #message);));
                Place::Word(word)
            }
            (Some(bit), false, false) if bit < 32 => {
                let message = format!("{owner}.{ident}: a stamped bit holds only a presence");
                asserts.push(quote!(const _: () = assert!(::semmetree_core::record::fits_bit::<#ty>(), #message);));
                Place::Bit { word, bit }
            }
            (None, false, run) => {
                let message = format!("{owner}.{ident}: its type is not held in its stamped cell");
                asserts.push(quote!(const _: () = assert!(::semmetree_core::record::fits_cell::<#ty>(#run), #message);));
                Place::Word(word)
            }
            _ => return Err(syn::Error::new_spanned(ident, format!("`{ident}` is stamped one of a cell, a list's cell (`run`), a `bit` below 32 or a `count`"))),
        };
        let last = word.checked_add(1).ok_or_else(|| syn::Error::new_spanned(ident, format!("`{ident}`'s record cell end overflows its word index")))?;
        if last > words {
            return Err(syn::Error::new_spanned(ident, format!("`{ident}` ends at word {last}, past `{owner}`'s {words} words")));
        }
        if let Some((other, _)) = placed.iter().find(|(_, earlier)| earlier.meets(&place)) {
            return Err(syn::Error::new_spanned(ident, format!("`{ident}`'s record cell overlaps `{other}`'s")));
        }
        placed.push((ident, place));
    }
    Ok(quote!(#(#asserts)*))
}

#[cfg(test)]
mod tests {
    use syn::{parse_quote, Data, DeriveInput, Fields};

    fn checks(input: &DeriveInput) -> syn::Result<String> {
        let Data::Struct(data) = &input.data else { panic!("a struct") };
        let Fields::Named(named) = &data.fields else { panic!("named fields") };
        let words = crate::attrs::kind_attrs(&input.attrs)?.words;
        let slots = named
            .named
            .iter()
            .map(|field| Ok(crate::attrs::slot_attrs(&field.attrs)?.map(|slot| (field.ident.clone().expect("named"), field.ty.clone(), slot.cell))))
            .collect::<syn::Result<Vec<_>>>()?;
        let stamped: Vec<_> = slots.iter().flatten().map(|(ident, ty, cell)| (ident, ty, cell)).collect();
        super::checks(&input.ident, words, &stamped).map(|out| out.to_string().split_whitespace().collect())
    }

    fn has(out: &str, part: &str) -> bool {
        out.contains(&part.split_whitespace().collect::<String>())
    }

    #[test]
    fn each_stamped_field_asserts_its_type_fits_its_cell() {
        let out = checks(&parse_quote! {
            #[node(words = 5)]
            pub struct LetDeclarationNode {
                #[layout]
                pub layout: Option<Box<NodeLayout>>,
                #[slot(number = 0, word = 2, bit = 0)]
                pub mutable: bool,
                #[slot(number = 1, word = 3)]
                pub pattern: SlotValue<PatternNode>,
                #[slot(number = 2, word = 4, run)]
                pub items: Vec<SlotValue<ItemNode>>,
            }
        })
        .expect("checks");
        assert!(has(&out, r#"assert!(::semmetree_core::record::fits_bit::<bool>(), "LetDeclarationNode.mutable: a stamped bit holds only a presence")"#));
        assert!(has(&out, r#"assert!(::semmetree_core::record::fits_cell::<SlotValue<PatternNode>>(false), "LetDeclarationNode.pattern: its type is not held in its stamped cell")"#));
        assert!(has(&out, r"::semmetree_core::record::fits_cell::<Vec<SlotValue<ItemNode>>>(true)"));
        assert!(has(&out, r#"assert!(4u32 >= ::semmetree_core::record::HEADER_WORDS, "LetDeclarationNode.items: its record cell overlaps the header")"#));
    }

    #[test]
    fn a_struct_with_no_record_attribute_checks_nothing() {
        let out = checks(&parse_quote! {
            pub struct IdentifierNode {
                #[text]
                pub text: String,
            }
        })
        .expect("checks");
        assert_eq!(out, "");
    }

    fn refusal(input: &DeriveInput) -> String {
        checks(input).expect_err("refused").to_string()
    }

    #[test]
    fn two_cells_sharing_a_word_are_refused_naming_the_later_field() {
        let message = refusal(&parse_quote! {
            #[node(words = 10)]
            pub struct S {
                #[slot(number = 0, word = 2)]
                pub a: SlotValue<A>,
                #[slot(number = 1, word = 2)]
                pub b: String,
            }
        });
        assert!(message.contains("`b`") && message.contains("`a`"), "{message}");
    }

    #[test]
    fn a_cell_past_the_record_s_words_is_refused() {
        let message = refusal(&parse_quote! {
            #[node(words = 4)]
            pub struct S {
                #[slot(number = 0, word = 4)]
                pub a: SlotValue<A>,
            }
        });
        assert!(message.contains("`a`") && message.contains('4'), "{message}");
    }

    #[test]
    fn a_bit_shared_or_inside_a_cell_is_refused() {
        let shared = refusal(&parse_quote! {
            #[node(words = 4)]
            pub struct S {
                #[slot(number = 0, word = 2, bit = 3)]
                pub a: bool,
                #[slot(number = 1, word = 2, bit = 3)]
                pub b: bool,
            }
        });
        assert!(shared.contains("`b`"), "{shared}");
        let inside = refusal(&parse_quote! {
            #[node(words = 8)]
            pub struct S {
                #[slot(number = 0, word = 3)]
                pub a: SlotValue<A>,
                #[slot(number = 1, word = 3, bit = 0)]
                pub b: bool,
            }
        });
        assert!(inside.contains("`b`"), "{inside}");
    }

    #[test]
    fn a_presence_stamped_as_a_list_is_refused() {
        let message = refusal(&parse_quote! {
            #[node(words = 4)]
            pub struct S {
                #[slot(number = 0, word = 2, bit = 0, run)]
                pub a: bool,
            }
        });
        assert!(message.contains("`a`") && message.contains("`run`"), "{message}");
    }

    #[test]
    fn a_stamped_field_needs_the_struct_s_words() {
        let message = refusal(&parse_quote! {
            pub struct S {
                #[slot(number = 0, word = 2)]
                pub a: SlotValue<A>,
            }
        });
        assert!(message.contains("words"), "{message}");
    }

    #[test]
    fn cell_end_overflow_is_refused_naming_the_field() {
        let message = refusal(&parse_quote! {
            #[node(words = 10)]
            pub struct S {
                #[slot(number = 0, word = 4294967295)]
                pub a: SlotValue<A>,
            }
        });
        assert!(message.contains("`a`") && message.contains("overflow"), "{message}");
    }

    #[test]
    fn presence_end_overflow_is_refused_naming_the_field() {
        let message = refusal(&parse_quote! {
            #[node(words = 10)]
            pub struct S {
                #[slot(number = 0, word = 4294967295, bit = 0)]
                pub a: bool,
            }
        });
        assert!(message.contains("`a`") && message.contains("overflow"), "{message}");
    }

    #[test]
    fn a_record_slot_cannot_omit_its_stamp() {
        let message = refusal(&parse_quote! {
            #[node(words = 7)]
            pub struct S {
                #[slot(number = 0)]
                pub a: SlotValue<A>,
            }
        });
        assert!(message.contains("`a`") && message.contains("word"), "{message}");
    }

    #[test]
    fn legacy_slots_without_record_attributes_remain_valid() {
        let out = checks(&parse_quote! {
            pub struct S {
                #[slot(number = 0)]
                pub a: SlotValue<A>,
            }
        })
        .expect("legacy slot");
        assert_eq!(out, "");
    }
}
