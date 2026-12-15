import { GENERATED_HEADER } from '../util/generated-source.ts';
import { NATIVE_LOADER, nativeBinaryName, nativePlatformPackage } from '@sittir/model/grammars';
import { NATIVE_RENDER_NODE_ABI } from './native-crate.ts';
import type { BackendEmitInput } from './inputs/engine-modules.ts';

export interface EmitGrammarRuntimeConfig {
	grammar: string;
}

export function backendEmitInput({ grammar }: EmitGrammarRuntimeConfig): BackendEmitInput {
	return {
		grammar,
		loader: NATIVE_LOADER,
		binaryName: nativeBinaryName(grammar),
		platformPackage: nativePlatformPackage(grammar),
		renderNodeAbi: NATIVE_RENDER_NODE_ABI
	};
}

export function backendText(input: BackendEmitInput): string {
	const { grammar } = input;
	return `${GENERATED_HEADER}
/**
 * Backend selection. Loads the grammar-local \`sittir-${grammar}\` native build
 * and checks its render-module hash and node ABI against this package.
 *
 * The selection runs once per module load, is cached as a module-local
 * singleton, never retries, and is reference-stable across the process
 * lifetime. A native load failure is recorded as the \`js\` status (there is
 * no JS engine behind it; \`createRenderEngine\` throws on it); consumers see
 * the decision via \`getActiveBackend()\` and
 * optionally via the \`SITTIR_BACKEND_DEBUG\` stderr nudge.
 */

import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { nativeLoadFailure, recordLoadedEngine } from '@sittir/common/engine';
import type {
	JsBackendStatusLike,
	NativeBackendStatusLike,
	NativeEngineInstance,
	NativeModuleLike
} from '@sittir/common/engine';
import { RENDER_MODULE_HASH } from './hash.js';

const NATIVE_RENDER_NODE_ABI = ${input.renderNodeAbi};

/** Which backend is currently serving render/read/splice. */
export type BackendName = 'native' | 'js';
/** User-facing backend choices. \`auto\` is the default policy. */
export type BackendChoice = 'auto' | 'native' | 'wasm' | 'js';

export type NativeBackendStatus = NativeBackendStatusLike<NativeModule> & {
	readonly hashMatch: true;
};

export type JsBackendStatus = JsBackendStatusLike & {
	readonly reason: string;
};

/** Result of a backend selection. Frozen; consumers cannot mutate. */
export type BackendStatus = NativeBackendStatus | JsBackendStatus;

/**
 * Structural shape of the grammar-local \`sittir-${grammar}\` native module: its
 * \`SittirEngine\` class and its functions. Declared locally
 * (not imported) so the package type-checks even when the native package is
 * not installed.
 */
export interface NativeEngine extends NativeEngineInstance {
	readonly renderModuleHash: string;
	readonly nativeRenderNodeAbi: number;
	findAndRead(source: string, pattern: string): string;
}

export interface NativeModule extends NativeModuleLike<unknown, NativeEngine> {
	SittirEngine: new (options?: { options?: object }) => NativeEngine;
}

/**
 * Module-local singleton cache. Computed once on first call and then
 * returned by-reference for the rest of the process lifetime: never
 * retried, reference-stable.
 */
let cached: BackendStatus | null = null;

/** Fires only once across the process lifetime; see emitDebug. */
let debugEmitted = false;

/** Package identifier baked into the \`SITTIR_BACKEND_DEBUG\` log line. */
const PACKAGE_ID = 'sittir/${grammar}';

/** The native loader this package ships beside its binaries, at the same depth from \`src/\` and \`dist/\`. */
const NATIVE_MODULE_PATH = fileURLToPath(new URL('../native/${input.loader}', import.meta.url));

function createJsStatus(reason: string, hashMatch?: false): JsBackendStatus {
	if (hashMatch === false) {
		return Object.freeze({ name: 'js', reason, hashMatch: false });
	}
	return Object.freeze({ name: 'js', reason });
}

function createNativeStatus(native: NativeModule): NativeBackendStatus {
	return Object.freeze({ name: 'native', hashMatch: true, native });
}

/**
 * Emit the \`SITTIR_BACKEND_DEBUG\` stderr line exactly once per process
 * lifetime. Guarded by both the env var and the module-scoped flag so
 * repeat \`getActiveBackend()\` calls after the singleton is cached do
 * not re-emit.
 */
function emitDebug(status: BackendStatus): void {
	if (debugEmitted) return;
	if (!process.env.SITTIR_BACKEND_DEBUG) return;
	debugEmitted = true;
	const suffix = status.name === 'js' ? \`, reason = \${status.reason}\` : '';
	try {
		process.stderr.write(\`\${PACKAGE_ID}: backend = \${status.name}\${suffix}\\n\`);
	} catch {
		// Never throw on stderr write failure.
	}
}

/**
 * Attempt to \`require\` the grammar-local native build. Uses
 * \`createRequire(import.meta.url)\` so ESM consumers can still resolve
 * CJS native backends. Returns either the loaded module or a status
 * object carrying the fallback reason.
 */
function tryLoadNative(): NativeModule | { reason: string } {
	try {
		const req = createRequire(import.meta.url);
		const mod = req(NATIVE_MODULE_PATH) as NativeModule;
		recordLoadedEngine(mod);
		return mod;
	} catch (err) {
		return {
			reason: nativeLoadFailure(
				{
					packageName: '@sittir/${grammar}',
					binaryName: '${input.binaryName}',
					platformPackage: '${input.platformPackage}',
					dir: dirname(NATIVE_MODULE_PATH)
				},
				err
			)
		};
	}
}

/**
 * Run the native load + hash-compare algorithm. Any failure yields the
 * \`js\` status; the reason field carries enough context for the
 * \`SITTIR_BACKEND_DEBUG\` nudge and programmatic inspection via
 * \`getActiveBackend()\`.
 *
 * \`SITTIR_BACKEND\` forced-selection:
 *   - \`js\`: skip the native load entirely; status.reason
 *     records the override.
 *   - \`wasm\`: reserved grammar-local backend choice. Until the
 *     package ships a WASM engine, status.reason records the request
 *     and the language package serves the JS backend.
 *   - \`native\`: disable the silent fall-back; any native-load or
 *     hash-mismatch failure throws loudly so CI parity-diffing
 *     runs fail visibly.
 *   - unset / any other value: default try-native-else-JS flow.
 */
function computeBackend(): BackendStatus {
	const forced = process.env.SITTIR_BACKEND;
	if (forced === 'js') {
		return createJsStatus('forced by SITTIR_BACKEND=js');
	}
	if (forced === 'wasm') {
		return createJsStatus('forced by SITTIR_BACKEND=wasm, but @sittir/${grammar} does not package a WASM backend yet');
	}

	const loaded = tryLoadNative();
	if ('reason' in loaded) {
		if (forced === 'native') {
			throw new Error(\`SITTIR_BACKEND=native but native engine unavailable \\u2014 \${loaded.reason}\`);
		}
		return createJsStatus(loaded.reason);
	}

	let hashMatch: boolean;
	let nativeHash: string;
	let nativeRenderNodeAbi: number;
	try {
		const engine = new loaded.SittirEngine();
		nativeHash = engine.renderModuleHash;
		nativeRenderNodeAbi = engine.nativeRenderNodeAbi;
		hashMatch = nativeHash.toLowerCase() === RENDER_MODULE_HASH.toLowerCase();
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err);
		if (forced === 'native') {
			throw new Error(\`SITTIR_BACKEND=native but native-engine error at init: \${message}\`);
		}
		return createJsStatus(\`native-engine error at init: \${message}\`);
	}

	if (!hashMatch) {
		if (forced === 'native') {
			throw new Error(
				\`SITTIR_BACKEND=native but render-module hash mismatch (native=\${nativeHash}, js=\${RENDER_MODULE_HASH})\`
			);
		}
		return createJsStatus('render-module hash mismatch', false);
	}

	if (nativeRenderNodeAbi !== NATIVE_RENDER_NODE_ABI) {
		if (forced === 'native') {
			throw new Error(
				\`SITTIR_BACKEND=native but native render node ABI mismatch (native=\${String(nativeRenderNodeAbi)}, js=\${NATIVE_RENDER_NODE_ABI})\`
			);
		}
		return createJsStatus('native render node ABI mismatch');
	}

	return createNativeStatus(loaded);
}

/**
 * Return the active backend for this package. Safe to call from any
 * consumer code path; it never throws, never writes to stdout, writes
 * at most one line to stderr across the process lifetime (gated on
 * \`SITTIR_BACKEND_DEBUG\`).
 */
export function getActiveBackend(): BackendStatus {
	if (cached !== null) return cached;
	cached = computeBackend();
	emitDebug(cached);
	return cached;
}
`;
}
