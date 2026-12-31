import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Check failure before any handles are published, followed by a clean retry.
const load = name => resolve(process.argv[2], name);
const { execute } = await import(pathToFileURL(load('regex.mjs')));
await assert.rejects(execute(new Uint8Array(4)), WebAssembly.CompileError);
await assert.rejects(execute(await readFile(load('scm.wasm'))), /render hash expected .* got /);
const bytes = await readFile(load('regex.wasm'));
const { results } = await execute(bytes);
assert.deepEqual(results.map(r => r.nodeStorage), ['object', 'arena']);
await assert.rejects(execute(bytes), /already initialized/);
console.log('Malformed module, wrong grammar, retry and duplicate initialization passed');
