//! Cross-FFI shape helpers that don't belong on the structs themselves.
//! Serde `rename` / `skip_if_none` attrs live alongside the structs in
//! `types`; reading a wire object's properties lives here.

/// A choice a wire value decodes into, by the kind its `$type` names: the
/// variants its derived codec reads.
pub trait DecodesKind {
    /// The choice's name, as its codec's refusals name it.
    const OWNER: &'static str;
    /// Whether the codec decodes a node object of kind `id` into a variant.
    fn decodes(id: crate::types::KindId) -> bool;
}

/// The refusal of a value of kind `id` that the choice `owner` decodes into
/// no variant.
#[must_use]
pub fn unknown_kind(id: crate::types::KindId, owner: &str) -> String {
    format!("unknown kind id {id} in {owner}")
}

/// `unknown_kind`, naming the kind when its grammar's name for it is known.
#[must_use]
pub fn unknown_kind_named(id: crate::types::KindId, name: Option<&str>, owner: &str) -> String {
    name.map_or_else(|| unknown_kind(id, owner), |name| format!("unknown kind id {id} ({name}) in {owner}"))
}

/// The build profile an addon reports, from the `SITTIR_BUILD_PROFILE` its
/// build was given: `release`, `gate` or `dev`, the profiles build-native
/// builds, or `None` for a build it didn't make.
///
/// # Panics
///
/// On any other name, so a `const` holding the result stops the build.
#[must_use]
pub const fn build_profile(named: Option<&'static str>) -> Option<&'static str> {
    match named {
        Some(name) if !matches!(name.as_bytes(), b"release" | b"gate" | b"dev") => {
            panic!("SITTIR_BUILD_PROFILE names a profile build-native builds: release, gate or dev")
        }
        _ => named,
    }
}

/// Owned output returned as a JavaScript string. The runtime may keep the
/// allocation for large ASCII results. Other text is decoded as UTF-8,
/// replacing invalid sequences with U+FFFD.
#[cfg(feature = "napi-bindings")]
pub struct RenderedText(pub Vec<u8>);

#[cfg(feature = "napi-bindings")]
impl ::napi::bindgen_prelude::ToNapiValue for RenderedText {
    unsafe fn to_napi_value(env: ::napi::sys::napi_env, val: Self) -> ::napi::Result<::napi::sys::napi_value> {
        // SAFETY: this fn requires `env` to be live.
        unsafe { crate::output_string::js_string(env, val.0.into()) }
    }
}

/// Copies borrowed bytes into a JavaScript string. ASCII needs no decoding.
/// Invalid UTF-8 sequences become U+FFFD.
///
/// # Safety
/// `env` must be live.
///
/// # Errors
///
/// A text longer than a JavaScript string holds, and what V8 refuses.
#[cfg(feature = "napi-bindings")]
pub unsafe fn js_string(env: ::napi::sys::napi_env, text: &[u8]) -> ::napi::Result<::napi::sys::napi_value> {
    // SAFETY: this fn requires `env` to be live.
    unsafe { crate::output_string::js_string(env, text.into()) }
}

/// Reads the property `key` of the wire object `obj`: `None` when it is
/// undefined, otherwise its value decoded as `V`. The key is a static C
/// string, which napi resolves to V8's interned string the way a derived
/// napi object reads its fields, so no key string is created per read.
///
/// # Safety
/// `obj` must be a live value in `env`.
#[cfg(feature = "napi-bindings")]
pub unsafe fn property<V: ::napi::bindgen_prelude::FromNapiValue>(
    env: ::napi::sys::napi_env,
    obj: ::napi::sys::napi_value,
    key: &'static ::std::ffi::CStr,
) -> ::napi::Result<Option<V>> {
    // SAFETY: this fn requires `obj` to be live in `env`.
    unsafe { ::napi::bindgen_prelude::get_named_property_raw(env, obj, key.as_ptr())? }
        // SAFETY: `value` was just read from `obj`, so it is live in `env`.
        .map(|value| unsafe { V::from_napi_value(env, value) })
        .transpose()
}

/// A required field, read as napi's object derive reads one: `undefined` is
/// napi's missing-field error, and a value the field's type refuses is that
/// type's error decorated with `owner` and the key.
///
/// # Safety
/// `obj` must be a live object in `env`.
#[cfg(feature = "napi-bindings")]
pub unsafe fn required<V: ::napi::bindgen_prelude::FromNapiValue>(
    env: ::napi::sys::napi_env,
    obj: ::napi::sys::napi_value,
    key: &'static ::std::ffi::CStr,
    owner: &'static str,
) -> ::napi::Result<V> {
    // SAFETY: this fn requires `obj` to be live in `env`.
    let raw = unsafe { required_raw(env, obj, key)? };
    // SAFETY: `raw` was just read from `obj`, so it is live in `env`.
    unsafe { V::from_napi_value(env, raw) }.map_err(|err| field_refusal(err, owner, key))
}

/// A required field's value, undecoded: `undefined` is napi's missing-field
/// error, which no owner decorates.
///
/// # Safety
/// `obj` must be a live object in `env`.
#[cfg(feature = "napi-bindings")]
pub unsafe fn required_raw(
    env: ::napi::sys::napi_env,
    obj: ::napi::sys::napi_value,
    key: &'static ::std::ffi::CStr,
) -> ::napi::Result<::napi::sys::napi_value> {
    // SAFETY: this fn requires `obj` to be live in `env`.
    unsafe { optional_raw(env, obj, key)? }.ok_or_else(|| ::napi::missing_field_error(key_name(key)))
}

/// An optional field's value, undecoded: `None` when it is `undefined`.
///
/// # Safety
/// `obj` must be a live object in `env`.
#[cfg(feature = "napi-bindings")]
pub unsafe fn optional_raw(
    env: ::napi::sys::napi_env,
    obj: ::napi::sys::napi_value,
    key: &'static ::std::ffi::CStr,
) -> ::napi::Result<Option<::napi::sys::napi_value>> {
    // SAFETY: this fn requires `obj` to be live in `env`.
    unsafe { ::napi::bindgen_prelude::get_named_property_raw(env, obj, key.as_ptr()) }
}

/// `err`, the refusal of the value of `owner`'s field `key`, decorated as
/// napi's object derive decorates it: `<reason> on <owner>.<key>`.
#[cfg(feature = "napi-bindings")]
#[must_use]
pub fn field_refusal(err: ::napi::Error, owner: &str, key: &'static ::std::ffi::CStr) -> ::napi::Error {
    if owner.is_empty() { err } else { ::napi::decorate_field_error(err, owner, key_name(key)) }
}

/// A required whole-number field: read as a double, as `required` reads
/// one, and narrowed by `napi_engine::checked_whole`, which names the field
/// in its refusal.
///
/// # Safety
/// `obj` must be a live object in `env`.
#[cfg(feature = "napi-bindings")]
pub unsafe fn required_whole<T: TryFrom<u64>>(
    env: ::napi::sys::napi_env,
    obj: ::napi::sys::napi_value,
    key: &'static ::std::ffi::CStr,
    owner: &'static str,
) -> ::napi::Result<T> {
    // SAFETY: this fn requires `obj` to be live in `env`.
    let value: f64 = unsafe { required(env, obj, key, owner)? };
    crate::napi_engine::checked_whole(value, Field(owner, key))
}

/// An optional whole-number field (`required_whole`): `None` when it is
/// undefined.
///
/// # Safety
/// `obj` must be a live object in `env`.
#[cfg(feature = "napi-bindings")]
pub unsafe fn property_whole<T: TryFrom<u64>>(
    env: ::napi::sys::napi_env,
    obj: ::napi::sys::napi_value,
    key: &'static ::std::ffi::CStr,
    owner: &'static str,
) -> ::napi::Result<Option<T>> {
    // SAFETY: this fn requires `obj` to be live in `env`.
    unsafe { property::<f64>(env, obj, key)? }.map(|value| crate::napi_engine::checked_whole(value, Field(owner, key))).transpose()
}

/// A field's name in a refusal: its owner and key.
#[cfg(feature = "napi-bindings")]
struct Field(&'static str, &'static ::std::ffi::CStr);

#[cfg(feature = "napi-bindings")]
impl ::std::fmt::Display for Field {
    fn fmt(&self, f: &mut ::std::fmt::Formatter<'_>) -> ::std::fmt::Result {
        write!(f, "{} `{}`", self.0, key_name(self.1))
    }
}

/// An optional field, read as napi's object derive reads one: `undefined` is
/// absent, and every other value goes to the field's type, `null` included.
///
/// # Safety
/// `obj` must be a live object in `env`.
#[cfg(feature = "napi-bindings")]
pub unsafe fn optional<V: ::napi::bindgen_prelude::FromNapiValue>(
    env: ::napi::sys::napi_env,
    obj: ::napi::sys::napi_value,
    key: &'static ::std::ffi::CStr,
    owner: &'static str,
) -> ::napi::Result<Option<V>> {
    // SAFETY: this fn requires `obj` to be live in `env`.
    unsafe { optional_raw(env, obj, key)? }
        // SAFETY: `raw` was just read from `obj`, so it is live in `env`.
        .map(|raw| unsafe { V::from_napi_value(env, raw) }.map_err(|err| field_refusal(err, owner, key)))
        .transpose()
}

/// A presence slot: `undefined` is its default, `false` for a boolean slot
/// and 0 for a count slot, and every other value goes to its type's decoder.
///
/// # Safety
/// `obj` must be a live object in `env`.
#[cfg(feature = "napi-bindings")]
pub unsafe fn presence<V: ::napi::bindgen_prelude::FromNapiValue + Default>(
    env: ::napi::sys::napi_env,
    obj: ::napi::sys::napi_value,
    key: &'static ::std::ffi::CStr,
    owner: &'static str,
) -> ::napi::Result<V> {
    // SAFETY: this fn requires `obj` to be live in `env`.
    Ok(unsafe { optional::<V>(env, obj, key, owner)? }.unwrap_or_default())
}

/// A required slot of a token interior: read as `required` reads one, save
/// where the object leaves it out and gives the token's whole text
/// (`$verbatim`), a text no form of the kind spells: there it is the type's
/// default, as hydration leaves it.
///
/// # Safety
/// `obj` must be a live object in `env`.
#[cfg(feature = "napi-bindings")]
pub unsafe fn interior<V: ::napi::bindgen_prelude::FromNapiValue + Default>(
    env: ::napi::sys::napi_env,
    obj: ::napi::sys::napi_value,
    key: &'static ::std::ffi::CStr,
    owner: &'static str,
) -> ::napi::Result<V> {
    // SAFETY: this fn requires `obj` to be live in `env`.
    if let Some(value) = unsafe { optional(env, obj, key, owner)? } {
        return Ok(value);
    }
    // SAFETY: as above.
    if unsafe { optional_raw(env, obj, c"$verbatim")? }.is_some() { Ok(V::default()) } else { Err(::napi::missing_field_error(key_name(key))) }
}

/// A count slot: read as a double, as `optional` reads a field, and narrowed
/// to `u32` by `napi_engine::checked_whole`; `undefined` is 0, and a count
/// below `least`, 1 for a keyword the grammar repeats at least once, is
/// refused.
///
/// # Safety
/// `obj` must be a live object in `env`.
#[cfg(feature = "napi-bindings")]
pub unsafe fn count(
    env: ::napi::sys::napi_env,
    obj: ::napi::sys::napi_value,
    key: &'static ::std::ffi::CStr,
    owner: &'static str,
    least: u32,
) -> ::napi::Result<u32> {
    // SAFETY: this fn requires `obj` to be live in `env`.
    let count = match unsafe { optional::<f64>(env, obj, key, owner)? } {
        Some(value) => crate::napi_engine::checked_whole::<u32>(value, Field(owner, key))?,
        None => 0,
    };
    if count < least {
        return Err(::napi::Error::from_reason(format!("{} takes a whole number of at least {least}, not {count}", Field(owner, key))));
    }
    Ok(count)
}

/// The object a struct decodes from, taken as napi's object derive takes it.
///
/// # Safety
/// `value` must be a live value in `env`.
#[cfg(feature = "napi-bindings")]
pub unsafe fn object(env: ::napi::sys::napi_env, value: ::napi::sys::napi_value) -> ::napi::Result<::napi::sys::napi_value> {
    // SAFETY: this fn requires `value` to be live in `env`.
    let obj = unsafe { <::napi::bindgen_prelude::Object as ::napi::bindgen_prelude::FromNapiValue>::from_napi_value(env, value)? };
    Ok(::napi::JsValue::raw(&obj))
}

/// A new object holding `fields`, defined in one call.
///
/// # Safety
/// Every value must be live in `env`.
#[cfg(feature = "napi-bindings")]
pub unsafe fn object_with(
    env: ::napi::sys::napi_env,
    fields: &[(&::std::ffi::CStr, ::napi::sys::napi_value)],
) -> ::napi::Result<::napi::sys::napi_value> {
    // SAFETY: this fn requires every value to be live in `env`.
    unsafe { object_from(env, fields.iter().copied()) }
}

/// One entry of `object_with_present` or `define_present`: `key` with
/// `value` encoded, or `None` when `value` is absent.
///
/// # Safety
/// `env` must be live.
#[cfg(feature = "napi-bindings")]
pub unsafe fn present<V: ::napi::bindgen_prelude::ToNapiValue>(
    env: ::napi::sys::napi_env,
    key: &'static ::std::ffi::CStr,
    value: Option<V>,
) -> ::napi::Result<Option<(&'static ::std::ffi::CStr, ::napi::sys::napi_value)>> {
    // SAFETY: this fn requires `env` to be live.
    present_with(key, value, |value| unsafe { V::to_napi_value(env, value) })
}

/// One entry of `object_with_present` or `define_present`: `key` with
/// `value` encoded by `encode`, or `None` when `value` is absent.
#[cfg(feature = "napi-bindings")]
pub fn present_with<V>(
    key: &'static ::std::ffi::CStr,
    value: Option<V>,
    encode: impl FnOnce(V) -> ::napi::Result<::napi::sys::napi_value>,
) -> ::napi::Result<Option<(&'static ::std::ffi::CStr, ::napi::sys::napi_value)>> {
    value.map(|value| Ok((key, encode(value)?))).transpose()
}

/// A new object holding the fields of `fields` that are present, in their
/// order, defined in one call: a struct's fields in declaration order, an
/// absent optional one left out.
///
/// # Safety
/// Every present value must be live in `env`.
#[cfg(feature = "napi-bindings")]
pub unsafe fn object_with_present(
    env: ::napi::sys::napi_env,
    fields: &[Option<(&::std::ffi::CStr, ::napi::sys::napi_value)>],
) -> ::napi::Result<::napi::sys::napi_value> {
    // SAFETY: this fn requires every value to be live in `env`.
    unsafe { object_from(env, fields.iter().flatten().copied()) }
}

/// Defines the fields of `fields` that are present on the existing object
/// `obj`, in their order, in one call.
///
/// # Safety
/// `obj` and every present value must be live in `env`.
#[cfg(feature = "napi-bindings")]
pub unsafe fn define_present(
    env: ::napi::sys::napi_env,
    obj: ::napi::sys::napi_value,
    fields: &[Option<(&::std::ffi::CStr, ::napi::sys::napi_value)>],
) -> ::napi::Result<()> {
    let descriptors = descriptors(fields.iter().flatten().copied());
    if descriptors.is_empty() {
        return Ok(());
    }
    ::napi::check_status!(
        // SAFETY: this fn requires `obj` and every present value to be live in `env`.
        unsafe { ::napi::sys::napi_define_properties(env, obj, descriptors.len(), descriptors.as_ptr()) },
        "failed to define the object's fields"
    )
}

#[cfg(feature = "napi-bindings")]
unsafe fn object_from<'k>(
    env: ::napi::sys::napi_env,
    fields: impl Iterator<Item = (&'k ::std::ffi::CStr, ::napi::sys::napi_value)>,
) -> ::napi::Result<::napi::sys::napi_value> {
    // SAFETY: its callers, `object_with` and `object_with_present`, require every value to be live in `env`.
    unsafe { ::napi::bindgen_prelude::create_object_with_properties(env, &descriptors(fields)) }
}

/// Each field as a plain data property: writable, enumerable and
/// configurable, the property an assignment creates.
#[cfg(feature = "napi-bindings")]
fn descriptors<'k>(
    fields: impl Iterator<Item = (&'k ::std::ffi::CStr, ::napi::sys::napi_value)>,
) -> Vec<::napi::sys::napi_property_descriptor> {
    use ::napi::bindgen_prelude::sys::{napi_property_descriptor, PropertyAttributes};
    fields
        .map(|(key, value)| napi_property_descriptor {
            utf8name: key.as_ptr(),
            name: ::std::ptr::null_mut(),
            method: None,
            getter: None,
            setter: None,
            value,
            attributes: PropertyAttributes::writable | PropertyAttributes::enumerable | PropertyAttributes::configurable,
            data: ::std::ptr::null_mut(),
        })
        .collect()
}

#[cfg(feature = "napi-bindings")]
fn key_name(key: &'static ::std::ffi::CStr) -> &'static str {
    key.to_str().unwrap_or("")
}

#[cfg(test)]
mod tests {
    use super::build_profile;

    #[test]
    fn a_profile_build_native_builds_or_none_is_reported_as_named() {
        for named in [Some("release"), Some("gate"), Some("dev"), None] {
            assert_eq!(build_profile(named), named);
        }
    }

    #[test]
    #[should_panic(expected = "SITTIR_BUILD_PROFILE names a profile build-native builds: release, gate or dev")]
    fn any_other_name_is_refused() {
        let _ = build_profile(Some("debug"));
    }
}
