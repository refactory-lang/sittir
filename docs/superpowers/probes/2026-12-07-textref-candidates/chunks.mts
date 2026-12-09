// Usage: node chunks.mts <reads.jsonl> <chunk numbers.jsonl> <corpus label> <K2 words per cell>
// The chunk numbers and words each placement of text entries takes when one
// engine holds every read of a corpus live, against what the engine holds
// today (read_census.rs's read_chunk_numbers, the <corpus label> line of
// <chunk numbers.jsonl>). A read writes its records into the chunk the
// engine keeps open for reads, so reads share word chunks; sources share
// string chunks the same way. The simulation streams each read's words, in
// the corpus's order, through one open chunk of 2^14 words per region that
// reads share, and through chunks of a read's own where a region's chunks
// name one source; the string chunks are the engine's, the same under every
// placement. An allocation longer than a chunk takes a chunk of its own,
// sized to it, and leaves the shared one open, as the engine's writer does;
// such allocations (error regions' side records, long lists) are the same
// under every placement. Each read's words come from the census (SITTIR_CENSUS_READS),
// less the navigation every option removes (leaf rows, record entries, run
// lengths no kept run needs, the kind of the side record's at, node facts
// outside aliased, extra and error records) and with the side record's
// source kept, except where a chunk names its read's source.
// A leaf or captured text's entry is 2 words under C and E (head and
// offset), 1 under K (offset and length, the kind from the slot or the text),
// and under K2 1 plus a kind word where the slot admits several leaf kinds:
// <K2 words per cell> is that corpus's average, from the candidates probe or
// kinds.mjs. Extended entries (a span past `offset:22 | length:10`, 0.04% of
// cells measured) are left out of K's and K2's words.
import { readFileSync } from 'node:fs';

const CHUNK_WORDS = 1 << 14;
const CELL_CHUNKS = (1 << 16) - 1;

interface Read {
	readonly chunk_words: number;
	readonly side_fields: Record<string, number>;
	readonly node_records: number;
	readonly run_records: number;
	readonly rows: Record<string, number>;
	readonly runs_kept: number;
	readonly records_extra: number;
	readonly records_error: number;
	readonly leaf_cells: number;
	readonly text_cells: number;
	readonly own_chunks?: number;
	readonly own_chunk_words?: number;
}

const [readsPath, numbersPath, label, k2] = process.argv.slice(2);
const K2 = Number(k2);
if (!(K2 >= 1 && K2 <= 2)) throw new Error('K2 words per cell, between 1 and 2');
const reads: Read[] = readFileSync(readsPath!, 'utf8').trim().split('\n').map((line) => JSON.parse(line));
const engine = readFileSync(numbersPath!, 'utf8').trim().split('\n').map((line) => JSON.parse(line)).find((line) => line.corpus === label);
if (engine === undefined) throw new Error(`no chunk numbers for ${label}`);

const navigation = (read: Read, keepSource: boolean) => {
	const rows = Object.values(read.rows).reduce((total, words) => total + words, 0);
	const lengths = (read.side_fields.run ?? 0) - read.run_records - rows;
	const aliased = (read.side_fields.node ?? 0) - read.node_records;
	const nodeKept = 2 * aliased + read.records_extra + read.records_error;
	return (read.rows.slot ?? 0) + read.run_records + Math.max(0, lengths - read.runs_kept) + (keepSource ? 0 : (read.side_fields.source ?? 0)) + (read.side_fields.at ?? 0) / 3 + Math.max(0, (read.side_fields.node ?? 0) - nodeKept);
};

class Shared {
	chunks = 0;
	capacity = 0;
	private used = CHUNK_WORDS;
	add(words: number) {
		let left = words;
		while (left > 0) {
			if (this.used === CHUNK_WORDS) {
				this.chunks++;
				this.capacity += CHUNK_WORDS;
				this.used = 0;
			}
			const take = Math.min(left, CHUNK_WORDS - this.used);
			this.used += take;
			left -= take;
		}
	}
}
class Own {
	chunks = 0;
	capacity = 0;
	add(words: number, sized: boolean) {
		if (words === 0) return;
		const full = Math.floor(words / CHUNK_WORDS);
		const rest = words - full * CHUNK_WORDS;
		this.chunks += full + (rest ? 1 : 0);
		this.capacity += full * CHUNK_WORDS + (rest ? (sized ? rest : CHUNK_WORDS) : 0);
	}
}

type Placement = { readonly name: string; readonly entry: number; readonly place: 'today' | 'shared' | 'entry chunks per read' | 'entry chunks shared' | 'two-ended per read' };
const PLACEMENTS: Placement[] = [
	{ name: 'A, today', entry: 0, place: 'today' },
	{ name: 'C: 2-word entries in the shared word chunks', entry: 2, place: 'shared' },
	{ name: "E, b′: 2-word entries in sized chunks of each read's own", entry: 2, place: 'entry chunks per read' },
	{ name: 'E, entry chunks shared by reads: 2-word entries', entry: 2, place: 'entry chunks shared' },
	{ name: "E, b″: two-ended chunks of each read's own, 2-word entries", entry: 2, place: 'two-ended per read' },
	{ name: "K2, b′: TextRef and a kind word where the slot needs one, in sized chunks of each read's own", entry: K2, place: 'entry chunks per read' },
	{ name: 'K2, entry chunks shared by reads', entry: K2, place: 'entry chunks shared' },
	{ name: "K, b′: TextRef alone, in sized chunks of each read's own", entry: 1, place: 'entry chunks per read' },
	{ name: 'K, entry chunks shared by reads', entry: 1, place: 'entry chunks shared' }
];

const n = (value: number) => Math.round(value).toLocaleString('en-US');
const strings = engine.string_chunks as number;
console.log(`## ${label}: ${n(reads.length)} reads, one engine, every read live\n`);
console.log(`Measured: ${n(engine.read_word_chunks)} read word chunks (${n(engine.read_words_written)} words written of ${n(engine.read_word_capacity)}), ${n(strings)} string chunks, ${n(engine.read_word_chunks + strings + engine.other_word_chunks)} chunk numbers.\n`);
console.log('| placement | written words | ÷ A | word chunks | entry chunks | string chunks | chunk numbers | per read | reads alive at the ceiling | allocated words | ÷ A |');
console.log('|---|---|---|---|---|---|---|---|---|---|---|');
let base = { words: 0, allocated: 0 };
for (const { name, entry, place } of PLACEMENTS) {
	const words = new Shared();
	const entries = place === 'entry chunks shared' ? new Shared() : new Own();
	const own = new Own();
	let written = 0;
	let big = 0;
	let bigWords = 0;
	for (const read of reads) {
		const ownWords = read.own_chunk_words ?? 0;
		big += read.own_chunks ?? 0;
		bigWords += ownWords;
		if (place === 'today') {
			words.add(read.chunk_words - ownWords);
			written += read.chunk_words;
			continue;
		}
		written += ownWords;
		const cells = read.leaf_cells + read.text_cells;
		const records = Math.max(0, read.chunk_words - ownWords - navigation(read, place !== 'two-ended per read') - read.text_cells);
		const text = Math.round(entry * cells);
		written += records + text;
		if (place === 'shared') words.add(records + text);
		else if (place === 'two-ended per read') own.add(records + text, false);
		else {
			words.add(records);
			if (entries instanceof Shared) entries.add(text);
			else entries.add(text, true);
		}
	}
	const wordChunks = words.chunks + own.chunks + big;
	const total = wordChunks + entries.chunks + strings + engine.other_word_chunks;
	const allocated = words.capacity + own.capacity + entries.capacity + bigWords;
	if (place === 'today') base = { words: written, allocated };
	console.log(`| ${name} | ${n(written)} | ${(written / base.words).toFixed(3)} | ${n(wordChunks)} | ${n(entries.chunks)} | ${n(strings)} | ${n(total)} | ${(total / reads.length).toFixed(2)} | ${n((CELL_CHUNKS * reads.length) / total)} | ${n(allocated)} | ${(allocated / base.allocated).toFixed(3)} |`);
}
