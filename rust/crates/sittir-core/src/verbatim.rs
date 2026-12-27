//! Text that is a slot's content with no kind of its own: a bare string in a
//! slot whose members all render from their own text, where the variant tag
//! is render-invisible and picking one would be a guess, or an `ERROR` node,
//! which renders as its text between the sides a caller gave it.

use crate::heap::HeapBytes;
use crate::layout::{NodeLayout, TriviaRole};
use crate::prepare::{LayoutTarget, Prepare, RenderContext};
use crate::render::{Render, RenderError, RenderResult, RenderSink};
use crate::trivia::TriviaSeam;
use crate::types::KindId;

#[derive(Debug, Clone, PartialEq)]
pub enum VerbatimNode<T> {
    Text(String),
    Error(Box<ErrorNode<T>>),
}

/// An `ERROR` node by its text, with the sides of a source's root that an
/// edit gave some: an `ERROR` in a side holds none.
#[derive(Debug, Clone, PartialEq)]
pub struct ErrorNode<T> {
    pub text: String,
    /// Those of the text's bytes (`TriviaText::facts`).
    pub facts: Option<Box<crate::byte_facts::ByteFacts>>,
    pub layout: Option<Box<NodeLayout<T>>>,
}

impl<T> VerbatimNode<T> {
    #[must_use]
    pub fn text(&self) -> &str {
        match self {
            Self::Text(text) => text,
            Self::Error(error) => &error.text,
        }
    }
}

impl<T: HeapBytes> HeapBytes for VerbatimNode<T> {
    fn heap_bytes(&self) -> usize {
        match self {
            Self::Text(text) => text.heap_bytes(),
            Self::Error(error) => error.heap_bytes(),
        }
    }
}

impl<T: HeapBytes> HeapBytes for ErrorNode<T> {
    fn heap_bytes(&self) -> usize {
        let Self { text, facts, layout } = self;
        text.heap_bytes() + facts.heap_bytes() + layout.heap_bytes()
    }
}

impl<T: Render + TriviaSeam> Render for VerbatimNode<T> {
    fn render(&self, w: &mut dyn RenderSink) -> RenderResult {
        match self {
            Self::Error(error) => {
                let body = |w: &mut dyn RenderSink| crate::trivia::TriviaText::write(KindId::ERROR, error.text.as_bytes(), error.facts.as_deref(), w);
                if error.layout.is_some() { NodeLayout::render(error.layout.as_deref(), Some(KindId::ERROR), TriviaRole::Owner, w, body) } else { body(w) }
            }
            Self::Text(text) => w.text(text),
        }
    }
}

impl<T: Prepare + TriviaSeam + 'static> Prepare for VerbatimNode<T> {
    fn prepare(&mut self, ctx: &RenderContext<'_>) -> Result<(), RenderError> {
        match self {
            Self::Error(error) if error.layout.is_some() => LayoutTarget::prepare(&mut error.layout, &mut (), ctx),
            _ => Ok(()),
        }
    }
}

/// A string, as bare text, or an object carrying `$text`, as an `ERROR` node:
/// the form one crosses in, its sides in its `$_layout`.
#[cfg(feature = "napi-bindings")]
impl<T: crate::codec::WireNode> ::napi::bindgen_prelude::FromNapiValue for VerbatimNode<T> {
    unsafe fn from_napi_value(env: ::napi::sys::napi_env, napi_val: ::napi::sys::napi_value) -> ::napi::Result<Self> {
        // SAFETY: napi calls `from_napi_value` with `napi_val` live in `env`.
        if unsafe { crate::slot::node_value_type(env, napi_val)? } == ::napi::ValueType::String {
            // SAFETY: napi calls `from_napi_value` with `napi_val` live in `env`.
            return Ok(Self::Text(unsafe { String::from_napi_value(env, napi_val)? }));
        }
        // SAFETY: napi calls `from_napi_value` with `napi_val` live in `env`.
        let (text, layout) = unsafe { (crate::boundary::property::<String>(env, napi_val, c"$text")?, crate::boundary::property(env, napi_val, c"$_layout")?) };
        let text = text.ok_or_else(|| ::napi::Error::from_reason("verbatim text arrives as a string, or as an object carrying $text"))?;
        // SAFETY: the object `napi_val` had a `$text`.
        let facts = unsafe { crate::trivia::facts_beside(env, napi_val, &text)? };
        Ok(Self::Error(Box::new(ErrorNode { text, facts, layout })))
    }
}

/// The string.
#[cfg(feature = "napi-bindings")]
impl<T> ::napi::bindgen_prelude::ToNapiValue for VerbatimNode<T> {
    unsafe fn to_napi_value(env: ::napi::sys::napi_env, val: Self) -> ::napi::Result<::napi::sys::napi_value> {
        let text = match val {
            Self::Text(text) => text,
            Self::Error(error) => error.text,
        };
        // SAFETY: napi calls `to_napi_value` with a live `env`, and every value encoded here is created in it.
        unsafe { <String as ::napi::bindgen_prelude::ToNapiValue>::to_napi_value(env, text) }
    }
}
