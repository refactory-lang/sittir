// Usage: node first-ask.mts <grammar> <cells.tsv> <source list> [<rounds>]
//        node first-ask.mts <grammar> <cells.tsv> <source list> --one <mode> <rounds>
// Times a leaf's first $text() over every leaf the census dumped, in walk
// order, three ways: the slice of the read's source today's first ask
// returns; that slice copied, as the second ask's memo copies it
// ((' ' + slice).slice(1)), where it is 13 characters or more, V8's shortest
// slice that names its parent string rather than copying; and every slice
// copied. Each mode runs in its own process, modes alternating in order
// across rounds, the slice run twice (A/A). Prints nanoseconds per leaf.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { type Cells, load } from './cells.mts';

const MODES = ['slice', 'copy 13+', 'copy all'] as const;
type Mode = (typeof MODES)[number];
const PINNING = 13;

const time = (cells: Cells, mode: Mode): number => {
	const { sources, source, start, end, text } = cells;
	const n = start.length;
	let sink = 0;
	const begin = process.hrtime.bigint();
	for (let i = 0; i < n; i++) {
		if (text[i]) continue;
		const slice = sources[source[i]!]!.slice(start[i]!, end[i]!);
		const kept = mode === 'slice' || (mode === 'copy 13+' && slice.length < PINNING) ? slice : (' ' + slice).slice(1);
		sink += kept.length;
	}
	const ns = Number(process.hrtime.bigint() - begin);
	if (sink === -1) console.log(sink);
	return ns;
};

const [grammar, tsv, list, ...rest] = process.argv.slice(2);
const cells = load(grammar!, tsv!, list!);
const leaves = cells.text.reduce((total, t) => total + (t ? 0 : 1), 0);
if (rest[0] === '--one') {
	const mode = rest[1] as Mode;
	for (let warm = 0; warm < 3; warm++) time(cells, mode);
	const runs = Array.from({ length: Number(rest[2]) }, () => time(cells, mode) / leaves);
	console.log(JSON.stringify({ mode, runs }));
} else {
	const rounds = Number(rest[0] ?? 5);
	const self = fileURLToPath(import.meta.url);
	let pinning = 0;
	for (let i = 0; i < cells.start.length; i++) if (!cells.text[i] && cells.end[i]! - cells.start[i]! >= PINNING) pinning++;
	const order: string[] = ['slice', 'copy 13+', 'copy all', 'slice'];
	const results = new Map<string, number[]>();
	for (let round = 0; round < rounds; round++) {
		const sequence = round % 2 === 0 ? order : [...order].reverse();
		sequence.forEach((mode, position) => {
			const label = mode === 'slice' && (round % 2 === 0 ? position === order.length - 1 : position === 0) ? 'slice (again)' : mode;
			const one = JSON.parse(execFileSync(process.execPath, [self, grammar!, tsv!, list!, '--one', mode, '5'], { encoding: 'utf8', maxBuffer: 1 << 26 }));
			results.set(label, [...(results.get(label) ?? []), Math.min(...one.runs)]);
		});
	}
	const median = (values: number[]) => [...values].sort((a, b) => a - b)[values.length >> 1]!;
	const range = (values: number[]) => `${Math.min(...values).toFixed(1)}–${Math.max(...values).toFixed(1)}`;
	const base = median(results.get('slice')!);
	console.log(`${leaves} leaves, ${pinning} (${((100 * pinning) / leaves).toFixed(1)}%) of ${PINNING} characters or more\n`);
	console.log('| first ask | ns per leaf (median, range) | ÷ slice | ns per copied leaf over the slice |');
	console.log('|---|---|---|---|');
	for (const [label, values] of results) {
		const copied = label === 'copy 13+' ? pinning : label === 'copy all' ? leaves : 0;
		const extra = copied === 0 ? '–' : (((median(values) - base) * leaves) / copied).toFixed(1);
		console.log(`| ${label} | ${median(values).toFixed(1)} (${range(values)}) | ${(median(values) / base).toFixed(2)} | ${extra} |`);
	}
}
