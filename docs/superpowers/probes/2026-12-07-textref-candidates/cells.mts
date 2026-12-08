// The cells read_census.rs dumps (SITTIR_CENSUS_LEAVES), one per line, with
// each slot's admitted leaf kinds from the slot contract and each read's
// source text (read as latin1, so byte offsets are string offsets).
import { readFileSync } from 'node:fs';
import { admitted, modelOf } from '../2026-12-07-textref-census/slot-contract.mjs';

export interface Cells {
	readonly text: Uint8Array;
	readonly source: Uint32Array;
	readonly holder: Uint32Array;
	readonly holderStart: Uint32Array;
	readonly slot: Uint32Array;
	readonly kind: Uint32Array;
	readonly start: Uint32Array;
	readonly end: Uint32Array;
	readonly sources: readonly string[];
	readonly slotKinds: readonly Uint32Array[];
}

export const load = (grammar: string, tsv: string, list: string): Cells => {
	const { nodes, names } = modelOf(grammar);
	const ids = new Map<string, number>([...names].map(([id, name]) => [name, Number(id)]));
	const paths = readFileSync(list, 'utf8').trim().split('\n');
	const lines = readFileSync(tsv, 'utf8').trim().split('\n').map((line) => line.split('\t'));
	const n = lines.length;
	const cells = {
		text: new Uint8Array(n),
		source: new Uint32Array(n),
		holder: new Uint32Array(n),
		holderStart: new Uint32Array(n),
		slot: new Uint32Array(n),
		kind: new Uint32Array(n),
		start: new Uint32Array(n),
		end: new Uint32Array(n)
	};
	const slots = new Map<string, number>();
	const slotKinds: Uint32Array[] = [];
	const used = new Set<number>();
	lines.forEach(([form, source, holder, holderKind, holderStart, key, kind, start, end], i) => {
		const slotKey = `${holderKind}\t${key}`;
		if (!slots.has(slotKey)) {
			const leaves = form === 'leaf' ? admitted(nodes, names.get(holderKind!), key) : new Set<string>();
			if (leaves === undefined) throw new Error(`no slot ${names.get(holderKind!)} ${key} in the model`);
			slots.set(slotKey, slotKinds.length);
			slotKinds.push(Uint32Array.from([...leaves].map((name) => ids.get(name)!).sort((a, b) => a - b)));
		}
		cells.text[i] = form === 'text' ? 1 : 0;
		cells.source[i] = Number(source);
		cells.holder[i] = Number(holder);
		cells.holderStart[i] = Number(holderStart);
		cells.slot[i] = slots.get(slotKey)!;
		cells.kind[i] = Number(kind);
		cells.start[i] = Number(start);
		cells.end[i] = Number(end);
		used.add(Number(source));
	});
	const sources = paths.map((path, i) => (used.has(i) ? readFileSync(path, 'latin1') : ''));
	return { ...cells, sources, slotKinds };
};

