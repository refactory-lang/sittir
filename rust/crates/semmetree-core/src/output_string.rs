use std::{borrow::Cow, ffi::c_void, ptr};

use napi::{sys, Result};

const MIN_EXTERNAL_BYTES: usize = 4 * 1024;

/// Creates a JavaScript string from UTF-8 bytes. Only owned ASCII can
/// outlive this call unchanged as a Latin-1 string.
///
/// # Safety
/// `env` must be live on the calling thread.
pub(crate) unsafe fn js_string(env: sys::napi_env, text: Cow<'_, [u8]>) -> Result<sys::napi_value> {
    let len = isize::try_from(text.len())
        .map_err(|_| napi::Error::from_reason("a text longer than a JavaScript string holds"))?;
    let mut out = ptr::null_mut();
    let result = &raw mut out;
    deliver(
        text,
        |data, hint| {
            let mut copied = false;
            // SAFETY: env is live. The hint owns all len ASCII bytes until
            // release, which may run before this call returns.
            unsafe {
                sys::node_api_create_external_string_latin1(
                    env,
                    data.cast(),
                    len,
                    Some(release),
                    hint,
                    result,
                    &raw mut copied,
                )
            }
        },
        // SAFETY: env is live and both functions copy all len bytes before returning.
        |bytes, ascii| unsafe {
            if ascii {
                sys::napi_create_string_latin1(env, bytes.as_ptr().cast(), len, result)
            } else {
                sys::napi_create_string_utf8(env, bytes.as_ptr().cast(), len, result)
            }
        },
    )?;
    Ok(out)
}

fn deliver(
    text: Cow<'_, [u8]>,
    external: impl FnOnce(*const u8, *mut c_void) -> sys::napi_status,
    copy: impl FnOnce(&[u8], bool) -> sys::napi_status,
) -> Result<()> {
    let ascii = text.is_ascii();
    let text = match text {
        Cow::Owned(mut bytes) if ascii && bytes.len() >= MIN_EXTERNAL_BYTES => {
            // A worker can unload its addon before the host releases the string.
            #[cfg(not(target_family = "wasm"))]
            napi::bindgen_prelude::retain_current_module_for_unload_safety();
            if bytes.capacity() - bytes.len() >= bytes.len() / 4 {
                bytes.shrink_to_fit();
            }
            let data = bytes.as_ptr();
            let hint = Box::into_raw(Box::new(bytes));
            let status = external(data, hint.cast());
            if status == sys::Status::napi_ok {
                return Ok(());
            }
            // SAFETY: Node-API takes ownership only on success. On failure
            // no finalizer runs, so we still own this exact allocation.
            let bytes = unsafe { Box::from_raw(hint) };
            if status != sys::Status::napi_no_external_buffers_allowed {
                return Err(napi::Error::new(
                    napi::Status::from(status),
                    "Failed to create external Latin-1 string",
                ));
            }
            Cow::Owned(*bytes)
        }
        text => text,
    };
    napi::check_status!(copy(&text, ascii))
}

unsafe extern "C" fn release(_: sys::node_api_basic_env, _: *mut c_void, hint: *mut c_void) {
    // SAFETY: Node-API passes the original hint exactly once, either after
    // copying or when the string is collected, including during shutdown.
    drop(unsafe { Box::from_raw(hint.cast::<Vec<u8>>()) });
}

#[cfg(test)]
mod tests {
    use super::*;
    use sys::Status::{napi_generic_failure, napi_no_external_buffers_allowed, napi_ok};

    #[test]
    fn copies_borrowed_short_and_non_ascii_text() {
        let large = vec![b'x'; MIN_EXTERNAL_BYTES];
        let mut invalid = large.clone();
        invalid.push(0xff);
        for (text, ascii) in [
            (Cow::Borrowed(large.as_slice()), true),
            (Cow::Owned(Vec::new()), true),
            (Cow::Owned(vec![0; MIN_EXTERNAL_BYTES - 1]), true),
            (Cow::Owned("é🎉".repeat(MIN_EXTERNAL_BYTES).into_bytes()), false),
            (Cow::Owned(invalid), false),
        ] {
            let original = text.as_ptr();
            deliver(
                text,
                |_, _| panic!("unexpected external string"),
                |bytes, latin1| {
                    assert_eq!(bytes.as_ptr(), original);
                    assert_eq!(latin1, ascii);
                    napi_ok
                },
            )
            .unwrap();
        }
    }

    #[test]
    fn an_external_string_can_release_its_bytes_immediately_or_later() {
        for immediate in [true, false] {
            let bytes = vec![0; MIN_EXTERNAL_BYTES];
            let original = bytes.as_ptr();
            let mut retained = None;
            deliver(
                Cow::Owned(bytes),
                |data, hint| {
                    assert_eq!(data, original);
                    if immediate {
                        // SAFETY: this simulates the runtime copying the string.
                        unsafe { release(ptr::null_mut(), data.cast_mut().cast(), hint) };
                    } else {
                        retained = Some((data, hint));
                    }
                    napi_ok
                },
                |_, _| panic!("unexpected second copy"),
            )
            .unwrap();
            if let Some((data, hint)) = retained {
                // SAFETY: the runtime still owns the allocation until this sole release.
                unsafe {
                    assert_eq!(*data.add(MIN_EXTERNAL_BYTES - 1), 0);
                    release(ptr::null_mut(), data.cast_mut().cast(), hint);
                }
            }
        }
    }

    #[cfg(not(target_family = "wasm"))]
    #[test]
    fn a_handover_pins_the_addon_and_releases_spare_capacity() {
        let mut bytes = Vec::with_capacity(MIN_EXTERNAL_BYTES * 2);
        bytes.resize(MIN_EXTERNAL_BYTES, b'x');
        let before = napi::bindgen_prelude::module_retention_requests();
        deliver(
            Cow::Owned(bytes),
            |data, hint| {
                // SAFETY: the simulated host owns the live allocation until release.
                let capacity = unsafe { (*hint.cast::<Vec<u8>>()).capacity() };
                // SAFETY: the simulated host returns the original pointer and hint once.
                unsafe { release(ptr::null_mut(), data.cast_mut().cast(), hint) };
                assert_eq!(capacity, MIN_EXTERNAL_BYTES);
                assert!(napi::bindgen_prelude::module_retention_requests() > before);
                napi_ok
            },
            |_, _| panic!("unexpected copy"),
        )
        .unwrap();
    }

    #[test]
    fn only_a_runtime_refusing_external_buffers_gets_a_copy() {
        let bytes = vec![b'x'; MIN_EXTERNAL_BYTES];
        let original = bytes.as_ptr();
        deliver(
            Cow::Owned(bytes),
            |_, _| napi_no_external_buffers_allowed,
            |bytes, ascii| {
                assert!(ascii);
                assert_eq!(bytes.as_ptr(), original);
                napi_ok
            },
        )
        .unwrap();
        let err = deliver(
            Cow::Owned(vec![b'x'; MIN_EXTERNAL_BYTES]),
            |_, _| napi_generic_failure,
            |_, _| panic!("unexpected retry"),
        )
        .unwrap_err();
        assert_eq!(err.status, napi::Status::GenericFailure);
    }
}
