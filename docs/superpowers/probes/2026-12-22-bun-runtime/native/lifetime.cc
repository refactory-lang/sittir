#define NAPI_VERSION 10
#include <node_api.h>
#include <atomic>
#include <cerrno>
#include <cstdint>
#include <cstdio>
#include <cstdlib>

namespace {
constexpr size_t bytes = 4096;
constexpr unsigned trials = 128;
std::atomic<bool> finalized[trials + 1]{};
thread_local bool detaching = false;

struct Slot {
  napi_ref pin = nullptr;
  unsigned sequence = 0;
};

void event(const char* what, unsigned id) {
  // Node makes a piped stderr non-blocking, so a full pipe would lose the event.
  while (std::fprintf(stderr, "buffer-probe %s %u\n", what, id) < 0 && errno == EAGAIN) std::clearerr(stderr);
}

napi_value fail(napi_env env, const char* message) {
  napi_throw_error(env, nullptr, message);
  return nullptr;
}

#define CHECK(call) do { if ((call) != napi_ok) return fail(env, #call); } while (0)

void release(napi_env, void* data, void* hint) {
  const auto id = static_cast<unsigned>(reinterpret_cast<uintptr_t>(hint));
  if (finalized[id].exchange(true)) {
    event("duplicate", id);
    return;
  }
  std::free(data);
  if (detaching) event("inline", id);
  event("free", id);
}

void cleanup(void* data) {
  auto* slot = static_cast<Slot*>(data);
  event("cleanup", slot->pin ? 1 : 0);
  delete slot;
}

napi_value allocate(napi_env env, napi_callback_info info) {
  void* state;
  CHECK(napi_get_cb_info(env, info, nullptr, nullptr, nullptr, &state));
  auto& slot = *static_cast<Slot*>(state);
  if (slot.pin || slot.sequence >= trials) return fail(env, "slot unavailable");
  const auto id = ++slot.sequence;
  void* data = std::calloc(1, bytes);
  if (!data) return fail(env, "allocation failed");
  napi_value buffer;
  const auto hint = reinterpret_cast<void*>(static_cast<uintptr_t>(id));
  if (napi_create_external_arraybuffer(env, data, bytes, release, hint, &buffer) != napi_ok) {
    std::free(data);
    return fail(env, "napi_create_external_arraybuffer");
  }
  event("export", id);
  CHECK(napi_create_reference(env, buffer, 1, &slot.pin));
  return buffer;
}

napi_value borrow(napi_env env, napi_callback_info info) {
  void* state;
  CHECK(napi_get_cb_info(env, info, nullptr, nullptr, nullptr, &state));
  auto& slot = *static_cast<Slot*>(state);
  if (!slot.pin || finalized[slot.sequence]) return fail(env, "slot unavailable");
  napi_value buffer;
  CHECK(napi_get_reference_value(env, slot.pin, &buffer));
  if (!buffer) return fail(env, "strong reference lost");
  void* data;
  size_t length;
  CHECK(napi_get_arraybuffer_info(env, buffer, &data, &length));
  if (!data || length != bytes || *static_cast<unsigned char*>(data) != 0xa5)
    return fail(env, "invalid buffer or lost write");
  return buffer;
}

napi_value retire(napi_env env, napi_callback_info info) {
  void* state;
  CHECK(napi_get_cb_info(env, info, nullptr, nullptr, nullptr, &state));
  auto& slot = *static_cast<Slot*>(state);
  if (!slot.pin) return fail(env, "slot unavailable");
  napi_value buffer;
  CHECK(napi_get_reference_value(env, slot.pin, &buffer));
  if (!buffer) return fail(env, "strong reference lost");
  detaching = true;
  const auto status = napi_detach_arraybuffer(env, buffer);
  detaching = false;
  if (status != napi_ok) return fail(env, "napi_detach_arraybuffer");
  bool detached;
  CHECK(napi_is_detached_arraybuffer(env, buffer, &detached));
  if (!detached) return fail(env, "buffer still attached");
  CHECK(napi_delete_reference(env, slot.pin));
  slot.pin = nullptr;
  event("retired", slot.sequence);
  return nullptr;
}
}

NAPI_MODULE_INIT() {
  uint32_t version;
  CHECK(napi_get_version(env, &version));
  if (version < 10) return fail(env, "Node-API 10 required");
  auto* slot = new Slot;
  if (napi_add_env_cleanup_hook(env, cleanup, slot) != napi_ok) {
    delete slot;
    return fail(env, "napi_add_env_cleanup_hook");
  }
  const napi_property_descriptor api[] = {
    {"allocate", nullptr, allocate, nullptr, nullptr, nullptr, napi_default, slot},
    {"borrow", nullptr, borrow, nullptr, nullptr, nullptr, napi_default, slot},
    {"retire", nullptr, retire, nullptr, nullptr, nullptr, napi_default, slot}
  };
  CHECK(napi_define_properties(env, exports, 3, api));
  return exports;
}
