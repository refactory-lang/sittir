//! An `ERROR` node read on its own. The model has no native node for it, so it
//! crosses as the bytes it spans, its kind and where it came from.

use crate::read::Origin;
use crate::types::KindId;

#[derive(Debug, Clone, PartialEq)]
pub struct ErrorRead {
    pub text: String,
    /// Those of its bytes (`TriviaText::facts`).
    pub facts: crate::byte_facts::ByteFacts,
    pub kind: Option<KindId>,
    pub at: Origin,
}

/// `{ $type, $_layout: { at } or { span }, $text, $facts? }`, the form of a
/// read leaf, its `$type` the ERROR kind id. A snapshot has no `$facts`.
#[cfg(feature = "napi-bindings")]
impl ::napi::bindgen_prelude::ToNapiValue for ErrorRead {
    unsafe fn to_napi_value(env: ::napi::sys::napi_env, val: Self) -> ::napi::Result<::napi::sys::napi_value> {
        use crate::boundary::{object_with, object_with_present, present};
        let kind = val.kind.map(|kind| u32::from(kind.0));
        let facts = if matches!(val.at, Origin::Snapshot(_)) { None } else { val.facts.numbers() };
        // SAFETY: napi calls `to_napi_value` with a live `env`, and every value encoded here is created in it.
        unsafe {
            let layout = match val.at {
                Origin::Tree(at) => object_with(env, &[(c"at", crate::slot::coordinate_to_napi(env, &at)?)])?,
                Origin::Node(at) => object_with(env, &[(c"at", crate::slot::named_to_napi(env, at.name, at.span, Some(at.kind))?)])?,
                Origin::Snapshot(span) => object_with(env, &[(c"span", crate::points::PointSpan::to_napi_value(env, span)?)])?,
            };
            object_with_present(env, &[present(env, c"$type", kind)?, Some((c"$_layout", layout)), present(env, c"$text", Some(val.text))?, present(env, c"$facts", facts)?])
        }
    }
}
