// Usage: node spans.mjs <grammar> <corpus label> <leaves.tsv>
// The source offsets and lengths of every leaf and captured-text cell's
// substring, and how many fit one word with no kind: `offset:O | length:L`,
// O + L = 32, a length field of all ones marking the extended form, whose
// next word holds the length. Offsets are counted two ways: from the start of
// the source, as an entry in a chunk shared by reads would hold one, and from
// a base its chunk holds, as an entry in a chunk of its read's own would: a
// read's entries in walk order, 2^14 to a chunk, the chunk's base the least
// start among them. Prints one JSON line.
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

const [grammar, corpus, path] = process.argv.slice(2);
const SPLITS = [16, 18, 20, 21, 22, 23, 24];
const PER_CHUNK = 1 << 14;
const bits = (n) => 32 - Math.clz32(n);
const offsetBits = new Map();
const lengthBits = new Map();
const relativeBits = new Map();
const miss = Object.fromEntries(SPLITS.map((o) => [o, { absolute: 0, relative: 0 }]));
let cells = 0;
let group = [];
let groupSource = -1;
const flush = () => {
	if (!group.length) return;
	const base = Math.min(...group.map(([start]) => start));
	for (const [start, length] of group) {
		const rel = start - base;
		relativeBits.set(bits(rel), (relativeBits.get(bits(rel)) ?? 0) + 1);
		for (const o of SPLITS) {
			const lengthFits = length < 2 ** (32 - o) - 1;
			if (!(start < 2 ** o && lengthFits)) miss[o].absolute += 1;
			if (!(rel < 2 ** o && lengthFits)) miss[o].relative += 1;
		}
	}
	group = [];
};
for await (const line of createInterface({ input: createReadStream(path), crlfDelay: Infinity })) {
	if (!line) continue;
	const [form, source, , , , , , s, e] = line.split('\t');
	if (form !== 'leaf' && form !== 'text') continue;
	const start = Number(s);
	const length = Number(e) - start;
	cells += 1;
	offsetBits.set(bits(start), (offsetBits.get(bits(start)) ?? 0) + 1);
	lengthBits.set(bits(length), (lengthBits.get(bits(length)) ?? 0) + 1);
	if (Number(source) !== groupSource || group.length === PER_CHUNK) {
		flush();
		groupSource = Number(source);
	}
	group.push([start, length]);
}
flush();
const pct = (part) => `${((100 * part) / cells).toFixed(3)}%`;
const cumulative = (map) => {
	const out = {};
	let seen = 0;
	for (const b of [...map.keys()].sort((a, b) => a - b)) {
		seen += map.get(b);
		out[b] = pct(seen);
	}
	return out;
};
console.log(JSON.stringify({
	grammar,
	corpus,
	cells,
	offset_bits_cumulative: cumulative(offsetBits),
	relative_offset_bits_cumulative: cumulative(relativeBits),
	length_bits_cumulative: cumulative(lengthBits),
	extended: Object.fromEntries(SPLITS.map((o) => [`${o}|${32 - o}`, { absolute: `${miss[o].absolute} (${pct(miss[o].absolute)})`, relative: `${miss[o].relative} (${pct(miss[o].relative)})` }])),
}));
