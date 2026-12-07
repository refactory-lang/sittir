// Usage: node arena.mts <grammar> <reads.jsonl> <cells.tsv> <source list>
//        node arena.mts <grammar> <reads.jsonl> <cells.tsv> <source list> --one <candidate>
// Each candidate's whole-arena words, read by read, from the census's per-read
// words (SITTIR_CENSUS_READS) and its cells (SITTIR_CENSUS_LEAVES), with the
// navigation the brief's § 5 removes taken out of every candidate but the
// control:
// - a leaf's row: the cell names its text instead;
// - the run's record entries: the cells name the child records;
// - a run's length word, where no trivia or unnamed row keeps the run;
// - the side record's source: the chunk's;
// - the kind word of the side record's at: the header's;
// - the side record's node facts, kept where a record is aliased, extra or
//   an error.
// Then each candidate's text words: a captured text's second cell word goes
// in every candidate, and B adds 4 words a cell, C 2, D0s 2 for a leaf its
// slot does not decide or whose span does not fit, D1s 2 for a span or index
// that does not fit; a captured text packs its span in D0s and D1s alike, 2
// words where it does not fit a 14-bit length and a 16-bit offset. The
// TextRef layouts keep a read's text entries in chunks of their own: T1 a
// 2-word leaf entry (kind, TextRef) and a 2-word Slice per leaf, T2 the
// leaf entry only where the slot admits more than one leaf kind, Ti a 2-word
// entry of kind and Slice; a captured text is a 2-word Slice in all three.
// "Ti exact" is Ti with a read's text entries in one allocation sized to
// them, as a chunk sized to the read's source and its entries would hold
// them, in place of a 2^14-word chunk. A read takes whole chunks of 2^14 words, as the arena's.
// With --one, a process allocates each read's chunks as Uint32Arrays, writes
// its words, holds them all, and prints the resident set size and heapUsed
// plus arrayBuffers it added.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { load } from './cells.mts';

const CHUNK_WORDS = 1 << 14;
const CANDIDATES = ['A', 'B', 'C', 'D0s', 'D1s', 'T1', 'T2', 'Ti', 'Ti exact'] as const;
const EXACT: ReadonlySet<string> = new Set(['Ti exact']);
type Candidate = (typeof CANDIDATES)[number];

interface Read {
	readonly source: number;
	readonly chunk_words: number;
	readonly capacity: number;
	readonly side_records: number;
	readonly side_fields: Record<string, number>;
	readonly node_records: number;
	readonly run_records: number;
	readonly rows: Record<string, number>;
	readonly runs_kept: number;
	readonly records_extra: number;
	readonly records_error: number;
}

interface PerRead {
	leaves: number;
	decided: number;
	texts: number;
	textOverflow: number;
	undecided: number;
	d1Overflow: number;
}

const bits = (n: number) => 32 - Math.clz32(n);

const [grammar, readsPath, tsv, list, ...rest] = process.argv.slice(2);
const reads: Read[] = readFileSync(readsPath!, 'utf8').trim().split('\n').map((line) => JSON.parse(line));
const cells = load(grammar!, tsv!, list!);
const per = new Map<number, PerRead>();
for (let i = 0; i < cells.kind.length; i++) {
	const read = per.get(cells.source[i]!) ?? { leaves: 0, decided: 0, texts: 0, textOverflow: 0, undecided: 0, d1Overflow: 0 };
	per.set(cells.source[i]!, read);
	const length = bits(cells.end[i]! - cells.start[i]!);
	const offset = bits(cells.start[i]! - cells.holderStart[i]!);
	if (cells.text[i]) {
		read.texts++;
		if (length > 14 || offset > 16) read.textOverflow++;
		continue;
	}
	read.leaves++;
	const kinds = cells.slotKinds[cells.slot[i]!]!;
	if (kinds.length === 1) read.decided++;
	if (kinds.length !== 1 || length > 14 || offset > 16) read.undecided++;
	if (kinds.indexOf(cells.kind[i]!) >= 16 || length > 11 || offset > 15) read.d1Overflow++;
}

const removed = (read: Read) => {
	const rows = Object.values(read.rows).reduce((total, words) => total + words, 0);
	const lengths = (read.side_fields.run ?? 0) - read.run_records - rows;
	const aliased = (read.side_fields.node ?? 0) - read.node_records;
	const nodeKept = 2 * aliased + read.records_extra + read.records_error;
	return {
		'leaf rows': read.rows.slot ?? 0,
		'record entries': read.run_records,
		'run lengths': Math.max(0, lengths - read.runs_kept),
		source: read.side_fields.source ?? 0,
		'kind of at': (read.side_fields.at ?? 0) / 3,
		'node facts': Math.max(0, (read.side_fields.node ?? 0) - nodeKept)
	};
};

const NONE: PerRead = { leaves: 0, decided: 0, texts: 0, textOverflow: 0, undecided: 0, d1Overflow: 0 };

// A read's words in its record chunks and, for the TextRef layouts, in chunks
// of its own holding its text entries (a slice region with the read's source).
const regionsOf = (candidate: Candidate, read: Read): readonly [number, number] => {
	if (candidate === 'A') return [read.chunk_words, 0];
	const cut = Object.values(removed(read)).reduce((total, words) => total + words, 0);
	const { leaves, decided, texts, textOverflow, undecided, d1Overflow } = per.get(read.source) ?? NONE;
	const records = read.chunk_words - cut - texts;
	switch (candidate) {
		case 'B':
			return [records + 4 * (leaves + texts), 0];
		case 'C':
			return [records + 2 * (leaves + texts), 0];
		case 'D0s':
			return [records + 2 * (undecided + textOverflow), 0];
		case 'D1s':
			return [records + 2 * (d1Overflow + textOverflow), 0];
		case 'T1':
			return [records, 4 * leaves + 2 * texts];
		case 'T2':
			return [records, 2 * decided + 4 * (leaves - decided) + 2 * texts];
		case 'Ti':
		case 'Ti exact':
			return [records, 2 * (leaves + texts)];
	}
};

const wordsOf = (candidate: Candidate, read: Read): number => regionsOf(candidate, read)[0] + regionsOf(candidate, read)[1];

const chunksOf = (words: number) => Math.max(1, Math.ceil(words / CHUNK_WORDS));
const readChunks = (candidate: Candidate, read: Read): readonly number[] => {
	const [records, texts] = regionsOf(candidate, read);
	return texts === 0 ? [records] : [records, texts];
};

if (rest[0] === '--one') {
	const candidate = rest[1] as Candidate;
	const regions = reads.map((read) => readChunks(candidate, read));
	globalThis.gc?.();
	globalThis.gc?.();
	const before = process.memoryUsage();
	const held: Uint32Array[][] = [];
	for (const [records, texts] of regions) {
		for (const [words, exact] of [[records!, false], ...(texts === undefined ? [] : [[texts, EXACT.has(candidate)] as const])] as const) {
			const chunks = exact ? [new Uint32Array(words)] : Array.from({ length: chunksOf(words) }, () => new Uint32Array(CHUNK_WORDS));
			for (let w = 0; w < words; w++) chunks[exact ? 0 : w >>> 14]![exact ? w : w & (CHUNK_WORDS - 1)] = w | 1;
			held.push(chunks);
		}
	}
	globalThis.gc?.();
	globalThis.gc?.();
	const after = process.memoryUsage();
	console.log(JSON.stringify({ candidate, trees: reads.length, held: held.reduce((sum, chunks) => sum + chunks.length, 0), rss: after.rss - before.rss, heap: after.heapUsed + after.arrayBuffers - before.heapUsed - before.arrayBuffers }));
} else {
	const n = (value: number) => Math.round(value).toLocaleString('en-US');
	const pct = (part: number, whole: number) => `${((100 * part) / whole).toFixed(1)}%`;
	const total = (f: (read: Read) => number) => reads.reduce((sum, read) => sum + f(read), 0);
	const base = total((read) => read.chunk_words);
	console.log(`${reads.length} reads, ${n(base)} words written today\n`);
	console.log('| navigation removed | words | of today |');
	console.log('|---|---|---|');
	for (const part of Object.keys(removed(reads[0]!)))
		console.log(`| ${part} | ${n(total((read) => (removed(read) as Record<string, number>)[part]!))} | ${pct(total((read) => (removed(read) as Record<string, number>)[part]!), base)} |`);
	const self = fileURLToPath(import.meta.url);
	console.log('\n| candidate | written words | ÷ A | chunks or allocations | capacity words | RSS per tree, KiB: median (3 processes) | heapUsed + arrayBuffers per tree, KiB: median (3 processes) |');
	console.log('|---|---|---|---|---|---|---|');
	for (const candidate of (process.env.ORDER?.split(',') as Candidate[] | undefined) ?? CANDIDATES) {
		const words = total((read) => wordsOf(candidate, read));
		const chunks = total((read) => readChunks(candidate, read).reduce((sum, words, region) => sum + (region === 1 && EXACT.has(candidate) ? 1 : chunksOf(words)), 0));
		const capacity = total((read) => readChunks(candidate, read).reduce((sum, words, region) => sum + (region === 1 && EXACT.has(candidate) ? words : chunksOf(words) * CHUNK_WORDS), 0));
		const runs = [0, 1, 2].map(() => JSON.parse(execFileSync(process.execPath, ['--expose-gc', self, grammar!, readsPath!, tsv!, list!, '--one', candidate], { encoding: 'utf8', maxBuffer: 1 << 26 })));
		const kib = (bytes: number) => (bytes / 1024 / reads.length).toFixed(1);
		const median = (values: number[]) => [...values].sort((a, b) => a - b)[1]!;
		console.log(`| ${candidate} | ${n(words)} | ${(words / base).toFixed(3)} | ${n(chunks)} | ${n(capacity)} | ${kib(median(runs.map((run) => run.rss)))} (${runs.map((run) => kib(run.rss)).join(', ')}) | ${kib(median(runs.map((run) => run.heap)))} (${runs.map((run) => kib(run.heap)).join(', ')}) |`);
	}
	console.log(`\nToday's chunks, as the census counted them: ${n(total((read) => read.capacity / CHUNK_WORDS))}.`);
}
