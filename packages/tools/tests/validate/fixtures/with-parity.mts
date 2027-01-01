// Run with `node --import tsx with-parity.mts <grammar> <default|runtime>`,
// then optionally the occurrences per kind and, as JSON, the steps not to make,
// each with the refusal to print for it, for which it begins an edit and gives
// it up, since an edit that is refused has let go what waited for it:
// runs one sequence of `$with` edits over the grammar's corpus in an arena
// engine of the given structure checking, and prints one JSON line per step
// with a digest of the built arena after it (the words and bytes of every
// live chunk, each chunk's counts, and the chunks freed so far, in order)
// and of the render, then one line once every handle is released. A slot
// some occurrence of its kind leaves empty is also emptied and then filled
// again, since a slot's presence can decide another slot's. No step gives
// an empty value to a slot the kind's arms require: its setter's type takes
// none, so the API never makes that edit. Past the first occurrences of a
// kind, one that fills a slot none of them fills is taken too. Two runs
// of the same sequence print the same lines when both modes write the same
// arena. A child process per mode, because the capture wraps the process's
// one native module and takes every chunk it hands out.
import { createHash } from 'node:crypto';
import { createEngine } from '@semmetree/common';
import { armsRequireSlot } from '@semmetree/model/arms';
import type { StructureTable } from '@semmetree/types';
import { loadCorpusEntries } from '../../../src/validate/common.ts';

const [grammar, mode, occurrences = '3', unmadeSteps = '{}'] = process.argv.slice(2);
if (grammar === undefined || (mode !== 'default' && mode !== 'runtime')) throw new Error('usage: with-parity.mts <grammar> <default|runtime> [occurrences]');

type Chunk = { readonly chunk: number; readonly data: ArrayBufferView; meta: Uint8Array; readonly freed: readonly number[]; readonly sealed?: { readonly chunk: number; readonly meta: Uint8Array } };
type Native = Record<'arenaWords' | 'arenaBytes', (handle: object, length: number, ...rest: unknown[]) => Chunk> & { arenaMemory(handle: object): { chunks: number; counts: number } };

const { getActiveBackend } = await import(`../../../../${grammar}/src/backend.ts`);
const status = getActiveBackend();
if (status.name !== 'native') throw new Error(`native backend unavailable: ${status.reason}`);
const native = status.native as Native;

const live = new Map<number, Chunk>();
const freed: number[] = [];
let owner: object | undefined;
const capture = (name: 'arenaWords' | 'arenaBytes'): void => {
	const made = native[name];
	native[name] = (handle, length, ...rest) => {
		owner = handle;
		const chunk = made(handle, length, ...rest);
		for (const id of chunk.freed) {
			live.delete(id);
			freed.push(id);
		}
		if (chunk.sealed !== undefined) live.get(chunk.sealed.chunk)!.meta = chunk.sealed.meta;
		live.set(chunk.chunk, chunk);
		return chunk;
	};
};
capture('arenaWords');
capture('arenaBytes');

const lang = (await import(`../../../../${grammar}/src/index.ts`)).default;
const { structure } = (await import(`../../../../${grammar}/src/utils.ts`)) as { structure: StructureTable };
const armRequired = (kind: number, key: string): boolean => {
	const arms = structure[kind]?.arms;
	if (arms === undefined) return false;
	const slotOf = new Map(arms.flatMap(([holds]) => holds));
	return armsRequireSlot(arms.map(([holds, needs]) => [holds.map(([, slot]) => slot), needs.map((storage) => slotOf.get(storage)!)] as const), key);
};
const engine = await createEngine(lang, { nodeStorage: 'arena', ...(mode === 'runtime' ? { verifyStructure: 'runtime' } : {}) });

type Node = Record<string, unknown> & { readonly $type: number; readonly $with?: Record<string, (...args: unknown[]) => unknown> };
const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null && typeof (value as Node).$type === 'number';
const settersOf = (node: Node): string[] =>
	Object.keys(node.$with ?? {})
		.filter((key) => typeof node.$with![key] === 'function' && typeof node[key] === 'function')
		.sort();
const read = (node: Node, key: string): unknown => (node[key] as () => unknown).call(node);

function arenaDigest(): string {
	const hash = createHash('sha1');
	for (const id of [...live.keys()].sort((a, b) => a - b)) {
		const { data, meta } = live.get(id)!;
		hash.update(`${id}:`);
		hash.update(data.byteLength === 0 ? 'detached' : new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
		hash.update(meta.byteLength === 0 ? 'detached' : meta);
	}
	hash.update(`freed:${freed.join(',')}`);
	return hash.digest('hex');
}

const steps: { readonly step: string; readonly arena?: string; readonly render?: string; readonly refused?: string }[] = [];
const held: object[] = [];

const unmade = new Map(Object.entries(JSON.parse(unmadeSteps) as Record<string, string>));

function step(label: string, node: Node, op: () => unknown): Node | undefined {
	const refused = unmade.get(label);
	if (refused !== undefined) {
		giveUpEdit(node);
		steps.push({ step: label, refused, arena: arenaDigest() });
		return undefined;
	}
	let result: unknown;
	try {
		result = op();
	} catch (error) {
		steps.push({ step: label, refused: (error as Error).message.split('\n')[0]!.slice(0, 160), arena: arenaDigest() });
		return undefined;
	}
	if (!isNode(result)) throw new Error(`${label}: a setter returned no node`);
	held.push(result);
	const render = createHash('sha1').update(String(engine.render(result as never))).digest('hex');
	steps.push({ step: label, arena: arenaDigest(), render });
	return result;
}

function set(node: Node, key: string, value: unknown): unknown {
	const setter = node.$with![key]!;
	return Array.isArray(value) && setter.length === 0 ? setter.call(node.$with, ...value) : setter.call(node.$with, value);
}

function giveUpEdit(node: Node): void {
	const given = new Error('given up');
	try {
		(node.$withEdits as (edit: () => void) => unknown)(() => {
			throw given;
		});
	} catch (error) {
		if (error !== given) throw error;
	}
}

const isEmpty = (slot: unknown): boolean => slot === undefined || (Array.isArray(slot) && slot.length === 0);
const byKind = new Map<number, Node[]>();
const emptied = new Map<number, Map<string, unknown>>();
const filledBy = new Map<number, Set<string>>();
const roots: Node[] = [];
function collect(value: unknown, depth: number): void {
	if (Array.isArray(value)) {
		for (const item of value) collect(item, depth);
		return;
	}
	if (!isNode(value) || depth > 64) return;
	const seen = byKind.get(value.$type) ?? [];
	const filled = filledBy.get(value.$type) ?? new Set<string>();
	const slots = settersOf(value).map((key) => [key, read(value, key)] as const);
	if (seen.length < Number(occurrences) || slots.some(([key, slot]) => !isEmpty(slot) && !filled.has(key))) {
		seen.push(value);
		for (const [key, slot] of slots) if (!isEmpty(slot)) filled.add(key);
	}
	byKind.set(value.$type, seen);
	filledBy.set(value.$type, filled);
	for (const [key, slot] of slots) {
		if (isEmpty(slot)) {
			const empty = emptied.get(value.$type) ?? new Map<string, unknown>();
			if (!empty.has(key)) empty.set(key, slot);
			emptied.set(value.$type, empty);
		}
		collect(slot, depth + 1);
	}
}
for (const entry of loadCorpusEntries(grammar)) {
	const root = engine.parse(entry.source) as unknown as Node;
	roots.push(root);
	collect(root, 0);
}

let setters = 0;
for (const kind of [...byKind.keys()].sort((a, b) => a - b)) {
	const nodes = byKind.get(kind)!;
	const empty = emptied.get(kind) ?? new Map<string, unknown>();
	for (let n = 0; n < nodes.length; n++) {
		const node = nodes[n]!;
		const other = nodes[(n + 1) % nodes.length]!;
		for (const key of settersOf(node)) {
			if (n === 0) setters++;
			const at = `${kind}.${key}#${n}`;
			const takes = (value: () => unknown): boolean => !armRequired(kind, key) || !isEmpty(value());
			const ownTaken = takes(() => read(node, key));
			const otherTaken = other !== node && takes(() => read(other, key));
			const emptiable = empty.has(key) && takes(() => empty.get(key));
			const parsed = ownTaken ? step(`${at} parsed same`, node, () => set(node, key, read(node, key))) : undefined;
			if (otherTaken) step(`${at} parsed changed`, node, () => set(node, key, read(other, key)));
			const cleared = emptiable ? step(`${at} parsed emptied`, node, () => set(node, key, empty.get(key))) : undefined;
			if (cleared !== undefined && ownTaken) step(`${at} built filled`, cleared, () => set(cleared, key, read(node, key)));
			if (parsed === undefined) continue;
			step(`${at} built same`, parsed, () => set(parsed, key, read(parsed, key)));
			if (otherTaken) step(`${at} built changed`, parsed, () => set(parsed, key, read(other, key)));
			if (emptiable) step(`${at} built emptied`, parsed, () => set(parsed, key, empty.get(key)));
		}
	}
	for (const node of held.splice(0)) engine.release(node as never);
	steps.push({ step: `${kind} released`, arena: arenaDigest() });
}

for (const root of roots) engine.release(root as never);
if (owner !== undefined) native.arenaWords(owner, 16, false);
const memory = owner === undefined ? undefined : engine.diagnostics.arenaMemory?.();
const end = { step: 'released', arena: arenaDigest(), live: [...live.keys()].sort((a, b) => a - b), freed, memory };
for (const line of steps) console.log(JSON.stringify(line));
console.log(JSON.stringify(end));
console.log(JSON.stringify({ summary: { kinds: byKind.size, setters, steps: steps.length, refused: steps.filter((line) => line.refused !== undefined).length } }));
