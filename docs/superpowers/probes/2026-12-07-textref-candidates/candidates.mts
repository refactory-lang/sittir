// Usage: node candidates.mts <grammar> <cells.tsv> <source list> [<rounds>]
//        node candidates.mts <grammar> <cells.tsv> <source list> --one <candidate> <rounds>
// Lays out the cells read_census.rs dumped (SITTIR_CENSUS_LEAVES) in each
// candidate's words, in chunks of 2^14 words as the arena's, checks that
// every candidate acquires each cell's kind and span as the dump holds them,
// then times acquiring them, in walk order: kind and span alone, then with
// the text sliced from the read's source (read as latin1, so byte offsets
// are string offsets). Words beside the cells count what each candidate adds
// for text: A's rows (its side record's other words exist under every
// candidate), B's descriptors, C's and the overflow's slice entries, and D0's
// and D1's header word holding its holder's start; D0s and D1s read that
// start from the holder's side record, which every candidate keeps. K is a
// one-word entry with no kind, `offset:22 | length:10` in a read's own chunks,
// whose kind is its slot's where the slot admits one leaf kind and else the
// first of the slot's admitted kinds, in the order of how many of its leaves
// each holds, whose whole-text pattern matches the text; a span that does not
// fit, or a leaf whose text that decision gets wrong, takes the extended form:
// the length field all ones, then its start, its length and its kind. K2
// keeps K's one-word entry, the TextRef, where the slot decides the kind or
// the cell is captured text, and else writes the kind's own word before it;
// the slot decides which, and no text is matched. An extended TextRef is the
// length field all ones, then its start and its length. Each candidate runs in its own process, candidates
// alternating in order across rounds, with the control run twice (A/A).
// Prints words per cell and nanoseconds per acquisition.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { type Cells, load } from './cells.mts';
import { modelOf } from '../2026-12-07-textref-census/slot-contract.mjs';

const CHUNK_SHIFT = 14;
const CHUNK_WORDS = 1 << CHUNK_SHIFT;
const LEAF = 1;
const TEXT = 3;
const CANDIDATES = ['A', 'B', 'C', 'D0', 'D1', 'D0s', 'D1s', 'T1', 'T2', 'Ti', 'K', 'K2'] as const;
const K_LENGTH = 10;
const K_EXTENDED = (1 << K_LENGTH) - 1;
const KIND_MASK = 0x1ff;
const LENGTH_SHIFT = 9;
type Candidate = (typeof CANDIDATES)[number];

const RECORDS = 0;
const SLICES = 1;

class Words {
	readonly chunks: Uint32Array[] = [new Uint32Array(CHUNK_WORDS)];
	readonly chunkSource: number[] = [0];
	readonly chunkKind: number[] = [RECORDS];
	readonly current = [0, -1];
	readonly used = [1, CHUNK_WORDS];
	alloc(words: number, source: number, region = RECORDS): number {
		let chunk = this.current[region]!;
		if (chunk < 0 || this.used[region]! + words > CHUNK_WORDS || this.chunkSource[chunk] !== source) {
			this.chunks.push(new Uint32Array(CHUNK_WORDS));
			this.chunkSource.push(source);
			this.chunkKind.push(region);
			chunk = this.chunks.length - 1;
			this.current[region] = chunk;
			this.used[region] = 0;
		}
		const address = (chunk << CHUNK_SHIFT) + this.used[region]!;
		this.used[region] = this.used[region]! + words;
		return address;
	}
	set(address: number, value: number): void {
		this.chunks[address >>> CHUNK_SHIFT]![address & (CHUNK_WORDS - 1)] = value >>> 0;
	}
}

interface Layout {
	readonly words: Words;
	readonly holder: Uint32Array;
	readonly cell: Uint32Array;
	readonly cellWords: number;
	readonly extraWords: number;
	readonly acquire: (i: number, out: Uint32Array) => number;
}

const holdersOf = (cells: Cells) => {
	const of = new Map<string, number[]>();
	for (let i = 0; i < cells.kind.length; i++) {
		const key = `${cells.source[i]}:${cells.holder[i]}`;
		const list = of.get(key);
		if (list === undefined) of.set(key, [i]);
		else list.push(i);
	}
	return [...of.values()];
};

const decidersOf = (grammar: string, cells: Cells): ((slot: number, text: string) => number) => {
	const { nodes, names } = modelOf(grammar);
	const storage = (name: string) => {
		const node = nodes.get(name);
		return node?.modelType === 'alias' ? nodes.get(node.aliasStorage) : node;
	};
	const regexOf = (id: number): RegExp | undefined => {
		const match = storage(names.get(String(id)))?.leafPattern?.match(/^\/(.*)\/([a-z]*)$/s);
		return match ? new RegExp(match[1], match[2]) : undefined;
	};
	const counts = cells.slotKinds.map(() => new Map<number, number>());
	for (let i = 0; i < cells.kind.length; i++) if (!cells.text[i]) counts[cells.slot[i]!]!.set(cells.kind[i]!, (counts[cells.slot[i]!]!.get(cells.kind[i]!) ?? 0) + 1);
	const ordered = cells.slotKinds.map((kinds, slot) =>
		[...kinds]
			.sort((a, b) => (counts[slot]!.get(b) ?? 0) - (counts[slot]!.get(a) ?? 0))
			.flatMap((id) => {
				const regex = regexOf(id);
				return regex ? [[id, regex] as const] : [];
			})
	);
	return (slot, text) => {
		const list = ordered[slot]!;
		for (let k = 0; k < list.length; k++) if (list[k]![1].test(text)) return list[k]![0];
		return -1;
	};
};

let decide: (slot: number, text: string) => number = () => -1;

const build = (candidate: Candidate, cells: Cells): Layout => {
	const words = new Words();
	const n = cells.kind.length;
	const holder = new Uint32Array(n);
	const cell = new Uint32Array(n);
	let cellWords = 0;
	let extraWords = 0;
	const slice = (i: number): number => {
		const at = words.alloc(2, cells.source[i]!, SLICES);
		words.set(at, (cells.end[i]! - cells.start[i]!) << LENGTH_SHIFT);
		words.set(at + 1, cells.start[i]!);
		extraWords += 2;
		return at;
	};
	const entry = (i: number): number => {
		const at = words.alloc(2, cells.source[i]!);
		words.set(at, (cells.kind[i]! << 16) | (cells.end[i]! - cells.start[i]!));
		words.set(at + 1, cells.start[i]!);
		extraWords += 2;
		return at;
	};
	for (const members of holdersOf(cells)) {
		const first = members[0]!;
		const source = cells.source[first]!;
		const headerWords = candidate === 'D0' || candidate === 'D1' ? 3 : 2;
		const startInSide = candidate === 'D0s' || candidate === 'D1s';
		const width = members.reduce((total, i) => total + (candidate === 'A' && cells.text[i] ? 2 : 1), 0);
		const at = words.alloc(headerWords + width, source);
		words.set(at, 1);
		if (headerWords === 3) {
			words.set(at + 2, cells.holderStart[first]!);
			extraWords += 1;
		}
		if (startInSide) {
			const side = words.alloc(4, source);
			words.set(at + 1, side);
			words.set(side + 2, cells.holderStart[first]!);
		}
		if (candidate === 'A') {
			const leaves = members.filter((i) => !cells.text[i]);
			const side = words.alloc(8 + 4 * leaves.length, source);
			words.set(at + 1, side);
			words.set(side, 0x3f);
			words.set(side + 2, cells.holderStart[first]!);
			words.set(side + 4, source);
			words.set(side + 7, 4 * leaves.length);
			extraWords += 4 * leaves.length;
			leaves.forEach((i, row) => {
				words.set(side + 8 + 4 * row, cells.kind[i]!);
				words.set(side + 9 + 4 * row, cells.start[i]!);
				words.set(side + 10 + 4 * row, cells.end[i]!);
			});
		}
		let word = headerWords;
		let row = 0;
		for (const i of members) {
			holder[i] = at;
			cell[i] = word;
			const length = cells.end[i]! - cells.start[i]!;
			const offset = cells.start[i]! - cells.holderStart[first]!;
			const kinds = cells.slotKinds[cells.slot[i]!]!;
			if (candidate === 'A') {
				if (cells.text[i]) {
					words.set(at + word, (length << 2) | TEXT);
					words.set(at + word + 1, cells.start[i]!);
					word += 2;
					cellWords += 2;
				} else {
					words.set(at + word, ((4 * row + 2) << 2) | LEAF);
					row++;
					word += 1;
					cellWords += 1;
				}
				continue;
			}
			cellWords += 1;
			if (candidate === 'B') {
				const d = words.alloc(4, source);
				words.set(d, cells.kind[i]!);
				words.set(d + 1, source);
				words.set(d + 2, cells.start[i]!);
				words.set(d + 3, cells.end[i]!);
				extraWords += 4;
				words.set(at + word, d << 2);
			} else if (candidate === 'C') {
				words.set(at + word, entry(i) << 2);
			} else if (candidate === 'T1' || candidate === 'T2') {
				const ref = slice(i);
				if (cells.text[i] || (candidate === 'T2' && kinds.length === 1)) words.set(at + word, ref << 2);
				else {
					const leaf = words.alloc(2, source, SLICES);
					words.set(leaf, cells.kind[i]!);
					words.set(leaf + 1, ref);
					extraWords += 2;
					words.set(at + word, leaf << 2);
				}
			} else if (candidate === 'Ti') {
				const e = words.alloc(2, source, SLICES);
				words.set(e, ((cells.end[i]! - cells.start[i]!) << LENGTH_SHIFT) | (cells.text[i] ? 0 : cells.kind[i]!));
				words.set(e + 1, cells.start[i]!);
				extraWords += 2;
				words.set(at + word, e << 2);
			} else if (candidate === 'K') {
				const decided = cells.text[i] ? 0 : kinds.length === 1 ? kinds[0]! : decide(cells.slot[i]!, cells.sources[source]!.slice(cells.start[i]!, cells.end[i]!));
				const fits = cells.start[i]! < 1 << 22 && length < K_EXTENDED && decided === (cells.text[i] ? 0 : cells.kind[i]!);
				const e = words.alloc(fits ? 1 : 4, source, SLICES);
				if (fits) words.set(e, (cells.start[i]! << K_LENGTH) | length);
				else {
					words.set(e, K_EXTENDED);
					words.set(e + 1, cells.start[i]!);
					words.set(e + 2, length);
					words.set(e + 3, cells.text[i] ? 0 : cells.kind[i]!);
				}
				extraWords += fits ? 1 : 4;
				words.set(at + word, e << 2);
			} else if (candidate === 'K2') {
				const withKind = !cells.text[i] && kinds.length !== 1;
				const fits = cells.start[i]! < 1 << 22 && length < K_EXTENDED;
				const size = (withKind ? 1 : 0) + (fits ? 1 : 3);
				const e = words.alloc(size, source, SLICES);
				if (withKind) words.set(e, cells.kind[i]!);
				const ref = e + (withKind ? 1 : 0);
				if (fits) words.set(ref, (cells.start[i]! << K_LENGTH) | length);
				else {
					words.set(ref, K_EXTENDED);
					words.set(ref + 1, cells.start[i]!);
					words.set(ref + 2, length);
				}
				extraWords += size;
				words.set(at + word, e << 2);
			} else if (candidate === 'D0' || candidate === 'D0s') {
				const single = cells.text[i] || kinds.length === 1;
				if (single && length < 1 << 14 && offset < 1 << 16) words.set(at + word, (((length << 16) | offset) << 2) | LEAF);
				else words.set(at + word, entry(i) << 2);
			} else {
				const index = cells.text[i] ? 0 : kinds.indexOf(cells.kind[i]!);
				if (index < 0) throw new Error(`kind ${cells.kind[i]} outside its slot`);
				if (length < 1 << 11 && offset < 1 << 15 && index < 16) words.set(at + word, (((index << 26) | (length << 15) | offset) << 2) | LEAF);
				else words.set(at + word, entry(i) << 2);
			}
			word += 1;
		}
	}
	const { chunks, chunkSource } = words;
	const load = (address: number): number => chunks[address >>> CHUNK_SHIFT]![address & (CHUNK_WORDS - 1)]!;
	const { chunkKind } = words;
	const resolve = (ref: number, out: Uint32Array): number => {
		const chunk = ref >>> CHUNK_SHIFT;
		if (chunkKind[chunk] !== SLICES) throw new Error('a whole entry');
		out[1] = load(ref + 1);
		out[2] = out[1]! + (load(ref) >>> LENGTH_SHIFT);
		return chunkSource[chunk]!;
	};
	const { slotKinds, slot, text, sources } = cells;
	const acquire: Record<Candidate, (i: number, out: Uint32Array) => number> = {
		A: (i, out) => {
			const h = holder[i]!;
			const c = load(h + cell[i]!);
			const source = chunkSource[h >>> CHUNK_SHIFT]!;
			if ((c & 3) === TEXT) {
				out[0] = 0;
				out[1] = load(h + cell[i]! + 1);
				out[2] = out[1]! + (c >>> 2);
				return source;
			}
			const side = load(h + 1);
			const under = load(side);
			if ((under & 0x40) !== 0) throw new Error('a side record of rows');
			const mask = load(side);
			let offset = 1;
			if ((mask & 1) !== 0) offset += 3;
			if ((mask & 2) !== 0) offset += 1;
			if ((mask & 4) !== 0) offset += 1;
			if ((mask & 8) !== 0) offset += (load(side + offset) & 0x80000000) !== 0 && (load(side + offset) & 0x40000000) === 0 ? 2 : 1;
			const run = load(side + offset);
			const r = c >>> 2;
			if (r - 2 + 4 > run) throw new Error('a row past the run');
			const e = side + offset + 1 + r - 2;
			out[0] = load(e) & 0xffff;
			out[1] = load(e + 1);
			out[2] = load(e + 2);
			return load(side + 4);
		},
		B: (i, out) => {
			const d = load(holder[i]! + cell[i]!) >>> 2;
			out[0] = load(d);
			out[1] = load(d + 2);
			out[2] = load(d + 3);
			return load(d + 1);
		},
		C: (i, out) => {
			const e = load(holder[i]! + cell[i]!) >>> 2;
			const head = load(e);
			out[0] = head >>> 16;
			out[1] = load(e + 1);
			out[2] = out[1]! + (head & 0xffff);
			return chunkSource[e >>> CHUNK_SHIFT]!;
		},
		D0: (i, out) => {
			const h = holder[i]!;
			const c = load(h + cell[i]!);
			if ((c & 3) === LEAF) {
				const v = c >>> 2;
				const kinds = slotKinds[slot[i]!]!;
				out[0] = text[i] ? 0 : kinds[0]!;
				out[1] = load(h + 2) + (v & 0xffff);
				out[2] = out[1]! + (v >>> 16);
				return chunkSource[h >>> CHUNK_SHIFT]!;
			}
			const e = c >>> 2;
			const head = load(e);
			out[0] = head >>> 16;
			out[1] = load(e + 1);
			out[2] = out[1]! + (head & 0xffff);
			return chunkSource[e >>> CHUNK_SHIFT]!;
		},
		D1: (i, out) => {
			const h = holder[i]!;
			const c = load(h + cell[i]!);
			if ((c & 3) === LEAF) {
				const v = c >>> 2;
				out[0] = text[i] ? 0 : slotKinds[slot[i]!]![v >>> 26]!;
				out[1] = load(h + 2) + (v & 0x7fff);
				out[2] = out[1]! + ((v >>> 15) & 0x7ff);
				return chunkSource[h >>> CHUNK_SHIFT]!;
			}
			const e = c >>> 2;
			const head = load(e);
			out[0] = head >>> 16;
			out[1] = load(e + 1);
			out[2] = out[1]! + (head & 0xffff);
			return chunkSource[e >>> CHUNK_SHIFT]!;
		},
		D0s: (i, out) => {
			const h = holder[i]!;
			const c = load(h + cell[i]!);
			if ((c & 3) === LEAF) {
				const v = c >>> 2;
				const kinds = slotKinds[slot[i]!]!;
				out[0] = text[i] ? 0 : kinds[0]!;
				out[1] = load(load(h + 1) + 2) + (v & 0xffff);
				out[2] = out[1]! + (v >>> 16);
				return chunkSource[h >>> CHUNK_SHIFT]!;
			}
			const e = c >>> 2;
			const head = load(e);
			out[0] = head >>> 16;
			out[1] = load(e + 1);
			out[2] = out[1]! + (head & 0xffff);
			return chunkSource[e >>> CHUNK_SHIFT]!;
		},
		D1s: (i, out) => {
			const h = holder[i]!;
			const c = load(h + cell[i]!);
			if ((c & 3) === LEAF) {
				const v = c >>> 2;
				out[0] = text[i] ? 0 : slotKinds[slot[i]!]![v >>> 26]!;
				out[1] = load(load(h + 1) + 2) + (v & 0x7fff);
				out[2] = out[1]! + ((v >>> 15) & 0x7ff);
				return chunkSource[h >>> CHUNK_SHIFT]!;
			}
			const e = c >>> 2;
			const head = load(e);
			out[0] = head >>> 16;
			out[1] = load(e + 1);
			out[2] = out[1]! + (head & 0xffff);
			return chunkSource[e >>> CHUNK_SHIFT]!;
		},
		T1: (i, out) => {
			const c = load(holder[i]! + cell[i]!);
			if (text[i]) {
				out[0] = 0;
				return resolve(c >>> 2, out);
			}
			const e = c >>> 2;
			if (chunkKind[e >>> CHUNK_SHIFT] === RECORDS) throw new Error('a record');
			out[0] = load(e);
			return resolve(load(e + 1), out);
		},
		T2: (i, out) => {
			const c = load(holder[i]! + cell[i]!);
			const kinds = slotKinds[slot[i]!]!;
			if (text[i] || kinds.length === 1) {
				out[0] = text[i] ? 0 : kinds[0]!;
				return resolve(c >>> 2, out);
			}
			const e = c >>> 2;
			if (chunkKind[e >>> CHUNK_SHIFT] === RECORDS) throw new Error('a record');
			out[0] = load(e);
			return resolve(load(e + 1), out);
		},
		Ti: (i, out) => {
			const e = load(holder[i]! + cell[i]!) >>> 2;
			const chunk = e >>> CHUNK_SHIFT;
			if (chunkKind[chunk] !== SLICES) throw new Error('a whole entry');
			const head = load(e);
			out[0] = text[i] ? 0 : head & KIND_MASK;
			out[1] = load(e + 1);
			out[2] = out[1]! + (head >>> LENGTH_SHIFT);
			return chunkSource[chunk]!;
		},
		K: (i, out) => {
			const e = load(holder[i]! + cell[i]!) >>> 2;
			const chunk = e >>> CHUNK_SHIFT;
			if (chunkKind[chunk] !== SLICES) throw new Error('a whole entry');
			const source = chunkSource[chunk]!;
			const w = load(e);
			if ((w & K_EXTENDED) === K_EXTENDED) {
				out[1] = load(e + 1);
				out[2] = out[1]! + load(e + 2);
				out[0] = load(e + 3);
				return source;
			}
			out[1] = w >>> K_LENGTH;
			out[2] = out[1]! + (w & K_EXTENDED);
			if (text[i]) out[0] = 0;
			else {
				const kinds = slotKinds[slot[i]!]!;
				out[0] = kinds.length === 1 ? kinds[0]! : decide(slot[i]!, sources[source]!.slice(out[1]!, out[2]!));
			}
			return source;
		},
		K2: (i, out) => {
			let e = load(holder[i]! + cell[i]!) >>> 2;
			const chunk = e >>> CHUNK_SHIFT;
			if (chunkKind[chunk] !== SLICES) throw new Error('a whole entry');
			if (text[i]) out[0] = 0;
			else {
				const kinds = slotKinds[slot[i]!]!;
				if (kinds.length === 1) out[0] = kinds[0]!;
				else out[0] = load(e++);
			}
			const w = load(e);
			if ((w & K_EXTENDED) === K_EXTENDED) {
				out[1] = load(e + 1);
				out[2] = out[1]! + load(e + 2);
			} else {
				out[1] = w >>> K_LENGTH;
				out[2] = out[1]! + (w & K_EXTENDED);
			}
			return chunkSource[chunk]!;
		}
	};
	return { words, holder, cell, cellWords, extraWords, acquire: acquire[candidate] };
};

const check = (layout: Layout, cells: Cells): void => {
	const out = new Uint32Array(3);
	for (let i = 0; i < cells.kind.length; i++) {
		const source = layout.acquire(i, out);
		const kind = cells.text[i] ? 0 : cells.kind[i]!;
		if (out[0] !== kind || out[1] !== cells.start[i] || out[2] !== cells.end[i] || source !== cells.source[i]) {
			throw new Error(`cell ${i}: got kind ${out[0]} ${out[1]}..${out[2]} of source ${source}, want ${kind} ${cells.start[i]}..${cells.end[i]} of ${cells.source[i]}`);
		}
	}
};

const time = (layout: Layout, cells: Cells, withText: boolean): number => {
	const out = new Uint32Array(3);
	const n = cells.kind.length;
	const { sources } = cells;
	let sink = 0;
	const begin = process.hrtime.bigint();
	for (let i = 0; i < n; i++) {
		const source = layout.acquire(i, out);
		sink += out[0]! + out[2]! - out[1]!;
		if (withText) sink += sources[source]!.slice(out[1]!, out[2]!).length;
	}
	const ns = Number(process.hrtime.bigint() - begin);
	if (sink === -1) console.log(sink);
	return ns / n;
};

const [grammar, tsv, list, ...rest] = process.argv.slice(2);
const cells = load(grammar!, tsv!, list!);
decide = decidersOf(grammar!, cells);
if (rest[0] === '--one') {
	const candidate = rest[1] as Candidate;
	const rounds = Number(rest[2]);
	const layout = build(candidate, cells);
	check(layout, cells);
	for (let warm = 0; warm < 3; warm++) {
		time(layout, cells, false);
		time(layout, cells, true);
	}
	const spans: number[] = [];
	const texts: number[] = [];
	for (let r = 0; r < rounds; r++) {
		spans.push(time(layout, cells, false));
		texts.push(time(layout, cells, true));
	}
	const leaves = cells.text.reduce((total, t) => total + (t ? 0 : 1), 0);
	console.log(JSON.stringify({ candidate, cells: cells.kind.length, leaves, cellWords: layout.cellWords, extraWords: layout.extraWords, chunks: layout.words.chunks.length, spans, texts }));
} else {
	const rounds = Number(rest[0] ?? 5);
	const self = fileURLToPath(import.meta.url);
	const order: Candidate[] = [...((process.env.ORDER?.split(',') as Candidate[] | undefined) ?? ['A', 'B', 'C', 'D0', 'D1', 'D0s', 'D1s', 'T1', 'T2', 'Ti', 'K', 'K2']), 'A'];
	const results = new Map<string, { spans: number[]; texts: number[]; words: string }>();
	for (let round = 0; round < rounds; round++) {
		const sequence = round % 2 === 0 ? order : [...order].reverse();
		sequence.forEach((candidate, position) => {
			const label = candidate === 'A' && (round % 2 === 0 ? position === order.length - 1 : position === 0) ? 'A (again)' : candidate;
			const one = JSON.parse(execFileSync(process.execPath, [self, grammar!, tsv!, list!, '--one', candidate, '5'], { encoding: 'utf8', maxBuffer: 1 << 26 }));
			const entry = results.get(label) ?? { spans: [], texts: [], words: `${((one.cellWords + one.extraWords) / one.cells).toFixed(2)} (${(one.cellWords / one.cells).toFixed(2)} in cells, ${(one.extraWords / one.cells).toFixed(2)} beside)` };
			entry.spans.push(Math.min(...one.spans));
			entry.texts.push(Math.min(...one.texts));
			results.set(label, entry);
		});
	}
	const median = (values: number[]) => [...values].sort((a, b) => a - b)[values.length >> 1]!;
	const range = (values: number[]) => `${Math.min(...values).toFixed(1)}–${Math.max(...values).toFixed(1)}`;
	const base = results.get('A')!;
	console.log(`| candidate | words per cell | kind and span, ns (median, range) | ÷ A | with text, ns (median, range) | ÷ A |`);
	console.log('|---|---|---|---|---|---|');
	for (const [label, { spans, texts, words }] of results) {
		console.log(`| ${label} | ${words} | ${median(spans).toFixed(1)} (${range(spans)}) | ${(median(spans) / median(base.spans)).toFixed(2)} | ${median(texts).toFixed(1)} (${range(texts)}) | ${(median(texts) / median(base.texts)).toFixed(2)} |`);
	}
}
