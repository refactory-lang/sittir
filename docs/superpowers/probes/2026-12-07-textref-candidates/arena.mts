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
// words where it does not fit a 14-bit length and a 16-bit offset. A read takes whole chunks of 2^14 words, as the arena's.
// With --one, a process allocates each read's chunks as Uint32Arrays, writes
// its words, holds them all, and prints the resident set size and heapUsed
// plus arrayBuffers it added.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { load } from './cells.mts';

const CHUNK_WORDS = 1 << 14;
const CANDIDATES = ['A', 'B', 'C', 'D0s', 'D1s'] as const;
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
	const read = per.get(cells.source[i]!) ?? { leaves: 0, texts: 0, textOverflow: 0, undecided: 0, d1Overflow: 0 };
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

const wordsOf = (candidate: Candidate, read: Read): number => {
	if (candidate === 'A') return read.chunk_words;
	const cut = Object.values(removed(read)).reduce((total, words) => total + words, 0);
	const { leaves, texts, textOverflow, undecided, d1Overflow } = per.get(read.source) ?? { leaves: 0, texts: 0, textOverflow: 0, undecided: 0, d1Overflow: 0 };
	const added = { B: 4 * (leaves + texts), C: 2 * (leaves + texts), D0s: 2 * (undecided + textOverflow), D1s: 2 * (d1Overflow + textOverflow) }[candidate];
	return read.chunk_words - cut - texts + added;
};

const chunksOf = (words: number) => Math.max(1, Math.ceil(words / CHUNK_WORDS));

if (rest[0] === '--one') {
	const candidate = rest[1] as Candidate;
	const sizes = reads.map((read) => wordsOf(candidate, read));
	globalThis.gc?.();
	const before = process.memoryUsage();
	const held: Uint32Array[][] = [];
	for (const words of sizes) {
		const chunks = Array.from({ length: chunksOf(words) }, () => new Uint32Array(CHUNK_WORDS));
		for (let w = 0; w < words; w++) chunks[w >>> 14]![w & (CHUNK_WORDS - 1)] = w | 1;
		held.push(chunks);
	}
	globalThis.gc?.();
	const after = process.memoryUsage();
	console.log(JSON.stringify({ candidate, trees: held.length, rss: after.rss - before.rss, heap: after.heapUsed + after.arrayBuffers - before.heapUsed - before.arrayBuffers }));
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
	console.log('\n| candidate | written words | ÷ A | chunks | capacity words | RSS per tree, KiB (3 processes) | heapUsed + arrayBuffers per tree, KiB |');
	console.log('|---|---|---|---|---|---|---|');
	for (const candidate of CANDIDATES) {
		const words = total((read) => wordsOf(candidate, read));
		const chunks = total((read) => chunksOf(wordsOf(candidate, read)));
		const runs = [0, 1, 2].map(() => JSON.parse(execFileSync(process.execPath, ['--expose-gc', self, grammar!, readsPath!, tsv!, list!, '--one', candidate], { encoding: 'utf8', maxBuffer: 1 << 26 })));
		const kib = (bytes: number) => (bytes / 1024 / reads.length).toFixed(1);
		console.log(`| ${candidate} | ${n(words)} | ${(words / base).toFixed(3)} | ${n(chunks)} | ${n(chunks * CHUNK_WORDS)} | ${runs.map((run) => kib(run.rss)).join(', ')} | ${kib(runs[0].heap)} |`);
	}
	console.log(`\nToday's chunks, as the census counted them: ${n(total((read) => read.capacity / CHUNK_WORDS))}.`);
}
