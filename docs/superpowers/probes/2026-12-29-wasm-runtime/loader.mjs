import { instantiateNapiModule, createContext, WASI, emnapiAsyncWorkPlugin, emnapiTSFNPlugin } from "@napi-rs/wasm-runtime";

// A worker owns one grammar instance. Never publish a partially initialized binding.
let active;
export function getActiveBackend() {
  if (!active) throw new Error('Semmetree Wasm is not initialized');
  return active;
}
export function refuse() {
  throw new Error('File and process operations are unavailable in the Wasm worker');
}
export async function initialize(bytes, expectedHash) {
  if (active) throw new Error('A grammar is already initialized in this worker');
  const wasm = await WebAssembly.compile(bytes);
  const memory = new WebAssembly.Memory({ initial: 2048, maximum: 32768 });
  const wasi = new WASI({ version: 'preview1', args: [], env: {}, preopens: {} });
  const { instance, napiModule } = await instantiateNapiModule(wasm, {
    context: createContext(),
    plugins: [emnapiAsyncWorkPlugin, emnapiTSFNPlugin],
    wasi,
    overwriteImports(imports) {
      Object.assign(imports.env, imports.napi, imports.emnapi);
      imports.env.memory = memory;
      // Web Crypto accepts only fixed buffers, up to 65,536 bytes per request.
      imports.wasi_snapshot_preview1.random_get = (ptr, len) => {
        const dest = new Uint8Array(memory.buffer, ptr >>> 0, len >>> 0);
        for (let i = 0; i < dest.length; i += 65536) {
          dest.set(crypto.getRandomValues(new Uint8Array(Math.min(65536, dest.length - i))), i);
        }
        return 0;
      };
      return imports;
    },
    beforeInit({ instance }) {
      for (const [name, fn] of Object.entries(instance.exports)) {
        if (name.startsWith('__napi_register__')) fn();
      }
    }
  });
  const native = liveBindings(napiModule.exports, napiModule.emnapi, memory);
  const engine = native.SemmetreeEngine ? new native.SemmetreeEngine() : undefined;
  try {
    for (const [field, expected, actual] of [
      ['render hash', expectedHash, engine ? engine.renderModuleHash : native.renderModuleHash()],
      ['render ABI', 28, engine ? engine.nativeRenderNodeAbi : native.nativeRenderNodeAbi()],
      ['record codec', 17, native.RECORD_CODEC_VERSION]
    ]) {
      if (expected !== actual) throw new Error(field + ' expected ' + expected + ', got ' + actual);
    }
  } finally {
    engine?.dispose();
  }
  active = Object.freeze({ name: 'native', hashMatch: true, native });
  return { memory: instance.exports.memory ?? memory, exported: Object.keys(napiModule.exports).sort() };
}

function liveBindings(native, emnapi, memory) {
  // A pooled N-API buffer can outlive a chunk. Give JS a detachable buffer per
  // handout. Any alias keeps the owner alive, but the registry alone cannot.
  const owners = new WeakMap();
  const copies = new WeakMap();
  const live = new Set();
  function expose(result, engine, chunk) {
    for (const [field, view] of Object.entries(result)) {
      if (!ArrayBuffer.isView(view) || !view.byteLength) continue;
      const owner = view.buffer;
      let copy = copies.get(owner)?.deref();
      if (!copy) {
        const { address, runtimeAllocated } = emnapi.getMemoryAddress(owner);
        if (!address || runtimeAllocated || owner === memory.buffer) throw Error('Expected an external arena buffer');
        copy = memory.buffer.slice(address, address + owner.byteLength);
        const ref = new WeakRef(copy);
        owners.set(copy, { owner, address, engine: new WeakRef(engine), chunk, field });
        copies.set(owner, ref);
        live.add(ref);
      }
      result[field] = new view.constructor(copy, view.byteOffset, view.length);
    }
  }
  // The worker calls Rust synchronously. Always take the current memory.buffer
  // because a call can grow memory. Retire old views before exposing replacements.
  function sync(toWasm, engine, freed, sealed) {
    const released = freed?.length ? new Set(freed) : undefined;
    for (const ref of live) {
      const copy = ref.deref();
      if (!copy) {
        live.delete(ref);
        continue;
      }
      const record = owners.get(copy);
      const { owner, address, chunk, field } = record;
      const replaced = sealed !== undefined && sealed === chunk && field === 'meta';
      const retired = (replaced || released?.has(chunk)) && record.engine.deref() === engine;
      if (!owner.byteLength || !copy.byteLength || retired) {
        live.delete(ref);
        copies.delete(owner);
        owners.delete(copy);
        if (copy.byteLength) copy.transfer(0);
        continue;
      }
      const js = new Uint8Array(copy);
      const wasm = new Uint8Array(memory.buffer, address, js.length);
      if (toWasm) wasm.set(js);
      else js.set(wasm);
    }
  }
  function wrap(fn) {
    return function (...args) {
      sync(true);
      let result;
      try {
        result = fn.apply(this, args);
      } finally {
        sync(false, args[0], fn === native.arenaRelease ? result : result?.freed, result?.sealed?.chunk);
      }
      // Builders return the chunk number. A read takes it as the second argument.
      if (Number.isInteger(result?.allocation)) {
        expose(result, args[0], result.chunk ?? args[1]);
        if (result.sealed) expose(result.sealed, args[0], result.sealed.chunk);
      }
      return result;
    };
  }
  const binding = { ...native };
  for (const [name, fn] of Object.entries(native)) {
    if (typeof fn === 'function' && name !== 'SemmetreeEngine') binding[name] = wrap(fn);
  }
  binding.writeText = binding.renderToFile = binding.arenaRenderToFile = refuse;
  const proto = binding.SemmetreeEngine?.prototype ?? binding;
  const { readSource } = proto;
  proto.readSource = function (input, ...rest) {
    if (typeof input === 'string') return refuse();
    return readSource.call(this, input, ...rest);
  };
  if (proto === binding) return binding;
  for (const [name, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(proto))) {
    if (name !== 'constructor' && typeof descriptor.value === 'function') {
      Object.defineProperty(proto, name, { ...descriptor, value: wrap(descriptor.value) });
    }
  }
  return binding;
}
